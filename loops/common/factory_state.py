"""SQLite adapter for durable jobs, visual recipes and spend reservations."""
from __future__ import annotations

from contextlib import contextmanager
import hashlib
import json
import sqlite3
import uuid

STATES = ("DISCOVERED", "SCORED", "SCRIPTED", "ASSETS_READY", "RENDERED", "QA_PASSED", "POSTED", "FAILED")
DDL = """
CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    channel_id TEXT NOT NULL,
    source_hash TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('DISCOVERED','SCORED','SCRIPTED','ASSETS_READY','RENDERED','QA_PASSED','POSTED','FAILED')),
    payload_json TEXT NOT NULL,
    error_log TEXT,
    updated_at TEXT NOT NULL,
    lease_token TEXT,
    lease_until TEXT
);
CREATE INDEX IF NOT EXISTS jobs_queue ON jobs(channel_id,status,updated_at);
CREATE TABLE IF NOT EXISTS recipe_cache (
    channel_id TEXT NOT NULL,
    visual_goal_tag TEXT NOT NULL,
    winning_params_json TEXT NOT NULL,
    qa_score REAL NOT NULL CHECK(qa_score BETWEEN 0 AND 100),
    iteration_history_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL CHECK(version > 0),
    compatibility_key TEXT NOT NULL,
    PRIMARY KEY(channel_id,visual_goal_tag)
);
CREATE TABLE IF NOT EXISTS usage_log (
    timestamp TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    tokens_or_credits INTEGER NOT NULL CHECK(tokens_or_credits > 0),
    estimated_cost INTEGER NOT NULL CHECK(estimated_cost >= 0)
);
CREATE INDEX IF NOT EXISTS daily_channel_usage ON usage_log(channel_id,timestamp);
"""
NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')"


def encode(data):
    return json.dumps(data, ensure_ascii=False, sort_keys=True, allow_nan=False)


def digest(data):
    return hashlib.sha256(encode(data).encode("utf-8")).hexdigest()


