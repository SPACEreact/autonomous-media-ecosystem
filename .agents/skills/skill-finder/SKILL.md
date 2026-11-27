---
name: skill-finder
description: >-
  Use this skill whenever an agent encounters a recurring bottleneck, manual step,
  new content format, or new Google Ultra capability to log a Capability Gap Ticket,
  search local and official skill libraries, evaluate candidate skills in an isolated
  sandbox, enforce CEO escalation gates, and register approved skills in config/skill_registry.json.
---

# Skill-Finding Skill (Self-Expansion Protocol)

**Owner:** `head_of_systems` (Tier 2 — Head of Systems & Expansion)  
**CLI Entrypoint:** `python loops/skill_finder/skill_finder.py`

## Five-Step Autonomous Protocol

1. **Gap Detection (`log-gap`):**
   Whenever any agent hits a recurring bottleneck, manual step, new content format, or new Google Ultra capability, log a structured `CapabilityGapTicket`:
   ```powershell
   python loops/skill_finder/skill_finder.py log-gap --raised-by head_of_creative --gap-type recurring_bottleneck --summary "Short summary" --details "Exact bottleneck and target outcome" --target-tiers tier2,tier3
   ```

2. **Autonomous Skill Search (`search`):**
   Search `config/skill_registry.json`, workspace `.agents/skills/`, built-in skills, and installed plugins (`~/.gemini/config/plugins/*/skills/*`) for matching skills:
   ```powershell
   python loops/skill_finder/skill_finder.py search --ticket GAP-YYYYMMDD-XXXX
   ```
   If no local skill matches, the ticket logs structured queries for `search_marketplace` or `gemini_search_docs` (via `gemini-api` docs MCP).

3. **Evaluation & Sandboxing (`evaluate`):**
   Test any candidate skill or script in an isolated temporary directory via `loops/skill_finder/sandbox_runner.py`:
   ```powershell
   python loops/skill_finder/skill_finder.py evaluate --ticket GAP-YYYYMMDD-XXXX --candidate-name "<name>" --candidate-path "<path>" --test-cmd "python test_candidate.py"
   ```

4. **CEO Escalation Rule (Hard Gate — `GATE-04`):**
   `ceo_escalation_rules.json` automatically inspects metadata, candidate files, and flags for:
   - New **paid external accounts** (outside Google Ultra)
   - **Irreversible publishing permissions** (live social/YouTube/email sends)
   - **Legal or financial commitments**
   If any rule triggers, ticket status becomes `PENDING_CEO_APPROVAL` and `register` **refuses** to integrate until `--ceo-approved` is explicitly passed after Tier 0 sign-off.

5. **Integration & Registry Update (`register`) + Weekly Audit (`audit`):**
   ```powershell
   python loops/skill_finder/skill_finder.py register --ticket GAP-YYYYMMDD-XXXX
   python loops/skill_finder/skill_finder.py audit
   ```
   Approved skills are written to `config/skill_registry.json` and immediately available to target Tier 2 and Tier 3 agents.
