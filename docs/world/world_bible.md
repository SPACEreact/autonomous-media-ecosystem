# Kesarganj: the shared world for all four channels

Status: draft for founder review. Nothing here changes runtime behavior yet.
Persona JSON files are untouched until the founder approves the backstory edits
listed at the end.

## 1. The one idea

Four channels, one small Indian town. Kesarganj is a cosy, medium sized river
town that never moves. Every presenter lives in a fixed spot, looks out of a
fixed window, and drinks chai from the same tapri. A viewer who watches one
channel slowly learns the whole town. That shared town is the moat: any one
video can be copied, a lived-in world with four years of continuity cannot.

## 2. The town map (fixed forever)

```
            [Ghat steps + river]          [Old Shiv mandir]
                   |                            |
  [Railway station, platform 2]--- Station Road ---[Clock tower chowk]
                   |                            |
     [Kabir's chai tapri] ---- Bazaar lane ---- [Post office + letterbox]
                   |                            |
     [Vikram's 2nd floor balcony]       [Rhea's terrace room]
     (looks down on the tapri)          (sees the clock tower)
```

Rules:
- Positions, distances and sightlines never change. Vikram can see Kabir's
  tapri from his balcony. Rhea can see the clock tower. Aarav leaves from
  platform 2 and returns there.
- One master isometric pixel map is painted once and every establishing shot
  is cropped from it. Build it at 180x320 tiles per crop to match the studio
  renderer raster.
- The clock tower shows the real IST time of the episode's story. Lighting
  follows that clock: Kabir at 5 pm, Vikram at sunset, Rhea at 9 am, Aarav
  wherever his train lands.

## 3. Shared world systems (the 10x layer)

1. **Shared weather and seasons.** One weather log per day. If it rains in
   Rhea's video, Vikram's balcony is wet that evening and Kabir's tapri has the
   tarpaulin down. Monsoon, winter fog, Holi colour stains on walls, Diwali
   diyas on every ledge. Festivals dress the whole town on the same day.
2. **Cross-over cameos with no extra cost.** The background of every set
   contains the others. Rhea's chai comes from Kabir's tapri in a steel glass.
   Vikram's balcony shot has Kabir's tapri smoke rising below. Aarav waves from
   the train when it passes Rhea's terrace. Reuse the same sprites, so cameos
   are free once the sprite sheets exist.
3. **Recurring townsfolk.** A small cast of silent NPC sprites: Biscuit the
   street dog who sleeps at the tapri, Pinky the school kid on a cycle, the
   postman Sharmaji, the sabziwali aunty. They give the town life and become
   inside jokes.
4. **The letterbox.** Viewer comments become handwritten letters dropped in the
   post office letterbox. Any presenter can open a letter on camera. Top
   commenters get their name painted on the tapri bench. That is community as
   set dressing.
5. **Objects that remember.** Aarav brings one souvenir home from every yatra
   and it stays on his shelf forever (rudraksha from Kashi, a brass bell from
   Hampi). Kabir chalks each finished novel title on the tapri board. Vikram's
   ledger fills up page by page. Long time viewers notice.
6. **The town sound bed.** One shared ambience library: pressure cooker
   whistle, temple bell from the mandir, train horn from the station, kettle
   boil, crows, distant bhajan. Every channel uses the same sounds, so the town
   is recognisable with eyes closed.
7. **Kesarganj Live shorts.** Once a week, a 15 second no-dialogue short from
   the master map: the town at dusk, lights turning on in each presenter's
   window. A cheap, cosy shorts format that advertises all four channels.

8. **Weather marks that persist** (from Codex review). The tailor chalks
   yesterday's monsoon waterline on his shop step. Drying chalk and damp hems
   carry the weather into the next day's episodes on every channel.
9. **Objects that travel between corners** (from Codex review). One dented
   steel tiffin moves from Rhea's mother's kitchen to Vikram's table to the
   tapri. A real photographed lid becomes the pixel sprite on the latch click.
   Repairs and dents stay on sprites forever, like the souvenir shelf.

