# Mission lifecycle contract — W0 draft

**Unapproved design draft; no transition, storage or test implementation is asserted.** Specification §38 is authoritative where earlier summaries differ; use with §§11, 26–29 and 31. State labels below describe proposed implementation boundaries rather than new user-visible states. Shared completion, personal claim and story choice are independent axes. Names, physical schema, transaction API and lock order still require coordinator approval.

## Records and invariants

The server owns campaign `chapterId`, monotone `phaseEpoch`, revision, sponsor availability and milestone slots; immutable versioned mission templates declare allowed chapter interval, exact destination and cutover policy. Each run has unique `runId`, `attemptGeneration`, pinned template/content versions, epoch, instance mode and disposition. Each participant has immutable launch eligibility/guest class, lineage, support evidence, story intent and sealed entitlement IDs. A late joiner remains a guest for that run. Mutable objective progress derives from committed contributions. A character has one versioned presence row and at most one active ship generation.

`atDestination` is a derived claim-readiness condition, not a mutable permission flag: a successful run and that character's sealed entitlement plus current versioned docking or authorized archive presence at the **exact destination**. A UI indicator or a previous landing cannot authorize a claim after undocking.

## Run and participant transitions

1. **Offer → admitted.** Check template, current campaign epoch/chapter, route, identity and legal access. Enrollment freezes each character's eligible/guest class and requires explicit opt-in for personal story advancement. A personal choice is never inferred from the party leader. Admission checks/locks the same epoch as cutover to prevent an old-phase run entering after enumeration. Every unique run has its own ordinary reward identity.
2. **Admitted → active.** Begin a distinct attempt generation and initialize the objective evidence, custody and relevant reservations. Guest/replay activity may proceed when its access rules allow, without a new binding choice. Starting and reconnecting do not generate extra objectives, rewards or ownership.
3. **Active → succeeded.** A server-authorized transaction commits the qualifying success edge, frozen participants/eligibility, any authorized once-only world effect, and sealed individualized rewards; a success does not itself pay personal loot or mark personal story complete. Check campaign epoch and world/milestone version, not only a world slot. Only admitted actions debit resources; retry of the same operation returns its committed result.
4. **Active → failed/abandoned/cancelled.** Close the attempt; reject its subsequent contributions and effects. Apply its authored recovery/compensation/reservation disposition once. Retry uses a new attempt generation or run and cannot inherit previous counters, timers, targets or delivery identities. Terminal notifications are idempotent and do not add progress.
5. **Succeeded entitlement: sealed → claimed.** On the eligible character's own current exact-destination landing, recheck versioned presence, entitlement, authorized mode and claim identity. Atomically grant/reveal ordinary base pay and loot, then apply only that character's valid reserved story outcome or record its disclosed historical/superseded disposition. A sealed ordinary entitlement survives death, reconnect and cutover. Full storage and delivery details follow §27's existing receipt/storage rules; no reroll on claim. Once claimed, duplicate claim returns prior result.

Ordinary run reward identity includes campaign, run, character, reward kind and drop slot. A separate unique cross-run first-completion key `(campaignId, characterId, authoredStepId, firstCompletionRewardId)` prevents repeat story signatures. On its conflict preserve the distinct valid run's ordinary reward; never overwrite the first decision. Exact key encoding, transaction isolation, event publication and lock order are W0 decisions, not implied to exist.

## Personal choice, refusal and defection

- **No intent → reserved.** Progression opt-in acquires unique `(campaignId, characterId, progressionSlotId)`. Binding patron choices additionally acquire a single character-wide choice reservation across both patron arcs. Reserve immutable per-character accept/refuse choice with expected `storyRevision` and `allegianceRevision` before relevant success/debrief. Conflicting reservations cannot both succeed.
- **Reserved → sealed pending claim.** Shared success preserves the unresolved intent/reservation through disconnect, party dissolution, death and chapter cutover. Offer the existing claim before catch-up; a different ordinary run cannot create a competing personal binding choice.
- **Reserved/sealed → abandoned.** An explicit durable, disclosed abandonment releases its reservation, cancels unclaimed acceptance-only signature and permission effects, and preserves ordinary entitlements and already committed shared world effects. A late debrief cannot revive abandoned or superseded intent.
- **Sealed → resolved.** At own authorized debrief, matching acceptance grants a live compact only if intent, revision and current sponsor/world policy still permit it. Refusal grants no patron key or homeworld permission and provides the authored reachable exterior continuation. A different participant's shared outcome cannot override the individual's refusal.
- **Sealed → historical/superseded.** After sponsor departure or unavailable homeworld, a legitimate late accepted outcome records earned historical proof and lawful sealed item once, but no live compact, new live access or expired obligation. Historical lineage may advance historical work only; it cannot satisfy closed live-service prerequisites. Revision conflict must be disclosed, not silently decided by claim order. If explicitly abandoned, only ordinary entitlement remains.
- **Active compact → defected.** A separate atomic defection ends the old compact, increments allegiance revision, revokes its live permission, resolves/re-routes restricted transit and records consequences before a new binding intent. Historical proof persists. At most one active compact and one unresolved patron-acceptance reservation exist across both arcs.

`CIVIL_PERMANENT`, `PATRON_LIVE` and `ARCHIVE_HISTORICAL` are distinct permission types. `PATRON_LIVE` requires a current compact, earned personal proof and current live policy; a token or other player's party status is insufficient. Technomage step 3 grants the personal haven token at a reachable exterior debrief; step 4 and paths through systems 39/40 recheck individual token and live trust/availability. Lost live trust does not erase qualifying historical claim proof.

