# Kesarganj sprite prompt pack (Nano Banana)

Status: prompts only. Nothing has been generated. Every command below is a paid
Google AI Studio call. Run each with `--dry-run` first and get founder approval
before removing it.

## Generation order

1. One reference sheet per character (front, 3/4, side, full body).
2. Feed that sheet back with `--input` for every part, so the face stays the
   same. Generate parts on the same chroma background.
3. Key out `#00B140`, slice parts, register them in a per-character layer map.

Approximate pieces per character: 1 sheet, 3 heads, 8 brows, 8 eyes,
9 mouth visemes, 10 hand poses, 4 body poses. About 43 images per character,
172 for the cast. Price check with the dry-run `--usage` output before running.

## Shared style block (prepend to every prompt)

```
2D pixel-art character sprite, 1990s Indian hand-painted signboard warmth
meets modern pixel art, clean 1px dark outline, limited warm palette,
soft cel shading with a single light source from upper left, grounded
weight and natural posture, no motion blur, no floating effects.
Flat solid chroma key green background #00B140, no shadows on background,
no green anywhere on the character, full figure centered with margin.
```

## Character reference prompts

**Kabir Chacha (58, storyteller):**
```
Character reference sheet, four views (front, three-quarter, side, back) of
Kabir, a 58 year old North Indian chai tapri owner and former theatre actor.
Salt and pepper hair, thick expressive eyebrows, trimmed grey beard, kind
deep-set eyes, laugh lines. Faded maroon half-sleeve kurta, checked gamcha on
shoulder, rolled up sleeves, steel watch, chappals. Theatrical, warm presence.
```

**Rhea (23, news presenter):**
```
Character reference sheet, four views of Rhea, a 23 year old Indian woman who
runs a homemade tech news channel. Shoulder length wavy black hair in a loose
clip, round thin metal glasses, small nose stud, bright curious eyes. Oversized
mustard cotton shirt over a white tee, jeans, a wired earphone around her neck.
Smart, quick, a little sarcastic.
```

**Vikram (35, finance guru):**
```
Character reference sheet, four views of Vikram, a 35 year old Indian former
bank manager. Neat short hair, light stubble, calm confident eyes, slight smile.
Light blue half-sleeve formal shirt with sleeves folded, dark trousers, steel
chain watch, reading glasses tucked in pocket. Older-brother warmth, grounded.
```

**Aarav (30, yatri):**
```
Character reference sheet, four views of Aarav, a 30 year old Indian traveller
devotee. Medium wavy hair, short beard, faint sandalwood tilak, gentle eyes.
Off-white cotton kurta, saffron stole, canvas sling bag, rudraksha bracelet,
worn walking sandals. Serene and grounded, not preachy.
```

## Part prompts (repeat per character with `--input <sheet>`)

- **Brows (8):** neutral, raised both, raised one, knitted angry, sad inner up,
  skeptical, surprised high, soft relaxed.
- **Eyes (8):** open, half lidded, closed smile, wide shock, side glance left,
  side glance right, squint laugh, teary.
- **Mouth visemes (9):** rest (closed), A/I, E, O, U, M/B/P, F/V, L/T/D, smile
  closed.
- **Hands (10):** holding steel chai glass, pointing, open palm explaining,
  counting on fingers, namaste, chin rest, waving, holding phone, writing with
  chalk, both hands raised story gesture.

Template:
```
Same character as the input reference sheet, isolated <PART> only:
<VARIANT>. Front facing, same scale and line weight as the reference.
<shared style block>
```

## Command shape (dry run)

```powershell
gemini-api image "<prompt>" --input docs/world/refs/kabir_sheet.png --aspect-ratio 1:1 --image-size 1K --out out/sprites/kabir/ --dry-run
```

Generated images and sprite sheets are rendered media: keep them under `out/`
or a private asset directory, never in Git.
