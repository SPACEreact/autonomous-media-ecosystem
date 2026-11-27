# Client Brand Guidelines — Template

## 1. Core Value Proposition & Audience
- **Client:** `{{CLIENT_NAME}}`
- **Vertical:** `{{VERTICAL}}`
- **Primary Offer / CTA:** `{{CTA_URL}}`

## 2. Tone & Prohibited Language
- Keep claims verifiable against client-approved product docs.
- Avoid unsubstantiated superlatives or competitor defamation.

## 3. Visual & Audio Identity
- Reference approved logo/product screenshots via `-i` when generating frames in `gemini-nano-banana-2.1`.
- Maintain strict aspect ratio (`9:16` paid social / `16:9` landing & YouTube) and burn in clean captions.

## 4. Anti-Slop Design & Motion Checklist (`.agents/skills/anti-slop-visual-direction`)
- [ ] Industry palette locked (1 background, 1 neutral surface, 1 high-contrast accent; zero generic purple-cyan AI gradients)
- [ ] Maximum 2 font families and >= 4.5:1 caption/callout contrast
- [ ] Every video clip structured into 3 timed beats (hook -> product transformation -> outcome)
- [ ] Shot caching enabled via `project.json` for targeted frame-level client revisions

