# Generated Monsoon Gouache materials

The source sheets were made with the built-in image generation tool.
The first places terracotta lime plaster, overhead meadow, compacted
earth and broad creeper leaves in a 2×2 sheet. The second uses the same
layout for bark, dense canopy, sandstone and a weathered clay roof.
The prompts called for flat, evenly lit albedo swatches inspired by the
Kesarganj reference, with no perspective, labels, objects, or cast shadows.
The renderer supplies directional light and the existing baked road occlusion.

`prepare.py SHEET OUTPUT --set roadside` (or `--set trees-and-masonry`)
crops and blends the opposite edges, then writes four 256×256 RGB8 textures.
Preparation requires Pillow and NumPy. The exact resulting tiles are tracked.

From the town-study directory:

    KESARGANJ_LOOK=gouache-verge bash roam/build.sh /tmp/kesarganj-verge
    python3 roam/pack.py /tmp/kesarganj-verge/roam /tmp/Kesarganj.html --generated-materials

WebGL2 stores the eight tiles in separate layers of a texture array and
generates mipmaps. Horizontal surfaces use two scales of metre-based planar
projection to break up repetition. The shader blends the wall, tree and vine
projections by the surface normal. The road retains a warmer sunlit earth
colour and desaturates the map under the existing road occlusion.

The first render applied four textures. The matched close view exposed an
overly orange shaded lane and flat-looking canopy. The second render tuned
lit versus shaded earth and added materials for bark, canopy, stone and roof.
The candidate adds 1.5 MiB of RGB8 source data before HTML base64 encoding.
All captures use the existing pedestrian geometry and collision file.

Source sheet SHA-256 values

- Roadside `703c036a64fb1400d46813842b6a71a5129e3923f2e69e7529afa2ee5ac432e9`
- Trees and masonry `b09020b7390b954119b1e557f35c26f9da022088eb3eed0452f0d4679bc039c7`

## Three.js playtest

Use the same verge export:

    python3 roam/pack.py /tmp/kesarganj-verge/roam /tmp/Kesarganj.html --generated-materials --three

This build embeds the repository's pinned Three.js r170 module and opens
offline. It uses standard materials with world-space texture projection,
height-based bump detail, a warm directional light and a cool hemisphere
fill. A local shadow map updates as the player moves between areas. Added
canopy detail is instanced. The existing map fallback remains available
at `#map`. Route and collision exports are shared with the Verge build.

### Temple ascent art pass

The Three.js build includes the temple dressing in `temple-look.mjs`. It
samples the existing landing-to-temple route and raycasts against exported
treads and terrain to place marigolds and flag stands. Flower heads are
instanced and the cloth moves with a phase offset per pennant. Relief bands,
garlands and two small rooftop forms sit on the existing shrine.

The first matched render exposed warm retaining masonry competing with
the cloth. The second iteration cools and desaturates the approach stone,
reduces its bump strength, adds a cooler fill near the temple, and extends
the flag line toward the facade. The camera pair looks from
`(116.9, 66.25, .63)` at `(128.5, 69.8, 8.8)` and from
`(125.9, 65.3, 4.97)` at `(127.55, 70, 8.8)`, with 1.61 metres of
eye height added. Captures use 620×830 at one second.

### Dreamy temple iteration

The temple lighting blends in by distance to the bank. The daytime palette
uses a lavender-blue sky, peach near the horizon, cooler diffuse fill and
softer highlights on saffron cloth. Temple stone samples a coarser mip level
and uses less bump. The second matched pass added feathered, wind-driven
mist at the lower approach and river bank. It uses world-space polygons with
depth testing and falls off at night to preserve the Grove lighting.
Use the same camera pair above to review the variation.

### Painted ground transitions

In the Three.js preview, the turnoff road and the surrounding terrain both
sample a world-space mask rasterized from the actual road triangles. The
signed distance and a pigment wash blend grass and dirt on both surfaces,
including the centre of the seam. Terrain height in the same raster anchors
feathered moss and damp colour to the foot of walls instead of to a global
height. This is material shading. The mesh edges and collision data remain
the same.

### Dreamy turnoff

The turnoff adds a depth-based colour progression from warm front walls
to cool distant shapes. The look blends in around the turnoff over a
13-to-36-metre range and fades during the night state. The same world-space
vapor shader as the temple places four feathered mist strips behind the
near trees and houses. The diffuse lane shader adds a low-frequency paint
wash over the existing material transitions. Test both from the entrance and
from a closer view along the curve.

### Turnoff houses

The Three.js preview uses two original house variants on the existing
turnoff and Rhea-side footprints. The cottage has a bent clay-tile roof,
teal shutters and a chimney. The taller house has worn turquoise limewash,
coral shutters, an arched door and a timber balcony with pots. The shader
uses the existing plaster pigment for surface wear. Roof tiles, louvers,
railings and other repeated box details are instanced by material. This
pass shows the exteriors from the playable lane.

### House silhouettes across town

`house_plan.py` is shared by the Blender blockout and the Roam exporter.
It assigns 11 exterior profiles to 23 existing footprints, including paired
gables, low hips, clipped gables, lean-tos, stepped terraces, arched parapets
and two roadside showcase houses. Taller terrace and split-level houses can
have a projecting window bay above the lane. The station gets an elongated
hip roof and a raised centre. Re-export the mesh index before packaging to
embed the plan. The roof, parapet and upper-bay changes are exterior additions.
