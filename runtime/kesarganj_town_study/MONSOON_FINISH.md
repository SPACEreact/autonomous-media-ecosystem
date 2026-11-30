# Monsoon Gouache A and dimensional finish

Himanshu selected A (Monsoon Gouache) as the baseline, and asked for touchable materials, richer hues, dimensional light, real distance and a higher finish bar. The base A palette is recorded in storybook_options.py. B and C remain unselected alternatives. The dimensional pass is an opt-in candidate for visual review, not an adopted live preset.

- Near stairs keep their physical treads and receive world-scale flags, wet/dry roughness, fine surface relief and sparse lichen. Bark grooves and warmth follow the actual trunk. Warm raking light and cool bounce model the shapes instead of making all values brighter.
- The opposite bank reads more softly by real scene depth. Additional landforms are geometry, behind the existing bank and its shikhara, never a skybox picture. The muted farther ridges are not authored walking destinations yet.
- Changing to the real landing camera exposed the old floating plinth. The candidate removes its leftover stone faces, anchors a stone retaining foundation to terrain and introduces a real stair turn to reach the doorway. The temple remains in its original location and boat-only in the layout. Authoring coordinates are exported in finish-checks.json rather than silently replacing the live path.
- The A comparison preserves the 33 mm lens, camera position/orientation and shift, frame 25 and output resolution. The second image is taken at the other bank on the same scene.

## Run

Use the saved storybook-ghat.blend built by STORYBOOK.md:

    blender -b /tmp/storybook/storybook-ghat.blend -t 9 --python-exit-code 1 --python storybook_options.py -- A /tmp/a
    blender -b /tmp/storybook/storybook-ghat.blend -t 9 --python-exit-code 1 --python storybook_finish.py -- /tmp/monsoon --final

Outputs the matching view, arrival view, render manifest and an editable .blend. The 46 m authored ferry polyline has 188 samples inside the river corridor. The switchback is geometry-tested at 42 tread centers. One junction reads the higher neighbor by 9.5 cm; this is not a proof of real-time player clearance. The existing near-side Rhea path and original model are not restaged. Navigation UI, ferry controls, collisions throughout, material bakes and live publication are out of this candidate's scope.
