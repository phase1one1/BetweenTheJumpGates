# Condition and effect registry — W0 draft

**Unapproved proposal; no registry or authorization implementation is asserted.** Source: specification v1.3 §§14, 26, 28, 31.4 and 38, read with `content-compiler-v1.md` and `mission-lifecycle-draft.md`. Section 38 controls campaign lifecycle. Coordinator must approve grammar, effect versions, bounds and operation-specific transaction contracts before content or gameplay depends on them.

## Boundary and identity

Content is declarative JSON data. It cannot carry JavaScript, Lua, formulas interpreted as code, hooks, dynamic imports or executable URLs. Every AST node has an exact registered operation and version, an exact schema and supported context. Unknown operations, unknown versions, fields, discriminators or required capabilities are errors; never skip an effect, silently default a permission, coerce types or evaluate an unregistered expression. Parsing must detect duplicate keys and enforce bounded input size, nesting and node count before validation.

**Proposed** node envelope is `{ "op": <registered string>, "version": <positive integer>, ...operationFields }`, with strict unknown-field rejection and no operation polymorphism outside its declared schema. A compiler-selected registry keyed by `(category, op, version)` supplies exact operand types, source/target domains, scope, range, units and handler identity. This is an illustration of ownership, not an accepted schema or a claim that any node runs. Every schema version remains immutable after publication; changed semantics require a new version, compatibility/migration review and content-hash change. Unknown or incompatible versions fail compilation/admission before input acceptance.

The compiler validates declared permissions and references but **cannot authorize gameplay**. The authoritative server obtains acting character, run, source, target, presence, current campaign epoch and other state from trusted server context, not from a client-supplied AST or party leader. It rechecks capability, current policy, revisions, mode, ownership, range and resources at the transaction's commit boundary. An effect's inclusion in an approved template is necessary but never sufficient authorization. A failed operation produces no partial mutation, debit or published success; retries use the same stable operation identity and return the committed outcome.

## Condition registry: initial candidate families

| Operation | Proposed schema shape and semantics | Required restrictions |
|---|---|---|
| `all`, `any` | A bounded array of condition nodes. | Finite depth/node limits; explicit empty-array behavior must be approved. Fail closed on invalid child/context, not by dropping it. |
| `not` | Exactly one condition node. | Boolean only; an invalid/unknown result is an error and must not become authorized via negation. |
| `compare` | Registered comparison operator and typed operands. | Explicit domains/units, finite ranges and numeric precision; no dynamic property paths or implicit conversions. |
| `hasFlag` | Registered flag reference and declared scope. | Distinguish immutable content flags from persisted character, run, world and campaign state; missing/unknown references are errors, not truthy defaults. |
| `hasLicense` | Registered license/permission kind for a server-resolved subject. | The target character and permission type are authoritative; current policy and expiration remain separate checks. Party membership cannot lend personal permissions. |
| `hasCargo` | Registered commodity/lot selector and bounded positive integer quantity. | Preview is a predicate only; delivery/transfer must subsequently revalidate and consume exact versioned custody under lock. A cached amount never authorizes delivery. |

Exact keys, enum operators, arithmetic/string representation, recursion limits and flag/reference registries remain open. Conditions return a valid Boolean **or an explicit error**, not a third value that can be negated into permission. No condition changes state. Scope must be declared and statically compatible with the template and runtime trusted context; undeclared scope, absent required record or unknown identifier rejects.

## Effect registry: initial candidate families

Names are specification examples, not a commitment that any is implemented. Each operation/version requires a separate concrete JSON Schema, allowed source/template types, source and target identity domains, permitted scopes, parameter ranges and units, required capabilities and state predicates, transaction owner/locks, operation identity, ordering, failure/retry semantics and emitted durable events. A family without this entry is unavailable.

| Candidate | Required scope/authorization boundary |
|---|---|
| `grantCredits` | Server-authorized recipient and integer credit ledger; distinguish sealed personal mission entitlement from spendable credits and apply exact destination/claim checks. No generic procedural mint. |
| `transferCargo` | Versioned lots/custody, consent and capacity under ledger transaction; exact units move once. Mission-bound goods obey their declared custody/delivery restrictions. |
| `adjustStanding` | Registered faction/character and bounded standing transition; must not imply license, compact or world ownership. |
| `setFlag` | Explicit registered flag and scope, with source permissions. It cannot write arbitrary private flags, allegiance, campaign epoch, world milestone or ledger fields. |
| `spawnEncounter` | Authored/registered encounter profile, bounded budget, permitted instance/mode and server-selected location/lifetime; reconstructed archive sources remain non-exportable. |
| `offerMission` | Registered template and current chapter/access policy; an offer cannot enroll a player, reserve a binding choice or force a branch. |
| `grantLicense` | Specific typed civil permission and eligibility; it cannot create a patron compact, historical proof or live homeworld permission through an ordinary generic effect. |
| `changeLocalMarket` | Authorized market scope and bounded configuration/update against current world/epoch; no duplicated cargo or unauthorized chapter mutation. |
| `extractOre` | **Server-only candidate**, not implied by a weapon hit or generic grant: finite deposit generation, fixed extraction units/cycles, grade, reservation, capacity and unique extraction event under the approved ore/custody transaction. Exact parameter schema and concurrency rules remain open. |
| Authored milestone world transition | **Separate candidate operation**, not generic `setFlag`: explicitly approved authored milestone, campaign epoch plus world/milestone version, permitted prior state and idempotent commit/outbox. Procedural templates have no world/chapter mutation authority by default. |

