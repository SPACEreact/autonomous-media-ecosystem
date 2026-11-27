"""Run reviewed jobs through one CPU renderer and publish nothing automatically."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import re

from loops.common.factory_contract import ROOT, channel_configs, https_url, run_cli, validate
from loops.common.factory_media import (REVISION, QualityError, assets, audio, base_recipe,
                                        final_qa, refine, render, require_media, visual_qa)
from loops.common.factory_state import STATES, State, digest

MAX_ATTEMPTS = 4  # first pass plus at most 3 retries, including a failed cache hit


def build_script(seed,cfg):
    validate("seed",seed)
    script=validate("script",seed["script"])
    if seed["channel_id"]!=cfg["channel_id"]:
        raise ValueError("Job seed channel mismatch")
    rules=cfg["rules"]
    if rules["require_rights_note"] and not seed["rights_note"].strip():
        raise ValueError("Reviewed rights note required for this channel")
    if rules["required_disclaimer"] and rules["required_disclaimer"] not in [s["narration"] for s in script["scenes"]]:
        raise ValueError("Required disclaimer needs its own narration scene")
    for scene in script["scenes"]:
        ev=scene["evidence"]
        voice=scene["narration"]
        if (not https_url(ev["url"]) or not ev["locator"].strip() or ev["reviewed_narration"]!=voice
                or not voice.strip() or any(ord(c)<32 for c in voice)):
            raise ValueError("A scene lacks reviewed wording or a source section")
        if not re.fullmatch(r"[\x20-\x7e]+",voice):
            raise ValueError("Local Flite worker supports ASCII English narration; use reviewed English copy")
    return script


def reach(state,job,target,payload):
    # An expired lease can continue with a fresh per-attempt directory.
    # Previously reached milestones never move backwards.
    if STATES.index(job["status"])<STATES.index(target):
        state.advance(job,target,payload)
    else:
        state.checkpoint(job,payload)


def run_job(state,job,cfg,out):
    payload=json.loads(job["payload_json"])
    history=payload.setdefault("iterations",[])
    try:
        seed=payload["seed"]
        script=build_script(seed,cfg)
        payload["script"]=script
        reach(state,job,"SCRIPTED",payload)

        cid,tag=job["channel_id"],seed["visual_goal_tag"]
        compatibility=digest([REVISION,cfg["visual_style"],cfg["voice_id"],cfg["aspect_ratio"],cfg["qa"]])
        cached=state.recipe(cid,tag,compatibility)
        recovered=bool(history)
        params=base_recipe(cfg)
        bad_cache=None
        if cached and not recovered:
            try:
                params=validate("recipe",json.loads(cached["winning_params_json"]))
            except (ValueError,TypeError):
                bad_cache="Stored recipe cannot satisfy the current schema"
        if recovered:
            # A killed worker consumed one attempt. Honor the same total retry
            # bound and continue from the recorded candidate, not from scratch.
            last=history[-1]
            params=validate("recipe",last["params"])
            if last["result"]=="started":
                last.update(result="interrupted",reason="Expired worker lease")
            elif last.get("gate"):
                params=refine(params, QualityError(last["gate"],last.get("reason","")))
        from_cache=bool(cached and not recovered)
        payload.setdefault("recipe_lookup","HIT" if from_cache else "MISS")
        require_media(cfg["voice_id"])
        for number in range(len(history)+1,MAX_ATTEMPTS+1):
            record={"attempt":number,"mode":"cache" if from_cache else "trial",
                    "params":params,"result":"started"}
            history.append(record)
            state.checkpoint(job,payload)
            folder=out/cid/job["id"]/f"{number}-{job['lease_token']}"
            folder.mkdir(parents=True,exist_ok=False)
            try:
                if bad_cache:
                    raise QualityError("cached_recipe",bad_cache)
                layers=assets(cfg,validate("recipe",params))
                record["contrast"]=round(layers["contrast"],2)
                record["visual_direction"]=layers["direction"]
                visual_qa(layers,cfg)
                reach(state,job,"ASSETS_READY",payload)
                voice=audio(script,cfg["voice_id"],folder)
                path=render(script,layers,params,cfg,folder,voice)
                reach(state,job,"RENDERED",payload)
                qa=final_qa(path,script,layers,cfg)
            except QualityError as exc:
                record.update(result="rejected",gate=exc.gate,reason=str(exc))
                state.checkpoint(job,payload)
                if exc.gate=="script":
                    raise
                # A broken cached candidate may be replaced, never used as
                # success. A strict match does not bypass the final QA.
                params=refine(params,exc)
                bad_cache=None
                from_cache=False
                continue
            record.update(result="passed",qa=qa)
            with state.write():
                if from_cache:
                    version=cached["version"]
                else:
                    version=state.save_recipe(cid,tag,params,qa["qa_score"],history,compatibility)
                payload.update(output_path=str(path),qa=qa,recipe_version=version)
                state.advance(job,"QA_PASSED",payload)
            return {"job_id":job["id"],"status":job["status"],"output_path":str(path),
                    "recipe_lookup":payload["recipe_lookup"],"reused_recipe":from_cache,
                    "recipe_version":version,"attempts":len(history),"qa":qa}
        raise RuntimeError("Visual QA did not pass within the bounded retry budget")
    except Exception as exc:
        if history and history[-1]["result"]=="started":
            history[-1].update(result="error",reason=str(exc)[:1200])
        state.advance(job,"FAILED",payload,error=f"{type(exc).__name__}: {str(exc)[:1200]}")
        raise


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--channel",required=True)
    p.add_argument("--limit",type=int,default=1)
    p.add_argument("--db",type=Path,default=ROOT/"state.db")
    p.add_argument("--out-dir",type=Path,default=ROOT/"out"/"factory")
    a=p.parse_args()
    if a.channel=="all" or not 1<=a.limit<=50:
        p.error("Select one channel and a limit between 1 and 50")
    cfg=channel_configs(ROOT,a.channel)[0]
    state=State(a.db)
    try:
        completed=[]
        for _ in range(a.limit):
            job=state.claim(a.channel)
            if not job:
                break
            completed.append(run_job(state,job,cfg,a.out_dir.resolve()))
        print(json.dumps(completed,ensure_ascii=False))
    finally:
        state.close()
    return 0


if __name__=="__main__":
    raise SystemExit(run_cli("production",main))
