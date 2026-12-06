# Kesarganj film mode

Shooting video inside the game uses a separate path from normal roam mode. A shot script drives
actors, a physical camera and a film grade on one continuous clock. The shots cut against that
clock, so continuity across cuts is exact.

## Use it

- **Phone or desktop (live preview):** open the 🎨 Look drawer, pick a film, then press 🎬 Shoot.
  Tap the screen to stop. You can also open the page with `?film=farmer-returns`.
- **Final video (offline, every frame, with motion blur and sound):**

  ```bash
  node film-shoot.cjs --url http://localhost:8822/index.html --film farmer-returns --out farmer.mp4 --w 1920 --h 1080 --samples 3
  ```

  `--url` can be the live Pages site. Add `--gpu` on a machine with a GPU; without it, the
  shoot falls back to SwiftShader, which is slow but gives the same image.

## What the system does

| Problem | How film mode handles it |
|---|---|
| Characters walking out of walls | A navigation grid is baked from the real scene triangles: walls, trunks, the windmill and the farmhouse. A* routes through door gaps and keeps clear of walls. The route is string-pulled and smoothed. |
| Sliding, robotic walking | Walk speed is matched to the stride measured from the walk clip. Starts, stops and turns accelerate. The actor turns before striding off. The head looks along the path. |
| Fake tool motion | The tool is keyed in five phases (raise, hang, strike, drag, settle) with anticipation and impact easing. Both arms are solved with two-bone IK onto the handle. Legs use IK to keep the feet planted while the hips drop, and the spine bend is spread over three bones. Fingers curl around the handle. The tool is fitted to the actual palms every frame. |
| No expression | An expression layer on the face rig (calm, content, smile, focused, tired, worried) drives brows, lids and mouth. Breathing rate rises after work. |
| No cinematic camera | Each shot sets a focal length (Super 35 gate), f-stop, focus target and rack focus. Moves are static, dolly, crane, track, orbit and handheld. A damped operator follow is used, and cuts snap. |
| Flat image | Depth-of-field bokeh from the depth buffer and lens profiles (cooke, anamorphic, helios, macro, clean). Anamorphic squeeze, streaks and the 2.39 gate; halation, distortion, CA and natural vignette. Grades: `morning`, `kodak2383`, `golden`, `monsoon`, `bleach`, `night`, `neutral`. ACES is followed by a print-style grade (CDL, split tone, contrast), with per-frame grain and gate weave. |
| Empty macro shots | Soil clods, pebbles and straw are scattered around the work area. Each strike throws soil and dust, and soil stays in the hand during the inspect action. |
| Sound | Ambience, footsteps at measured foot contacts, and hoe impacts are mixed from the film's event log. Only the repository's existing audio files are used. |

## Writing a script

Scripts live in `FILM_SCRIPTS` in `film-director.mjs`.

