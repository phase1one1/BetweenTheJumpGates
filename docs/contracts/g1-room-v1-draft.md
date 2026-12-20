# G1 room identity and tick serialization — candidate v1

Status: **draft, not accepted and not implemented**. Source: specification v1.3 §§5.3, 6.1, 13, 19.2, 26.1–26.3 and 31.4(F), with §38 authoritative for campaign state. This proposes a reviewable single-room technical-proof representation; coordinator approval of the full W0 bundle and executable evidence are still required before dependent gameplay. It does not define production authentication, a full campaign database or a replacement for the campaign outbox/transfer contracts.

## Candidate identity representation

- A unique room key is `(campaignId, systemId, phaseId, instanceId)`. Propose canonical lowercase hyphenated UUIDs for campaign, phase, instance, server-generated room, entity, character, stream and event IDs, with a 36-byte exact textual encoding. `systemId` is an accepted content-ID string, not a UUID or coordinate. Validate UUID variant/version and generation using a separately approved identity rule; the fixed values below are illustrative, not credentials or authorization.
- The database uniqueness candidate is `(campaign_id, system_id, phase_id, instance_id)` for a logical room mapping. A server-generated stable `roomId` identifies that mapping; a monotonically increasing positive `roomGeneration` fences an old executor on restart/replacement. Never create two active executors for the same logical room generation. Record and atomically advance generation using the chosen database transaction/lease protocol; merely starting another process or changing an in-memory flag is not a fence.
- A character has one authoritative campaign presence and at most one active ship; a ship has stable entity ID plus positive persisted `shipGeneration` ownership fence. An authorized input stream has its own server-issued `streamId` and generation; neither a stream nor room generation is the ship generation. Verify the authenticated campaign membership, current ship ownership/generation, current room and compatibility tuple on join/reconnect. `streamId` and client-supplied generations are preconditions, never authority.
- A technical-proof scenario has two independent authenticated development identities, each with one ship entity of the same fixture hull type. An inactive/hangar ship is not a second active presence. Dev identity provisioning is isolated, explicitly enabled and must not be usable in production; actual credentials, token lifetime/rotation, membership records and duplicate-login policy remain separate unapproved contracts.

## Candidate tick/event record

Use fixed simulation step `1/30 s` and a nonnegative JavaScript-safe integer tick. **Proposed numbering:** baseline state is tick `0`; each subsequent durable batch in a room generation increments by one. Maximum tick and generation value is `2^53-1`; reject overflow and require an explicit maintenance/transition policy instead of wrapping. Wall-clock lag never changes `dt`. The executor serializes admission, sealing and commit for one room generation; other rooms remain independent. A durable tick journal batch has the logical key `(campaignId, roomId, roomGeneration, tick)` and ordered records:

```json
{
  "recordVersion": 1,
  "campaignId": "11111111-1111-4111-8111-111111111111",
  "roomId": "22222222-2222-4222-8222-222222222222",
  "roomGeneration": 1,
  "tick": 1,
  "simVersion": "g1.fixture.v1",
  "simHash": "0000000000000000000000000000000000000000000000000000000000000000",
  "contentVersion": "g1.fixture.v1",
  "contentHash": "1111111111111111111111111111111111111111111111111111111111111111",
  "orderedInputs": [],
  "orderedEvents": [],
  "appliedExternalEvents": []
}
```

These UUIDs and hashes are **synthetic shape examples**, not verified content or simulation hashes. Proposed version strings are bounded opaque identifiers; hash strings are exactly 64 lowercase SHA-256 hex characters. The official canonical content/simulation bytes, record encoding, hash algorithm approval and schema version migration must be frozen before real join/replay. A hash-shaped string is not evidence that a pack exists.

Propose a unique journal constraint over the logical key and an event uniqueness constraint under a globally unique server event-ID policy; exact transaction isolation/foreign keys and generation fence checks are pending. Each admitted input record includes authenticated stream identity, sequence, ship/entity generation, validated payload and deterministic intra-tick order; the server journals applied tick. Proposed order for multiple streams is canonical byte-order stream ID, then sequence, with at most one movement input per stream/tick. This order must be reconciled with accepted action, pilot/weapon and fairness rules. Actions use server-validated IDs and authoritative ticks, not client-declared hits. `orderedEvents` includes shot, rejection, projectile/hit/damage/destruction IDs as applicable, with original action IDs, explicit order and required debit facts. A rejection may be a committed event without a debit.

Preserve the full spec tick sequence: validate/deduplicate → power ramps/reservations/admission → tentative translation/rotation → hull sweep/impulse → governor and safety guard → projectile sweep against authoritative start/end transforms → collect hits then resolve damage → mission events → durable commit → publish. Equal-time combat hits sort by time of impact then attacker/projectile ID per §26.2; an independent stable-ID tie rule is needed for other contacts. An accepted input's ack advances only with the durable tick that processed it, including a committed action rejection; transport receipt, queued input and a failed tick do not advance committed ack. Per-stream ack is scoped to stream generation and cannot skip an admitted sequence.

