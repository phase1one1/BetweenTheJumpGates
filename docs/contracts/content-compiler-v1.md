# Content compiler and schema contract v1 — W0 candidate

**Status: draft; not an approved schema, compiler, registry, or evidence of game functionality.** Sources: design specification §§5, 14, 26, 27–28, 31 and 38. Section 38 is the canonical campaign-lifecycle contract and supersedes older shorthand. Centralize shared schema, protocol, migrations, effect registry and lockfile ownership. Freeze reviewed types, parameter ranges and fixtures before gameplay implementation consumes them.

## Identity, versions and inputs

Each authoring document declares a registered kind, globally unique stable namespaced lowercase content ID, schema version, content version, provenance and the kind-specific required fields. The compiled immutable pack and saved campaign carry `schemaVersion`, `contentVersion` and `simVersion`; multiplayer join also negotiates protocol/client build, simulation version or hash, and server-approved content hash. An incompatible or missing required version/hash rejects admission with an actionable update/reconnect diagnostic before accepting input.

Authoring inputs are data, not executable code. The compiler accepts only registered JSON document kinds and schema versions, known references and declared supported resource types. It must not `eval`, import, invoke script hooks, or load arbitrary JavaScript/Lua from a content pack. New game behavior requires a reviewed engine extension, versioned grammar/schema/registry entry and regression tests. Asset IDs and lore source-tier records are distinct from external asset permissions; provenance labels cannot automatically prove canon or rights.

Use a single approved JSON Schema validator, with strict object fields at every nested schema level. Reject unknown fields, unknown discriminator variants, duplicate IDs, invalid/missing versions, unresolved or ambiguous references, nonfinite or out-of-range numbers, and unsupported required schema features. Detect duplicate JSON keys before parsing loses that evidence. Do not silently discard unknown fields or replace unsupported mechanics with defaults. Discriminator names, schema draft and numeric bounds remain to be approved.

## Pipeline and inheritance

1. Discover declared inputs within allowed pack roots, parse strictly, and validate each authored document against its exact registered version. Preserve source filename and JSON pointer for diagnostics.
2. Resolve one-parent inheritance where the family permits it. Reject missing parent, cycle, incompatible kind or forbidden override. Arrays need explicit override semantics; neither concatenate nor replace implicitly until the specific rule is frozen. A flattened result must be a new value, never a mutable shared template or live save.
3. Validate flattened documents again, then global IDs/references and family-specific semantic rules: fits, mounts/socket references, mutually exclusive slot/mount assignment, quantities, registered effects and curves, lore/provenance review flags, finite budgets, route and mission graph correctness, reachable branches and fallback art. For launch galaxy validate the exact §32 graph and its access constraints separately from runtime authority.
4. Produce immutable, flattened artifacts and an index/manifest only after the entire required pack passes. Errors name source file, pointer, relevant ID/reference and failure. Review warnings may flag unverifiable canon but cannot assert source authenticity; missing mandatory evidence is an error at the gate where it is required. Do not publish a half-valid pack as accepted. In development a clearly labeled diagnostic placeholder may be used only where explicitly allowed and must not change authoritative rules or count as an accepted asset.
5. Freeze the compiled pack per campaign; a new pack/version requires a compatible migration and save backup. Production hot reload is off. Developer previews use disposable baseline state and never invisibly rewrite persisted saves.

## Versioned condition grammar

The initial permitted condition families are `all`, `any`, `not`, `compare`, `hasFlag`, `hasLicense` and `hasCargo`. A candidate AST represents each node with one registered `op` discriminator and an exact set of versioned, typed arguments. A registry lists operand types, permitted scopes, reference domains, evaluation rules, finite bounds and version for every operation. `all`/`any` contain condition nodes; `not` contains one condition; comparison operators and operand types come from a finite allowlist. Exact property names, empty-array behavior, nesting/node limits and numeric/string bounds remain open; do not guess them in implementations.

Conditions are declarative predicates over server-provided, authorized snapshots. Compile-time validity is not runtime authorization. Missing referenced values, invalid types, unsupported operation versions and unavailable authorization context must fail closed with a diagnostic; never implicitly coerce unknown permissions to true. Scope resolution must explicitly distinguish shared campaign, world/epoch, mission run and individual character. Discovery and route data do not grant patron or technomage access. Client previews and cached UI flags never authorize a transaction.

## Versioned effect registry and authorization

Initial effect families described by §14 include `grantCredits`, `transferCargo`, `adjustStanding`, `setFlag`, `spawnEncounter`, `offerMission`, `grantLicense` and `changeLocalMarket`. These names describe candidates, not proof of implementation or a blanket grant. Each registered effect version must define:

