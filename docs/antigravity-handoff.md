# SPACE ↔ Antigravity handoff

Status: briefs ready. No model reply has been confirmed. This public document
is the common brief, not a live bridge or a record of a model agreeing to work.

## Working agreement

- Review the same baseline: `26b5c404d7229a34e57673810b112ffe30618fd4`. Start with [the factory runbook](factory.md).
- Work read-only for this round. Don't edit the repo, start paid jobs, publish,
  or access private files, browser profiles, credentials, chat history, or footage.
- Return findings in your Antigravity chat. Name the model and baseline you used.
  Give repository paths or primary source links and say what you actually checked.
  Suggestions are not authorization to run a command or make changes.
- SPACE will compare findings, verify independently, and propose the smallest
  useful next change. One review round first. Don't duplicate the other brief.

## Claude: factory reliability

Review [run_research.py](../run_research.py), [run_production.py](../run_production.py),
[factory_state.py](../loops/common/factory_state.py), and
[test_shared_factory.py](../tests/test_shared_factory.py). Identify at most two
operational gaps that can affect the durable queue, retry behavior, or budget.
The existing tests already cover feed outages, unavailable private clips, and
a renderer preflight failure. Don't repeat these unless there's a distinct case.

For each finding: file and line, user-visible symptom, preconditions, and a
small regression test using only local fixtures. Separate confirmed source
behavior from assumptions. Don't change anything yet.

## Gemini: Rhea's real-screen shot

Use [Rhea's iPhone battery brief](../channels/01_tech_lifestyle_news/briefs/BRIEF-01_T-tech-001.json),
[Apple's battery guidance](https://support.apple.com/en-in/120745), and
[the factory's reviewed footage workflow](factory.md#add-reviewed-screen-footage-to-a-scene).
Propose the shortest shot list that shows the actual Settings → Battery tap
path at readable phone size. Include timing, the crop, and a fallback if the
'Ongoing iOS Update' notice is absent. Distinguish recorded evidence from an
illustration and note what still needs real footage. Don't generate a fake
settings screen, access anyone's device, or start a media run.
