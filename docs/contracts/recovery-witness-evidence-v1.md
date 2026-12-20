# Recovery witness evidence v1

**Narrow coordinator acceptance, 2026-11-21.** If a recovery validation relies on a witness to establish a particular fact, a witness that is absent, unverified, stale for that claim, or conflicting does not establish it. Treat that fact as unresolved until independently sufficient evidence or a documented reconciliation establishes it. A matching old value alone does not prove freshness or absence of later committed effects.

A known later durable commitment contradicts a claim that an earlier frontier is current or complete unless the recovery proposal accounts for it; an intentionally historical archive can coexist with later commitments. Different scopes cannot automatically be treated as conflicting or reconciled.

This is an evidence rule, not a mandate for a particular witness, permission to restore, or a prohibition on other sufficient evidence. Witness authority, authentication, rollback protection, retention, scope and operator workflow remain open. Evidence: specification §§18, 26.3 and 31.4(F); `docs/contracts/recovery-witness-evidence-candidate.md` and the independent review delivered in the working session. Its finite examples assume comparison facts and do not implement a verifier.