Amounts, coordinates, weight/rate intervals, duration, resource limits, target-ID grammar, lock order, event encoding and error codes must be frozen for each operation. Authoritative gameplay effects must not consume visual mesh geometry or execute from a browser-provided message. Multi-effect bundles need explicit ordering and atomicity; do not assume a list of individually valid effects is an atomic transaction. If a bundle spans room journal and campaign ledger, use an approved handshake without a circular lock wait or publishing uncommitted irreversible effects.

## Mode, progression and presence constraints

- `LIVE` effects require current live/epoch and relevant world/character authorization. `STORY_ARCHIVE` cannot mutate live history, and physical reconstructed cargo, hulls, credits, ore and installed items are tagged `nonExportableArchive` across sale, boarding, salvage, gift and transfer handlers. Real carried property retains its source identity. Separately budgeted ordinary reward generation uses its own approved source event.
- `CLAIM_ARCHIVE` allows only a previously earned character-specific exact-destination claim and safe return, not fresh objectives, markets, mining, boarding, reward generation or story choice. Historical proof is not `PATRON_LIVE` permission and a late claim cannot reopen a closed sponsor window.
- Shared mission success seals eligible individual entitlements; it does not itself pay each character or consume a story choice. Personal claim requires that character's current versioned exact-destination docking/authorized archive presence, existing sealed entitlement and valid intent. `atDestination` is derived, not an authoritative sticky flag.
- Step and cross-patron reservations, revision checks, explicit refusal/abandonment/defection, per-run ordinary keys and separate first-completion uniqueness are server invariants; declarative effects cannot override them. Chapter cutover serializes against admission/success, and world writes require the correct campaign epoch and world/milestone version.
- Objective contributions are generation-scoped and deduplicate both source-event and logical source-entity where required. Delivery consumes exact versioned custody and updates progress/success atomically. Reward sequence and pity are locked together per character/reward family; claims cannot reroll. Same-system boarding shares use one authoritative character presence record, not mission-support qualification or a count of hulls.

## Starter acceptance and negative test matrix

These are required tests to implement, **not results**:

1. Compile valid fixtures for every registered `(op, version)` and schema; reject unknown op/version/field, duplicate JSON keys, unsupported reference, oversized/deep nodes, invalid operand types, nonfinite/out-of-bounds numbers and invalid empty combinators. Exercise errors through `not` so failure cannot become permission.
2. Reject flag or effect scope escalation, client-supplied subject/epoch, ordinary-template `extractOre`, procedural world mutation, generic license granting patron access, and unknown template capabilities. Check both compile-time and authoritative runtime paths, including missing state/fail-closed behavior.
3. A valid offer does not enroll; mission acceptance does not automatically opt a guest into progression. One participant's landing does not pay another. Abandoned/defected intents cannot be restored by late claims; closed sponsors grant at most eligible historical outcomes.
4. Race a chapter cutover against success and verify one serialization order and no stale live-world write. Reject every forbidden `CLAIM_ARCHIVE` action and any `STORY_ARCHIVE` reconstructed-physical export while preserving real carried property.
5. Race cargo delivery against sale/loss and two miners against finite ore; prove conservation, bounded reserve and one unique event. Duplicate IDs return prior result; fresh IDs cannot reconsume prior units. Replay/abort must not publish partial effects.
6. Run simultaneous reward generation across rooms at pity threshold, duplicate operations and crash injection across ledger/outbox/journal boundaries; prove one sequence/pity result and committed-prefix recovery. Test same-system plunder with docked, ejected, transit and hull-switch cases separately from mission support.
7. Rebuild identical valid registered inputs on supported environments and verify canonical pack/hash and stable diagnostics; mutate operation version/schema/authoritative transforms and prove changed hash or explicit rejection. Join mismatch fails before accepting inputs.

## Decisions required before W0 approval

Select exact Schema 2020-12 encoding, scope enum, AST property names, registry and content version identities, operation-specific source capabilities, all parameter bounds/units, `all`/`any` empty behavior, numeric precision/overflow and node limits. Approve effect bundling/atomicity and journal↔ledger ordering, use of offline/archived contexts and explicit transaction/result error semantics. Assign a reviewer for each operation and freeze executable positive, negative and database fault-injection fixtures. The spec's examples and this proposal do not themselves implement or approve any runtime handler.
