# Silk Cotton Spring: Kesarganj live look recipe

This release starts from Studio source `860efe2`, matching the public Pages
commit `93b5b308`. It is an art and input pass, not a complete town rebuild.

- One clear warm accent per landmark: silk-cotton coral against cool leafy
  masses. Existing trees keep their trunks and locations. Use asymmetrical
  solid foliage backed by small paper-like leaf clusters, not new billboard trees.
- Pale clear air, sage and jade by day; ink-blue atmosphere with warm lights at
  dusk. Keep plaster warm but not yellow. Distance, not a screen-aligned fog
  card, softens the landscape. The old dotted walker cutaway is opt-in. Keep the foreground readable and tilt-shift light.
- Own procedural atlas and geometry. No newly imported scan, asset pack, API,
  or network request at runtime. Instance limits and shadow pass are unchanged.
- Left movement and right look can operate together. Clear captured input on
  cancellation or blur; preserve the starting phone camera pitch. Respect blocked
  baked edges and keep the coarse foot-height fallback out of the ferry channel.

Repack a checkout/export of the matching Pages tree with
`python repack_live.py PAGES_DIR 860efe2 OUTPUT_DIR`. It verifies that every
affected module matches exactly before replacing it and retains the original
geometry, town routes, textures outside the changed atlas, and cast payload.
Keep original chunks in place so previously cached loaders still work.

Run `node storybook-test.mjs`; run the route, foot, river, grove and wildlife
checks with route and walk payloads extracted from the same HTML. Open the
resulting loader in a WebGL browser rather than double-clicking. Test diorama and
walk mode, both ferry directions, and pinch vs. dual-thumb movement. Real phone
performance and sensor accuracy require a physical phone.
