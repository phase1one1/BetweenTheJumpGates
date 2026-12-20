# G1 input/state protocol decisions — candidate W0

Status: **draft, not accepted, not a JSON Schema or implementation**, except the coordinator's narrow G1 weapon-group numbering decision: nullable wire/player-visible integers 1–4 with a checked adapter for any zero-based internal index. This proposes other bounds and event shapes for coordinator review, using spec v1.3 §§5.3, 6.1, 13, 26.1–26.3, 31.4(F) and 36. The separate `protocol-v1.md` documents proposed contiguous input sequencing and reconnect fencing; `input-bindings-v0.json` is a draft action-mapping fixture. If a proposed choice conflicts with the specification or an accepted contract, stop and revise the proposal. Remaining values are safety/compatibility candidates, not canon, performance evidence or full W0 acceptance.

## Version and encoding candidate

Use a versioned, UTF-8 JSON **semantic envelope** for the initial compatibility fixture; an eventual binary/Colyseus encoding may be used only if the same validated meanings and bounds are preserved. Messages have required `protocolVersion: 1`, `kind`, and `payload`; reject unknown kinds and unknown fields for v1. Maximum encoded inbound envelope: **4096 bytes**; validate size before parsing. Reject malformed UTF-8, duplicate JSON object keys and nonfinite/unrepresentable numbers rather than accepting a parser-dependent interpretation. JavaScript JSON cannot represent NaN/infinity as valid JSON tokens; overflow and values from alternative codecs still need explicit finite checks. Nested object/array counts must be checked before allocation. A proposed snapshot cap of **256 KiB** needs a defined chunking/baseline protocol or a safe explicit failure; never silently truncate authoritative state. Transport framing, duplicate-key detection and cap enforcement need actual pinned-SDK verification.

For admission, server verifies authenticated campaign membership, current room and ship generation, and tuple `(protocolVersion, clientBuild, simVersion, simHash, contentHash)` before input. Candidate v1 uses exact protocol/sim version/hash/content-hash equality and a server allowlist for client builds. Proposed hash representation is exactly 64 lowercase hex SHA-256 characters; actual canonical bytes and build/version grammar must be frozen with the content compiler, not inferred from a filename. Return a bounded `UPDATE_REQUIRED` with mismatch categories on failure, and never leak tokens/private campaign information. A client prediction cache cannot become authoritative because its version string happens to match.

## Proposed bounded input packet

Logical shape (illustrative JSON, not final codec):

```json
{
  "protocolVersion": 1,
  "kind": "input",
  "payload": {
    "streamId": "server-issued-uuid",
    "shipGeneration": 1,
    "sequence": 1,
    "estimatedTick": 10,
    "translation": [0, 0, -1],
    "rotation": [0, 0, 0],
    "held": [],
    "edges": [{"actionId": "unique-action-id", "action": "combat.primaryFire"}],
    "targetEntityId": null,
    "weaponGroup": 1,
    "allocation": null
  }
}
```

The server binds this envelope to the authenticated session rather than trusting a client actor, position, hit, damage, inventory or wallet field. `streamId` is a server-issued per-input-stream identifier; `shipGeneration` must match current authority and cannot grant it. Proposed identity encoding: opaque lowercase UUID text for server entity/stream/event IDs, maximum 36 bytes; action IDs are opaque ASCII tokens of 1–64 bytes, scoped to authenticated campaign/ship ownership generation. Exact UUID version, action grammar, canonicalization and generation encoding remain unresolved. Content IDs have a separate accepted 128-byte namespaced grammar; do not impose this entity-ID limit on content identifiers.

| Field | Candidate bounds and meaning |
|---|---|
| `shipGeneration` | safe integer `1..2^53-1`, exact current persisted generation; no wrap |
| `sequence` | safe integer `1..2^53-1`, contiguous per stream, starts at 1; no wrap |
| `estimatedTick` | safe integer `0..2^53-1`; first received at authoritative tick `T`, allowable `[max(0,T-6), T+2]` inclusive |
| `translation`, `rotation` | exactly three finite numbers each, `[-1,1]`; body-axis mapping and actuator treatment require accepted flight contract. No angle or velocity claim is accepted from client |
| `held` | at most 32 distinct approved registry identifiers, ASCII 1–64 bytes each |
| `edges` | at most 8 distinct `{actionId, action}` entries, action and ID ASCII 1–64 bytes; registry determines which may be held/edge and context |
| `targetEntityId` | null or authorized server entity ID; lookup/relevance cannot reveal a hidden contact |
| `weaponGroup` | null or integer **1–4**, narrowly accepted for G1 and matching §36.2's player-facing groups; a zero-based internal index requires a checked adapter and is never serialized as the group value |
| `allocation` | null or complete `{engines, defenses, weapons}` with finite shares each 0–1 and sum within `1e-12` of 1; it is a requested target, not proof that the ramp or resulting power changed |

Thirty newly admitted inputs per second per stream is a proposed sustained cap, with a separately specified bounded burst to tolerate scheduling. Do not conflate packet count and render frame rate. Validate registry action IDs and prevent `held`/`edges` duplication or context-incompatible actions according to the approved action-state machine; exact cross-list rules, binding names and simultaneous group/primary/secondary semantics need a decision. Invalid shape, unsupported action, stale generation, oversized packet, nonfinite values, invalid allocation or out-of-window tick is rejected without partial action or resource debit; public errors must not reveal whether an unauthorized hidden target exists.

## Server state and output event candidates

The committed state frame's proposed semantic payload is:

