# Local tick publication invariant v1

**Narrow coordinator acceptance, 2026-11-21.** A purely local room result must not be presented as committed until the authoritative tick's required input/event journal and projections have durably committed. A failed or uncommitted tick cannot be presented as a committed result. Prediction or a clearly noncommittal receipt is a separate matter. Recovery may replay committed events to reconstruct the same logical state; replay is not a new action or permission to duplicate effects.

This is a necessary local ordering invariant, not a complete publication or acknowledgment protocol. A result dependent on an external ledger event also needs the relevant durable room mapping before publication under `journal-publication-v1.md`; later snapshots or acknowledgments must not reveal a dependent result ahead of its required boundary. The exact acknowledgment meaning, event identities, mapping, delivery, checkpoint, fencing and actual transaction implementation remain open.

Evidence: specification §§26.1 and 26.3; `docs/contracts/local-tick-publication-order-draft.md`, `docs/reviews/local-tick-publication-independent-review.md`, and `tools/reference/local-tick-publication-candidate.test.mjs`. Boolean examples do not establish durable PostgreSQL commits, network delivery or recovery.
