# Orientation fixture

`orientation_fixture.glb` is an original, procedurally generated glTF 2.0 binary fixture. Rebuild with `node assets/fixtures/generate_orientation_fixture.mjs`; inspect using `node tools/validation/orientation_fixture.mjs`. The generator is the editable source; there is no third-party geometry or reference imagery. Created for this project on 2026-11-21. Source tier: inspired/original test geometry. No screen-canon claim or external rights record applies. This is not a production ship, approved art, or a substitute for asset provenance on future ships.

Coordinates are meters, +Y up, +X right, -Z forward; root is the origin. The asymmetric gray tetrahedron has colored tetrahedral axis markers: blue forward, red right, green up. `mount_weapon_01`, `engine_01`, and `cockpit_view` are named root children; the mount is at (0.3, 0, -0.2) meters. No root adapter is applied. Geometry is intentionally elementary and does not provide collision proxies, LODs, textures, or final ship sockets.

The structural checker is independent of the generator; it checks the binary container, mesh data, nondegenerate triangles, axis extents and named anchors. It is not the Khronos glTF Validator or an in-engine visual review. Babylon.js import, forward movement, socket alignment, and WebGPU/WebGL 2 render captures remain outstanding.
