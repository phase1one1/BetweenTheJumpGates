# Galaxy authoring schema proposal — draft W0

**Status: proposed, not approved and not a JSON Schema or runtime implementation.** Authority: design specification §§3, 5.3, 9, 14, 29, 32 and 38. Section 38 controls campaign lifecycle where older shorthand differs. The current `content/systems/launch40.json` is a topology review fixture, not a complete playable content pack. This proposal requires coordinator review, precise grammar and executable schema/fixture approval before implementation depends on it.

## Scope and representation

A versioned immutable content pack contains individual **system** records, **route** records and a **galaxy** index. Stable namespaced IDs such as `system.epsilon` identify systems; the integers 1–40 in §32 are fixture aliases, never server entity IDs. Keep aliases as explicit `mapKey` values for baseline comparisons and migrate existing references rather than silently renumbering. The game's release has exactly 40 unique system IDs and keys, with the exact undirected baseline edges in §32.3. Aliases are not coordinates and the schematic map must not imply canonical astronomical geometry.

This is an authoring model; version fields and ID grammar are subject to the shared W0 content contract. Reject unknown fields once that contract and migration policy are frozen. Do not evaluate executable code embedded in content.

## Proposed system record

| Field | Proposed meaning and validation |
|---|---|
| `id`, `schemaVersion`, `contentVersion` | Stable namespaced system ID and explicit schema/content versions; unique within the compiled pack. |
| `mapKey`, `label` | Unique integer baseline alias and nonempty display label; map keys 1–40 must retain the §32.2 ID and label mappings. |
| `sourceClass`, `provenance` | `sourceClass` is roster class `R` or `I`; 17 R and 23 I on the baseline. A provenance record separately provides the actual screen/production/licensed/inspired/adapted tier, citations and unresolved status. `R` alone is not a verified screen citation or asset permission. |
| `regionId`, `schematicPosition` | Authored regional-profile reference and finite schematic position. Position is presentation, not navigation authority or real astronomy. |
| `baselineCultureId`, `baselineAuthorityId`, `alignmentPolicyId` | Separate references for culture, governing authority and allowed patron influence. Nullable authority where appropriate; no automatic ownership/alignment inferred from region. Dynamic state belongs to campaign persistence, not this record. |
| `role`, `inhabited`, `portIds`, `landmarkIds`, `opportunityIds`, `encounterProfileIds` | Nonempty authored role and reference lists. Normal inhabited systems require a port, earning opportunity, landmark and travel/event purpose. Restricted ancient destinations instead need authored service content; mining/survey systems require finite resource or anomaly profiles and a valid sale route. Actual records and detailed validators remain to be authored. |
| `entryPolicyId`, `discoveryPolicyId` | References to reviewed declarative policies, not actual player permissions or dynamic discovery state. Entry and route-discovery predicates must be separately evaluated. |

## Proposed route and galaxy records

The galaxy index references the 40 systems and 44 baseline routes, plus explicit Vorlon homeworld, Shadow homeworld and haven identities. A route has a stable `id`, two distinct system IDs, a bidirectional baseline designation, authored duration class, security profile, gate/drive requirements, discovery-policy reference and allowed-era policy. An era policy specifies availability; live open/closed, discovery and chapter state are separately persisted. Both endpoints must exist. Treat `[A,B]` and `[B,A]` as the same baseline edge for duplicate checks. The initial fixture may use numeric pairs solely as a review representation; compilation must resolve them to stable system IDs.

Policy references must point to registered, bounded, versioned declarative predicates in the shared condition grammar. Do not invent an unregistered expression, execute arbitrary content code, or let the route record itself authorize a jump. Each first-release jump follows one existing, discovered, currently permitted edge; a jump drive does not create arbitrary-coordinate travel. The exact schema for epoch ranges, directional exceptions, policy combination and discovery sharing remains open until W0 accepts the condition and transfer contracts.

Illustrative record shape, **not a validated schema or final content**:

```json
{
  "id": "system.epsilon",
  "schemaVersion": "DRAFT",
  "contentVersion": "DRAFT",
  "mapKey": 1,
  "label": "Epsilon",
  "sourceClass": "R",
  "provenance": {"status": "pending_verification", "sourceRecordIds": []},
  "regionId": "region.neutral",
  "schematicPosition": [0, 0],
  "baselineCultureId": null,
  "baselineAuthorityId": null,
  "alignmentPolicyId": "policy.alignment.neutral_hub",
  "role": "Opening hub, diplomacy, signal mysteries",
  "inhabited": true,
  "portIds": ["port.epsilon.babylon5"],
  "landmarkIds": [],
  "opportunityIds": [],
  "encounterProfileIds": [],
  "entryPolicyId": "policy.entry.ordinary",
  "discoveryPolicyId": "policy.discovery.opening"
}
```

The placeholder values and empty lists deliberately fail a future complete-content acceptance check. Example positions, IDs and policy names are proposals, not proof those references or records exist.

## Required graph and gate validation

1. Validate unique IDs and aliases, roster mappings and source-class counts; all route endpoints resolve; reject self-routes and duplicate unordered pairs. Check exact §32.3 edge set, graph connectedness and minimum 12-edge separation between systems 37 and 38.
2. Validate a personal matching main-story allegiance policy on each ancient homeworld. Entry to The Rim (39), continuation to Ikarra (40) and haven landing each require the individual's technomage token; a party member's token, invitation or known coordinates cannot satisfy another character's gate. Entry, passage and landing are separate checks; a node-only graph test cannot prove landing enforcement.
3. Test an eligible solo character can traverse the intended 39→40 branch and that an unqualified character cannot reach it from any ordinary route. An unauthorized party follower cannot borrow rights. Full-baseline connectedness does not mean universally available access. Re-evaluate ancient separation and bypasses if an optional edge is ever proposed.
4. Discovery, gate availability, ship capability, personal permissions and current campaign/epoch policy combine at authoritative admission; no one factor alone grants travel. Historical proof is distinct from `PATRON_LIVE` rights. Chapter closure cannot be undone by an old receipt; protected archive recovery is claim-specific.
5. `CLAIM_ARCHIVE` is a separately authorized noncombat route to an already-earned exact destination, with personal historical proof, single-ship ownership and safe return. It is not a generic bypass or new ordinary graph connection, and grants neither live-world access nor new objectives, market, mining, boarding or loot generation. `STORY_ARCHIVE` and `LIVE` have their own rules; reconstructed archive property is non-exportable per §38.5.
6. Validate change of Markab services/quarantine without deleting the branch, preserve protected Sigma 957 and archive-system identity, and maintain New Harbor/Mokafa recovery access subject to ordinary legal rules. These checks require future epoch, legal and service contracts; they are not demonstrated by the present graph fixture.

## Remaining design decisions and evidence

- Choose canonical JSON Schema draft, version types, required vs optional fields, full ID registry, exact source record shape, and compiled-format layout. Approve a schema migration and content-hash policy.
- Freeze condition grammar, explicit scope, typed personal permissions, effective policy precedence and missing-policy fail-closed behavior; distinguish live sponsor state, epoch and historical proofs from content declarations.
- Define exact route-era and discovery representations, directional policies, jumpgate/range representations, hidden-map rendering and disclosures without leaking secret coordinates.
- Supply valid system/port/opportunity/landmark/route records, seed and resource definitions, claim-specific archive entries/returns, and actual provenance. Prove reachability with permission states, chapter cutovers and solo/party cases.
- Existing `tools/validation/launch40.mjs` is a bounded static review check; its permission strings and graph traversal are not runtime security enforcement or evidence that any authoring schema, world state, routes or destinations have been implemented.
