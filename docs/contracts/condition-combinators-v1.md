# Condition combinator syntax v1

Status: **accepted only for the three JSON combinator shapes** below. The coordinator selects a maximum of 32 immediate children for `all` and `any`, a versioned engineering limit rather than a number mandated by the specification. The independent syntax review and executable evidence are in `docs/reviews/condition-ast-shape-candidate-review.md`. This does not accept the full draft schema, any leaf operator, parser, evaluator, registry, authorization or W0 bundle.

- `all`: exactly the fields `op: "all"`, `version: 1` and `conditions`, an array of 1–32 separately validated child condition nodes.
- `any`: exactly the fields `op: "any"`, `version: 1` and `conditions`, an array of 1–32 separately validated child condition nodes.
- `not`: exactly the fields `op: "not"`, `version: 1` and `condition`, one separately validated child condition node.

Unknown fields and versions are invalid. The already-evaluated Boolean results follow `condition-boolean-ops-draft.md`; a valid false is not an error, and failed/unknown child evaluation must not become permission. These JSON shapes do not decide leaf types, total tree depth/nodes/bytes, cycle policy, duplicate-key handling, allowed state scopes, state snapshots, access or transaction authority. The current schema contains draft leaf definitions and is not accepted wholesale; the syntax fixture cannot prove authorization.
