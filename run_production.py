"""Run reviewed jobs through one CPU renderer and publish nothing automatically."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from tempfile import TemporaryFile

from loops.common.factory_clips import AssetUnavailable, prepare_clips
from loops.common.factory_contract import ROOT, channel_configs, notify_failure, reviewed_script, run_cli, validate
from loops.common.factory_media import (REVISION, QualityError, assets, audio, base_recipe,
                                        final_qa, refine, render, require_media, visual_qa)
from loops.common.factory_state import STATES, State, digest

MAX_BLOCKED = 50  # cap how far a worker scans for runnable local jobs
MAX_ATTEMPTS = 4  # first pass plus at most 3 retries, including a failed cache hit


def reach(state,job,target,payload):
    # An expired lease can continue with a fresh per-attempt directory.
    # Previously reached milestones never move backwards.
    if STATES.index(job["status"])<STATES.index(target):
        state.advance(job,target,payload)
    else:
        state.checkpoint(job,payload)


def run_job(state,job,cfg,out,asset_dir=None):
    payload=json.loads(job["payload_json"])
    history=payload.setdefault("iterations",[])
    try:
        seed=payload["seed"]
        script=reviewed_script(seed,cfg)
        with prepare_clips(script,asset_dir,out) as clip_paths:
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
                    path=render(script,layers,params,cfg,folder,voice,clip_paths)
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
    except AssetUnavailable:
        state.release(job)
        raise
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
    p.add_argument("--asset-dir",type=Path,help="Private root for reviewed local scene clips")
    a=p.parse_args()
    if a.channel=="all" or not 1<=a.limit<=50:
        p.error("Select one channel and a limit between 1 and 50")
    cfg=channel_configs(ROOT,a.channel)[0]
    # Host setup errors must not turn an approved queue item into a failed job.
    require_media()
    output=a.out_dir.resolve()
    output.mkdir(parents=True,exist_ok=True)
    with TemporaryFile(dir=output) as probe:
        probe.write(b"media factory worker preflight")
        probe.flush()
    state=State(a.db)
    completed=[]
    blocked={}
    try:
        while len(completed)<a.limit and len(blocked)<MAX_BLOCKED:
            job=state.claim(a.channel,exclude_ids=blocked)
            if not job:
                break
            try:
                completed.append(run_job(state,job,cfg,output,a.asset_dir))
            except AssetUnavailable as exc:
                blocked[job["id"]]=str(exc)
                print(json.dumps({"job_id":job["id"],"status":"ASSET_BLOCKED",
                                  "reason":str(exc)},ensure_ascii=False),file=sys.stderr)
    finally:
        state.close()
        print(json.dumps(completed,ensure_ascii=False))
    if blocked:
        notify_failure("production",AssetUnavailable("Reviewed media unavailable on this worker"))
        return 1
    return 0


if __name__=="__main__":
    raise SystemExit(run_cli("production",main))