class State:
    def __init__(self, path):
        self.db = sqlite3.connect(path, timeout=15, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.executescript(DDL)

    def close(self):
        self.db.close()

    @contextmanager
    def write(self):
        self.db.execute("BEGIN IMMEDIATE")
        try:
            yield
            self.db.execute("COMMIT")
        except BaseException:
            if self.db.in_transaction:
                self.db.execute("ROLLBACK")
            raise

    def discover(self, channel_id, identity, title, payload):
        # Dedupe within a channel; another channel can tell a different story.
        key = digest([channel_id, identity])
        result = self.db.execute(f"""INSERT INTO jobs
          (id,channel_id,source_hash,title,status,payload_json,updated_at)
          VALUES (?,?,?,?,'DISCOVERED',?,{NOW}) ON CONFLICT(source_hash) DO NOTHING""",
          (key, channel_id, key, title, encode(payload)))
        return result.rowcount == 1

    def submit_reviewed(self, channel_id, seed, score, minimum_score):
        """Admit one explicitly reviewed seed without consuming a feed batch."""
        job_id = digest([channel_id, "editorial:" + seed["source_id"]])
        fresh_payload = {"origin": "reviewed_editorial", "seed": seed, "score": score,
                         "score_method": "reviewed", "production_ready": score >= minimum_score}
        with self.write():
            row = self.db.execute(f"""SELECT status,payload_json,
                (lease_until IS NOT NULL AND lease_until >= {NOW}) AS actively_leased
                FROM jobs WHERE source_hash=?""", (job_id,)).fetchone()
            if row is None:
                self.db.execute(f"""INSERT INTO jobs
                    (id,channel_id,source_hash,title,status,payload_json,updated_at)
                    VALUES (?,?,?,?,'SCORED',?,{NOW})""",
                    (job_id,channel_id,job_id,seed["script"]["title"],encode(fresh_payload)))
                status,payload,inserted,scored,leased = "SCORED",fresh_payload,True,True,False
            else:
                status,payload,leased = row["status"],json.loads(row["payload_json"]),row["actively_leased"]
                if payload.get("origin") != "reviewed_editorial" or payload.get("seed") != seed:
                    raise ValueError("A different reviewed seed already has this source_id; use a new explicit version")
                inserted,scored = False,False
                if status == "DISCOVERED" and not leased:
                    payload.update(fresh_payload)
                    self.db.execute(f"""UPDATE jobs SET status='SCORED',payload_json=?,error_log=NULL,
                        lease_token=NULL,lease_until=NULL,updated_at={NOW} WHERE id=?""",
                        (encode(payload),job_id))
                    status,scored = "SCORED",True
        return {"job_id":job_id,"status":status,"inserted":inserted,"scored_now":scored,
                "eligible":status=="SCORED" and bool(payload.get("production_ready")) and not leased}

    def claim_discovered(self, channel_id, limit):
        token = uuid.uuid4().hex
        with self.write():
            rows = self.db.execute(f"""SELECT * FROM jobs WHERE channel_id=? AND status='DISCOVERED'
                  AND (lease_until IS NULL OR lease_until < {NOW})
                  ORDER BY updated_at,id LIMIT ?""", (channel_id,limit)).fetchall()
            self.db.executemany("""UPDATE jobs SET lease_token=?,
                 lease_until=strftime('%Y-%m-%dT%H:%M:%fZ','now','+5 minutes') WHERE id=?""",
                 [(token,row["id"]) for row in rows])
        return token, rows

    def release_discovered(self, token, error=None):
        self.db.execute(f"""UPDATE jobs SET lease_token=NULL,lease_until=NULL,error_log=?,updated_at={NOW}
                            WHERE status='DISCOVERED' AND lease_token=?""", (error,token))

    def set_score(self, job_id, token, payload):
        n = self.db.execute(f"""UPDATE jobs SET status='SCORED',payload_json=?,error_log=NULL,updated_at={NOW},
                                  lease_token=NULL,lease_until=NULL
                                  WHERE id=? AND status='DISCOVERED' AND lease_token=? AND lease_until >= {NOW}""",
                                  (encode(payload),job_id,token)).rowcount
        if n != 1:
            raise RuntimeError("Research worker lost lease")

    def list_leads(self, channel_id):
        rows = self.db.execute("""SELECT id,title,payload_json FROM jobs
             WHERE channel_id=? AND status='SCORED' AND lease_token IS NULL
             AND json_extract(payload_json,'$.origin')='rss'
             AND json_type(payload_json,'$.seed') IS NULL
             ORDER BY json_extract(payload_json,'$.score') DESC, updated_at DESC LIMIT 50""", (channel_id,))
        return [{"id":row["id"],"title":row["title"],**json.loads(row["payload_json"])} for row in rows]

    def attach_review(self, channel_id, job_id, seed):
        """Keep source identity/score; explicitly release a reviewed lead for production."""
        with self.write():
            row=self.db.execute("SELECT status,lease_token,payload_json FROM jobs WHERE channel_id=? AND id=?",
                                (channel_id,job_id)).fetchone()
            if row is None:
                raise ValueError("No matching lead in this channel")
            payload=json.loads(row["payload_json"])
            if payload.get("origin")!="rss":
                raise ValueError("Only an RSS lead can receive an attached review")
            if payload.get("seed")==seed:
                return False  # replay is a read, even after completion
            if row["status"]!="SCORED" or row["lease_token"] or "seed" in payload:
                raise ValueError("Lead is not an unclaimed, unreviewed SCORED job")
            payload.update(seed=seed,production_ready=True,editorial_review="explicit_lead_review")
            self.db.execute(f"UPDATE jobs SET payload_json=?,updated_at={NOW} WHERE id=?",
                            (encode(payload),job_id))
        return True

    def claim(self, channel_id, exclude_ids=()):
        exclusions = tuple(exclude_ids)
        blocked_filter = ("AND id NOT IN (" + ",".join(["?"] * len(exclusions)) + ")") if exclusions else ""
        token = uuid.uuid4().hex
        with self.write():
            row = self.db.execute(f"""SELECT * FROM jobs
                WHERE channel_id=? AND status IN ('SCORED','SCRIPTED','ASSETS_READY','RENDERED')
                AND json_extract(payload_json,'$.production_ready') = 1
                AND (lease_until IS NULL OR lease_until < {NOW})
                {blocked_filter}
                ORDER BY status='SCORED', json_extract(payload_json,'$.score') DESC, updated_at,id LIMIT 1""",
                (channel_id,*exclusions)).fetchone()
            if row is None:
                return None
            self.db.execute(f"""UPDATE jobs SET lease_token=?,
                 lease_until=strftime('%Y-%m-%dT%H:%M:%fZ','now','+60 minutes'),updated_at={NOW}
                 WHERE id=?""", (token,row["id"]))
        return dict(row) | {"lease_token": token}

    def release(self, job):
        # Only the owning worker may relinquish a lease.
        self.db.execute("UPDATE jobs SET lease_token=NULL,lease_until=NULL WHERE id=? AND lease_token=?",
                        (job["id"],job["lease_token"]))

    def advance(self, job, target, payload, error=None):
        current = job["status"]
        if target != "FAILED" and STATES.index(target) != STATES.index(current) + 1:
            raise ValueError(f"Invalid job transition: {current} -> {target}")
        terminal = target in {"QA_PASSED","POSTED","FAILED"}
        n = self.db.execute(f"""UPDATE jobs SET status=?,payload_json=?,error_log=?,updated_at={NOW},
            lease_token=CASE WHEN ? THEN NULL ELSE lease_token END,
            lease_until=CASE WHEN ? THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%fZ','now','+60 minutes') END
            WHERE id=? AND status=? AND lease_token=? AND lease_until >= {NOW}""",
            (target,encode(payload),error,terminal,terminal,job["id"],current,job["lease_token"])).rowcount
        if n != 1:
            raise RuntimeError(f"Worker lost lease for {job['id']}")
        job["status"] = target

    def checkpoint(self, job, payload):
        n = self.db.execute(f"""UPDATE jobs SET payload_json=?,updated_at={NOW},
             lease_until=strftime('%Y-%m-%dT%H:%M:%fZ','now','+60 minutes')
             WHERE id=? AND lease_token=? AND lease_until >= {NOW}""",
            (encode(payload),job["id"],job["lease_token"])).rowcount
        if n != 1:
            raise RuntimeError(f"Worker lost lease for {job['id']}")

    def recipe(self, channel_id, tag, compatibility):
        row = self.db.execute("""SELECT * FROM recipe_cache WHERE channel_id=? AND visual_goal_tag=?
                                  AND compatibility_key=?""", (channel_id,tag,compatibility)).fetchone()
        return dict(row) if row else None

    def save_recipe(self, channel, tag, params, score, history, compatibility):
        # Called in the same transaction as QA_PASSED.
        self.db.execute(f"""INSERT INTO recipe_cache
           (channel_id,visual_goal_tag,winning_params_json,qa_score,iteration_history_json,updated_at,version,compatibility_key)
           VALUES (?,?,?,?,?,{NOW},1,?) ON CONFLICT(channel_id,visual_goal_tag) DO UPDATE SET
             winning_params_json=excluded.winning_params_json,qa_score=excluded.qa_score,
             iteration_history_json=excluded.iteration_history_json,updated_at=excluded.updated_at,
             version=recipe_cache.version+1,compatibility_key=excluded.compatibility_key""",
           (channel,tag,encode(params),score,encode(history),compatibility))
        return self.recipe(channel,tag,compatibility)["version"]

    def record_posted(self,job_id,public_url):
        with self.write():
            n=self.db.execute(f"""UPDATE jobs SET status='POSTED',updated_at={NOW},
                  payload_json=json_set(payload_json,'$.posted_url',?)
                  WHERE id=? AND status='QA_PASSED'""", (public_url,job_id)).rowcount
            if n!=1:
                raise ValueError("Only a QA_PASSED job can be marked POSTED")

    def reserve(self, channel, provider, credits, micro_usd, caps):
        if type(credits) is not int or type(micro_usd) is not int or credits <= 0 or micro_usd <= 0:
            raise ValueError("Paid calls require positive integer credit and cost upper bounds")
        with self.write():
            used = self.db.execute("""SELECT coalesce(sum(tokens_or_credits),0),coalesce(sum(estimated_cost),0)
               FROM usage_log WHERE channel_id=? AND timestamp >= date('now')""", (channel,)).fetchone()
            if used[0]+credits > caps["daily_credits"] or used[1]+micro_usd > caps["daily_micro_usd"]:
                raise RuntimeError(f"Daily budget cap reached for {channel}")
            self.db.execute(f"INSERT INTO usage_log VALUES ({NOW},?,?,?,?)",
                            (channel,provider,credits,micro_usd))
