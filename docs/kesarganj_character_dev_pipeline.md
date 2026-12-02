# Kesarganj Hybrid Character Development Pipeline

> **Status:** Active Reference | **Blender Runtime:** Blender 5.3.0 (`C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`) | **Web Runtime:** Three.js + WebGL2 (`kesarganj3d_roam`, Z-up world)

Kesarganj combines two complementary open-source 3D character & prop skill suites side by side so hero characters look film-grade while village crowds and Indian cultural props stay fast on integrated GPUs (`Intel UHD 630` baseline) and zero-fetch in `Kesarganj.html`:

1. **[`EL4CTEO/blender-skills`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/.agents/skills/blender-skills/README.md)** (`MIT`, v1.4.0, 28 Blender 5.3 skills) — owns **hero cast (`aarav`, `kabir`, `rhea`, `vikram`) and articulated animals**: clothing fit & cloth-drape, hair grooming / hair cards, retopology & UVs, Cycles texture baking (ORM + normals), Rigify/game-skeleton rigging, action baking & loop verification, LODs/draw-call optimization, glTF 2.0 export, and geometry QA.
2. **[`img2threejs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/.agents/skills/img2threejs/SKILL.md)** (`Apache-2.0`, v2.0.1) — owns **stylized village crowd NPCs, Indian attire accessories (`gamcha`, `dupatta`, turbans, brass `kalash`/baskets), and zero-bloat procedural Three.js props**: code-only `THREE.Group` / `BufferGeometry` factories, staged sculpting & detail-inventory gates (`forge/next.py`, `forge/state.py`), stylized ribbon/tube hair (`grimoire/character/stylized_hair_threejs.md`), and hybrid GLB socket attachment in [`cast-population.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/cast-population.mjs).

Both suites are registered in [`config/skill_registry.json`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/config/skill_registry.json) without overwriting existing workspace skills (`blender-character-workflow`, `blender-image-to-3d`, `3d-animator`, `3d-generalist`).

---

## 1. Current Cast Audit Baseline (`character_cast_audit.json`)

Generated read-only via [`audit_cast_blender.py`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/audit_cast_blender.py) (`blender_5.3_bpy+gltf2`, Blender `5.3.0`) into [`character_cast_audit.json`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/knowledge/vision_memory/kesarganj_overhaul/character_cast_audit.json).

### Audit Findings Summary (`24` GLBs audited, `361,610` total tris, `42,317,428` bytes)

| Group | Count | Path(s) | Triangles / Asset | Bones | Clips | Mats / Imgs | Height (m) | Key Gap Identified |
|---|---|---|---|---|---|---|---|---|
| **Roam Humans** | `8` | `out/playable-town/roam/models/humans/*.glb` | `1,786`–`6,574` | `31` or `62` | `3` | `5`–`9` mats, `0` imgs | `1.6568`–`1.7454` | High material/draw-call count (`5–9` slots), generic Western silhouettes lacking `gamcha`/`dupatta`/turban attire |
| **Roam Animals** | `8` | `out/playable-town/roam/models/animals/*.glb` | `626`–`2,691` | `0`–`46` | `1`–`3` | `1`–`7` mats, `0`–`1` img | `0.1374`–`1.3202` | `cow` (`7` mats) and `dog` (`6` mats) lack ORM/palette atlas consolidation; `bird_fly` uses `0` bones (morph/node animation) |
| **Hero Cast (Base)** | `4` | `assets/cast3d/{aarav,kabir,rhea,vikram}.glb` | `40,174`–`40,244` | `33` | `0` | `3` mats, `1` img | `1.6098`–`1.7599` | **Absent from `out/playable-town/roam/models/`**; `~40k` tris exceeds Web budget (`10–30k`); `0` embedded animation clips |
| **Hero Cast (UE5 Finger Rig)** | `4` | `out/ue5_pack/cast/{aarav,kabir,rhea,vikram}.glb` | `40,174`–`40,244` | `59` | `0` | `3` mats, `1` img | `1.6098`–`1.7599` | `rig_cast_fingers.py` adds 30 phalanx bones (`59` total), still `~40k` tris and `0` embedded clips |