```json
{
  "roomId": "server-issued-uuid",
  "roomGeneration": 1,
  "tick": 12,
  "streamId": "server-issued-uuid",
  "ackSequence": 3,
  "baselineId": "server-issued-uuid",
  "entities": [{
    "entityId": "server-issued-uuid",
    "shipGeneration": 1,
    "positionM": [0, 0, 0],
    "velocityMps": [0, 0, 0],
    "orientationXyzw": [0, 0, 0, 1],
    "angularVelocityBodyRadps": [0, 0, 0]
  }]
}
```

These placeholder strings illustrate field roles, not valid UUID examples or a complete replica schema. Proposed numeric guards per component: position absolute value at most `10^12 m`, velocity magnitude at most `10^7 m/s`, angular-velocity magnitude at most `10^3 rad/s`; quaternion components in `[-1,1]` with norm within `10^-6` of 1 and a nonzero norm. All are finite IEEE-754 numbers. These extreme bounds are proposed corruption guards, **not** balance or the normal speed governor. Before acceptance, verify that every legal authored system/build remains strictly below them and that a normal governed ship cannot use the guard as a boost. Reject invalid source state or safely stop publication per an approved fault policy; never silently accept a zero quaternion or impossible magnitude. Precision, quaternion sign canonicalization and repair/normalization policy must match flight and journal contracts.

Candidate output types: `snapshot`, `delta`, `action_result`, `resync_required`, `update_required`. Each event includes the envelope, server-assigned event ID, room/generation and committed tick where applicable. `snapshot` establishes a baseline; `delta` explicitly names a retained baseline. Unknown/missing baseline requires a new snapshot, not speculative merging. Events and entity references are scoped by current interest: same system/instance first, then sensors/permissions. State does not include another character's private cargo, sealed loot, hidden patron flags or undiscovered positions. Before a relevant incoming projectile or damage event is presented, make the relevant target/projectile visible under the approved interest rules.

Candidate action result fields are `{eventId, roomId, roomGeneration, tick, shipGeneration, actionId, outcome, reasonCode?}`. `outcome` is one of `confirmed`, `rejected`, `unknown`; this is an action result, not a client-declared hit. Server-owned shot/projectile/hit/damage IDs and linked action IDs permit a predicted muzzle effect to be confirmed/reused once or rejected without invented damage. Exact reason-code registry, event retention and visibility are open. Campaign ledger effects reference their stable operation ID and sequenced outbox/committed room tick mapping; snapshots must not overwrite ledger truth. Do not publish a final durable effect or committed acknowledgment ahead of its required journal/transaction boundaries.

## Sequence, ack and reconnect candidate

`ackSequence` is a safe integer `0..2^53-1`: 0 means none committed for the new stream; otherwise it is the highest **contiguous applied and durably committed** input sequence. Packet receipt or a queued future input is not a committed ack. Duplicate committed input returns prior disposition without replaying its edge; a sequence gap requires resync. Reject inputs outside the proposed tick window, map accepted late movement to a future unsealed tick, and do not rewind movement on the client's assertion. At most one accepted movement state per stream per server tick; scheduling and bounded queue policy must preserve sequence order.

On disconnect close/fence the old stream and discard uncommitted queued input. Before allowing a new stream, authenticate and recover the committed journal frontier, ship ownership and final old-stream ack. An idempotent durable stream-generation transition yields a committed snapshot, final old-stream ack and new stream ID/ack 0. Client resets prediction and discards old unacknowledged inputs rather than resending old held controls or edges; a committed edge's action ID remains deduplicated across streams within the same ownership generation. A lost response with outcome no longer retained is `unknown`, not `rejected` and not permission for an automatic duplicate. A new room/ship generation fences the old owner and pending inputs. Reconnect operation IDs, token expiry/rotation, action-result retention and safe retry UX are still open; v1 cannot claim an enforceable dedup guarantee until they are specified and tested.

## Proposed acceptance tests and open approvals

1. Validate minima/maxima and just-outside boundaries for all integers, axes, shares, vector magnitudes, quaternion norm, byte/array limits; reject malformed UTF-8/duplicate JSON keys/nonfinite values with no partial state or debit. Fuzz nested input against limits. Verify a valid content ID longer than an entity ID limit is handled by the correct domain.
2. Match every fixture binding in `input-bindings-v0.json` to a registered action and permitted context/press/hold behavior. Verify wire groups **1–4** and checked internal mapping; resolve mouse/button semantics, group-selection routing, focus loss and pointer-lock behavior before approval; prevent chat/search input from firing or moving.
3. Exercise version/build/sim/content mismatch and stale generation before admission, valid/invalid stream sequence and tick window boundaries, duplicate/gapped/reordered packets, queue saturation, journal failure before acknowledgment, and reconnect with a lost ack and queued future fire edge. Confirm one ship, committed ack monotonicity per stream and no repeated shot/debit.
4. Validate full/delta baseline loss/recovery, negative/zero quaternion cases, state maximum magnitude, nonfinite values and exact target visibility filtering. Two actual clients must connect through the selected pinned SDK and `/game` proxy with a genuine WebSocket upgrade, reconcile prediction and see one server-confirmed shot. Headless protocol tests are not physical GPU or LAN acceptance.

Coordinator must approve/change: UUID/action/stream formats and no-wrap strategy; protocol version/build/hash canonicalization and migration rules; finite/range/packet limits based on authored scale; 6-past/2-future tick window, rate/burst/queue/ack semantics; event/baseline/codec and size handling; action reason/outcome and dedup retention; token security, authoritative interest and reconnect stream-fencing mechanics. G1's narrow 1–4 wire group decision is accepted, but no group routing/adapter implementation is accepted. The `flight-state-draft.md` and full energy contract remain unapproved; this document does not fill their missing control, collision or actuator rules.
