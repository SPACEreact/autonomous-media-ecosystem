"""Use a real SQLite queue and real FFmpeg for the cache acceptance test."""
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

from loops.common.factory_contract import ROOT, channel_configs, read, validate
from loops.common.factory_state import State
from run_research import parse_feed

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
        self.assertEqual(list(parse_feed(sample)),[("iPhone update","https://www.apple.com/test")])
        with self.assertRaises(ValueError):
            list(parse_feed(b'<!DOCTYPE rss [<!ENTITY f "unsafe">]><rss/>'))


if __name__=="__main__":
    unittest.main()
