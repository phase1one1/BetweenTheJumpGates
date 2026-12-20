# WIP Fusion Reactor Mk1 import diagnostic

Open `/reactor-diagnostic.html?renderer=webgl2` with the local compatibility services. This separate page imports the original Meridian v005 blockout and the original reactor inspection blockout, then **stages the reactor beside the hull** at `(12,4,0)` m. The overview and close-up controls are inspection views; the amber marker denotes the provisional reactor `bus_interface_01`. `?renderer=webgpu` requests a separately initialized WebGPU engine but was not tested here.

On 2026-11-21, `tools/compatibility/tests/reactor-diagnostic.spec.mjs` passed in Ubuntu headless Chromium using explicit WebGL 2. It checked four imported reactor meshes, actual Babylon world anchors and visual bounds within `1e-5` m:

| Item | Observed staged world value |
|---|---|
| `install_origin` | `(12,4,0)` m |
| `bus_interface_01` | `(12,4.9,0)` m |
| Visual mesh bounds minimum | `(11,3.3,−1.1)` m |
| Visual mesh bounds maximum | `(13,4.9,1.1)` m |

The difference is a nominal **2 × 1.6 × 2.2 m** visual envelope in this identity-orientation staging; the marker itself is excluded from that measurement. These are render-mesh bounds, not a size-2 slot definition, collision proxy or installation clearance measurement. An internal equipment slot is not represented by this staging, and the candidate bus anchor does not connect or power anything.

The test saved ignored, potentially transient screenshots in `test-results/reactor-diagnostic-staged--0f1ba-e-anchors-and-visual-bounds/`: `reactor-overview.png` and `reactor-closeup.png`. Visual inspection of these two headless views showed the reactor geometry imported; the overview shows it separately from the hull. The close-up projects the module close to the hull from that camera angle and is not a fit or collision test.

No accepted slot schema, adapter, structural clearance, power/heat behavior, gameplay, LOD, visual art review, WebGPU run, physical Windows Chrome/GPU or performance evidence follows. Original source, hashes and provisional provenance are in `assets/source/human/reactor-mk1/README.md`.
