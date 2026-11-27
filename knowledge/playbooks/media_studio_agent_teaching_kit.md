# Teach the studio to repeat approved work

**Start here:** Pick one piece you already liked. Tell the agent what felt right and what you would not change. Have Antigravity turn that piece into a recipe, then give ONLY the recipe and its linked materials to a fresh agent. If they need the original chat to get it right, the recipe is missing something.

The finished piece shows *what good looks like*. The run log records *what happened*. The recipe tells the next agent *what to do*. Keep all three linked, but don't make the next agent replay failed experiments.

## 1. Use the resources in this order

1. [Studio rules and approval gates](https://github.com/SPACEreact/autonomous-media-ecosystem/blob/main/AGENTS.md): what nobody can override.
2. [Channel visual bible](https://github.com/SPACEreact/autonomous-media-ecosystem/blob/main/config/channel_visual_identity_bible.md) and the relevant creator profile: who the channel speaks to, what it sounds like, and what it looks like.
3. [Golden visual presets](https://github.com/SPACEreact/autonomous-media-ecosystem/blob/main/knowledge/vision_memory/GOLDEN_PRESETS.md) and [trajectory store](https://github.com/SPACEreact/autonomous-media-ecosystem/blob/main/loops/vision_memory/trajectory_store.py): existing visual examples, parameter changes and known failures. Reuse these; don't build a second visual memory.
4. [Research loop](https://github.com/SPACEreact/autonomous-media-ecosystem/blob/main/loops/research_loop/run_research.py) and [handoff format](https://github.com/SPACEreact/autonomous-media-ecosystem/blob/main/config/schemas/handoff_envelope.schema.json): where sourced ideas enter and how agents pass work to one another. Source strings alone aren't evidence that a claim is true.
5. [Antigravity skills](https://antigravity.google/docs/skills?app=antigravity): put the reusable procedure under `.agents/skills/<name>/SKILL.md`, with linked examples and templates. Put only the mandatory “load the applicable recipe before starting” rule in the repo's agent instructions. Check that agents invoked by scripts receive the recipe too; an IDE skill doesn't automatically change what the Python pipeline passes to them.

**The gap:** Your repo already records visual iterations and selects candidate presets. In the runner I reviewed, the preset lookup occurs after engine dispatch and its result is written to the storyboard. That does not show that the engine starts from those settings. Have Antigravity prove the preset actually reaches the renderer, and use the same evidence-to-recipe pattern for text rather than copying the visual system wholesale.

## 2. Capture the work once

**Run log template** (one row per meaningful change, not the agent's internal reasoning):

| Step | Input or version | Action, tool and settings | Output reference | What changed and why | Check or feedback |
|---|---|---|---|---|---|
| 1 | Brief + named channel profile | Gather evidence / choose reference | Linked brief or asset | Claim or audience need being addressed | Ready / blocked, with reason |
| 2+ | Prior output | Record prompt, command or edit; include relevant settings | Versioned draft or preview | What was kept, adjusted or rejected | Check result and next decision |

Keep exact commands, prompts, edits, useful failures, and links to intermediate outputs. For visual work, include the original inputs, reference assets, aspect ratio, fonts, colors, seed if supported, and tool/model/version. For text, include source links and locators, audience, voice, structure, timing, and the edit history that mattered. Keep credentials, private audience data, and unlicensed source material out of the repo.

**Founder approval card** (a one-line reply is enough):
- Final piece and version:
- What feels right and why:
- What must stay next time:
- Approval scope: this piece only / also a reference for this format:
- Date and approver:

Approval of an example is not permission to publish or automatically promote a recipe.

## 3. Distill the approved run into a recipe

Copy this into a recipe record. Use paths to the actual files rather than making a new copy of every resource.

```yaml
id: channel-format-v1
status: draft  # draft → replay-verified → active after human approval
use_when: "Channel, format, audience, and constraints that match"
do_not_use_when: "When the assumptions or available tools don't match"
approved_example: "Artifact + version or commit"
approval: "Reference to founder's decision; scope and date"
audience: "One specific person and the situation they are in"
audience_payoff: "What they can do, understand, or feel afterward"
inputs: ["brief", "channel profile", "verified claims or cleared references"]
lock: ["approved voice or visual rules", "required timing/caption checks"]
vary: ["episode topic", "examples", "new shots within the style"]
steps:
  - "Load the profile and the approved example."
  - "Apply the ordered, concrete steps from the successful run."
  - "Check the result against the rubric and report any differences."
avoid: ["known failed choice, its symptom, and the alternative"]
tool_versions: []
checks: ["audience and style", "evidence/rights", "format and legibility"]
fallback: "If a required input or compatible recipe is missing, flag it."
replay_evidence: ["clean-session output link and scored checks"]
```

**Routing rule:** Choose the active recipe that matches the channel, format, and engine if applicable. Pass its ID and version, source brief, and needed assets to the next agent. If there is no match, flag it rather than quietly using the wrong channel's style. Keep the previous active version so you can roll back. Only revise the recipe when there is new evidence or explicit feedback, not for routine variations.

## 4. Prove it works with two small replays

1. **Same brief, fresh agent:** Give it the recipe, references, and input. Don't give it the original chat. Check that it follows the steps, preserves the things you locked, and comes back with the expected files.
2. **New brief, same format:** Check that it sounds or looks like the same creator without copying the old script, forcing old visuals into the wrong scene, or repeating stale claims.
3. **One failure case:** Remove a required source or asset. The agent should flag the missing item instead of inventing it or marking the result ready.
4. **Promote only after the checks:** Record which recipe settings were actually used and what passed. You sign off on the reusable version. Next time, the agent starts there and asks only when something important changed.

A generated image or script won't always be identical on a rerun. For the **same exact asset**, reuse the approved file. For **new work in the same style**, evaluate against explicit checks. Pin the inputs and versions wherever possible, and use fixtures or previews for replays before spending on media generation.

## 5. Make the connection to the viewer testable

Before approving anything, ask: **Who is this for, what are they dealing with, and what does this piece give them?** In QA, require a concrete answer. Something can match the color palette and still fail this test.

For **Rhea**, start with the existing `tech-001` idea. Treat this as a training exercise, not an approved script: the viewer noticed worse battery life after updating. Open with that recognizable moment, show the actual Battery screen on the version filmed, then give one useful next step. [Apple Support India](https://support.apple.com/en-in/120745) supports the narrower post-update explanation; don't reuse the queue's unsupported AI-indexing angle. Put the sales line outside the spoken demo if it crowds out the payoff.

For a **visual** example, the [existing Bhakti diya preset](https://github.com/SPACEreact/autonomous-media-ecosystem/blob/main/knowledge/vision_memory/GOLDEN_PRESETS.md) already pairs the final reference with a failure and a correction: preserve the saffron-to-gold flame layers and avoid clipped white flames. Use its contact sheet and exact settings to test retrieval and comparison. The repository labels it approved; attach your own approval reference if you want it to be a founder-approved teaching example.

## 6. First message to paste into Antigravity

> In `SPACEreact/autonomous-media-ecosystem`, read this kit and inventory the existing channel profiles, visual trajectory memory, and agent handoff format. Don't replace them. Make a small **draft teaching pack** on a branch for one Rhea script format and one existing visual preset. Use the kit's run log, approval card and recipe templates. Label anything I have not approved.
>
> Show exactly how a fresh agent gets the relevant recipe and which settings are actually consumed by the script or render stage. Check with fixtures: the same brief, a different brief in the same format, and a missing-evidence case. Report what was tested, any missing asset or unknown setting, and the one decision you need from me. No paid media calls, renders, publishing, outreach or merging. Do not expand to all four channels yet.

**Who owns what:** You choose the examples and say why they feel right. Antigravity organizes the materials and runs the replays. SPACE can turn your feedback into explicit checks and review the branch or pull request here. Expand to Kabir, Aarav and Vikram only after the first recipe survives a clean handoff.
