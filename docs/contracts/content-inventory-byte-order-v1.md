# Content inventory byte ordering v1

**Narrow coordinator acceptance, 2026-11-21.** For a finite inventory whose keys have already been authorized, converted to stable nonempty byte strings, and checked under the separately defined collision policy, order keys by unsigned lexicographic byte order: compare the first unequal byte numerically, and place a strict prefix before the longer key. Identical key bytes are a duplicate and must be rejected, regardless of their associated values.

This is a coordinator choice for deterministic ordering only. It does not define how paths become bytes, Unicode or case normalization, authorization, filesystem acquisition, collision policy, inventory framing, JSON canonicalization or a pack hash. The toy tests assume the stated preconditions and do not enforce them.

Evidence: `docs/contracts/content-inventory-byte-order-candidate.md`, `tools/reference/content-inventory-byte-order-candidate.test.mjs` and `tools/reference/content-inventory-order-independent.test.mjs`. Finite examples are not proof of safe filesystem traversal or an accepted content compiler.
