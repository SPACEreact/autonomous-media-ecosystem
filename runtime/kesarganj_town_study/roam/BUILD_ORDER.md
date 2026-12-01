# Kesarganj build order

Treat the existing main and live Pages as production. Keep these iterative slices opt-in until their own art, movement and device gates pass.

1. **Connected world:** guided route from the town turnoff to Rhea's house, the lanes and tapri, then Aarav's house to the ghat, waterfront, ferry and far temple. A station/highway can be visited from town but does not provide a pedestrian shortcut across the river. A river crossing is stateful and bidirectional. This slice is implemented.
2. **Movement and access:** the guided paths now use measured support at junctions, rebuilt approaches and local obstacle checks. Player-controlled walking is now implemented within the two districts with baked supports and obstacle edges; extend this collision approach to freer outdoor ground and character movement. Fit a dock transition, deck contact and return boat park/call physically. Keep Rhea's validated five-planted-step source and extend to starts, stops, turns and hand-to-boat contact without changing her model. Test each location with player/NPC clearance, not a camera moved through walls.
3. **Visual parity:** transfer the approved Monsoon Gouache material families (not a screenshot overlay), box-free distance haze, real colored light and vegetation silhouettes into the lightweight renderer. Piece the forest into cullable chunks and simplify far foliage without darkening the near hero canopy. Compare from street height, a vertical film camera and the opposite bank before approval.
4. **World life:** dress the actual homes and landmarks with individual detail: Rhea's window-to-tower view, Vikram's balcony to Kabir's tapri, Aarav's temple view, platform arrival. Build outer jungle paths and ponds; add scarce dusk fireflies, fish and dolphin surfacing on appropriate water routes, and distant elephants/tiger behaviour in the forest. Keep visual life subordinate to the shot.
5. **Release:** validate keyboard and touch, phone heat and frame time, reload/recovery, camera clipping, ferry round trip, and story shooting on one set. Separate offline film quality from runtime budgets. No direct production merge from this roadmap.

The owner explicitly asked for a naturally grown, reachable world and for the painterly look to hold up in 3D. Keep this as a living build checklist, not a claim that the rest of the world already works.

## Playable-town milestones

Work from the upstream river-town layout with the existing cast assets. Keep each
milestone buildable with `bash roam/build.sh /tmp/kesarganj`.

| Milestone | Acceptance gate |
| --- | --- |
| 1. Reproducible playtest | Build from tracked assets. Verify guided and manual ferry return, land checkpoints, and HUD-free camera controls. |
| 2. Connected map | Add the railway bridge, jungle trails, ponds and navigable river. Audit the named landmarks and both banks with the same collision field. Fit boarding, deck and landing transitions. |
| 3. Monsoon Gouache | Use matched street-height, vertical-film and opposite-bank captures. Check tactile near surfaces, shape hierarchy, shadows and uninterrupted distance haze. Record settings and obtain approval before promoting any candidate. |
| 4. Town life and Grove | Preserve the existing cast, ground limbs against actual supports and check physical separation. Add wildlife to its own habitat. Make Rhea's investigation playable through the phone-drop ending and return to roam. |
| 5. Device acceptance | Run desktop and physical Android movement, collisions, reload, camera, ferry and story. Report frame times on the devices used. |

Keep the work on the playable-town branch. Production main and the live playtest
require owner approval. The online and offline renderers retain their separate
budgets.

### Connected map progress

The watchtower garden now connects to a forest grove and onward to the west pond
bank. Both are reachable through physical pedestrian movement from the highway
turnoff. Full export checks recorded 20 walk endpoints, 21 route edges, and
39,090 connected west-bank cells. The east-bank ferry route still passes with
652 connected cells. Next, build an approach from the station to a safe railway
bridge overlook and extend the east-bank forest without opening a land route
from town to the temple.

The renderer now culls off-camera batches and splits the forest into 28 m tiles.
Matched 960×540 WebGL captures on Chromium/SwiftShader submitted 235,930
(turnoff), 170,855 (ghat), and 179,759 (temple landing) triangles, versus
285,058 at each view before culling. At most six pixels differed in any capture.
The mesh is still loaded as one offline payload. These are draw counts, not
Android frame-time results.

Rhea's first-person Grove story now plays within the connected town. Chromium
WebGL exercised the house interaction, collision-driven keyboard movement to the
grove, aim and record, escape, dropped-phone shot, return to roaming and reload.
No cast locomotion or wildlife is included in that story slice.

The station now connects to a raised overlook alongside the railway bridge.
The station approach, masonry guards and deck share the exported pedestrian
collision field. Collision traversal passed from the turnoff to the overlook.
The track crossing remains separate from the playable walkway.

The far landing now forks onto a graded trail to the east jungle pool. The
route uses measured terrain supports and stays on the temple bank. Acceptance
checked 22 walking destinations, 23 route edges, 39,517 connected west-bank
cells, and 2,464 east-bank cells. A fresh visit starts in free walking, with
the guided route available at landmarks.

The boat can now be piloted between the river bridges. The steering test drove
both directions, docked at both jetties and pushed against the channel boundary.
The regular ferry service retains its out-and-back test.

The river now has surface fish and surfacing river dolphins. Fireflies follow
the evening light near the grove, ponds and ghat. Two-cycle checks sampled the
river habitat bounds. The large jungle animals and cast routines are pending.
