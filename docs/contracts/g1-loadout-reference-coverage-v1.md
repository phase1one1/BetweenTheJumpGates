# G1 loadout reference coverage v1

**Narrow coordinator acceptance, 2026-11-21.** For a loadout that has first passed its applicable schema, every declared global content-reference occurrence must be validated, including the hull reference, each installed outfit reference and each declared ammunition reference. A missing required array is not equivalent to a valid empty array. Diagnostics must identify the source occurrence so duplicate references or one invalid element cannot disappear through set-based aggregation.

This is a necessary coverage requirement only. It does not approve the draft loadout schema, exact wire paths, registry taxonomy, target types, fitting or any gameplay. Provenance references and hull-local mount and slot identifiers require separate validation in their own domains. The current v0 schema requires an ammunition array but permits it to be empty; this does not decide ammunition policy for any weapon.

Evidence and limitations: `docs/reviews/g1-loadout-reference-extraction-candidate.md`, `docs/reviews/g1-loadout-extraction-independent-review.md`, and the corresponding isolated reference and schema tests. Those examples are not a production extractor or proof of a complete pack.
