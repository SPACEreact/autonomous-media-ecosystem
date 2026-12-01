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
