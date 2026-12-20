# G1 Meridian v003/v005 association review

**Review only:** the G1 hull document names `asset.ship.human.meridian` and `collision.ship.human.meridian`; it does not select a GLB revision. The separate, unapproved `assets/manifests/meridian-wip-v003.draft.json` proposes that asset ID and explicitly records the **v003** source path, binary path and hash. It therefore points at v003 because that is what its recorded draft fields specify, not because the sample has resolved a registry or selected a production version. The manifest README says those links are proposals. Later v004/v005 work preserved earlier versions and did not migrate the v003 manifest. This record does not establish an additional design rationale or approval for selecting v003.

| Item | v003 draft association | v005 later WIP candidate |
|---|---|---|
| GLB | `assets/runtime/human/meridian_light_freighter.blockout.v003.glb` | `assets/runtime/human/meridian_light_freighter.blockout.v005.glb` |
| GLB SHA-256 | `f0db28e5caf8f7d993922868840bebff29f0307abe35b3e43a0a30c60b975750` | `37cf023beffc13ad216d5f28b6925e382e64fead108b6319f54217b2bf741bf8` |
| Generator | `assets/source/human/meridian/generate-blockout.mjs` | `assets/source/human/meridian/generate-blockout-v005.mjs` |
| Generator SHA-256 | `96f1b841ddacf0926717e35a63a4228bdb239b996bc61ce29536dde97bdf8960` | `2e229cad7027d30700c37f06e63792934b6870b6c2a09a8c3766b8ac4159092d` |
| Visual bounds, local meters | `[-6, -2, -16]` to `[6, 2.4000000954, 14]` | `[-6, -2.4000000954, -15.5]` to `[6, 2.4000000954, 14]` |
| WIP geometry | 10 box primitives | 14 box primitives, including four cargo rails and revised cockpit opening |

On 2026-11-21 the binary positions were independently read for these bounds; float32 rounding explains the displayed Y values. Both fixtures have an identity `meridian_root` and the same five local socket translations: `mount_nose_a` `(0,-1,-15)`, `mount_rack_a` `(4.5,-1,-4)`, `cockpit_view` `(0,2,-14)`, `engine_01` `(-3.2,0,14)`, and `engine_02` `(3.2,0,14)` meters. The G1 hull explicitly references the first two. Matching node names and local coordinates do not establish a compatible adapter, hierarchy semantics, loaded fit, or a server/client transform contract.

The v003 draft proposes an unimplemented broad-phase box with Y minimum −2 m; v005's rails reach approximately −2.4 m. Thus the v003 envelope does not conservatively contain v005. The separate v005 padded-envelope review binds the later GLB hash and remains unapproved. Neither draft is a physical collider, hit shape or registered `collisionId`; the unresolved collision reference remains unresolved.

Do not silently replace the v003 path/hash with v005: that requires a reviewed versioned manifest, regenerated measurements and intended collision associations, provenance/usage review, socket/clearance checks, and a decision on the content mapping. Neither revision is approved art or evidence that G1 fit, rights, LODs, collision or gameplay are complete. Existing fixture tests and their limits are recorded in `assets/manifests/meridian-wip-v003.README.md`, `assets/source/human/meridian/v005-review.md` and `tools/validation/g1-asset-mapping-review.md`.