## 4. Physical reality rules (no floaty things)

- Everything obeys gravity. Feet touch floors, glasses sit on tables, every
  object has a contact shadow.
- Steam rises and fades. Cloth and hair move only with wind or motion. Light
  comes from a visible source: sun, tubelight, diya, screen glow.
- No floating UI cards in open air. Information lives on a physical surface:
  a TV, a phone, a chalk slate, a newspaper, a ledger page, a cardboard sign.
  This replaces the current "floating pixel-art UI cards" in Rhea's persona.
- The camera behaves like a real camera: pans, dollies, rack focus. No
  impossible fly-throughs inside the town. Story worlds (section 5.1) may be
  more cinematic, but still physical.

## 5. The four corners

### 5.1 Kabir Chacha, storyteller (02_ai_storytelling)

- **Who:** 58, runs the chai tapri at the bazaar lane corner. His father
  worked in the family circus, and Kabir still remembers the acts he watched
  as a boy. After the circus closed, Kabir opened the tea stall. He loves
  telling stories and draws on the timing and suspense he remembers from the
  circus. He voices every character himself, and the audience hears him
  "do" the voices.
- **Corner:** blue tarpaulin roof, kerosene stove, aluminium kettle, steel
  glasses, glass jars of rusk and Parle-G, a chalkboard listing finished novels,
  a wooden bench for listeners. Biscuit the dog asleep under the bench.
- **Episode grammar:**
  1. Open on the tapri at 5 pm: chai poured from height, steam rising.
  2. Kabir looks up and starts: "Aaj ki kahani..."
  3. Transition: camera pushes into the steam, steam dissolves into the
     opening frame of the story world.
  4. Story world plays over his VO. When a character speaks, a small inset or
     a quick cut back shows Kabir mid-impersonation (eyebrows up for the
     villain, hunched for the old man). That cut back is the signature.
  5. Cliffhanger: dissolve back through steam to the tapri, Kabir sips, smiles.
- **Story world look per novel:** each public domain novel gets its own look,
  painted once and cached as its own visual goal tag. Ideas: Devdas in warm
  sepia gouache, Dracula in woodcut ink, Sherlock in foggy London gaslight
  pixel, Panchatantra in Madhubani style. The tapri frame stays pixel.
- **Props become story:** the kettle becomes a steam engine, the steel glass
  becomes a goblet. Match cuts tie the town to the tale.

### 5.2 Rhea, the news presenter (01_tech_lifestyle_news)

- **Who:** 23, BSc dropout turned self taught tech reporter. Runs "Kesarganj
  Times" from her terrace room above her parents' kirana shop. Her mother
  shouts for her from downstairs sometimes, on camera. Rhea is the youngest
  in her family and loves uncovering mysteries. When a story doesn't add up,
  she keeps asking questions. That curiosity occasionally lands her in trouble.
- **Corner:** small desk by the window, second-hand laptop, a cheap ring
  light, a phone on a tripod made of books, fairy lights, a cat called Wi-Fi.
  Clock tower visible through the window.
- **Overlay system, physical first:** her news graphics feel homemade but
  sharp. Lower thirds look like printed sticky labels. The ticker runs along
  a hand painted strip. Breaking news uses a red cardboard "BREAKING" sign she
  actually holds up.
- **Real footage rule:** real product footage and screen recordings appear
  inside her laptop or phone screen, or on a small CRT TV on her shelf. This
  satisfies the factory's screen proof rule and stays physical.
- **Signature moments:** she takes a chai sip from Kabir's steel glass before
  the verdict. "Kaam ka hai ya nahi?" (useful or not) is her catchphrase.

### 5.3 Vikram, finance guru (04_finance_wealth)

