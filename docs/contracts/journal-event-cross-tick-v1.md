# Journal event identity across ticks v1

**Narrow coordinator acceptance, 2026-11-21.** In the committed history of one identified `(campaignId, roomId, roomGeneration)` journal, two distinct new event entries at different ticks must not reuse an event ID. Replaying or redelivering an original event does not create a new event. A conflicting effect under the same ID cannot be treated as an identical replay.

This is a minimum scope, not permission to reuse IDs in other rooms, campaigns or generations. Complete event-ID scope, allocation, equality, retention, checkpoint/frontier atomicity and delivery identity remain open. A projection restored to an earlier checkpoint must reconstruct the original event; a projection whose checkpoint already includes it must not apply its effect again. A global seen flag detached from the restored projection's checkpoint is insufficient.

Evidence: specification §§13.2 and 26.3; `docs/contracts/journal-event-cross-tick-candidate.md` and its independent review. The finite examples assume valid ordered records and checkpoints; no database uniqueness, compaction, concurrency or crash recovery has been established.