> **Note on Coordinate Systems:** Every audited GLB uses standard glTF 2.0 `+Y`-up (`"upAxis": "Y"` in [`cast_manifest.json`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/out/playable-town/roam/models/cast_manifest.json)). Blender `5.3` imports them to `+Z`-up automatically, while [`cast-population.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/cast-population.mjs#L316-L323) wraps `Y`-up GLBs with `upPivot.rotation.x = Math.PI / 2` and `yawPivot.rotation.z = Math.PI / 2 + yawOffset` before grounding `box2.min.z` onto `Z`-up terrain.

---

## 2. Track A — Hero Cast & Animals (`EL4CTEO/blender-skills`)

Use `EL4CTEO/blender-skills` (`.agents/skills/blender-skills/skills/`) whenever authoring, upgrading, rigging, baking, or optimizing `.blend` / `.glb` assets for **Aarav, Kabir, Rhea, Vikram**, and **hero village animals** (`cow`, `peacock`, `dog`, `goat`, `cat`).

### Headless Execution Pattern
All `blender-skills` scripts run against Blender 5.3 via [`run_in_blender.py`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/.agents/skills/blender-skills/skills/blender-core/scripts/run_in_blender.py) and return structured `@@JSON@@` output:

```powershell
$env:BLENDER_EXE = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
python .agents/skills/blender-skills/skills/blender-core/scripts/run_in_blender.py --blend out/world/cast3d/aarav.blend .agents/skills/blender-skills/skills/blender-asset-qa/scripts/qa_check.py -- --objects Body --profile game
```

### Stage-by-Stage Hero Pipeline

| Stage | Skill | Script / Tool | Kesarganj Target & Rules |
|---|---|---|---|
| **1. Core & Scene Rules** | `blender-core`, `blender-scene-setup` | `scripts/env_report.py` | 1 Blender unit = 1 m; facing `-Y`, feet at `Z = 0`, transforms applied (`scale = 1`); follow Blender 5.x channelbag/slot & node-type rules (`api-changes-5x.md`). |
| **2. Clothing & Drape** | `blender-clothing` | `scripts/garment.py` | Author fitted `kurta`, `salwar`/`saree` panels, vests, and shawls from body vertex groups (`--offset 0.008..0.015`, `--thickness 0.003`, `--drape 40`, `--hide-body` to cull covered skin tris). Verify zero poke-through in stress poses via `--check`. |
| **3. Hair & Grooming** | `blender-hair-grooming` | `scripts/groom.py` | Groom hero hair/beards (`melanin 0.9–1.0` for dark South Asian hair) with 5.2+ hair curve node modifiers, then bake to **game hair cards** (`--cards Hair --card-count 150 --atlas-res 2048`) for WebGL2. |
| **4. Retopo & UVs** | `blender-retopology-uv` | `scripts/auto_retopo.py`, `scripts/uv_pack.py`, `scripts/texel_density.py` | Bring hero cast down from `~40.2k` tris to **`15k–25k` tris** (LOD0) with 3 edge loops at shoulders/elbows/knees; `min_stretch` unwrap, hard edges = UV seams, `512 px/m` texel density (`<= 1.3` spread). |
| **5. Cycles Baking** | `blender-texture-baking` | `scripts/bake_maps.py` | Bake high-to-low `normal`, `ao`, `curvature`, and `basecolor` (`--res 1024..2048`, `--margin-px 16`, `--pack-orm` for `R:AO G:Roughness B:Metallic` glTF standard). |
| **6. Rigging & Fingers** | `blender-character-rigging` | `scripts/rigify_build.py`, `scripts/bind_mesh.py`, `scripts/stress_poses.py`, `scripts/rig_check.py` | Keep `33`-bone web rigs for roam or `59`-bone finger rigs (`rig_cast_fingers.py`) for close-ups; enforce `<= 4` normalized skin influences per vertex and stress-pose deformation checks. |
| **7. Animation & Loops** | `blender-animation` | `scripts/retarget.py`, `scripts/bake_action.py`, `scripts/loop_check.py` | Populate hero cast with `Idle`, `Walk`, and `Talk`/`Wave` actions (`0` clips currently exist on hero GLBs); bake constraints to deform skeleton and verify `loop_check.py --fix` for zero seam pops. |
| **8. Optimization & Export** | `blender-game-optimization`, `blender-export-pipelines` | `scripts/mesh_stats.py`, `scripts/make_lods.py`, `scripts/export_asset.py` | Target Web budget (`10–30k` tris hero, `1–2` materials, `<= 2048` textures, `<= 100` bones); consolidate `cow`/`dog`/`humans` to 1–2 materials; export plain glTF 2.0 `.glb` (`--preset web`, zero Draco/Meshopt decoders per `SOURCES.md`). |
| **9. Mandatory QA Gate** | `blender-asset-qa` | `scripts/qa_check.py`, `scripts/review_shots.py` | Must pass `qa_check.py --profile game` (zero `zfighting`, `inside_out_islands`, `nonmanifold_edges`, unapplied scale, or Non-Color sRGB mismatches) + multi-angle render review before landing in `out/playable-town/roam/models/`. |

---

## 3. Track B — Crowd NPCs, Indian Attire & Procedural Props (`img2threejs`)

Use `img2threejs` (`.agents/skills/img2threejs/`) whenever building **zero-fetch, code-only Three.js geometry** for village crowd variation, culturally authentic Indian attire accessories, and lightweight interactive props that attach cleanly to rigged GLBs without inflating `.glb` payload sizes.

### Why `img2threejs` Fits Kesarganj Roam
- **Zero network / decoder bloat:** Outputs pure TypeScript / Three.js `THREE.Group` factories (`BufferGeometry`, procedural Canvas/shader materials, `InstancedMesh` patterns) that bundle directly into `live_bundle.mjs` and `Kesarganj.html` alongside [`village-props.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/village-props.mjs).
- **Anatomy & detail discipline:** Uses head-unit proportion measurement (`grimoire/character/reconstruction.md`), `detailInventory` checklists (`grimoire/intake/detail_inventory.md`), and local resumable state gates (`forge/state.py`, `forge/next.py`).
- **Stylized hair without strand lag:** Uses layered ribbon/loft locks + tapered `CatmullRomCurve3` secondary locks (`grimoire/character/stylized_hair_threejs.md`) instead of heavy alpha-sorted hair cards on distant crowd NPCs.

