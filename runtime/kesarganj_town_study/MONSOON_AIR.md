# Monsoon Gouache • colour, shadow and distance

Opt-in revision to the dimensional finish. The comparison uses the same 33 mm camera and Rhea pose (frame 25). Not a live preset or a replacement for the approved baseline A.

- The foreground has a warmer olive stone colour and lower specular response. A raking key light plus restrained fill keeps the steps dimensional and Rhea grounded; a high irregular leaf cluster casts actual shadows, not a screen texture.
- Distance air is calculated at surfaces from camera-to-surface distance and height. It is continuous and has no enclosing fog mesh, rectangular matte, or composited fog plate. It is a camera-ray approximation, not a volumetric simulation. Near materials stay untouched inside the fog start distance.
- The old rectangular retaining mesh is hidden and replaced by a slimmer, chamfered stone embankment that widens into the real bank. Mossy stone and irregular ferns soften the toe. The physical treads and destination remain in place. This does not certify player collisions.
- Compared light and moderate haze in the same framing; the final moderate proposal is between the two first test densities (0.0086 inverse metres), retaining a readable shrine. A deeper option remains available but was not used for the delivered frame.

## Reproduce

Use the candidate Monsoon Finish scene from MONSOON_FINISH.md:

    blender -b /tmp/monsoon/monsoon-finish.blend -t 9 --python-exit-code 1 --python storybook_air.py -- /tmp/air final moderate

The script also accepts preview light, preview moderate, or final deep. Use skip moderate to save the editable scene and a minimal framing and fog report without rendering. No change to Roam, Pages, the land routes, or the existing Rhea animation.
