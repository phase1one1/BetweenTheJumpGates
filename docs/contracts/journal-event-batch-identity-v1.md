# Journal event identity within a tick batch v1

**Narrow coordinator acceptance, 2026-11-21.** Distinct event entries in one committed tick batch must have distinct event IDs. Repeating an ID within that batch cannot be treated as a second event, even if the entry's bytes match. A conflicting effect using the same event ID cannot be treated as an identical retry. How a retry discovers an existing result and how payload equivalence is determined remain open.

Replay into an earlier checkpoint reconstructs the same logical event and must not create another grant or debit. An already-applied projection needs its own correct checkpoint or application frontier; a single global seen set is not sufficient evidence for every projection. Event IDs, operation IDs and per-recipient delivery IDs have different roles and are not made interchangeable by this rule.

This acceptance does not determine uniqueness across ticks, rooms or generations, ID encoding, retention, event order, delivery, checkpoint storage, or durable deduplication. Evidence: specification §26.3; `docs/contracts/journal-event-identity-candidate.md`, `docs/reviews/journal-event-identity-independent-review.md`, and `tools/reference/journal-event-identity-candidate.test.mjs`. The toy examples do not prove real storage, replay, or conflict handling.