- **`marks`** are named ground points. A `z` value is height above the ground.
- **Actor actions:**
  - `idle`, `look` (`at`)
  - `walk` and `step` (`to`, `speed`, `faceYaw`)
  - `ready`, `hoe` (`strokes`)
  - `wipeBrow`, `inspectSoil`
  - `talk` (`at`: a mark or actor id; plays the cast rig's Talk clip), `wave`, `hide` (off set), `lie` (on the back)
  - Expressions: `calm`, `content`, `smile`, `focused`, `tired`, `worried`, `speak`, `angry`, `scorn`, `ashamed`
  - Any action can take `face` to set an expression.
- **Shots** set:
  - lens and grade: `lens`, `mm`, `fstop`
  - camera motion: `from`/`to` (an `at` point or an actor `offset` of forward/left/up in metres), `orbit`, `follow`, `handheld`, `roll`
  - framing and focus: `look`/`lookTo`, `focus`, `rack`, `fadeOut`
  - Look and focus targets can name an actor bone: `head`, `face`, `chest`, `hands`, `handR`, `handL` or `blade`, or an actor-relative point (`actor` plus `at` in forward/left/up metres). `focusSnap` locks focus to the target with no lag.
  - If a wall, trunk or crop blocks the line of sight, the camera solver swings and lifts the camera until the subject is clear.

- **`actors[].arch`** is any cast id from `models/cast_manifest.json`: `farmer` (full IK, tools, face rig) or one of the 16 stylized cast rigs (clip-driven body, turns to look and talk).
- **`props`**: GLB set pieces, either placed (`at`, `yaw`) or driven (`path: [[t, x, y], ...]`, `brake`, `dust`, `slew`). They are shown during `show: [t0, t1]`, and `impactAt` throws debris. Wheels named `wheel_*` spin.
- **`town: 'hide'`** clears the ambient residents so only the cast is on set.
- **Multi-part films**: write one script per scene, list the scenes with subtitles and act cards in `films/<name>.json`, render each with `film-shoot.cjs`, then run `python3 tooling/film/assemble_film.py films/<name>.json <parts_dir> out.mp4 [--voice <dir>]`. With `--voice`, each part's `voice` cues (`[start_s, id]`) place `<dir>/<id>.wav` over the part audio, and the ambience is ducked under them. `films/aaina.json` is the worked example.

## Studio (in-game tools)

The **Studio** section of the dream drawer holds the virtual-set tools. Each also has a URL switch.

| Tool | Button / URL | What it does |
|---|---|---|
| Shot compiler | ✍ Write scene, `?scene=<base64url>` | Plain-language scene → marks, timelines and grammar-chosen coverage (wide, OTS, walk track, gesture medium). Reads Hindi/English lines, `&` for simultaneous lines, `(4s)` durations, `props: bench @ garden.c turn 90`. Also imports a `dark/vset` shot JSON. Script JSON export carries `lines` for the voice tools. |
| Motion transplant | `v does wave`, `v sits` | `mocap` steps play SMPL 22-joint clips on the Snow rigs (full body, or legs + lean while holding). `tooling/film/mocap_to_film.py` converts vset canonical `.npz` (HY-Motion etc.) or raw SMPL into clips. The 8 built-in clips are procedural stand-ins (`make_demo_mocap.py`), not captures. |
| Village life | 🧠 Village life, `?mind=1` | Residents follow day plans, path-find on the walk field, meet, chat, gossip (memories pass on), argue, and reflect daily. Saved in localStorage. 📓 Diaries shows memories. `__kesarganjMind.llm` can take an LLM hook for lines. |
| Auto camera | 🎥 Auto-film, `?operator=1` | Scores moments (meetings, walkers, vehicles, landscape, novelty), picks a coverage set and lens, solves line of sight, and moves a smoothed camera. |
| Passes | `__kesarganjPasses.capture('depth'|'normal'|'mask')` | Depth, view-space normal and per-actor mask frames (skinned and instanced meshes included). |
| Record | ⏺ Record film / ⏺ Record live | Frame-exact 60 fps WebCodecs H.264 MP4 (`&fps=` to change) of the selected film or scene (mp4-muxer, MIT, vendored), or a live MediaRecorder take. Video only. |
| Phone camera | 📱 Phone camera | Phone gyro drives the camera (recentre, pinch zoom) in films and in roam. |
| Splat backdrop | 🗺 Splat, `?splat=&splatAt=x,y,z&splatYaw=&splatScale=&splatUp=` | Loads `.splat` / 3DGS `.ply` as a painted, depth-sorted backdrop. |
| Voices | `?voices=films/voices/<film>.json` | Measured mouth tracks + audio per line; text-estimated mouths otherwise. |

Offline (computer / Colab):

```bash
node film-shoot.cjs --scene my-scene.txt --out takes/my-scene.mp4 --passes depth,normal,mask --voices voices/my-scene
python3 tooling/film/voice_lines.py takes/my-scene.script.json --backend parler|edge --out voices/my-scene --film my-scene
python3 tooling/film/lip_tracks.py --audio voices/my-scene --film my-scene        # also run by voice_lines.py
python3 tooling/film/vace_restyle.py --control takes/my-scene.depth.mp4 --beauty takes/my-scene.mp4 --prompt "..." --out takes/my-scene.vace.mp4
python3 tooling/props/prop_factory.py --name khaat --prompt "rope charpai cot" --height 0.55     # FLUX.1-schnell → TRELLIS.2 → Blender clean
```

`tooling/film/repack.py --pages <gh-pages checkout> --base <commit> --out <dir>` rebuilds the Pages chunks with changed and new modules swapped in, without the Blender stages.
Missing audio, models or GPUs stop these tools with the reason; none of them writes placeholder media.

## Limits

The cast are low-poly Quaternius rigs with a painted face rig, so close-ups show stylised faces
rather than sculpted ones. The film system uses the full 62-bone hands of the `CharacterArmature` rigs.
