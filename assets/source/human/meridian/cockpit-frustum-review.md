# WIP cockpit sampled-frustum review

`cockpit-frustum-review.mjs` reads the actual v002/v003/v004 GLB position bytes, derives an AABB for each identity-transformed box mesh and samples a 9×9 pinhole ray grid from `(0,2,-14)` toward local −Z, +Y up. Run `node assets/source/human/meridian/cockpit-frustum-review.mjs` and `node --test assets/source/human/meridian/cockpit-frustum-review.test.mjs`. It is an offline review tool, not a runtime collision system or glTF validator.

2026-11-21 local results at 16:9, no near clipping:

| GLB | 0.8 rad vertical FOV | 90° vertical FOV |
|---|---:|---:|
| v002 | 36/81 rays intersect at least one box | 69/81 |
| v003 | 0/81 | 37/81 |
| v004 | 0/81 | 37/81 |

The four tests passed: v002 upper-center sample hits the old roof while v003/v004 clear that sample; v004's 90° left-center and lower-center samples hit a side frame and floor; moving the eye to `(0,2.15,-13.8)` causes the 90° upper-center sample to hit the roof. Invalid sampling settings and corrupt headers are rejected. These demonstrate that the v003/v004 center-eye clearance does **not** establish a clear view at wider FOV or nearby eye positions.

**Interpretation limits:** each axis-aligned box AABB is treated as fully opaque without near-plane clipping, depth sorting, materials, transparency or camera projection differences; the input must have identity root/mesh transforms and independent box meshes. The grid counts sampled intersections, not screen-area percentages or visibility quality. It omits off-grid rays, rotation/translation of the ship, lens distortion, near clipping, UI, renderer artifacts and realistic pilot head movement. It cannot prove that all visible areas are unobstructed or that framing is undesirable; expected cockpit framing needs a design decision. Real in-engine views, a defined pilot eye box, separately initialized WebGPU/WebGL 2 and Windows Chrome hardware evidence remain outstanding. No art, cockpit, gameplay or production acceptance follows.
