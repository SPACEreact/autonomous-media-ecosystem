# The Crow and the Pitcher: an internal scene test

This is an original 18-second cut-paper animation that asks one question:
**can you see why the crow can drink, even with the sound off?**
The first shot hides the pitcher interior. The cutaway then holds the angle so
each pebble and each rise of the waterline are visible. The final shot holds
the beak at the water. This is not a founder-approved style recipe.

## Replay through the shared factory

Run from repo root with Pillow and FFmpeg installed as in the
[factory runbook](../../../../docs/factory.md). Use a fresh work directory:

```sh
WORK="$(mktemp -d)"
CH=02_ai_storytelling
python "channels/$CH/factory_examples/crow_pitcher/author.py" --work "$WORK"
python run_research.py --db "$WORK/state.db" --channel "$CH" --seed "$WORK/crow-pitcher.json"
python run_production.py --db "$WORK/state.db" --channel "$CH" --asset-dir "$WORK/assets" --out-dir "$WORK/out"
```

The authoring tool generates three original clips and their hash-pinned
reviewed seed. The common worker assembles captions and narration and runs
the same QA as the other channels. No external model calls or publishing.
The scene timing is 5 seconds for the setup, 8 for the cutaway, and 5 for the payoff.
For visual review, mute the MP4 and check the three rises and the final sip
at phone size. Mechanical QA does not measure audience comprehension.

## Editorial provenance

[The Crow & the Pitcher](https://www.loc.gov/static/collections/childrens-book-selections/articles-and-essays/aesop/012.html),
paragraphs one and two, from [the Library of Congress's 1919 Rand McNally edition](https://www.loc.gov/item/19014083/).
The source edition is identified as public domain in the United States.
The narration and visuals here are newly authored. Credits do not clear
an intended release market; settle that and seek founder approval before
publication.