### Staged `img2threejs` Workflow for Kesarganj Modules

1. **Initialize local state & preflight** (pure Python 3.10+ stdlib):
   ```powershell
   python .agents/skills/img2threejs/forge/state.py init --state .img2threejs/state.json --reference <ref_image> --profile generic --spec object-sculpt-spec.json
   python .agents/skills/img2threejs/forge/next.py --state .img2threejs/state.json object-sculpt-spec.json
   ```
   *(Use `--profile character` for standalone stylized crowd figures or mannequins; use `generic` for modular attire accessories and village props.)*
2. **Enumerate `detailInventory`:** Every fold, border stripe (`zari`/woven edge on a `gamcha` or `dupatta`), brass rim highlight on a `kalash`, or woven reed rib on a basket must map to a `component.localFeatures[]` or `material.localOverrides[]` entry.
3. **Pass-by-pass code generation:** `blockout -> structural -> form -> material -> surface -> lighting -> interaction -> optimization`.
4. **Coordinate & style alignment for Kesarganj:**
   - **Art direction compliance:** Set `userData.noNormalInk = true` and matte painterly roughness (`>= 0.85` for cotton/terracotta, `0.25–0.35` metallic for hammered brass `kalash`) matching [`kesarganj_visual_style_guide.md`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/docs/kesarganj_visual_style_guide.md) (zero comic outlines, zero cel posterization).
   - **Triangle budget:** Keep each procedural accessory under `250–600` tris (`LatheGeometry` for `kalash`/baskets, folded ribbon `BufferGeometry` with wind vertex displacement for `gamcha`/`dupatta`, layered torus/wrap bands for `pagri`/turbans).