- Exact schema, required fields, numeric ranges/units, target identity types and reference kinds.
- Allowed source/template types, scope, required server-side authorization and live/epoch/version predicates; procedural content has no world/chapter mutation authority by default.
- Authoritative transaction boundary, conflict handling, unique operation/idempotency key, retry and crash semantics, emitted events/outbox mapping and observable errors.
- How it interacts with immutable template data, reserved resources and durable inventory/currency/progression; what is rejected without side effects.

Only approved authored milestones may change shared patron alignment, subject to campaign epoch and world version. An effect declaration is never permission to bypass current policy, local legal state, ownership, participant eligibility, or capacity checks. Compile-time rules reject impossible scopes and unauthorized template/effect combinations, while the server revalidates live authorization and revisions at commit. Registry IDs/versions cannot be silently redefined in place; migration and compatibility policy are required.

## Campaign-specific content gates

- Mission templates declare chapter interval, explicit cutover policy (`PORTABLE`, `ARCHIVE_CONTINUE`, `CANCEL_RECOVER`, or narrowly justified `BLOCK_CRITICAL`), instance mode and scope; executable validation rejects missing recovery/branch destinations or unreachable decline/continuation paths. No archived or stale-epoch template can submit a live-world mutation.
- Eligible shared success seals individual rewards; an effect cannot award a participant's personal claim merely because another participant landed. Exact-destination landing and current authorized presence are required. Ordinary entitlement and story intent are separate; historical proof cannot reopen an expired live sponsor window.
- Archived reconstructed physical inventories use non-exportable source policy, while already-existing real property retains its source identity. `CLAIM_ARCHIVE` only allows the earned claim route and claim, not fresh objectives, mining, markets, boarding, rewards or live access.
- Mission event/delivery declarations include attempt-generation and deduplication identities; freight is conserved and delivery consumes exact authorized custody atomically. Loot generation/pity serializes by character and reward family. Boarding shares use same-system character presence, distinct from mission support filters. Content cannot override these server invariants by effect configuration.
- Validate the 38 launch units and all refusal, failure, recovery, guest and restricted-destination branches against the actual compiled IDs and chapter policies before campaign acceptance. Illustrative snippets alone are not a resolved acceptance pack.

## Deterministic compilation and hash proposal

Given identical valid source bytes, registered compiler/validator versions, schema registry and declared input assets, emit byte-identical compiled artifacts and the same content hash across supported environments. Proposed manifest hashing: hash canonical bytes of a sorted inventory of normalized pack-relative paths and file hashes plus compiler/schema/registry versions; exclude the final hash field itself and timestamps/absolute paths. Hash compiled payload and authoritative socket/collision transforms; reference them from the final manifest. Exact canonical JSON serialization, Unicode and number normalization, path casing/separators, line endings, symlink policy, algorithm and compatibility rules must be frozen and tested before being relied upon. Do not silently include nondeterministic directory order, machine paths, wall clock, random IDs or tool-version-dependent output.

Compare source provenance and asset hashes as declared inputs; missing/changed assets must cause a reproducible failure or an explicitly versioned rebuild. Client and server must consume matching compiled authoritative transforms/content hash; mismatch rejects join. Build metadata such as timestamps may be emitted outside the hashed authoritative payload if explicitly labeled non-authoritative. A hash proves byte identity, not correctness, art quality or rights.

`tools/reference/pack-inventory-v0.mjs` explores a domain-separated SHA-256 inventory over sorted, deliberately restrictive lowercase ASCII paths and declared file hashes. It does not read files, verify their bytes, resolve symlinks, hash compiled content, handle arbitrary platform paths or freeze the pack-hash contract. Its rejection of uppercase and Unicode is a candidate constraint, not an accepted authoring policy.

## Evidence required before approval

- Choose exact schema draft/validator, ID/version encoding, AST property names, complete parameter tables and effect/predicate scope matrix; approve intended nonfinite/overflow behavior, recursion/resource limits, empty logical operators and deterministic array semantics.
- Add real positive/negative schema and cross-reference fixtures, duplicate-key detection, inheritance/cycle/override cases, missing fallback art and socket/budget checks, and deterministic reproducibility/hash tests across supported platforms.
- Test mismatched pack/client/server join rejection and content migration/backup; prove no production hot reload changes a live campaign. Test current policy, stale epoch, guest/personal identity, branch/claim/archive and transaction fault cases in §38 against the actual implementation.
- Provide an actual content-only hull/outfit/missile addition resolving all dependencies in two clients without changes to simulation or server handlers. An example JSON, this draft, or a valid topology fixture alone does not satisfy that acceptance gate.