`appliedExternalEvents` records an external ledger operation ID, campaign sequence, target-delivery identity, applied tick and intra-tick order for each committed application. It is empty for a strictly isolated proof with no ledger-affecting operations; it must not be omitted from the format or falsely represented as support for live economy. The actual room→campaign outbox handshake, immutable target routing, lock ordering, SQL isolation and no-cross-room-await design remain open in `journal-handshake-draft.md` and `ledger-decisions-draft.md`.

## Checkpoint and replay candidate

Propose a checkpoint every 150 **committed** ticks (5 seconds at 30 Hz), configurable after measurement. A checkpoint is atomically bound to campaign/room/room-generation, last committed tick, sim/content versions/hashes, complete simulation/RNG state and entity ownership generations. A replacement executor first verifies/fences its owner generation and reads current campaign ownership; it cannot resurrect a ship transferred or destroyed after the snapshot. It restores the latest verified checkpoint and replays journal batches after that tick in exact recorded order using the pinned sim/content versions. Publication and acknowledgments resume only after recovering a valid committed frontier. Client prediction is reconciled; no uncommitted action becomes durable merely because a client saw a provisional flash.

Candidate serialization is a bounded, versioned record with explicit required fields, no duplicate JSON keys or unregistered event types, finite SI physics values and schema error paths. JSON here specifies semantic shape only; numeric canonicalization, binary encoding, RNG algorithm, replay tolerance and immutable event payload schemas need approval. Do not promise cross-runtime bitwise floating-point determinism (§6.1); define a supported pinned runtime and verification tolerance, persist authoritative corrections, and test recovery. Room checkpoint/replay cannot overwrite wallet, cargo, entitlement or ownership ledger truth.

## Review vectors and independent evidence

These are proposed **acceptance designs**, not executable results:

1. **Same key and generation:** use the example campaign/room UUIDs above, candidate `system.fixture.test`, phase `33333333-3333-4333-8333-333333333333`, instance `44444444-4444-4444-8444-444444444444`, room generation 1. Two distinct authorized characters with different ship IDs/generations join that one key; a different instance UUID is isolated. Attempt two executors for `(roomId,1)`: only the holder of the valid persisted fence may commit tick 1.
2. **Ordered input and ack:** for the same committed room tick, streams `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` and `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` each have contiguous sequence 1. Under the proposed byte-order rule A precedes B; both acknowledgment values become 1 only after tick 1 durably commits. Resend A/1: no second action/debit. A gap A/3 before A/2 is unadmitted and cannot move ack. Verify actual approved action/collision precedence independently of stream order.
3. **Commit failure:** inject failure before tick 2 journal commit after a provisional shot is computed; authoritative frontier/ack and ammo remain at tick 1, no final shot publication. Retry/recover must not duplicate the shot. Inject failure immediately after tick 2 commit but before publication: recover tick 2 exactly once and publish/reconcile its original event ID and debit.
4. **Checkpoint boundary:** commit through tick 151, checkpoint at tick 150, crash after tick 151 commit. Restore checkpoint 150, replay committed tick 151 exactly once with matching hashes/RNG, and recover the correct entity/ship generation and input ack. A corrupted/incompatible checkpoint must fail closed or use a verified older checkpoint plus journal; it cannot overwrite current campaign ledger/ownership.
5. **Generation fence:** advance room generation 1→2 through the approved durable fence. A delayed generation-1 writer and old stream cannot commit/publish into generation 2; a reconnecting character receives the authoritative current ship and committed snapshot, not a new hull. Test transfer/ship destruction racing checkpoint restore under the separately approved ownership contract.
6. **Cross-room event mapping:** campaign operation committed once, targeted result delivered twice, must acquire one applied mapping at the recorded room tick/order and one final effect; failure before mapping retries delivery, failure after mapping replays the same mapping. This requires the real outbox/ledger contract and PostgreSQL test, not just this isolated-room draft.
7. **End-to-end G1:** two distinct authenticated clients use the actual pinned SDK through HTTP matchmaking and the `/game` room WebSocket, pilot separate same-type ships, see authoritative power/flight and camera changes, fire once with one ammo debit, then disconnect/reconnect and reconcile. Use a real sample pack/socket/collision fixture and applicable backend/device checks. A local chat spike or Node-only test cannot satisfy this fixture.

## Cross-contract blockers

Coordinator must reconcile UUID format and `systemId` mapping with accepted content identity; select protocol group numbering, sequence/tick window, safety cancellation/reconnect and token policy; approve tick energy, pilot actuator priority, quaternion/collision and G1 weapon contracts; define baseline/checkpoint/journal/event schema and hash bytes; specify atomic DB journal/ownership/outbox behavior and lock/fence order; and create real SQL, concurrent/fault-injection tests and a complete validated content/asset pack. W0 requires the wider campaign lifecycle, route/access, loot, mining, trade and law/escrow contract freeze as well; this draft does not waive that prerequisite or constitute their implementation.
