# Operating the shared media factory

The four active channel configs and two disabled templates are the only channel
definitions for the new worker. They specify sources, scoring rules, visuals,
voice, aspect ratio, daily budget and editorial restrictions. The root entry
points do not import Tier 1–3 agents, old engines, or cross-tier handoffs. Older
implementations, films and vision trajectories are retained for reference. Their
machine-specific commands are not covered by the new runtime or its budget gate;
do not schedule them.

## Prerequisites

Python 3.11+ with SQLite JSON support, `pip install -r requirements-factory.txt`,
and FFmpeg/ffprobe on PATH. Production requires FFmpeg with `libx264` and
`libflite`; missing tools hard-fail. The local voice is synthetic offline
English narration, not studio or Hindi voice generation. Pillow draws
layers and parallax at 270×480; FFmpeg streams them to 540×960, 24 fps with
two encoder threads and AAC. The factory does not invoke GPUs, Chromium,
Three.js, paid media generation, or publishing APIs.

## Research and editorial review

```sh
python run_research.py --channel all
```

The worker uses feed metadata, not full articles. Rhea discovers Apple
Newsroom items and Vikram discovers RBI press releases. RBI headlines are
leads, not personal financial guidance. Use the regulator's underlying
notice and check its scope before writing. Storytelling and Bhakti use
reviewed local seeds until reliable live feeds are configured. RSS/Atom parsing is capped and
canonical links dedupe per channel. A feed outage is isolated: existing
leads, healthy sibling feeds, and later channels still run. Inspect the
per-feed JSON results and nonzero exit status for a partial failure. The
default is free deterministic
scoring. With `--paid-scoring` the worker optionally makes one real OpenAI
Chat Completions request per nonempty RSS batch per channel. Set
`OPENAI_API_KEY`, `MEDIA_SCORER_MODEL` (a low-cost model supporting JSON
mode), and `MEDIA_SCORER_MAX_MICRO_USD_PER_CALL` to a conservative maximum
dollar cost expressed in millionths of USD. That is the amount reserved,
not a live billing quote. Increase both daily limits in the relevant
channel config to opt in. The default is zero for both.

SQLite reserves conservative token units and the configured cost **before**
the request, atomically against both daily limits, in UTC. It keeps the
reservation even on timeouts or malformed responses to avoid undercounting.
Configure provider-side spend caps too: the ledger cannot enforce costs if
the operator supplies an inaccurate per-call price. Do not share one budget
across multiple independent DB files. The paid adapter is not needed to
render the examples.

A high score never makes a feed claim true. Keep a separate reviewed seed
with a source URL, exact source locator and reviewed wording for each scene.
Submit it explicitly via `--seed file.json` and `--channel <id>`. This
authorizes queueing for local production, not channel launch or publication.
The worker checks that the wording matches, not that the claim is true.
For an RSS lead, list the scored items, then attach the seed to the existing job:

```sh
python run_research.py --channel 01_tech_lifestyle_news --list-leads
python run_research.py --channel 01_tech_lifestyle_news --lead JOB_ID --seed reviewed.json
```

This preserves the original job ID, URL, score and first-seen feed provenance
(including publication and update times when supplied). Explicit review makes the original
job eligible even if its discovery score was low; it does not rewrite that
score. An identical submission is safe to replay. A different review cannot
replace a submitted or claimed script. Use `--seed` without `--lead` for
standalone ideas. Standalone submissions do not fetch feeds or score the
backlog, even without `--offline`. The result lists each submitted job ID,
current status and queue eligibility. An identical pending seed from an older
worker is safe to resubmit, and an identical completed seed is not requeued.
Use a versioned source ID if you intentionally want a distinct new script.
Leads inserted before the provenance change may lack feed/date metadata.

Financial disclaimers and rights notes are enforced where configured. The shared
motifs are illustrations, never evidence of a real app screen or chart.

## Add reviewed screen footage to a scene

For a scene that needs actual proof, add this optional member to its reviewed
seed. Use the exact hash of the approved clip and record the capture/review
context. A scene with no `local_clip` uses the channel's original illustration.

```json
"local_clip": {
  "path": "tech/battery-settings.mp4",
  "sha256": "<64 lowercase hex digits>",
  "review_note": "Consent, model, OS and redactions reviewed"
}
```

Keep originals out of Git. Give the worker a private read-only asset location
using `run_production.py --asset-dir /path/to/private-assets`. Paths must be
relative MP4 files below that directory. Clip audio is discarded; reviewed
narration remains the only audio. Supply a trimmed clip of at least the full
scene duration (max 48 MiB). Clips are staged locally and shown in a
letterboxed window above captions. Missing, changed, undecodable, or too-short
clips are skipped without consuming an attempt; restore the reviewed bytes
and rerun. One unavailable clip does not hold up other reviewed jobs. A
worker reports blocked IDs and reasons on stderr and continues looking for
ready work, up to 50 skipped IDs. It exits nonzero if there were any blocked
jobs, even when stdout lists successfully completed jobs.
Changing the source clip requires a new reviewed seed or an explicit version.
The clip hash stays with the job, not with the reusable visual recipe.

