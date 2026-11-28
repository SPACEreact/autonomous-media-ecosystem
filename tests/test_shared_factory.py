"""Use a real SQLite queue and real FFmpeg for the cache acceptance test."""
import json
from contextlib import redirect_stdout
from io import StringIO
from hashlib import sha256
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

from loops.common.factory_contract import ROOT, channel_configs, read, validate
from loops.common.factory_state import State
import run_research as research_cli
from run_research import parse_feed, store_feed

CHANNEL="03_bhakti_spiritual"
EXAMPLES=ROOT/"channels"/CHANNEL/"factory_examples"


class FactoryTests(unittest.TestCase):
    def setUp(self):
        temporary=tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder=Path(temporary.name)
        self.db=self.folder/"state.db"

    def run_command(self,script,*args):
        p=subprocess.run([sys.executable,str(ROOT/script),"--db",str(self.db),*args],
                         capture_output=True,encoding="utf-8",timeout=150)
        self.assertEqual(p.returncode,0,p.stderr)
        return json.loads(p.stdout)

    def seed(self,name):
        return self.run_command("run_research.py","--channel",CHANNEL,"--offline",
                                "--seed",str(EXAMPLES/f"{name}.json"))[0]

    def production(self):
        result=self.run_command("run_production.py","--channel",CHANNEL,"--limit","1",
                                "--out-dir",str(self.folder/"out"))
        return result[0]

    def test_real_bhakti_cache_miss_then_hit(self):
        self.assertEqual(self.seed("work-and-outcome")["discovered"],1)
        self.assertEqual(self.seed("work-and-outcome")["discovered"],0)
        original=self.production()
        replay=self.seed("work-and-outcome")["submissions"][0]
        self.assertEqual((replay["job_id"],replay["status"],replay["eligible"]),
                         (original["job_id"],"QA_PASSED",False))
        self.seed("action-not-inaction")
        hit=self.production()
        self.assertEqual((original["recipe_lookup"],original["attempts"]),("MISS",2))
        self.assertEqual((hit["recipe_lookup"],hit["attempts"],hit["reused_recipe"]),("HIT",1,True))
        self.assertEqual(hit["recipe_version"],original["recipe_version"])
        with sqlite3.connect(self.db) as conn:
            history=json.loads(conn.execute("SELECT iteration_history_json FROM recipe_cache").fetchone()[0])
            self.assertEqual([(r["result"],r.get("gate")) for r in history],
                             [("rejected","visual_contrast"),("passed",None)])
            self.assertEqual(conn.execute("SELECT count(*) FROM usage_log").fetchone()[0],0)
        for row in (original,hit):
            self.assertEqual(row["status"],"QA_PASSED")
            self.assertTrue(Path(row["output_path"]).is_file())
            qa=row["qa"]
            self.assertEqual((qa["duration"],qa["width"],qa["height"],qa["frame_count"]),(16.0,540,960,384))
            self.assertTrue(all(level>-38 for level in qa["audio_mean_db_by_scene"]))

    def test_cached_candidate_that_fails_qa_is_replaced_only_after_pass(self):
        self.seed("work-and-outcome")
        self.production()
        with sqlite3.connect(self.db) as conn:
            raw=conn.execute("SELECT winning_params_json FROM recipe_cache").fetchone()[0]
            params=json.loads(raw)
            params["contrast_mix"]=0
            conn.execute("UPDATE recipe_cache SET winning_params_json=?",(json.dumps(params),))
        self.seed("action-not-inaction")
        result=self.production()
        # Cached pass failed, then fresh candidates improved contrast until QA passed.
        self.assertEqual((result["recipe_lookup"],result["reused_recipe"],result["recipe_version"]),
                         ("HIT",False,2))
        with sqlite3.connect(self.db) as conn:
            history=json.loads(conn.execute("SELECT iteration_history_json FROM recipe_cache").fetchone()[0])
            self.assertEqual(history[0]["mode"],"cache")
            self.assertEqual(history[0]["result"],"rejected")
            self.assertEqual(history[-1]["result"],"passed")
            self.assertLessEqual(len(history),4)

    def test_worker_preflight_does_not_consume_reviewed_job(self):
        self.seed("work-and-outcome")
        with sqlite3.connect(self.db) as conn:
            before=conn.execute("SELECT * FROM jobs").fetchone()
        empty_path=self.folder/"no-ffmpeg"
        empty_path.mkdir()
        not_a_dir=self.folder/"not-a-dir"
        not_a_dir.write_text("file",encoding="utf-8")
        args=[sys.executable,str(ROOT/"run_production.py"),"--db",str(self.db),
              "--channel",CHANNEL,"--out-dir"]
        for output,env,expected in (
            (self.folder/"out",os.environ|{"PATH":str(empty_path)},"Missing ffmpeg"),
            (not_a_dir,os.environ,"FileExistsError"),
        ):
            with self.subTest(expected=expected):
                failed=subprocess.run(args+[str(output)],env=env,encoding="utf-8",
                                      capture_output=True,timeout=30)
                self.assertNotEqual(failed.returncode,0)
                self.assertIn(expected,failed.stderr)
                with sqlite3.connect(self.db) as conn:
                    self.assertEqual(conn.execute("SELECT * FROM jobs").fetchone(),before)
        result=self.production()
        self.assertEqual((result["job_id"],result["status"]),(before[0],"QA_PASSED"))

    def test_queue_excludes_unreviewed_feed_items_and_caps_are_shared(self):
        first,second=State(self.db),State(self.db)
        self.addCleanup(first.close)
        self.addCleanup(second.close)
        self.assertTrue(first.discover(CHANNEL,"https://example.org/a","a",{"production_ready":False}))
        self.assertFalse(second.discover(CHANNEL,"https://example.org/a","b",{"production_ready":False}))
        token,rows=first.claim_discovered(CHANNEL,8)
        self.assertFalse(second.claim_discovered(CHANNEL,8)[1])
        first.set_score(rows[0]["id"],token,{"production_ready":False,"score":98})
        self.assertIsNone(second.claim(CHANNEL))
        caps={"daily_credits":10,"daily_micro_usd":100}
        first.reserve(CHANNEL,"test-accounting",7,80,caps)
        with self.assertRaisesRegex(RuntimeError,"cap reached"):
            second.reserve(CHANNEL,"test-accounting",4,21,caps)
        self.assertEqual(first.db.execute("SELECT count(*) FROM usage_log").fetchone()[0],1)

    def test_review_attaches_to_one_scored_lead_and_never_overwrites(self):
        tech="01_tech_lifestyle_news"
        url="https://www.apple.com/newsroom/rss-feed.rss"
        fixture=b"""<rss><channel><item><title>iPhone iOS battery update</title>
          <link>https://www.apple.com/newsroom/story/?utm_source=rss</link>
          <pubDate>Fri, 27 Nov 2026 10:00:00 GMT</pubDate>
          </item></channel></rss>"""
        state=State(self.db)
        self.addCleanup(state.close)
        self.assertEqual(store_feed(state,tech,url,fixture),1)
        self.assertEqual(store_feed(state,tech,url,fixture),0)
        self.run_command("run_research.py","--channel",tech,"--offline")
        lead=self.run_command("run_research.py","--channel",tech,"--list-leads")[0]
        self.assertEqual((lead["feed_url"],lead["published_at"]),(url,"2026-11-27T10:00:00+00:00"))
        self.assertIsNone(state.claim(tech))
        seed_path=self.folder/"editorial.json"
        voice="After an update, check the Battery menu."
        seed={"channel_id":tech,"source_id":"reviewed-iphone-pilot","visual_goal_tag":"battery_basics",
              "rights_note":"Original copy","script":{"title":"Check Battery first","scenes":[
                  {"duration_sec":6,"narration":voice,"evidence":{"url":"https://support.apple.com/en-in/120745",
                   "locator":"If battery life is less than expected after an update","reviewed_narration":voice}}]}}
        seed_path.write_text(json.dumps(seed),encoding="utf-8")
        args=("--channel",tech,"--lead",lead["id"],"--seed",str(seed_path))
        self.assertTrue(self.run_command("run_research.py",*args)["attached"])
        self.assertEqual(self.run_command("run_research.py","--channel",tech,"--list-leads"),[])
        job=state.claim(tech)
        self.assertEqual(job["id"],lead["id"])
        self.assertEqual(state.db.execute("SELECT count(*) FROM jobs").fetchone()[0],1)
        self.assertEqual(json.loads(job["payload_json"])["score"],lead["score"])
        self.assertFalse(self.run_command("run_research.py",*args)["attached"])
        seed["script"]["title"]="Different title"
        seed_path.write_text(json.dumps(seed),encoding="utf-8")
        failure=subprocess.run([sys.executable,str(ROOT/"run_research.py"),"--db",str(self.db),*args],
                               capture_output=True,encoding="utf-8",timeout=15)
        self.assertNotEqual(failure.returncode,0)
        current=state.db.execute("SELECT payload_json,lease_token FROM jobs WHERE id=?",(job["id"],)).fetchone()
        self.assertEqual((current["payload_json"],current["lease_token"]),(job["payload_json"],job["lease_token"]))

    def test_standalone_submission_bypasses_feed_batch_and_recovers_legacy_seed(self):
        finance="04_finance_wealth"
        path=ROOT/"channels"/finance/"factory_examples"/"bank-account-safety.json"
        seed=read(path)
        state=State(self.db)
        self.addCleanup(state.close)
        for i in range(12):
            self.assertTrue(state.discover(finance,f"https://example.org/{i}",f"Lead {i}",
                                           {"origin":"rss","production_ready":False}))
        # Default online CLI syntax still never fetches or processes feeds for a reviewed submission.
        result=self.run_command("run_research.py","--channel",finance,"--seed",str(path))[0]
        review=result["submissions"][0]
        self.assertTrue(review["eligible"])
        self.assertEqual(review["status"],"SCORED")
        self.assertEqual(state.db.execute("SELECT count(*) FROM jobs WHERE status='DISCOVERED'").fetchone()[0],12)
        claimed=state.claim(finance)
        self.assertEqual(claimed["id"],review["job_id"])
        # A second document with the same identity cannot change an existing job.
        changed=self.folder/"changed.json"
        seed["script"]["title"]="Different script title"
        changed.write_text(json.dumps(seed),encoding="utf-8")
        rejected=subprocess.run([sys.executable,str(ROOT/"run_research.py"),"--db",str(self.db),
                                 "--channel",finance,"--seed",str(changed)],
                                capture_output=True,encoding="utf-8",timeout=15)
        self.assertNotEqual(rejected.returncode,0)
        self.assertIn("different reviewed seed",rejected.stderr)

        seed["source_id"]+=":legacy"
        self.assertTrue(state.discover(finance,"editorial:"+seed["source_id"],seed["script"]["title"],
                                      {"origin":"reviewed_editorial","seed":seed,"production_ready":True}))
        old_id=state.db.execute("SELECT id FROM jobs WHERE title=?",(seed["script"]["title"],)).fetchone()[0]
        changed.write_text(json.dumps(seed),encoding="utf-8")
        submission=self.run_command("run_research.py","--channel",finance,"--offline","--seed",str(changed))[0]["submissions"][0]
        self.assertEqual((submission["job_id"],submission["inserted"],submission["eligible"]),(old_id,False,True))

    def test_reviewed_clip_appears_only_inside_its_scene(self):
        tech="01_tech_lifestyle_news"
        folder=self.folder/"private-clips"
        folder.mkdir()
        clip=folder/"fixture.mp4"
        subprocess.run(["ffmpeg","-nostdin","-v","error","-f","lavfi","-i",
                        "color=c=magenta:s=144x256:r=24:d=4",
                        "-c:v","libx264","-threads","1",str(clip)],check=True,timeout=30)
        signature=sha256(clip.read_bytes()).hexdigest()
        scenes=[]
        for line in ("Open Settings.","Tap Battery.","Check it again later."):
            scenes.append({"duration_sec":3,"narration":line,"evidence":{
                "url":"https://support.apple.com/en-in/120745","locator":"Check battery suggestions and Insights",
                "reviewed_narration":line}})
        scenes[1]["local_clip"]={"path":"fixture.mp4","sha256":signature,
                                 "review_note":"Solid color integration fixture, not UI footage."}
        seed=self.folder/"clip-seed.json"
        seed.write_text(json.dumps({
            "channel_id":tech,"source_id":"test:fixture:1","visual_goal_tag":"clip_fixture",
            "rights_note":"Test only; generated color.",
            "script":{"title":"Scene timing regression","scenes":scenes},
        }),encoding="utf-8")
        args=("--channel",tech,"--out-dir",str(self.folder/"out"))
        row=self.run_command("run_research.py","--channel",tech,"--seed",str(seed))[0]["submissions"][0]
        original=clip.read_bytes()
        for root,reason in ((self.folder/"missing","Missing or out-of-root"),
                            (folder,"SHA-256 does not match")):
            if root==folder:
                clip.write_bytes(original+b"tampered")
            bad=subprocess.run([sys.executable,str(ROOT/"run_production.py"),"--db",str(self.db),
                                *args,"--asset-dir",str(root)],capture_output=True,encoding="utf-8",timeout=30)
            self.assertNotEqual(bad.returncode,0)
            self.assertIn(reason,bad.stderr)
            with sqlite3.connect(self.db) as conn:
                status,lease,payload=conn.execute("SELECT status,lease_token,payload_json FROM jobs WHERE id=?",
                                                  (row["job_id"],)).fetchone()
            self.assertEqual((status,lease),("SCORED",None))
            self.assertNotIn("iterations",json.loads(payload))
        # Even with --limit 1, a higher-score job missing private footage
        # cannot prevent another reviewed job from rendering.
        ready=read(seed)
        ready["source_id"]="test:ready:1"
        ready["visual_goal_tag"]="ready_fixture"
        del ready["script"]["scenes"][1]["local_clip"]
        state=State(self.db)
        try:
            lower=state.submit_reviewed(tech,ready,score=40,minimum_score=40)
        finally:
            state.close()
        batch=subprocess.run([sys.executable,str(ROOT/"run_production.py"),"--db",str(self.db),
                              *args,"--limit","1"],capture_output=True,encoding="utf-8",timeout=40)
        self.assertEqual(batch.returncode,1)  # report the blocked job, despite partial success
        results=json.loads(batch.stdout)
        self.assertEqual([(r["job_id"],r["status"]) for r in results],[(lower["job_id"],"QA_PASSED")])
        diagnostic=json.loads(batch.stderr.strip())
        self.assertEqual((diagnostic["job_id"],diagnostic["status"]),(row["job_id"],"ASSET_BLOCKED"))
        with sqlite3.connect(self.db) as conn:
            status,lease,payload=conn.execute("SELECT status,lease_token,payload_json FROM jobs WHERE id=?",
                                              (row["job_id"],)).fetchone()
        self.assertEqual((status,lease),("SCORED",None))
        self.assertNotIn("iterations",json.loads(payload))
        clip.write_bytes(original)
        rendered=self.run_command("run_production.py",*args,"--asset-dir",str(folder))[0]
        self.assertEqual((rendered["job_id"],rendered["status"]),(row["job_id"],"QA_PASSED"))
        self.assertEqual(rendered["qa"]["duration"],9)
        for second,expect_pink in ((1,False),(4,True),(7,False)):
            frame=subprocess.run(["ffmpeg","-nostdin","-v","error","-ss",str(second),"-i",rendered["output_path"],
                                  "-frames:v","1","-vf","crop=4:4:252:338,format=rgb24",
                                  "-f","rawvideo","-"],capture_output=True,check=True,timeout=10).stdout
            r,g,b=frame[:3]
            self.assertEqual(r>200 and g<65 and b>170,expect_pink,(second,r,g,b))

    def test_feed_outage_keeps_siblings_later_channels_and_backlog_running(self):
        rhea="01_tech_lifestyle_news"
        vikram="04_finance_wealth"
        configs=channel_configs(ROOT,"all")
        rhea_cfg=next(c for c in configs if c["channel_id"]==rhea)
        apple=next(s["url"] for s in rhea_cfg["sources"] if s["kind"]=="rss")
        fallback="https://example.org/backup.rss"
        rhea_cfg["sources"].append({"url":fallback,"kind":"rss"})
        rbi=next(s["url"] for c in configs if c["channel_id"]==vikram for s in c["sources"] if s["kind"]=="rss")
        state=State(self.db)
        self.addCleanup(state.close)
        state.discover(rhea,"https://example.org/old","Prior iPhone lead",{"origin":"rss","production_ready":False})
        hits=[]
        outages={apple}
        def fixture_fetch(req,limit):
            self.assertEqual(limit,research_cli.FEED_MAX)
            url=req.full_url
            hits.append(url)
            if url in outages:
                raise HTTPError(url,503,"Service Unavailable",None,None)
            path={apple:"apple",fallback:"backup",rbi:"rbi"}[url]
            return f"<rss><channel><item><title>{path}</title><link>https://example.org/{path}</link></item></channel></rss>".encode()
        def run():
            sink=StringIO()
            with patch.object(research_cli,"channel_configs",return_value=configs), \
                 patch.object(research_cli,"get",side_effect=fixture_fetch), \
                 patch.object(research_cli,"notify_failure") as alert, redirect_stdout(sink):
                code=research_cli.main(["--db",str(self.db),"--channel","all"])
            return code,{r["channel_id"]:r for r in json.loads(sink.getvalue())},alert.call_count
        code,summary,alerts=run()
        self.assertEqual((code,alerts),(1,1))
        self.assertCountEqual(hits,[apple,fallback,rbi])
        self.assertEqual((summary[rhea]["scored"],summary[vikram]["scored"]),(2,1))
        self.assertEqual(summary[rhea]["feeds"][0],{"url":apple,"status":"failed","reason":"HTTP 503"})
        self.assertIsNone(state.claim(rhea))
        self.assertIsNone(state.claim(vikram))
        outages.clear()
        code,summary,alerts=run()
        self.assertEqual((code,alerts),(0,0))
        self.assertEqual((summary[rhea]["discovered"],summary[vikram]["discovered"]),(1,0))
        self.assertEqual(state.db.execute("SELECT count(*) FROM jobs WHERE status='SCORED'").fetchone()[0],4)

    def test_strict_configs_and_feed_metadata(self):
        configs=channel_configs(ROOT,"all")
        self.assertEqual(len(configs),4)
        for name in ("_channel_template","_client_template"):
            self.assertFalse(validate("channel",read(ROOT/"channels"/name/"channel_config.json"))["enabled"])
        with self.assertRaises(ValueError):
            validate("channel",configs[0]|{"unrecognized":True})
        sample=b"""<rss><channel><item><title>iPhone update</title>
          <link>https://www.apple.com/test?utm_source=rss#top</link></item>
          <item><title>Not HTTPS</title><link>http://example.org/</link></item>
          </channel></rss>"""
        self.assertEqual(list(parse_feed(sample)),[("iPhone update","https://www.apple.com/test",None,None)])
        atom=b"""<feed xmlns="http://www.w3.org/2005/Atom"><entry>
          <title>iPhone update</title><link href="https://www.apple.com/test"/>
          <updated>2026-11-19T15:59:07.903Z</updated></entry></feed>"""
        self.assertEqual(list(parse_feed(atom)),
                         [("iPhone update","https://www.apple.com/test",None,"2026-11-19T15:59:07.903000+00:00")])
        with self.assertRaises(ValueError):
            list(parse_feed(b'<!DOCTYPE rss [<!ENTITY f "unsafe">]><rss/>'))


if __name__=="__main__":
    unittest.main()
