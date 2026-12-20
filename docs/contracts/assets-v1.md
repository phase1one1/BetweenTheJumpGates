# Asset import contract v1 — W0 draft

**Status: draft, not accepted and not an implemented schema.** Binding inputs: specification §§3, 5.1–5.3, 15–16, 30, 35, 37 and Appendix A. This document carries forward the specification's established coordinate and asset assumptions; it does not itself approve production assets, importer behavior or unresolved budgets. Freeze the exact schema and validate fixture evidence before dependent work treats this as accepted.

## Axes, units and transforms

- Simulation uses SI units and right-handed coordinates: +X right, +Y up, local forward −Z; distances are meters. The Babylon scene must match that handedness. The export is GLB/glTF 2.0 in meters, +Y up. Galactic map coordinates are unrelated schematic coordinates.
- Root origin is a stable maneuvering/reference point, not necessarily the center of the visual bounds. Authoring transform, exported effective forward and any intentional pivot offset must be documented. Normalize a differing authoring convention through a single explicit importer/root adapter. Apply it once; never rotate an already normalized asset blindly or conceal compensation in individual instances. Reject a missing or contradictory declared convention rather than guessing.
- Simulation/hit resolution uses authored simplified collision proxies and explicit mount transforms from compiled content, not visual mesh geometry. Rendering uses a local origin without modifying authoritative simulation positions. Visual children such as rotating sections cannot rotate the collision/weapon frame accidentally.

## Baseline orientation fixture

`assets/fixtures/orientation_fixture.glb` is a generated original test artifact. The editable source is `assets/fixtures/generate_orientation_fixture.mjs`; source/provenance and stated limitations are in `assets/fixtures/README.md`. Its identity root has no translation, rotation, scale or matrix. Asymmetric markers extend to approximately −1.4 m on Z (forward), +0.85 m on X (right), and +0.65 m on Y (up). These measurements are fixture coordinates, not ship scale or lore claims.

| Stable node | Local translation in meters | Local rotation / scale |
|---|---|---|
| `mount_weapon_01` | `(0.3, 0, -0.2)` | identity |
| `engine_01` | `(0, 0, 0.35)` | identity |
| `cockpit_view` | `(0, 0.2, -0.15)` | identity |

All three nodes are root children, independent of the rendered mesh. Verification must inspect effective world transforms after import and after root movement, not just serialized names. The fixture lacks an authored weapon/muzzle, collision proxy and LODs; it cannot establish their behavior. `docs/reviews/fixture-review.md` records the pending viewer proof procedure, including both backends, scale, handedness, attachment and movement.

## Asset and anchor identity

- Use unique stable lowercase, dot-separated namespaced content/asset IDs; authoring filenames may carry a version or hash but cannot be the sole source of gameplay identity. Exact registry, ID grammar and version fields must follow the approved shared content contract.
- A versioned manifest should bind asset ID and source/runtime paths and hashes, dependencies, provenance, units/orientation and any adapter, LODs, material/texture variants, anchors and separate collision files. Source record tier (`screen`, `production`, `licensed`, `inspired`, `adapted`) is distinct from permission/rights evidence. Record source, creator, rights status, allowed use, date and approval owner as applicable. An R roster label or source availability is not asset-use permission.
- Nodes use lowercase snake case and are unique within each asset. Recognized patterns include `mount_<role>_<index>`, `engine_<index>`, `cockpit_<role>`, weapon `muzzle_<index>`, and separate `collision_*` proxies. Mount transforms must be explicit and stable across LODs; do not infer a hardpoint from a render mesh. Manifests state socket axes, compatibility, clearance and collision purposes. Neither sockets nor collision may disappear when render LOD changes.

## Proposed validation and failure behavior

1. Resolve versioned manifests against the frozen content pack; reject duplicate IDs/names, missing or mismatched hashes/dependencies, incompatible versions, invalid path references, LFS pointers masquerading as runtime GLBs, and missing required source/provenance/permission evidence for the applicable gate.
2. Validate the GLB container and glTF against a pinned independent validator; report path, asset ID, issue and location. Verify embedded/referenced buffers, valid offsets and indices, finite bounds/transforms, declared units/orientation, and required named nodes. Do not execute arbitrary content code. Treat unknown required capabilities and required unsupported formats as failures, not silently missing visual features.
3. Validate declared anchor transforms/axes, required collision proxy associations, LOD continuity, material/texture bindings, and applicable triangle/material/texture limits. Missing required data fails the content/asset build or safely disables the affected asset with an actionable message. A safe diagnostic placeholder may be shown during development, visibly labeled, and must never satisfy asset acceptance or silently change gameplay collision.
4. Verify actual import using the approved scene on WebGPU and the separately initialized WebGL 2 fallback. Check offsets, scale, handedness, mounted props/effects and error diagnostics. Resource failures, fallback transcode behavior, context loss, adapter behavior and content hash mismatches must be exercised where implemented. WebGPU availability and hardware acceleration are observed, not assumed.
5. Retain reports and matched in-engine evidence separately from generator/self-check results. `tools/validation/orientation_fixture.mjs` is a fixture-specific structural test, not proof of arbitrary GLB validity; the Khronos wrapper and viewer/backends require their own recorded runs.

## Initial budgets and art gates

These are provisional design targets, not promises: player-fighter LOD0 20–40k triangles, LOD1 8–16k, LOD2 2–5k; capital LOD0 80–160k, LOD1 30–60k, LOD2 8–20k; mounted weapon/outfit LOD0 2–10k, LOD1 0.8–4k, LOD2 0.2–1k. Texture allocation is initially one or two material sets up to 2K for a fighter, two to four up to 4K for a capital, and shared atlas or one up to 1K for a mounted weapon. Render triangle totals exclude separate collision proxies. Reconcile budgets with actual scene limits and measured frame time before accepting a production batch.

Ship acceptance requires an approved exact-variant reference packet and scale, matched neutral silhouette and landmark review, surfaces/lighting review, actual gameplay captures including mount/effects and LOD behavior on both paths, independent reviewer, provenance and editable source. Neither this technical marker nor automated validation proves Babylon 5 likeness, performance, gameplay correctness, asset rights, or a final ship. No reference packet or visual acceptance is implied here.

## Decisions and evidence still required

- Select/freeze actual manifest and JSON Schema versions, field names, hashes, allowed URI/path resolution, dependency/version compatibility, collision roles and exact fail/disable policy for each context.
- Define asset cache and content version negotiation, root-adapter representation, material color spaces, KTX2 transcode/fallback and compression tool pins; validate their actual implementations.
- Resolve exact LOD transition rules, material budgets, source/permission evidence and reviewer ownership by asset class. Calibrate targets on the hardware/browser matrix.
- Implement the viewer, required named socket and asymmetric prop interaction, importer/loader validation and gameplay movement, collision and LOD checks. Complete `docs/reviews/fixture-review.md` with actual captures, environment and results; WebGPU and WebGL 2 must be independently observed.
- Record official validator version/results, approved ship reference frames and visual review; do not conflate fixture-specific checks with production acceptance.
