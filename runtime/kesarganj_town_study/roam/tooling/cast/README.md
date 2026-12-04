# Cast bake

`bake_cast_ao.py` rewrites a stylized cast GLB's `COLOR_0` in place; every other byte of the GLB is kept, so rigs, clips, materials and textures are untouched.

- **Ambient occlusion:** 64 cosine rays per vertex in the bind pose, against the character's own triangles (Blender BVH). Only front-facing occluders between 3 and 30 cm count, so armpits, collars, folds and the gaps between the legs darken, while garment shells and coincident layers do not.
- **Normals:** garment normals that point inwards are detected (the enclosed side faces the body, the other side escapes) and flipped for the bake.
- **Skin tone:** the source rigs share one pale peach skin. The dominant skin colour cluster of the `_flat` primitive is moved to the tone in `skin_tones.json`, keeping each vertex's variation. `vikram`'s skin is a texture, so it is left as authored.

To bake one character:

```bash
blender-python bake_cast_ao.py -- in.glb out.glb 64 0.85 a46e4a
```

The baked GLBs ship with the live site under `models/humans/`.
