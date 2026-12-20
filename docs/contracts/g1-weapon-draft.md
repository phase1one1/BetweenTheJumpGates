# G1 placeholder kinetic weapon — proposed narrow contract

Status: **draft, not approved or implemented**. Governing specification v1.3 §§5–7, 13, 14, 19–21 and 26.1–26.3. This is a deliberately small, original **technical fixture**, not a final Babylon 5 weapon, canonical statistic, complete combat system, PvP system or production asset. Concrete numbers below are proposed test values; coordinator must approve this contract, protocol/identity, collision and journal interfaces before an implementation worker depends on them.

## Proposed fixture and scope

| Field | Test value / unit |
|---|---|
| Ship | One approved G1 fixture hull, server-owned entity and ownership generation |
| Weapon ID | `weapon.fixture.kinetic_pulse` (candidate content ID; full pack must resolve it) |
| Ammo ID | `ammo.fixture.kinetic_round`; integer rounds, initially 10 in one magazine, no reserve or reload in this fixture |
| Group and mount | Group 1, one `nose_a` mount; target is optional; approved socket/weapon muzzle transforms determine origin and direction |
| Action | Single-shot rising edge `fire.primary` with unique action ID; input must belong to current authorized ship/stream and protocol tick window |
| Cost | Exactly one round per admitted shot; no capacitor discharge, explicit direct shot energy cost 0 J and added heat 0 J for this mechanical prototype |
| Cadence | One accepted shot per six fixed 30 Hz ticks, 5 shots/second maximum. If shot admitted at tick `t`, next may admit at `t+6` |
| Projectile | Server-owned ID; straight, nonhoming, point trajectory at 600 m/s in muzzle world forward; no inherited ship velocity in this fixture; maximum age 90 ticks |
| Damage | 10 hull units on the first valid target hit, once per projectile; simple target fixture has 100 hull, no shields/armor/subsystems |
| Collision | Server sweeps projectile segment against a single spherical proxy per target, not render mesh; radius 2 m for target fixture |

Use a **named kinetic prototype with explicitly zero reactor shot draw**, not an energy weapon silently firing without its configured power. It still participates in the authoritative admission order and uses the approved shared tick; adding a positive energy cost later requires the full direct/capacitor accounting contract. `600 / 30 = 20` meters per tick and 90 ticks cover at most 1,800 m before expiration; this is a fixed simulation fixture, not a real-world claim. Muzzle forward is local −Z through `shipWorld × shipSocket × outfitMountAdapter × weaponMuzzle` (spec §26.2). Render tracer or flash is cosmetic and cannot determine hit or range.

This first fixture does not authorize NPC loot, mission rewards, player damage, piracy, shields, ramming or docking exceptions. Until hostility/safe-volume contracts are accepted, tests use an explicitly created non-player target drone, in a designated test room, outside protected zones. Player targets and unapproved contexts reject firing or damage according to a declared prototype restriction; do not claim PvP rules have passed. Weapon model/manifest must be a real validated asset to satisfy the spec's asset gate; a labeled debug primitive only supports logic testing.

## Admission, identity and cadence

Before use, verify campaign/session membership, ship ownership generation, stream sequence/tick and action ID, current room/phase, alive/allowed state, fitted mount/group, cadence and an available unreserved magazine round. Validate actual socket and target relevance/visibility where an action uses a target. No selected target is needed for a fixed straight shot. The client never supplies a hit result, muzzle world position, projectile ID, damage, ammo balance or legal outcome.

An action key is bound to authoritative campaign, ship ownership generation and unique action ID; exact operation/event encoding and durable retention depend on approved input/journal contracts. The same committed key returns its prior shot/rejection disposition; it cannot debit or spawn twice, including after reconnect. Reusing the key with a different actor or payload is an explicit conflict. A duplicate pending action cannot create another pending admission. An uncommitted tick may rewind; a committed outcome survives checkpoint/replay. Do not convert a timeout or unknown outcome into a second action with a new ID automatically.

On a valid edge at an eligible tick, atomically in that tick's committed journal batch consume one existing magazine round, advance this weapon's next-eligible tick to `t+6`, allocate a server-owned projectile ID and emit one authoritative shot event linked to the action ID. Zero-ammo, cooldown, ownership, mount, safe-context or other validation rejection creates no projectile, damage or ammo/energy debit and has a distinct authoritative rejection outcome. The input packet may be acknowledged only under the approved committed-ack semantics; visual prediction is provisional, reused on confirmation and retracted on rejection, never replayed as a second event.

