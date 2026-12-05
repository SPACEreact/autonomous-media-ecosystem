# आईना — camera grammar for in-engine cutscenes

How the film director (`roam/film-director.mjs`, camera v2) turns cinematic camera language into
in-game camera behaviour, and where each scene of "आईना" is shot. Written after the v1 cut was
rejected for flat, unmotivated camera work, missing lipsync and misplaced dialogue.

## 1. Principles

1. **Every move has a motive.** The camera moves because a character feels something or the
   audience must learn something. It never moves only for decoration.
2. **No dead frames.** Each shot is operated: it is handheld, on a slider that drifts, on a crane,
   or mounted on a prop. A locked-off frame still breathes slightly, like a camera on sticks
   with an operator standing beside it.
3. **Game-cutscene readability.** The camera stays close to the characters: over-the-shoulder
   dialogue, eye-level singles, and motivated push-ins on beats. Establish the place at the start
   of each scene, then stay in coverage. Wide shots return only to show isolation or an ending.
4. **Prop-tied energy, sparingly.** One mounted or whip move per scene at most. Kingsman's camera
   takes part in the action, but every frame stays readable: the subject stays near the centre,
   and the horizon only banks when the prop banks.

## 2. Handheld: a physical operator, not sine waves

Real handheld motion comes from a body holding a weight. The model (`operatorShake`) layers
smooth gradient noise (fbm), so the motion never visibly loops:

| layer | frequency | what it moves | scales with |
|---|---|---|---|
| breathing | 0.24 Hz (up to ~0.4 Hz in panic) | pitch ±0.22°·e, height ±6 mm·e | energy e |
| body sway | ~0.4 Hz | yaw ±0.55°·e, roll ±0.4°·e, lateral ±12 mm·e | e |
| micro tremor | ~3 Hz | yaw/pitch ±0.05°·e | e |
| footsteps | 1.85 Hz | bob down 11 mm, roll ±0.35°, pitch on heel strike | camera travel speed (or `walk`) |
| jolts | 9 Hz damped spring, decays in ~0.5 s | pitch, height, roll kick | scripted `jolts`, scene impacts |

The operator also lags: `follow` is the lag time of a spring on position and aim, and
`overshoot` (ζ < 1) lets a fast pan overshoot and settle, like a person re-framing a running
subject.

Energy scale (`handheld:`): 0.12 = breathing on sticks (every shot gets this), 0.3 = calm
handheld, 0.6 = tense, 1.0 = urgent, 1.4–1.6 = panic or chaos.

## 3. Emotion → move → engine parameters

| emotion / story need | cinema move | engine |
|---|---|---|
| attention, realisation building | slow push-in | `drift: 0.05–0.15` or `from/to` closer, `ease: 'in'` for dread |
| isolation, loss, shame | pull back / rise away | `drift: -0.1`, crane `to` higher and further, wider lens |
| shock, the world tilts | dolly zoom | `mmTo` + `dollyZoom: true` |
| power, arrogance | low angle, wide lens close | from z 0.3–0.6, 24 mm |
| smallness, humility | high angle, longer lens | from above eye line, 50–85 mm |
| urgency, panic | handheld running, short lens | `handheld: 1.0–1.4`, 24–28 mm, `follow` 0.25 |
| violence, impact | camera kick and whip | `jolts`, `whip` on the cut after |
| speed, machines | mounted on the vehicle | `from: { prop, offset }`, `mountRoll` |
| intimacy, conversation | over-the-shoulder, 50–85 mm, shallow focus | OTS offsets, f/2, `rack` |
| revelation of a link | rack focus | `rack: { to, after, dur }` |
| passage of time | slow crane or orbit | `orbit` with `radiusTo` / `heightTo` |

## 4. Dialogue and sound placement

* Each spoken line is a voice cue `[t, id, actor]` on the script. The actor's mouth is driven from
  that line's analysed track (jaw, width, sibilance at 30 fps), and the head nods on stressed
  syllables.
* The camera is on the **speaker** when a line starts, except for deliberate reaction shots
  (old man's line → Ramdin's face in the final scene). Cuts fall in pauses between lines.
* Actions sync to the words: "रुको! ट्रैक्टर वाले" is the wave, "लो, पानी पियो" is the lota,
  "यह रकम" is the envelope.
* Rain, the car engine, the crash, and the tractor are synthesised SFX cues placed at the events
  that cause them. They are not placeholders.

## 5. Locations (scouted in engine)

| scene | set | why |
|---|---|---|
| 1 field | wheat strip at 70,173 below the highway ramp | the road is visible from the field, so the cars can tower over him |
| 1b tapri | Kabir's tea stall 72,94 | an open counter and a canopy make natural OTS frames |
| 2 crash | ramp bend, tree at 59,180 | the car comes down the ramp, and the bend gives a skid line into the tree |
| 2 hospital | road south of the turnoff, 52,138 (hospital façade prop) | the tractor drives from the bend to it |
| 2b reward | Ramdin's farmhouse 63,157 | home, which closes the circle with his porch in part 4 |
| 3 wealth | two-storey pakka house 78,100 and the bazaar lane 57,119 | his house on the main road, and a market where people salute him |
| 4 mirror | the same house and its frontage (his "parking") | the place he owns is where he is confronted |
