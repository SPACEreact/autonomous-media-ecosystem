# Ghat stone material study • draft

Compare the existing ghat surface with an original, world-scale wet sandstone shader. Keeps the 34 mm camera, sun, mist, composition, geometry and seed fixed. The new shader is applied only to the town-side stone treads; temple, forest, and water retain their treatment. Lower treads darken and reflect more as they approach the water. Hand-cut coursing and shallow bump supply surface detail without altering actual stair heights. This is an offline Blender shader, not a Material Maker or Three.js integration, and is not an approved final look.

    blender -b -t 8 --python-exit-code 1 --python scene.py -- /tmp/ghat-compare --stone-study --only NONE

Generates the A and B images. The default scene remains unaffected unless the opt-in flag is provided. Pass --no-render --save-blend to save the opt-in geometry without rendering, and run geometry_check.py on the result. Tested with 24 town-side and 37 temple-side tread centerline probes to within 12 mm; 11 ground support probes also pass.
