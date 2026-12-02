# Evening Watercolor · Turnoff meadow

Status: candidate for visual and device review.

The evening village is the point of focus. Dark foreground bark and plants sit
against a warm opening in the canopy. Indigo contact pigment holds trees and
walls down, and the road and meadow share a feathered world-space texture mask.

| Setting | Value |
| --- | --- |
| Matched capture | Eye (81.1, 160.22, 7.07), yaw 3.20, tilt −0.025, vertical FOV 61.9° |
| Time and fog multiplier | 17.75 and 1.25 |
| Key direction (Z-up) | Azimuth −1.05 rad, elevation 0.27 rad |
| Key, sky fill, ground bounce | `ffc781`, `95a4d4`, `a48b62` |
| Sky gradient | `8591a5` zenith, `e7c8ab` mid, `ffe0ab` horizon |
| Distance fog | `c6b79c` with base density 0.0105 m⁻¹ at evening |
| Ground contact | Alpha channel of the existing 300×420 edge atlas, sampled by road and meadow |
| Root and canopy stamp peaks | 0.78 and 0.44 |
| Meadow light patch | Center (72.0, 160.2), world-space feather shared with the contact mask |
| Foreground drifts | Botanical atlas and GPU sway, deterministic seed 173912 |
| Scene rendering | Direct Three.js draw with material grain, analytic key and fill, fog, and local additive lantern halos |

Rebuild with `bash roam/build.sh /tmp/kesarganj` from the town-study folder.
For matched geometry in review captures, use the mesh, route, and walk payloads
from the published Pages commit `7d502ea` on both sides. Its optional licensed
audio and ambient cast assets are in that commit's `audio` and `models`
directories. Keep both directories next to the packed game when serving over
HTTP. The four canonical cast GLBs remain in the source repository.

Next review: test the evening lane and ferry on a physical Android device and
check sustained frame time before a Pages promotion.
