# W0 content and asset contract — draft

Status: **proposed for coordinator review, not accepted**. Source: design spec v1.3 §§5, 14–16, 26.2, 35–37 and Appendix A. This document defines review targets; it is not a schema, sample pack, production art approval, or proof of rendering support.

## Identity and compilation

- Content and asset IDs are stable, globally unique, lowercase dot-separated namespaces, such as `ship.earth.starfury`; exact segment grammar and reserved namespaces still need approval. Runtime entity IDs are distinct server-owned identities. Display names and filenames do not determine gameplay semantics.
- Every save and compiled pack carries schema, content and sim versions. The content compiler validates schema and cross-references, emits flattened immutable documents and a manifest/hash, and freezes the pack for a campaign. Authoring may inherit from one parent with explicit array override semantics; an instance's mutable damage/loadout must not mutate its source template. Updates require migration and a save backup.
- Content composes registered mechanics only. Conditions use a bounded declarative grammar (`all`, `any`, `not`, `compare`, `hasFlag`, `hasLicense`, `hasCargo`); effects are registered, parameter-bounded, scope- and authorization-checked. No arbitrary content code, unregistered effects or implicit global history mutation. Procedural templates cannot change chapter/world milestones by default.
- Reject with file and field location: duplicate IDs; missing or wrong-kind references; incompatible slot/mount or absent socket; nonfinite/negative numbers; invalid curves; unsatisfiable/nonterminating graphs; unauthorized effects; absent required fallback art; hard-budget violations; and unsupported component/schema versions. Validate again at runtime. Provenance labels must be present; uncertain canon is flagged for human review rather than mechanically certified.

## Minimum schema families and relationships

Ship hull includes identity/version/provenance, faction/role, mass/cargo, mounts/slots, collision/drive envelope, defense, asset and acquisition. Outfits include kind, mass/volume, fit/bus, effects, condition/heat, visible asset and restrictions; weapons include registered primitive, damage/cadence/power/heat, ammo/projectile/arcs/presentation; ammo includes quantity units, mass/volume, compatibility, legal and effect profile. Loadout references hull and assigns each item to **exactly one** of `slotId` or `mountId`, with separate slot and mount namespaces.

Other families include factions, systems/routes, ports, missions/arcs, item instances/loot, ore/deposits, boarding lots, hostility/PvP, event templates and asset manifests. Missions must encode reachable branch destinations, eligibility/guest policy, exact personal landing destination, chapter interval and explicit cutover policy; section 38 controls lifecycle. Record versioned source/RNG and realized item results separately from reusable templates. Compiler cannot assume illustrative spec records form a complete usable pack.

## Runtime asset and transform boundary

- Runtime model is glTF 2.0 GLB, meter scale, +Y up, game forward −Z. Record source/export orientation and explicit root adapter only if required; no blind rotation or hidden per-instance compensation. A stable maneuvering root need not be the bounding-box center. Gameplay root has uniform scale.
- Named anchors are lowercase snake case, unique within an asset: `mount_<role>_<index>`, `engine_<index>`, `cockpit_<role>`, `muzzle_<index>` for weapons. Stable sockets exist independently of visual LOD and define axes, compatibility, size and clearance. Required missing/duplicate sockets fail validation.
- Collision proxies are separately named `collision_*` shapes, with declared broad-phase, physical, targeting and damage uses. They remain stable across render LODs. Server collision uses compiled proxies, not full visual meshes. Firing direction is normalized socket-local −Z; `shipWorld × shipSocket × outfitMountAdapter × weaponMuzzle` defines the muzzle transform shared by server and renderer.
- Manifest records source/runtime paths and hashes, version/dependencies, meter/axis convention, root adapter, socket transforms and limits, collision selection, LOD thresholds, texture/material variants, budgets, provenance and review status. Verify actual runtime assets rather than accepting Git LFS pointer text. Source rights and visual evidence remain per asset. Browser texture color-space/transcode fallback requires real checks on both WebGPU and WebGL 2.

## Fixture and acceptance requirements

1. A self-contained acceptance pack resolves every referenced hull, faction, license, collision, asset, outfit, weapon and ammo record. Include a valid content-only variant and negative cases for ID collision, missing/wrong-kind reference, invalid numeric input, unsafe effect, incompatible fit, graph termination, and bad socket.
2. An actual asymmetric meter-scale GLB has visible forward/right/up cues and an offset, rotated mount plus muzzle and separate collision. Validate axis/scale and compare calculated firing origin/direction in both clients and server debug views; check LOD changes cannot move sockets or collision.
3. Compile twice from identical inputs and compare deterministic outputs/hashes; alter an input and verify negotiation rejects mismatched content. Demonstrate that an invalid pack yields a source field error, never executable content.
4. A content-only hull, outfit and missile variant must validate, preview and work in two clients without changing simulation/server handlers. Art acceptance additionally requires approved reference packet, silhouette/proportions, in-engine dual-backend evidence and independent signoff; placeholders are explicitly labeled.

Open decisions: formal JSON Schema dialect and version policy; ID grammar and UUID format; manifest canonicalization and hash bytes; inheritance/array merge rules; approved effect registry and numeric ranges; collision/asset budgets per device; reference provenance evidence format; KTX2 tooling and fallbacks; migration/pack compatibility rules. Freeze these with representative fixtures before assigning dependent implementation.
