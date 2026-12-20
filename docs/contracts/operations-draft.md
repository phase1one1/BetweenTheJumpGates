# W0 combat, decisions and durability contract — draft

Status: **proposed, not accepted**. Source: design spec v1.3 §§11, 13, 26, 31.4 and 38. Core identity, tick order and energy accounting are summarized in `core-draft.md`; this document adds operation boundaries and verification requirements. It is not an implementation or approved database schema.

## Combat input and event boundaries

The client sends sequence, estimated simulation tick, bounded axes/allocation changes, held buttons, rising-edge action IDs, target and weapon group. Server checks campaign membership, ship ownership/generation, session, sequence, input window and rate before admission. Continuous fire uses held state and authoritative cooldown; a re-sent edge or reconnect cannot create another shot. Fire produces no projectile or partial energy/ammo debit if not admitted. Server owns projectile, hit, damage and destruction identities; clients never report authoritative hits.

Within the fixed tick order in §26.1, sweep authoritative ship and projectile collision proxies, collect simultaneous hits, order by impact fraction then attacker/projectile ID, and resolve destruction after collection. Client predicted flash/tracer/audio is provisional and reconciles to action/event ID; confirmation reuses the prediction and rejection retracts persistent effects. Interest management includes relevant hostile fire before showing damage. Initial hitscan rewind is bounded/configurable (example 150 ms); projectiles remain server-simulated.

## Decisions and rewards

Participants opt in to personal story advancement before launch; a late join is guest-only. Shared irreversible branch requires unanimous approval of affected opted-in participants: silence is not approval. A physical run has one shared outcome. Story intent and acceptance/refusal are per character and reserved with expected story/allegiance revisions; section 38 governs conflict, abandonment and historical resolution.

Ordinary reward identity includes `(campaignId, runId, characterId, rewardKind, dropSlot)`. A separate unique first-completion identity is `(campaignId, characterId, authoredStepId, firstCompletionRewardId)`. Shared success commits the shared world outcome at most once and seals individual rewards; only the individual character's currently authorized exact-destination landing condition can grant ordinary pay/gear and apply their reserved story intent. First-completion insertion conflict must not roll back an independent valid ordinary reward. Replay never repeats live-world transitions; guest eligibility and boarding share eligibility are separate policies.

Each character/reward-family generation locks or CASes sequence **and** pity, then records eligibility, rolls, realized entitlement and counter atomically in stable slot order. Duplicate source operation returns its prior result; failed transaction has no visible roll. Claims, display and gifts cannot reroll. Reserve unique progression intent and character-wide patron choice slots across both ancient factions. A historical late claim cannot reopen sponsor access. See section 38 for explicit cutover, cargo, archive, and character-presence contracts.

## Journal, transfer and cross-room ordering

Each room tick's accepted inputs/events commit in an ordered journal keyed `(campaignId, roomId, generation, tick)` before committed state publication. Checkpoint simulation state, RNG, versions, committed tick and ownership generations at one committed boundary. Replay the committed prefix against the same versions; uncommitted work may rewind. The campaign transaction/ledger service owns wallets, inventory, escrow, claims, milestones and membership/presence; a checkpoint cannot overwrite those records.

Campaign operations use unique operation IDs, deterministic lock ordering and version checks. One PostgreSQL transaction updates all affected records and sequenced transactional outbox entries. Each affected room applies committed external events on tick boundaries; the same committed room tick batch durably records operation ID, global sequence, applied tick and intra-tick order before dependent publication. Recovery replays that exact mapping and deduplicates effects; checkpoints store applied frontier. Dependent actions wait for their required version while unrelated flight may proceed within the input window. A database commit followed by notification failure is redelivered exactly once in effect.

Each ship has one persisted owner-room/transfer generation. Source freeze, destination reservation and ownership transition are transactional; after ownership commit the prior generation cannot simulate. Arrival activates once. On denied destination after commitment, use the same generation to return to an authorized source/border holding location, release reservation, preserve cargo/escrow, avoid unauthorized coordinates and avoid a second jump charge. Reconnect and checkpoint restore consult current ownership before activating any ship.

## Required executable fixtures

- Duplicate/out-of-window input and reconnect fire edge; simultaneous lethal shots; insufficient ammo/energy with no partial debit; predicted effect confirmed once; interest boundary before damage; offset socket transform equality; governor and capacitor conservation.
- Two participants with independent opt-in/guest classification, unanimous and dissenting branch choices, and separate landings. Race first-completion claims across runs: only one unique signature but each valid ordinary entitlement pays once. Retain section 38 C01–C18 including pending-choice abandonment, chapter/success race, delivery/custody conflict, concurrent pity and archive non-export.
- Inject crashes before/after journal commit, checkpoint, ledger commit/outbox delivery, reservation, ownership transfer, arrival, ammo debit and destruction. Assert replayed event-to-tick mapping, unique ship ownership and conserved wallet/inventory; failed or repeated operation cannot duplicate outcomes. Check denied arrival and reconnect after transfer.

Open decisions: precise packet encoding and sequence wrap/ack semantics, legal input/rewind window and rates, timestamp and tie-break representation, collision tolerances, public error protocol, database isolation/lock hierarchy, outbox sequence allocation and retention, checkpoint/backup boundaries, transfer timeout and idempotency key formats, branch consent expiry, and executable schema/fixture ownership. Approve these and demonstrate tests against actual persistence before W0 acceptance.
