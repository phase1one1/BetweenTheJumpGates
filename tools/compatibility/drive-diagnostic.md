# WIP Drive Mk1 import and axis diagnostic

Open `/drive-diagnostic.html?renderer=webgl2` with the existing local compatibility services. The independent page imports Meridian v005 and the original Drive Mk1 blockout, then **stages the drive separately** at `(12,4,0)` m for inspection. It does not install the module into the hull, declare a slot adapter or test the example size-2 fit. The view selector switches overview/close-up; an amber marker identifies the module outlet and cyan lines indicate candidate local +Z aft directions. `?renderer=webgpu` requests a separate WebGPU engine but was not tested in this task.

On 2026-11-21, `tools/compatibility/tests/drive-diagnostic.spec.mjs` passed in Ubuntu headless Chromium using explicit WebGL 2. The diagnostic selected `engine_01` separately from each import, verified each anchor's immediate parent and sampled actual Babylon world transforms with the right-handed scene:

| Anchor | World point (m) | Candidate local +Z in world |
|---|---|---|
| Meridian `engine_01` | `(−3.2,0,14)` | `(0,0,1)` |
| Staged drive `install_origin` | `(12,4,0)` | not used as a thrust permission |
| Staged drive `engine_01` | `(12,4,1.6)` | `(0,0,1)` |

The sampled normalized direction dot product was approximately 1; **no axis mismatch was observed in this one identity-orientation staging**. This does not prove a mounted adapter, different orientations, engine-thrust/acceleration direction or an exhaust effect. Both anchors being named `engine_01` does not identify them interchangeably: the diagnostic resolves them within their own imported assets.

The test produced ignored, potentially transient screenshots under `test-results/drive-diagnostic-staged-dr-fab7f-ndependent-aligned-aft-axes/`: `drive-overview.png` and `drive-closeup.png`. Visual inspection showed the WIP geometry imported in both views; the overview shows the module staged away from the hull. The close-up perspective projects it near the hull and is not evidence of physical placement or clearance.

The test does not measure slot dimensions, mass, power compatibility, collision, thermal output, LODs or flight behavior. No complete equipment schema, server-authoritative effect, WebGPU run, Windows Chrome hardware capture, frame-time evidence or production art review is established. Keep this asset and any future installation adapter explicitly provisional.