---

## 4. Hybrid GLB + Procedural Attachment Integration

Instead of duplicating entire character GLBs for every outfit variation in `out/playable-town/roam/models/`, Kesarganj pairs **shared rigged GLB archetypes** (Track A) with **procedural `img2threejs` socket attachments** (Track B) inside [`cast-population.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/cast-population.mjs):

```text
[Track A: Blender 5.3 GLB]                    [Track B: img2threejs Three.js Factory]
  - Base humanoid / hero cast (.glb)             - Procedural accessory THREE.Group:
  - Normalized to +Y-up, grounded minY=0           * gamcha / dupatta (ribbon BufferGeometry)
  - 1-2 baked ORM/color materials                  * pagri / turban (layered torus wraps)
  - Clean bone hierarchy (Head, Neck,              * brass kalash / wicker basket (LatheGeometry)
    Spine/Shoulder, Hand.L/.R)                   - Matte painterly / brass material overrides
                \                                        /
                 +------> cast-population.mjs <---------+
                          1. Clone rigged GLB via KesarganjCloneSkinned
                          2. Apply HUMAN_PALETTE tint to cloth slots only
                             (preserve skin/eye/hair materials)
                          3. Attach Track B Group to named Bone socket
                             (e.g. Head -> turban; Spine2/Shoulder -> gamcha;
                              Hand.R / Head top -> brass kalash / basket)
                          4. Tag userData.noNormalInk = true & feed wind uniforms
```

### Concrete Socket Mapping for Existing Audit Archetypes

| Archetype / Cast | Bone Naming Convention (from Audit) | Recommended Track B Procedural Attachments |
|---|---|---|
| `man`, `man_casual`, `woman_dress`, `woman_casual`, `woman_tank` (`31` bones) | `HumanArmature` / `Head`, `Spine`, `RightHand` | Checked `gamcha` over shoulder; `dupatta` drape; `pagri` turban on `Head`; brass `kalash` or basket on `Head` / `RightHand` |
| `farmer`, `villager`, `river_man` (`62` bones) | `CharacterArmature` | Woven reed basket (`LatheGeometry` + rim torus), bamboo fishing pole / oar prop, shoulder towel |
| `aarav`, `kabir`, `rhea`, `vikram` (`33` base / `59` UE5 finger bones) | Custom hero rig (`hand.L`/`.R`, `head`, `spine`) | Author signature garments in `blender-clothing` (Track A), plus dynamic props (brass kettle/cup for Kabir, shoulder satchel/camera for Rhea, notebook/phone for Aarav) as lightweight Track B sockets |

---

## 5. Verification & Maintenance Commands

- **Re-run read-only cast GLB audit (Blender 5.3 + glTF 2.0):**
  ```powershell
  python runtime/kesarganj_town_study/roam/audit_cast_blender.py
  ```
- **Pure-Python fallback audit (if running without Blender installed):**
  ```powershell
  python runtime/kesarganj_town_study/roam/audit_cast_blender.py --no-blender
  ```
- **Validate `img2threejs` workflow state:**
  ```powershell
  python .agents/skills/img2threejs/forge/next.py --state .img2threejs/state.json
  ```
- **Validate `blender-skills` suite integrity:**
  ```powershell
  python .agents/skills/blender-skills/tools/validate_skills.py
  ```
