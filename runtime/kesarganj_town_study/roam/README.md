# Kesarganj — A River Crossing

An offline first-person playtest with guided and player-controlled walking, not the production Roam build. The town layout, stairs, foliage, temple and hills are exported from the actual Monsoon Gouache 3D set. Browser lighting and textures are lightweight approximations, not the offline Blender materials or finished art. No cast meshes are included; this is a first-person crossing.

## Walking mode

Choose **Walk yourself**. On desktop use WASD and drag the scene to look. On touchscreens hold the four movement buttons, and drag the scene to look. In 3D the walking mode shows a small north-up compass map; in fallback the full map is your movement view. At a labeled stop the **Guided route** action rejoins the guided controls. Board explicitly at either jetty; walking cannot cross between banks. The deposited player retains walking mode after the ferry.

Supports and wall edges are baked into 25 cm cells from the render scene, with conservative step limits and chest/head/shoulder checks. Playable space is the two connected route districts, not the whole map, roofs, home interiors, water or far hills.

## Movement pass

- The town turnoff now has a ramp joined to the highway deck and a real opening in its parapet. The ghat approaches from Aarav's house and the shore meet the same upper tread on new ground surfaces.
- Route sampling follows the road deck through the rail underpass instead of dropping to buried terrain. The temple switchback no longer intersects the old stone foundation, and the route now follows the short tread at its upper turn.
- Every land junction shares an elevation on the tested centerlines, and the ferry and dock endpoints are level with each other. The camera smoothing is unchanged. This does not implement free-walk collision or a separately animated boarding action.

## Play the packaged build

Extract the ZIP. Open **Kesarganj - River Crossing.html** in a current desktop browser. No installation, internet, or local server required. Choose **Walk to the ghat**, then **Board ferry**, then **Climb to the temple**. Return the same way. Choose a different local stop from the menu at a junction. Drag to look around, or use left/right arrows. Space pauses and E boards. If WebGL2 is unavailable, the game uses the same routes on a map and labels the fallback clearly. The #map URL fragment forces the fallback.

Walking is bounded to the connected lanes and stairs. House interiors, the cast, animals, free-form boat controls, unrestricted collision/navigation, and the finished look are not in this package.

## Build

From the parent town study folder, generate monsoon-air.blend and finish-checks.json using MONSOON_AIR.md and MONSOON_FINISH.md. Run these steps with the script paths adjusted to match the checkout:

    blender -b /tmp/air/monsoon-air.blend -t 8 --python-exit-code 1 --python roam/export_roam.py -- . /tmp/roam /tmp/monsoon/finish-checks.json
    python3 roam/pack.py /tmp/roam "/tmp/roam/Kesarganj - River Crossing.html"
    node roam/test.mjs /tmp/roam/route.json
    node roam/foot-test.mjs /tmp/roam/walk.json /tmp/roam/route.json
    node roam/ui-test.mjs "/tmp/roam/Kesarganj - River Crossing.html"
    python3 roam/gpu-check.py /tmp/roam /tmp/roam/screens  # optional Linux Mesa / Pillow

## Acceptance checked

- 18 identified walking destinations and 19 route links. Tested entry → dock → ferry → temple and back → station, all west-side named destinations, and prevention of crossing the river on a walking route.
- The packaged DOM/canvas test exercised the old route, keyboard walking, held pointer buttons, and boarding and returning while in walking mode. Local Chrome smoke-tested walking controls in the map fallback; no Android or browser 3D claim.
- Actual exported buffers and browser shaders compiled together on headless Mesa OpenGL ES 3.2; viewed seven draws including the rebuilt turnoff, the upper ghat approach and the temple switchback, with no driver errors.
- 286,374 triangles / 80 batches in the prototype. No speed or frame-rate promise for a real phone. No full in-browser 3D journey or actual device check yet.
- 1,214 downward route probes; zero guessed elevations. 447 additional checks on the turnoff and near the old temple slab passed. Biggest rise between exported walking samples fell from 47 cm to 16 cm. The 25 cm field connects all 16 west-side stops (35,956 reachable cells) and both east-side stops (652 reachable cells) without a walkable link across the river. The ferry is a guided 46.5 m ride and can't be bypassed with a walking plan.
- No main, live site, or release changes.
