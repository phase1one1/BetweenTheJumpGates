# G1 ammo and shot invariant

Status: **accepted only for the abstract server-authoritative invariant**, based on specification §§7.2–7.3, 26.1–26.3 and 31.4 and independent review in `docs/reviews/g1-kinetic-ammo-independent-review.md`. The example weapon, cooldown, magazine model, identity encoding and implementation are not approved by this decision.

For a valid, authorized ammo-consuming shot, its required ammo debit and authoritative shot event must commit together. A committed retry of the same action identity must not debit or spawn again; a conflicting reuse is rejected. A dry fire, failed admission or uncommitted tick must not leave a durable ammo debit or committed shot. Acknowledging a processed input is distinct from accepting its shot.

This invariant assumes separately verified current ownership, authorization, fitting, action identity, tick ordering and durability. It does not decide whether magazine rounds are room-owned or campaign-ledger lots, how reloads/transfers serialize, how many events are delivered, or how crash recovery and client prediction work. Those contracts and real concurrent, restart and two-client tests remain required. A non-ammo pulse does not demonstrate G1's no-duplicate-ammo objective.