The spec also requires continuous fire to derive from **held state plus server cooldown** (§26.2). This initial single-edge fixture does not implement or satisfy continuous fire: before G1 acceptance, specify held-state transitions, per-shot server identity, focus loss/disconnect neutralization, cadence and deduplication across reconnect, then test them. Four-group UI and weapon-switch timing remain separate input contract work.

## Tick and collision

Honor §26.1 exactly: validate/deduplicate inputs, ramp/allocate power and admit actions; integrate ship motion; sweep physical hulls and resolve impulses; apply governor and numerical guard; advance each already-existing **and newly admitted** projectile for that tick's fixed `1/30 s`; sweep it against authoritative target start/end transforms; collect all hits before damage/destruction; evaluate mission events; durably commit then publish. New-projectile first-tick advancement is a proposed explicit choice for coordinator approval; if the overall tick contract selects another convention, revise this fixture and its endpoints before implementation.

For this prototype, transform the projectile segment into target-relative motion using the target proxy center's start/end positions, then intersect the relative segment with the radius-2 sphere. A segment starting inside the sphere has time of impact 0; a tangent counts as a hit. Exclude the shooter and non-drone entities under this fixture's restrictions. Select the earliest hit fraction in `[0,1]`; if multiple valid collisions share a fraction, sort by stable target ID; overall simultaneous damage ordering uses spec §26.2 time-of-impact then attacker/projectile ID. For this single-target fixture no target tie is required, but define multi-target, shooter-exclusion duration and ID ordering in the general collision contract before expansion. A hit consumes the projectile once. No hit may occur after its 90th sweep; expire after that sweep if still alive. No unbounded discrete frame-point test or client-reported contact is acceptable.

For deterministic geometry fixture only: muzzle at `(0,0,0)`, forward `(0,0,-1)`, stationary target center `(0,0,-50)` m, sphere radius 2 m. Segments are `[0,-20]`, `[-20,-40]`, `[-40,-60]` on Z; first entry at `z=-48`, i.e. fraction `0.4` in the third segment, if no other object intersects. Target ends at 90 hull once, magazine is 9. This geometry does **not** replace the required asymmetric offset/rotated GLB/socket fixture, or establish visual fidelity.

## Required checks before prototype signoff

1. Validate the fully resolved ship/outfit/weapon/ammo/mount/proxy references and compatible fit. Same content/sim hash used by server and clients; asymmetric rotated-mount transform test agrees with in-engine views.
2. Single-shot geometry above: one round spent, one server projectile/event, hit on third segment at fraction 0.4, one 10-point hull debit, then projectile absent. Repeat with crossing moving target, tangent, miss, initial overlap, max-age expiry and frame/render-rate variation.
3. Shoot at tick `t`, retry same action ID, attempt a new ID at `t+5`, then at `t+6`: first spends one round; duplicate spends zero; cooldown attempt spends zero; final valid shot spends one. Dry fire and invalid mount/generation/context spend nothing and cannot create a damaging projectile.
4. Two lethal shots in one tick collect hits before destruction; stable authoritative event IDs/order, one destruction per target and no duplicate damage when duplicate packets, reconnect or predicted effects are replayed. This test uses mock drones only; it is not authorization to skip player-combat legal/safe-zone rules.
5. Crash immediately before and after committed firing/debit and projectile/hit/destruction journal boundaries; checkpoint and replay recover a committed prefix, preserve magazine and target state and cannot resurrect spent rounds or duplicate shot/hit events. Compare two real clients' server-confirmed state and prediction correction through actual `/game` matchmaking/WebSocket. A client-only render or unit test cannot pass the G1 gate.

## Open decisions / dependencies

Approve prototype fixture parameters, schema/reference IDs and complete sample pack; exact collision tolerance, interpolation and tie ordering; ammo storage and journal projection representation; action/shot ID grammar, dedup retention and reconnect outcome rules; placement of newly spawned projectiles within tick; sustained held-fire and weapon-group semantics; two-client room/transport and build/content negotiation; and production weapon power/heat/defense rules. G1 further requires authoritative flight, power effects, camera switching and two clients, not just this weapon fixture. W0 and broader campaign contracts remain unaccepted.
