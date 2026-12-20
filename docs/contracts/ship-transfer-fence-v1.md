# Ship transfer source fence v1

**Narrow coordinator acceptance, 2026-11-21.** Once an authoritative ship ownership transition has committed, a stale source ownership generation must not newly simulate that ship or commit new effects on its behalf. Restoring an older checkpoint must not reactivate the old owner. A transfer reservation by itself is not a committed ownership transition or permission to activate a second owner.

This rule concerns effects newly authored by the stale executor. It does not automatically cancel a projectile, damage outcome, ledger event or publication already lawfully committed before transfer; their lifetimes and delivery remain separate decisions. Ship ownership fencing alone does not fence a stale room executor. Coupled multi-ship ticks require an atomic validation and commit strategy, not partial filtering after shared effects have been generated.

Evidence: specification §§26.3 and 31.4; `docs/contracts/ship-transfer-fence-candidate.md` and `docs/reviews/ship-transfer-fence-independent-review.md`. The examples are sequential and do not establish a real database fence, transfer race, checkpoint recovery, denied-arrival behavior or W0 completion.
