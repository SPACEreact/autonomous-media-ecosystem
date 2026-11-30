# Rhea’s first ghat descent • movement study

The existing Rhea mesh, textures and skeleton make a 56-frame descent at 24 fps. No replacement character, prerecorded video, or external animation asset. This is a short offline contact proof, not a final shot: no lane reveal, boat boarding, speech, face animation, or live Roam integration.

Five foot plants come from the actual 3D stone treads; the pelvis moves downhill and shifts over the supporting leg. The knee and ankle are solved as a two-link chain on the original skeleton, with arm counter-swing as secondary motion. The ankle and calibrated sole are then checked from the evaluated animation and mesh, rather than only from the solver. “Clearance” is for the sampled outsole vertices, not a claim that every other mesh is collision-free. On this export: the closest sampled stance vertex sits ~1.0 mm over the tread; the swing samples cleared it by at least ~16 mm; measured ankle drift over each plant was below 0.02 mm at baked frames. First rejected version had an overly bent gait; the accepted *technical proof* fixed the GLB root heading and raised the hips while keeping the contacts. Founder approval of this artistic direction is not recorded.

## Reproduce

Use Blender, FFmpeg, and the authorized original Rhea GLB.

    blender -b -t 8 --python-exit-code 1 --python scene.py -- /tmp/ghat-model --stone-study --no-render --save-blend
    blender -b '/tmp/ghat-model/Kesarganj - Town Blockout.blend' -t 8 --python-exit-code 1 --python rhea_ghat.py -- /authorized/path/rhea.glb /tmp/rhea-ghat --preview --render
    ffmpeg -framerate 24 -start_number 1 -i /tmp/rhea-ghat/frame-%04d.png -vf hqdn3d=2.2:1.6:3.1:2.5 -c:v libx264 -crf 17 -pix_fmt yuv420p -movflags +faststart /tmp/rhea-ghat.mp4

The report is contacts.json. Omit --render to validate and save a reviewable .blend without rendering a video. The file does not need actor binaries committed here. The straight descent is authored as a camera sample and does not grant player navigation across the river.
