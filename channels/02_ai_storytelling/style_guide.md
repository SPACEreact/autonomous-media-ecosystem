# Channel Style Guide — 02 AI Storytelling (Stickman Cinematic)

## Render Engine: `stickman_cinematic`
Powered by `.agents/skills/stickman-explainer-director/SKILL.md` (adapted from `kaomei/stickman-video-director`):
- **Style Variants:** `amber_noir` (mysteries like *Sherlock Holmes*), `historical_cartoon` (classics & epics), `minimal_ink_cinema` (philosophical parables like *The Art of War*), `cozy_fable` (*Panchatantra*).
- **Director Mode First:** Generate `director_treatment.json`, `continuity_lock`, and 3-beat-per-scene choreography before spending live render quota.
- **3-View Character Sheets:** Populate `front`, `side`, and `back` reference images in `character_sheets/*.json` and pass them via `-i` to preserve uniform stroke weight, silhouette, and prop continuity.

## Copyright & IP Rule (Non-Negotiable)
- Only adapt **verified public-domain** novels/works (`public_domain_verified: true`) unless explicit CEO clearance (`GATE-03`) is attached.
- Credit the original public-domain work and author in episode metadata.
