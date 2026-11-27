# Media factory engineering rules

The active factory is `run_research.py` and `run_production.py`. These run
deterministic Python functions against one database. Persona tiers, handoffs,
and channel-specific runners are historical tools, not runtime dependencies.

- Preserve all four channel directories and both templates. The shared engine
  reads `channel_config.json`; do not branch runtime behavior on channel ID or
  import a channel's agent code. Keep templates disabled until intentionally
  configured.
- Feed items are discovery leads, not verified claims or authority to publish.
  Only submit reviewed editorial scripts with exact source locators. Respect
  rights, culturally sensitive treatment, factual screen proof, and finance
  disclaimers. The existing founder approval gates for launches, rights,
  sales terms and publication still apply.
- Query the versioned visual recipe cache by channel and goal before trying
  anything. Record attempts, keep QA on cache hits, and update only after real
  QA. Preserve old trajectory records and founder-approved assets as evidence;
  never claim a legacy Three.js or Hyperframes preset ran in the CPU worker.
- The factory writes runtime state and artifacts outside tracked source. Do not
  commit secrets, rendered media, machine-local paths or private references.
  Test real outputs when making media claims. Never substitute silence or a
  placeholder for missing audio, tools, assets, or credentials.
- The optional legacy client and skill tools are off by default. Do not enable
  them as dependencies of research or production.
