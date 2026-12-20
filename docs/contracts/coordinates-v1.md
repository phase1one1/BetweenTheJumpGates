# Simulation coordinates and units v1

Status: accepted for units and coordinate convention only. Source: specification v1.3 sections 5.3 and 26.2. This is not acceptance of asset import, collision, physics integration or the complete W0 bundle.

- Simulation uses SI units: meters, seconds, kilograms, newtons, watts and joules. Physics values must be finite and range checked. Credits and counted cargo/ammo use integers in declared units.
- Each system has a right-handed inertial coordinate frame: +X right, +Y up, and forward −Z at identity orientation. System positions use double precision. Galactic-map coordinates are a separate schematic space.
- Ship orientation changes facing; it does not rotate inertial velocity. Rendering can subtract a local origin but must not change authoritative positions. The Babylon scene must be configured right-handed.
- Asset source conventions are normalized by an explicit meter-scale root adapter. Imported mesh transforms never silently define gameplay orientation. Server collision uses approved proxy data, not rendered meshes.
- Weapon muzzle composition is `shipWorld × shipSocket × outfitMountAdapter × weaponMuzzle`; remaining numerical and import rules must be frozen in the asset/combat contracts before dependent implementation.

For already normalized, rigid mathematical transforms only, the coordinator accepts active column-vector composition in the order written above, with the rightmost transform acting first. Translations are meters in the parent frame; directions omit translation. Quaternions use glTF `(x,y,z,w)` rotation semantics, and `q` and `−q` represent the same rotation. This abstract decision does not accept a numeric tolerance, matrix memory layout, adapter/import process, scale, serialization or implementation. See `docs/reviews/asset-transform-independent-review.md` for evidence and remaining limits.

Evidence: the original asymmetric `orientation_fixture.glb` has verified geometry, named sockets and a structural/Khronos check; its socket world positions were checked during local WebGL import. A separate rotated attachment fixture was compared with `tools/reference/transform-v1.mjs` in the local headless Babylon WebGL 2 browser test, using identity and rotated ship transforms. The independent oracle is a prototype restricted to rigid transforms with unit quaternions; it is not an authoritative server implementation or approval of the complete import convention. Camera/GPU performance and production server/client parity remain separate gates.
