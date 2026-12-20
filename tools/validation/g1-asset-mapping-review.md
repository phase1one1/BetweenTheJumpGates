# G1 candidate visual associations — independent static review

The four sample content files contain unresolved IDs. The following are **review associations**, not registered mappings or proof that those IDs resolve. The adjacent test pins the listed GLB bytes by SHA-256, checks the source fixture IDs and hull socket names, and checks candidate-local named anchors. Run `node --test tools/validation/g1-asset-mapping-review.test.mjs`.

| Sample reference | Examined WIP visual | Selected local anchors | SHA-256 |
|---|---|---|---|
| `asset.ship.human.meridian` | Meridian v005 | `mount_nose_a`, `mount_rack_a` | `37cf023beffc13ad216d5f28b6925e382e64fead108b6319f54217b2bf741bf8` |
| `asset.outfit.human.drive_mk1` | Drive v001 | `install_origin`, `engine_01` | `e81af7c932530c7d1898f01bb5768039fbe20d3f43a639ef4dd0d3b3505e3cb2` |
| `asset.outfit.human.reactor_mk1` | Reactor v001 | `install_origin`, `bus_interface_01` | `5c3d2f528171423bd82bac73d03bd4bc10b0f436da4f2e3d1d4a0d10ef9f0ac7` |
| `outfit.human.light_pulse_cannon` (separate draft candidate) | Cannon v001 | `mount_interface`, `muzzle_01` | `bb2ffee7eefb078d75d3319b2b93ebbee1227497ff7ed349f85e4e9ae747e7cf` |
| `outfit.human.cargo_scanner` (separate draft candidate) | Scanner v002 | `install_origin`, `sensor_aperture_01` | `013670def4123b5944b22870bed809104d991c05d49fbe2ec44294491d67906c` |

Both declared hull mount names are present in the reviewed v005, but the existing draft hull manifest targets **v003**, not v005. It cannot bind v005 or its broad-phase bounds. Separate unapproved `g1-candidates` files now supply candidate cannon/scanner outfit and visual records; see `g1-equipment-transitive-review.md`. The candidate hull association selects v003. Collision, faction/license policies and asset approvals remain unresolved. `engine_01` occurs in both hull and drive; names must be scoped to an imported asset, not resolved globally. Candidate internal mounting/bus anchors do not establish slot fit or functional electrical/drive connections.

Digest/name checks are not an authoritative registry, a source rights check, full glTF validation, visual transform parity, gameplay collision or fit, and they do not approve these assets. An accepted versioned manifest, provenance/permissions, collision, outfit records, real fit and independent review remain necessary.
