# Checkpoint and applied-event frontier v1

**Narrow coordinator acceptance, 2026-11-21.** A recoverable room checkpoint's projection and its recorded applied-event frontier must describe the same committed boundary. Recovery must not treat an event absent from that projection as already applied, or reapply an effect already represented in the restored projection. The checkpoint and its frontier must be validated as a consistent cut before use.

If a campaign event has committed but has not yet been mapped to the room, it has no original applied room tick to replay. It needs the separately governed idempotent delivery and durable mapping; after mapping, recovery preserves that committed mapping. Different rooms, effects and projections may have different frontiers. This rule does not choose a scalar global frontier, storage encoding, lock/transaction strategy, retention, compaction, event ordering or a recovery algorithm.

Evidence: specification §§26.3 and 31.4(F); `docs/contracts/journal-checkpoint-frontier-candidate.md` and `docs/reviews/journal-checkpoint-frontier-independent-review.md`. The finite examples do not establish actual durable checkpoints, fanout, concurrency or crash recovery.