For [Rhea's battery brief](../channels/01_tech_lifestyle_news/briefs/BRIEF-01_T-tech-001.json),
record Settings → Battery on an iPhone with the owner's permission. Keep
personal details and notifications out of frame, record the model and iOS
version, and crop the tap target for readability. If the update notice isn't
visible, use a plainly illustrative scene and keep the conditional wording.
Do not substitute a fabricated Settings screen. No actual iPhone capture
is included here; the media integration test uses a colored test clip.

## Real Bhakti replay

Choose a fresh database to see the miss. Run all four commands in order:

```sh
CH=03_bhakti_spiritual
DB=state.db
python run_research.py --channel "$CH" --db "$DB" --offline --seed "channels/$CH/factory_examples/work-and-outcome.json"
python run_production.py --channel "$CH" --db "$DB" --limit 1
python run_research.py --channel "$CH" --db "$DB" --offline --seed "channels/$CH/factory_examples/action-not-inaction.json"
python run_production.py --channel "$CH" --db "$DB" --limit 1
```

The first candidate is the configured baseline. Its caption contrast is
below 4.5:1; the worker raises the panel contrast and checks again. The
winning settings are promoted only after the real MP4 passes stream
duration, resolution, frame count and per-scene non-silent narration checks.
The second seed has different narration with the same visual goal. It uses
that recipe directly, with QA still on. Verify both outputs at the reported paths:

```sh
python -m unittest discover -s tests -p test_shared_factory.py -v
```

## Finance: rehearse the same-job feed handoff

The internal bank-account safety example shows the path from an RBI lead
to a local MP4, not a finished channel episode. Its timely discovery reference
was RBI release [2026-2027/1584](https://www.rbi.org.in/SCRIPTS/BS_PressReleaseDisplay.aspx?prid=64062).
The short uses the RBI's evergreen BE(A)WARE advice (item 14), not the new
rule's effective date, and includes the configured educational disclaimer.

```sh
CH=04_finance_wealth
DB=finance-example.sqlite
python run_research.py --channel "$CH" --db "$DB"
python run_research.py --channel "$CH" --db "$DB" --list-leads
# Only select the listed RBI item whose URL ends in prid=64062.
python run_research.py --channel "$CH" --db "$DB" --lead JOB_ID --seed "channels/$CH/factory_examples/bank-account-safety.json"
python run_production.py --channel "$CH" --db "$DB" --limit 1
```

The feed is rolling. If this release is no longer listed in a fresh database,
use the seed without `--lead` to rehearse only local production. Do not
attach the script to an unrelated live item.

## State, cache and worker deployment

- Jobs advance from discovery to scoring, script, assets, render, QA, and
  optional manual publication. Runtime errors after claim record FAILED and
  a reason. Research failures keep candidates pending for the next run and
  record a failure note for claimed jobs. There is no uploader. Only after
  a human verifies the actual public link, record it with
  `python record_posted.py --job ID --verified-url HTTPS_URL`.
- The cache key is `(channel_id, visual_goal_tag)`; a fingerprint of engine
  revision and relevant channel settings invalidates incompatible matches.
  The recipe stores exact layout, lighting, caption blend, and FFmpeg settings;
  its prompt template records visual direction, not an image-model call.
  Lookup happens before any trials. A failed hit is logged and retuned,
  with at most four total attempts (one initial attempt plus three retries).
  Job payloads keep each attempt; the winning history, version and QA score
  are recorded transactionally with QA_PASSED. Old artistic trajectories
  are preserved but not silently promoted into a different renderer.
- Keep `state.db` on durable **local** storage with its SQLite WAL/SHM
  files during operation; use SQLite backup for consistent snapshots. Worker
  leases prevent concurrent claims and permit expired jobs to be recovered.
  Run cron on a small VPS with persistent storage, or use a single-writer
  hosted worker with an equivalent durable volume. Do not use ephemeral
  Actions runners with a new DB each run or share WAL across network mounts.
  A future Turso/Supabase adapter should preserve atomic claims, compare-
  and-update transitions, deduplication and budget reservations.
- Use the same worker commands on a laptop or in a cloud runtime. Keep
  FFmpeg and visual backends behind `loops/common/factory_media.py`.
  Colab/Three.js dispatch and remote artifact sync are not implemented.
  Do not copy a live SQLite file to Colab; use a stopped-writer backup
  or add a remote state adapter first.
- Set `MEDIA_TELEGRAM_WEBHOOK_URL` to the Telegram Bot HTTPS
  `sendMessage` URL and `MEDIA_TELEGRAM_CHAT_ID` for failure alerts.
  Without them errors still log to stderr and return nonzero. A configured
  but failing alert is logged independently. No tokens or provider response
  bodies go in notifications.
- The legacy client and skills entry points are disabled unless explicitly
  opted in with `MEDIA_ENABLE_CLIENT_LOOP=1` or
  `MEDIA_ENABLE_SKILL_FINDER=1`. Neither belongs to the shared worker.
