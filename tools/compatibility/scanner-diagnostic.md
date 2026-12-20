# WIP cargo scanner import diagnostic

Open `/scanner-diagnostic.html?renderer=webgl2` with the local compatibility services. The separate page imports Meridian v005 and the original scanner blockout, then **stages the scanner beside the hull** at `(12,4,0)` m; it is not installed in the example's utility slot. Overview and close-up controls are inspection views, and the amber sphere marks the provisional visual `sensor_aperture_01`. `?renderer=webgpu` requests a separate engine initialization but was not tested in this task.

2026-11-21: `tools/compatibility/tests/scanner-diagnostic.spec.mjs` passed in headless Ubuntu Chromium with explicit WebGL 2. It checked four imported scanner meshes, actual Babylon world anchors and visual bounds within `1e-5` m:

| Item | Observed staged world value |
|---|---|
| `install_origin` | `(12,4,0)` m |
| `sensor_aperture_01` | `(12,4,−0.7)` m |
| Candidate visual local −Z in world | `(0,0,−1)` |
| Visual mesh bounds minimum | `(11.6,3.6,−0.7)` m |
| Visual mesh bounds maximum | `(12.4,4.4,0.5)` m |

The resulting nominal **0.8 × 0.8 × 1.2 m** envelope is a visual measurement in one identity-orientation staging; the diagnostic marker is excluded. It is not a collision proxy, accepted utility-slot specification, scanner aperture model or detection range/occlusion test.

The test saved ignored, potentially transient screenshots in `test-results/scanner-diagnostic-staged--80519-e-anchors-and-visual-bounds/`: `scanner-overview.png` and `scanner-closeup.png`. Visual inspection of these two headless images showed the scanner separate from the hull in the overview and a housing/aperture/coupler silhouette in the close-up. Perspective alone does not establish physical clearance or installed placement.

No accepted slot schema, adapter, power use, scanning gameplay, collision, LOD, visual art review, WebGPU result, physical Windows Chrome/GPU or performance evidence follows. Original source, hashes and provisional provenance are in `assets/source/human/cargo-scanner/README.md`.

## v002 candidate comparison

The diagnostic retains v001 as the default; select **v002 aperture** or open `?renderer=webgl2&revision=v002` for the separate revision. The marker checkbox permits inspecting the visual aperture without mistaking the amber diagnostic sphere for asset geometry. Switching revision reloads the page; restore the same view/marker setting before comparing.

2026-11-21: two dedicated Playwright tests passed in headless Ubuntu Chromium/WebGL 2. With the same staged close-up and marker hidden, the v001/v002 test checked four versus five mesh parts and confirmed unchanged v002 install/aperture world positions, visual −Z axis and visual bounds. Its ignored, potentially transient screenshots are `test-results/scanner-diagnostic-compare-b47ce-ame-close-up-without-marker/scanner-v001-no-marker.png` and `scanner-v002-no-marker.png`.

Visual inspection of those two screenshots showed the v002 blue-green inset distinguishable inside the dark aperture housing where v001 had a solid dark face. This is a single headless camera/light/backend observation; it does not prove contact-plane artifacts are absent from other angles, a scan effect works, a slot fits, the design reads at gameplay distance, WebGPU/Windows Chrome hardware works, or art is accepted. The separate v002 source and hashes are in `assets/source/human/cargo-scanner/v002-review.md`.
