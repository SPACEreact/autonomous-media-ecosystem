# Skill-Finder & Self-Expansion Engine

Owned by `head_of_systems`. Implements Section 5 of the Master Specification:
- `skill_finder.py` — Gap ticket lifecycle (`log-gap`, `search`, `evaluate`, `register`, `audit`).
- `sandbox_runner.py` — Isolated temporary-directory execution + static CEO escalation policy scanning.
- `ceo_escalation_rules.json` — Declarative triggers requiring Tier 0 CEO approval.
- `spawn_channel.py` — Section 5.2 modular channel-spawning CLI.
