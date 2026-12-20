# G1 weapon-group number uniqueness v1

**Narrow coordinator acceptance, 2026-11-21.** An already validated effective G1 loadout may contain at most one weapon-group record for each player-facing group number. If two records declare the same number, reject the loadout rather than merging them. This is a coordinator choice for an unambiguous representation of the four controls, not an explicit specification ban on duplicate records.

The rule does not require every group to be present and does not decide whether a mount can appear in multiple groups, how held fire is deduplicated, group selection, inheritance or override flattening, source diagnostics, or runtime firing. Existing accepted wire numbers remain 1–4; this rule assumes applicable schema validation has already checked the value.

Evidence: `docs/contracts/g1-group-number-uniqueness-candidate.md`, `docs/reviews/g1-group-uniqueness-independent.md` and `tools/reference/g1-group-uniqueness-candidate.test.mjs`. The examples do not implement gameplay or establish the missing group policies.