## Objective contributions and custody

Every objective declares `uniqueEntity`, `exactQuantity` or `singleEvent`, allowed source actors/instances and state predicates. In one transaction insert/deduplicate `(runId, attemptGeneration, objectiveId, sourceEventId)` and, for entity uniqueness, logical source-entity contribution identity; update the objective and, where final, success edge. Different notification IDs for the same rescue pod cannot double count it. Individual support qualification and shared objective progress are distinct; mission support criteria do not filter boarding party shares.

Mission-bound cargo lots and passenger entities have source/run generation, identity, quantity, owner/custodian and version. They cannot be sold, gifted, freely jettisoned or consumed by an unrelated contract. An authored transfer may change custody to an enrolled willing pilot without copying units. Where ordinary player-stock freight is allowed, transfer exact units once.

**Deliver** checks current destination/docking and authorized custody → debits the exact lot units or moves passenger entities to a delivery sink → inserts unique delivery/contribution → updates the objective → if final, commits shared success and sealed rewards, atomically. Sale, trade, loss, jettison and competing deliveries contend on the same versioned lot; cached counts never authorize delivery. Duplicate delivery ID returns its result; a fresh ID cannot consume a previously delivered unit. Critical-cargo replacement retires the prior custody generation before issuing a uniquely keyed replacement. Recovery of the old physical lot cannot satisfy the new attempt or create a sale-profit loop. Delivered sink goods cannot be lost later with the former carrier.

## Chapter cutover and instance modes

After the required shared milestone, owner's specified personal debrief receipt and explicit confirmation, the owner may advance; absent players do not have an indefinite veto. Notice lists affected active jobs and absent players. The chapter transaction serializes against run admission and success, increments epoch, closes old live windows and assigns every active run/destination reservation one declared policy atomically:

| Policy | Result |
|---|---|
| `PORTABLE` | Revalidate and atomically rebind eligible ordinary work; keep progress, cargo and reward terms. |
| `ARCHIVE_CONTINUE` | Pin/reclassify unfinished historical work to an old-phase instance; no live-world effects. |
| `CANCEL_RECOVER` | Close attempt, pay declared compensation/refunds and critical-cargo recovery, release reservations safely. |
| `BLOCK_CRITICAL` | Only an explicitly identified indispensable short transition blocks; disclose it to owner. |

If success commits first, its old-phase authorized effect applies once and sealed claims persist unchanged economically. If cutover commits first, the run's disposition prevents obsolete live mutation even when world-local version is unchanged. Deterministic lock ordering and serialization retry precede publication; completed world effects are never repeated by personal debrief.

| Mode | Allowed scope |
|---|---|
| `LIVE` | Current permitted economy, encounters and approved live outcomes. |
| `STORY_ARCHIVE` | Preserved/catch-up historical objectives and permitted bounded personal rewards; no live-history mutation or export of reconstructed physical property. |
| `CLAIM_ARCHIVE` | Noncombat visit only to the exact destination of an already-earned claim; no new objectives, markets, mining, boarding, loot generation or fresh choices. |

Archived reconstructed NPC hull/cargo/credit/ore/items carry `nonExportableArchive`, enforced by all sale/boarding/salvage/transfer handlers. Existing real property retains its source/ledger identity. A character with a sealed restricted claim and matching historical proof can use an accessible exterior claim-specific entry and their recovered/insured ship under the existing single-owner transfer, personally land at the same destination ID and return safely. This grants no current live coordinates/access, unqualified guest admission, second ship or duplicate PvP stake. Entry, claim and exit are crash-idempotent presence transitions.

## Reward sequencing and presence

Reward generation locks/CASes `(campaignId, characterId, rewardFamily)` sequence **and pity counter** in deterministic character/family order. Allocate sequence, draw in stable slot order, update pity and persist realized entitlement with frozen eligibility atomically. Aborts expose no roll or counter change; duplicate committed operations return previous results. Claiming or gifting never changes generation order.

Same-system plunder snapshots characters once, including docked and ejected/rescue presence; transit and absent characters do not count. Hull switch and destruction update one presence/active-hull generation atomically. Later physical collection checks current hull generation, location, capacity and consent; old hulls cannot collect. This is separate from mission participation and not a license to duplicate captured physical lots.

## Required validation scenarios

Execute §38.8 C01–C18 against actual transaction handlers and persistent storage, including crash injection at every contribution/delivery/success/claim/cutover boundary. At minimum test opposite-patron race and abandoned late debrief; refusal exterior route; success-versus-cutover in both serial orders; delivery-versus-sale/loss; duplicate pod under different events and late old-generation events; concurrent pity; one player's landing while another waits through reconnect/cutover; archive replays without physical exports; guest token-follow denial; ship-switch/rescue plunder; and idempotent claim/recovery. Assert conservation, revision and epoch behavior, results after retry and committed-prefix recovery—not just returned UI messages.

The Appendix E model is a small bounded oracle; its passing result does not prove the actual database, 38 authored mission units, network or recovery behavior. Validate every launch mission's allowed chapter, cutover, reachable accept/refuse/failure/claim path, guest restriction, cargo recovery, typed grants and prerequisite acyclicity before campaign acceptance.

## Open decisions

Freeze exact schemas and allowed state transition names, real database constraints, deterministic lock order, unique operation key encodings, external-event ordering/outbox, archival entry identifiers, isolation/retry limits and user-facing conflict messages. Determine precise compensation rules and bounded entitlement storage behavior per template; these cannot weaken §38. No draft code, static graph or reference-model check constitutes W0 approval or proves gameplay completion.
