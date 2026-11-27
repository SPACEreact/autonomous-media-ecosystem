# Tools and repositories in the visual references

Research dated 2026-11-27. The numbers match the [reference archive](reference_coverage.md). The recommendations below are scoped options for active production, not approvals to install, subscribe, run external code, or publish.

## Build with these first

| Reference | Verified upstream | What it contributes | Smallest useful test |
| --- | --- | --- | --- |
| 12 · Paper village | [xikhar/papercraft](https://github.com/xikhar/papercraft) (MIT) | Agent skill for handcrafted pop-up scenes. Study its construction and staging; retain the studio's existing Three.js and capture path. | Use an original paper payslip for Vikram. Fold into three compartments while all labels and amounts stay flat. Same script and camera as the plain graphic; compare how clearly each communicates the split. |
| 15 · Pixel effects | [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx) (MIT) | Code-driven effects and sprite-sheet exports. Import one reviewed sheet and its timing as data rather than install the whole agent skill or change the renderer. | Use a short rain or dust effect for Kabir, or a restrained spark for a Rhea cutaway. Check alpha, pixel grid, anchors and cadence against a control shot. Preserve the upstream notice if reused. |
| 08 · Sprite Stack Engine | [loktar00/sprite-stack-engine](https://github.com/loktar00/sprite-stack-engine) (MIT), [creator demo](https://loktar00.github.io/sprite-stack-engine/) | Independent WebGL2 renderer for flat slices that read as volumes as the camera changes. The screenshot also names NotesMosaic as the presentation layer; it is not the renderer. Strong reference for true stacking, slice gaps and camera tilt. | For a Kabir location reveal, compare one original building at three angles with the current layered-facade approach. Use the upstream renderer in an isolated comparison if needed; only consider an adapter if the result justifies it. Ref 07 is a related illustration; no exact repo verified for that image. |

## Keep on the bench until a shot needs them

| Reference | Verified upstream | Role in this studio |
| --- | --- | --- |
| 03 · Multiple styles | [SpriteCook](https://www.spritecook.ai/), hosted sprite and asset generator | The useful idea is the comparison: keep timing, composition, and geometry constant while changing treatment. Use the existing pipeline for that first. Consider a hosted generator only when there is a real asset gap and its terms and quota fit. |
| 16 · Asset browser | [Polyfork](https://polyfork.dev/assets), [licensing](https://polyfork.dev/licensing). The interface says *Polyfork* even though the reel overlay says *Polyforge*. | Possible source of a background GLB prop or set dressing. Track the exact asset, source, and notice. Free low-poly mesh files have a CC BY option; do not assume the source modules or HD assets have the same terms. Don't make the public repo a vendor asset mirror. |
| 17 · Animation exports | [Polymation](https://polymation.stunning.gg/docs/), particularly [video-to-sprite](https://polymation.stunning.gg/docs/video-to-sprite) and [grid cleanup](https://polymation.stunning.gg/docs/pixel-art-cleanup) | Trial only if recurring character frames need normalization or sprite-sheet exports beyond the current pipeline. Ask for one original character loop, judge anchor drift and pixel sharpness, and keep PNG/JSON as the interchange format. Check terms and cost before adoption. |
| 05 · Agent workflow | [cosmicstack-labs/mercury-agent](https://github.com/cosmicstack-labs/mercury-agent/blob/main/README.md) | Personal agent runtime, not a visual renderer. Study its separation of permission, memory, and scheduling as an architectural reference. Do not add a second orchestrator while the repo's recipe routing and QA are still the main bottlenecks. |

## Visual references without an integration

Ref 01 is Clouded Studio's [Unstrung Machine](https://cloudedstudio.com/press-kit/unstrung-machine/index.html): a lighting and scale reference, not a verified source-code dependency. The canyon (02), Shibuya (04), action animation (06), flooded dungeon (09), ASCII tree (10), rain (11), forest scene (13), and cone material (14) suggest shot techniques; no exact reusable upstream repo was verified for those screenshots. In particular, a screenshot that mentions Blender is not a reason to change the studio's Three.js path.

## Recommended order

1. **Papercraft finance comparison:** a local [payslip proof](../../channels/04_finance_wealth/films/paper_payslip/README.md) is now available: one small shot, two treatments, identical numbers. Viewer testing and recipe approval are pending.
2. **One PixelFX accent:** a clearly useful reusable input with a narrow scope.
3. **True sprite stacking for a Story reveal:** move up only when a shot actually needs camera movement around a volume.
4. Keep wrappers and indicators of source, commit/release, license, settings and pixel checks. Use one proven technique per shot before considering a new dependency.

This is source and documentation review, not a claim that those packages have been installed, benchmarked, or integrated.
