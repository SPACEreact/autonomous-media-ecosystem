# Prompt Template — Stage 2: Visual & Animation Director (`visual_animation_director`)

Follow Director Mode (`stickman-explainer-director`) and Anti-Slop Direction (`anti-slop-visual-direction`) before rendering:
1. **Continuity Lock:** Lock `visual_style`, `aspect_ratio`, `safe_zone` (central 80% for `9:16`), and `negative_constraints` across every scene prompt.
2. **3-Beat Clip Pacing:** Structure every `gemini-omni-1.2-flash` clip prompt around 3 timed beats: (1) Hook/entrance, (2) Action/contrast, (3) Payoff/transition hold.
3. **Character Continuity:** When character sheets exist (`02_ai_storytelling`), pass `front`, `side`, and `back` reference images via `-i` to `gemini-nano-banana-2.1` and `gemini-omni-1.2-flash`.
4. **Anti-Slop Check:** For SaaS, tech, and finance explainers, enforce 1 primary palette + 1 accent, max 5–7 words per visual callout, and zero generic glowing neon gradient clutter.
5. **Shot Caching:** Record every generated frame/clip in `project.json` so revisions only re-render changed shots.
6. **Vision Trajectory Memory:** Load `vision_starting_preset` from `storyboard.json` first and log every vision-loop iteration's parameters, critiques, and parameter deltas via `loops/vision_memory/trajectory_store.py`.