- **Who:** 35, the eldest sibling in his family. He took on household
  responsibilities as a child after his father became bedridden. He records
  practical finance tips for Instagram from his second floor balcony,
  overlooking Kabir's tapri. He dreams big and hopes his channel takes off.
- **Corner:** plastic chairs, a tulsi pot, clothes line, a steel tiffin, a
  thick cream ledger, a small chalk slate hung on the grill. Sunset behind
  the water tank.
- **Data animation, all physical:**
  - Chalk on the slate, drawn stroke by stroke (hand drawn animation).
  - Coins and matchboxes stacked on the table (3D pixel objects).
  - Ledger pages that turn and fill with ink.
  - Pixel art bar charts painted on the wall of the building opposite.
- **Compliance in the world:** the disclaimer is a yellow sticky note on his
  ledger, always in frame for at least 3 seconds. Respect
  `compliance_rules.md`. Motifs are illustrations, never real data unless
  sourced and labelled.

### 5.4 Aarav, the yatri (03_bhakti_spiritual)

- **Who:** 30, an only child who lives a peaceful life in Kesarganj. His
  father is the pujari at the town's old Shiv mandir, where Aarav grew up
  hearing katha from his grandmother. He dreams of travelling across India
  and making videos about its temples and the stories people tell about them.
- **Corner at home:** a small room with a brass diya, his grandmother's photo,
  a shelf of souvenirs that grows each episode. This is where every episode
  begins and ends.
- **Episode grammar:** home corner, walk to platform 2, train, arrival at a
  real place (Kashi ghats, Hampi, Kedarnath, Rameswaram, Puri), then one of
  three modes:
  - **Katha:** cinematic animated retelling, like Kabir's dissolve.
  - **Yatra report:** news style using Rhea's overlay kit (a cross-over: she
    "produces" his report).
  - **Samvaad:** he sits on the ghat steps and talks to the audience.
  Return to Kesarganj, place the souvenir on the shelf.
- **Breathtaking scenes:** location backgrounds are high detail pixel
  paintings, optionally mixed with real licensed footage framed through the
  train window. Follow `devotional_guidelines.md`.

## 6. Character sprites

- 2D sprites generated with Nano Banana on a flat chroma green background
  (`#00B140`) for clean keying. See `sprite_prompt_pack.md`.
- Built as layered parts so expressions are combinatorial, not one-off:
  head angle (3) x brows (8) x eyes (8) x mouth visemes (9) x hands (10).
  That gives thousands of expressions from about 40 generated pieces per
  character.
- Mouth visemes are driven by the narration audio, so lip sync is automatic.
- Same character reference sheet and seed for every generation to keep the
  face consistent.

## 7. Visual goal tags for the recipe cache

The cache key is `(channel_id, visual_goal_tag)`. Proposed tags:

| Channel | Tags |
|---|---|
| 02_ai_storytelling | `tapri_open`, `steam_dissolve_in`, `story_world`, `kabir_impersonation_cut`, `steam_dissolve_out` |
| 01_tech_lifestyle_news | `rhea_desk_open`, `breaking_card`, `screen_in_laptop`, `verdict_chai` |
| 04_finance_wealth | `balcony_sunset_open`, `chalk_slate_draw`, `coin_stack`, `ledger_turn`, `disclaimer_note` |
| 03_bhakti_spiritual | `aarav_home_open`, `platform2_depart`, `location_reveal`, `katha_cinematic`, `yatra_report`, `samvaad_ghat`, `souvenir_shelf` |
| all | `town_establishing`, `kesarganj_live_dusk` |

## 8. Persona edits awaiting founder approval

- Kabir: from coastal explorer's study to Kesarganj chai tapri, age 58.
- Rhea: from coffee and floating UI cards to terrace room, steel chai glass,
  physical overlays, age 23.
- Vikram: keep balcony, set age 35, add overlook of the tapri and chalk slate.
- Aarav: from fixed temple courtyard to home corner plus yatra locations.
