# Babylon 5: Between Jumpgates — Game Design and Codex Production Specification

**Game title:** Babylon 5: Between Jumpgates  
**Version:** 1.6 — canonical character relationships and readable mission scenes
**Updated:** 2026-11-23  
**Deliverable:** implementation specification, not a completed game or asset pack  
**Audience:** a high-capability Codex coordinator and bounded GPT 6.1 Terra design, implementation, content, and asset workers.


## Navigation and how to use this specification

**Mass-only fitting supersession, November 24, 2026.** Installed equipment and retrofit frames use the hull fitting-mass limit; loose outfits use the separate ship-locker mass limit; cargo uses hold units. Volume is not a fitting constraint or player-facing stat. References elsewhere in this historical specification to equipment or cargo volume limits and displays are superseded. Legacy stored volume fields may be retained solely as ignored compatibility data. See `docs/reviews/hardpoint-retrofit-contract.md` and `docs/status.md` for current scope and evidence.

**Fleet retrofit supersession, November 24, 2026.** All 13 current flyable hulls have one authored, ship-specific paid secondary retrofit. Existing free hardpoints and prior Meridian retrofit records remain valid. Socket options, mass and prices are hull-specific; frames consume fitting mass. Physical clearance evidence and unresolved flight/art validation are recorded in `docs/status.md`.

**Mission rules supersession, version 1.4.** The mission rebuild contract in [docs/reviews/mission-engine-contract.md](docs/reviews/mission-engine-contract.md) controls the replacement mission runtime, participation, effects, migration and authoring schema. The [season story bible](docs/reviews/b5-season-story-bible.md) and validated `content/missions/` catalog define the new narrative. Older chapters, scan/report loops, first-pilot ownership, independent participation tokens and exact-berth personal mission reward claims below are historical compatibility rules wherever they conflict with this replacement. Existing earned rewards and already-carried legacy assignments remain recoverable. This supersession does not change boarding loot, trading, faction licenses or ship commissioning unless explicitly stated.

**Mission design decisions, owner, 2026-11-27.** The owner set eight mission principles; [docs/plans/mission-design-plan.md](docs/plans/mission-design-plan.md) is the plan that applies them and supersedes conflicting mission text below, including the ten-episode and three-arc catalog, the Mission computer offer list and the credential compacts. (1) KISS: simplify or remove anything that does not improve play. (2) Systematic: new mission capabilities are general engine features, never per-mission hacks. (3) Quality over quantity: far fewer story missions; the main branch is which ancient patron the captain aligns with, decided by choices. (4) Canon embraced: canon characters may interact with, direct and give orders to the captain, who is not a main character; every campaign mission is grounded in a real B5 event; the campaign has five chapters, one per season, 2258–2262; canon names stay. (5) Social areas: missions are offered in social areas (approached in the bar, or by talking to a specific person); patron brokers approach once the captain's pull is high enough. (6) Arrival triggers: arriving where the active mission says opens the next scene without a menu. (7) Clear rewards: completion shows every reward with emphasis. (8) Briefing art is the final phase. (9) Every piece of mission work is validated in game with the existing harnesses: difficulty fits the stage, timings and distances are sane, every arc and patron route completes. (10) Side stories follow the same rules and tie into the main story. Owner answers on the plan's open questions: declining both patrons is a fallback route; co-op pull goes to every committed pilot; a compact may be broken once at the broker; psi heat stays as background pursuit; the plan's difficulty bands stand. New canon ships built for the chapters are purchasable: Vorlon ships only at the Vorlon Homeworld with the Vorlon compact and standing there, the technomage ship only at the haven with haven access, the Drazi Sunhawk at Drazi ports (or in Test mode if none exists); the planet-killer stays NPC-only, and story set-piece copies are invulnerable. Sections 3.1 and 29 are rewritten to match.

### Replacement mission experience

**Co-op replay (owner 2026-12-05).** When a pilot replays a mission from the Journal, every pilot connected in that world follows into the same replay, each with a Leave replay action that returns them to the shared world. Keep it simple. Replay outcomes keep today's rule: replaying the last mission you completed may overwrite that mission's outcome; replays of older missions change nothing. The rule applies to the starter, as today; followers share the flight. **Replays fly the real pilot (owner 2026-12-05).** A replay rewinds only mission state; every pilot flies their real ship and account, so damage, ammunition, consumables, credits spent and a lost ship carry back to the shared world. Rewards never drop again in a replay: no mission pay, mission loot or drops from mission ships (this replaces the 26.4 allowance of repeatable loot for replays). Story-only effects stay in the replay: mission cargo and story items, permits granted to make the mission playable, and the reputation and pull of its choices, which count only through the overwrite rule above. Overwriting the last mission changes its story state, not the rewards already granted.

**Everyone joins missions automatically (owner 2026-12-05).** Every pilot connected in the same world becomes a member of an active mission when it starts, or when they connect later. Members get its objectives, navigation target and hails. A pilot not tracking another mission tracks it at once. Each pilot can leave a mission; leaving stops its guidance and hails for them until they rejoin. This replaces the old opt-in "Help & track" step.

**Co-op v2 released on saved host 2644.** The [coordinator-reviewed contract](docs/reviews/coop-mission-contract.md) supersedes the single-operation/enrolled-only reward rules below for newly accepted v2 operations. All authenticated active pilots connected in the same world during an operation become eligible for its full shared credits/equipment; working participation and personal consent/qualification remain separate. Independent arcs may run concurrently within a validated four-operation cap, with one deliberately selected HUD objective per pilot. Each pilot automatically collects at the exact authored completion berth, while actual field endings and failure resolution add no invented return trip. Mission shipments and explicitly bound key items remain protected from discard and trade; ordinary earned gear stays usable and tradeable. Legacy active runs and already-earned awards retain their original terms. Actual four-client concurrent flight, solo storage relief, controlled catalog/performance and 670 integrated checks are distinguished in the [coordinator review](docs/reviews/coop-mission-review.html); Main pilot records and progress passed the release preservation audit. These checks do not establish human novice fun or all-branch balance.

**Campaign flight acceptance gate.** Automated graph fixtures and integration counts are separate from a complete normal-play campaign. Release playability review requires a fresh solo run and a fresh run with at least two concurrently active, contributing pilots, with ordinary starting ships, normal prices and Test mode off. Use actual UI, flight, combat, cargo and docking; do not teleport or edit progress, money or damage to pass. Label failures and retries. Record chapter-level story, consequence, clarity, difficulty and reward observations; the coordinator reviews proposed improvements, and accepted changes require gameplay replay evidence. Headless presentation limits and read-only telemetry used to drive automated controls must be disclosed. Existing Main data stays protected in isolated playtest worlds.

**Overall gameplay review.** During those journeys, also assess travel-to-action time, idle wing roles, handling, combat readability, preparation costs, loot and upgrade incentives, ambient traffic, recovery and feedback. Record repeated geography and repeated moral or mechanical beats; a different briefing or extra branch is not sufficient evidence of variety. Distinguish source analysis from observed play, and automated aiming or speaker limitations from human experience. Prioritize removing unexplained steps and broken guidance before increasing complexity. Coordinate bounded improvements, replay the affected scenario, and keep unresolved balance or fun questions visible in the report.

**Story dialogue.** In flight, name the action and the target before adding background. Use the verb the player sees in the controls. Before a consequence is shown, establish who caused it and why it matters to the player's work. Report only outcomes the mission can establish. The approved story pass begins with Open Hand's evacuation and the Nightwatch takeover in Severed Dreams.

**November 23 review outcome.** All ten episodes now have actual solo and two-active-pilot browser evidence, with normal prices and Test mode off. Prepared retries used fresh ordinary progression or separate copies of immutable earned checkpoints; original convoy/finale failures remain documented. Solo claimed and flew the ethical White Star commission and completed ordinary ore extraction/sale. Co-op completed the finale with both pilots fighting after a real opt-in wing jump and normal fitting/rearming. The final integrated run passed 555 checks with no failures/skips, including enabled PostgreSQL checks. This is automated flight acceptance for the observed routes, not human novice, all-branches, optional-arc, audio or hardware-performance acceptance. See the [chapter review and evidence](docs/reviews/campaign-playthrough-review.html).

**Next content priorities from observed play.** Replace repeated quiet delivery/escort stretches with distinct story-led problems using accepted primitives, shorten returns that add neither a decision nor danger, and make surviving characters and local consequences visible. Preserve simple enrollment and payment; useful co-op roles must come from actual cover, interception, negotiation or custody rather than duplicate clicks. Teach existing wing jumps, ammunition and fitting earned gear before changing combat statistics. Ordinary automated wins do not establish a novice win rate; lucky Unique rewards are not the assumed balance baseline.

**Mission polish iteration.** The revised medical charter stages the wing before starting simultaneous physical equipment delivery and interception. One pilot may carry the shipment while another stops the recovery fighter; solo pilots can fight first and dock afterward. Guarded and closer-threat urgent approaches disclose 320/380-credit fees, and earned Iona support remains available. The real ward ship must survive throughout; choosing an approach is not itself a rescue. Successful delivery and protection support Ada’s treatment ward and reduce Copper Exchange medical-supply prices by 15%. The witness hearing now takes place at B5 after the previous return, with preserved archive corroboration applied automatically and disclosed before filing. Its visible character response remains, while the empty Harbor round trip is removed. Existing clinic dialogue is retained.

The accepted mission contract now supports a continuous authored failure predicate, authored critical-phase alert text and per-objective real port/NPC navigation hints. They create useful roles without a new command, mandatory role assignment, readiness vote or duplicate filing. Critical alerts remain legible at port and in full menus; a docked pilot is never automatically launched. New era-transition campaign definitions declare a monotonic resolution year so consensual cancellation cannot strand the next chapter behind an unreachable year. Active older definitions remain pinned. The [polish review](docs/reviews/mission-polish-review.html) distinguishes actual solo/co-op flights, controlled components, remaining limits and final release checks.

The final capture-to-rescue handoff sends pursuers in from outside their opening weapon range instead of immediately shooting a distant witness ship. The selected configuration preserves an unprotected failure in a controlled follow case and passed actual solo/prepared co-op replays; it grants no extra health or invulnerability. Final integration passed 575 checks with no failures/skips. These are targeted revised-scenario checks, not a new all-branches or human novice campaign study.

**Progression follow-up.** Reviewed civilian commodity routes and ancient-access side arcs now provide the replacement progression and explicit personal authorizations; do not restore retired mission desks or silently grant permissions. Their controlled tests and staged-budget deep-belt examples are recorded in the engagement review, rather than being a complete human economy study. Ordinary champion boarding, long-term prices, broad optional-arc normal play and human novice balance remain review targets.

**Canonical character integration released.** The [accepted presentation and compatibility contract](docs/reviews/canon-characters-contract.md) governs optional pinned-node speakers, truthful branch memory and preserved active operations. Fifteen existing stories now connect Garibaldi, Franklin, Delenn, G’Kar, Vir, Talia, Elric and Bester to existing choices; two additional definitions clarify shared-reward wording. No new errands or fees were added. Canonical chronology has tested scene/fallback guards; dialogue and local cases are original game adaptation. Missions exposes a changed Doing scene without resetting ordinary reading position, disclosures or focus. The [coordinator review](docs/reviews/canon-characters-progress.html) distinguishes 689 integrated checks, fresh solo/co-op openings, three representative side flights and an earned-copy E09/E10 replay from a new all-branches campaign run. Saved Main pilots and pinned progress matched the graceful-shutdown snapshot on publication.

*Superseded in part (owner, 2026-11-27):* offers no longer come from a Mission computer or a galaxy-wide list. A person in a social area approaches the captain or is found there; arriving at a scene's berth opens it; **N** opens the Journal of active work and history. The co-op terms in the rest of this paragraph remain. See section 29.1 and the mission design plan.

Missions opens with **N** and is also available through a port's Mission computer. **Accept and track** starts an offered operation at its named issuer; **Help & track** commits a worker in one action. Every connected selected pilot admitted while the operation is active shares its full cash/equipment reward and retains that eligibility across disconnect. Only committed workers advance actions and gain qualifying personal outcomes, with separate consent for personal permits. Up to four nonconflicting operations can coexist, one per arc and one main campaign. Each pilot tracks one selected operation; switching does not abandon existing help or steal another pilot's course. Cargo has one named physical carrier and real hold occupancy. An offline carrier must reconnect to deliver; goods are not copied to a friend. Completed status gives the exact automatic collection location or field settlement, separates already-paid cash from waiting equipment, and explains inaccessible berths without false navigation. Legacy active operations retain the earlier Join/payment policy until resolution.

At Narn's first relief departure, reaching the staging lane opens a launch decision rather than immediately beginning the fight. Pilots can assemble before authorizing departure. The enrolled roster reports actual systems, transit or offline status before the response controls; sharing a system does not claim that someone is ready or nearby. An enrolled pilot can still launch alone. Existing operations keep their pinned earlier definitions.

Full menus apply ordinary braking in assisted flight while the multiplayer simulation continues. Deliberate drift and server-forced strict momentum keep coasting; Missions states which behavior applies. Menus suppress accidental helm, fire and charge input. Nonmodal hailing leaves flight controls active. Acquired-credit and item notifications must remain legible above full menus, expire normally, and remain suppressed during known Outfitter purchases.

Write the person, conflict, reversal and consequence before choosing the objective. Use destruction, capture without destruction, convoy protection, customs evasion, delivery, travel, actual docking, timed events and guarded choices. A rare sensor observation remains available, but repeated scanning is not the campaign's default activity. Configuration can compose parallel requirements or alternative approaches and can branch on actual survival, detection and earlier decisions.

Persistent consequences include personal relationships, world flags, commodity prices, dealer availability, safe outpost destruction and monotonic year progression. Real entities and inventory determine success. A declared intention alone never counts as defeating a fleet, protecting a convoy or moving goods. A failed objective may continue into an authored aftermath rather than forcing a replay. Price and stock consequences must affect actual purchase orders, not just briefing text.

The replacement follows the captain through 2258–2262 alongside fixed series history, in five season chapters of story missions grounded in real canon events and directed by canon characters (owner, 2026-11-27; the earlier ten main episodes and three four-quest arcs are being consolidated per the mission design plan). The captain cannot undo Santiago's assassination or replace the series protagonists, but works for and beside them. Sources and invented adaptations are distinguished in the story bible. A late Ranger commission retains a personal ethical qualification and a real claim at Minbar rather than granting a White Star to every resident of the world.

Procedural work draws from approved, validated scenario templates with persisted seeds, system profiles and rotating offers. It shares the authored runtime. Arbitrary executable quest scripts and runtime-generated campaign prose are outside this version. New primitives require a coordinated schema, persistence, authoritative runtime and test change before story authors depend on them.

The mission system owns the campaign year and campaign progress: `region.missionGraph` holds the year, the completed and resolved episodes and the canon flags, and mission `year` effects are the only way the year advances. The earlier chapter record, campaign spine, legacy journal rows and wing-mission tracker no longer exist (2026-11-26, save format 3), and older saves are refused under the policy in Section 18 instead of being migrated. Active operations pin their authored definition so a later catalog edit cannot rewrite a saved branch. Status and actual test evidence live in [docs/status.md](docs/status.md) and the [progress report](docs/progress-report.html#mission-rebuild).

Read the refinement summary below, then Sections 1–6 and 19 when orchestrating work. UI/art workers must also read Sections 36–37 before starting. Campaign workers must read the accepted replacement contract first; Section 38 documents the archived lifecycle and legacy recovery rules. Sections 7–18 define subsystems and data contracts; 20–24 define gates and review; Section 26 closes original interface ambiguities. Sections 27–34 supply integrated rules for loot/landing, mining/boarding, ancient patrons/technomages, Chrome, revised gates, forty systems, trading/gifts and law-aware PvP. Section 35 provides the Windows 11 ChatGPT/Codex app setup guide. Appendix A specifies assets and landing illustrations, Appendix B supplies content examples, Appendix C records the completed design review, and Appendix D gives starter catalogs and scenario briefs; Appendix E includes the runnable specification-state models and observed results. Core numbered sections control technical contracts, with Section 26 supplying original reviewed clarifications, Sections 27–34 specifying version 1.1 gameplay contracts and Section 35 defining Windows/app setup, and Sections 36–37 fixing UX and visual-fidelity acceptance; Section 38 records the earlier campaign lifecycle and resolves its state-diagram shorthand; appendices elaborate the core contracts and may not silently change them. Proposed numerical values remain tunable.

## Historical refinement summary — version 1.3

The following summary records the earlier baseline. The replacement mission experience above and its accepted contract supersede its campaign, patron-service and reward-claim requirements. The forty-system map and earned access remain; the new campaign follows a civilian network rather than requiring every pilot to repeat ancient-patron service.

Version 1.3 adds the canonical campaign lifecycle in Section 38 and runnable bounded state models in Appendix E. It closes allegiance/refusal, pending-claim, chapter-cutover, cargo/objective, archive-source, pity and rescue-presence gaps. Version 1.2 fixes the default flight/target controls, searchable reference, port UX (revised below) and matched-reference art acceptance in Sections 36–37. The first campaign contains **40 connected systems**, complete playable **Vorlon and Shadow service arcs**, and a **technomage assistance arc leading to a secret haven planet**. Both ancient homeworlds exist but require each pilot's own matching main-story allegiance. Shared world states move from covert influence to declared patron alignment and culminate in the later main-story finale.

New first-release professions/systems: asteroid mining with rare tradeable ore; disabling/boarding NPC ships; independent personal weapon/outfit/ship loot; exact-destination landing for each character's mission claims; direct trades and free gifts; directed hostility, legal mutual duels and detected-piracy consequences. Captured physical cargo and hulls are conserved rather than copied per friend. Every party member in the same shared system at a successful plunder commit receives a share, including distant/docked members.

The framework choice remains Babylon.js/TypeScript/Vite, Colyseus/Node/WSS and PostgreSQL, with Chrome as the primary browser, WebGPU preferred and a complete hardware-accelerated WebGL 2 fallback. These choices are rechecked against primary documentation; actual performance and fun remain implementation/playtest gates.

This revision is an integrated design update, not a completed game. The existing four-player technical slice stays small; the larger first-campaign gate is explicitly later. Version 1.0 review dispositions in Appendix C are historical; the updated review in Section 31 and its validation record apply to this baseline. Section 35 contains the Windows 11 app/WSL setup and restart guide.

## 1. Product definition and binding requirements

A browser-native, hardware-accelerated, three-dimensional space exploration, trading, and combat game. Players begin as independent human businesspeople arriving at Babylon 5 to make their fortunes. They can trade and gift equipment/credits, explore, mine asteroids, transport passengers, salvage, disable/board ships, protect shipping, smuggle, pirate, declare player hostility, build faction relationships, and enter original storylines interwoven with the television series' historical events.

The foundation is a dedicated authoritative server and a persistent private campaign for friends: solo play uses the same server rules, four simultaneous pilots form the initial release target, and eight are the subsequent capacity target. These are targets to validate, not proven engine capacities. Each player pilots one ship; multiple players crewing the same ship is deferred.

### Pilot selection and persistence milestone

The opening menu frames Babylon 5 above Epsilon III with a Starfury and an inbound freighter. A pilot can enter a server address or invite link, or return to one of the six recent servers remembered by this launcher in the browser. Recent entries identify saved campaigns and temporary flights. Each server keeps its own pilot identity and roster. Direct invites open pilot selection. A title-menu invite can carry the same access code through the Connect action.

Before launch, the server identifies the returning LAN player and lists their pilots for this campaign. An empty roster offers **New pilot**. Returning players can resume a named pilot or create another. A roster card shows the pilot's name, active ship, last location and last-played time. The campaign invite grants access to the server. Each friend has a separate owner identity with a recovery or pairing flow for another browser.

PostgreSQL on the LAN server owns pilot IDs, ownership and progression. Save the active ship and parked fleet, fittings, inventory, credits, damage, berth or resumable flight location and personal quest state under the selected pilot. A parked ship stays at the berth where it was parked and can be boarded only there; the Shipyard names that port (owner 2026-11-29). Keep shared campaign outcomes and port stock at campaign scope. Link receipts to stable pilot IDs and prevent two clients from simultaneously controlling the same pilot. Existing named SQLite development saves need a backed-up, idempotent import with an explicit owner claim before cutover.

Named hosts use PostgreSQL. The landing screen opens the returning player’s roster. Callsign and departure fit belong to character creation. A private recovery key pairs a second browser with the same roster. Older SQLite campaigns require an explicit host import and an individual claim from each original browser. Two-owner browser and database restart checks cover selection, recovery, duplicate-seat rejection and retained campaign progress. See `docs/status.md` for evidence and deployment status.

The Controls menu includes **Save and switch pilot**. Returning to the chooser displays the hull and berth just saved. During a wing flight, the Journal and HUD distinguish an individual vote or debrief from a shared destination. An evacuation relay shows the pilot's own range and speed, whether another ship covers the relay, and how to brake for the crossing.

An explicitly selected berth or plotted gate remains the pilot's course when a wingmate accepts another job. The new wing objective remains visible. After satisfying the manual course, or choosing **Navigate to objective**, guidance returns to the shared mission. During a network interruption, display reconnect status in flight and at berth and suspend the old controls until a fresh authoritative snapshot arrives.

At a port, mark the conversation partner for the tracked step on both the scene and resident list. An investigator who shares evidence can change the local news for everyone, including returning pilots. A private filing leaves existing public news intact. Describe any personal payment before the player commits to the job.

Record a resolved story incident under the pilot so that a family's reunion or a completed relief investigation stays settled on later visits. Routine contracts may recur.

For a two-position field survey, the first reading establishes a second recommended position inside the same contact volume. Show the position on the HUD and in the active Journal step. The server accepts any legal second position that satisfies the sampling distance. For booked passengers, show the destination and applicable deadline or cabin-condition fare on the active objective.

When several pilots use assisted approach to the same port or gate, guide them into separate lanes. Preserve manual steering, actual hull contact and the precise formation required at an evacuation relay. The docking action identifies the berth currently within range, including when the pilot has selected another destination.

### 1.1 Non-negotiable requirements

| ID | Requirement | Acceptance evidence |
|---|---|---|
| R01 | The playable 3D client runs in a desktop browser using Babylon.js and GPU rendering | WebGPU and WebGL 2 launch demonstrations on the support matrix |
| R02 | Dedicated-server multiplayer; detailed ship state scoped to the player's system and mission instance | Two browsers meet, separate across systems, and meet again |
| R03 | Momentum-based 6-DOF flight with bounded speeds | Drift, rotate-and-fire, strafe, brake, and governor demonstrations |
| R04 | Acceleration and maximum speed depend on installed reactor, drive, allocated power, and appropriate load effects | Automated fixture comparisons plus visible outfitter predictions |
| R05 | Cockpit, chase, and unobstructed HUD views share identical gameplay state | Switching cameras cannot change ship behavior or targeting rules |
| R06 | Engines, shields/defense systems, and energy weapons share a reactor budget; ammunition weapons consume inventory | Reallocation changes output, recharge, and endurance; ammo cannot be duplicated |
| R07 | Authored branching arcs and persisted procedural side operations share validated building blocks | Authored and generated multi-stage scenarios exercise real world objectives and survive restart |
| R08 | Main Babylon 5 ship silhouettes and faction identities appear; Centauri, Narn, Minbari, Drazi are common | Catalog and visual reviews cover all four alien factions |
| R09 | Good deeds, missions, and relationships unlock faction ships and outfits | A usable acquisition path for each of the four factions |
| R10 | AI-generated 2D port art reflects location, native culture, current authority, and historical state | Reviewed image variants shown inside the actual docking UI |
| R11 | Original series CGI spirit guides materials, lighting, effects, sound direction, and composition | Reference-backed side-by-side art review |
| R12 | Explicitly enrolled co-op participants share an operation without first-pilot ownership | Four participants, offline/reconnect, shared actions and exactly-once reward tests |
| R13 | Ships, loadouts, outfits, weapons, ports, missions, and encounters use validated configuration | Add a new content-only ship and weapon variant without engine changes |
| R14 | Art has dedicated model, texture/material, weapon/outfit, integration, and review workstreams | Asset tickets, review captures, revisions, and signed acceptance records |
| R15 | Parallel work follows dependency gates; Terra tasks are narrow, testable, and independently reviewable | Task manifests reference approved contracts and prerequisites |
| R16 | Fun and readable choices take precedence over content count | Playtest gates in Section 22 pass before expansion |
| R17 | Five season chapters of canon-grounded story missions, branching on the Shadow or Vorlon patron, use the existing forty-system galaxy (owner, 2026-11-27; see the mission design plan) | Complete success/failure progression on every patron route, continuity, chronology and reachable destination checks |
| R18 | Selected quests disclose independent equipment reward families and rarity odds; earned ship commissions have usable claim paths | Stable per-account rolls, capacity, restart, exactly-once and actual license/purchase tests |
| R19 | Declared mission credits settle for every enrolled pilot; physical equipment respects storage mass | Offline payout and equipment receipts persist; any deferred pickup names its collection berth |
| R20 | All same-system-context party members share successful plunder | Distant, docked and present disconnected members qualify without contribution checks |
| R21 | Mine finite asteroid ore, including rare valuable ore, and trade it | Concurrent extraction conserves mass and cannot reroll seams |
| R22 | Player trades, credit transfers and free gifts are atomic | One-way exchange, offer changes, capacity and crash tests |
| R23 | Hail another pilot for a consensual duel. Victory transfers 10% of the loser’s spendable credits | Mutual consent, third-party protection, surrender, travel, save and duplicate-payment checks |


### 1.2 Working defaults and scope limits

Assume a friends-first fan project. Public distribution ambitions require a separate setting/asset permissions plan; source availability is not an asset permission record. Do not block the private design on that future decision. Maintain per-asset provenance from the beginning.

Desktop keyboard/mouse first; gamepad supported after input abstraction. Ordinary exploration is cooperative. Captains can hail each other for a consensual duel under the protected port rules in Section 34. No real-money economy, seamless planetary descent, walkable station interiors, planet-wide simulation, MMO population, runtime AI-generated main plot, or initial multicrew. Capitals can appear as NPCs long before they are player-commandable. All balance numbers in this document are provisional gameplay values, never canonical specifications.

## 2. Experience pillars and scope tiers

1. **Being a captain:** make consequential commercial, navigational, equipment, and moral decisions.
2. **Skillful readable flight:** momentum matters, assists teach rather than punish, and escape remains viable.
3. **A recognizable Babylon 5 universe:** distinctive ships and cultures, political consequences, ancient manipulation.
4. **Friends improve the adventure:** scouts, escorts, haulers, and support pilots contribute without mandatory classes.
5. **Authored meaning, systemic variety:** history has shape; everyday travel can surprise.
6. **Configuration over duplication:** reusable mechanics support rich content without custom classes per ship.

| Tier | Content commitment | Purpose |
|---|---|---|
| Technical proof | One flight room, one ship, two browsers, one weapon | Validate GPU startup, prediction, authority, and content loading |
| Vertical slice | Three systems, four pilots, three purchasable civilian hulls, four alien fighter silhouettes, B5, a jumpgate, one authored mission, one generated subplot | Prove the complete earn-upgrade-explore-cooperate loop |
| First campaign release | Forty systems, 12–16 acquirable hulls, 30–40 baseline outfits plus four core technomage outfits, canon-grounded story missions in five season chapters with Shadow and Vorlon patron routes (owner, 2026-11-27, Section 29.1; formerly four alien unlock arcs, six main-spine missions, two six-mission service arcs and four technomage missions); loot, mining, boarding, trade/gifts and law-aware PvP | Complete first-act progression through selected 2258–2260 milestones; not merely ancient foreshadowing |
| Campaign expansion | Expand beyond the forty-system launch map only if justified; early-2261 finale/2262 aftermath, capital command and later technology | Resolve patron alignment and the full 2258–2262 arc progressively |

The complete roster below is a roadmap. It is not a requirement to finish every ship before a playable release. Main silhouettes must be recognizable even while secondary content uses labeled blockouts during development.

## 3. Canon and adaptation policy

Start in 2258. The open Shadow/Vorlon confrontation culminates in early 2261, season 4; 2262/season 5 supplies aftermath and further conflict [S08–S09]. Neither ancient faction begins by genuinely ignoring the other: public distance conceals a proxy struggle.

Use a source tier on each lore and asset record:

- `screen`: design or fact directly supported by an episode/movie frame or dialogue; attach episode and timecode when verified.
- `production`: production-artist commentary or documented production model; attach source and resolve which version it describes.
- `licensed`: licensed books/games; label details that go beyond screen evidence.
- `inspired`: original content filling civilian, gameplay, or visual gaps; never present invented class names or statistics as screen canon.
- `adapted`: known design with an explicit gameplay change, such as purchasable access, a human control retrofit, or normalized defenses.

Wiki pages are discovery indexes, not proof that every statistic is screen canon. They frequently distinguish licensed additions and inconsistent specifications. Do not copy numerical ship tables wholesale. Prefer verified screen silhouettes and record unresolved scale as a range until art direction selects a documented game scale.

Human civilian ships normally emphasize armor, hull, interception, and countermeasures. Advanced energy defenses remain distinctive. The common power-management UI always includes `engines`, `defenses`, and `weapons`; a ship without shields labels the middle channel **Defense** and explains what it powers. If a shield generator is installed and compatible, it labels the channel **Shields**. Shields are supported, not mandatory on every hull. Optional campaign-wide universal shields are a later adaptation setting, off by default.

Canonical history sets chapter events, and canon is embraced (owner, 2026-11-27): every campaign mission is grounded in a real event of the series arc, and canon characters may meet, direct, hire and give orders to the captain. Original captains affect local lives, contracts, intelligence, supply, and their own allegiance; they do not replace the television protagonists or decide canon outcomes. A later alternate-history mode requires its own content plan. **Section 3.1 governs canon participation; where older wording elsewhere in this specification restricts canon characters more than Section 3.1 does, Section 3.1 wins.**

### 3.1 Canon participation (owner decision 2026-11-27, replacing Amendment A of 2026-11-25)

*Owner position, 2026-11-27: stop being afraid of canon events and characters. Canon characters and events are welcome. Canon characters may interact with the captain, direct the captain and give the captain orders. The captain is not a main character. Every campaign mission is grounded in a real event of the B5 story arc, and the campaign is organised in five chapters, one per season (2258–2262). Canon names stay everywhere and are never renamed. The rules below are the only canon limits; any older rule that restricts canon characters further (presence-only cameos, banned names, message-only lines, per-mission caps) is withdrawn. Plan: [docs/plans/mission-design-plan.md](docs/plans/mission-design-plan.md). Companion contract for canon ships: [mission contract amendment for invulnerable ships](docs/reviews/mission-invulnerable-contract.md).*

1. **Participation.** The captain takes part in canon events as a civilian, auxiliary or contracted pilot beside the principals: flying with, supplying, ferrying, covering, evacuating, carrying orders for and taking work from the people and ships the series shows. Canon characters may hire, direct, order, warn, thank or rebuke the captain, in person in a social area, in a docked scene, by hail or in a briefing. The captain never replaces a principal's role and never performs a principal's decisive act (Sheridan, not the captain, speaks at Coriana 6).
2. **Fixed outcomes.** Series outcomes, dates and public turning points stay fixed. No mission outcome kills, captures or removes a principal; destroys or permanently closes a canonical hub; or changes who holds office, who wins a battle, or when a historical chapter begins. Failing a local task never rewrites canon; it changes only the local consequence below.
3. **Local consequences.** The captain's choices decide local consequences: who survives among original civilians, which relationships and contacts remember the captain, what the captain's allegiance and standing become, market and access changes, and which firsthand perspectives later missions can show. These are recorded as personal or local-world state, not as canon history.
4. **Canon characters speak to the captain.** Canon characters may talk with the captain directly, in person or over any channel, and may appear as residents of social areas who offer work (Presentation contract in `docs/reviews/canon-characters-contract.md`, superseded where it is stricter). Their dialogue is written for the game; chronology and who-was-where are stated as fact. Availability follows each character's verified year, place and role in `content/consequences/canon-speakers.json`, so a character is never somewhere they were not on that date. The registry records availability only: any canon character a mission needs is registered there, and no canon name is banned. A per-line "original adaptation" label is no longer required; the game's credits state that dialogue is an original adaptation.
   4a. **Signature phrases.** A canon character may use a short catchphrase of theirs verbatim (at most about eight words) when it is listed in `content/consequences/canon-phrases.json` with its source and the year from which it is in character. The owner reviews the list.
   4b. **Pivot lines.** A short verbatim line spoken at a major canon turning point (at most about twenty-five words: a declaration, an ultimatum, a war cry, a founding address) may be heard in a mission set at or after that moment, when it is listed in the same file with `kind: "pivot"`, its episode and year. The captain may hear it live (on the open channel at Coriana 6, in the station-wide address at the secession) or repeated later. The captain never speaks a canon character's line and never stands in for someone present in the original scene.
   - Verbatim series dialogue is used only from that list; everything else canon characters say is newly written. This keeps the game a derivative adaptation rather than a copy of the scripts. The earlier per-mission caps and witness-only framing are withdrawn.
   - **Canon voice library (owner 2026-12-03).** Newly written lines must still sound like the character. [docs/canon/voice-library.md](docs/canon/voice-library.md) holds research-based voice notes for each canon character, plus original example lines and the source of each signature phrase. All canon dialogue is written from it and reviewed against it.
5. **Canon ships are non-killable.** Ships belonging to named principals or to a canonical set-piece (for example a flagship, a principal's fighter, a named capital ship) are spawned with the mission `invulnerable` flag. No weapon, collision, blast, missile, boarding or capture can reduce, disable or destroy them, and no objective may require harming them. They may be hostile or friendly in presentation, and may leave by scripted departure. Their invulnerability must be legible to the player (impacts read as deflected, never as a bug) and must never be used for original ships.
   - **3.1 Severed Dreams (owner playtest).** Chapter 3 can expect the pilot to have upgraded ships by this fight. Franklin’s clinic transfer opens the mission. Sheridan calls available ships to defend Babylon 5. Only the attacking Earthforce destroyers in this set piece are exempt from the usual capital-ship protection. The wing must keep the B5 Defense Grid online until Delenn arrives. Her fleet secures the station even if the defense fails. Losing a ship costs time while the battle continues. The six destroyers launch their own Starfuries. Both second-wave destroyers have champion crews. One attacks the station and the other engages the pilots. Two more siege destroyers join the bombardment in the final wave. The wing earns 150 extra credits per eligible pilot on success for 60 combat points inside the marked area. Drawing fire can supply up to 30 points. Enemy damage must supply the rest. The first destroyer opens a cinematic surrender demand at the gate. The defense clock and combat start after the exchange. Each subsequent wave announces itself on arrival, and station command identifies the relief fleet before the final hail.
   - **Station defense (2026-12-12).** A timed defense can protect a named system at a local port. Mission authors choose its label, capacity, attacking groups and relief event. The top-left Operations panel shows remaining integrity, with warnings at 50% and 25%. Only actual hits on the port from the assigned attackers count. Zero means the assignment failed. The result locks at relief and never alters the permanent station.
   - **4.1 Into the Fire (2026-12-14).** Keep the 49-ship formation. Drawing fire earns at most 30 of the wing’s 45 combat points. Enemy damage must supply the rest. The two ancient fleets exchange fire before two staggered asteroid blasts draw their attention. Strike leaders press White Star Two while wingmen engage pilots who come close. Show the Vorlon charge interrupted by a beam from a cloaked source, then hold the camera through the ship’s breakup. The Shadow Death Cloud threatens White Star Two. Give the pilots a warning and time to hear the volunteers before the Drazi and Minbari interceptions. Scripted losses use the fleet’s usual destruction effects without collateral damage or kill credit.
   - **Local defense and withdrawal (2026-12-12).** Friendly mission wings with a home port fly back to dock when released. This includes Alpha Wing in 2.3 and Babylon 5’s Starfuries in 3.1. Withdrawing destroyers share a gate opening as a formation and take priority over waiting traffic. An active crossing finishes first.
   - **3.1 transit and standoff (2026-12-12).** Earthforce arrivals and withdrawals use the local jumpgate. Only the White Star and Minbari cruisers open independent points here. Ships emerge forward from blue funnels and disappear into gold funnels. Earthforce engages the defending pilot during the assault. The fleets stand down for the open-channel exchange, which uses one continuous presentation through Delenn’s final line.
   - **2.3 sanctuary set piece (owner decisions 2026-12-03 and 2026-12-08).** The scene stages the Fall of Night defence-grid moment (2259) as a set-piece battle. Centauri scouts find the damaged Narn cruiser behind Epsilon III, and it burns for the gate. The champion-tier Octurion jumps in and holds the center of the gate approach, with room to clear the gate structure. Its arrival uses one close-up through the open-channel exchange. The Centauri hold fire through Sheridan's answer. Babylon 5's defence grid targets the Octurion.
     - The pilot flies with Alpha Wing, whose one canon pilot is Ivanova (invulnerable). Ivanova's pair covers the cruiser closely while the rest of Alpha Wing intercepts. Both elements prioritize fighters threatening the cruiser, including scouts and reserves, and stay in the engagement through the finish.
     - The damaged G’Quan moves to a fighting position short of the blockade and uses its working batteries against the Octurion after the exchange. The recorded destruction of the Octurion clears it to advance to the gate and cross.
     - **Exception to rule 5:** the Narn cruiser is unnamed and can be destroyed, and its loss fails the mission. The scene is tuned so that without the pilot's effort the cruiser is likely lost.
     - Player fire, the G’Quan's batteries and Babylon 5's grid can all damage the Octurion.
     - Fork (◆/◇): before launch, an attaché speaking for Lord Refa offers a bounty for the cruiser's hiding place. Taking it is ◆ (Centauri expansion): the cruiser is found sooner and the fight is harder. Refusing and flying with Ivanova is ◇.
     - Stations can carry weapons (engine feature). Babylon 5 is the first station armed with it.
     - The capital-ship destruction effect is reworked toward the series' Centauri cruiser explosion.
   - **Chapter 4 civil war battles (owner decisions 2026-12-05).** Chapter 4 is re-oriented on the Earth Alliance Civil War leading to Clark's removal (plan `docs/plans/chapters/ch4-civil-war.md`).
     - **4.3 *Between the Darkness and the Light*, exception to rule 5:** the White Stars, the Alliance fleet and Clark's Shadow-hybrid destroyers are mortal and evenly matched. The spectacle is the massive fleet battle, and the pilot has an important role that can tip it. Ivanova's ship is the one scripted exception: the mission engine stages what happens to her (canon: her White Star is crippled and she is gravely wounded; Marcus later gives his life to save her), not the damage model. Losing the battle fails the mission.
     - **4.4 *Endgame*, the defence grid (owner decision 2026-12-07):** Use the existing defence platforms, White Stars, Starfuries and Earthforce destroyers. Six platforms cover three sectors around Earth. Each platform has two independently cycling missile launchers with separate magazines. The player and allied wings engage their assigned sectors at combat speed. Sheridan commands the *Agamemnon* and Ivanova is in Medlab. The platforms defend themselves until Senator Crosby warns that Clark has turned their beams onto Earth. The player clears the assigned sector before the charge completes. The *Agamemnon* loses her forward guns and makes a ramming approach. General Lefcourt’s *Apollo* destroys the last platform and Earth survives either player outcome.
      - **Endgame timing (2026-12-13).** Show the shared deadline for Earth and the charging platforms by sector in the upper-left HUD. Keep the disabled inner platform listed until its stored charge is gone. At full ramming speed the Agamemnon must stay clear of the platform through its reactor breakup.
   - **Chapter 5 finale, *The Fall of Centauri Prime* (owner decision 2026-12-05).** Chapter 5 follows Season 5 (plan `docs/plans/chapters/ch5-season5.md`): 5.1 *A Tragedy of Telepaths*, 5.2 *The Ragged Edge* (new), 5.3 *Movements of Fire and Shadow*, 5.4 *The Fall of Centauri Prime* (new finale). The owner accepted the finale as planned:
     - **Exception to rule 5, as in 4.3:** the White Stars, the Narn and Drazi ships and the crewless Centauri warships are mortal and evenly matched. The President's flagship stays invulnerable; it can be overwhelmed by strain, which fails the mission.
       - **Canon by mission context, not by hull (owner 2026-12-05):** a ship frame is never canon by itself. Rule 5 applies only where a mission employs a ship as canon (a named principal's ship, a named capital ship, a canonical set piece) and marks it `invulnerable`. Generic Sun-Hawks, technomage ships or any other hull are mortal unless their mission says otherwise. This replaces the 2026-11-27 per-hull list (technomage, Sun-Hawk).
     - **The pilot's role:** mark warships for the fleet, unmask the Drakh dark ship behind the moon with a long scan lock, drive it off (every crewless warship goes dark at once), and cover the President's flagship. The dark ship always escapes, so canon holds.
     - **Coda:** *Objects at Rest* moves inside the finale as its closing scenes, with the same choices and flags; `ch5-objects-at-rest` is retired (stored runs finish). A save that already finished the campaign is offered the finale battle without the coda. G'Kar is registered as a canon speaker for 2262.
6. **Every campaign mission is grounded in a canon event (owner, 2026-11-27).** Each campaign mission names the real event it is set at or beside (episode and year), and the five chapters follow the five seasons. The chapter outline is in the mission design plan. The earlier minimum below still holds as a floor. **A named canon location every year.** Each year 2258-2262 contains at least one main-story episode set at a named reference-backed canon location (Section 32.2 Source "R"), with a nearby canon event as its anchor. Existing locations that satisfy this are Epsilon/Babylon 5 (2258 docks and the jammed-comms night at year end, 2259 sanctuary framing, 2260 Nightwatch expelled at the secession, 2261 hearing, 2262 Alliance era), Narn (2259, limited unofficial evacuation during the bombardment and surrender) and Coriana 6 (2261, the Shadow-Vorlon confrontation, reached through the Zagros rendezvous). Gorash VII is not used as an anchor: in canon it is the Centauri supply base where Shadow ships destroyed the Narn fleet in 2259, and the Gorash clinic anchorage is an original in-world refuge. Zagros VII (Drazi colony, 2260) is a possible later packet, not a 2261 anchor. Added set-pieces (Ragesh III, Proxima III with its 2260 independence, Quadrant 37 where the Chrysalis events of December 2258 occur, Quadrant 14 for the Coming of Shadows events, and the Battle of Babylon 5) require their own accepted packets.
7. **The Shadow threat is visible to civilians from 2258.** Civilians experience it as missing ships, silent overdue freighters, unexplained dark contacts and rumors, from the first year. Civilians still do not know what the Shadows are, who commands them, or the Vorlon-Shadow structure; that knowledge remains gated by Section 3's knowledge gates and authored chapter events. This replaces the earlier practice of keeping the Shadow war hidden from civilians until later chapters.
8. **Limits that remain.** Source tiers, no copied script text beyond the allowlisted lines of 4a and 4b, no killable canon ships, no ship-statistic copying, the captain never replaces a principal or decides a canon outcome, and the captain cannot change the series' ending.

*Code and tests that still enforce the withdrawn 2026-11-25 limits (banned names, message-only canon hails, per-mission caps, per-line labels) are listed for removal in section 8 of the mission design plan; until that engine work lands they still block content.*

*Companion edits applied 2026-11-25 (historical):* in Section 11 the recurring-subplot sentence "cannot kill canonical principals, destroy canonical hubs, or advance the historical chapter" cites 3.1(2); in the D7 narrative scaffold "restrained original briefings or contact scenes" cites 3.1(4); the "Do not fabricate canonical dialogue quotations" note reads "All canon-character dialogue is original; see 3.1(4)"; the 2258 chronology row's "concealed interference" and the knowledge gates in `docs/reviews/b5-season-story-bible.md` ("Knowledge gate" notes for 2258 and 2259) cite 3.1(7).

## 4. Core loop and player-facing pacing

**Short loop, 2–8 minutes:** inspect opportunity → choose risk/loadout → travel or investigate → make a piloting/combat/social choice → receive clear consequences.

**Session loop, 30–60 minutes:** coordinate a route → complete two or three activities → meet a new contact or advance a subplot → repair/resupply → buy a meaningful upgrade or save toward a hull.

**Campaign loop:** become reliable or notorious → unlock faction equipment and restricted work → encounter ancient patrons → confront the consequences of accepting their help.

Trading must remain viable without endless combat. Exploration must reveal actionable information, not only a percentage counter. Piracy includes intimidation and cargo demands rather than requiring every encounter to end in destruction. Failing a job can expose a new contact, debt, or recovery mission; it should not usually erase an entire evening.

No global time acceleration in multiplayer. Ordinary intra-system trips target 30–120 seconds between meaningful interactions in the slice; a jump transition targets 6–10 seconds after readiness. These are pacing targets, not loading-time promises. Long travel is a deliberate frontier choice, not the default port commute.

## 5. Technical foundation and ownership boundaries

### 5.1 Stack

| Layer | Baseline | Responsibility |
|---|---|---|
| Client | TypeScript, Babylon.js, Vite | Rendering, input, audio, prediction, UI, local caches |
| Rendering | WebGPU preferred; separately initialized WebGL 2 fallback | Same gameplay, scalable effects; no mandatory WebGPU-only simulation |
| Game server | Node.js, Colyseus, secure WebSockets | Authoritative fixed-step rooms, membership, validation, state replication |
| Shared simulation | Engine-independent TypeScript | Flight, power, weapon rules, serializable state; no DOM or Babylon mesh dependencies |
| Persistence | PostgreSQL | Campaigns, characters, ownership, markets, mission history, checkpoints |
| Content | JSON documents validated against versioned schemas | Hulls, items, weapons, ports, arcs, events, art bindings |
| Assets | GLB/glTF, KTX2 with checked transcode/fallback, browser audio formats | Models, textures, animations, illustrations, effects and sound on both GPU paths |
| Tooling | Node content compiler; DCC export scripts where available | Validation, manifests, asset inspection, authoring previews |

Babylon.js documents WebGPU and WebGL support [S01]. Colyseus documents authoritative room-state synchronization [S03]. This is an architectural recommendation, not proof of target performance. Pin exact dependency versions in the implementation lockfile after the initial compatibility spike. Do not write tasks against an assumed future API.

Use WebSockets first [S02]. WebTransport is an optional measured improvement, not an initial dependency. Keep snapshot framing behind a transport interface. Do not use peer-to-peer state as the source of truth.

### 5.2 Suggested repository layout

```text
apps/client/
apps/server/
packages/contracts/
packages/sim/
packages/content-schema/
packages/content-compiler/
packages/test-fixtures/
content/{ships,outfits,weapons,ammo,factions,systems,ports,missions,events}/
assets/{source,runtime,manifests,reference-records}/
tools/{asset-viewer,content-editor,benchmarks}/
docs/{adr,contracts,tasks,reviews,playtests}/
```

The server never loads full visual meshes to decide hits. Combat uses simplified collision proxies and explicit hardpoint transforms from the compiled content manifest. UI cannot write character credits or ship positions. Content configuration cannot execute arbitrary code.

### 5.3 Units, coordinates, and identity contract

- SI units: meters, seconds, kilograms, newtons, watts, joules; degrees appear only in labeled authoring/UI fields and compile to radians.
- Right-handed simulation: +X right, +Y up, forward −Z. Babylon scene uses the matching handedness. Asset importer normalizes authoring conventions through an explicit root adapter; do not infer gameplay direction from arbitrary mesh orientation.
- Per-system double-precision simulation coordinates. Render relative to a local origin; origin shifts do not alter authoritative positions. Galactic map coordinates are a separate schematic space.
- Entity identity: stable UUID-like server IDs. Content identity: namespaced lowercase strings, e.g. `ship.earth.starfury`, `weapon.pulse.cannon_a`, `outfit.earth.pulse_cannon`, `faction.centauri`, `port.epsilon.babylon5`.
- Every save and compiled content pack includes `schemaVersion`, `contentVersion`, and `simVersion`. Join/reconnect negotiates compatible protocol, client build, shared-simulation hash/version and server-approved content hash; mismatches show an update/reconnect message before accepting inputs.
- Economy uses integer credits. Cargo and ammo quantities use nonnegative integers in declared units. Physics quantities must be finite and range-checked.

## 6. Flight, reactor power, and speed governor

**Fleet endurance (owner playtest, 2026-12-18).** Match player reactor output, stored charge, recharge rate and ammunition capacity to the hull’s role. Keep the existing flight envelope and preserve remaining energy and rounds on load. The Vorchan's factory plasma guns alternate at one visible pulse every third of a second at balanced power. Each pulse deals 20% more damage than the initial alternating fit at the same energy cost. Compatible guns should share scarce charge fairly. Replacing the guns uses the fitted weapons’ own profiles.

### 6.1 Authoritative flight

Shadow battlecrabs maneuver slightly slower than White Stars. In open combat they dart across the opposing line and reverse direction under normal acceleration limits. Explicit holds and scripted routes take precedence.

Run the simulation at a fixed 30 Hz initially; use semi-implicit integration and swept collision checks for fast motion. Rendering is independent. Clients predict their own flight using the same versioned routines and reconcile to acknowledged server state. Identical algorithms reduce divergence, but floating-point determinism across environments is not assumed; authoritative corrections remain required.

Thrust is directional. Rotation changes facing, not velocity. Strafing and retrothrust have separate limits. Cargo, ammunition, installed equipment, and consumables contribute to loaded mass; the minimum mass is the dry hull plus fixed systems. Armor adds mass. Cargo does not automatically reduce governed top speed, but it reduces acceleration and increases stopping distance.

Assisted mode converts desired motion into bounded thruster commands and can counter lateral drift. Uncoupled mode leaves translation untouched without pilot thrust; rotational damping is separately configurable. Neither mode changes maximum thrust, energy cost, weapon damage, or legal speed. A braking indicator predicts time and distance to stop. Match-velocity and docking assists are available.

Owner decisions, 2026-11-27 (flight):
1. Every ship flies 25 percent faster than the original tuning, player hulls and NPC craft alike, and rated thrust rises by the same factor so acceleration stays brisk (`shipSpeedScale` in `packages/sim/ship-speed.mjs`; applied to fitted drives in `flight-content.mjs`, to the NPC tactical speeds, return-to-route, bounty and withdrawal movement, and to the gate staging cruise cap). Hyperspace lane timing is separate (the ship rides the beam; the hull trim reads the authored hull speed) and does not change. The customs inspection cutter keeps its pursuit at about 82 percent of a Meridian's top speed at balanced power (245 of 298 m/s). Scripted mission movement scales too (owner decision 2026-11-27, superseding the earlier exemption): `moveMissionEntities` multiplies convoy and ward route speeds and the mission attackers' 90 m/s by `shipSpeedScale`, so the authored route numbers stay the pre-scale pace. The affected fights were rebalanced with timing and distance, not weaker enemies: mission attackers circle their target on a 168 m ring (210 m divided by the scale; at 210 m the pilot's fixed turn rate could not hold a faster raider in the sights), `campaign-peace` (version 13) starts its silencers at (3100, 160, 2900) and sends the carrier on a route 25 percent longer so an idle wing still loses it, and `techno-mage-audience` (version 5) starts its stalker 600 m farther out. The escort rules are unchanged: wards are safe until a pilot is within `ESCORT_ARRIVAL_RANGE`, then 8 s grace; an idle wing must not guarantee arrival. `mission-combat-autoplay.test.mjs` reports the flown hull left per node.
2. Autopilot power. While the gate autopilot flies the ship (a plotted course or a jump request, including the gate staging), engine power is set to the maximum (the engines preset), and the pilot's earlier distribution returns when the autopilot ends for any reason (arrival and jump start, cancel, steering away). If the pilot changes power by hand while the autopilot is engaged, the sim never touches the distribution again for that run, neither boosting nor restoring. The sim is authoritative; the client shows `power`, `allocation` and `autoPower` from the snapshot.
   Owner decision, 2026-11-30: on an aligned, clear gate approach the autopilot uses the fitted cruise speed without overdrive, slowing as needed for braking, turns and avoidance. This supersedes the staging cruise cap in item 1. Steering takes the helm and pauses the plotted destination; manually requesting its next hop resumes the full plotted transit. Explicit cancellation clears the course, and requesting a different route takes that route instead.
   Gate precision approach (2026-12-07). Within 1,500 m of the assigned slot, prefer reversing clear of the rails and translating laterally or vertically while facing along the gate axis when the route is safe. Brake for incoming drift. Keep the wider approach for obstructed paths and retry the short route when crossing traffic clears. The client predicts the same plan.
   The helm keeps its chosen side when the route crosses the gate hull, then aligns from the front. It recaptures the approach when a missed approach would cross the hull again. A clear, aligned leg uses fitted cruise and joins fine staging at 500 m. Braking can start earlier if the ship needs more distance to slow. The helm yields to traffic, and the client predicts the approach using the same guidance and transient state.
3. The third-person chase camera distance follows the hull: 70 m behind and 11 m up for small hulls as before, and 2.8 times the hull bounding radius (from the flight collision boxes) for large or wide hulls, with height and look-ahead scaled to match (`apps/client/chase-camera.mjs`). Where the hull would cross the line of sight to the aim point, the camera rises until the line clears the hull, up to 3.5 times its base height (owner 2026-12-18). The Vorchan uses a smaller clearance, so the ship sits closer under the reticle without covering it (owner 2026-12-19). Only the Sharlin reaches that limit. The White Star camera sits about 85 m back.
4. **Target view (owner 2026-12-01).** Press C in real-space flight to switch between chase and an external camera that follows the selected ship. The view keeps the player's ship in the lower foreground and leaves the target visible beside it. It follows changes to the existing ship selection. A short transition eases back to chase after a lost target. Docking, transit and recovery return to chase. With no ship selected, C prompts the pilot to select one. Flight controls, navigation and weapon aim continue to follow the ship. The sight marks the real weapon direction, with an edge marker when the nose leaves the frame.

### 6.2 Power allocation rules

The reactor supplies a finite continuous output after damage, heat, and configured efficiency modifiers. A fixed essential load reserves life support, baseline sensors, and control electronics. Players allocate the remaining power across three channels with normalized shares summing to 1. Presets: balanced, engines, defenses, weapons, and custom.

`P_distributable = max(0, P_reactor_available − P_essential)`  
`P_channel_request = allocation_share × P_distributable`

Consumers draw at most their rated input. Spare power first recharges the shared capacitor at its charge limit, then remains unused. It is not silently reassigned to another channel unless the player enables an explicit automatic reserve mode. Requests ramp over a configurable 0.75 seconds; switching presets is responsive without permitting instantaneous exploit cycling.

The capacitor stores finite joules and serves boost, firing bursts, and jump charge under configured discharge limits. Persistent energy weapons also require a minimum current channel supply, so a fully charged capacitor cannot provide an unlimited beam with zero weapon allocation. Defensive regen draws power and may have a damage delay. Interceptor operation and electronic countermeasures use the defense channel on shieldless ships.

### 6.3 Drive performance contract

The drive defines rated input, rated thrust, maneuvering limits, maximum supported speed, thermal load, and response curves. Let `P_engine_available` mean the ramped engine reservation capped by drive input; actual throttle-dependent draw is defined in Section 26. Let `q = clamp(P_engine_available / P_drive_rated, 0, 1)`:

`F_forward = F_drive_rated × thrustCurve(q) × healthFactor`  
`a_forward = F_forward / loadedMass`  
`v_target = V_drive_supported × speedCurve(q) × driveHealthFactor`

Default authoring curves are `thrustCurve(q)=q` and `speedCurve(q)=sqrt(q)`, with data-defined bounded alternatives. These are balancing models, not claims of realistic propulsion. A larger reactor improves sustained performance only until the drive's power-input limit. A larger drive can be reactor-starved. Multiple engine/drive modules obey hull bus capacity, thrust aggregation, and a configured hull drive-envelope limit; stacking modules cannot bypass those constraints.

The user-selected allocation affects the engine channel and therefore the current supported speed envelope. The HUD displays both **maximum at present power** and **maximum with full engine allocation**. Weapon firing consumes its budget/capacitor; it does not arbitrarily subtract engine allocation.

There is no velocity teleport when a player reduces engine allocation. A rate-limited governor reduces excess speed over a configurable interval, with predictable braking feedback. The governor is an explicit game abstraction and applies equally in assisted/uncoupled modes. At zero engine power, residual momentum decays toward zero through this abstraction; the game does not promise physically exact disabled-ship drift. Wrecks use a separate capped debris rule. Collision impulses and boosts use the same governor; ramming cannot create a permanent overspeed exploit. No arbitrary per-system speed multiplier is applied to ordinary ships; docking approach limits are local traffic rules, clearly shown.

Boost can raise thrust and the drive envelope only when a fitted booster authorizes it, capacitor energy exists, and heat allows it. Exhaustion smoothly returns to the sustained envelope. A campaign-configured ultimate safety ceiling bounds numerical simulation but should remain above every legal equipment build.

Drive exhaust (owner decision, 2026-12-17). A pilot watching the stern should see ignition, sustained thrust, overdrive and the fade into coasting even when the plume points straight at the camera. Use a luminous throat, flowing core, soft outer plasma and local spill on the engine housing. Derive color and texture from the ship design and its faction variant. Follow actual thrust and the shared exhaust sockets and hazard dimensions. Distant traffic may simplify these effects. Visual fluctuations never change damage or flight.

On High quality, nearby active plumes refract starlight and nebulae. The shimmer follows the gas downstream and fades at the edge. Keep the HUD and foreground geometry sharp and respect reduced motion.

**Overdrive (owner 2026-11-29).** Hold Shift while thrusting forward to engage a player-only burst of speed and thrust. `packages/sim/overdrive.mjs` handles the input and capacitor rules. Gate and trade autopilots use ordinary thrust. Top speed is multiplied by `1 + overdrive.speed` and acceleration by `1 + overdrive.thrust`, applied to the fitted drive including Rare and Unique speed rolls. Turn rate and shield recharge follow ordinary flight rules. The weapon capacitor drains `overdrive.drain` energy per second, scaled linearly from 1.25× at 25% engine power to 0.75× at 72%. Normal recharge continues. The capacitor must reach 30 to engage. The burn cuts out at 15 or at the point-defense reserve if higher. Holding Shift and thrust through a cutout automatically re-engages at 30. Overdrive is unavailable while docked, jumping, disabled, in training recovery or in hyperspace. Rare and Unique grades inherit their drive's overdrive profile. The Imperial Dispatch Eight's **Dispatch Burn** makes the first two seconds of each engagement free and stacks with Slipstream and the Redshift Drive Governor. The HUD shows OVERDRIVE by the speed readout, a stop-point marker on the Charge bar, and longer, brighter plumes. Drive cards show speed, thrust and energy drain for their profile.

**Overdrive tuning (owner 2026-12-01).** Fitted cruise speed is multiplied by 1.40 for House, 1.45 for stock, 1.50 for Courier, and 1.60 for Veil Phase. Powered thrust bonuses are 25%, 30%, 35%, and 45%, respectively. Releasing Shift after an engaged boost preserves earned speed for 2.5 seconds without drain, including when the pilot releases forward thrust at the same time. Excess speed then falls at the fitted boosted acceleration rate until cruise speed, which rearms the coast. A pilot can spend capacitor energy on another boost during the same cycle. Braking and safety cutouts cancel the coast. Releasing forward thrust first disengages overdrive and starts the fade immediately. Active drain is 60 energy per second for stock drives, 72 for Courier, 52 for House, and 84 for Phase. A full capacitor at balanced power gives about 1.1–2 s of active boost, including 1.7 s for stock drives.

**Overdrive drain (owner 2026-12-03).** Overdrive uses a third less energy: every drive's `overdrive.drain` is two thirds of its 2026-11-29 value (stock 40, House 35, Courier 48, Veil Phase 56 energy per second before the engine-power scale), so a burst from a full capacitor lasts about 1.5 times as long. The start level, the cut-out floor and the power scale are unchanged.

### 6.4 Illustrative tuning fixture, not canon

An original light freighter has a 100,000 kg loaded mass, 5 MW essential load, a 30 MW reactor, and a drive rated at 20 MW / 2 MN / 900 m/s. With 80% of distributable power to engines, the drive reaches 20 MW, 20 m/s², and 900 m/s. With 20%, it receives 5 MW: q=0.25, 5 m/s², and a 450 m/s supported envelope. Add 50,000 kg cargo: acceleration becomes about 3.33 m/s² at that allocation, while the supported speed remains 450 m/s. These fixtures must be recomputed from configuration, not hardcoded HUD numbers.

### 6.5 Required flight and power checks

Empty versus loaded acceleration; reactor undersupply; drive saturation; three-channel allocation sum; capacitor charge/discharge conservation; damage effects; preset ramp; no negative energy; boost exhaustion; governor transition; collision overspeed; identical maneuver under all cameras; prediction correction under latency.

## 7. Combat, outfits, and ammunition

### 7.1 Combat design

**Faction shield effects (owner approval 2026-12-01).** Shield hits use the target ship's operating faction for the shell, ripple and distant flash. EarthForce uses blue, Centauri light purple, Narn gold, Minbari teal, Drazi green, Rangers pale mint, Vorlon pearl white, Shadows crimson, Raiders burnt orange, and independent or civilian ships cool gray. A pilot ship without an operating faction uses the hull's faction when available and cool gray otherwise.

**Predictable missile targets (owner decision 2026-12-01).** An armed missile with a valid lock, a clear path and a reachable target should hit stationary ships, ships holding course under thrust, and ships drifting at steady velocity. Locked missiles aim without a fixed seeker offset. Guidance and collision use the same start-of-tick target position for missiles already in flight. Guidance predicts a bounded intercept at current missile speed, follows changes in speed along the tracked direction promptly, and retains lag for cross-course changes. A late break can outrun the missile’s ability to turn. Tracking confidence uses a 45 m/s transverse error span. Arming distance, cover, decoys and missile interception apply through the existing combat rules.

**Missile damage and area blast (owner 2026-11-28):**
- Missiles deal full damage over their whole range. Every missile card reads "Full damage over its whole range", never a reach in metres, and missile launchers roll no range or full-reach boosts.
- The Anvil heavy missile is renamed **Anvil Nuclear Missile** (launcher: Anvil Nuclear Missile launcher). Stored ids (`heavyMissile`, `heavyLauncher`, `heavyGuided`) are unchanged, so saves load.
- Ammunition may carry an area blast, `blast: {radius, fullRadius}` in metres (validated in `packages/sim/flight-content.mjs`). The Anvil has radius 650 m and fullRadius 0 (owner 2026-11-29: radius raised from 500 m; fullRadius was 250 m): full warhead damage at the burst point, falling linearly with distance to nothing at 650 m (half at 250 m).
- A warhead with a blast detonates when it hits (armed). The struck target takes exactly one full hit; every other ship in the radius takes the scaled damage through the normal hit path, so shields and armour apply.
- Friendly fire: every ship in the radius is hit, allies and the shooter included. Invulnerable canon ships take nothing. A missile destroyed by point defence does not detonate. Damage and kills are credited to the shooter as for a direct hit.
- **Nuclear warhead (owner 2026-11-28).** The Anvil weapon uses the new damage type `nuclear`: shield 1.5, armor 1.1, hull 1.3 (blast-like on armour and hull, 1.5x on shields; the card reads "Strong against shields"). Warhead 320 (was 108), 6 s between launches (was 1.8 s), arms 250 m from the launcher (was 85 m: a hit or lock inside 250 m does nothing, the existing "unarmed" impact). Ammunition is 100 cr each (owner 2026-12-06). Rolled tiers add 30/45/60 and The Long Night 120, giving 350/365/380 and 440.
- The client plays the blast from a `layer: 'blast'` impact event (`blastRadius`, `blastFull`): a white-hot flash, a fireball, expanding shock rings out to the radius and a long ember glow (`areaBlastPlan` in `apps/client/weapon-feel.mjs`), scaled by the quality budget.

Combat prioritizes readable vectors, weapon roles, and opportunities to disengage. Target time-to-disable between matched light ships is initially 20–45 seconds with sustained hits; actual survival depends on positioning and defenses. Capital ships are encounter-scale obstacles, not simply fighters with huge health bars. Telegraph major beams, distinguish hostile fire by shape and sound as well as color, and cap screen shake.

Hull, armor, optional shields, drive/reactor condition, sensors, and hardpoints are separate state. Initial armor uses a simple damage-reduction/penetration model defined by damage type; avoid simulated armor polygons. Initial subsystem damage uses explicit targetable zones only on appropriate larger ships. Disabled ships can be rescued, boarded through an abstract interaction, ransomed, or salvaged. Capturing a military hull does not automatically grant its export license.

### 7.2 Registered weapon primitives

Player-fired conventional unguided projectiles use a minimum collision radius of 4 m (owner decision, 2026-12-12). Quarry keeps its 4.5 m radius. NPC fire uses the original authored radii.

| Primitive | Variants and role | Cost and counterplay |
|---|---|---|
| `projectile` | Pulse cannon, plasma bolt, ballistic cannon | Travel time, heat, spread, ammo where declared |
| `beam` | Sustained laser/neutron-style beam | Continuous power and heat, exposure while firing |
| `burst_projectile` | Autocannon/minigun, point defense | Ammo, burst heat, range falloff; many visual rounds may represent a bounded logical burst |
| `charged_projectile` | Railgun or heavy kinetic | Charge energy, ammunition, recoil, recovery; narrow firing opportunity |
| `guided_projectile` | Missiles, torpedoes, fictional nuclear warheads | Finite ammo, lock time, interception, countermeasures, minimum arming range |
| `interceptor` | Defensive energy bolts or interceptors | Defense-channel power, coverage arcs, saturation |
| `countermeasure` | Decoy, jammer, chaff | Charges or power, limited duration; not guaranteed evasion |
| `area_effect` | Missile blast, EMP-like fictional effect | Range/line-of-sight rules, ally risk, bounded simulation cost |

Actual Babylon 5 weapons inform flavor and faction identity; miniguns and many modular railgun configurations are explicit gameplay additions, not universal canonical fittings. Weapon tuning must specify simulation projectile speed independently of the decorative tracer effect.

Nuclear weapons are rare fictional endgame ordnance. Treat them only as in-game blast/EMP effects and inventory items; no real construction details. They require compatible launchers, faction permissions or illegal acquisition, meaningful cost, clear warnings, and serious collateral/reputation consequences. Initial slice excludes nuclear ordnance; later PvE missions introduce it in controlled encounters. Planet destruction is not an available procedural outcome. Attack-time mutual-hostility/self-defense/piracy rules apply to player blast damage, and area effects cannot bypass protected-port rules.

**Projectiles inherit the firing ship's velocity (owner decision 2026-11-29).** A gun bolt or missile leaves with its muzzle (or launch) speed along the barrel plus the firing ship's full velocity, sideways included. Range is a flight time, not a fixed distance, so a charging ship reaches further and a retreating one shorter. Damage falloff is by time in flight. The lead marker, NPC aim and point-defense intercepts all account for the shooter's velocity. Beams are instant and unchanged.

### 7.3 Ammo, weapon groups, and mount rules

The Twin-grid pulse cannon and its quality variants use a muzzle speed of 1,170 m/s and a nominal range of 3,000 m. A bolt fired from a stationary ship at a fighter crossing at 160 m/s from 1 km away takes about 0.86 seconds to reach the intercept point.

Every ammo-consuming shot is accepted, charged, and spawned atomically by the server. Ammo lives in magazines/reserves or cargo bins with declared capacity; reloads transfer existing rounds. Railguns consume both charge and ammo; energy weapons consume no ammo unless explicitly configured. Dry fire produces a clear cue. Buying, loading, selling, ejecting, salvaging, and firing cannot make quantities negative or duplicate them.

Four selectable weapon groups, separate countermeasure input, and a defensive automation toggle. Fixed mounts, turrets, and missile racks have socket types, size, power/data bus, recoil tolerance, firing arcs, and line-of-fire checks. Internal outfits consume slots, mass, volume, and any ongoing power. No outfit is universally compatible with every species' hull.

**Owner decision, November 27, 2026: universal weapon mounts (supersedes the weapon socket and size rules in the paragraph above).** Every weapon mount accepts every player weapon: guns, beams, railguns, missile launchers and point defence. There are no mount types (primary, secondary, point defence, rack) and no mount sizes for weapons. **Owner 2026-11-28:** internal slots have no size rule either; an internal outfit needs only the matching slot type (shield in the shield slot, drive in the drive slot), and the hull's fitting mass is the limit. A weapon's own kind decides how it fires: direct-fire guns and beams on the primary trigger; charged, guided and other secondaries on the secondary trigger with the existing type cycling; point defence automatically. The fitting limits that remain are the ship's mass and fitting budget and its reactor or capacitor, which already apply. The paid hardpoint retrofit simply adds one more weapon mount. Mount count grows with hull size: larger ships have several mounts, and small ones have few. Internal (non-weapon) slots are unchanged.

**Owner refinement, November 28, 2026: retrofit positions by class.**
- **Positions:** stock weapon mounts stay as each hull was designed; extra weapon mounts come only from paid retrofit positions, each bought separately.
  - Small ships: 1 position.
  - Medium-class ships: 2.
  - Capital ships: 4.
  - Cargo vessels: 4.
- **Limits:** every position is limited by the fitting mass, so a cargo vessel can arm all four only after converting hold capacity with Mass expansion, and is still a slow gunboat.
- **Fixed placement:** each position has one fixed place on the hull (the Meridian's is the left front). There is no socket choice.
- **Secondaries (restated):** one secondary type is active at a time. Two or more secondaries of the same type fire together, which doubles the magazine capacity and the fire rate available. "Same type" means the same base weapon whatever its grade (owner, November 28, 2026): a regular and a Rare (or Unique) railgun fire together, two rounds per trigger. The Outfitter keeps its "Primary weapon" and "Secondary weapon" wording.

**Owner decision, November 28, 2026: NPC dogfighting.**
- **Standoff and strafing passes:** hostile fighters no longer lock into a tight orbit (about 170 m) around their target. They keep a standoff of roughly 400-700 m and make strafing passes: run in, fire, break off, re-engage. That is closer to Babylon 5's look and fair to a human pilot, and it lets the flown-combat harness measure difficulty honestly.
- **Strength scales damage:** a spawn's `strength` scales the hostile's damage output as well as its hull, armour and shield, so weak opposition is actually weak.
- **Capital ships** keep their own behaviour.
- **The same passes against every target (owner 2026-12-05):** raiders attacking a ward, freighter or any NPC make the same long strafing passes they make against a pilot. They never orbit tightly around the target, so defenders can intercept them on predictable lines. Reported in a co-op 1.2 Mind War run, where raiders circling the freighter were too hard to catch.
- **Freighters carry shields (owner 2026-12-05):** civilian freighters and transports, the usual escort wards, have a modest shield, so an escort has time to respond.

**Escort wards, November 28, 2026** (owner-reported bug; the coordinator chose the rule, and the owner may reverse it).
- **Campaign dispatches.** A major change to patrols, access or ordinary travel can publish a short report from someone affected. The same condition that drives the world change determines when the report becomes available. The mission result keeps the pilot's own epilogue and shows the shared dispatch separately. Returning pilots can catch up in the Comms log, and port news describes current conditions. Chapter 1 reports the outbreak of open war, Chapter 2 reports the Centauri occupation of Narn, and Chapter 3 reports the return of Narn patrols.
- **Early chapter finales.** The Chrysalis return takes the record carrier through a communications blackout, past the backup beacon and around a pursuing customs cutter. The Chapter 2 clinic charter plots directly to Narn and back. On returning, the pilot protects a civilian tender during the sanctuary confrontation. Clinic delivery determines the charter reward, and the tender’s fate changes the closing dialogue. Canon outcomes continue independently of the captain’s success.
- **Scene-scoped mission ships (owner decision 2026-11-29):** a mission's spawned group is released as soon as the run leaves the node that spawned it and no node still reachable from the current one names that group. Released ships use the existing retire path (fly to the gate and jump out) with a role-fitting status line. Example: 2.3's occupation customs ship leaves once the cargo is delivered or seized instead of idling through the homeward legs.
- **Scene presentation (owner decision 2026-11-29):** a story scene card leads with the scene's own title and place (mission name smaller above), with the port header dimmed while it is open. Every choice button shows what it does (its `consequence` text, e.g. "Keep it to yourself · end Chapter 2"). The last scene of a chapter is followed by a chapter-end card (epilogue and rewards). The "Before you go" departure guard names the open scene and labels its buttons by result (resolve now vs. "Leave · finish it later"), without repeating the scene's own dialogue.
- **No dialogs that pause flight (owner decision 2026-12-03):** "Try again" is in the Journal only, never on a flight card or the flight panel. A comms scene whose every answer ends the mission, or leads only to scenes at the mission giver's berth, is a **debrief**: it plays as a landing scene at the giver (`sceneBerths()` derives it, flagged `debrief`), the HUD says to land there, and it answers on the dock screen. A single-answer card in the middle of a mission plays as a comms hail and the run moves on by itself. The few real in-flight forks never take focus from the flight view (hotkeys still answer them). The result screen never opens while the pilot is airborne; it waits for the dock.
- **Movement:** a mission escort ward waits at its spawn until a wing pilot first comes within 2.5 km (`ESCORT_RANGE`). After that it flies its route at full speed while an escort is in range, and at half speed otherwise. It stops only when no wing member is flying in its system.
- **Arrival:** it counts within 2.5 km.
- **Feedback:** the ward hails on each state change, and the Journal shows its state and distance.
- **Friendly fire on wards (owner 2026-11-28):** the pilot's own guns, beams and missiles hit wards like any other ship. A careless pilot can kill its own convoy. The test bot must play like a careful player: it holds fire while a ward is in its line of fire and moves to a clear angle. The earlier pass-through rule was reverted by the owner.

**Owner weapon rules, November 27, 2026.** (1) Secondary weapons fire together only when they are the same weapon type. With mixed secondaries fitted (for example a railgun and a White Star fusion emitter), one secondary type is active at a time; the first fitted type is the default, the `.` (period) key cycles to the next type (the digits, letters, Tab and Backquote were all taken in flight; listed under Controls in Settings), and the choice is kept per ship fit for the session. The Weapons and wing panel shows the active type, "type N of M" and the key hint; the hint appears only when more than one type is fitted. Automatic point defense is not part of this choice. Charge-and-release secondaries still hold to charge and release to fire; cycling drops any half-wound charge. (2) The player's White Star main gun (`rangerNeutron`; NPC White Stars keep their timed `rangerPatrolNeutron` beam) burns for as long as the primary key is held and the ship has weapon energy, drawing 40 capacitor per second. It keeps the old 200 damage per 2.6 s (about 76.9 damage per second), burns at least 0.3 s once started, stops on release or the tick the capacitor cannot pay, and then waits 0.8 s. Running dry latches it off until the trigger is released. (3) The thread collimator (`precisionEmitter`, weapon `threadBurst`) fires a burst of three pulses 0.1 s apart (the burst takes 0.2 s inside the old 0.62 s cycle) for 40 capacitor per trigger, twice the old 20 per shot and not three times; each pulse deals 7.5, so burst damage per second rises from 29.0 to 36.3. The whole burst is paid at the trigger and is lost if the ship is disabled or docks mid-burst. The old `thread` weapon stays as the NPC energy analogue. (4) Owner decision 2026-11-28: the player's Vorlon fighter beam (`vorlonLance`) follows rule (2): it burns while the primary key is held, drawing 30 capacitor per second (the old 55 per 2.8 s was 19.6 per second, but ordinary regeneration would then never run it dry), at the old 120 damage per 2.8 s (about 42.9 damage per second), until release or the capacitor runs dry. (5) Owner decision 2026-11-28: the Vorlon fighter flies tentacles first, like the Vorlon transport; the tentacles point forward, the beam and the petal sparks leave from the tentacle end, and the exhaust is at the bud astern.

**Owner weapon tuning, November 27, 2026 (point defense and railguns).** (1) The Cordon point-defense minigun (`defenseMinigun`) has every range doubled: maximum and interception range 210 to 420 m, full-damage range 120 to 240 m, and its quality bonuses double with them (Rare +56, +84, +112 m; Unique “The Last Hundred Metres” +220 m, so 640 m). (2) The Guardian point-defense laser (`defenseLaser`) reaches about 22 percent farther: range 400 to 490 m, full-damage range 220 to 270 m, Rare bonuses +29, +44, +59 m and Unique “Silent Umbrella” +122 m (612 m). With one Guardian and one Cordon on a Gantry, a four-bearing missile salvo is now fully intercepted (was three of four) and saturation begins at five bearings. A lone Guardian still clears two of three simultaneous bearings in that test. (3) The Tungsten railgun and its Rare and Unique grades have a maximum range of 7,500 m. Charged projectiles lose no damage with distance (`endDamage` 1), so full-damage range equals maximum range at 7,500 m; the stock coilgun and NPC accelerators keep 5,000 m. `rateAccelerator` keeps a longer declared range, and the slug travel clamp is 7,500 m. (4) Every railgun fires 25 percent faster: Tungsten railgun 4,600 to 5,750 m/s, NPC Artemis railgun 4,100 to 5,125 m/s. The Unique Red Mass Driver (`railgun_u`) gets a further 15 percent (about 6,600 m/s) through the quality block’s `uniqueWeapon` overrides. The Flank coilgun (Coil accelerator, 3,400 m/s) is a different weapon and is unchanged. Lead indicators, trail pieces, launch offsets, NPC lead solutions and the swept hit test all read `weapon.speed`, so they follow the new speeds without separate constants.

**Owner weapon decisions, 2026-12-03 (coilguns and launcher magazines).** (1) Coilguns follow the railgun rule: every fitted Coil accelerator is one secondary type whatever its grade (a Rare or Unique `coilgun_*Weapon` resolves to the stock `rail` weapon, as the Sparrow rack grades resolve to `seeker`), so the pilot never cycles to a coilgun one by one. One hold winds every fitted coilgun and one release launches one sabot per mount, each spending one round of its own magazine, exactly as railgun mounts do. A coilgun and a railgun remain two types that cycle (owner confirmed 2026-12-03; the two are rarely fitted together). Damage, charge time, cooldown and ammunition per shot are unchanged. (2) Every missile launcher magazine is 25 percent larger, rounded to the nearest round with halves up: Needle rack (`lightLauncher`) 10 to 13, Pike rack (`mediumLauncher`) 6 to 8, Anvil rack (`heavyLauncher`) 3 to 4 and the stock Sparrow rack (`missileRack`) 6 to 8. Graded and boosted racks scale from the new base; missile prices and damage are unchanged, so a full rearm costs 25 percent more in total. Saved rounds stay as they are; the next resupply fills to the new capacity.

Ship presets are loadout documents, not separate ship classes. An outfit can refer to one weapon definition and one visual asset; a weapon effect can be reused by multiple faction-specific presentations. Hidden/internal upgrades need an icon, inspect illustration, configuration, and optional interior prop—not a pointless exterior mesh. Visible replacements require meshes and socket clearance review.

## 8. Views, cockpit UI, and accessibility

Cockpit, chase, and clean HUD are one-keystroke choices; new pilots start in chase view, can switch immediately, and retain their preference. Cockpit anchors come from validated assets. Shared data feeds all displays; mesh animations and needle instruments never become authoritative state. Chase view can reveal more surroundings in PvE; competitive view restrictions, if ever needed, belong to a separate ruleset.

**Sanctuary, mission 2.3 (owner decision 2026-12-06).** The Centauri battlecruiser emerges through the Epsilon jumpgate. The arrival cinematic follows the ship through the aperture, then Vettari delivers the ultimatum and Sheridan declares Babylon 5’s protection before the fighter waves engage. Pilots can damage, disable, or destroy this battlecruiser and Babylon 5’s grid can engage it. The Narn cruiser lines up on the inner side of the gate and surviving Centauri fighters rally for shared departures. The cinematic respects camera-motion settings and returns to the pilot’s previous view.

**Narn blockade and cruiser pace, mission 2.3 (owner decision 2026-12-07).** Choosing Run the blockade orders the Centauri customs ship to pursue the cargo carrier immediately, at any distance. Confiscation requires a completed scan within the inspection ring. The pilot can outrun the ship and dock with the supplies. The damaged Narn cruiser’s Sanctuary escape pace is about 106 m/s under the game’s speed scale, subject to the hull’s usual limits.

**Sanctuary parley, mission 2.3 (owner decision 2026-12-07).** The Centauri battlecruiser takes a firing post close to the gate, angled between Babylon 5 and the Narn cruiser. Vettari’s open-channel surrender demand enters live comms when the ship emerges. Both fighter wings stay neutral and hold fire through Sheridan’s reply, then turn hostile. The battlecruiser holds its post until the Narn cruiser comes into range. The exchange uses the battlecruiser as its camera focus and appears in the Comms Log. Veteran crews fly the second fighter wave.

Essential HUD: target identity/standing, hull/armor/shield, reactor output, allocation and actual channel draw, capacitor, heat, ammo/reload, velocity vector, speed envelope, thrust/acceleration, stopping distance, mission objective, jump status, and party roles. Do not display every engineering statistic at full prominence during combat. An engineering panel and outfitter expose detailed numbers.

Section 36 defines the concrete initial mouse/keyboard scheme, assisted commanded-speed handling, targeting/lock behavior, context-sensitive input and searchable control reference. All actions are rebindable from one action registry; usability testing revises that single source rather than each worker inventing its own mappings. Controller deadzones and sensitivity curves are data settings.

Scalable text, subtitles, color-independent faction/alert markers, reduced flashing, motion/shake toggles, mouse inversion, optional cockpit sway, audio sliders, and persistent accessibility preferences. Browser focus loss neutralizes new control inputs; it does not pause the server or grant invulnerability. Display reconnection status and safe-docking advice before long absences.

## 9. Galaxy, systems, exploration, and travel

**Encounter placement (owner decision 2026-11-29).** Authored missions and generated contracts can use named sites derived from the system's real gate, port approach and physical planet. The site resolver supports a lane shoulder, an off-lane rendezvous and the far side of the planet. Natural obstacles and approach lanes constrain spawn points and optional route segments. Incident generators also apply these clearance rules to their own candidate positions. Story and contract definitions pin the resolved coordinates, so active saves retain the placement they started with. The Contracts terminal names the site in its briefing and far-side survey orders tell pilots to fly around the planet.

**Contract variety (owner decision 2026-12-19).** Generated contracts use the whole system: lane shoulder, off-lane, gate approach, asteroid field, moon, far side of the planet and deep space. Raider jobs show what is at stake: raiders attack one to three haulers, or wait alone at a remote site. Each hauler saved pays a bonus, and losing one never fails the contract. Convoys have one to three named freighters. Raiders belong to named gangs, and from contract level 4 a named champion may lead them for a bounty. Pay follows the expected time, the risk and the opposition, so a safe supply run does not out-earn a fight. Contracts accepted before this change keep their stored terms.

**Convoy stops (owner decision 2026-12-19; built).** A convoy that leaves hyperspace in a system on the way to its destination has a reason to be there: it flies from the gate to the station, stops briefly, then returns to the gate for the next jump. The ambush comes along that route, and the time limit covers the longer trip. Contracts accepted before this change keep their stored terms.

**Observations (owner decision 2026-12-19; built).** In every mission, a scan starts by itself once the pilot is in range and slow enough. The flight screen shows a countdown bar, says why a scan stopped and says when it is done.

**Escort speed (owner decision 2026-12-19; built for contracts and story escorts).** Mission ships fly at the normal speed their hull can do unless they are damaged. Story escorts are listed in `docs/reviews/escort-speed-review-20261219.md`: healthy ships fly at hull speed on longer routes, and damaged ships stay slow and say why.

**Escorts need the pilot (owner decision 2026-12-19; built for contracts and story escorts).** An escort whose pilot never fires loses the ship they escort, and the job fails because of the raiders, not the clock. A pilot who fights has a fair chance. A harder escort may go further and meet a wave of raiders in each system; contract pay rises with both. Tests fly every escort both ways: idle, and fighting.

**Writing for newcomers and factions (owner decision 2026-12-19).** Story references are checked against the project's episode summaries and the synopses they cite. People talk the way their faction does and care about its concerns (`docs/canon/voice-library.md`). The player may never have seen the series: before they accept or choose, the text says in plain words who is asking, what happened, who the people are, and who gains or loses. Contract cards carry a short "What's going on" explanation and state the real effects of the job.

### 9.1 Map structure

Curated star systems form a schematic jump-route graph. Never describe the chosen graph coordinates as a canonical astronomical map. Earth/Mars share Sol, and B5/Epsilon III share Epsilon; do not confuse a planet, port, or station with an entire system. Multiple ports can occupy one system. Each route defines duration class, security, discovery prerequisites, era availability, and jumpgate requirements.

#### Gate transit and flight presentation

Show four separate pylons roughly 842 m long, tapering toward the far end. Place each gate 1 km from the system origin. Arrivals emerge bow first through the same wide mouth as departures, on the reciprocal heading. Departures line up at the wide end. During a 0.9-second ignition, accelerating electrical crackles and moving red-white flashes sweep from the far end toward the entrance while the orange spiral tunnel (the outgoing jump point; the arrival side is blue) expands along the rails. Clip each departing hull at the jump boundary so its bow disappears before its stern. Each has a long skeletal truss, repeated pairs of swept fins and practical emitter lights. An accepted jump runs an ordered light chase along all four rails. The emitters flare, an orange vortex opens around a dark center, and the ship accelerates visibly into it before the server transfers it. Keep the aperture passable and physical rails collidable. Time the original activation sound to the same charge and opening phases. A nearby wingmate should see the transit.

**Fleet clearance and spatial scale (owner decision 2026-12-12).** Preserve system coordinates, navigation anchors and fighter sizes. Scale the White Star by 1.40, the Hyperion, T’Loth, Tinashi and Vorchan by 1.35 and the Omega, hybrid, Nova, Sharlin, G’Quan and Octurion by 1.30. Apply these factors to hulls, attached equipment positions and collision geometry. Keep power ratings independent of size. Increase White Star normal-space speed by 33% and preserve its hyperspace trim.

Size the gate traffic corridor to a 350 m radius. Stage large hulls at least 600 m from the gate centre with additional space for bow clearance. Allow four suitable destroyers across one opening at 130 m lane offsets and queue wider ships centrally. Use the full rotated hull for formation clearances and carrier approaches. Allow a second rank through a shared jump point when more than four ships follow the opener.

Place engine exhaust at each hull's authored nozzles. Power delivery and applied thrust govern plume size during acceleration and coasting. Source weapon launches at their configured muzzle. For visible beam pulses use the rendered ship pose while the authoritative simulation resolves impacts. A launched projectile flies its own trajectory.

For a confirmed pulse hit, draw the beam to the struck hull’s local impact point in its rendered pose. Fall back to the original hit position if the hull disappears. This affects presentation only.

Keep a ship’s intact hull visible during its reactor warning. Remove the hull when the reactor detonates. Disabled ships remain visible and available for boarding while they still have hull integrity.

**Disabled contacts (owner, 2026-12-16).** Grey takes priority over hostile and mission colours while a ship is disabled. Keep the objective and its action visible. A ship disabled in motion retains its velocity and coasts to rest over 5–8 seconds in clear space. Boarding still uses the existing approach limits.

When a ship detonates, show textured sections of its own hull breaking away. Give smaller ships a shorter breakup with fewer sections and retain the staged capital sequence. The client renders the fragments as temporary effects.

Use each system’s star as the directional light. Make sunward faces read clearly and let direct light soften as a nearby ship passes into planetary shadow. Use pooled light for brief reactor spill and drive the emissive glow around exhausts with their thrust. Review these effects against the existing effects-quality settings and in a busy flight scene.

Use reusable station material families and biome surface detail so port architecture and planet terrain stay legible on approach. Review close and distant views for texture blur or shimmer and maintain the selectable M1 performance target.

Pilots approaching a planet should be able to tell sand ridges, wind-driven waves, fractured basalt and ice plates apart. Blend the orbital painting into terrain detail at two physical scales over the last 12 km. Anchor both scales to the planet, including at the poles and longitude seam. Surface lighting should reveal the relief during a flyby. Use matching approach and orbital views when reviewing changes, and keep docking and collision distances independent of visual relief.

**Planet texture resolution (owner decision, 2026-12-01).** Author the four flight biomes with native 4096 × 2048 orbital color and matching relief. Provide a 2048 × 1024 color tier from the same master for supported lower texture budgets. Start with Epsilon III and review the orbital color, orbital relief, and close-range material separately. Compare orbital, grazing and landing views before accepting a biome. Review seam and pole continuity, load time and decoded texture memory on the runtime path.

Flight planets have a 3.8 km physical radius. The hull collision shell and visible planet use the same geometry. The enlarged globe is at least 950 m farther from the system origin than its original placement. Its center clears gate and port approaches and preserves existing mission waypoints. Owner decision 2026-12-03: planets are solid for everything. NPC ships are kept out of the shell by the same rule as the player (`protectOrbit`) and steer round the globe along tangent waypoints (`planetDetour`) instead of through it. Weapons stop at the surface: projectiles, missiles, beams and hitscan end in an impact there and strike nothing behind it. NPCs hold fire when the planet lies on the line to their target. A hyperspace lane and an ambush's combat space have no planet.

| Region | Anchors | Design purpose |
|---|---|---|
| Neutral hub | Epsilon system: Babylon 5, Epsilon III, remote beacon fields | Commerce, diplomacy, opening story, mystery |
| Earth Alliance | Sol: Earth/Mars/Io approaches; Proxima III | Industry, inspections, authoritarian pressure, resistance |
| Centauri | Centauri Prime, Ragesh III and invented labeled trade ports | Patronage, luxury, expansion, fast warships |
| Narn | Narn homeworld and frontier relief routes | Resistance, occupation, rugged equipment |
| Minbari | Minbar and permission-gated routes | Advanced systems, religious/warrior tensions, Rangers |
| Drazi | Zhabar and surrounding Freehold routes | Border disputes, practical equipment, escort work |
| Other League | Brakiri/Vree/other curated ports | Market variety, exploration, secondary diplomacy |
| Vorlon | Distant restricted border and homeworld approaches | Uncertainty, ancient agency, overwhelming defenses |
| Shadows | Distant concealed routes toward Z'ha'dum | Missing ships, covert installations, patron escalation |

Vorlon and Shadow regions are far apart in network travel; early maps conceal most routes. Unknown territory remains dangerous. Homeworld regions are not ordinary shopping hubs. Ancient access is limited and authored. Z'ha'dum and the Vorlon homeworld each require the visiting pilot's own matching main-story allegiance; party invitations/coordinates cannot bypass that gate (Section 29).

### 9.2 System content and discovery

The forty-system roster and connected graph are defined in Section 32. Each system includes port anchors where inhabited, traffic lanes, protected approaches, encounter volumes, finite ore deposits/salvage/anomaly slots, backdrop bodies, and optional hazards. Planets are distant visual bodies plus port interfaces initially. Asteroid fields support cover, surveying and first-release finite ore extraction, including rare valuable ore (Section 28); a voxel terrain/crafting simulation remains out of scope.

Discovery rewards are navigation data, salvage rights, new contacts, survey payment, shortcuts, and story leads. Track per-character known systems and shared party discoveries with consent. A discovered route must have a use; do not fill the map with empty destinations. Exploration scanners obey range and occlusion rules, and scans take actionable time with interruption risk.

### 9.3 Jump state machine

`idle → requesting → charging → committed → transit → arriving → active`, with explicit `aborted` and `recovery` outcomes. Gate ships require access to an authorized gate volume. Jump-engine ships require module health, charge, clearance, and cooldown. Preserve ship-class restrictions through data; the fiction around particular fighter travel needs verification before assigning independent jump drives.

Before commitment, damage or movement can interrupt charging under declared rules; after commitment, the server owns the transfer. Charge effects, vortex, hyperspace corridor, and emergence use server timestamps. Client loading cannot duplicate or strand a ship. Transfer ownership is a persisted state transition with a unique transfer ID, destination reservation, timeout, and reconciliation after crashes. Arrival consumes the same saved ship record; it never creates a second owned ship.

Wingmates get an optional synchronized departure window, not forced teleportation from anywhere in the system. No player can skip gate licensing, route discovery, personal patron allegiance or haven access by following an unauthorized party member. Guests may receive explicitly authored access to ordinary mission areas, but never bypass personal allegiance gates for either ancient homeworld or the technomage haven.

### 9.4 Hyperspace travel: riding the beam (accepted 2026-11-26)

*Amendment A of the [travel contract](docs/reviews/hyperspace-travel-contract.md), Section 20 (with 20.11 and 20.12), controls detail and numbers; build notes are in `docs/reviews/hyperspace-h2-architecture.md`. Where this subsection and Sections 9.1 or 9.3 differ about the transit, this subsection wins.* The server remains the authority for the transfer (9.3).

1. **Flown, visible transit.** A multi-hop route is flown through red storm space along an amber beam, never hidden during a jump, with the ship's ordinary controls, flight model and chase camera (owner direction 2026-11-26: it must fly exactly like normal space). One large glowing orb with the system's name stands on the beam at each system the route passes, replacing the lattice beacon gates. Trips are about twice as fast as the first build (owner, 2026-11-26: Minbar from New Harbor 59 s on a starter drive instead of 117 s). The entry vortex is orange and the exit vortex blue (the colours of 9.1). A single-hop route stays instant. Wings share one instance and cruise at the slowest member's drive rating.
2. **Beacon autopilot and free flight (owner decision 2026-12-01).** Autopilot follows the beam within 250 m and steers around storms where the corridor allows. Flight controls take the helm. Align within 220 m and release the controls for about a second to recapture. Manual flight uses ordinary three-dimensional controls with signed progress and no automatic forward carry.
3. **Lock.** One gauge from 0 to 1 stays full within the fitted drive's lock range and drains in about 3 seconds beyond it. Clear-space ranges are 1,200 m factory, 1,500 m Courier, 1,800 m House and 2,400 m Veil, plus 10% per +0.1 of quality. Wing members within 200 m share the widest range.
4. **Currents.** One or two per hop, seeded so the wing sees the same ones. At full forward speed, a starter ship riding a current can reach twice its rated beacon cruise. Braking and reverse suppress the bonus. The HUD separately reports along-beam travel speed.
5. **Storms.** Drifting cells that cut lock range (factor 0.5 unless a drive says otherwise) and drain shields. They never damage the hull.
6. **Lost.** Lock at zero ends the transit in an emergency exit (blue vortex) at a seeded system on the route next to the last waypoint orb passed (owner decision 2026-11-26: that orb's system or the one just before or after it; before the first orb the origin or first system), never the destination, never off the route, with shields at zero and the drive damaged (half speed and half hyperspace rating) until repaired in port. It is never fatal. A ship whose hull is under a quarter also flies at half speed until the hull is repaired above that line; the two do not stack, and the HUD speed line names the cause in amber (owner 2026-12-03).
7. **Ambush.** On war lanes, odds follow war intensity, era, cargo value and the existing dark-contact and lean rules, rolled once per leg for the wing. A 5-second warning precedes attackers dropping onto the beam through small orange vortices. Raiders appear in any year, generic Centauri warships in 2259-2260, and in the Shadow years killable raiders in Shadow service appear together with one invulnerable Shadow scout. The scout watches from beyond weapons range, never fires and withdraws when the fight ends (3.1(5)). Ordinary combat rules apply, including the pilot's death, and recovery follows Section 18 at the last system departed from. This is the only lethal hyperspace hazard. A fight ends by outpacing the attackers (a current is the escape), winning, the attackers breaking off, lost lock, or arrival. A fight in progress saves as an escape.
8. **Drive travel traits.** Any drive outfit may carry `hyperTraits`; traits from all fitted outfits combine and quality scales numeric bonuses. The traits are `beamSurge` (a speed bonus for a few seconds after crossing a waypoint orb within 50 m of its centre), `beamSpeed`, `currentBonus`, `stormLockFactor` and `hopSkips`. Surge and speed bonuses apply under the manual helm only, so autopilot time is unchanged. A hop skip runs dark past the next hop, adds Shadow lean, raises the trip's ambush odds, and is never allowed past the destination. Starting values: Courier drive `beamSurge` +25% for 8 seconds; House drive `currentBonus` +0.1 and `stormLockFactor` 0.75; Veil phase drive one skip per trip. The content validator rejects unknown trait keys.
9. **Canon look.** Orange departure and blue arrival, red stormy hyperspace and the gate build-up and collapse are grounded in text sources only, recorded in `docs/reviews/canon-jump-imagery-20261126.md`; a check against episode footage is still open. The gate shows four phases, priming, charge, open and collapse, and the priming hum and the collapse have their own synthesized sounds.
10. **Angled route (owner idea 2026-11-27).** The beam is no longer straight. At each waypoint orb it turns toward the next system with the bearing that leg has on the star chart, scaled by 0.7 and capped at 40 degrees per orb, spread over about 0.3 LU either side of the orb. It is a picture of the route only: lane lengths, trip times, lock, currents and storms are those of the straight lane, and the autopilot, which holds the beam, simply follows the bends. An ambush fight is drawn straight.
11. **Current visibility and red sky (owner decision 2026-12-01).** A raised entrance chevron and flowing ribbons show the current's direction and width. Currents dim during combat. One opaque procedural sky pass draws the drifting red background. The Weapon effects quality setting controls the ribbon geometry and the number of active ribbons.
12. **Mayday encounters (owner idea 2026-11-27, revised 2026-12-01).** An ordinary leg may bring a Mayday at most once per trip, at about 6% per leg (12% on a war lane), where the world has a mission year. A 5-second hail names the freighter before the fight opens in a temporary combat world. Protect and Target markers distinguish the freighter and active raiders. Two raiders, plus one per extra wing member up to four total, work on the freighter until a pilot approaches within 420 m or hurts one of them. Pilots can fly past in the beacon corridor or take the helm to help. Reaching the destination cannot end an active rescue for that pilot, and one wingmate's exit leaves the fight active for pilots still present. Defeating the raiders with the freighter alive pays 80 cr plus 35 cr per raider, one Freight Guild commendation and a thank-you hail.
13. **Rare Shadow sighting (owner idea 2026-11-27).** About 2.5 % of legs in the years 2259-2261, a Shadow vessel is seen off the beam, approaches it, opens its own dark jump point (a black spiral with a bruise-coloured rim, not a gate) and leaves, in about 12 seconds, timed so the ship passes as it enters. No combat, no prompt and no explanation: civilians do not know what the Shadows are (3.1(7)). It never starts near the end of the route.

**Hyperspace changes (owner 2026-12-03).** Currents are drawn as flowing ribbons without chevrons, run one per hop and about 0.7 of the hop long, and keep 12 percent of the hop clear of each waypoint orb. The speed bonus and its cues end within about 1 to 2 s of leaving a current. A ship that flies through a drop-out or exit plane wide of the beam is carried in after 8 s instead of being stuck. Weapons and the energy mix work in hyperspace transit as in normal space; shots stay inside the instance and are cleaned up at their range.

**Beacon launcher uses the scanner slot (owner 2026-12-05).** The hyperspace beacon launcher is not a mount of its own: it fits in a ship's existing scanner slot, replacing the scanner while fitted. The separate nav launcher mount is removed from every ship. Beacons are sold as ammunition for it in the Outfitter.

**Loot rarity and champion crews (owner 2026-12-05).** Story mission rewards roll 65/25/10 (Regular/Rare/Unique), named champions 60/25/15, bar favour contracts 55/35/10. Crew tiers: green 8/0, standard 15/1, veteran 19/3, elite 23/6, champion 27/10 (Rare/Unique %). Champion crews spawn less often (civilian 3%, smuggler and pirate 6%) so they stay a real find. Shipping containers are unchanged. Any crew whose tier can roll Unique can also yield the pilot's patron pact gear, not only champions (owner confirmed).

**Hyperspace rework (owner 2026-12-04; plan `docs/plans/hyperspace-rework-plan.md`; supersedes items 2-4, 6, 8's `currentBonus`, 11 and 12 above where they differ).** Currents are removed. Hyperspace flies with the ordinary flight model; near the beam a pull draws the ship onto it and carries it along at beam cruise unless the pilot resists. Weapons work in the lane. Space opens to 20 km from the beam in zones (clear to 4 km, fading to 10, lost to 16, edge to 20) with thickening haze; beyond 20 km, or on Shift+X at any time, a blind exit drops the ship at a random point 40-90 % out in the adjacent system nearest its last on-beam position. A nav beacon launcher outfit fires nav beacons (max 5 carried, 10 km range each) that count as clear space. The Mayday becomes loot sites 3-15 km off the beam (disabled ships, champions and capitals richer further out, usually guarded by raiders; rarely a Shadow vessel or a Psi Corps special operation flying Psi Corps Starfuries). The Shadow sighting opens a blue jump portal. Hyperspace trip state is not saved: a seat saved mid-trip resumes at its departure gate.

**Hyperspace follows normal-space rules (owner 2026-12-05).** Hyperspace behaves like normal space unless a difference is listed here. Ships are targetable and boardable within the current zone's radar reach. The target view and target card work as usual. NPCs use the normal movement and combat code, flying at their hull's own speed with no scripted chase pace. The deliberate differences are the beam and its pull, the zones and storms, the red look, labelled waypoint orbs and site markers, and the absence of stations, planets and system traffic. The audit is in `docs/reviews/hyperspace-parity-20261205.md`. Escapes are kept as they are (owner 2026-12-05): with hull-speed attackers a drive pilot breaks contact in seconds, and attacker count and spawn distance stay unchanged.

**Hyperspace sites and controls (owner 2026-12-05, later the same day).** "Gameplay should work just like normal space": every control, secondary fire included, works in hyperspace exactly as in normal space. The gold and white site markers, the "Unidentified contact" orb labels and the large banner are removed. A site shows one green objective marker for its general area, labelled "Unidentified transmission"; closer in it becomes an automated distress signal. Site ships and raiders are spawned in advance by random odds, not when the pilot arrives, and target lock in hyperspace works only at a shorter range, so the pilot must close in to lock. The goal is a looting opportunity with some danger: the farther a site lies from the beam, the more valuable its disabled ships and loot odds, and the more likely raiders guard it. Target lock in hyperspace works within 3 km in clear space, and guards wake at 3 km or when fired on. The beam pulls a ship only within the beam's close radius; off the beam a ship flies as in normal space, with no drift along the beam (owner 2026-12-05). The close radius is a flat 150 m for every drive (owner, later 2026-12-05: "use a flat 150 m instead"); a better drive does not widen it. Disabled ships never sit near the beam: sites lie 3-15 km out, and content validation keeps every site and its entry radius clear of the widest pull (owner 2026-12-05). A blind exit shows the blue vortex opening ahead of the ship and the ship being drawn in, before it drops into normal space (owner 2026-12-05). Plan: `docs/plans/hyperspace-rework-plan.md`.

## 10. Economy, faction relationships, and acquisition

### 10.1 Markets

Core goods: food, medicine, industrial equipment, electronics, tradeable asteroid ores (including rare concentrates/crystals), fuel/drive consumables if enabled, luxury goods, and restricted military cargo. Goods define mass, volume, legal status by authority, perishability only when it adds a useful decision, and demand categories. A port's current government controls inspections and trade restrictions; native species does not automatically identify its current authority.

Finite inventory and transaction price movement prevent infinite fixed-price loops. Jobs pay for distance, capacity, risk, time commitment, and service rather than merely cargo resale. Price rumors have timestamps; inspections and route changes create opportunities without forcing everyone into combat. Repairs, ammunition, crew abstraction, licenses, and insurance provide sinks. Avoid punitive recurring bills while a player is offline.

Server-side transactions validate ownership, location, inventory, capacity, price version, request idempotency key, and expected record version. Execute money and item changes in one transaction. Refitting recomputes derived stats and validates compatibility before commit. Sell value plus salvage reward cannot exceed a trivial exploit's acquisition cost without intentional risk.

### 10.2 Reputation and faction supply

Separate public faction standing, local legal heat, trusted contacts, and hidden patron attention. A good deed can matter without implying allegiance. Helping Narn refugees need not automatically make every Centauri attack the player; hostile changes require explained evidence and configured relationships.

Use six public bands, initially −100..100: hostile, distrusted, neutral, reliable, trusted, commissioned. Exact thresholds and mission unlocks live in configuration. Each major alien faction guarantees a short authored path to an early useful hull and outfit, not only a probabilistic grind. Standing is necessary but not sufficient for restricted military sales: licenses, contact trust, money, and chapter prerequisites can apply.

Human pilots can acquire alien ships through licensed refits or control-interface kits. The cost and handling changes are explicit gameplay adaptations. Do not let physiological cockpit differences silently make a purchased ship unusable. Distinctive faction technology remains valuable; advanced targeting has counters, not invincibility.

**Owner decision, 2026-12-10.** Personal contact confidence can open private work and specific faction endorsements. The [contact relationships and endorsements plan](docs/plans/contact-relationships-and-endorsements.md) defines the bounded rules, authorized dealers, and requirements. A contact vouches for the pilot. Faction standing, existing permits, and purchase requirements still apply. The debrief and Contacts view name what changed and how to act on it.

### 10.3 Required ship presence and acquisition catalog

Identifiers are game labels, not claims that every listed class name originated in screen dialogue. Sources [S10–S18] guide identity; each individual asset still needs its own verified reference packet.

| Faction | Main recognizable designs | Availability and production priority |
|---|---|---|
| Earth | Starfury, Thunderbolt, Olympus, Hyperion, Nova, Omega | Starfury early fighter; Thunderbolt chapter-gated; Olympus later commission; larger ships NPC first |
| Human civilians | Screen-referenced transports, Asimov liner, original light freighter/courier/salvager | Small original hulls purchasable first; liner NPC commerce anchor |
| Centauri | Sentri, Vorchan, Octurion | Sentri faction purchase; Vorchan planned later commission/lease after command gate; Octurion is the single Centauri capital NPC (owner 2026-12-04: the Primus is retired; it had no reference model) |
| Narn | Frazi, G'Quan, screen-referenced freighter | Frazi faction purchase; freighter practical trade path; G'Quan required NPC silhouette and later command candidate |
| Minbari | Nial, Minbari flyer, Sharlin | Flyer and Nial permission-gated acquisition; Sharlin required NPC silhouette, exceptional story command only |
| Drazi | Sky Serpent, Sun-Hawk | Both have faction paths; Sun-Hawk playable later after command-mode gate |
| Rangers/Alliance | White Star | Late chapter story assignment/commission, not a common civilian sale |
| Raiders | Recognizable Raider fighter plus inspired armed transports | Encounter enemies, black-market acquisition with consequences |
| Vorlon | Transport, fighter, major warship/planet-killer silhouette | Story encounters and conditional technology; normal ownership deferred |
| Shadows | Fighter, distinctive battle vessel, planet-killer cloud presentation | Story encounters and conditional technology; normal ownership deferred |

Do not substitute inspired silhouettes for the Starfury, Sentri, Vorchan, Octurion, Frazi, G'Quan, Nial, Sharlin, Sky Serpent, Sun-Hawk, White Star, main Vorlon transport, or main Shadow vessel. Those are the authenticity anchors. Inspired designs fill missing civilian and intermediate progression roles, not the recognizable roster.

Outside human space, ordinary alien traffic weights initially target Centauri 25%, Narn 25%, Minbari 20%, Drazi 20%, other 10% across the accessible campaign—not inside every system. Local faction control and chapter conditions override these global weights; a Minbari home system should look Minbari. These are gameplay targets, not canonical population figures.

### 10.4 Ownership versus command scale

Ownership of fighters and freighters is the first progression layer. Large warship command uses a later assisted helm, turret automation, abstract crew, upkeep during active use, and mission design that supports slow ships. No capital enters the purchasable catalog until it passes a separate handling and co-op-fun gate. Until then it can be an escort target, allied fleet asset, salvage landmark, or opposition. Representation in the game and personal ownership are different commitments.

## 11. Story, procedural content, and shared progress contracts

**Between the Darkness and the Light (owner decision 2026-12-06).** Ivanova explains Sheridan's capture, Clark's ambush and why she is taking the White Stars ahead. She tells the pilot how to mark the hybrids and what to protect when the flagship is hit. Give the hybrid reveal and flagship hit cinematic beats and show White Star losses during the fight. Loyalist ships oppose the surviving White Stars as they withdraw. The Babylon 5 debrief names Commander Ivanova and explains her condition, recaps the losses and Sheridan's rescue on Mars, and reports the rescued telepath's disposition separately. Use the existing Omega geometry for the Shadow hybrid finish and review the material mockup before integration.

**White Star mission departures (owner decision 2026-12-06).** A White Star opens its own jump point when mission orders send it out of a system. This is a hull capability used by the mission engine for the entire campaign, including the President’s farewell escort. A gate transit already in progress continues to completion.

**Endgame debrief (owner decision 2026-12-06).** After Earth is safe, the pilot lands at Babylon 5 to hear what happened on Mars and beyond the pilot's part of the Earth engagement. The debrief explains the telepaths' role, Crosby's warning, the Agamemnon and Apollo, and Marcus saving Ivanova. Remove the new Rusk and Varo filing choice from Endgame. Give the Clean Ledger consequence as a clear update after Mars. Previously recorded testimony outcomes continue to count where later stories refer to them.

**Mokafa food pickup (owner decision 2026-12-06).** When the food for Brown Sector is loaded, show a landing scene at the Mokafa receiving berth. Tell the carrier the crate is aboard and that Babylon 5 security is expecting it at Civilian Arrivals.

**Psi Corps pursuit in 5.1 (owner decision 2026-12-06).** Smuggling the telepath requires a capable late-campaign ship. Psi Corps sends an advanced Lightning fighter flight and a capital ship to intercept the carrier. Plot to the next safe arrival and make breaking contact part of the escape.


**Mission routes (owner decision 2026-12-06).** Set the tracked destination to the next dock, contact, escort, combat area, or other actual task. Normal jumpgate hops can be part of a course without a separate waypoint objective. Use arrival to start encounters and their clocks. Carry essential intermediary dialogue into a departure or arrival scene when a pilot can pass the original system without emerging.

**Shadow Dancing’s Sector 83 routes (owner decision 2026-12-06).** Plot directly from Babylon 5 to the muster or wreck field. Keep the existing cinematic and let the pilot fight the local Shadow battlecrabs. Holding formation requires real combat contribution from an enrolled pilot at the line before the deadline, and the alternative still rescues Third Mercy. Eligible Shadow ships can open their own jump point while withdrawing and remain damageable until they cross it.

**Falling Toward Apotheosis (owner decision 2026-12-06).** Sheridan briefs the evacuation and the patron can give separate orders. Before the Ventari choice, the captain weighs warning the colony and drawing additional looters against leaving berths empty to keep the launch quieter. The planet-killer strike builds to a bright flare, a heavy weapon sound and critical music. The ship then crosses its own vortex at full size.

**Into the Fire at Coriana VI (owner decision 2026-12-13).** The captain joins the fleet to protect White Star 2. Eight Vorlon transports and six fighters approach from one planet-killer. Eight Shadow battlecrabs and six fighters approach from the other. They fight each other until Sheridan detonates the asteroid charges. Both sides then turn on his fleet. Two fighter flights attack White Star 2. Once they have had time to close, one surviving fighter screen can turn on the flagship if few attackers are still pursuing it nearby. Sheridan calls for assistance while damaged and under pursuit. The shared mission pressure trigger counts nearby ships targeting a protected group. It can activate an event above or below an inclusive threshold. The two planet-killers alone are invulnerable to ordinary fire. White Star 2 can take real damage and be disabled, costing the captain the defense. The fleet takes over on failure. Sheridan and Delenn still confront the ancients, and Lorien accompanies them beyond the rim. Hold the camera on the destruction of the Vorlon planet-killer and follow each interceptor through impact.

**Planet-killer flight scale (owner decision 2026-12-07).** Both planet-killers are half their previous size on all axes. The Vorlon hull is about 4 km long and the Shadow hull spans about 2.7 km. Hull geometry, collision shapes, shield envelopes and weapon attachment points use the same scale. A jump point already open keeps the position and aperture saved with it.

**No Surrender, No Retreat (owner decision 2026-12-06).** Ivanova briefs the pilot on Clark's blockade of Proxima III, the attack on refugees and Sheridan's decision to intervene. The pilot flies rear screen with Alpha, then covers a rescue cutter recovering downed pilots from both sides. The fleet arrives in waves, Sheridan offers a stand-down and Heracles opens fire. The battle shows the loss of Pollux and the crippled White Star, followed by the surviving captains' decisions. The pilot determines the rescue outcome and decides how to handle Marrow Point's surrender. The Proxima debrief reports the rescue and carries Ivanova's Voice of the Resistance broadcast.

**Shadow Dancing’s Shadow route (owner decisions 2026-11-29 and 2026-11-30).** Sheridan briefs the player on the Gorash evacuation before Morden privately calls in the compact favour. The captain can object before the case handoff. Gorash is the only required stop on the outbound trip. The escort choice determines who gets the codes. The wing can draw the battlecrab’s fire or stop it with ordinary combat. The field result changes whose escape the captain helps. Sheridan’s canon outcome stays fixed. Effect-free dialogue replies that rejoin the same scene do not consume a patron fork.

**Gorash departure and debrief (owner decision 2026-11-30).** After the case handoff, requesting departure turns the bay’s departure light red and sounds the station alarm while the clamps stay locked. Gorash Control reports an unidentified ship on an attack vector and directs the two ships to separate lanes. The captain’s first-person thoughts establish why there is time to cover only Sorel’s courier or Last Light. The encounter begins on departure, and the unknown contact closes to firing range in roughly fifteen seconds. It opens on Resolute and can then turn on the chosen ship. Ordinary hails report the attack, the switch and the fate of the protected ship while the pilot keeps the helm. The convoy outcome is recorded at Gorash. The next objective plots to Babylon 5, where the captain lands for the debrief, receives the Z’ha’dum news, and settles the chapter.

**Last Light’s withdrawal (owner decision 2026-11-30).** When the captain launches to protect Last Light, the civilian ferry accelerates to its own hull speed and heads for Gorash’s jumpgate. It queues for the vortex and escapes under its own power. Resolute and its fighters defend the convoy against local mission hostiles. The ships launch with the full shield, armor and hull values of their respective fits.

**Recoverable mission cargo (owner approval 2026-12-01).** A mission can put a payload aboard a specific NPC ship and let an enrolled pilot recover it if the ship is disabled and still boardable. Successful boarding transfers a single lot to the acting pilot and plots the delivery route. In Shadow Dancing, Resolute hails the wing when Black Glass loses its drive. Sorel admits the pilot through his hatch, and the pilot carries the case and codes to Morden on Babylon 5. The debrief records the recovery and leaves Sorel’s fate open. The case can be lost with the ship holding it. The intact escort and civilian ferry are separate outcomes.

**Black Glass’s interceptors (owner decision 2026-12-01).** Both Salt Jackals pursuing Black Glass fly with Standard crews.

Detailed content examples appear in Appendix B. This section defines the authoritative rules those examples must obey.

### 11.1 Campaign and personal state

The shared historical phase is the mission graph's `year` (there is no separate chapter or spine record); `character.arcFlags` and `character.allegiance` represent individual progress. Shared civil/patron alignment states change only through approved authored outcomes, separately from personal allegiance. Every active run declares an allowed chapter interval and cutover policy. Main history advances only through the atomic phase-epoch/active-run disposition transaction in Section 38 and an owner-authorized chapter milestone, with online participant readiness and an explicit notice identifying absent players. Readiness never silently converts an absent player into consent. A campaign may wait, or the owner can deliberately advance it and provide catch-up replay. Side work and trade continue while major milestones wait.

The shared run follows `offered → accepted → active → sharedSuccessCommitted → resolved`; each character separately follows `participating → rewardSealed → atDestination → claimed/completed`. Save accepted contracts immediately. Shared success locks rewards; each character must personally land at the exact destination before debrief/loot/story grant. Freight success also requires actual cargo delivery. Event triggers advance validated edges; run/attempt/source contribution keys prevent duplicate completion (Sections 27 and 38).

### 11.2 Eligibility and guest rules

- Before launch, evaluate each participant against chapter, prerequisites, allegiance, homeworld/haven access, mission role and destination. Show `progress-eligible`, `guest`, `replay`, or `incompatible` with a reason.
- Freeze guest/progression class at launch and acquire the personal step/lineage intent in Section 38. Late joiners remain guests. Current typed permissions and historical-sponsor policy are evaluated at claim; a late claim cannot reactivate a departed patron.
- Qualifying players, including story guests, receive independently rolled ordinary gear/hull rewards and base compensation only at their own valid destination landing. Personally story-eligible players also receive completion/unique rewards once; guests never receive skipped prerequisites, faction commissions, patron allegiance or bound story equipment.
- Readiness locks the mission leader's branch proposal; an irreversible late decision requires a disclosed party decision rule and final confirmation from affected eligible players. No guest can choose another player's allegiance.
- Legal heat and witnessed crimes apply to actors, including guests; launch UI explains them. Disallow incompatible allegiance missions or run a clearly labeled replay. Do not temporarily make hostile factions friendly in the shared world without a mission-authored reason.
- Replays use STORY_ARCHIVE with non-exportable reconstructed physical sources; sealed-only recovery uses CLAIM_ARCHIVE without new gameplay/loot. Neither can replay live world side effects (Section 38). Cross-campaign character/item imports are off initially.

### 11.3 Procedural director

Use server-side seeded selection from authored templates, not an LLM deciding mission truth during play. Parameters include system, port, authority, chapter, standing, heat, cargo, party capability, recent encounter families, unresolved NPC threads, and reserved story locations.

The director can generate a genuine distress call, ambush, escort opportunity, inspection, supply shortage, investigation lead, or recurring-client subplot. It does not know a player's private cargo unless the fictional actor has a valid source of that information. Pirates can scan, infer from routes, or act on a leak; avoid omniscient targeting.

Each instantiated event persists its seed, template version, selected parameters, NPC identities, stages, participant eligibility, and outcomes. Reloading does not reroll it. Server snapshots include its current state for late arrivals. A seed alone is insufficient across content updates; persist the realized choices.

Use per-system pressure budgets and per-party repetition cooldowns. Start with at most one major generated encounter affecting a party at a time. Respect reserved volumes, safe approaches, and quiet travel. Difficulty follows advertised route risk and present party capability with bounded adjustments; never conjure enemies to perfectly negate a build. Do not change an already accepted event's difficulty merely because a player disconnects; use clear recovery/retreat rules.

Recurring subplots assemble two to four authored stages with controlled alternatives and persistent NPC memory. Their outcomes may alter local markets, contacts, security, and trust, but cannot kill canonical principals, destroy canonical hubs, or advance the historical chapter (see Section 3.1(2); Section 3.1 also covers participation alongside canon events). Generated work is offered in social areas by named job givers, names its chapter's events, has one order-or-ambition fork and gives capped patron pull (owner, 2026-11-27). No real-time AI service is required for mission availability, dialogue, or completion.

## 12. Landing interfaces and generated illustration contract

Landing opens on the local news edition over the port's arrival artwork. Report the pilot's current campaign, local conditions and accessible neighboring systems. The port directory offers the local social venue, Shipyard, Outfitter, Trading post and Missions according to its service definitions. A venue record defines named residents, topics, original dialogue and an art brief. Babylon 5 uses the Zócalo concourse. Shipyards support retaining purchased ships, switching ships and exchanging hulls. Outfitters sell equipment compatible with the active hull. Trading posts carry common freight and regional specialties, with quantities, local prices and hold space visible. Launch, map and controls remain reachable while docked.

Every port binds a reviewed illustration record containing location, native culture, controlling faction, historical epoch, environment, architectural motifs, palette, weather/time choice, focal landmarks, composition, and reserved UI-safe areas. A port under occupation preserves local cultural identity while showing the occupying authority. Art variants can depict peace, siege, occupation, liberation, and reconstruction where story state warrants them.

Generate images during content production with an image-generation tool when available; review and cache approved outputs. Store prompt, reference provenance, generation/edit lineage, model/version if exposed, image dimensions, and approval. A seed may not be exposed by the tool; do not invent one. Runtime binds approved assets by port and campaign epoch, with a curated fallback image. An optional future server-side generation queue must never block landing and must have cost/rate limits; it is outside the initial release.

Images should evoke original-series CGI establishing shots and set design rather than unrelated photorealistic space concept art. Keep characteristic faction architecture, grounded scale, and consistent planet conditions. Generate multiple candidates, select, revise obvious errors, then review inside the actual UI crop. Final images have responsive derivatives; no text-heavy signs that need to remain readable. Detailed briefs and review gates appear in Appendix A.

## 13. Multiplayer, interest management, and reconnects

**Other pilots are always findable unless hostile (owner decision 2026-11-29, KISS).** Every other human pilot is always shown in green to you unless they are hostile to you (today: an active or offered duel with you). In flight, every friendly pilot in your system has a green bracket with callsign and distance regardless of sensor range, a green off-screen edge arrow and a green radar dot; clicking the marker targets them through the existing target controls. The star chart shows a green callsign chip on each system with pilots (docked at a port, in flight or in hyperspace); clicking it plots a normal route there, with licences and access unchanged. Hostile pilots get only the normal red sensor contact and never appear on the chart. No wing distinction, no form-up autopilot, no roster panel, no hide-me setting. The server sends a small per-recipient roster (hostiles left out; exact positions only within the same system); nothing is saved.

### 13.1 Room identity and scope

Room key: `(campaignId, systemId, phaseId, instanceId)`. Ordinary play uses the current campaign phase and shared system instance, so friends in the same system see one another. A story replay or private mission can create an explicit alternate instance; the UI must say so. The party map can report a friend's system and instance without streaming their ship transform globally.

One process can host many rooms; capacity follows profiling. Empty systems retain durable state and use cheap scheduled market/event updates, not full-rate combat. Redis/presence services become relevant only when multiple server processes require routing; do not introduce distributed infrastructure before the single-host slice is sound.

```mermaid
flowchart TD
    A["Browser clients"] --> B["Campaign routing"]
    B --> C["Epsilon room"]
    B --> D["Sol room"]
    B --> E["Mission replay"]
    C --> F["Persistent campaign state"]
    D --> F
    E --> F
```

### 13.2 Replication policy

| State | Scope / starting frequency | Authority |
|---|---|---|
| Local inputs | Current room, up to fixed input tick | Server validates sequence, ranges, ownership |
| Ship transforms | Relevant same-room entities, target 15–20 Hz | Server snapshots, local prediction/interpolation |
| Weapons, hits, objective changes | Interested participants, event-driven | Server timestamps and unique event IDs |
| Far same-system traffic | Lower-rate coarse contacts until relevant | Server interest policy |
| Party map presence | Party only, on system change plus low-rate heartbeat | Campaign service |
| Credits, cargo, loadouts, story | Owner and authorized services; immediate transaction results | Database transaction |
| Art/model assets | Content manifest/cache, not simulation packets | Versioned content pack |

Filter by system first, then distance, sensors, team permissions, and entity relevance. Hidden cargo, unknown faction attention, and uncloaked enemies beyond detection are not unnecessarily transmitted. A ship cannot fire on an entity it is not receiving merely because of a flawed interest radius; relevant hostile fire extends interest before damage presentation.

Initial targets: 30 Hz simulation, 15–20 Hz movement snapshots, 60 FPS rendering. Interpolation starts around 100 ms and is measured/tuned. Lag compensation must be bounded, e.g. a configurable 150 ms rewind ceiling for eligible hitscan checks; projectiles stay server-simulated. Do not introduce client-declared hits.

### 13.3 Disconnection and durable transactions

Reconnect token resumes the existing character/session, never a second ship. On lost input the ship stops accepting thrust/fire; a server safety controller brakes or retreats under the same limits as other ships. A 60-second initial reclaim window preserves the slot. The ship remains vulnerable; disconnecting is not a combat escape. After timeout it follows a documented AI retreat/docking attempt; persistent combat damage and outcomes remain.

Snapshot active simulation to recoverable checkpoints at a configurable interval (initially 5 seconds). Critical economy/ownership, shared success, sealed loot, personal landing claims, chapter changes and jump commitments persist immediately through the campaign transaction service and outbox in Section 31.4. A server crash can rewind transient movement to a checkpoint; it cannot repeat a credited reward. Keep an operation ledger and unique constraints for claims.

Enforce authenticated campaign membership, schema/range validation, input-rate limits, origin checks as appropriate, scoped reconnect tokens, and server-side ownership checks. Store no secrets or privileged APIs in the client. Use TLS/WSS. Browser tabs may be throttled; the dedicated server continues. A status panel exposes region/ping and connection quality without requiring technical configuration from players.

## 14. Configuration system and extensibility contract

### 14.1 Design principles

Configuration adds content by composing **registered mechanics**. It cannot invent a new physics algorithm, shader behavior, or UI flow through arbitrary strings. A new pulse cannon, missile variant, ship, faction shop, or engine curve needs only data and assets. A genuinely new mechanic requires one reviewed reusable engine extension, schema support, and regression coverage before content workers use it.

Runtime never evaluates JavaScript/Lua from untrusted packs. Conditions and effects use a small validated declarative grammar: `all`, `any`, `not`, `compare`, `hasFlag`, `hasLicense`, `hasCargo`; effects such as `grantCredits`, `transferCargo`, `adjustStanding`, `setFlag`, `spawnEncounter`, `offerMission`, `grantLicense`, and `changeLocalMarket`. Each action declares scope and authorization. World/chapter mutations are unavailable to procedural templates by default; only approved authored milestones may change shared world patron alignment.

Authoring may use inheritance with one parent and explicit array override semantics; the compiler emits flattened immutable documents. Never mutate a shared template when applying instance damage or upgrades. Freeze a compiled content pack per active campaign; updates happen with migration and a save backup, not arbitrary mid-mission hot reload.

### 14.2 Required schema families

| Kind | Required categories |
|---|---|
| Ship hull | ID/version/provenance, faction, role, mass/cargo, mounts/slots, collision, drive envelope, defenses, assets, acquisition |
| Outfit | Kind, mass/volume, slot/bus requirements, effects/components, health/heat, visual asset if visible, restrictions |
| Weapon | Registered primitive, damage type, cadence/charge, power/heat, ammo, projectile/guidance, range/arcs, presentation |
| Ammo | Quantity unit, mass/volume, compatible weapons, price/legal tags, effect/warhead profile |
| Loadout | Hull reference, slot assignments, magazines, weapon groups, initial power preset |
| Faction | Public standing bands, diplomacy, legal rules, traffic profiles, shops, trust/license gates |
| System/route | IDs, schematic map position, ports/anchors, security, encounter slots, route prerequisites/epoch |
| Port | Parent system, culture/authority, services, market/shops, illustration bindings, docking rules |
| Mission/arc | Prerequisites, shared/personal state, exact destination, branches, guest policy, loot budget/depth/difficulty, reward/landing claims, replay semantics |
| Loot/item instance | Template, owner, rarity/power band, affixes, realized RNG/table version, binding/legal tags, claim/source identity |
| Ore/asteroid | Geology, finite reserve, extraction unit/cycle, grade table, mass/volume, market tags, generation/respawn state |
| Boarding/salvage lot | NPC source life ID, reservation, same-system party snapshot, personal bonuses, conserved inventory/hull, beneficial owners |
| Hostility/PvP | Directed declarations, attack-time legal snapshot, self-defense/witness reports, credit escrow and payout identity |
| Event template | Filters/weights/cooldowns, pressure cost, realized parameter schema, stages, allowed scopes |
| Asset manifest | Source/runtime paths, hashes, units/orientation, sockets, LODs, budgets, provenance, review status |

### 14.3 Example ship document

This original tutorial hull demonstrates the contract without inventing a screen-canon ship. Examples are design fixtures, not a complete schema implementation.

```json
{
  "schemaVersion": 1,
  "id": "ship.human.meridian_light_freighter",
  "displayName": "Meridian light freighter",
  "provenance": {"tier": "inspired", "note": "Original civilian tutorial hull"},
  "factionId": "faction.earth",
  "role": "light_freighter",
  "dryMassKg": 60000,
  "cargo": {"maxMassKg": 50000, "maxVolumeM3": 80},
  "hull": {"integrity": 1200, "armorRating": 20},
  "powerBusMaxW": 50000000,
  "driveEnvelopeMaxMps": 1100,
  "slots": [
    {"id": "reactor", "kind": "reactor", "maxSize": 2},
    {"id": "drive", "kind": "drive", "maxSize": 2},
    {"id": "utility_a", "kind": "utility", "maxSize": 1}
  ],
  "mounts": [
    {"id": "nose_a", "socket": "mount_nose_a", "kind": "fixed_weapon", "maxSize": 1},
    {"id": "rack_a", "socket": "mount_rack_a", "kind": "missile_rack", "maxSize": 1}
  ],
  "assetId": "asset.ship.human.meridian",
  "collisionId": "collision.ship.human.meridian",
  "defaultLoadoutId": "loadout.human.meridian_trader",
  "acquisition": {"minimumStanding": 0, "licenseIds": ["license.civilian_pilot"]}
}
```

### 14.4 Example reactor, drive, and loadout

```json
{
  "schemaVersion": 1,
  "id": "outfit.human.fusion_reactor_mk1",
  "kind": "reactor",
  "massKg": 5000,
  "size": 2,
  "outputW": 30000000,
  "essentialReserveW": 5000000,
  "capacitorJ": 40000000,
  "capacitorChargeMaxW": 5000000,
  "capacitorDischargeMaxW": 10000000,
  "thermal": {"heatPerSecond": 4, "maxHeat": 100},
  "assetId": "asset.outfit.human.reactor_mk1"
}
```

```json
{
  "schemaVersion": 1,
  "id": "outfit.human.drive_mk1",
  "kind": "drive",
  "massKg": 5000,
  "size": 2,
  "ratedInputW": 20000000,
  "ratedForwardThrustN": 2000000,
  "reverseThrustFraction": 0.6,
  "lateralThrustFraction": 0.35,
  "supportedSpeedMps": 900,
  "thrustCurve": {"kind": "power", "exponent": 1},
  "speedCurve": {"kind": "power", "exponent": 0.5},
  "angularAccelerationRadS2": 0.8,
  "maxAngularSpeedRadS": 1.2,
  "thermal": {"heatPerSecondAtRated": 10, "maxHeat": 100},
  "assetId": "asset.outfit.human.drive_mk1"
}
```

```json
{
  "schemaVersion": 1,
  "id": "loadout.human.meridian_trader",
  "hullId": "ship.human.meridian_light_freighter",
  "installed": [
    {"slotId": "reactor", "outfitId": "outfit.human.fusion_reactor_mk1"},
    {"slotId": "drive", "outfitId": "outfit.human.drive_mk1"},
    {"slotId": "utility_a", "outfitId": "outfit.human.cargo_scanner"},
    {"mountId": "nose_a", "outfitId": "outfit.human.light_pulse_cannon"}
  ],
  "powerAllocation": {"engines": 0.5, "defenses": 0.2, "weapons": 0.3},
  "weaponGroups": [{"group": 1, "mountIds": ["nose_a"]}],
  "ammo": []
}
```

The loaded 100,000 kg fixture in Section 6 includes equipment and an explicitly chosen cargo payload; it is not the empty mass of this example document. Slot compatibility, combined mass, cooling, and power feasibility are compiled/validated. References such as scanner and light pulse cannon must resolve in the actual content pack before these examples can be used in-game.

### 14.5 Example ammunition weapon

```json
{
  "schemaVersion": 1,
  "id": "weapon.kinetic.light_autocannon",
  "primitive": "burst_projectile",
  "damage": {"type": "kinetic", "perRound": 8},
  "roundsPerSecond": 12,
  "powerJPerRound": 8000,
  "heatPerRound": 1.5,
  "projectile": {"speedMps": 4000, "lifetimeS": 1.5, "collisionRadiusM": 0.08},
  "ammo": {"ammoId": "ammo.kinetic.light_round", "roundsPerShot": 1, "magazineCapacity": 120, "reloadS": 4},
  "spreadDegrees": 0.8,
  "presentationId": "effect.weapon.light_autocannon"
}
```

An external autocannon outfit separately declares its mass, mount size, visual mesh, recoil tolerance, `weaponId`, and acquisition conditions. A missile ammo record can refer to a registered guided-projectile warhead profile; no weapon record can contain executable payload logic. Logical rounds and ammunition counts remain exact even if distant tracers are visually batched.

### 14.6 Validation and authoring acceptance

Compiler rejects duplicate IDs, unresolved references, incompatible slots, missing sockets, nonfinite/negative quantities, invalid curves, graph cycles that cannot terminate, unauthorized effects, absent fallback art, and assets over hard budgets. It checks lore provenance labels and identifies unsupported canonical claims for review rather than pretending to resolve them automatically.

A local content editor previews hull fit, port art crops, standing unlocks, mission graph, and event filters; a debug ship viewer displays sockets, collision proxies, LODs, and weapon arcs. Error messages identify the source file and field. Production hot reload is off; developer hot reload preserves clean baseline state and never mutates saves invisibly.

The no-code content acceptance test is: a Terra worker clones an approved content family, changes valid data/assets to add a new hull, outfit, and missile variant, runs validation, previews it, and demonstrates it in two clients without modifying `packages/sim` or server handlers.

### 14.7 Playable Epsilon content and authoring decisions

Each flyable hull selects its own cockpit profile. Match the canopy to the exterior, the placement of consoles to the ship's job, and the palette to the panel material. Use authored 3D geometry and a locally packaged illustrated surface texture. Draw live instruments separately from the generated artwork. All cockpits display the three actual ramped reactor shares, shield charge with both color and a value, armor condition and hull integrity. A shield emitter is a fitted gameplay adaptation on these two development ships. A hull can have no shield outfit.

Bank (roll) rotates around the forward axis. Q/E bank left/right while the arrow keys control pitch and yaw. Ship-relative thrust and both cameras follow the bank. A gamepad can combine stick steering and bank. Loss of focus or controller disconnect releases its controls. In flight, each press of 1, 2 or 3 transfers up to ten percentage points of distributable reactor power to engines, shields or weapons respectively. The two other systems give up equal shares until one reaches zero. Rapid taps accumulate and the existing reactor ramp moves toward the new split. Pressing the physical key left of 1, with or without Shift, sets each channel to one third using the same ramp. Power settings 5–8 select balanced, engines, defenses and weapons in that order.

The Epsilon equipment catalog is in `packages/sim/flight-equipment.json`. Hulls specify their cockpit, drive, structural defenses, cargo crates, outfit mass and volume limits, and individually typed mounts. Outfits consume capacity and require a compatible mount type and size. Loaded ammunition also consumes mass and volume. A fitted ship resolves its movement and fire behavior from these records. The Meridian's default primary is a low-powered thermal pulse laser: each flash resolves a short beam from its mount. An escort pulse cannon launches discrete bolts with travel time. A particle lance shares the beam primitive with a different damage response and power cost. Guided rounds use their launcher, magazine, acquisition cone, turn rate and minimum arming range.

Weapon records give damage, radius, cadence, power cost, maximum range, full-damage distance and damage at maximum range. Traveling shots also define speed. A damage type defines separate responses for the shield, armor and hull. Faction identity should change how a pilot fights: consider a quick Centauri attack window, a heavy Narn shot that punishes a missed pass, a precise Minbari beam, or a Drazi close-range volley. These are adaptation briefs under §3 and Appendix D2. The Epsilon prices, shield kits, training ordnance and armament names are local game content.

The Epsilon port directory is `content/systems/epsilon-ports.json`. A port belongs to a system and identifies its body or station, approach and amenities. Dispatch, market, named bar and hangar are independent service entries. Service availability and prices apply on the server at the pilot's own berth. Babylon 5 offers all four. Weather station Kilo is an original temporary sounding platform on Epsilon III with automated stores and a telemetry terminal. Cargo and the sounding assignment travel with the individual pilot. This sortie's local accounts and jobs last for the host session. The campaign ledger and chapter gates in §38 still govern durable campaign content.

## 15. Asset production and original-CGI visual direction

Appendix A is the detailed art production contract. Treat it as required work, not optional polish. Its provisional budgets must be reconciled against the scene budgets in Section 16 before a production batch starts.

Dedicated workstreams:

| Stream | Owner task type | Deliverables | Prerequisite |
|---|---|---|---|
| Reference/canon | Terra research packet; coordinator resolves conflicts | Verified angles, design version, scale choice, source tier | Roster priority and style brief |
| Ship geometry | Terra plus available DCC tools | Editable source, reproducible export, LODs, socket draft | Reference/silhouette acceptance |
| UV/textures/materials | Terra plus available DCC/image tools | UVs, base color/normal/roughness/emissive, faction palette | Geometry/UV layout freeze and approved material sample |
| Weapons/outfits | Terra bounded family tasks | Visible meshes, missiles, icons, internal item plates, effect bindings | Mount/weapon contracts and scale fixtures |
| Port illustration | Image tool operated through reviewed briefs | AI-generated scene candidates, revisions, UI-safe derivatives | Location/culture/authority/epoch contract |
| Integration/effects | Terra implementation tasks | GLB import, socket binding, engine effects, weapons presentation | Asset and content validation |
| Art review | Separate reviewer; coordinator acceptance | Reference contact sheets, scored findings, accepted revisions | In-engine captures and performance report |

The visual goal is the original television CGI's readable faction silhouettes, bold painted surface patterns, restrained geometric detail, directional lighting, and distinctive beam/pulse colors. Do not replace it with generic black industrial ships or uniformly glossy modern PBR. Modern resolution, antialiasing, and stable lighting improve readability without changing the identity. Production-artist interviews are useful direction for silhouette, detail restraint, and surface treatment [S06–S07].

Every main ship passes at least two distinct reviews: first silhouette/proportion, then textured in-engine presentation. Failed reviews trigger focused revisions. Budget normally two to four cycles; repeated failures escalate the brief or tooling choice rather than endlessly regenerating. A concept image is not a 3D model. A turntable render is not proof that collision, sockets, or LODs function.

Generating all ships or port illustrations is outside this design deliverable. Future implementation tasks must use an image-generation tool for requested image creation/editing when available and an actual DCC/export workflow for meshes. If no suitable 3D tool exists, report the specific missing capability and retain labeled blockouts; do not claim finished assets.

### 15.1 Sound sample licence policy (owner decision, 2026-11-26)

Third-party sound samples are allowed only under CC0 or CC-BY (Creative Commons Attribution 3.0 or 4.0). Every CC-BY sample requires its author to be listed in an in-game credits file, so the credits file must be written before any CC-BY sample ships. Nothing else is accepted: no NonCommercial, NoDerivatives or ShareAlike licences, no unclear licences, and no ripped TV or film audio. Sources with their own licence (Pixabay, Mixkit, Sonniss GDC bundles) are used only after a separate owner decision. Files are downloaded only after the owner approves them from the shortlist in `docs/reviews/sound-shortlist-20261126.md`. Each shipped sound is recorded with its source URL, author, licence and download date.

### 15.2 Propulsion and weapon voices (owner decision, 2026-11-27)

Sustained acceleration changes the engine loop’s pitch, gain and filter without triggering a hull creak.

Engine sound follows the ship's propulsion technology, then its size. Advanced-tech drives (Minbari including the White Star, Nial and Flyer, Vorlon, Shadow) use the sci-fi hum loop (`engine.loop`). Every ship with an exhaust (Earth Alliance, human civilian such as the Meridian, Narn, Centauri, Drazi, raiders) uses a rocket thrust that scales with the hull's dry mass: `engine.rocket.light` (under 90 t, higher and lighter), `.medium` (under 145 t) and `.heavy` (deep and weighty), built from the CC0 rocket thrust and freighter bass clips plus a synthesised low rumble. The rule lives in `engineVoiceFor` in `apps/client/audio-mix.mjs`; every engine voice keeps the engine category target. The Narn guns (Frazi and Sentri particle guns, the Quarry) use a heavy pulse voice (`fire.narn`) with a deep body and little sweep. The White Star fusion emitter (`rangerFusion`) fires one short, deep pulse per volley (`fire.fusion`). Both keep their weapon category level.

### 15.3 Adaptive music score (owner request, 2026-12-05)

**Soundtrack selection (owner decision, 2026-12-12).** For the owner's game, Cinematic defaults to edited passages from the supplied musicexamples.m4a. Original retains the score and rotation described below. Settings remembers this choice per browser and applies it in flight. Both use the same Music slider. When a Cinematic track cannot load, Original covers that mood. This recording exception does not establish public distribution rights.

**Flight music rotation (owner request, 2026-12-12).** Peaceful flight alternates the local theme with two original instrumentals, Veil and Horizon. A new culture opens with its own theme. Battle cycles through the original battle cue, Fleet and Attack. A committed return to a mood or a completed loop advances the selection. Changes of intensity stay within the current piece. Quiet music remembers interrupted phrases for this session only. The episode and battle references guide pacing, instrumentation and contrast under section 15.1.

The game gets an original, instrumental, adaptive score in the spirit of the series' synthesizer-orchestra sound. It is "alien classical": classical forms on race-coloured instruments and scales. Moods: quiet space (per race colour), station, hyperspace, tension, battle (three intensities), critical mission set pieces (with a countdown version), title, and stingers. Cues are score data played by a client sequencer on synthesized instruments; they change on bar lines as the game state changes. A mission node may tag its mood (`music`). No series melody, progression or audio is used (15.1). Music has its own volume slider and ducks under comms. The plan is `docs/plans/music-score-plan.md`; the owner approved the CC0 sampled orchestral layer (VSCO 2 Community Edition by Versilian Studios, 2026-12-05) and asked for the version where the recordings lead: wherever a recording covers a note it plays alone, and the synthesised voices remain for the textures with no recording and as the fallback. The kit ships in `apps/client/assets/music-kit/` (207 WAVs, about 28 MB, with its provenance and the CC0 licence text), loads after the first gesture, and is credited in Settings. **Recorded instruments, minimal synth (owner 2026-12-05).** Synth parts made the score sound amateur, so every cue gives each role to a recorded instrument from the kit (sustained or tremolo strings for pads, real horns and trombones, timpani and taiko for drive, woodblock or snare for clocks) or leaves it silent; synthesised voices play only as the fallback while the kit loads. Hyperspace alone may keep a faint synthetic drone. Critical keeps its fast, dramatic string writing (128 BPM, countdown 140), which the owner liked.

Critical gate arrivals use the first brass entrance as their downbeat, with a 50 ms scheduling lead and a 3 dB lift for the shot. Hails still lower the score. In 3.1 all six destroyers can engage the pilot, and the White Star arrives at Babylon 5’s bow with six Minbari cruisers.

During a cinematic, the score normally follows the beat the client is presenting. A critical gate-arrival beat in Sanctuary keeps its cue through the open-channel exchange, including when the pilot returns to the flight camera. Ordinary flight controls leave the close-up running. Escape deliberately dismisses the shot. At the end of the exchange the threat score can take over, with up to eight seconds of grace before quiet music can return.

In Sanctuary, Vettari demands surrender before either Centauri formation attacks. When Sheridan finishes refusing, the Octurion opens fire from its gate post on the same simulation tick that its fighters break formation. The G’Quan holds on the Epsilon III side of the station’s firing line, returns fire with its guns and waits for the Octurion’s destruction before attempting a jump. The scouts eventually find it even if the pilot waits at Babylon 5. A pilot who only watches or follows should see it destroyed by combat on either fork. A solo pilot who intercepts the attacking fighters should be able to save it.

## 16. Performance, loading, and browser support

All budgets are initial acceptance targets and must be profiled in the actual game. WebGPU does not guarantee a speedup, a particular GPU, or hardware acceleration on every system. Detect unavailable/failed graphics initialization and show actionable status; never silently claim high performance while using a software renderer.

| Scenario | Initial target |
|---|---|
| Baseline desktop | 1080p medium, p95 frame time ≤16.7 ms in slice encounter on a documented midrange device |
| Reduced tier | 720p low, p95 frame time ≤33.3 ms on a documented integrated-GPU device |
| Slice encounter | Four player ships, roughly 12 nearby combat NPCs, one station/capital landmark, bounded projectile/effect load |
| High tier | Eight players and larger battles only after separate benchmark gate |
| CPU server tick | p95 <20 ms and p99 <30 ms at 30 Hz in accepted four-player scenario |
| Baseline visible geometry | Target ≤1.5 million visible triangles after LOD, excluding optional high tier |
| Draw calls | Initial target ≤250 at medium; consolidate material variants and effects. Ships (owner 2026-12-04): automatic distance LOD for every hull (full model near, a generated two-draw-call model in the middle, the HUD marker far, switched by screen coverage), then instancing for repeated hulls; a per-hull texture atlas only if close ships still dominate. Plan: `docs/plans/ship-render-performance-plan.md`. |
| Runtime texture residency | Initial medium target ≤512 MiB for the active scene; lower tier substantially less |
| Initial playable payload | Target ≤25 MB compressed core/tutorial download; stream further content |
| Network | Initial average target ≤60 KB/s downstream/player in slice; burst budget measured separately |
| Asset loading | Render fallback silhouettes, progress, cancellation, retry; never freeze authoritative simulation |

Measure CPU/GPU frame time, p95/p99, draw calls, visible triangles, texture residency estimates, input-to-feedback latency, tick duration, bandwidth, reconnect reliability, and load failures. Record browser, OS, GPU, resolution, quality, dependency versions, and scenario seed. Current stable desktop Chrome is the primary acceptance browser on the Windows/macOS/Linux hardware matrix in Section 30; Edge/Firefox/Safari are secondary checks. WebGPU availability is detected, not assumed, and failed initialization recreates a fresh WebGL 2 renderer. WebGL 2 remains a supported path. Mobile is not a release requirement.

Use LOD, culling, instanced/reused materials, compressed textures, bounded particle pools, audio voice limits, and pooled projectiles. KTX2 support is documented by Babylon.js [S04]. Effects may simplify at low settings, but threat telegraphs and gameplay collision remain consistent. Context loss/device reset must either restore presentation or reconnect cleanly without duplicate ownership.

Keep writing campaign diagnostics when the active log reaches its limit. Rotate the active log, retain one previous segment, and read both segments when reporting campaign diagnostics. During flight profiling, measure reinforcement arrival and planetary eclipse transitions separately from steady flight.

Live and replay rooms advance simulation ticks and delayed room events using monotonic elapsed time. Campaign timestamps and log entries use wall time. Diagnostics record both long tick callbacks and long waits between callbacks.

## 17. NPC behavior, encounter fairness, and audio

**Civilian escort duty (owner playtest, 2026-12-18).** State the destination, fee and responsibility before acceptance. A clinic ship meets an actual receiving shuttle. A diplomatic courier meets its relief escort near the outbound gate. Completion requires an observable transfer or confirmed departure. Pay the agreed fee once on completion, split among eligible escorts. Keep any onward delivery a separate voluntary commitment. Existing accepted journeys keep their original terms.

**Epsilon civilian traffic and security (2026-12-17).** Keep Babylon 5 neutral. On an eligible gate arrival or actual station departure, aim for 35% civilian assistance, 15% customs, 15% local security, 10% commercial or diplomatic work and 25% quiet visits. Avoid repeating recent families when alternatives exist. Give a real launch a fresh roll, even after a recent incident. Keep story, replay, safe approach and ship budget checks. Bystanders can fly past safely. A local pursuit never changes diplomatic relations between ordinary patrols.

**Situation Reports and intercepts.** Let the full list scroll with the star chart’s details panel. Show public civilian requests, active fighting, recent reports and forecasts separately. Hide countdowns. Offer Plot intercept for reachable pending battles. Hold one shared opportunity while a responding pilot makes progress through normal space and hyperspace. Manual takeover, cancellation, inactivity, departure from the session and a finite overall limit release it. The first pilot to arrive starts a shared assembly phase of up to 20 seconds. Attacking opens hostilities immediately. Never pause a fight already in progress for a later arrival. Marking a local civilian call uses the existing waypoint and can extend an eligible noncombat call once.

**Front-line formations.** On eligible active war fronts, target a mix of patrols (30%), tactical engagements (35%), fleet actions (25%) and major operations (10%). Plan 2–4, 5–7 and 8–12 participants for the first three sizes. Convoy survival or loss of the flagship can decide a local engagement. Count inbound ships against capacity, delay reinforcements until there is room and keep existing traffic in flight.

**Major operations.** Aim for 16–24 simultaneous combatants during the peak of an exceptional wartime engagement. Use capital ships supported by escorts and fighters, with reinforcements arriving in stages through jump points. Reserve room by delaying new civilian arrivals and allow bounded extra capacity for the operation only. Aim for two to four minutes of fighting. An early decisive blow can end a battle before all reserves arrive. Preserve ordinary damage, player intervention and the safety of bystanders.

**Flight radio.** Route battle traffic reaches flying pilots throughout the same system once combat is live. Listening never starts a pending encounter, counts as participation or grants targeting information beyond the normal locator. Crews react to events they can observe. Keep calls about a specific pilot local and relevant to their conduct and standing. Leave gaps between messages and avoid recent repeats. Do not replay earlier events for late arrivals.

Use one upper-center transmission card for incoming flight traffic, including replies, rescue and warrant calls, mission dialogue and decisions, trade invitations and duels. Keep the contact picker for initiating calls and the log for history. Give decisions and personal calls priority over ambient traffic. Provide Full, Reduced and Off settings for battle chatter without muting direct or mission calls. Keep dialogue text-only with brief nonverbal cues. See [deferred speech options](docs/plans/radio-speech.md).

Show year-appropriate portraits for identified speakers. Give Traffic Control a consistent local callsign and a controller appropriate to the region. Use a channel insignia when the speaker is unknown. Keep generic announcements independent of named story officers.

For ambient route engagements, aim for 50% of centers within 10 km, 35% at 10–20 km and 15% at 20–30 km from the system center. Keep Epsilon incidents at least 4 km out. Safe placement takes priority. Traffic Control gives pilots a bearing they can recover through Locate battle in Comms. Allow a finite approach for distant reports, shared by pilots in the system. Start the ordinary combat clock on contact. Preserve scripted engagements and occupation raids.

Active regional battle routes reserve room for the smallest viable formations, including the cargo vessel and escort on convoy routes. Count ships already inbound against the same local limit. Existing visible traffic finishes its leg. Larger convoys can use reserved capacity after 75 seconds of opportunity if no reported clash needs it. A reservation never raises the ship limit.

In 2261 after the Ancients depart, eligible League routes alternate counterpiracy with unidentified attacks on relief shipping and Ranger interceptions. The first encounter varies by simulation seed. Subsequent encounters rotate from the saved battle row. Local patrols engage only the incident participants. Epsilon remains neutral.

Smuggling convoys stay on course around passing pilots. Threatened freighters escape toward a gate while their escorts defend the convoy against attack or interception. Pirates remain hostile on sight.

Situation Reports distinguish a reported contact from a fight already underway. Eligible offscreen route battles allow two to three minutes for the first pilot to arrive and then play for their normal duration. Later arrivals join the same battle.

**Station departures (owner decision 2026-12-16).** A real launch from an eligible station gives the crew one fresh chance for an optional encounter on clearing the protected approach, including after redocking. Favor passenger recovery, cargo and customs incidents alongside campaign battles. Preserve existing engagements and local mission protections. No additional personal attack comes from this roll.

**Regional engagements (owner decision 2026-12-16).** The campaign year, resolved story milestones and local theatre determine which forces can meet. A conflict between two wings never declares a galaxy-wide war. Fronts, borders, frontiers, trade lanes and secure core routes target 80%, 62%, 40%, 20% and 8% on an eligible crossing. Existing incidents, personal raids, story protection and local ship budgets can reduce realized rates. Timers keep distant engagements abstract until a pilot arrives. The chart distinguishes active engagements, recent reports and regional risk. The next hyperspace exit uses the same information and remains optional. Witnessed civilian losses can create finite salvage or passenger rescue opportunities. Passenger recovery requires a close approach, free space and delivery for payment. Passive observation earns no standing.

**Occupied Narn systems (owner decision 2026-11-29).** The live occupation replaces Narn navy patrols with Centauri patrols while civilian traffic continues. The star chart uses the active occupation to show faction presence and control. In 2261 it shows restored Narn control even when the campaign retains the surrender record. When the system has room, a Narn Dag’Kar occasionally attacks a Centauri patrol group with long-range Anvil missiles. Some raids add a G’Quan and two Frazi already flying as its escort. The reinforced wing fires one Anvil and provides cover fire before breaking off as a group. Survivors fly to the gate and jump out through the regular withdrawal sequence.

Initial AI roles: trader, miner, escort, raider, patrol, witness/reporter, fleeing civilian, rescuer, missile, and capital support. Patrols/nearby allies may engage an identified unilateral player aggressor using Section 34 detection/legal state. Use server-owned state machines/utility decisions at lower decision frequency than physics. Shared steering primitives handle intercept, evade, formation, orbit/strafe, brake, and gate approach. NPCs obey thrust, power, ammo, sensors, and damage; exceptions such as ancient technology are explicit content abilities with readable limits.

Raiders choose surrender demands, cargo theft, pursuit, or withdrawal based on goal and risk. Patrols inspect and escalate rather than instantly kill a neutral captain. Allies avoid treating every accidental graze as deliberate betrayal; friendly-fire policy distinguishes repeated aggression. Retreat routes must exist unless a mission explicitly warns of a trap.

Audio expresses reactor strain, shield/defense impacts, distinct faction weapons, engine effort, lock warnings, hull stress, docking ambience, and jump events. Spatial audio communicates threats off-screen; subtitles/caption cues cover important radio traffic. Commission or create original music/sounds consistent with the mood; do not assume source television audio is an available licensed asset. Music transitions follow tension and faction context rather than restart on every target acquisition.

## 18. Failure, recovery, saves, and support tools

Active engine plumes burn ships crossing their exhaust. Burning wreckage poses a temporary thermal hazard around its visible fireballs. Damage scales with exposure and ends when the flames expire.

Ship destruction normally ejects/rescues the pilot, consumes an insurance deductible, loses some cargo, and can create a salvage/recovery task. Provide a basic insured replacement sufficient to resume earning. Story-critical items have recovery paths. The default campaign does not permanently delete a character. Hardcore rules, if added, are explicit campaign settings.

In the playable sortie, destruction charges 10% of available credits, rounded down, while protecting 24 credits for a repair. A sanctioned duel covers recovery through its existing 10% winner’s payment and charges zero additional insurance. After the blast, the pilot sees the actual deductible and remaining balance. Recovery holds until the pilot confirms the local-port respawn by keyboard or mouse. A pilot resuming a recovery begun on an older build sees the zero credits that build charged.

Confirmation recovers the pilot docked at a surviving, accessible local berth when one exists, clearing stale helm and interaction input before normal departure becomes available. The existing restoration and deductible apply once. A system with no usable berth instead offers a truthfully labeled return to flight. The authoritative destination is derived again at confirmation; no client-supplied berth or extra claim, passenger or salvage payout is accepted. A genuine recovered berth can satisfy a plain docking report, while destroyed-generation mission cargo cannot become a successful delivery.

Viewing the receipt again or confirming recovery must never collect the deductible a second time.

**Death report (owner request, 2026-11-26).** A pilot who is disabled or destroyed must be able to see what did it. The simulation keeps a short record on the pilot of incoming damage (the last 8 hits within 10 seconds): time, source kind (weapon, missile, beam, ship blast, collision, hazard, other), the attacker and its hull type, the weapon, damage by layer (shield, armor, hull) and whether the hit disabled or destroyed the ship. A sustained beam or burst from one source is one entry. The record is written where damage is applied, cleared on respawn and on repair, and sent to the owning client only while the ship is disabled or wrecked. The client shows a compact "What hit you" panel: the last five hits newest first, the damage taken in the last 5 seconds and how many sources dealt it. It floats over the flight view, moves into the recovery dialog when that opens, can be dismissed, and never covers the respawn control.

**Collision warning (owner request, 2026-12-19).** The HUD warns a pilot who is about to hit something hard enough to take damage. It shows the time to impact (or the gap, at low speed), the side it comes from and the brake key, in amber and then in red for the last moments, with one tone for each. It uses the collision step's own hit boxes and impact curve, so it never warns about a harmless touch, such as docking or a slow boarding approach. It only informs: it never steers or brakes the ship.

Abandoning a mission shows cost, standing, cargo, and deadline consequences before confirmation. No punitive real-world deadlines while a campaign is inactive. Accepted encounter timers advance only under their declared active rules. Running a dedicated server does not automatically make every plot clock real-time.

Support tools: campaign backup/restore, seed replay, room inspection, mission stage trace, content validation report, safe admin recovery for stuck ships, and an audit trail for credit/item adjustments. Production admin tools require authorization and never ship privileged credentials in the client. Save migrations are versioned and tested against golden fixtures; one migration owner controls persistence contract changes.

**Save compatibility policy (owner decision, 2026-11-26).** The owner said: "I'm ok with blowing away save data let's prioritize making the game better vs saves compatible." Improving the game takes priority over keeping old saves loadable, so the earlier practice of migrating every older record no longer applies where it would block a change. The approved plan that follows from it is: (1) grant the service fits from the matching credential permits (the haven permit gives the mage fit, the Vorlon compact the Vorlon fit, the Shadow compact the Shadow fit); (2) add a repeatable supply contract; (3) delete the hidden legacy offer desks, bump the save format version, and make the server refuse an older save with a clear message instead of migrating it; (4) purge the save-compatibility shims; and (5) as a later phase, move the year and chapter tracking into the mission system and delete the old chapter, journal and wing tracker. Steps 1 to 5 are done: the mission system owns year and campaign progress and the old chapter, spine, journal rows and wing tracker are gone (save format 3). Routine setup, tests and reviews still never reset or edit a campaign save; only the version bump in step 3 may refuse old data. Wherever this specification asks for compatibility with older saves, it is superseded by this policy once step 3 lands. See `docs/reviews/legacy-desks-audit-20261126.md` for the audit behind the plan.

## 19. Orchestration: large-model coordinator and GPT 6.1 Terra workers

### 19.1 Role separation

Use the strongest available high-capability model as **coordinator/architect**. It owns cross-system decisions, interfaces, risk resolution, integration, final design review, and player-facing acceptance. GPT 6.1 Terra owns bounded tasks with enough supplied context to avoid rediscovering the architecture. Model choice is a routing policy; do not assume unexposed models or capabilities exist.

The coordinator must not delegate an ambiguous instruction such as “build the multiplayer game” or “make all B5 ships.” It must create small tasks such as “implement power allocation against contract v1 with these five fixtures” or “revise Sentri nose-to-wing proportions using these references, without changing sockets.” Tool availability, not model intelligence alone, determines whether a worker can produce a mesh or image.

### 19.2 Order of parallelization

**W0: Sequential architecture freeze.** Coordinator records ADRs for room identity, simulation units/handedness, input/state protocol, content IDs/schemas, power/drive equations and tick arbitration, authoritative combat/collision order, mission decisions/reward keys, journal/transfer recovery, save ownership, art budgets, and mount/socket conventions. Produce an approved contract bundle and representative fixtures. Research/reference gathering may run in parallel, but dependent implementation does not begin before the contracts it consumes are accepted.

**W1: Parallel foundation lanes.** After W0, run four independent lanes: flight/power simulation; server/auth/persistence skeleton; renderer/HUD shell with fixtures; content compiler/asset viewer. In parallel with those lanes, reference artists develop blockout packets for the first ship batch. Keep shared contract files coordinator-owned.

**G1 integration gate:** two clients fly one authoritative configuration-driven ship in one room, power changes affect flight, cockpit/chase switching works, and a placeholder weapon fires without duplicate ammo. No broad content production yet.

**W2: Parallel end-to-end gameplay.** With G1 passed, build trading/refit transactions; mission/guest eligibility; docking/port art binding; jump transfer; and first event director templates. Art lanes produce the tutorial hull, Starfury, and the four alien fighter blockouts. Model and texture work on the same asset are sequential around topology/UV gates, while different accepted assets proceed in parallel.

**G2 vertical-slice gate:** four players complete trade → jump → shared encounter → authored mission → reward → refit → reconnect across three systems. Include an actual textured ship and approved port illustration to validate the intended look. Gate on playability and correctness, not menu count.

**W3: Parallel faction/content batches.** Only after schemas and slice behavior stabilize, run separate Centauri, Narn, Minbari, and Drazi acquisition/content lanes. Each produces one usable unlock chain, fighter, outfits, port art, and encounter family against fixed contracts. Ship geometry, material, weapons/outfits, and review streams use bounded batches. Complete one alien faction through purchase and flight before launching all four at full asset fidelity.

**G3 identity and progression gate:** all four factions offer achievable ship/outfit paths; players recognize their silhouettes and differences; no faction is an unconditional upgrade; trading and noncombat progress remain viable.

**W4: First-release patron/technomage arcs, then later story acts and capital production.** Parallelize the required first-release Vorlon, Shadow and technomage arcs after loot/access/world contracts are proven; both patron arcs and the haven must pass M4. Later acts/NPC capital expansion follow approved timeline and state rules. Freeze chapter-wide world changes before making missions that depend on them. Commandable capitals require a new handling gate; their art can appear earlier as NPCs.

**W5: Stabilization and review.** Run performance, save/recovery, art, narrative consistency, and playtest reviews in parallel against one frozen candidate. Fix blockers serially under integration ownership; repeat only affected checks plus the end-to-end smoke test.

```mermaid
flowchart TD
    A["W0 approved contracts"] --> B["Simulation and server"]
    A --> C["Renderer and content tools"]
    A --> D["References and blockouts"]
    B --> E["G1 shared flight"]
    C --> E
    E --> F["W2 complete gameplay loop"]
    D --> F
    F --> G["G2 playable slice"]
    G --> H["W3 faction batches"]
    H --> I["G3 progression and identity"]
    I --> J["W4 story and fleet expansion"]
    J --> K["W5 release reviews"]
```

The critical path is **contracts → shared flight/power → full mission/trade/jump loop → fun gate → content expansion**. Asset reference and blockout work can hide latency along that path. Final textures should not be mass-produced before the material pipeline and in-engine reference lighting are approved.

### 19.3 Task packet contract

Every delegated task supplies the following record. Do not substitute an open-ended chat history for the inputs.

```yaml
task_id: SIM-POWER-01
role: gpt-6.1-terra
goal: Implement allocation, capacitor flow, and drive-derived stats
depends_on: [ADR-POWER-v1, CONTRACT-SIM-v1]
inputs:
  - docs/contracts/power-v1.md
  - packages/test-fixtures/power-cases.json
allowed_paths:
  - packages/sim/power/**
  - packages/sim/power.test.ts
forbidden_changes:
  - shared protocol, content IDs, persistence schema, renderer
deliverables:
  - implementation and meaningful conservation/edge-case tests
  - concise handoff with assumptions and unresolved issues
acceptance:
  - all allocation shares normalize or reject invalid input
  - capacitor energy never exceeds limits or becomes negative
  - loaded-mass and drive-saturation fixtures match contract
reviewer: coordinator
stop_conditions:
  - contract contradiction or required unregistered mechanic
```

Design tickets use the same fields with a Markdown design section as deliverable. Asset tickets additionally include reference packet/version, exact hull/variant, source-tier limits, silhouette measurements, socket map, triangle/material/texture budgets, required views, and reviewer feedback from the previous pass.

### 19.4 Integration and concurrency rules

- Start with at most four implementation workers plus one integration/review worker. Increase only when interfaces and review capacity support it; seven available slots is not a reason to create seven conflicting edits.
- One worker owns each file/directory. Use isolated branches/worktrees when operating in a repository. Shared schema/protocol/save migrations and lockfiles have a single owner.
- Workers may propose interface changes in a handoff; only the coordinator accepts/version-bumps them and reissues dependent tasks. Do not let two workers invent incompatible ship schemas.
- Merge in dependency order. Each handoff includes changed files, exact checks run, sample content IDs, preview captures for visual changes, known limitations, and any source/provenance additions.
- Reference gathering may parallelize by faction. A single art director resolves conflicting scale, era, or palette before mesh production.
- Review capacity is scheduled work. No batch of twenty unchecked models may outrun review. Work-in-progress cap starts at three unaccepted ships per asset lane.
- Workers cannot self-approve their own asset or economic correctness. The coordinator validates integration and closes tickets.

### 19.5 Initial precise Terra work queue

| Task | Deliverable | Dependencies | Acceptance |
|---|---|---|---|
| CONTRACT-01 | Typed input/state/content identity contracts and fixtures | W0 decisions | Versioned schemas and example packets validate |
| SIM-FLIGHT-01 | Fixed-step thrust/rotation/governor module | CONTRACT-01 | Drift, braking, mass and speed-envelope fixtures |
| SIM-POWER-01 | Allocation/capacitor/heat module | Power ADR | Conservation, saturation, damage, ramp checks |
| SIM-WEAPON-AMMO-01 | Energy/ammo firing, swept hits, server event IDs, client effect confirmation | Combat/input/power/collision contracts | Repeated fire and delayed input cannot duplicate damage or ammo |
| SAVE-JOURNAL-01 | Durable tick journal, checkpoints, ownership generation, reward replay | Save/transaction contracts | Enumerated crash-point recovery preserves spent inventory and unique ships |
| NET-ROOM-01 | One authoritative room and reconciliation | CONTRACT-01, simulation fixture | Two browsers match server under latency |
| DATA-VALIDATE-01 | Content registry/compiler errors | Schema ADR | Invalid pack cases rejected with useful locations |
| VIEW-SHIP-01 | Ship/socket/LOD/collision inspector | Asset contract | Missing mounts visible; GLB fixture loads on both backends |
| UI-POWER-01 | Readable three-channel panel/presets | Power/state contracts | Actual vs allocated power and shieldless label shown |
| TX-TRADE-01 | Buy/sell/refit transaction service | Persistence/ownership contract | Double-submit cannot duplicate money or cargo |
| QUEST-COOP-01 | Mission eligibility/reward ledger | Mission/save contract | Eligible/guest/replay outcomes verified |
| NET-JUMP-01 | Single-owner cross-room transfer | Room + persistence contracts | Crash/retry creates no duplicate ship |
| EVENT-DISTRESS-01 | One seeded distress template | Mission + director contract | Persisted realization survives reconnect |
| ART-STARFURY-REF | Reference packet and measurements | Roster/style bible | Variant and source confidence reviewed |
| ART-STARFURY-GEO | Blockout/mesh/LOD/socket draft | Accepted reference packet | Silhouette review passes before textures |
| ART-STARFURY-MAT | UV/material/texture pass | Accepted geometry + material sample | In-engine comparison and budgets pass |
| ART-WEAPON-PULSE | One compatible weapon family | Mount + weapon contracts | Firing origin, arcs, effect and icon consistent |
| ART-PORT-B5 | Three candidate illustrations, then reviewed revision | Approved B5 composition brief | Recognizable port, UI-safe crop, no invented readable text |
| QA-SLICE-01 | Four-player recovery and fun report | G2 candidate | Named blockers and observed play evidence |

The coordinator should batch similar tasks only after a single representative item passes. Terra receives just the relevant contract sections and assets, not an instruction to reinterpret the full design.

## 20. Implementation milestones and exit criteria

| Milestone | Must work | Must not be claimed yet |
|---|---|---|
| M0 contracts | Schemas/ADRs, source/provenance plan, fixture arithmetic | Finished game or asset production |
| M1 shared flight | GPU browser scene, two pilots, momentum, power, one weapon | Trading/story depth |
| M2 vertical slice | Three systems, four pilots, docking/trade/refit, mission/guest, generated subplot, jump/reconnect, representative final art | Full ship roster or campaign |
| M3 faction identity | Four acquisition arcs, acquirable alien fighters, themed ports/outfits, balancing | Commandable fleet capitals |
| M4 first campaign release | Forty systems, 38 authored units including both ancient service arcs and technomages/haven, ordinary random loot, mining, boarding, trade/gifts and law-aware PvP | Full early-2261 finale and 2262 aftermath |
| M5 later acts | Remaining war/occupation acts, main alignment finale, 2262 aftermath and optional capital command | Endless procedural narrative quality or automatic ownership of ancient fleets |
| M6 release hardening | Supported browsers, measured performance, recovery, content provenance, accessibility | Unsupported-device guarantees |

No calendar promise is made without staffing/tooling estimates. The full design is a substantial game project. The first credible outcome is a small complete playable slice, followed by measured expansion.

## 21. Verification strategy and practical test matrix

Tests protect consequential rules and integration; avoid tests that merely restate decorative code. Use the standard project test runner selected during M0 and browser automation when available. Two tabs are a useful smoke test, but separate browsers/machines expose real timing and GPU differences.

| Area | Meaningful checks |
|---|---|
| Simulation | Mass/thrust, current/full-power speed, no energy creation, heat/capacitor bounds, swept hits, no ramming overspeed |
| Network | 40/100/180 ms round-trip profiles, jitter and induced stalls; packet loss via TCP retransmission/delay for WSS; resync and interest switching |
| Ownership | Duplicate login, reconnect token misuse, idempotent purchase/fire/reward, cross-room transfer crash points |
| Economy | Refit capacity/mass validation, ammo depletion/reload, stale prices, simultaneous purchases, no trivial resale exploit |
| Missions | Eligible vs guest, late join, branch disagreement, archived replay, partial failure, absent chapter participants |
| Procedural content | Seed persistence, realized-parameter persistence, cooldowns, location reservations, solvable routes, no main-plot mutation |
| Art | Canon silhouette, scale, sockets, cockpit clipping, faction material identity, LOD swaps, port art state/crops |
| Browser | WebGPU and WebGL 2, resize/high-DPI, context loss, focus loss, audio activation, cache update |
| Persistence | Clean shutdown, forced crash, backup restore, version migration, transaction ledger recovery |
| Accessibility | Keyboard menus, text scale, color-independent cues, reduced motion/flashing, subtitles |

Test small scenario matrices rather than every possible combination. Repeat/broaden when a failure or integration change justifies it. Keep reproducible seeds and content hashes with bug reports.

## 22. Fun, readability, and balancing gates

Fun is a release gate with observations, not a claim made after a unit test passes. Recruit at least three small groups when a slice exists: genre newcomers, space-sim players, and Babylon 5 fans. A single friendly tester is not enough to judge economy or handling.

Initial session: 10-minute guided start, 30-minute free play, 10-minute debrief. Rotate roles and include one player joining late. Observe without explaining every control. Log anonymized gameplay events only as needed, with a clear local/private telemetry setting.

| Question | Provisional success target / signal |
|---|---|
| Can newcomers start? | Most launch, dock, and earn a first payment within 15 minutes without facilitator rescue |
| Do upgrades matter? | A majority can name and demonstrate their first upgrade's benefit and cost |
| Is momentum understandable? | Players intentionally brake and use drift after onboarding; overshoot frustration falls |
| Is power allocation worthwhile? | Players use at least two allocations for reasons they can explain, without constant micromanagement |
| Does co-op help? | Each pilot can identify a useful contribution other than dealing damage |
| Is travel enjoyable? | Players report useful anticipation/discovery; repeated empty travel complaints trigger map/pacing changes |
| Are procedural events varied? | Repetition, false-distress frequency, and unavoidable ambush complaints remain low |
| Are factions distinct? | Fans recognize main silhouettes and players distinguish acquisition/build identities |
| Is progress fair? | Players understand guest status before launch and report no surprise lost story credit |
| Do players want another session? | At least roughly 70% elect to continue or schedule another session; investigate reasons, not just the percentage |

Numbers above are initial decision aids, not statistically validated promises. Review watchable moments and failure paths: an escort's emergency reactor diversion, a profitable risky run, rescuing a friend, a recognizable warship emerging, a returning NPC, and a patron asking too much. If all memorable moments come only from combat, trading/exploration needs redesign.

Early progression target: first useful outfit in 15–25 minutes, first role-changing upgrade/ship decision within 60–120 minutes, first meaningful faction contact within two sessions. Avoid rewarding repetitive low-risk grinding more than varied work. No compulsory multiplayer class, mandatory daily login, or forced faction commitment in the tutorial.

## 23. Decisions left open without blocking the slice

| Decision | Current default | Revisit trigger |
|---|---|---|
| Distribution ambition | Friends-first fan prototype | Before public marketing/distribution or major purchased asset investment |
| Universal shields | Off; shield/defense channel works per hull | User specifically requests universal shields after a combat trial |
| Historical divergence | Local outcomes, fixed historical chapter anchors | User requests an alternate-history campaign |
| Capital personal command | Deferred; NPC representation required | Small-ship fun and command prototype pass |
| Exact prices and faction thresholds | Configurable provisional values | First economic playtest |
| Eight-player capacity | Target after four-player acceptance | Benchmarks and encounter readability permit it |
| Runtime AI art/dialogue | Off; pre-generated reviewed art and authored templates | Proven value exceeds latency/cost/consistency burden |
| Mining/crafting | Finite asteroid mining and ore trading are first-release commitments; broad crafting/voxel construction deferred | Expand crafting only after mining playtests demonstrate a need |
| Offline local mode | Optional later server packaging | Multiplayer persistence foundation is stable |

## 24. Review record and requirement traceability

The coordinator must complete this review after assembling all appendices and record actual findings in Appendix C. Do not mark gameplay, rendering performance, or asset quality verified without a running implementation.

| Requirement area | Primary sections |
|---|---|
| Browser GPU engine / original CGI | 5, 15–16; Appendix A |
| Reactor/drive acceleration and speed | 6, 14 |
| Shields/energy/ammunition/weapon variety | 3, 6–8, 14 |
| Ship roster and four alien acquisition paths | 10; Appendices A–B |
| AI-generated port illustrations | 12, 15; Appendix A |
| Dedicated server, system visibility, multiplayer mission progress | 9, 11, 13, 18 |
| Procedural sidequests and travel events | 11; Appendix B |
| Main story / Shadow and Vorlon recruitment | 3, 11; Appendix B |
| Data-driven extension / model and texture workstreams | 14–15, 19; Appendix A |
| Large-model coordination / precise Terra delegation / order | 19–21 |
| Fun and missing-feature review | 17–18, 21–24, 31; Appendix C |
| Loot, personal turn-in, mining and boarding | 27–28 |
| First-release ancient arcs, haven and homeworld gates | 29 |
| Chrome runtime and framework recheck | 30 |
| Forty-system graph and world patron alignment | 29, 32 |
| Player trade/gifts and law-aware PvP | 33–34 |
| Windows 11 ChatGPT/Codex app setup, libraries, commands and recovery | 35 |
| Exact controls, targeting, discoverable help and menu organization | 36 |
| Matched-reference CGI fidelity and art rejection gates | 37 |
| Canonical campaign lifecycle, reservations, cutover, custody and state regressions | 38; Appendix E |

## 25. Research sources and source-use boundaries

Research checked 2026-11-20/21. External facts are distinguished from proposed gameplay rules throughout. Links are reference entry points; future asset packets must record their specific image/episode evidence. No episode dialogue or artwork is reproduced in this document.

- **S01:** [Babylon.js WebGPU support](https://doc.babylonjs.com/setup/support/webGPU/) — rendering backends and initialization choices.
- **S02:** [MDN WebSocket](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket) — browser/server connection API and buffering considerations.
- **S03:** [Colyseus state synchronization](https://docs.colyseus.io/state) and [client SDK](https://docs.colyseus.io/sdk) — authoritative rooms and current prediction interfaces; pin versions before use.
- **S04:** [Babylon.js KTX2 documentation source](https://github.com/BabylonJS/Documentation/blob/master/content/features/featuresDeepDive/materials/using/ktx2Compression.md) — compressed-texture integration.
- **S05:** [Endless Sky mission authoring](https://github.com/endless-sky/endless-sky/wiki/CreatingMissions), [Endless Sky introduction](https://endless-sky.github.io/), [Naev](https://naev.org/), and [Naev mission filtering](https://naev.org/devmanual/misn/tips.html) — genre and data-authoring references, not a claim of code/asset reuse.
- **S06:** [Ron Thornton interview, Lurker's Guide mirror](https://www.lysator.liu.se/lurk/www.midwinter.com/lurk/making/thornton.html) — production design and surface process.
- **S07:** [Ron Thornton on spaceship design](https://www.creativebloq.com/graphic-design/ron-thornton-starship-design-11135146) — designer commentary on readable detail and visual resting areas.
- **S08:** [Lurker's Guide episode list](https://www.lysator.liu.se/lurk/www.midwinter.com/lurk/eplist.html) — season ordering and research navigation.
- **S09:** [Into the Fire guide and JMS commentary](https://www.lysator.liu.se/lurk/www.midwinter.com/lurk/guide/072.html) — end of the ancient conflict and aftermath emphasis.
- **S10:** [Babylon Project ship-class index](https://babylon5.fandom.com/wiki/List_of_Ship_Classes) — roster discovery; mixed source tiers require per-asset checking.
- **S11:** [Sentri](https://babylon5.fandom.com/wiki/Sentri_class_fighter) and [Vorchan](https://babylon5.fandom.com/wiki/Vorchan_class_medium_warship) — Centauri identities; distinguish expanded specifications.
- **S12:** [Frazi](https://babylon5.fandom.com/wiki/Frazi_class_heavy_fighter) and [Narn classes](https://babylon5.fandom.com/wiki/Category:Narn_ship_classes) — Narn roster and control-adaptation considerations.
- **S13:** [Nial](https://babylon5.fandom.com/wiki/Nial_class_fighter) and [Sharlin](https://babylon5.fandom.com/wiki/Sharlin_class_warcruiser) — Minbari identities, with source-tier caution.
- **S14:** [Sky Serpent](https://babylon5.fandom.com/wiki/Sky_Serpent) and [Sun-Hawk fan technical reference](https://www.b5tech.org/league/leagueships/sunhawk/sunhawk.html) — Drazi visual research; conflicting scale/travel details must be resolved explicitly.
- **S15:** [Epsilon III](https://babylon5.fandom.com/wiki/Epsilon_III), [Narn homeworld](https://babylon5.fandom.com/wiki/Narn_Homeworld), [Centauri Prime](https://babylon5.fandom.com/wiki/Centauri_Prime), and [League](https://babylon5.fandom.com/wiki/League_of_Non-Aligned_Worlds) — setting anchors, not a definitive star chart.
- **S16:** [Starfury](https://babylon5.fandom.com/wiki/SA-23E_Mitchell-Hyundyne_Starfury) — recognizable fighter and design research.
- **S17:** [Hyperspace](https://babylon5.fandom.com/wiki/Hyperspace) and [Shadow vessel](https://babylon5.fandom.com/wiki/Shadow_Vessel) — travel presentation and exceptional vessel behavior.
- **S18:** [Fan analysis of advanced defenses](https://www.b5tech.org/science/weapons/deathray/shields.htm) — interpretation, not authority for universal shields.


- **S19:** [Techno-mage order](https://babylon5.fandom.com/wiki/Techno-mage) — multi-species order and hidden withdrawal; the proposed haven planet is an explicit adaptation.
- **S20:** [Techno-magic](https://babylon5.fandom.com/wiki/Techno-magic) — expanded-lore inspiration for illusions, probes and technology; gameplay names/effects remain original.
- **S21:** [Chrome WebGPU troubleshooting](https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips) — initialization, secure context and adapter failure handling; platform notes require current-version verification.
- **S22:** [Chrome 147–148 WebGPU update](https://developer.chrome.com/blog/new-in-webgpu-147-148) and [Chrome 153–154 update](https://developer.chrome.com/blog/new-in-webgpu-153-154) — contemporary rollout/features, not universal hardware guarantees.
- **S23:** [Minecraft Dungeons update](https://www.minecraft.net/en-us/article/dungeons-september-dev-blog) — random end-mission equipment reward inspiration; this design uses its own odds, sharing and progression rules.
- **S24:** [PlayCanvas engine](https://developer.playcanvas.com/user-manual/engine/) — credible alternative browser engine with WebGPU/WebGL 2 support.
- **S25:** [Three.js making a game](https://threejs.org/manual/pages/game.html) — renderer/library versus assembled game-engine responsibilities.
- **S26:** [Babylon Project planets/moons](https://babylon5.fandom.com/wiki/List_of_Planets_and_Moons), [Drazi Freehold](https://babylon5.fandom.com/wiki/Drazi_Freehold), and [G'Kar](https://babylon5.fandom.com/wiki/G%27Kar) — destination/colony discovery including Zagros, Sigma 957 and Gorash; verify individual source tiers during reference production.

- **S27:** [ChatGPT Windows app](https://learn.chatgpt.com/docs/windows/windows-app) — current Windows-native/WSL agent and terminal choices; install/open-project workflow.
- **S28:** [Codex WSL guide](https://learn.chatgpt.com/docs/windows/wsl) and [Microsoft WSL install](https://learn.microsoft.com/en-us/windows/wsl/install) — supported WSL 2 workflow and installation.
- **S29:** [App local environments](https://learn.chatgpt.com/docs/environments/local-environment) — setup scripts, actions and worktree configuration.
- **S30:** [Node official download](https://nodejs.org/en/download) — current LTS line; record exact compatible runtime at M0.
- **S31:** [Docker Desktop Windows install](https://docs.docker.com/desktop/setup/install/windows-install/) and [WSL backend](https://docs.docker.com/desktop/features/wsl/) — local database service prerequisites.
- **S32:** [Current Codex cloud environments](https://learn.chatgpt.com/docs/environments/cloud-environments) — current workspace/repository/dependency setup, distinct from legacy Cloud.
- **S33:** [nvm official project](https://github.com/nvm-sh/nvm) — POSIX Node version manager and verified installer version.
- **S34:** [pnpm installation](https://pnpm.io/installation) — supported install methods, Node compatibility and version pinning.
- **S35:** [Microsoft WSL networking](https://learn.microsoft.com/en-us/windows/wsl/networking) — Windows/WSL localhost versus LAN routing.
- **S36:** [Vite server options](https://vite.dev/config/server-options) — binding, explicit hosts and proxy configuration.
- **S37:** [Playwright installation](https://playwright.dev/docs/intro) — browser runner installation and isolated test environments.
- **S38:** [Playwright browser channels](https://playwright.dev/docs/browsers) — Chromium versus installed branded Chrome and OS-specific browser execution.

## 26. Binding clarifications from independent design review

This section resolves implementation ambiguities identified during review. Its rules refine the earlier subsystem descriptions; workers must incorporate them into W0 contracts before coding.

### 26.1 Tick order and energy accounting

In manual flight the mouse steers yaw and pitch. Q/E roll, A/D strafe and R/F translate vertically. Default assisted flight carries forward or reverse cruise through turns and settles unwanted lateral motion. Holding G with W guides an approach and slows the ship inside contact range. Z selects inertial drift, which preserves world-space velocity during a turn. Pilots can brake explicitly in either mode. Contact can also change velocity. Fixed weapons fire along the ship's aim, and a pilot can select a contact while firing at it. Both flight views report server-confirmed weapon strikes and hull contact.

The authoritative tick has a fixed order: validate and deduplicate sequenced inputs → apply approved channel ramps → reserve essentials → calculate channel budgets and equipment health → admit actions and assign energy → integrate thrust/rotation into tentative motion → sweep physical hull motion and resolve bounded collision impulses → apply governor and final numerical speed guard to resulting velocity → advance weapon projectiles and sweep against start/end ship transforms → collect and resolve damage/destruction → evaluate mission events → commit the tick's journal/projections → publish committed state/events. Actions consume resources only after successful admission. An insufficient-energy/ammo shot produces no damaging projectile and no partial debit.

Engine **available power** is the ramped engine reservation capped by the drive input rating; it is not always the watts actually drawn. Rename the Section 6 equation's `P_engine_current` to `P_engine_available` in implementation. The drive envelope and full-throttle thrust derive from that reservation. Actual engine energy draw is `P_engine_available × [idleFraction + (1−idleFraction) × normalizedThrustDemand] × dt`, with an initial configurable idleFraction of 0.1. Requested translation/rotation demand is combined and normalized against the drive's rated actuator budget so simultaneous full-axis inputs cannot manufacture thrust without energy. The engine controller allocates that bounded actuator budget by pilot priority; a straight full-forward fixture uses all of it. Coasting preserves the reserved envelope but draws only idle power; its unused allocation can charge the capacitor under the rule below.

Defenses draw only requested active/recharge demand up to their channel budget. Weapons draw continuous beam/charging demand plus admitted shot energy up to their channel budget for the tick. Essential + actual direct draws never exceed reactor energy delivered during the tick. Register watts versus joules explicitly; convert power budgets to `W × dt` before paying discrete actions.

Only a fitted booster, eligible weapon bursts, and jump-charge service can draw the shared capacitor initially. Ordinary drive reservation and shield recharge cannot. Capacitor discharge is bounded by stored joules and `dischargeMaxW × dt`. Jump charging excludes weapon fire and boost and reserves its declared supply before charge starts. Otherwise eligible weapon groups use ascending group/mount ID order, followed by boost; the UI exposes this default. A future user-set priority is a configuration extension, not an implicit scheduler change.

Charging and discharging the shared capacitor are mutually exclusive in one tick. If no discharge occurs, pool unused channel allocations and charge at `min(unused reactor energy, chargeMaxW × dt, remaining capacity)`. If any discharge occurs, unused channel allocation remains unused that tick. Direct reactor supply is consumed before capacitor energy for an eligible action. Store beginning/ending capacitor joules and energy-flow totals in debug telemetry. Test simultaneous fire/boost, beam drain, jump exclusion, zero allocation, full capacitor, damage, and repeated preset changes.

The speed governor is an explicit dissipative game rule: relative to the current system inertial frame, reduce only excess velocity magnitude at a fixed configured maximum deceleration toward the current supported envelope. It does not reverse direction, add energy, or consume reactor power. This rule also works at zero power. Apply legal thrust/boost and bounded collision impulse first, then governor; apply the numerical safety ceiling only as a final guard. The same rule runs on server and prediction clients. This abstraction is disclosed in handling documentation and does not claim physically powered zero-energy braking.

### 26.2 Combat protocol and authoritative transforms

Input packets include sequence, estimated simulation tick, axes, held buttons, rising-edge action IDs, target/weapon group, and bounded allocation changes. Server maps client time to a bounded input window and acknowledges the last accepted sequence. Fire edges cannot be replayed on reconnect; continuous firing derives from held state and server cooldowns. Projectiles, ammo, damage, and destruction have server-owned identities.

Resolve simultaneous effects deterministically within a tick by time-of-impact fraction, then attacker/projectile ID. Collect hits before committing destruction so mutually fatal shots in the same interval remain valid. Swept collision uses authoritative collision proxies, not a visual tracer. Locally predicted muzzle flash/tracer/sound is provisional and reconciles by action/event ID: an authoritative event confirms/reuses it rather than playing it twice; a rejection retracts persistent visual state without inventing damage. Interest-boundary targets and inbound projectiles enter relevance before their damage event is shown.

The content compiler exports authoritative transforms from ship root to each socket, outfit pivot to muzzle, and each collision region, including scale/axis normalization. Use a single uniform-meter root with no gameplay nonuniform scale. The muzzle world transform is `shipWorld × shipSocket × outfitMountAdapter × weaponMuzzle`. Firing arcs are defined in socket-local space; direction is transformed from the normalized local −Z axis. Server manifest and renderer use the same compiled transforms and content hash. An asymmetric fixture with an offset, rotated mount must fire from the same point/direction in both clients and the server debug view.

Loadout assignment entries must use **exactly one** of `slotId` for internal equipment or `mountId` for mounted equipment. Slot and mount IDs occupy distinct namespaces. The illustrative light-pulse assignment therefore uses `mountId: nose_a`. G1 requires a self-contained acceptance pack resolving every sample ship, faction, license, collision, asset, outfit, weapon, and ammo reference. The document's snippets alone do not constitute that pack.

### 26.3 Durable recovery without duplicated or resurrected state

Use a durable ordered per-room tick journal with unique `(campaignId, roomId, generation, tick)` keys and event IDs. For the initial implementation, each room tick commits its compact accepted-input/event batch before that tick is advertised as committed. Critical economy/ownership operations use the campaign transaction/ledger authority and ordered external-event contract in Section 31.4; room snapshots/replay cannot overwrite wallet or inventory truth. This is a small-group correctness baseline; benchmark write cost before expanding capacity. Do not synchronously write one database transaction per visual bullet.

Checkpoint simulation state, RNG state, content/sim versions, last committed tick, and entity ownership generation together at a committed boundary. On crash, restore that checkpoint and replay subsequent committed journal batches using the pinned simulation/content version; apply projection updates idempotently. Spent ammo, destroyed ships, loot claims, mission completion, and transfer commitments cannot be discarded while their rewards remain. Uncommitted ticks may rewind, and clients reconcile visibly after reconnect. Pause acceptance/publishing if durable commits cannot keep up; do not pretend unsupported persistence latency has passed the server benchmark.

One persisted owner-room/transfer generation exists per ship. Source freeze, destination reservation, and ownership transition are transactional; the old generation cannot simulate the ship after commitment. Destination activation records arrival once. Recovery inspects the current owner/transfer record before restoring any checkpoint entity. Test crashes before/after reservation, ownership commit, arrival, firing debit, destruction, salvage claim, and reward. Compact the journal only after a verified checkpoint covers it and the retention/backup policy allows removal. A distributed multi-host journal/lease implementation is deferred until needed.

### 26.4 Decisions, participation, and replay rewards

Every eligible participant explicitly opts into story advancement before launch; others are guests. A physical mission has one shared outcome. Personal dialogue and beliefs may differ, but irreversible shared branch changes require unanimous approval from affected opted-in participants. If they disagree, they may choose another branch, split into separate runs, or abort under the disclosed contract consequences. No timeout converts silence into approval. Late join remains guest-only for that run.

Chapter readiness informs the owner; it is not an indefinite veto by an absent player. Owner advancement requires milestone completion, a notice listing affected/absent characters and catch-up access, and a deliberate confirmation. Advancement changes the shared world only, never personal completion flags.

Run-local ordinary reward keys include campaign, run, character, reward kind and drop slot. Separately enforce the durable cross-run first-completion key `(campaignId, characterId, authoredStepId, firstCompletionRewardId)`. Shared success locks individualized ordinary rolls/eligibility as sealed entitlements; it does not grant spendable mission credits, gear or personal story completion. On that character's exact-destination landing, atomically grant/reveal ordinary loot/base pay and apply only their reserved eligible story intent under Section 38: live, historical, refusal or superseded/ordinary-only. A late receipt cannot restore expired permissions. Section 27 defines cargo-delivery, early arrivals, storage, replay and archived-destination behavior.

Ordinary repeatable mission loot/base pay is available to qualifying guests and replays. Only first-completion/story signatures are once-only; an optional separately labeled bonus may cool down. Replace the old assistance-only/one-paid-run restriction. Mission participants qualify through acceptance and recorded support/declared objective-volume presence before shared completion; damage/last hits are unnecessary. **This mission filter must never be applied to boarding shares**: every party member present anywhere in the same shared system context at plunder commit receives a share, including docked members (Sections 27–28). Physical target inventory/hulls remain conserved shared lots, while personal bonus items are independently generated and logged separately.

### 26.5 Unified player-ship roadmap

| Hull | Availability contract |
|---|---|
| Original light freighter, courier, salvage/armed trader | Initial purchasable civilian progression |
| Starfury, Sentri, Frazi, Minbari Flyer, Sky Serpent | First campaign's guaranteed player acquisition paths |
| Nial | Guaranteed advanced Minbari acquisition after the four-step arc in M3 |
| Thunderbolt | Planned later player fighter, historical-era gated. NPC (owner 2026-12-04): 30 % of EarthForce fighter slots from campaign year 2261. |
| Olympus, Vorchan, Sun-Hawk | Planned later commandable/commissioned hulls after handling gate; NPC appearance earlier. Olympus NPC (owner 2026-12-04): 30 % of EarthForce frigate slots beside the Artemis, every year. Shadow fighter NPC (owner 2026-12-04): two escort each Shadow-war recon scout. |
| White Star | Planned late-story playable commission/assignment after handling and narrative gate; NPC appearance earlier |
| G'Quan | Required NPC; optional later command candidate, not first-release ownership |
| Octurion, Sharlin, Hyperion, Nova, Omega, Asimov liner | Required recognizable NPC representation; personal ownership is not committed. Nova (owner 2026-12-04): flies in EarthForce navy fleets as an alternative capital beside the Omega. |
| Main Shadow/Vorlon vessels | Required authored encounter representation; normal player ownership deferred |

This table removes ambiguous candidate/commitment wording elsewhere. Passing a gate is required before implementation release; a planned later commitment is not a claim of current availability or a deadline.

### 26.6 Acquisition and content-production fixtures

Each common alien faction has four authored acquisition missions in M3: 16 total. M4 first campaign adds six main-spine missions, both six-mission Vorlon/Shadow service arcs and four technomage missions/haven: 38 authored units total. Selected 2258–2260 milestones are included; early-2261 finale/2262 aftermath follow in M5. The forty-system launch map reuses curated services/events rather than requiring an unrelated plot at every port. Commission at least one approved primary illustration for each launch port, plus only the historically required alternate states; variants are not all produced at once.

Use the following economy acceptance fixture for a neutral character with **25,000 credits**, of which 5,000 is a protected recovery reserve, and an already-owned working freighter. The first two arc jobs each pay 20,000 net credits and together bring qualifying neutral standing to at least +40. Initial purchase packages include hull, compatible basic reactor/drive, required human controls, basic functional outfits, and declared fitted weapons where licensed. No undisclosed fitting cost is added after purchase.

| Faction | Hull + ready-to-fly package | Total package price | Balance after first two jobs and purchase |
|---|---|---:|---:|
| Centauri | Sentri 42,000 + required fit/controls 8,000 | 50,000 | 15,000 |
| Narn | Frazi 38,000 + required fit/controls 7,000 | 45,000 | 20,000 |
| Minbari | Flyer 30,000 + required fit/controls 5,000 | 35,000 | 30,000 |
| Drazi | Sky Serpent 40,000 + required fit/controls 7,000 | 47,000 | 18,000 |

Steps 3 and 4 initially pay 30,000 net each and bring qualifying standing to at least +60. Minbari step 4 unlocks a Nial ready-to-fly package at 105,000. A captain who bought the Flyer has 90,000 after four jobs; a guaranteed 20,000 Flyer trade-in permits the Nial purchase with the protected 5,000 reserve remaining. Alternatively keep the Flyer and earn the difference through normal work. These are deliberately testable tutorial/economy fixtures, not final prices or canon.

Required first faction outfits are stocked at the unlock vendor with a reserved unit. Full-catalog fit tests prevent a license from exposing an unusable item. Advanced optional outfits can require additional earnings, but the first useful faction purchase cannot require random drops or an unexplained grind.

W0 must add accepted combat resolution, per-tick power ordering, reward/branch decisions, journal recovery, and transfer ownership to its contract bundle. Add **SIM-WEAPON-AMMO-01** before G1: implement one energy projectile and one ammo weapon, firing admission/cooldowns, server action IDs, swept hits, atomic energy/ammo debit, and provisional client-effect confirmation. Its dependencies are the simulation/input, weapon, energy, and collision contracts. Add **SAVE-JOURNAL-01** before G2: checkpoint/ordered replay, ownership generation, idempotent rewards, and enumerated crash fixtures. Update NET-JUMP-01 and QUEST-COOP-01 dependencies accordingly.


## 27. Loot, personal rewards, and individual mission landings

### 27.1 Product rule and reward lanes

The game now includes a Minecraft Dungeons-inspired equipment chase: players finish dangerous work together and receive independent randomized weapons, outfits, and occasional playable ship rewards. The default rarity odds are identical for eligible mission and boarding equipment rewards. This is inspiration, not a reproduction of another game's exact economy [S23]. Preserve deliberate faction purchases and useful ordinary equipment; randomness adds excitement without becoming the only route to a functional build.

| Reward lane | Eligible recipients | Delivery / ownership | Randomness |
|---|---|---|---|
| Mission base pay and personal equipment | Registered qualifying mission participants, including story guests | Each character must personally land at the contract's destination before debrief/claim | Independent gear roll per recipient |
| Story advancement, faction licenses, signature story rewards | Only characters with their own prerequisites and explicit story opt-in | Their own valid destination landing/debrief | Authored, first-completion only |
| Successful boarding personal bonus | Every party member authoritatively present anywhere in the same shared system context at plunder commit | Immediate owner entitlement; inventory or recoverable site cache | Independent gear roll per eligible member |
| Target's actual cargo, credits, and hull | The same boarding snapshot, as shared beneficial owners | Physical quantity conserved; allocation/sale rules below | Target inventory was fixed at spawn; not copied per player |
| Mining ore | Miners and explicitly agreed cargo recipients | Physical extracted units in cargo/site containers | Deposit composition and extraction discovery are seeded; finite yield |

Boarding shares have **no damage, proximity, active-input, or boarding-contribution requirement**. A party scout across the system, a trader at a port in that system, and a pilot who did not fight still share. Mission eligibility remains tied to accepting and qualifying for that mission; simply entering a destination system at debrief does not invent mission completion.

### 27.2 Loot identity, rarity, and bounded power

Equipment awards draw from fitted weapons and ship systems as well as six auxiliary designs. Auxiliary gear occupies a single interface. Complete equipment fits a compatible physical mount. Boarding squads and auxiliary guidance benefit the acting pilot and stack with hatch readings up to 95%.

Regular gear keeps its published rating. A Rare instance rolls its main improvement at one of three published steps and may roll up to two further boosts; a Unique always has its main improvement (in a narrow band around its published value) and every further boost of its item type's pool, with rolled values. Boosts are fixed at generation and stored on the instance. A Rare uses the Regular artwork; a named Unique uses its own artwork and, once the signature capabilities ship, one signature capability. Existing named auxiliary equipment upgrades to its previous maximum calibration in place, including pending awards and gifts. Other existing items keep their rolls. The Outfitter and Player trade inspect the same item instance.

**Owner decision, 2026-11-27: item boosts (affixes).** This supersedes the single-improvement and fixed-Unique rules above once implemented; design in `docs/reviews/item-affix-design-20261127.md`.
- **Rares** have up to three boosts. The first is always the item's main stat; the second and third each roll independently with the same chance (proposed 30 % each), so a third boost is much rarer than a second (about 9 % of Rares). Each extra boost comes from the item type's boostable list, and its value rolls within a capped range.
- **Uniques** always have every boost in their item type's boostable list present (owner, 2026-11-27: "All bonuses should always spawn on uniques"), so a weapon Unique always improves range, fire rate and every other listed attribute; the main stat rolls in a narrow band (about ±5 %) around its published Unique value, and each other value rolls within the Unique's own range (usually higher than the Rare range), and always carry one signature capability that fits the item type, the same on every copy. Weapon Uniques also have a signature fire look.
- Boost ranges are balanced per attribute: each attribute's range is derived from a common power budget weighted by how much that attribute changes effectiveness, so any rolled boost is worth roughly the same.
- A perfect Rare may slightly exceed a Unique on raw numbers, but never has a signature capability. Unique ranges are set so that is rare.
- Boosts are rolled from a seeded stream when the item is generated and stored on the instance, never recomputed.
- Signature capabilities are noticeable in play and limited to once per time window. No capability may contradict another owner rule (for example, no second boarding attempt).
- Canon names on items stay (for example "Ivanova Watch Receiver", "G'Kar's Last Watch", "Grey Council Aegis", "The Long Night"). Owner decision: do not propose renaming canon-named items.

**Implemented foundation, 2026-11-27 (item boosts, steps 1 to 5 of the design).** Data in `content/loot/affixes.json` (attributes, per-type pools, weights, Rare and Unique ranges, names, prices), rules in `packages/sim/item-affixes.mjs`, registry in `packages/sim/affixed-outfits.mjs`.
- **Instance.** `affixes: [{key,value,main?}]` plus `affixVersion: 1` on the stored item; the outfit id encodes the list (`laserHead_r2_fr65`, `laserHead_u_m1003_fr60_cc105...`). A one-boost Rare keeps its old `_rN` id and a main-only Unique its old `_u` id, so old ids stay readable. Fit evaluation and the weapon profile (`<outfit id>Weapon`) are built from the base outfit plus the stored boosts, registered when a fit, a trade or a snapshot first names them; an id that is not a legal spelling of a boost list is refused.
- **Rare.** Slot 1 is the published step. Slots 2 and 3 each roll in at 30 % (`rareExtraChancePercent`), mix about 49 % one boost, 42 % two, 9 % three, each from the type's pool (never the same attribute twice), value inside the Rare range (budget 3 to 8 effectiveness points divided by the attribute's weight, snapped to half steps).
- **Unique.** Every boost of the pool is present; main value is the published Unique value times 0.95 to 1.05; each other value is inside the Unique range (budget 6 to 12 points divided by weight). Power bound: a pool of more than three boosts has its per-boost Unique budget scaled by 3 divided by the pool size, never below 0.75, so a five-boost Unique stays within 1.25 times the secondary budget of three full boosts. Checked for every catalog item by test: a typical Unique beats a typical Rare, a maximal Rare scores at most 1.05 times a minimal Unique, and no Unique exceeds 3.2 times the regular item's main score.
- **Seeding.** One stream per item id (`affixBytes(itemId)`): drops, containers, the daily Outfitter Rare (lot id is port and UTC day), Test-mode dealer purchases and legacy loads all use it, so the same id is always the same item. Boosts are never recomputed; a stored value outside a rebalanced range is clamped on load, an unknown boost is dropped.
- **Old saves.** A Rare without `affixes` reads as a one-boost Rare. A Unique without `affixes` rolls its boosts from its item id on first load, except while it is fitted (its ship id names the old outfit): it stays main-only until it is unfitted, then rolls.
- **Names and prices.** A Rare with two boosts adds the second boost's prefix ("Quickcycle Lumen pulse laser"), with three adds that prefix and the third boost's suffix ("... of Lean Watts"); a Unique keeps its own name. Dealer consignment price is base price times 1.6, 2.2 or 3.5 for one, two or three boosts; dealer buyback of a Rare uses base price times 1.15 per extra boost; Unique buyback is unchanged.
- **Boosts with a sim effect today:** weapons (fire rate, charge time, capacitor cost, far-end damage, range, bolt or missile speed, full-damage reach, rock damage, magazine, lock time, turn rate, ship damage), shield recharge, drive thrust, thruster roll. Pools of armour, reactors, scanners and marines are main-only until their hooks exist (shield restart delay, blast resistance, repair cost, capacitor recovery, hyperspace lock range, survey reading); they are listed under `deferred` in the contract. Auxiliary modules keep their single rolled stat.

**Owner decision, 2026-12-13.** An Elite Unique should be strong enough in its role to build a ship around. Complementary equipment can offset its drawback through existing flight and combat mechanics. Retain the same acquisition odds, fitting rules and item identities.

**Owner decision, 2026-12-10.** Approve the 57 selected Elite Unique designs and corresponding artwork in [the Elite Unique equipment contract](docs/reviews/elite-unique-contract.md). Each uses a fixed pre-skill profile derived from the authored ordinary Unique or stock baseline, selected tradeoffs, and one replacement signature. A small eligible random promotion splits the ordinary Unique probability at one in twenty. Existing Unique items, guaranteed rewards, and sealed rewards keep their existing identities. A named champion’s eligible promotion stays within that captain’s signature family. The version 7 loader accepts optional bounded Elite cooldowns without rerolling gear.

### 27.3 Default odds and personal rewards

A gear-awarding quest seals one independent item per eligible pilot. Reconnecting or claiming again cannot reroll it. Elite commissions make a separate 5% ship-warrant draw. First-completion grants, chapter progress and compact permissions retain their own eligibility rules.

| Source | Availability and outcome |
| --- | --- |
| Gear-awarding quest | 80% Regular, 15% Rare, 5% Unique. Eligible compact members can receive their compact's hardware on a Unique quest roll. Deliver the sealed item at the declared berth. |
| Ordinary boarding | A successful plunder can yield credits, cargo and personal equipment. The equipment roll is 80% Regular and 20% Rare. |
| Named champion boarding | 65% Regular, 20% Rare, 15% the captain's signature Unique. Describe the captain, ship and recoverable equipment in a local bulletin. Captains have stronger combat fits. Disable and board to recover a prize. Destroying the ship forfeits it. |
| Outfitter | Each eligible port has a 5% chance per UTC day to receive one Rare variant of gear it normally stocks. Pilots share one unit at one asking price. Buying places the instance in inventory for fitting or trade. |

Unique equipment enters circulation through gear-awarding quests and designated champion prizes. A player trade preserves the identity and statistics of eligible items. In New Harbor, Captain Tavi Rusk’s Salt Jackal carries the Redshift Drive Governor. At Meridian Spur, Captain Enna Vos’s Broken Tooth carries the Spur Ghostshield recharge regulator. Port Watch connects each piece of equipment to its captain’s history. On first flight contact in a system, an operational champion broadcasts a brief taunt in the captain’s own voice. Show the captain and ship on the flight HUD with the radio cue for twelve seconds. Flight controls stay available throughout the hail.

Wayfarer signal recovery, public field and faction commissions, Relief Charter and the six personal campaign chapter debriefs use this equipment system. Ordinary market sales, passenger fares and credit-only contracts retain their own payouts. A mission license or story choice can still be guaranteed independently of equipment rarity.


### Gameplay and reward feedback

- The wing Journal lists personal sealed deliveries by berth. A pilot can plot collection from space, dock, and inspect artwork and performance on the delivered items. Rare and Unique equipment records its quest, boarding prize or dealer consignment when acquired. Eligible items carry that history through player trades.
- Give each named champion a maneuver the pilot can recognize and counter. Rusk sweeps across the firing line. Vos can suspend fire for a four-second shield restart once per encounter. A hit interrupts the restart. Port Watch and the target readout give the pilot advance warning.
- At Meridian Spur, visible gold outcrops mark a faster extraction opportunity. Six high-yield crates come from the same thirty-crate reserve shared by all miners. Beam and projectile hits must reach the rock they strike. A full hold gives the pilot a course to Spur Drillworks.
- Freight pilots can compare their own recorded prices in the star chart. Show the buyer, berth, quote date and potential margin for a single unit. Use the selected berth for local and intersystem arrival guidance. Executed prices depend on available stock.
- Tie early evidence to named witnesses and later leads. The Wayfarer rescue and archive paths identify the Mercy Bell through Inez Vela. The Kilo recording identifies a stuck transmitter and leads back to the affected family. In A Station Apart, explain the voting pilot’s own pay and sponsorship eligibility before concurrence.

### 27.3a Equipment authoring and progression

The playable Outfitter, reward generator, equipment inspector, combat simulation and trade screen use the stable IDs in [the outfit catalog](packages/sim/outfit-catalog.json). Images are served from [the client artwork directory](apps/client/public/outfit-art). Each retail entry defines its identity, faction, origin, description, price, mount requirements, mechanical ratings and dealer port IDs. Fixed patron exclusives specify a personal compact and a homeworld berth. Z’ha’dum supplies the Veil phase drive. The Vorlon homeworld supplies the Harmonic crystal core and Living sheath screen. These names and ratings are original game designs.

**Add an item to an existing family.** Copy a catalog entry from that family and assign a fresh key. Put a Regular image and a modified Unique image under `apps/client/public/outfit-art/`. Set `art` and `uniqueArt` to their public paths. The Rare uses `art`. A complete example for a new armor design follows. The image filenames in the example represent the two new files its author would supply.

```json
{
  "gantryLaminate": {
    "name": "Gantry laminate", "category": "plating", "tier": "Regular",
    "faction": "Earth Alliance", "origin": "Meridian Spur repair gantry",
    "description": "Drill crews hang replaceable blast panels on the hull between ore runs.",
    "price": 65, "ports": ["spur"], "socket": "plating", "size": 1,
    "massKg": 110, "volumeM3": 0.2, "armor": 28,
    "art": "outfit-art/gantry-laminate.webp",
    "uniqueArt": "outfit-art/night-shift-laminate.webp",
    "uniqueDescription": "The night foreman staggered three layers across the seams where the first plates split.",
    "quality": {
      "property": "armor", "label": "Armor capacity", "unit": " HP",
      "rareBonuses": [4, 6, 8], "uniqueBonus": 20, "uniqueName": "Night Shift Laminate"
    }
  }
}
```

This entry sells at Spur Drillworks and adds 28 armor when fitted. The same model can roll 32, 34 or 36 armor as a Rare or exactly 48 armor as the named Unique. Equipment is checked against the hull’s socket, mass and volume. Removing a bought or recovered design returns the same instance to storage. Fitted gear on a parked hull remains assigned to that hull. Players can inspect and exchange stored instances through Player trade.

Weapon definitions can reference an existing weapon profile or declare their own `weaponProfile` for a supported firing behavior. The profile sets damage type, range and falloff, cooldown and energy. Missile racks and guns reference a separate ammunition entry and specify magazine capacity. Launchers are sold empty on changing ammunition families. Rounds are bought by quantity. Lasers favor shields, particle fire favors armor, tungsten rods are strongest against armor, fragmentation punishes exposed hull, and heavier blast warheads favor structure. Point-defense lasers spend capacitor energy, while rotary defenses also consume belt ammunition. Both require a compatible secondary gun mount.

Drive fit changes thrust, powered speed and gate reach. Shields set field capacity and recharge, with the rate subject to available power. Reactors change the power budget. Scanners reveal live contacts one or two relay hops away on authorized routes. Marine squads improve boarding odds. Higher-priced models can be ordinary production designs. Rarity describes the individual drop. To add an entirely new mechanical behavior, implement its simulation once before referencing it from the catalog.

Run `node --test packages/sim/outfit-catalog.test.mjs` to check artwork, ratings, drop variants, fit reachability and inventory custody. Test the item through its dealer and flight use before publication.

### 27.4 Personal landing and claim state machine

Separate a shared mission run from each character's turn-in:

`run: accepted → active → sharedSuccessCommitted → resolved`  
`character: participating → rewardSealed → atDestination → claimed/completed`

For combat/rescue missions, shared success can occur in space. A freight contract does not reach shared success until its required cargo is physically delivered; that condition is never waived because another participant arrived first. A passenger job similarly requires its actual passengers. Failed/abandoned runs do not create successful-completion loot.

At shared-success commit, freeze qualifying participants, their reserved story intents/decisions, exact turn-in destination ID, realized personal loot and reward ledger. Serialize each character/reward-family sequence and pity state in that transaction (Section 38). The roll is sealed: no item identity/stats preview, spending, equipping, gifting, or auctioning before claim. Each player must then personally land at that destination planet/port. Landing at a different station in the same system does not count. One friend's landing never claims another friend's reward.

A participant who landed early may claim when shared success commits only if still docked at the exact destination and otherwise qualified. If they have left, they must land there again. Once shared success exists, players can land at different times; no simultaneous group arrival is required. A disconnected qualifying participant retains a sealed entitlement and claims after their own later landing. Entitlements do not expire with a session or party dissolution.

On a valid landing, atomically reveal/grant ordinary loot/base pay. Separately apply that character's reserved story outcome and unique first-completion grant with the live/historical/refusal/supersession checks in Section 38; never infer current allegiance from an old successful run alone. Retain the cross-run uniqueness key `(campaignId, characterId, authoredStepId, firstCompletionRewardId)` plus a run-local ordinary reward key. Keep landing/claim idempotent across UI retries and crashes.

If inventory/berth space is full, reveal the reward at the destination and place it in owner-only destination storage with a durable receipt; it is not deleted or silently sold. Ship rewards create a fully specified personal hull record in that destination's hangar when redeemed, never replace the active ship or teleport it into space. A certificate fixes hull/condition/rolled variant at generation; it is not a reroll token. Active ship switching and transport obey Section 10/D5.

Mission templates must declare a stable turn-in destination and a chapter-transition plan. Prefer safe destinations in the first release. If later history closes/destroys one, outstanding claims use a clearly labeled archived instance of that exact destination, requiring a personal landing there. A new unrelated port, remote inbox, or automatic grant does not satisfy the user's landing rule. Archived restricted-homeworld access still requires that character's own recorded historical allegiance/unlock; it never grants live-world access.

### 27.5 Replay, guests, trading, and economy

Replace the old assistance-only replay restriction: successful replays and qualifying guests receive ordinary randomized gear and disclosed baseline compensation. Named first-completion story payouts, commissions, and signature rewards stay once-only. A separate labeled first-clear/replay **bonus** may have a 60-active-simulation-minute cooldown; the cooldown cannot remove ordinary repeatable loot. Replays cannot repeatedly mutate world alignment or mine a restored archived deposit for live profit. Archived catch-up has its own bounded reward budget and excludes duplicable physical world inventory.

Ordinary claimed equipment, ore, and eligible ship certificates can be gifted/traded through atomic ownership transfer when their template allows it. Sealed rewards, licenses and bound story signatures cannot. Items with faction acquisition requirements may be owned through loot/trade without buying that faction's vendor license, but their displayed fitting/operation/legal restrictions still apply. Do not permanently confiscate an unexpected reward for an undisclosed rule. PvE balance accepts friends helping each other gear up; avoid punitive hidden downscaling.

Random loot is a separately budgeted item source. Track per-player net value/hour, full-party total generation, fit diversity, rare-drop frequency, repair/ammo costs and vendor resale. Never make vendor resale more profitable than repeatedly buying the same stock. Encounter spawn/recovery cost and finite source inventories constrain farming; shared eligibility does not require reducing friends' rights. The 5% ship chance applies to authored eligible reward slots, not every defeated fighter. Buying a chosen hull remains the reliable route; a surprise salvage-fit hull or certificate is the exciting alternative.

### 27.6 Representative reward configuration

This is a contract fixture, not a complete runnable content pack; all referenced IDs must resolve in M0 acceptance data. Reward source/claim policies are enums interpreted by registered server handlers, never scripts supplied by clients.

```json
{
  "schemaVersion": 1,
  "id": "reward.mission.convoy_hazardous",
  "sourceKind": "mission",
  "difficultyIndex": 2,
  "storyDepthIndex": 2,
  "rewardPowerBand": 3,
  "generation": "sharedSuccessCommitted",
  "claim": {
    "kind": "personalLanding",
    "destinationPortId": "port.epsilon.babylon5",
    "requireSharedCargoDelivered": false,
    "fullInventory": "destinationStorage"
  },
  "ordinary": {
    "rollsPerQualifiedCharacter": 1,
    "tableId": "loot.normal.convoy_band3",
    "pityFamily": "mission",
    "storyGuestsAllowed": true,
    "excludePermissionsAndBoundSignatures": true
  },
  "baseCredits": 12000,
  "firstCompletion": {
    "authoredStepId": "mission.convoy.hazardous_01",
    "requirePersonalStoryEligibility": true,
    "uniqueClaimId": "firstclear.convoy.hazardous_01"
  }
}
```

Loot tables declare rarity weights, category weights, compatible template pools, power/affix budgets, hull-roadmap permission and fallback. The compiler validates monotone interpolation and rejects a table with impossible pity or zero valid fallback. A missing personal story flag excludes signature rewards, not the ordinary guest roll. Stateful item claims reference immutable instances; they do not regenerate this configuration on redemption.


## 28. Asteroid mining, disabling ships, boarding and shared plunder

### 28.1 Mining is a first-release profession

Mining is now committed first-release content, not a later optional proposal. It uses configurable asteroids/veins, mining equipment, physical ore cargo and existing markets. It is deliberately smaller than Minecraft's terrain simulation: no voxel planets, unrestricted terrain construction, or full crafting tree is required.

Select an asteroid to identify its ore. Fire on the body or cut it with a fitted extractor until its integrity reaches zero. The parent breaks apart and releases physical chunks. Fly through a chunk with room in the hold to collect its minerals. Another wingmate can do the collecting. A full hold leaves the available minerals in space.

Broader mining progression: scan a belt → choose a promising asteroid → approach an exposed seam → use a mining beam or fitted extraction tool → manage heat/capacitor and drift → collect finite ore → decide whether to continue deeper or return to sell. A novice can borrow/buy an affordable starter miner attachment before undertaking required mining work. A grapple/cargo scoop improves collection; a general scanner provides coarse readings, with a mining scanner revealing grade estimates rather than exact hidden rolls.

| Ore | Gameplay identity | Trade use / rarity |
|---|---|---|
| Iron-nickel ore | Bulk, low value per mass | Common industrial demand |
| Copper-bearing ore | Moderate value, regional demand | Common/uncommon electronics supply |
| Titanium-bearing ore | Useful value per mass | Uncommon shipyard supply |
| Platinum-group concentrate | Valuable dense seam material | Rare high-margin discovery |
| Quantium 40 concentrate | Lore-linked survey/mining resource [S26] | Very rare high-value advanced-industry cargo |
| Luminous lattice crystal | Optional original fictional later mineral | Exotic-instrument supply outside the training table |

Ore distributions depend on belt geology, security/risk and authored region; no claim is made that fictional crystal names are canonical Babylon 5 resources. Initial ordinary belt fixture per extraction yield roll: common bulk 70%, useful metal 24%, rare concentrate 5.5%, very rare Quantium 40 concentrate 0.5%. Deposits select finite composition and reserve at generation; persistent extraction indices realize outcomes. Scanning, switching tools, reconnecting, or re-entering cannot reset them. Valuable frontier belts can use a different reviewed table; danger is not only stronger pirates but longer logistics and environmental hazards.

Asteroids have stable IDs, reserve mass, seam/tool hardness, grade distribution, accepted extraction mechanics, thermal/hazard properties, and regeneration policy. Server extraction validates reach, aim, tool power, heat and a finite mining cycle; subtract yielded mass once and release the corresponding minerals in physical chunks at breakup. Multiple miners cannot extract the same units. Normalize grade/yield so repeated tiny pulses or high frame rate cannot multiply rare checks; a check belongs to a fixed depleted extraction unit, not every client beam frame.

Keep visual fragmentation bounded: prebuilt fracture stages, dust and small pooled fragments depict depletion; persistent physics uses a few simple proxies. No hundreds of long-lived rigid bodies per asteroid. Regeneration uses declared active-campaign simulation intervals and new deposit generations; it never happens on reload or while all campaigns are inactive. First-release belts include a low-risk training field, a regional commercial belt and a dangerous rare-ore field.

Mining with friends conserves physical ore: agree on cargo recipients or retain a shared mining-canister claim; it does not grant a duplicate deposit to each pilot. Escorts can share agreed sale proceeds, while any pirate boarding bonus uses the separate rule below. Neither mining nor space plunder requires a quest destination landing to award raw cargo. To sell ore, land at a market or use an explicitly modeled buyer transaction in range; no instantaneous remote liquidation.

### 28.2 Disable rather than destroy

**Fleet acquisition, 2026-12-16.** A disabled ordinary NPC may yield loot or one damaged, flyable ship. Exclude player property, protected story vessels, training, replays, static defences and planet killers. Only the boarding pilot owns a successful capture. Store it at the nearest eligible yard before offering immediate command. Taking command parks the previous ship there with its own equipment. Passengers and freight stay with their pilot.

Use the shared untrained boarding probability B. Breach Specialist adds up to ten percentage points for loot, capped at 95%. Prize Crew raises B/8 by up to 50% for hijack, capped at 15% before halving once per class the target outranks the active hull. Each passive has five independent ranks in Piloting. A resolved attempt consumes that vessel’s sole hijack chance across the wing.

Local boarding is free. Delivery between berths costs 50 cr plus 100 cr per permitted jump and preserves condition. Flight, ownership and permission to purchase are independent. Earth, Narn, Centauri and Minbari naval orders require faction qualifications and current standing of +75, +90 or +100. Falling below a threshold closes new orders and leaves owned ships alone.

Fit player ships by role. A ship can have more visible gun barrels than independently replaceable weapons. The Nova has ten player weapon slots and the Omega has eight. Preserve the NPC batteries and limit ammunition and simultaneous fire when adapting their mounts for a player.

The player Nova, Omega, Omega Hybrid, G’Quan and Octurion carry a Lumen tracking turret on the first flank mount and a Sentri particle gun on the second. Keep all six Nova heavy plasma cannons. Preserve the Sharlin neutron battery and Shadow vessel slicer for long-range fire.

Player capital ships retain 145 MW reactors, carry 600 units of capacitor charge and recharge 50% faster than the original capital ratings. Keep the Shadow vessel’s proportional recharge advantage. While primary fire is held, support weapons leave charge for one installed main gun shot in addition to missile interception reserves (owner decision, 2026-12-18).

The player Vorchan, Hyperion, T’Loth and Tinashi share that main battery reserve while retaining their 75 MW reactors and 280 charge capacity. At balanced power the Hyperion recovers 45.33 charge per second for simultaneous point defense and the others recover 43.33. Fit one Lumen tracking turret in place of the first side Sentri on the first three hulls and retain the Tinashi bow Lumen. Preserve the Vorchan’s alternating plasma pair (owner decision, 2026-12-18).

Preserve sustained forward damage when fitting more tracking turrets. The player Tinashi carries a Lumen on its bow emitter alongside both fusion guns. The player Dag’Kar carries one Lumen in place of the first side Sentri and retains both missile racks.

Capital ships have an optional auxiliary reactor bay. An upgrade in this bay contributes half its bonus output at full price and fitting mass. Only the main reactor enables Unique or Elite signatures. The auxiliary bay starts empty, including on existing ships.

Use mirrored rows for paired weapons and balanced columns for systems in both ship diagrams. Leader lines connect equipment to its actual position. Diagram layout never alters firing geometry.

**Playable boarding MVP.** Two authored pirate prizes test the loop: Salt Jackal in New Harbor and Broken Tooth in Meridian Spur. Port-watch reports and the flight boarding panel identify the runner and distinguish a live intercept from a recovery that has ended. Damage from either pilot can disable the drive. A hit that leaves between zero (exclusive) and ten percent (inclusive) of maximum hull disables the ship. A lethal hit destroys the prize.

Selecting a disabled ship opens its boarding controls and shows the pilot's chance of success. Switching targets switches the card. One pilot can send a boarding team from within 55 m at 12 m/s or slower. Hold position for four seconds while wingmates cover. Breaking contact before the team reaches the hatch cancels the approach. A completed breach gets one roll, starting at 33%. Each combat rank above the starting rank adds five percentage points. Marines, auxiliary boarding gear and hatch readings stack up to 95%. A failed roll scuttles the prize immediately, forfeits its loot and starts a three-second reactor countdown. The server owns the shared outcome.

**Surveying the boarding hatch.** Fit a navigation scanner to identify an entry point from 20–230 m at up to 30 m/s. The first reading adds six percentage points to the breach chance. A second bearing at least 60° away adds four points. The wing shares readings before the breach. A starting pilot with both readings has a 43% chance. A port security team (+12) with the base breach guidance module (+10) and both readings reaches 65%; a regime boarding squad (+25) with a unique guidance module (+20) and both readings reaches 88%. Combat rank adds five points per rank above the start, and the total never exceeds 95%.

**Owner decision, 2026-11-26: boarding balance.** Base chance stays 33% and rank stays +5 per rank. Port security team marine bonus 5 to 12; regime boarding squad 12 to 25; breach guidance module base 3 to 10 points (rare totals 11, 12 and 14; unique total 20); hatch readings +6 and +4 (was +2 and +1); cap 98% to 95%. A failed breach still scuttles the prize and there is no second attempt. Marine rare and unique grades scale with the new bases (port team rare +2/+3/+4, unique +8; regime squad rare +3/+4/+5, unique +10).

**Owner decision, 2026-11-27: boarding ladder.** The Cunningham Rescue Section unique (total 20) sat below a regular Regime squad (25). Port unique bonus 8 to 15, so the port family reads 12 / 14-16 / 27 and the regime family 25 / 28-30 / 35. A unique port team deliberately beats a regular Regime squad but stays below every rare Regime squad. Within each family base < rare < unique. These are the only marine items; the breach guidance module (auxiliary, stacks with marines) is 10 / 11, 12, 14 / 20 and was already ordered. `boarding-balance.test.mjs` pins the ladder.

**Owner decision, 2026-11-27: boarding credit scaling.** A successful board pays `(class bonus + the ship's own purse) x champion multiplier`, split across the wing as before (spec R20: every party member in the system, docked included, is paid; shares differ by at most 1 cr). The purse is `creditStock`, or 8 cr per hold unit when absent, and already grows with hull size, so only the bonus is scaled by hull class (from the blast class in `ship-blast.mjs`): bonus 100 cr x light 1, medium 2, heavy 3.5, capital 6. Champions (`championKey` or captain tier champion) multiply the whole sum by 2.5. The bonus alone guarantees a positive payout even when a merchant spent its purse, so the floor per board is light 100 / medium 200 / heavy 350 / capital 600 cr, and champions 250 / 500 / 875 / 1500 cr. A failed breach still pays nothing. Merchant funds used in trade are unchanged; the scaling applies only at plunder commit (`boardingCredits` in `packages/sim/boarding.mjs`). Measured over 332 prizes from every real spawn path (mean, cr, before to after): light 20 to 120, medium 43 to 243, heavy 160 to 510, capital 92 to 692; champion light 60 to 401, medium 89 to 722, heavy 175 to 1312, capital 144 to 1860. Reference scale: missions pay 45 to 1000 (most 100 to 500); the best fixed trade margin is about 48 cr per hold unit. `boarding-credits.test.mjs` pins the bands and the never-zero rule.

**Mage tools (2026-11-27).** Each Outfitter card states its effect and numbers from `mage-tools.mjs`: Mirage projector (decoy draws hostile guided missiles, 8 s), Veil lattice (hostile ships and missiles lose you, 8 s), Woven repair module (up to 15 hull at once, not on a disabled hull), each 3 charges per sortie with a 30 s cooldown. The Homunculus survey drone is not yet active: it spends a charge and a cooldown but nothing reads its effect, and its card says so.

**Reactor destruction.** A destroyed ship shows a failing reactor for three seconds. Its hull disappears when the main flash, expanding shock front and debris begin. Pilots inside the danger area receive an escape warning. Hull dimensions determine the light, medium, heavy and capital blast profiles. Their radii are 95, 175, 310 and 500 m, with nominal damage of 65, 100, 155 and 235 at the center. Damage falls linearly to zero at the edge, measured to the affected ship's hull at detonation. A secondary ship loss starts its own countdown. Apply existing pilot protection and duel rules to player-caused chain reactions.

On success, the current in-system wing receives a split of the finite credit stock, including a docked wingmate. No kill or damage contribution is required. Cargo remains on the disabled ship for nearby eligible pilots to transfer, and each eligible pilot has an equipment roll reserved aboard that ship. Physical jettison caches support releasing and recovering cargo or stored outfits. Joint hull capture, dedicated disabling weapons and subsystem aiming remain later Section 28 work.

Enemies expose drive, reactor/control, weapon and hull condition under the target's supported damage model. A player can stop firing and demand surrender, use precise subsystem damage, or deploy a configured disabling weapon with tradeoffs. Shield/interception defenses can prevent a clean disable. Killing the reactor indiscriminately can destroy the target rather than deliver a perfect prize; critical failure risk must be telegraphed and tunable.

NPC state: `active → disabled/surrendered → boardingReserved → boardingInProgress → plunderCommitted`, with `recovered`, `escaped`, `destroyed`, and `boardingFailed` branches. Most civilian/raider targets can be disabled; not every ancient or scripted capital is boardable/capturable. Target info and mission briefing disclose known restrictions. A disabled ship can drift within the game's governor, call allies or attempt repairs, creating an actual boarding window. **NPC-only kills (owner 2026-12-04):** a ship brought down by NPC fire alone is disabled with a 10 % chance and otherwise destroyed, so free loot left by NPC fights is rare; player-caused disables and authored wrecks (mission set pieces, hyperspace loot sites) keep their own rules.

Initial boarding is an abstract ship interaction, not a first-person shooter. Match relative velocity, reach the boarding radius, stop hostile interference or protect the boarder, and commit a drone/pod/crew action. A provisional standard boarding channel is 15 seconds and consumes a replaceable boarding kit; harder military targets can need longer or a specialist module. Do not make a general equipment drop require a rare boarding outfit first. Other pilots cover the boarder, intercept threats, or remain elsewhere in the system and still receive the shared rewards.

Plundering one's own, a party-owned, repeatedly repaired captured, or player-created target cannot generate NPC bonus loot. Target `encounterLifeId` and `plunderCommitted` identify the single authorized source generation. Reservations prevent two parties from independently plundering the same inventory. Surrender, witnesses, jurisdiction and mission context determine legality and reputation; membership alone does not automatically assign the boarder's crime to every shared-reward recipient. Knowingly claiming illegal stolen goods can have disclosed legal consequences of its own.

### 28.3 System-wide party reward snapshot

At successful **plunder commit**, snapshot the boarding party and each member's authoritative presence. Include every member in the same `(campaignId, systemId, phaseId, instanceId)`—the same actual shared simulation of that system. Normal exploration uses one shared instance. A different archived/story instance is not the same physical space, even if its map label matches.

Distance anywhere inside that system, damage dealt, active input and boarding participation do not matter. A docked member at a planet/station in the system counts through the authoritative presence registry. A disconnected character also counts while their authoritative ship/presence remains there under normal reconnect/retreat rules; disconnect is not an automatic removal or exemption. A friend in another system, in committed transit, or in a separate historical instance does not count. Room-transfer ownership generations make boundary snapshots single-valued; a character is never in two systems at once.

The snapshot is immutable for that event. Joining the party or arriving after the commit does not backdate a share; departing after it does not remove one. Display a party receipt naming eligible members and reason for exclusions. This is the user's same-system sharing rule; do not add an activity/contribution filter during implementation.

### 28.4 Personal bonuses versus finite physical spoils

**Faction boarding rewards (owner approval 2026-12-01).** Use the standard boarding rarity roll and named champion rules. Within the rolled rarity, weight eligible faction equipment toward the target's operating faction using the outfit catalog's optional faction metadata. Boarding can yield Shadow equipment, including an eligible Unique on an ordinary Unique roll. Fitting requirements still apply. Recover a capped share of the ship's unspent ammunition as one finite stock in the boarding manifest. Claimed rounds can be carried and loaded into compatible mounts.

Each eligible snapshot member receives one independent ordinary boarding equipment roll from the target encounter's declared loot budget, including eligible personal ship certificates in rare specified tables. This instanced **bonus** is designed item generation, not a copy of the target's installed inventory. Its immediate entitlement is delivered to the owner; the physical item enters inventory only within collection range with capacity/collection enabled, otherwise it remains in a durable owner-tagged plunder-site cache/claim, even for a recipient across the system. No mission turn-in landing is required. A shared site-recovery task can transport those cached items; they do not teleport to a distant docked member's cargo. A docked member receives the immediate entitlement/notification and chooses collection or transport.

Separately, target physical cargo, installed salvaged items, actual credits and the hull retain exact quantities. All eligible members receive equal beneficial shares of a persistent **party salvage lot**. Physical credits split once, with indivisible remainders assigned by stable character ID. Cargo stays physically in the lot/container/transport until the group elects to allocate units, store them, or sell at a valid market. Split realized sale proceeds once according to the recorded shares, not hypothetical remote market value. Directly allocated goods cannot also pay a sale-value grant.

A captured NPC hull produces at most one actual hull claim. Offer three options: unanimous transfer to one eligible captain, unanimous sale and division of actual proceeds, or retain the jointly held claim for later. No last-hit ownership, random need/greed race, timeout consent, or N duplicate hulls. A transferee may voluntarily compensate others through existing funds, but the game cannot invent full hull value for everyone. Personal ship-certificate drops remain separate individual rewards.

Lot records name individual beneficial owners, so dissolving the party does not delete claims or transfer them to a new leader. Majority consent is insufficient for an indivisible hull; preserve it in recoverable claim custody until owners agree. Individual physical cargo units can be withdrawn up to a recorded share when division is meaningful, with deterministic rounding; withdrawing reduces the lot and remaining entitlement. Site destruction never silently multiplies or erases durable account records: declared danger can destroy the actual uncollected cargo, and the receipt records loss consistently. Indivisible ship custody can require a recovery/tow cost, not instant free active ownership.

Capturing a restricted hull does not grant hidden patron allegiance or a military commission. Sell, store, strip permitted equipment, or earn the required operation/fit license. Completely unownable scripted/ancient hulls explicitly yield permitted salvage, not a falsely promised player ship. Destroying a ship after its plunder commit cannot generate a second copy of the same cargo/bonus table.

### 28.5 Boarding/mining validation fixtures

Four-person party: A boards, B escorts, C mines far away in the same system, D is docked at a station there. All four receive independent boarding bonuses and recorded equal physical-spoil shares. E in another system and F in an archived instance receive none. Repeat with C disconnected but authoritatively present, then after C's retreat leaves the system. Verify exactly the appropriate snapshot, with no damage/activity requirement.

For a target with 1,003 credits, 100 ore units and one capturable hull, assert total physical outputs remain 1,003 credits, 100 units and one hull—not four times those quantities. A/B/C/D each have personal bonus items whose generation is logged separately. Crash on each side of plunder commit, reward delivery, cache collection, lot sale and hull transfer; retry cannot regenerate loot. Mine the same seam concurrently from two clients, then reconnect and reload the belt; reserve and rare-check sequence remain unchanged except for committed extraction.

### 28.6 Representative finite-deposit configuration

```json
{
  "schemaVersion": 1,
  "id": "deposit.meridian.training_01",
  "systemId": "system.meridian_spur",
  "generation": 1,
  "reserveMassKg": 12000,
  "extractionUnitKg": 100,
  "cycleSeconds": 4,
  "requiredToolTag": "mining.basic",
  "powerW": 3000000,
  "gradeTable": [
    {"oreId": "ore.iron_nickel", "weight": 700},
    {"oreId": "ore.titanium_bearing", "weight": 240},
    {"oreId": "ore.platinum_concentrate", "weight": 55},
    {"oreId": "ore.quantium40", "weight": 5}
  ],
  "respawn": {"kind": "activeSimulationCooldown", "seconds": 14400},
  "visualFamily": "asteroid.fracture.rocky_a"
}
```

One cycle consumes one fixed 100 kg unit from this reserve and produces 100 kg of the selected ore; the table weights total 1000 and express 70/24/5.5/0.5 percent. Mass/volume follow that ore's template; if cargo has no space, create one physical owner-tagged canister or pause extraction according to the selected policy. The tool cannot discard reserve and retry until a desirable grade appears. Store the committed extraction index and realized result atomically. M0 must register `extractOre` as a server-only finite-source operation, with power/heat/range validation; it is not an unrestricted `grantItem` effect.


## 29. First-release ancient-patron arcs and the technomage faction

### 29.1 Patron pull, chapters and discovery (owner decision 2026-11-27)

*This section replaces the earlier six-plus-six patron service arcs, which were never written, and the repeatable credential contracts that granted either compact to anyone. Detail, chapter outline, keep/merge/cut table and phases: [docs/plans/mission-design-plan.md](docs/plans/mission-design-plan.md).*

**Main branch.** The campaign's main branch is which ancient patron the captain aligns with, Vorlons or Shadows, decided by the captain's own choices across five season chapters (2258–2262) of canon-grounded story missions. The branch splits at the compact (from late 2259), runs through patron-specific routes in 2260 and early 2261, and ends at *Into the Fire* (Coriana 6, 2261), when both patrons leave and every compact becomes historical. Chapter 5 is shared and remembers the branch.

**Forks.** A mission has at most three decisions. Each is a real fork of two options (three at most); a step with nothing to decide is a single **Continue**. Every fork sets order against ambition, never good against evil:

- ◇ **Order**, the Vorlon question "Who are you?": duty, the rules, the long plan.
- ◆ **Ambition**, the Shadow question "What do you want?": take what you need, let conflict decide.
- Either side can be kind or cruel. Good deeds are not automatically Vorlon, and pirates are not automatically Shadow servants.

**Pull.** The option chosen gives pull on its side. Succeeding with the chosen approach gives the full pull (+2); failing gives half (+1) and the other side also takes notice (+1). Pull is personal, stored per pilot, and never shown as a number on a choice card.

**Choice cards** show only the credits, the pull marker (◇ or ◆) and the one named person who will remember the choice. Every other hidden score is removed or stays in the background and never appears on a card. The patrons' names stay hidden behind the two questions until the story reveals them (the Vorlons at *The Fall of Night*, late 2259; the Shadows at *Shadow Dancing*, 2260). Until then a broker's backer reads **Backer unknown**.

**Compacts.** Reaching a pull threshold brings that patron's broker to the captain in a social area, where the broker offers the compact (**Sign Vorlon compact** / **Sign Shadow compact**, or **Not yet**). The scene states what the compact opens (homeworld route, patron equipment, service fit) and the one-compact limit. A pilot who qualifies for both is approached by both. From 2260 the leading side's broker approaches regardless of the threshold, so mixed play never locks a pilot out. Each character holds at most one compact. Declining keeps the offer open. Nobody signs for a friend. **Patron fighters (owner 2026-12-11):** the Vorlon fighter and the Shadow fighter are comparable ships at the same price, 6,000 cr each (above the 4,800 cr Sun-Hawk), each sold only to its own compact's holders at its homeworld. **Patron finale (owner 2026-12-11):** Into the Fire (4.1) gives a compact holder who obeyed the patron a named gift instead of a random Unique: the Harmonic crystal core (Vorlon) or the Veil phase drive (Shadow), through the general reward field `rewards.namedGear`. When the patrons leave at the end of 4.1 the Vorlon and Shadow homeworld roads close for good; anyone inside is berthed at the road’s public origin, and earned ships and gear stay usable. **Rangers (owner 2026-12-11):** a pilot can join the Rangers in chapter 3: Marcus Cole offers two escalating escorts against a Shadow agent (Quiet Cargo, The Long Watch) to order-leaning or Vorlon-compact pilots, never to Shadow-compact holders, and finishing The Long Watch earns the White Star commission, claimed at the Minbar Shipyard (the 5.4 route stays). A Ranger who later signs the Shadow compact loses the commission and the White Star. A Shadow-compact holder never qualifies, including through 5.4. A Ranger who signs while flying the White Star keeps flying it until the next dock, where the Rangers take it back.

**Discovery.** Story missions are not listed on a terminal. Generated contracts are the exception (owner, 2026-11-27): each port's Contracts terminal, the old Mission computer UX, posts work for the faction that owns the port. The terminal is a list and one briefing (owner, 2026-12-19): every contract is a row with its whole picture, and the chosen one opens beside the list with an art banner that no text covers, the job, the threat, how it fails and what it changes. Background, route, full gear odds and payment terms sit under one section, and pay, the level picker and Accept always stay in view. The work is chosen from the system's live state (war, piracy, shortages, the frontier), and it pays credits, standing with the issuer and a local security or price effect (mission design plan section 4b). Story missions come from social areas: a person approaches the captain in the bar, or the captain talks to a specific person there. Canon characters can be those people in the years and places the speaker registry allows. If an active mission says to land somewhere, arriving there opens its next scene; no one opens a menu to continue a dialogue. The Journal (N) keeps active work, history and one lead toward the next chapter mission.

**Word of mouth (owner 2026-12-19; plan: `docs/plans/word-of-mouth.md`).** Every venue has a regular, and what they tell the captain is usable. A piece of **word** can open a third answer in a docked mission scene, be carried to one of the people who want it (telling one closes the others), settle an argument between two ports, or add to the missing-ships story that runs through all five seasons. Regulars also point at real shortages, prizes and fighting nearby, react to what the captain did, and explain who the powers are to a player who has never seen the show. Some word is dangerous to repeat; the cost is always shown before the choice. Every piece has a use, pays once, and never changes a canon outcome. Word is personal: in a shared mission, the pilot who heard it is the one who can use it. Telling never gives pull. A season limit is optional for each piece. Speakers care about what their own people care about.

**One venue conversation (owner 2026-12-19).** Talking to somebody in a venue is one conversation, not small talk beside word of mouth. The person stands in the room on the left. On the right, everything they say appears in one place and each reply replaces the last; the questions sit below it in one list, most useful first, with the "Who's who" explainers last. A reply that names a place carries its Navigate button. Anything with a price stays on its own card, showing what you get and what it costs before the choice. Job briefings keep their own screen.

**Side stories.** Side stories and generated contracts follow the same rules: forks with pull, a tie to the canon events of their chapter, discovery in social areas, and callbacks to and from the main story. Faction licences stay on the culture side stories.

**Validation.** Every mission is validated in game with the real-content sweeps, combat autoplay against per-chapter difficulty bands in the ship a player can expect to own, a whole-campaign branch sweep for both patrons and the unaligned route, and live browser checks of approach, arrival scene and reward screen (plan section 9a).

**Rewards.** Completion opens a result screen that shows, with emphasis, the credits, equipment, licences, permits (compact, haven), faction reputation, pull earned and who will remember the captain.

### 29.2 Patron routes (owner decision 2026-11-27)

Patron service is not a separate arc of extra missions. Three story missions carry patron-specific routes in one definition each, selected by the pilot's compact, with an unaligned route for pilots who signed neither:

| Mission | Vorlon compact | Shadow compact | No compact |
|---|---|---|---|
| *Shadow Dancing / Z'ha'dum* (2260) | Fly with the White Star line in the first open battle, then visit the Vorlon-space border | Carry Morden's package to Z'ha'dum and witness the White Star's dive | Rescue and salvage at Shadow Dancing |
| *Falling Toward Apotheosis* (2261) | The Vorlon order: keep silent before a planet-killer strike, or warn the colony | The Shadow order: jam a colony's distress beacon, or relay it | Evacuate by Sheridan's priority list, or paying passengers first |
| *Into the Fire* (2261) | Stand with the Vorlons, or with the younger races | Stand with the Shadows, or with the younger races | Hold the line, or strip the wrecks |

Obeying your patron gives pull on its side; defying it gives pull to the other side. Obedience is never free power, defiance is never free virtue, and no irreversible atrocity is forced through an unannounced success check. The patrons' brokers are Kosh (until his death in 2260) with the original intermediary Neris Quill for the Vorlons, and Morden with the original agent Hadrik Sorel for the Shadows.

### 29.3 How the branch ends

At *Into the Fire* the patrons leave, as in the series. Every compact becomes historical: homeworld routes close, compact equipment stays usable. A pilot who stood with the patron receives its parting signature outfit; a pilot who broke with it receives Alliance standing and Ranger regard. Chapter 5 is shared and reads the branch in its scenes and in the closing ledger.

Historical note: the six-mission Vorlon arc ("The Shape of Order") and six-mission Shadow arc ("What You Want") specified here before 2026-11-27 were never written and are withdrawn. The player can be voluntold what to do and feel a patron tightening control, but retains a difficult refusal path. Do not force an irreversible atrocity through an unannounced mission-success check. Opposing-allegiance friends may still trade, mine, and take neutral work together under campaign PvE rules; political conflict does not silently enable PvP.

### 29.4 Forbidden homeworlds: personal main-story access

Both **Z'ha'dum** and the **Vorlon homeworld** are present in the forty-system map. They are forbidden until a character signs the matching compact in their own broker scene (Section 29.1), and close again after *Into the Fire*. Each homeworld-bound pilot must have the server-issued personal unlock and valid allegiance at jump commitment and again at arrival/landing. A party leader's token, guest mission invitation, gifted item, stolen ship, or blind coordinates do not satisfy this condition. Display every participant's access status before readying a homeworld mission; provide border missions where unaligned guests can help instead.

Only controlled story/service areas are accessible after alignment. Speculative details of ancient homeworld interiors are labeled original adaptations. Defection revokes live access; the server cancels/re-routes an uncommitted jump and rejects a stale authorization at arrival through an authored safe border holding/recovery route. Do not strand a player inside a forbidden room after access revocation. Archived claims/replays require proof of that character's historical unlock and never reopen live homeworld travel.

These are storyline gates, not a hidden credit purchase or reputation grind. Canonical endgame conditions can close a homeworld later; a formerly granted token is not perpetual permission after the sponsor leaves or the world is destroyed. Pending claims retain the exact-destination archived landing rule.

### 29.5 Technomages and their haven planet

Technomages are a multi-species order using advanced technology to produce effects resembling magic; the lore describes withdrawal to a hidden refuge around 2259 [S19–S20]. It does not establish a conventional racial home planet open to visitors. Fulfill the user's requested planet through an explicitly original adaptation: **The Veiled Refuge**, a hidden haven world in the Outer Veil system, serving as a restricted enclave rather than claiming a named screen-canon homeworld.

*Owner, 2026-11-27:* the four technomage missions are consolidated into one chapter-2 story mission, *The Geometry of Shadows*, in which Elric directs the captain to escort the mages' withdrawal; completing it grants the personal haven token, and one side story (*A kindness without an audience*) follows it. The historical four-step plan follows. Four-step arc: **A Disturbance in the Manifest** (protect a disguised mage's cargo and learn something is unusual); **The Pilgrims' Wake** (survey a safe route and escort a withdrawal convoy); **Leave No Beacon** (recover exposed navigation records, protect witnesses, and earn the personal haven token at an accessible exterior-port debrief); **A Place Apart** (after personally earning trust, navigate the authorized route, land at the haven, and receive a bounded equipment commission). These missions span 2259/2260 after an earlier encounter can foreshadow the order. Successful assistance is the deterministic access path; random chance cannot withhold the only invitation.

Haven access is personal and bound to the earned quest token; a friend may help exterior escort stages but cannot automatically follow an unearned secret route. The port offers a market-sized curated selection, not unlimited mage implants. Alien guests remain pilots, not instant full technomages. Extended lore links mage technology to unsettling origins; advanced content can reveal that ambiguity without inventing a free fully transferable Shadow interface [S20].

| Exotic outfit | Gameplay effect using registered mechanics | Limits / cost |
|---|---|---|
| Mirage projector | Deploys sensor-echo/decoy entities and visual false signatures | Energy/heat, duration, scan counterplay; no player duplication or real damage from illusions |
| Veil lattice | Reduces lock quality and effective detection signature | Cannot hide weapon fire indefinitely; visible close-range silhouette, power demand |
| Homunculus survey drone | Remote sensor/probe entity for anomaly or route work | Range, tether/data rules, replaceable loss; not an omniscient camera |
| Aegis pattern controller | Unusual presentation for interception/defense support | Coverage and saturation limits; no universal immunity |
| Mnemonic cargo seal | Improves evidence/tamper detection and cargo protection | Utility slot and price; no fabricated legal permission |
| Woven repair module | Slow limited hull repair outside sustained combat | Consumes repair material, heat and time; no infinite self-heal |

Each item has original game nomenclature, provenance, configuration, a fit/inspect icon, and visible model/effect only where appropriate. Decoy entities, drones, signature modification and repair consumption must be registered shared mechanics before content workers use them. The first-release exotic set is four core items (mirage, veil, survey drone, repair); others can follow. The haven illustration uses dark stone/metal terraces, controlled luminous geometric patterns, an ambiguous apparent skyline, and conventional landing cues under the original-CGI art bible.

### 29.6 Worlds align as the main story progresses

World state separates **native culture**, **civil government**, **actual controlling authority**, **covert patron influence**, and **public ancient alignment**. A Shadow-influenced Centauri colony still has Centauri inhabitants and civic institutions; it does not become populated by Shadows. A Vorlon-aligned port need not sell unrestricted Vorlon military technology.

Each alignable world starts `uncommitted` or a documented preexisting hidden influence state, then can become `contested`, `shadowAligned`, or `vorlonAligned` through authored chapter events and approved mission outcomes. Homeworlds retain their intrinsic patron identity from the start. Public map colors reveal declared alignment; hidden influence stays hidden until discovered. Avoid presenting a list of historical world allegiances as canon when these campaign alignments are original adaptations.

| Historical phase | Alignment behavior | Gameplay effect |
|---|---|---|
| 2258 opening | Public distance; brokers and secret pressure | Subtle contacts, rumors, mostly civil-faction traffic |
| 2259 consolidation | Some worlds become contested/influenced; service bargains offered | Contraband definitions, inspections, mission opportunities and prices change |
| 2260 proxy escalation | More border worlds openly back a patron; coalition pressure rises | Allied patrol support, hostile interceptions, restricted markets, regional frontlines |
| Early 2261 finale | Author-selected culmination of both influence networks and openly escalating ancient intervention | Evacuation, siege/escort routes, major faction confrontations and irreversible story choices |
| After finale | Ancient withdrawal and surviving proxy obligations | Declarations dissolve or become legacy states; civil governments, losses and relationships persist |

Global polarization belongs to shared campaign state, never separate invisible maps for each player's personal allegiance. Personal patron choice does not automatically flip a home port for everyone. Scope every alignment change with expected world-state version and journal it once. Competing mission outcomes on the same world use a reserved authored milestone/choice slot; the losing or stale run offers an explained alternate local outcome, not a race to silently overwrite the world. Replays and procedural loot cannot change alignment. Any material shared-world choice follows affected-party consent/owner chapter rules already defined.

Services, customs, encounters, traffic skins, local job pools, legal standing, market modifiers and approved landing-art epoch are derived from that world state. Map previews explain changed route risk and access before departure. Never convert all planetary residents into hostile targets, or block every recovery/trade port and soft-lock an opposing captain. Preserve at least one reachable neutral earning/repair route for each legal build and allegiance. Finale gates are deliberate campaign milestones; worlds do not polarize because a friend missed a week of real time.

### 29.7 World access and influence record fixture

```json
{
  "schemaVersion": 1,
  "id": "world.crestfall_estate",
  "systemId": "system.crestfall_estate",
  "nativeCultureId": "culture.centauri",
  "civilGovernmentId": "government.centauri.house_estate",
  "controllingAuthorityId": "faction.centauri",
  "worldStateVersion": 1,
  "patronState": "uncommitted",
  "hiddenInfluence": {"shadow": 15, "vorlon": 0},
  "allowedPatronTransitions": ["contested", "shadowAligned", "vorlonAligned"],
  "transitionPolicy": "authoredMilestoneOnly",
  "artEpochId": "epoch.peace"
}
```

Hide undiscovered influence from client replication. A version-checked `setWorldPatronAlignment` action is available only to approved authored milestones and emits one derived-service/market/traffic/art update. Restricted homeworld route predicates require `character.patron == destination.patron` plus that character's earned main-story access token and the destination's current live-world availability. Generic reputation, equipment rarity, physical coordinates or a party leader's predicate never replace those checks.


## 30. Refined Chrome runtime and framework decision

### 30.1 Retained stack, evaluated alternatives

Retain **Babylon.js + TypeScript + Vite**, **Colyseus + Node.js + secure WebSockets**, **PostgreSQL**, and shared engine-independent CPU simulation. This is the best current fit for the project's integrated browser-game needs and existing contracts, not a claim of measured supremacy on every GPU. Babylon.js maintains WebGPU/WebGL support [S01]. PlayCanvas is a credible full-engine alternative [S24]; Three.js is a capable rendering library but requires more assembled game infrastructure [S25]. No engine supplies this game's loot, boarding, persistence or story semantics automatically.

Before freezing the renderer, M0 compares a representative Babylon scene against the actual requirements: cockpit, station, four ships, beam/pulse effects, streamed GLB, and one landing overlay. Only if it fails a concrete gate should a matched PlayCanvas spike be commissioned. Compare identical assets, resolution, effects, loading and physical devices; framework marketing and a headless screenshot are not benchmarks. Do not mix two rendering engines in the product.

### 30.2 Chrome-first support matrix

Current stable **desktop Google Chrome is the primary acceptance runtime**. Record the exact tested version at release; “Chrome supported” never means every OS/driver combination is guaranteed. Hardware-accelerated WebGL 2 is the common supported fallback; WebGPU is preferred where feature checks and initialization succeed. Contemporary Chrome documentation shows platform-specific WebGPU rollout and changing features [S21–S22]; avoid inferring universal support from an old overview.

| Platform class | Required first-release representative coverage | Backend policy |
|---|---|---|
| Windows PCs | Supported Windows 10/11 Chrome configurations; integrated Intel/AMD and discrete NVIDIA/AMD examples | Test WebGPU and WebGL 2 where available |
| macOS Apple silicon | At least one current supported M-series configuration | Same gameplay on both available paths |
| macOS Intel | At least one supported Intel-Mac/Chrome configuration | Do not assume the same backend/performance as Apple silicon |
| Linux desktop | A supported distro/driver example with Intel, AMD, and NVIDIA coverage recorded as machines become available | Detect actual adapter; WebGL 2 fallback is binding |
| ChromeOS | Secondary target after desktop floor passes | Device capability and input support measured |
| Android/iOS/mobile browsers | Deferred product tier | No launch guarantee; iOS browser branding is not proof of desktop Chrome graphics behavior |

Missing physical combinations remain outstanding coverage, never fake passes. A software-rendered automated run can validate startup/protocol but cannot certify GPU performance. Power preference is an adapter-selection hint; the browser/OS controls integrated/discrete GPU choice. Do not require unsafe browser flags, blocklist bypass, or an RTX-class card. Use normal Chrome profiles over HTTPS; avoid platform-native client dependencies.

### 30.3 Startup, recovery, and dual-backend content

Startup: expose status → check secure context/API → request adapter/device → verify features/limits → initialize engine/scene → compile critical shaders and load/transcode representative assets → render a valid frame. Catch absence, null adapter, rejected device, timeout, shader/asset failure and device loss. If WebGPU fails, dispose partial resources and create a **fresh WebGL 2 engine, scene and GPU resources**, replacing the canvas if required. The engine does not switch already-created GPU resources in place. If both paths fail, show an actionable error and safe diagnostics rather than a blank canvas [S01, S21].

All shipped materials, custom shaders, mining beams, rare-ore cues, decoys, jump effects and attack telegraphs need a checked WebGL 2 path, including a visual fallback for optional GPU-compute effects. Collision, mining yield, loot randomness and AI run on the server/shared CPU rules, never WebGPU-only compute. A lower effect tier cannot hide a gameplay threat.

On context/device loss, retain server authority, neutralize unsafe local inputs, rebuild or fall back, then resynchronize; never duplicate a claim, extraction or board action during recovery. Test resize/high-DPI, focus loss, integrated GPUs, context loss and content-cache updates. Record browser/OS/GPU/driver/backend/quality/scenario seed and frame p50/p95/p99. Existing Section 16 targets remain hypotheses until physical testing.

### 30.4 Server durability performance gate

The v1 durable-per-room-per-tick journal is a correctness-first baseline, not a guaranteed affordable operation. Include transaction/flush latency in end-to-end tick publication budgets. Profile multiple rooms, mining ticks, simultaneous reward generation and loot reveals with real durable database settings. Monitor event-loop delay, journal backlog, p95/p99 publication delay and recovery time.

If it misses the 30 Hz target, the coordinator must choose a documented bounded group-commit or durable-log/projection design through an ADR before expansion. Define the committed frontier, maximum uncommitted window and backpressure; irreversible ammo/ore/reward/ownership claims are published only with their required durability. Keep idempotent recovery and single ownership. Optimize serialization/instances before assuming a language rewrite or switching game engines solves database latency.

## 31. Revision 1.1 review, dependency changes, and acceptance

### 31.1 Conflicts corrected

| v1 conflict/gap | Refined decision |
|---|---|
| First campaign only foreshadowed ancient patrons | Both six-step service arcs ship in the first campaign; finale remains a later authored act |
| 18–24-system first release versus user's requested scale | Exactly forty configured, connected systems in first release, with documented story gates |
| Mining deferred and no ore economy | Mining, finite deposits, rare ores and market sales are first-release professions |
| All rewards treated as cash/unique first clear | Ordinary individualized equipment/hull rewards are repeatable; story permissions remain authored |
| One friend's completion could imply everyone was paid | Per-character exact-destination landing/debrief gates all mission base pay/loot/story grants |
| Old activity filter incompatible with system-wide plunder sharing | Boarding snapshots include every same-system-context party member without contribution filters |
| Personal loot could be confused with copying captured cargo/hulls | Budgeted personal bonus generation is separate from conserved shared physical spoils |
| Full inventory and disconnected players risk lost loot | Sealed persistent mission entitlements and destination/site storage with receipts |
| Homeworld access could be borrowed from party leader | Each pilot needs their own matching main-story allegiance token; no guest/follow bypass |
| No world-level polarization model | Separate civil identity and patron influence/alignment, versioned shared changes and finale states |
| Technomage home planet assumed to be canon | Lore-grounded order plus explicitly adapted hidden haven world and bounded exotic equipment |
| “Cross-platform” lacked concrete primary runtime gates | Chrome-first physical device matrix, dual-backend startup/asset/recovery checks |

### 31.2 Updated dependency order

Preserve W0→G1→G2→faction/content expansion. **Before parallel reward/mining/boarding work**, freeze item-instance identity, physical-unit conservation, loot table/pity sequencing, reward/claim transaction boundaries, presence snapshots, landing predicates, patron-access authorization and world-alignment state. Then independent workers can implement distinct modules against those contracts.

| Task | Precise deliverable | Must depend on | Acceptance |
|---|---|---|---|
| LOOT-CONTRACT-01 | Item instance/table/entitlement and source-pool schemas | Identity/save/fit contracts | Ordinary vs story pools and every reference validate |
| LOOT-ROLL-01 | Independent seeded rolls and pity sequencing | LOOT-CONTRACT-01 | Monotone odds fixtures, no forbidden candidates, no reroll on retry |
| QUEST-LAND-01 | Sealed rewards and per-player exact-destination claim | Mission/journal/loot contracts | Each participant lands separately; cargo success and full bags handled |
| BOARD-SHARE-01 | Presence snapshot, one plunder commit, personal bonuses and conserved lots | Combat/presence/ownership/loot | Distant and docked party members share; 1 hull stays 1 hull |
| MINE-EXTRACT-01 | Finite asteroid cycle, rare checks, ore cargo | Power/weapon/ore/save contracts | Concurrent extraction, low/high frame rates and reload conserve units |
| MARKET-ORE-01 | Ore buy/sell/demand tables and shared-sale settlement | Economy/ore/lot contracts | Actual transport and single sale; useful miner net income |
| ACCESS-PATRON-01 | Personal allegiance tokens and homeworld jump/arrival gates | Story/route/auth contracts | Leader/guest/coordinates/stolen hull cannot bypass |
| WORLD-ALIGN-01 | Versioned world patron state and derived services/encounters/art | Chapter/mission/world contracts | Replays cannot flip worlds; conflicting writes resolve visibly |
| STORY-VORLON-01..06 | One bounded mission packet and implementation per stage | Approved arc/loot/access/world contracts | Personal progression and first-release service reward |
| STORY-SHADOW-01..06 | One bounded mission packet and implementation per stage | Same | Coercion and refusal branches, no accidental access grant |
| STORY-MAGE-01..04 | Encounter, assist, route secrecy and haven debrief | Story/access/exotic registered mechanics | Earned haven, useful bounded outfits, guest restrictions clear |
| MAP-40-01 | Forty system records and canonical/inspired metadata | Section 32 graph and access contracts | Connected graph, correct counts, homeworld separation and no gated shortcuts |
| CHROME-GATE-01 | Physical matrix startup and performance report | Renderer/asset startup ADR | Actual checked backends and explicit missing coverage |

In G2 add one mining cycle, one disable/boarding with a docked party member receiving a share, and separate personal mission landings. In M3 add all four alien acquisition arcs. **M4 is now the first campaign release content gate**: all forty systems, six main-spine missions, both six-mission ancient service arcs, four technomage missions/haven, randomized equipment/hull loot, mining, boarding, player trade/gifts and law-aware PvP. Later acts are M5. Art reference work may run alongside data/engine development, but final new exotic effects need registered mechanics and dual-backend acceptance first.

### 31.3 Required new tests and fun evidence

1. Four pilots finish a mission: each has a different persisted roll; only A lands, so only A can reveal/use loot. B/C/D later land independently and claim once, even after a server restart.
2. Delivery cargo has not arrived: early docked helpers see pending delivery, not successful loot. Carrier delivers; helpers still docked may claim. A helper who left must land again.
3. A story guest earns ordinary gear at the mission's band but gains no skipped prerequisite, allegiance, homeworld token, or bound signature reward.
4. A boards while B is far away, C mines and D is docked in the same system: all share. Two physical ships cannot be created from one captured hull. Separate-instance/transit friends do not qualify.
5. Ore mass, rare-check sequence, cargo volume and sale proceeds survive concurrent mining, full holds, jettison and reconnect without duplication.
6. Odds sum to one, difficulty/depth improve Rare+ distribution monotonically, independent recipients are not forced identical, and pity is ordered by generated reward sequence.
7. Each homeworld route rejects an unaligned guest at jump, arrival and landing even with coordinates, an invitation or an allied ship. Both destinations exist and become usable for the correctly aligned captain.
8. World alignment changes patrols, market/art state and route risk together; original civil identity remains. Competing outcomes, archived replay and delayed claims cannot overwrite live history.
9. The identical mission/mining/boarding scene works in Chrome on both available GPU backends with equivalent mechanics and readable effects. Software/headless success is not a performance pass.
10. Playtest mining discovery, disabling-versus-destroying choices, a shared plunder receipt, and separate loot reveals. Measure whether pilots celebrate useful differences, still buy chosen equipment, and can earn through trade/mining without combat grinding.

All revised mechanics are design commitments and acceptance criteria, not claims of implemented validation. The integrated revision received separate gameplay and technical reviews; Sections 31.4–31.5 record the resulting contract fixes and remaining implementation validation. Do not claim universal framework superiority or tested fun.


### 31.4 Independent iteration findings and binding resolutions

Two GPT 6.1 Terra reviews checked the integrated revision: one covered rewards/gameplay, the other cross-room technical contracts and Chrome. They identified specification gaps, not measured failures of an implementation. The coordinator incorporated these closures into the current rules; Section 35 adds the requested Windows/app environment instructions. Implementation evidence is still required.

**A. Loot progression and affix generation.** Normalize quality across the whole input domain: `qualityScore = 4 × (difficultyIndex + 0.5 × storyDepthIndex) / 6`, for validated indices in 0..4. This preserves the five-row interpolation and ensures increasing either input raises the score until both reach maximum. Rare+, Epic+ and Relic tails are nondecreasing for every legal one-step change; Rare+ increases throughout the domain. Every row/table, category normalization and fallback is validated.

Version item pools and affix rules explicitly. Initial affix counts: Common 0; Uncommon 1; Rare weighted 1 or 2; Epic 2; Relic 3. Select a compatible base template, then weighted legal affix combinations without replacement under the template's fixed budget. Each affix declares affected stat, closed numeric range, sampling distribution, cost, applicability/exclusion tags and any linked penalty. Defaults use uniform integer sampling in declared authoring units; example efficiency is a 4–8% power reduction, accuracy a 5–12% spread reduction, extended magazine +10–20% rounds with a linked mass cost. These are provisional bounded modifiers, not universal effects on every item. Mutually exclusive/undefined combinations fail validation. Use at most eight deterministic attempts, then a known valid same-band fallback. A ship certificate samples a permitted playable hull, condition and compatible predefined/rolled variant from its own pool, not arbitrary gun affixes attached to a ship. Persist all realized values; gifting and updates never roll them again.

**B. Concurrent claims and branch choices.** Different runs may legitimately create ordinary rewards for the same authored step. At personal debrief, insert the cross-run first-completion claim with conflict-do-nothing: only the transaction that inserts it grants the first flag/license/signature; a conflict must not roll back that run's independent ordinary loot/base pay. Serialize claims per character and reserve irreversible personal branch choices so a second run cannot silently select a conflicting allegiance. A conflicting completed run debriefs transparently as an ordinary replay. Section 38 permits only the reserved step/lineage intent to apply its story choice; a pending sealed intent prevents a competing historical progression run. Test out-of-order/simultaneous landings and retries.

**C. No inaccessible destination or unlock circularity.** At admission and late join, validate the participant's exact mission destination access as well as mission-space access. A forbidden-homeworld/haven destination makes an unqualified guest incompatible with that run; offer an exterior mission with its own accessible destination instead of borrowing another pilot's key. Patron step 3 debriefs at an accessible non-homeworld port and grants personal allegiance/access there. Technomage step 3 likewise grants the haven token at its own accessible debrief; step 4 then visits the haven. A previously earned sealed entitlement can use a non-combat CLAIM_ARCHIVE of the exact destination after live access is revoked, provided that character's historical token proves prior personal access. Section 38 supplies authenticated entry from an accessible exterior archive/border and safe return even after ship loss. No-token friends cannot enter that archived restricted port merely to claim a bonus.

**D. Shared world outcome versus delayed personal turn-in.** The consented, version-checked shared outcome (including any world alignment change) commits once with successful shared mission resolution, not once per later landing. Personal debriefs apply only personal rewards/flags and cannot repeat the world transition. Reserve the authored world-milestone slot and expected world version; a stale/conflicting run gets its explicitly authored alternate outcome, not a silent overwrite. Show materially changed mission terms before commitment where possible. Replays never mutate live patron state. An owner chapter transition still requires its deliberate confirmation.

**E. Finite salvage allocation and remote collection.** For each fungible stack of N physical units and K eligible owners, assign `floor(N/K)` units each and one remainder unit to the first `N mod K` stable character IDs. Thereafter individual unit balances are exact, not re-rounded on withdrawal. Lock/version a lot across withdrawal, transport, destruction and sale. Unique installed items and captured hulls remain single indivisible jointly owned claims until unanimous affected-owner allocation/sale; split actual sale proceeds with the same integer-remainder rule. Physical loss extinguishes the corresponding actual units/balances and records the loss; it never creates replacement credits automatically.

At plunder commit, realize each personal bonus and grant its owner an immediate entitlement/receipt. Insert a physical item into that owner's ship only when the ship is within the declared collection radius, has capacity and has enabled collection. Otherwise create a tagged plunder-site cache, including for pilots across the system, docked members and full holds. This is immediate shared entitlement without equipment teleportation. No mission landing is required to collect that space loot. Site cargo risk is shown before collection; durable receipts record actual survival/loss, not a magical replacement inventory. Ship certificates are personal bonus objects; the target's actual hull remains one separate claim.

**F. Campaign ledger and cross-room ordering.** Wallets, inventory ownership, trade reservations, escrow, entitlement claims, world milestones and party/presence identity are campaign-level authoritative records, not freely writable fields inside room snapshots. In the initial single-host server, one campaign transaction service provides unique operation IDs, deterministic lock ordering/version checks and PostgreSQL transactions. A transaction writes all affected records plus a sequenced transactional outbox entry atomically. It can include multiple characters/rooms; a room's local tick is not a competing source of wallet truth.

Each affected room consumes committed external-ledger events at tick boundaries with its applied sequence/version. Durably journal each external operation ID, global sequence, applied room tick and intra-tick order in that same committed room tick batch; dependent publication waits until this mapping is durable. Replay applies the event at exactly that recorded tick/order rather than at a newly convenient time. Checkpoints record the applied frontier, and recovery after outbox delivery but before checkpoint uses the ordered tick mapping. Replay deduplicates external operations and never overwrites canonical wallet/inventory projections with stale checkpoint values. Dependent actions wait for the required committed version; unrelated flight may continue within the declared input window. Offline recipients see the committed record on reconnect. Crash after database commit but before notification re-delivers the outbox event exactly once in effect. Cross-room gifts, simultaneous opposite trades, attacker migration and payouts must preserve this ordering. Per-room combat journal and campaign outbox reference the same committed operation rather than each minting a transfer.

**G. Presence, party and landing linearization.** Use a campaign authoritative membership/presence registry, not map heartbeat data. Its states include `inSystem`, `docked`, `transit`, and `absent`, with room/ship generation and monotone version. Boarding completion atomically snapshots committed membership plus presence with the plunder reservation/event and creates each recipient's bonus/lot share once. Docking, joining/leaving, departure and retreat are ordered against that transaction; display lag cannot change eligibility. A disconnected pilot counts only while a valid inSystem/docked presence remains, without an activity check.

Mission claim conditionally reads the character's exact server-owned destination docking ID/generation/version and the sealed entitlement in the same campaign transaction. Shared success racing an undock either sees the still-docked character and claims before committed departure, or sees departure and waits for the next landing. No stale UI state grants rewards. World/loot commits publish external-ledger changes to active rooms through rule F.

**H. Version negotiation and denied arrivals.** Join/reconnect negotiates protocol version, client build compatibility, shared-simulation hash/version and content hash—not art hash alone. Reject/update incompatible cached clients before inputs/prediction. Pin replay code/content per journal generation; updates require a documented maintenance/migration boundary.

When a committed jump's destination access becomes invalid, resolve the same ship's ownership/transfer generation into an authorized source-side/border holding location and offer a return route. Atomically release destination reservation, preserve cargo/escrow and journal the denial; no unauthorized landing, duplicate ship, stale presence or secret-world coordinates leak. Do not charge a second jump cost for this recovery. Apply the same protocol to restricted haven/archive access; mixed-eligibility parties see denials before departure wherever possible.

**I. PvP attribution, boundaries and escrow ordering.** A player-destruction prize requires a lethal damage chain rooted in a player action: direct hit, tracked player damage-over-time or an explicitly recorded player-caused ram/collision. An independent NPC/environment final kill after a trivial unrelated player poke does not qualify. For a qualifying player-caused death, rank only the player actions recorded as contributing to that lethal causal chain, then choose their greatest actual recent hull-damage contributor, with stable event/character tie-break; if only one player roots/contributes to the chain, that player receives the prize; snapshot that recipient, victim ship generation and escrow at destruction. Credit goes to the character ledger even if the attacker has jumped/disconnected. Legal status is evaluated separately from entitlement to this transferred prize.

Freeze attack ID, attacker/victim ship generations, per-victim legal snapshot (including area collateral), and admission time. Protected **PvP** docking/arrival volumes block incoming/outgoing player projectile, beam, blast, damage-over-time and intentional-ram damage at impact. Existing warned mission exceptions apply only to authored NPC/story effects, never an implicit first-release PvP safe-zone exception. A missile launched legally outside cannot damage a now-protected target. No invulnerable firing from inside the volume; unblocking an attack uses its original legal evidence, not retroactive declaration toggles.

Launch reserves escrow in the campaign wallet transaction after prior trade reservations; reject/retry stale wallet versions. Safe dock releases it once; destruction consumes it once before insurance/recovery costs; authoritative docking/damage order chooses the outcome if simultaneous. The fixed ship-generation stake may be zero and never changes because a gift arrives mid-flight. No duplicate physical-credit drop or insurance payment includes the same escrow. Incident penalties aggregate per combat episode/victim/severity rather than every tracer; lawful self-defense/assistance targets only the recorded aggressor. A pirate can surrender/pay a disclosed fine or complete visible remediation work; leaving/logging out does not erase recorded reports.

### 31.5 Revised design-review status

The integrated revision received separate gameplay and technical reviews identifying nine gameplay and six technical P1 gaps. Follow-up checks tightened lethal-chain-only PvP attribution and exact external-ledger applied-tick replay ordering. The closures above address those implementation-facing rules; the Windows/app setup guide also received a technical consistency check. Counts summarize review findings, not a claim of tested software. The first-release content arithmetic remains 6 main-spine + 16 alien acquisition + 6 Vorlon + 6 Shadow + 4 technomage = 38 authored units. The forty-system graph and probability arithmetic are mechanically checked; Chrome/device performance, economic balance, actual art fidelity and player enjoyment remain untested gates.


## 32. Forty-system launch galaxy and progressive allegiance map

### 32.1 Fixed scope and lore policy

Choose **40 systems for the first campaign release**. They form one curated connected campaign map; later expansions may add regions, but release acceptance cannot substitute “a generator could eventually make forty” for forty configured, usable system records. All forty exist from the beginning of the campaign, although discovery and narrative access vary. Both ancient homeworlds and the technomage haven are included.

Map labels can use a known destination world as the system's familiar name: “Proxima / Proxima III” is not a claim that a planet itself is a star. Sol contains Earth/Mars/Io destinations; Epsilon contains Babylon 5/Epsilon III. Graph distances are game topology, not a canonical astronomical chart. `R` below means a reference-backed Babylon 5 anchor whose precise screen/licensed provenance is recorded during authoring; `I` means an original inspired system, not established canon [S15, S26]. Original station, port, ore-belt and route details are labeled adaptations even inside an R system.

### 32.2 Complete system roster

The numeric map key below is a compact alias for a stable `systemId` in the compiled pack. Culture/control and patron alignment remain separate fields. Region headings indicate game geography, not guaranteed political ownership of every border world.

| Key | Map label / stable system ID suffix | Region / baseline identity | Source | Distinct gameplay purpose |
|---:|---|---|:---:|---|
| 01 | Epsilon / `epsilon` | Neutral; B5/Epsilon III | R | Opening hub, diplomacy, signal mysteries | |
| 02 | Ross 128 / `new_harbor` | Neutral commercial crossroads; real star | I | Safe early trade and shared storage | |
| 03 | Tau Ceti / `wayfarer` | Neutral frontier interchange; real star | I | Mixed-faction contracts and rescues | |
| 04 | Sector 14 / `riftwatch` | Neutral survey boundary | R | Frontier exploration and ancient rumors | |
| 05 | Sol / `sol` | Earth Alliance | R | Earth/Mars markets, heavy industry, civil politics | |
| 06 | Proxima / `proxima` | Earth Alliance; Proxima III anchor | R | Major colonial trade and later blockade work | |
| 07 | Deneb / `arcturus` | Human routes; Deneb IV anchor | R | Long-haul commerce and passenger demand | |
| 08 | Orion / `carthage_reach` | Earth industrial frontier | R | Industrial goods, ship parts and salvage | |
| 09 | Vega / `meridian_spur` | Human freight corridor | R | Starter mining belt and trading tutorial | |
| 10 | Procyon / `farpoint_relay` | Human outer relay; real star | I | Navigation loss, remote transport, haven lead | |
| 11 | Centauri Prime / `centauri_prime` | Centauri core | R | House patronage and Sentri outfitting | |
| 12 | Ragesh / `ragesh` | Centauri/Narn dispute; Ragesh III anchor | R | Agriculture, conflict relief, disputed cargo | |
| 13 | Beta Hydri / `vesari_gate` | Centauri trade approach; real star | I | Customs, passenger work, first house contact | |
| 14 | Delta Pavonis / `selari_crossing` | Centauri commerce; real star | I | Luxury trade, auctions, intelligence | |
| 15 | Gamma Pavonis / `crestfall_estate` | Centauri house holdings; real star | I | Estate contracts, debt, proxy alignment | |
| 16 | Capella / `silaris_foundry` | Centauri industrial colony; real star | I | Plasma outfit supply and military demand | |
| 17 | Narn / `narn` | Narn homeworld | R | Frazi access, occupation/relief story states | |
| 18 | Gorash / `gorash` | Centauri supply/Narn conflict frontier; Gorash VII | R | Reconnaissance, supply attacks, war salvage | |
| 19 | Sigma 957 / `sigma_957` | Mysterious survey frontier | R | Exceptional discovery and rare-ore risk; protected ancient mystery | |
| 20 | Ventari / `kar_desh_belt` | Narn frontier | R | Hazardous commercial mining and escort | |
| 21 | Quadrant 14 / `gthar_approach` | Narn border logistics | R | Relief routing, cargo protection, resistance | |
| 22 | Minbar / `minbar` | Minbari core | R | Diplomatic access, Flyer/Nial commissions | |
| 23 | Valen's Passage / `valens_passage` | Minbari religious/survey frontier | I | Ranger-adjacent work and ancient-route clues | |
| 24 | Sigma Draconis / `luminous_reach` | Minbari trade/science; real star | I | Survey instruments and precise courier work | |
| 25 | Psi Draconis / `teshar_gate` | Minbari controlled approach; real star | I | Evidence-based border diplomacy | |
| 26 | Sector 83 / `silent_spire` | Minbari-adjacent frontier | R | Quiet reconnaissance and disputed signals | |
| 27 | Zhabar / `zhabar` | Drazi homeworld | R | Sky Serpent supply and Freehold contracts | |
| 28 | Zagros / `zagros` | Drazi border colony; Zagros VII anchor | R | Blockade/evacuation and convoy work | |
| 29 | Fendamir / `green_anvil` | Drazi industrial/mining | R | Modular outfitting, cheap maintenance, ore | |
| 30 | Krindar / `split_crest` | Drazi commercial rivalry | R | Escort competition and cargo disputes | |
| 31 | D'Grn / `thorn_pass` | Drazi contested border | R | Dangerous trade, raiders, alignment pressure | |
| 32 | Brakir / `brakir` | Brakiri commercial region | R | Financing, market variety, corporate jobs | |
| 33 | Markab / `markab` | Markab world and later historical crisis | R | Aid, quarantine, later abandoned-world state | |
| 34 | Vreetan / `vreetan` | Vree region; expanded-lore anchor | R | Sensors, unusual salvage, nonhuman trade | |
| 35 | Mokafa / `copper_exchange` | Independent League interchange | R | Neutral market, gifts/trades and fallback repairs | |
| 36 | Vorlon Approach / `vorlon_approach` | Restricted ancient border | I | Warning perimeter and allegiance verification | |
| 37 | Vorlon Homeworld / `vorlon_homeworld` | Vorlon core | R | Forbidden until personal Vorlon main-story alignment | |
| 38 | Z'ha'dum / `zhadum` | Shadow core | R | Forbidden until personal Shadow main-story alignment | |
| 39 | The Rim / `outer_veil` | Hidden technomage route | R | The Veiled Refuge haven planet and exotic outfits | |
| 40 | Ikarra / `silent_archive` | Unclaimed ancient ruins | R | Mage-token-gated optional end-of-first-act exploration and loot | |

There are 30 reference-backed anchors (R) and 10 original inspired systems (I) in this roster. Naming pass 2026-12-04: ids are unchanged; display labels moved to Babylon 5 canon names where canon has a fitting place (Sector 14, Deneb, Orion, Vega, Ventari, Quadrant 14, Sector 83, Fendamir, Krindar, D'Grn, Mokafa, The Rim, Ikarra), otherwise to a real Milky Way star (Ross 128, Tau Ceti, Procyon, Beta Hydri, Delta and Gamma Pavonis, Capella, Sigma and Psi Draconis); each of those is tier I with a real-star note in its region. Colony and port names such as New Harbor, Cutter Anchorage, Vesari, Selari and Crestfall stay under the new labels. Verify that count mechanically rather than letting sources silently reclassify an authored location. Names/coordinates do not assert ownership of an entire star by a species in canonical lore.

### 32.3 Complete baseline route graph

Pairs are bidirectional jump-route edges using the table keys. Use this exact graph as the baseline fixture; gates can hide/deny edges but may not create a shortcut accidentally. Open/closed flags and discovered status are separate from an edge's existence.

```json
{
  "id": "galaxy.free_captain.launch40",
  "schemaVersion": 1,
  "systemCount": 40,
  "edges": [
    [1,2],[2,3],[3,4],
    [2,9],[9,8],[8,6],[6,5],[6,7],[9,10],
    [1,13],[13,14],[14,11],[11,12],[14,15],[15,16],
    [3,20],[20,21],[21,17],[17,18],[18,19],
    [4,26],[26,25],[25,24],[24,22],[22,23],
    [3,31],[31,30],[30,27],[27,28],[30,29],
    [1,35],[35,32],[32,33],[32,34],
    [23,36],[36,37],[19,38],[10,39],[39,40],
    [2,35],[9,13],[3,14],[20,31],[25,30]
  ],
  "homeworlds": {"vorlon": 37, "shadow": 38},
  "havenSystem": 39
}
```

No route line grants access. Homeworld entry still requires each character's matching personal main-story allegiance; passing the approach system does not authorize the next jump. The haven route and its optional Silent Archive continuation (systems 39/40) require the personal technomage token. In the playable release every transit begins at a gate. Standard drives reach one edge. Courier, House and Shadow drives can follow up to two, three and four edges on one activation. The server checks every intermediate permit and customs crossing and rechecks the route at charge completion. There is no “jump to arbitrary coordinates” loophole.

Graph acceptance: 40 unique nodes, connected baseline, no duplicate/self edges, every record has a reachable role, no ungated route to either forbidden homeworld, and at least 12 hops between ancient homeworlds in the full baseline graph. Validate separation again when adding optional shortcuts; original map placement alone is not a distance guarantee. Secret routes toward the haven/archive cannot join the two ancient branches or bypass permissions.

Markab's later quarantine/abandoned state changes services and events without deleting its branch or making unrelated systems unreachable. Sigma 957's protected mystery and unpopulated/archive systems are not ordinary worlds to be colored as patron-aligned colonies. Historical access and world state are explicit, not overwritten by a generic faction generator.

### 32.4 Lore-shaped generation and curation

Generate the original systems' initial content from authored **regional profiles**, then review and freeze them into the campaign pack. The region supplies native culture, architecture/palette, political institutions, trade supply/demand, patrol/raider families, typical hulls, ore geology, port services, legal rules and procedural-event weights. A stable system seed chooses from bounded compatible options; it never invents contradictory faction history or another hidden ancient homeworld.

Give every normal inhabited system at least one port, one earning opportunity, one distinct landmark and one travel/event purpose. Mining and exploration systems need a finite ore/anomaly profile, salvage or survey sale route, and a reason to revisit. Forbidden homeworlds provide authored service content after unlock rather than generic unlimited shops. Faction homeworlds receive bespoke art; original neighboring ports share approved motif libraries but must differ in composition, environment and economic role.

**Station models (owner decision 2026-12-05; plan `docs/plans/station-models-plan.md`).** Ports are built from shared station archetypes and faction material kits, and each must be much more detailed and read as a sci-fi, Babylon 5 inspired station. Hero (bespoke) stations: every faction homeworld port (Io for Earth, Centauri Prime, Narn, Minbar, Zhabar for the Drazi, Brakir for the League) and the Vorlon and Shadow ports (both Vorlon ports and Z'ha'dum). Babylon 5's model is accepted as it is and is not changed. Heroes may grow beyond today's size envelope, provided the gate approach lane stays clear. The League shares one look, varied by texture per port. Surface ports keep the Kilo look for now (variants later). No occupation or war-state variants. Modelling agents may download reference stills into `.tmp/` (never committed). Station examples go to the owner for comment while the work is reviewed.

Load forty records, not forty full GPU scenes. Simulate only occupied rooms at full rate. Seed realization and extraction/plunder state persist; reconnect does not regenerate a fresh profitable belt. Keep gameplay-affecting generation server-side and distribute approved scene descriptors to clients. The same forty-system campaign is shared by all friends.

### 32.5 Initial world-alignment fixture

This is original campaign design, not a canonical list of patron-aligned worlds. Homeworlds 37/38 intrinsically belong to their patrons. During the first release, author potential proxy milestones at **Gamma Pavonis (Crestfall Estate), Capella (Silaris Foundry), Quadrant 14 (G'Thar Approach), D'Grn (Thorn Pass), Psi Draconis (Teshar Gate), Sigma Draconis (Luminous Reach), and Carthage Reach**. Their eventual states depend on approved story outcomes; neither every mission nor every personal allegiance changes a world. Other civil worlds may show covert influence or later authored alignment events while retaining their own government/culture.

Finale acts expand and resolve the alignment network through their approved beat sheet. Neutral earning/repair access at Ross 128 (New Harbor) and Mokafa (Copper Exchange) remains a recovery guarantee, subject to ordinary legal consequences rather than automatic patron hatred. Do not force the canonical Narn homeworld's devastation or Markab's historical fate into a simplistic player-color capture mechanic. The map distinguishes native civilization, actual government/control, declared patron alignment, and unresolved contested influence.

## 33. Player trading, credit transfers and one-way gifts

### 33.1 Allowed exchanges

Players can trade claimed ordinary weapons, outfits, ammunition, ore and tradable ship certificates; exchange credits; or send any permitted item/credits as a **gift with nothing requested in return**. An offer with an empty counteroffer is valid. Story flags, access tokens, faction licenses, unclaimed/sealed mission rewards and explicitly bound signature objects cannot be transferred. Ordinary purchased technomage outfits are tradable unless an individual story-signature template explicitly says otherwise; a gift never grants its recipient the haven/homeworld unlock.

Inventory UI provides **Trade**, **Gift**, and **Send credits** actions with recipient, quantities, exact item-instance stats, source/destination location, legality, and a final summary. There is no auction-house requirement for first release. Offline recipients can receive pending gift claims; their character identity is authoritative, not a typed display-name guess.

Credit transfers can occur across the campaign through the in-universe financial network, with server ownership/rate checks. Physical equipment transfer requires both parties' access to the same port storage or a close in-space cargo rendezvous. A distant gift can be deposited into a named sender/recipient-accessible storage claim for pickup/transport, not teleported into the recipient's active ship. Gifted equipment cannot bypass mass, cargo, mount, reactor/bus or license restrictions.

### 33.2 Atomic exchange protocol

Use Hail to request a trade. Both pilots see the exchange table after the invited captain agrees. The Trade shortcut opens the communications channel or resumes an active exchange. Willing NPC freighters quote from the goods and credits they carry. They can buy or sell cargo during a close, slow rendezvous. A pilot who fires on the merchant or leaves trading range loses the opportunity.

The dedicated Player trade screen lets each pilot offer their own stored equipment instances, warrants, ore, seal crates, market commodities and spendable credits. Both sides see the complete current terms and can inspect each item. Publishing any edit creates a new revision and clears both approvals. Until two pilots explicitly approve the same revision, each retains ownership. On settlement the server rechecks location, inventory, fitted state, available funds and hold capacity, then saves both halves together. A declined, expired or disconnected trade transfers nothing. Physical trades require a common berth or an in-space rendezvous within 80 m at under 30 m/s; credit-only exchanges may span systems.

A one-way gift needs sender confirmation and does not require a counteroffer. Normal credit gifts can auto-deposit with a receipt; physical item gifts are pending acceptance/pickup so unsolicited contraband cannot force crime, overflow or binding on someone. Recipients can decline a physical gift. Declared limits apply to spendable credits; PvP escrow, mission-sealed rewards and other reserved assets are unavailable to offers. Keep an auditable receipt without displaying private hidden patron flags.

UI shows all warnings before commitment: item condition, missing fitting permissions, stolen/illegal tags and whether it is a usable hull or only a recovery claim. Returning a loaned item and compensating a captured-hull co-owner use the same ordinary transaction system; no special duplicate grant is needed.

### 33.3 Trade validation

Test an even trade, weapon-for-credits exchange, credit-only transfer, free gift, offline pickup, refused contraband, changed offer after approval, simultaneous refit/trade, concurrent offers on one instance, full cargo hold, and crash before/after commit. A gift does not award mission completion, reroll stats, reset an item's plunder/source identity, remove stolen status, or copy a story key. Cross-campaign transfers remain disabled.

## 34. Hailing, consensual duels and withdrawal

### 34.1 Player consent and combat

A wing has room for four pilots including its lead. In normal flight players are friendly. Open Hail and select another eligible pilot in the same system to challenge them. The recipient can accept or decline from anywhere in that system. Only the two consenting captains can damage each other. Other wing members remain friendly, including when projectiles cross their paths or ships collide. Port and arrival protection still applies. The combat warning, radar and target selection identify the opponent for the duration of the duel. Damage from NPCs and collisions with the environment still follows the normal flight rules.

### 34.2 Victory and surrender

Destruction, landing, initiating a jump, or unconditional surrender ends the duel. Disconnecting forfeits an active duel. A declined, expired or withdrawn invitation carries no fee. The winner receives 10% of the other captain’s spendable credits at settlement, rounded down to whole credits. Additional surrender terms specify a separate amount. The opponent can reject them and keep fighting or accept and receive the base award plus the offered amount. Unconditional surrender is always available. Both balances and receipts settle together. A disabled ship can still surrender. Old rounds in flight must not damage peaceful pilots after a duel ends. A duel generates no boarding prize or rare equipment.

### 34.3 Hostile ships and paid withdrawal

Hail an attacking raider to hear its price. The pilot checks the amount before paying. Cargo can affect the demand. A payment covers the named ship. Other attackers decide independently. An accepting ship breaks off and flies to the jump gate, where it remains present and vulnerable until its departure. Military defenders and named champions can refuse. The response, available funds and expired quotes belong in the hail panel.

In flight, H or Hail contact opens the translucent radio panel beneath Operations and calls a clearly targeted station or ship. With several actions available, the panel shows each action and its shortcut. With no clear target, it opens the contact picker. Opening the channel, cycling contacts and transmitting preserve thrust, mouse steering and flight-canvas focus. Shift+1 cycles contacts, and the other displayed Shift shortcuts transmit or select a response. H closes the channel. An accepted trade opens the exchange desk, and docked pilots use the station communications dialog.

Owner decision, 2026-12-01. Radio options for a live contact reach across the current system. Payments, advances, trade invitations and duel consent require explicit selection. A targeted freighter's sole Offer cover action or sole earned rescue claim can be sent with H.

### Flight command access

Flight guidance shows direct action keys **0**, **9**, **8**, and **7** beside the visible options. A full hold can offer **0** to plot an ore buyer and **9** to resume the mission. **Shift+9** selects the contact under the reticle without firing. **Shift+7** and **Shift+8** select defense and weapon power. **4** opens Flight actions and **Shift+0** opens the full command list. At a berth or in a menu, each available button shows a shortcut. Radio and command-list actions use Shift+1 through Shift+6. The four course keys and the reactor controls remain live while using the radio. Station and modal menus use digits, letters and then Shift combinations, with labeled shortcut pages for long inventories. Typing in a form or using a native selector retains its ordinary editing behavior. Escape releases steering, and L returns the pilot to the flight controls. Both mouse and keyboard use the same action and eligibility checks.

**Weapons HUD (owner 2026-11-29).**
- **Weapons & wing panel:** the bottom-right panel keeps one size whatever is happening, and never scrolls. Its fixed rows, in order:
  1. The active secondary (orange) with its ammo and cycle hint.
  2. The lock or charge hint, left blank when there is none.
  3. The primary weapons.
  4. Automatic weapons.
  5. The wing.
- **Long names:** each row is one line. A long name ends in an ellipsis, and the full name shows on hover.
- **Above the reticle:** the primary weapon name (light blue) and the active secondary with its ammo (orange). These replace the trait chips.
- **Trait state:** a Unique weapon trait's live state is a small mark after its weapon's name: `●` lit when ready, pips for traits that build up, and a flash when it fires. Always-on traits (for example Hardened) are not shown in flight.

**Weapon groups (owner 2026-11-29).**
- **One selection per base weapon:** secondaries group by the base weapon of their outfit (`parseAffixedId` base id, then the catalog's weapon). Regular, Rare and Unique rolls of the same launcher or rail are one selection, so the pilot never cycles between two Anvil racks. The HUD shows it as one row with a rack count (for example `2× Anvil Nuclear ×6`); the reticle label stays short.
- **Missile racks fire in sequence:** one trigger fires one missile at a time, rotating through the racks. After a launch the group waits one rack cycle divided by the racks still loaded, so two racks fire twice as fast as one. Each rack keeps its own cooldown and magazine; a rack that is reloading or empty is skipped. The Sun-Hawk's twin launchers follow the same rule.
- **Rails fire together:** every railgun in the active group is wound and loosed on the same tick.
- **Railgun speed +50%:** Tungsten railgun 5750 to 8625 m/s (Red Mass Driver 6600 to 9900), Flank coilgun 4250 to 6375, Artemis NPC railgun 5125 to 7690. Range and damage are unchanged. NPC rails keep the boost: the owner's playtest found them still avoidable by jinking (owner 2026-11-29).

### 34.4 Pilot information and combat qualifications

Piloting also offers two independent five-rank passives from level 2. Cargo Stowage grants up to 25% more crates after hold conversion and plating, rounded to the nearest crate with a minimum gain of one on a positive hold. It applies separately to each hired escort, including current hires. Crew rates and the four-ship limit stay fixed. Load Distribution adds up to 10% of the original hull fitting allowance. Actual weight, power, slots and station storage are unchanged. A refund must leave the current cargo, escort holds, reservations and every active and parked fit within capacity.

Pilot training adds four disciplines with three tiers per path and five ranks per skill. Gate approaches and Dogfight Assist share a flight controller that steers with ordinary pilot inputs, including reverse, lateral and vertical thrust. Gate navigation retains its own clearance and arrival rules. Dogfight Assist continues tracking after alignment until the pilot intervenes, the target becomes invalid or the time window closes. The active piloting path runs Second Wind, Dogfight Assist and Focused Meditation in that order. The implementation plan records the XP curve, mission and multiplayer integration, save compatibility, acceptance checks and possible cosmetic mastery rewards. See [Pilot training](docs/plans/pilot-training.md).

One rank in the preceding skill satisfies the prerequisite for the next skill on its path. Pilot level requirements still apply to each rank. The Skills tab connects dependent skills with arrows and shows skill ranks as the primary labels in the benefits panel. Each Train action applies one rank immediately in normal flight or while docked. Wait until a jump, recovery or active technique ends. A pilot who earns a successful campaign finale reward banks one full skill reset per chapter, including prior eligible completions recorded in saves. Replays grant none. Confirming a reset returns all spent points and preserves XP and cooldowns. If the new limits would invalidate a ship fitting or cargo load, including escort cargo, the reset is refused and the credit retained.

Mission replays allow learned techniques during normal flight. Activation, cancellation and cooldowns use the replay pilot’s copy. Rank purchases and skill resets stay locked, and replay progress does not change campaign XP.

The flight HUD shows a gold progress bar below the speed, reactor and integrity readouts. The current pilot level appears on the left and the next level on the right. The fill measures XP earned within the current level. At level 40 the bar stays full and the right label reads MAX. Unspent points remain visible beside progress and on the Pilot control, even at level 40.

When a pilot gains a level in flight, the XP bar fills. A short metallic clunk and a gold flash at the right edge mark the moment it reaches full. The bar briefly holds while showing the skill points earned, then settles to the new level and any XP carried into it. XP continues to accumulate at level 40. The pilot level and skill point budget stay capped at 40 and 39 respectively.

Active techniques appear in a vertical stack beneath the course guidance panel, with activation shortcuts beside larger icons. The default shortcuts are Num 7 for Second Wind, Num 8 for Dogfight Assist and Num 9 for Focused Meditation. Reactor allocation uses the top-row 1–3 keys. The Skills tab uses equally sized icon buttons across aligned tier rows, with unmet prerequisites shown in the selected skill's details. Pilot Information uses native keyboard navigation and Escape to close.

A translucent grey cover recedes across each technique icon as its cooldown expires. While a technique is active, the flight reticle shows its icon and remaining duration beside the secondary weapon readout. A rejected activation identifies the condition the pilot must resolve.

Rank-five training bonuses are tuned per capability. Selected handling, emergency and timed bonuses reach 33%. Warhead Specialist adds up to 25% missile damage. The Outfitter can show fitted values or values with the pilot's saved skills. Conditional and timed effects state when they apply.

Press **I** in flight or at a berth to open the active pilot’s record. The service record shows hostile ships destroyed, non-hostile ships destroyed, duel results, combat rank and the kills remaining to the next rank. The captain's standing with a faction, licenses earned through commissions, campaign endorsements, signed patron compact and legal status are distinct. Local heat can produce a local fine, so the record identifies the jurisdiction and amount. A license represents access earned from that faction. It does not assign the captain a species or claim that every member of a species trusts them.

| Combat rank | Confirmed hostile ships destroyed |
| --- | ---: |
| Unrated | 0 |
| Rookie | 1 |
| Veteran | 5 |
| Ace | 15 |
| Elite | 40 |

Credit the responsible pilot for a confirmed hostile destruction. Disabling or boarding a ship, shooting a training drone, destroying a neutral ship, winning a player duel or witnessing an NPC victory does not advance combat rank. Older pilots keep all known standings and acquire new combat history through play. Avoid inferring kills from mission completion.

Use combat qualifications when the client would plausibly require field experience. The final Narn escort commission and the Vorlon assignment *The Ordered Line* require Rookie. The Shadow assignment *Strength Through Conflict* requires Veteran. Show the unmet rank and the pilot’s progress at the point of acceptance, and honor commissions already accepted. The main campaign remains accessible to a civilian pilot.

The ship page uses a top-down view of the active hull. Mount markers use miniature equipment artwork. Selecting a mount reveals its installed component and stats. Internal bays use documented schematic positions where the model lacks a physical attachment point. Unmounted equipment stays in Inventory with its fitted or stored status. The ship page lists mounted equipment, the auxiliary component, loaded ammunition and fitted performance. Compare the current fit with the standard fit for the same hull using the pilot’s current power allocation on both sides. The inventory lists cargo quantities, occupied hold space, booked passengers and personal equipment. Stored and installed equipment must be distinguishable, with artwork and rolled effects available for inspection.

## 35. Windows 11 development inside the ChatGPT/Codex app

### 35.1 Recommended workflow and what runs where

Use **the Windows ChatGPT desktop app in Codex mode, with its agent and integrated terminal configured for WSL 2/Ubuntu**. Keep the Git checkout in the Linux filesystem. Run Node, the game server, build tools and tests there; run the actual game in **Windows Google Chrome** to use the PC's normal graphics driver. Docker Desktop supplies a local PostgreSQL service. Blender/image tools supply art assets through the reviewed pipeline. This is a project workflow recommendation, not a requirement imposed by the app [S27–S29].

| Component | Recommended execution location |
|---|---|
| ChatGPT/Codex interface and orchestration | Windows desktop app |
| Agent shell, Git checkout, Node, pnpm, TypeScript | WSL 2 Ubuntu |
| Babylon client development server and Colyseus server | WSL 2 |
| PostgreSQL | Docker Desktop WSL 2 backend, localhost-bound development port |
| Main interactive/performance runtime | Windows stable Chrome, opening the served URL |
| Automated browser correctness tests | WSL Playwright Chromium; branded Chrome check separately |
| Mesh authoring | Pinned Blender version on Windows or a verified headless DCC in the selected environment |
| Cloud Codex work | Separate selected cloud workspace; not the Windows PC's localhost |
| Durable project history | Git repository, including source, lockfiles, tasks, review records and asset pointers |

The Windows app can use a native Windows agent or WSL; the integrated terminal setting is independent of the agent setting. Choose WSL for both and restart the app so commands use one environment [S27]. If the current conversation uses a cloud workspace, use the cloud path in 35.10 instead of assuming its `/workspace/...` files are on C:.

The present deliverable is the design document. Project commands in this section are **required M0 scaffold outputs** and become runnable when Codex creates that repository, package manifests and scripts. Installer commands below configure the PC; they are instructions, not a claim they have already been executed on the user's computer.

### 35.2 One-time Windows prerequisites

1. Install/update the official Windows ChatGPT app from its official download and sign in. Select Codex for repository work. Current official Windows/WSL instructions are linked in S27/S28; UI labels can change, so use the documented agent-environment and terminal selectors rather than guessed config keys.
2. Install/update stable Google Chrome and the GPU vendor's stable Windows driver. Use normal Chrome settings with graphics acceleration enabled. Verify `chrome://gpu`; do not require unsafe flags or blocklist bypass.
3. Install Git for Windows for native app integration. Install Docker Desktop from its official Windows installer and select the WSL 2 backend [S31]. Optional GitHub CLI helps repository authentication and pull requests; VS Code is an optional editor, not a prerequisite for using the app.
4. Enable WSL 2/Ubuntu using Administrator PowerShell [S28]:

```powershell
wsl --install -d Ubuntu
```

Restart if requested, launch Ubuntu, and create the Linux username/password. On an existing WSL installation, inspect first rather than reinstalling:

```powershell
wsl --status
wsl --list --verbose
wsl --update
```

The selected distribution must show VERSION 2. If it is VERSION 1, convert that distribution with `wsl --set-version Ubuntu 2` after confirming its actual listed name. Do not delete/unregister an existing distro to follow this guide. Docker Desktop's Settings → Resources → WSL Integration should enable the same Ubuntu distribution; start Docker Desktop and verify integration before using Compose.

Git installation, from ordinary PowerShell when winget is available:

```powershell
winget install --id Git.Git --exact
```

Install GitHub CLI and Blender from their official distributions if those optional tasks are needed; the coordinator records the selected versions and actual executable paths. Node does not need to be installed on Windows for the recommended WSL runtime. A native Windows browser-test runner may install the same pinned Node version separately later.

### 35.3 Prepare Ubuntu and pinned JavaScript tooling

Run this block in **Ubuntu/WSL Bash**, not PowerShell:

```bash
sudo apt-get update
sudo apt-get install -y git git-lfs curl ca-certificates build-essential python3 python3-venv
git --version
python3 --version
git lfs install
```

Install a Node version manager from its official project, then a supported LTS runtime. At research time the Node download page lists Node 26 LTS; M0 must verify tool compatibility, record the exact chosen patch and use it in every environment [S30]. One documented nvm installation route is [S33]:

```bash
curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh -o /tmp/b5-nvm-install.sh
bash /tmp/b5-nvm-install.sh
source ~/.bashrc
nvm install 26
nvm use 26
node --version
npm --version
npm install -g pnpm@12
pnpm --version
```

This bootstrap chooses a tested release line; the first successful M0 setup writes the **exact** Node version to `.nvmrc`, the exact pnpm version to `package.json`'s `packageManager`, and all resolved package versions to `pnpm-lock.yaml`. Later checkouts use those pins, never repeat an unreviewed floating upgrade. pnpm's official installation/compatibility guidance supports Node-based installation [S34]. Use `nvm install` and `nvm use` inside an existing pinned project.

The agent may run noninteractive Bash without loading `.bashrc`; the setup script explicitly sources the installed nvm shell entry when needed, or uses a preinstalled pinned Node on PATH. Do not assume installing Node in Windows also installed it inside WSL. Do not overwrite `HOME`/`CODEX_HOME` to work around this; inspect the selected environment.

### 35.4 Create/open the repository in the app

In WSL, keep the checkout under the Linux user's home for this WSL-agent workflow:

```bash
mkdir -p ~/code/b5-free-captain
cd ~/code/b5-free-captain
git init -b main
```

For an existing remote repository, use its actual authenticated clone URL instead of initializing another copy. Set Git identity if missing; do not print credentials into chat. Add this specification at `docs/design/Babylon5_Free_Captain_Design_Spec.md`. Store large editable art in a documented Git LFS/asset-storage policy; commit its manifests/reference provenance alongside the code. Verify LFS assets actually download in a fresh environment rather than leaving pointer text in place of GLBs.

In the Windows app choose Add project/Open folder. Navigate through `\\wsl$\Ubuntu\home\<linux-user>\code\b5-free-captain` or the distribution path offered by Explorer. Set **agent environment = WSL** and **integrated terminal = WSL/Ubuntu**, restart the app, then open a new terminal. The official native-Windows-agent path uses different filesystem recommendations; do not combine native-agent Windows paths and a Linux checkout accidentally [S27–S28].

Confirm location and tools in the app terminal:

```bash
pwd
uname -s
command -v node
node --version
pnpm --version
git status --short
docker version
docker compose version
```

Expected: Linux paths, Linux Node, a recognized repository and a working Docker client/server connection. The desktop app is the agent interface; the production game is still served to Chrome, not packaged as a Windows-only executable.

### 35.5 Required repository scaffold and library inventory

The coordinator's first implementation task is **DEV-BOOTSTRAP-01**. It creates the Section 5 monorepo plus the following reproducibility files:

| File/output | Required content |
|---|---|
| `.nvmrc`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` | Exact toolchain/package pins and workspace package names |
| `compose.yaml` | Development PostgreSQL service, durable named volume, health check, localhost-only host binding |
| `.env.example`, `.gitignore` | Nonsecret local defaults; real credentials and generated caches excluded |
| `scripts/setup.mjs`, `doctor.mjs`, `dev.mjs` | Idempotent setup, useful diagnostics, client/server startup/cleanup |
| `scripts/db/*`, migrations | Create/migrate development and isolated test databases, never auto-reset a real campaign |
| `AGENTS.md` | Commands, ownership boundaries, gate order, no false asset/test completion, review requirements |
| `docs/adr/toolchain.md` | Verified versions, OSs, package compatibility and known setup limitations |
| `docs/tasks/`, `docs/reviews/`, `docs/status.md` | Precise task packets, review evidence, current gate and next actions |
| `tools/asset-viewer` and sample pack | One real GLB/socket fixture, dual-backend scene, self-contained validated content |

Minimum package families, pinned compatibly in M0:

| Scope | Libraries/tools | Purpose |
|---|---|---|
| Client | `@babylonjs/core`, `@babylonjs/loaders`, `@colyseus/sdk` | Browser rendering/GLB loading and network client |
| Server | `colyseus` or selected compatible modular server packages, `@colyseus/schema`, WebSocket transport, `pg` | Authoritative rooms, shared schema and PostgreSQL |
| Shared/schema | TypeScript, a single JSON Schema validator such as `ajv` | Typed contracts and runtime content validation |
| Build/dev | Vite, TypeScript, `tsx` where needed, one cross-platform process runner | Fast dev loop without shell-specific scripts |
| Unit/integration | Vitest, database test fixtures | Meaningful simulation, economy and persistence checks |
| Browser | `@playwright/test` and installed matching browser | Multi-client correctness, screenshots and reconnects |
| Content/assets | `@gltf-transform/cli` or pinned equivalent, GLB validator, Blender exporter; KTX2 tooling when available | Reproducible export/validation/compression |
| Quality | ESLint/formatter chosen once | Consistent implementation without conflicting toolchains |

Keep Babylon package versions aligned and Colyseus client/server/schema versions compatible. The coordinator resolves supported versions from current official docs/registries, runs the compatibility fixture and commits the result once; workers do not install their own latest versions or edit lockfiles concurrently. Havok, React, Redis, Kubernetes and a runtime OpenAI API dependency are not required for the initial game loop. Add a dependency only when an accepted feature needs it.

### 35.6 Local database and environment configuration

Start Docker Desktop on Windows. The M0 Compose file uses a tested PostgreSQL image pinned by version/digest, the same image on dev/CI, a named volume and a loopback mapping such as `127.0.0.1:54329:5432`. For PostgreSQL 18-family images, verify the image's actual data-directory/volume layout rather than copying older examples blindly. `.env.example` uses development-only values:

```dotenv
B5_DB_PORT=54329
DATABASE_URL=postgresql://b5_dev:b5_local_only@127.0.0.1:54329/b5_dev
B5_CLIENT_PORT=5173
B5_SERVER_PORT=2567
B5_PUBLIC_ORIGIN=http://localhost:5173
B5_DEV_AUTH=true
B5_CAMPAIGN_SEED=free-captain-dev-01
VITE_GAME_SERVER_PATH=/game
```

The actual server reads the repository's `.env` through a deliberate script/config loader; launching in `apps/server` must not silently read a different file. `VITE_` values are public browser configuration; never prefix database credentials/server secrets with it. Development authentication creates explicit test accounts and is disabled by production startup validation.

After DEV-BOOTSTRAP-01 exists:

```bash
cp .env.example .env
pnpm install --frozen-lockfile
docker compose up -d db
pnpm db:migrate
pnpm db:seed:dev
pnpm doctor
```

Setup is idempotent: repeated seed/setup does not reset campaigns or duplicate initial rewards. Use a distinct test database for destructive tests. Backup/restore commands are provided separately; routine setup never runs a volume-deleting or database-dropping command. A cloud environment without Docker gets an explicitly configured PostgreSQL service or approved local service startup, not a fake in-memory replacement for durability tests.

### 35.7 Start the game and connect Windows Chrome

M0 must implement the following stable root commands:

| Command | Required behavior |
|---|---|
| `pnpm setup:dev` | Check pins, install/validate dependencies, prepare declared local config/services safely |
| `pnpm doctor` | Identify OS/shell/Node/pnpm, DB readiness, ports, environment variables, asset tools and missing capabilities |
| `pnpm dev` | Start Vite and Colyseus together; report URLs/readiness and terminate children cleanly |
| `pnpm dev:client`, `pnpm dev:server` | Start either component for focused debugging |
| `pnpm content:validate`, `pnpm assets:validate` | Validate configured IDs, graph/loot/ore tables, source manifests, sockets and budgets |
| `pnpm typecheck`, `pnpm test` | Meaningful type and unit/integration checks |
| `pnpm test:e2e` | Browser correctness scenarios with isolated test identities/data |
| `pnpm build` | Production client/server builds with production configuration validation |
| `pnpm campaign:backup` | Write a versioned development campaign backup with a verification report |

Run `pnpm dev` in the WSL terminal. Open **`http://localhost:5173` in Windows Chrome**. WSL normally makes local services available through Windows localhost; if that connection fails, diagnose WSL networking and actual bind addresses rather than changing every service to public access [S28, S35]. The game server's internal development URL is `http://127.0.0.1:2567`; the database is not browser-accessible.

Use a same-origin development proxy for `/game` HTTP matchmaking and WebSocket traffic to the local server. Vite supports proxying and explicit host configuration [S36]. The chosen Colyseus SDK's returned room/session WebSocket URL must be tested to retain the public proxy prefix/address; successful HTTP matchmaking alone is not a network pass. Configure and test the actual pinned SDK, not a guessed URL rewrite.

Local browser code derives the public game endpoint from the page origin and `/game`, rather than hardcoding `localhost` into production. On an HTTPS preview/deployment it uses the corresponding WSS path. Test both matchmaking and room upgrades. HMR's WebSocket is separate from the game's WebSocket; a working hot reload does not prove game networking works. Use fixed/strict development ports and report a conflict instead of silently shifting URLs.

### 35.8 Chrome graphics debugging and multiplayer checks

M0/M1 provides a renderer selector (`auto`, `webgpu`, `webgl2`) and a non-gameplay debug overlay showing selected backend, frame time, content/sim version and connection. A URL such as `?renderer=webgl2` is a required project diagnostic convention to implement, not a claim an existing game already accepts it. Refresh after changing backend; resources are rebuilt as specified in Section 30.

In Windows Chrome, use DevTools Console/Network/Performance. Check failed GLB/KTX2/shader requests, rejected adapters, WSS upgrades, server errors and long frames. Compare the same scene and quality in WebGPU and WebGL 2. Keep threat effects and mining cues equivalent. A WSL/headless browser may use a different rendering path and does not demonstrate how Windows Chrome uses the RTX 5070.

For two players, open separate Chrome profiles or normal plus Incognito and sign into two explicit development identities. Two tabs sharing one auth/session may deliberately trigger duplicate-login protection and are not two players. For four clients, use additional profiles or Playwright isolated contexts and a second physical computer for latency/hardware testing. Verify system separation, individual destination landings, docked-member boarding shares, free gifts, mutual duel and detected unilateral piracy.

Automated correctness setup, in WSL after the project dependency exists [S37]:

```bash
pnpm exec playwright install --with-deps chromium
pnpm test:e2e
```

Do not call this “Windows Chrome tested.” A native Windows Chrome automation job must run on Windows with a separate native checkout/dependency install or dedicated browser harness, the matching pinned Node/pnpm, installed Google Chrome and a Playwright project using `channel: 'chrome'` [S38]. Never share a `node_modules` directory between Windows and WSL or try to launch Windows Chrome as if it were the WSL Linux executable. Manual Windows Chrome hardware testing remains a required gate even if only the WSL correctness runner is initially automated.

### 35.9 App setup actions, worktrees and model delegation

Configure project setup/actions through the app's Local environments settings and commit its generated project configuration; do not invent an undocumented `.codex` config schema [S29]. Suggested setup action calls `pnpm setup:dev`. Suggested terminal actions: **Run game**, **Validate content**, **Tests**, **Build**, **Asset viewer** and **Backup campaign**, mapped to the root scripts above. Setup and action scripts must use the actual selected agent/terminal environment.

`AGENTS.md` instructs Codex to read this spec, inspect the current gate/status, keep shared contracts/lockfiles/migrations single-owner, and implement only tasks whose prerequisites are accepted. The high-capability coordinator plans/reviews; GPT 6.1 Terra receives narrow Section 19/31 task packets and permitted paths. Model routing is used only where the app/environment exposes it; a missing smaller-model selector is recorded and escalated, not faked with a model name in a comment. No local model weights or GPU inference server are needed to develop/play this game.

Each worktree installs from the lockfile and has isolated local configuration/ports/test database or uses the one coordinator-owned integration server. It must never reset another worker's database, migrate shared development state concurrently, or start several services on port 5173 without reporting it. The app's setup action prepares a new worktree but does not grant it ownership of shared contracts.

At session boundaries commit source/task/review changes, push the accepted branch to the configured remote when authorized, and update `docs/status.md` with accepted gate, exact tests, known blockers, unfinished asset reviews and next task IDs. A chat transcript or a temporary preview is not the project's only copy. Resume by reading Git status, toolchain pins, `AGENTS.md`, `docs/status.md` and this specification, then rerun `pnpm doctor`; do not recreate the game from memory.

### 35.10 If developing in a Codex cloud workspace instead

Cloud mode is a separate workspace selected through the app/web's current cloud-environment controls [S32]. Associate the actual repository and specify the same pinned Node/pnpm, system tools, database requirement, setup/ready checks and package registry access. Use the environment's current setup mechanism; do not assume legacy Codex Cloud's settings or Docker availability apply to the current environment. Verify the available terminal, service lifetime, browser tools and preview/port capabilities.

Setup/start tasks run the repository scripts. Permit the registries/downloads actually needed for Node/npm, Git/LFS, browser binaries and asset tooling; missing network access is a setup blocker to report, not a reason to fabricate successful installs. Secrets use the environment's supported mechanism and remain server-only. Long-running Colyseus/PostgreSQL processes need an environment/service that actually keeps them alive during testing.

A cloud `localhost:5173` belongs to the cloud machine. To view it from Windows Chrome, use a supported HTTPS preview/tunnel/gateway that forwards both ordinary HTTP and game WebSockets to that environment. If the app offers only static previews or does not expose WSS, run the game locally in WSL or on an authorized development host; do not publish a nonfunctional multiplayer mock and call it a server. The preview path must preserve matchmaking/WSS and enforce project membership as appropriate. A preview URL's lifetime is not production hosting or durable campaign storage.

For friends outside the PC, prefer a dedicated development deployment with HTTPS/WSS, authentication and a persistent server/database. A friend's `localhost` refers to their own machine. LAN access needs an explicit binding/firewall/network plan; WSL's local Windows forwarding is not proof another machine can reach it. Do not solve debugging by exposing PostgreSQL or a wide-open Vite host list to the public internet.

### 35.11 Asset tools and production readiness

Install/pin Blender for mesh/source work; validate that the selected agent can actually invoke it or hand a packet to a human/DCC worker. Windows Blender and a WSL checkout have different path syntax: record one tested source/export route and translate paths explicitly. Keep an asymmetric meter-scale GLB fixture to verify orientation, mounts and muzzle transforms. Image generation happens through an available image tool and saves reviewed outputs into the project asset pipeline; Photoshop, paid mesh generation and external API keys are optional, never assumed prerequisites.

The asset toolchain reports Blender/exporter, glTF validator/transform and KTX2 encoder availability. Compression can be deferred for a prototype using checked source textures, but no ship is marked production-ready until the required runtime formats and both rendering paths pass. Fake meshes, concept-only images and LFS pointers cannot satisfy asset acceptance. Profile the actual imported asset in Windows Chrome.

### 35.12 Troubleshooting and setup acceptance

| Symptom | Check / corrective action |
|---|---|
| `node`/`pnpm` missing | Confirm terminal and agent are both WSL; load nvm in that shell or rerun the pinned setup |
| Docker CLI cannot connect | Start Docker Desktop; verify Ubuntu WSL integration and `docker version` before database startup |
| Database unavailable | Inspect Compose health, actual loopback port and `DATABASE_URL`; avoid starting a second DB on the same port |
| Browser blank | Check Vite readiness, console errors, shader/asset requests and explicit WebGPU→WebGL 2 fallback |
| Page loads but players never meet | Check campaign/room/phase/instance IDs, independent accounts, matchmaking and game WebSocket upgrade |
| Cloud URL uses `ws://localhost` | Correct public same-origin server/proxy address; a remote browser cannot access the cloud's loopback |
| Changes/watchers slow | For this WSL-agent setup keep checkout under `~/code`, not a Windows-mounted tree; inspect watcher behavior before enabling broad polling |
| GLB cannot load | Check generated runtime file versus LFS pointer, content hash, path case, CORS/proxy and exporter validation |
| GPU path differs from expectation | Inspect Chrome GPU status/backend; test a normal local profile and driver; do not assume adapter preference selects a discrete GPU |
| Gifts/loot duplicate after reload | Treat as a blocking ledger/claim bug; preserve seed/op IDs and reproduce instead of reseeding the database |
| App settings appear ignored | Restart/new terminal after environment changes; verify `pwd`, shell and executable paths |

M0 setup acceptance: a fresh WSL checkout installs from pins, starts DB/client/server through documented commands, opens in Windows Chrome, connects two distinct identities, validates the sample content and forty-system graph, and can resume after clean stop/restart. At least one colleague/clean machine should follow the guide without hidden global packages before declaring onboarding complete. This specification's commands have been reviewed for design consistency; executing them on the user's Windows PC and validating a future scaffold remain implementation tasks.

### 35.13 Bootstrap instruction to give the coordinating model

> Read `AGENTS.md` if present and `docs/design/Babylon5_Free_Captain_Design_Spec.md`, especially Sections 5–6, 19, 26–38 and Appendix E. Create DEV-BOOTSTRAP-01 and the W0 contracts before dependent implementation. Target Windows 11 with the ChatGPT/Codex app running a WSL 2 Ubuntu agent, Windows stable Chrome, Babylon.js WebGPU with WebGL 2 fallback, Node/Colyseus/WSS and PostgreSQL. Pin a compatible toolchain, create the root commands in Section 35, a self-contained content/GLB fixture, safe `.env.example`, `AGENTS.md`, doctor/setup scripts and a versioned status/task log. Verify actual tools and report missing capabilities. Delegate narrow Terra tasks only after their inputs/contracts are accepted; keep schema/lockfile/migration ownership centralized. Prove two clients in one room before expanding content. Review actual output and run meaningful checks; do not mark unbuilt assets, all-platform performance or fun as verified.


## 36. Concrete flight, targeting and menu UX

**Local Hail navigation (owner playtest, 2026-12-18).** In flight, Shift+1 cycles contacts, Shift+2 transmits and Shift+3 marks the selected local contact for navigation. Show its range, follow its live identity and clear the mark if the contact leaves. Marking alone must never accept an assignment or change the pilot’s weapons target.

### 36.1 UX status and interaction priorities

For the first sortie, verify each Wayfarer branch from launch to docking using the displayed controls and real travel. A confirmed local scan opens the decision, releases steering, and focuses its summary. Choosing an order returns the controls to a pilot who scanned in flight mode. Other pilots retain control of their ships. The saved-pilot lobby identifies the selected location, and dispatch separates each assignment from adjacent actions. Independent first-time pilots should also be observed finding the beacon, explaining each choice and reaching the next lead without coaching.

Earlier sections defined UX requirements rather than a complete interaction design. This section fixes a testable default control scheme, target behavior, information hierarchy and screen organization. Key assignments are an initial shipped-design candidate, revised through observed playtests rather than invented independently by workers. Implementation and human testing must still establish whether it feels good.

Default to **mouse-controlled lateral and vertical thrust with a commanded forward speed**. W/S raise/lower that command; releasing them keeps the command. The flight computer uses the real reactor/drive budget and thrusters to reach it, so acceleration, drift, stopping distance and power tradeoffs remain. A/D and R/F command lateral/vertical motion; releasing those inputs lets the assist counter their residual motion within actual thrust limits. Space commands a full controlled stop. Beginners need not manually reverse and burn for every docking maneuver.

Mouse displacement commands ship-relative strafe and lift with a small central deadzone. Arrow keys command yaw and pitch. No unlimited cursor displacement or instant orientation changes. Decouple mode remains optional: W/S then apply forward/reverse thrust directly, with translational drift retained under the existing governor. Show a persistent ASSISTED/DECOUPLED label and explain the changed controls on toggle. All views use the same response rules. Start new players in chase view with cockpit one key away; remember preference.

An explicit Enter Flight/Resume gesture captures flight input/pointer when supported. Escape releases capture; denied pointer capture has a documented bounded-cursor fallback. The UI never traps the browser. Game inputs act only in their context; typing in chat/search cannot thrust or fire. Opening a menu neutralizes new manual thrust/fire input and hands control to the normal server safety assist where available; the multiplayer world continues and the UI says so.

### 36.2 Default keyboard and mouse reference

**Mouse steering holds its input (owner decision 2026-11-29).** Mouse steering is a virtual joystick: moving the mouse moves a deflection point that stays where it is left (no spring-back), capped at full deflection. A small dead zone near the centre gives exact zero. A HUD marker shows the held deflection; a re-centre control zeroes it at once. A setting switches back to the older spring-back behaviour; hold is the default.

| Action | Default | Behavior / context |
|---|---|---|
| Translate / steer | Mouse / arrow keys | Mouse commands lateral and vertical translation. Arrow keys pitch and yaw. |
| Mouse stick (owner 2026-11-29) | Mouse movement | A virtual joystick that holds its input: movement moves a deflection point that stays where left (no spring-back) and is clamped at full deflection, with no hidden extra travel, so moving back reduces it at once. A small dead zone gives exact zero. A HUD marker (small circle plus thin line from screen centre) shows the held deflection. Settings offers Hold (default) or Spring back. Works with pointer lock and with the in-window fallback stick. Resets on docking, dialogs and pointer release. |
| Re-centre mouse stick | Middle mouse click / Backspace | Zeroes the held deflection instantly. |
| Forward speed | W / S | Increase/decrease command in assisted mode; direct thrust in decoupled mode |
| Strafe | A / D | Left/right with readable lateral velocity indicator |
| Vertical thrust | R / F | Up/down; not duplicated as reload/interact keys |
| Roll | Q / E | Optional in ordinary assisted piloting |
| Brake | B, hold | Stop using available thrusters; stopping time/distance visible |
| Boost | Left Shift, hold | Uses installed boost/energy/heat limits; unavailable reason shown |
| Primary / secondary fire | Space / Ctrl or Command; left / right mouse | Current weapon groups; guided secondary needs a valid lock |
| Nearest hostile contact | Tab | Select the nearest detected hostile while flight has focus. |
| Select nearest ship | T | Select the nearest detected ship, including neutral ships. Clicking a visible contact selects it directly. |
| Align to waypoint | G, hold | Apply keyboard-guided yaw and pitch toward the active navigation waypoint. |
| Select party target | Y | Uses the party's shared target ping when visible/known |
| Interact | X | Context action: scan, dock request, board, collect or talk; prompt names action |
| Countermeasure (planned) | U | Dedicated defensive action; does not open another panel |
| Freelook | V, hold | Look around without steering; returns smoothly on release |
| Camera | C | Chase → cockpit → unobstructed HUD |
| Flight assist mode | Z | Toggle with clear label and short explanation |
| Jump | X at the gate | Request the plotted legal jump inside the marked perimeter below 30 m/s. J fires the primary weapon. |
| Reactor trim | 1 / 2 / 3 | Increase engines, shields or weapons by up to ten percentage points per tap. Other systems supply the transfer. |
| Power presets | 5 / 6 / Shift+7 / Shift+8 | Balanced / engines / defenses / weapons; shows actual ramped power |
| Map / missions | M / N | Open the corresponding persistent workspace |
| Inventory / engineering | I / O | Cargo/equipment and detailed power/ship inspection |
| Party / hail | P / H | Party/trade coordination and selected-contact hail |
| Controls reference | / | Toggle searchable reference; also an always-visible clickable Controls button |
| Back / release pointer | Escape | Close the top dialog first; otherwise open quick menu and release capture |

Use semantic actions such as `flight.brake`, `target.nextHostile`, `menu.controls`, not hardcoded key checks throughout the game. Bindings, contexts, labels and icon hints come from one action registry. Generate tutorial prompts, button shortcuts and the reference panel from the player's current bindings. Detect conflicts within overlapping contexts, offer reset/presets and a clear reassignment workflow. Reserve browser/system shortcuts; do not require Ctrl+W, Ctrl+L, browser function keys or Alt combinations. Tab navigates UI controls normally outside flight. A keyboard-steering alternative and gamepad mapping use the same actions.

The reference opens from title, pause/quick menu, flight and ports; it supports search (“target”, “brake”, “trade”), category filters and current keyboard/gamepad hints. The first page emphasizes steer, throttle, brake, target, fire and interact rather than a wall of every key. A compact in-flight strip shows the three most relevant current actions and their actual bindings. Controls remain discoverable without a second monitor or memorizing this document.

### 36.3 Target selection is distinct from lock, aim and permission

Keep four independent states: **selected contact**, **sensor/weapon lock**, **weapon aiming solution**, and **legal permission/consequence**. Selecting a player or friendly ship never declares hostility or fires. Hostility declaration lives in the target/party action menu with an explicit confirmation showing duel versus one-sided aggression; no single accidental target key starts a criminal attack.

Tab cycles local ships in stable order. T selects the nearest hostile by range. Y selects the on-screen ship nearest the projected gun sight. U independently plots the landing site nearest that sight. G aligns the ship with its waypoint. Keep selection through short occlusion/loss of sensor quality using a labeled last-known contact, but remove valid lock/fire solutions when current sensing/range/line-of-sight fails. Never reveal a hidden ship's live position from stale selection. Off-screen brackets indicate direction/distance without pretending the target is on-screen.

Target card: name/class, range, hull/armor/shield, relative motion, hostile/neutral/friendly/duel/piracy status, lock indicator and one contextual action. Use shapes/text as well as color. Show a lead pip for the active projectile group using its actual projectile speed and estimated motion; beams and missiles use their own appropriate cues. Mark a solution uncertain rather than suggesting a guaranteed hit. Do not flood the screen with pips for every gun. Owner decision 2026-12-19: when a fixed plain projectile gun shares a trigger with a fixed beam, the pilot aims the beam and the plasma guns swivel up to 18 degrees toward the intercept of the hull point under the sight; that group shows no lead pip.

**Reticle alignment (2026-12-16).** Use the same rendered attitude and sight origin for the lead marker and steering. Inside the inner half of the existing marker, charged rounds receive up to 25% additional centering gain subject to a stability limit. A pilot can steer away. Mixed grades share the reference mount's lead. Unguided shots fired after movement start at the muzzle and share their first flight interval with the next hull movement.

Missile lock builds automatically while a selected eligible contact remains in the equipment's sensing cone/range; right click fires only after a valid lock. Display “Acquiring”, “Locked”, “Out of cone”, “Out of range”, “Blocked” or “Player attack not armed” as appropriate. No automatic launch when acquisition completes. Fixed weapons keep fixed behavior; optional aim assistance uses only a configured real gimbal/cone, never secretly curves projectiles. Owner decision, 2026-12-03: the steering-only sticky reticle (`aim-assist.mjs`) helps lasers and other beams a little more: light friction over the target, a zone of the hull plus half the drawn marker, and a pull capped at a third of the projectile lead pull; shots are never changed. Default combat should be playable without an advanced subsystem-targeting panel; larger-ship subsystem selection is a secondary action.

Docking: X requests clearance when a valid destination is selected/in range; show a simple approach marker, relative speed and brake cue. Offer bounded docking assist after permission and safe approach conditions; it cannot teleport through obstacles or evade interdiction. Boarding/mining use the same selected-target + contextual X pattern, then clearly show progress, interruption conditions and tool status. Illegal boarding and irreversible choices require a labeled confirmation, not a surprise generic interact action.

### 36.4 HUD hierarchy and readable menus

In ordinary flight show only the immediate priorities: reticle/lead/velocity, target card, hull/defenses, compact energy/heat/ammo, speed command/current speed, objective and relevant action hints. Advanced generation/draw, full-allocation acceleration and stopping distance expand in engineering or when relevant. Do not cover the ship/target with persistent reward banners or a dozen warnings. Warning priority: imminent collision/critical survival → incoming weapon/threat → mission timing → routine information. Rate-limit repeated voice/text notifications.

**Each flight message has its own place (owner 2026-12-19).** Messages never stack on one spot. Warnings (combat, nuclear launch, reactor breach) share one row at the top. The comms card sits below them and moves down only while a warning shows. Customs banners and mission aftermath sit below the card. Gear notices and perk chips sit just above the ship instruments. Slip, stopping distance and the thrust tag are lines in the speed column. The collision warning stays under the crosshair. In hyperspace the lane title and route give way to an open card or a warning.

**Mission objectives in flight (owner 2026-12-03).** The Operations card shows a node's time limit as a countdown (red under a minute) and lists each part of a multi-part objective as a checklist that ticks when done. A ship an objective acts on is tagged on its label with the action, such as "Objective: Disable", then "Disabled ✓". A node may start its clock on arrival in the objective's system (`clockFrom:'arrival'`) instead of on entry.

Open every landing on **News feed** with destination artwork, berth identity and current campaign, local and reachable-neighbor reports. A port directory exposes the services offered here. Babylon 5's named social destination is the **Zócalo**. Other social areas use their own location, residents, conversations and imagery. **Shipyard**, **Outfitter**, **Trading post** and **Mission computer** open independently when available. Keep launch, map, party, controls and settings accessible. Restricted landings disclose access limits and show the permitted edition.

| Screen | Required organization and visible decision |
|---|---|
| Trading post | Two views. **Goods**: cargo aboard with Sell everything, beside the best known ports and what to load for them; show stock, total cost/proceeds, round trip profit, free hold space, and credits held for crew pay versus free to spend. **Sealed containers**: the three tiers with odds and a confirm on the card |
| Shipyard | Compare the local hull catalog. Show the cost to buy and park an additional hull and the net price to trade in the active hull. Owner decision, 2026-12-03: the trade-in credit is half the active hull's list price, scaled by its condition (the same fraction a dealer pays for a loose outfit), and the Shipyard shows that credit beside the price. Fitted outfits are never part of the price: they go to the ship locker. A trade-in that overfills the locker is allowed; the Shipyard warns by how many kg first, and the locker takes nothing more until outfits are fitted, sold or stored. Show owned ships by berth and allow boarding there after checking passengers and cargo. |
| Outfitter | Show installed equipment, compatible local components, installed weapon role and fit budgets. Offer repairs, ammunition, licensed configurations and recovered equipment where supported. Design target for the complete comparison includes loaded acceleration, speed, power and heat. |
| Named social venue | Show the interior and let the pilot select a resident, read their greeting and choose a topic. Surface available local story contacts. |
| Mission computer | Available / active / awaiting my landing / completed; show destination, risk, difficulty, ordinary loot band, personal story eligibility and forbidden-access reasons |
| Map | Forty-system regional overview, route steps and known patron alignment; blocked destination explains which earned access is missing |
| Party/trade | Per-player system/instance, mission/arrival status, selected target, directed hostility state; Trade/Gift actions are separate and clearly labeled |
| Reward claim | On the player's valid landing, reveal own items; Inspect / Store / Equip if legal; never auto-sell or overwrite a loadout |

Show “Field work complete — land at [destination] to claim” instead of a misleading completed-and-paid message. Party view shows who still needs their own landing. Explain a gift's source/pickup location and whether no return is requested. Outfitter failures name the actual reason (“requires a medium mount”, “needs 4 MW more”, “restricted vendor access”), not “invalid configuration”. Preserve selection, filters, scroll and route when switching services.

**Outfitter ammunition and locker (owner decision 2026-12-06).** Anvil Nuclear Missile ammunition costs 100 credits per round. Selecting an installed weapon that takes ammunition opens the Dealer filtered to its exact ammunition. The ship diagram shows installed outfits and provides access to their fitting controls. The Ship locker displays only loose outfits, including outfits just moved there by unfitting.

Menu essentials: consistent Back/Escape behavior, keyboard focus, readable contrast/text scale, sortable/filterable lists, no hover-only required information, clear units and a single visible primary action. Confirm expensive/irreversible actions with exact consequences; routine navigation/target selection needs no confirmation. Under threat, opening a panel shows the continuing-world state and leaves critical alerts visible.

### Wing mission navigation

The Journal (N) opens in flight and at a berth. Its Missions view shows the tracked shared operation, its immediate action and its destination, the offers available to that seat and the completed missions. Accepting a job at a desk or in conversation gives a receipt with a direct link to the Journal.

Each pilot tracks one shared operation through the mission system (Accept and track, Help & track, Track operation); accepting or helping tracks it, and the mission system keeps each pilot's choice. The separate wing-focus tracker, wingmate suggestions and the Wayfarer beacon default were removed on 2026-11-26. Completing the operation reveals the next outstanding story. Tracking grants guidance; the underlying mission continues to control participation, cargo, voting and individual claims.

Operations shows the mission, current step and completion instructions. A green diamond marks the local site or moving contact, with a directional arrow outside the view. A remote objective marks the next gate and names the hop. The chart (M) marks the destination system while the pilot explores other routes. Manual navigation is available at any time; Navigate to objective resumes guidance. Each pilot sees only cleared locations.

Playtest each scenario from an actionable offer through settlement. Exercise both the paying pilot and a wing observer. Record which approaches were flown, which poses or prerequisites were staged, the choice taken, the resulting world or account change, and whether the crew can tell what to do next.

### Star chart and personal port records

The chart occupies most of a laptop display. Keep the jump network visible while a pilot selects systems and compares their ports. Offer click or touch selection, a keyboard-accessible destination list, zoom, drag and a fit-to-map control. Distinguish current location, visited systems, the mission diamond and the plotted course. On a narrow display, stack the map above a scrollable destination panel.

A real landing records the berth's available services and restrictions and the trading post's one-unit buy price, sell price and stock. Store the observation time with the pilot on the host. Update records when a docked pilot sees a market change. When the pilot leaves, preserve that quote until their next visit. A wingmate visiting later learns the updated price independently. List Babylon 5 and Weather Station Kilo separately within Epsilon. An unvisited system can show its public brief and route; its port record starts at first docking. Withdrawing clearance hides restricted destinations and approach links.

### Evacuation and encounter outcomes

**Local mission protection, 2026-12-16.** A mission can reserve encounter space only in the system of its current objective. Passing through another system, choosing a future destination or leaving ships behind after a completed step must not silence that system’s encounters or patrol calls. Preserve local scripted battles, physical clearance, fleet limits and training isolation.

The family evacuation order in Beyond Obedience requires the participating crew to form up with the Dawnlight at Teshar Gate, open the relay and maintain a twelve-second departure window. One pilot may relieve another at the relay. The ship holds when coverage lapses. The shared outcome records how many of the 48 evacuees crossed, and each eligible pilot claims their own debrief at Minbar. The evidence order follows its own branch. Ambient armed ships may retaliate against an attacker, civilians evade, and witnessed aggression can produce local heat. A disabled prize runner remains available for boarding.

### 36.5 UX implementation order and acceptance

Before building all menus, prototype one short loop: launch → steer/brake → select/lead/fire on a drone → dock → sell cargo → compare/fit an upgrade → leave. Test mouse response and target readability in both cockpit and chase with representative assets. Then add party mission/landing, mining/boarding and trade/hostility states. Freeze the action registry before parallel UI workers implement independent screens.

First test goals: a newcomer finds Controls within 10 seconds; learns steer/brake without facilitator rescue; acquires an attacker and understands lock feedback; docks with the assist; explains an outfit's tradeoff and their pending landing reward. Initial targets are at least 80% success on the core tasks in small observed groups, with timings recorded and revised after evidence. A ship catalog or a rendered HUD does not prove these goals. Fix handling and target acquisition before producing every screen.

Add bounded worker tickets: `UX-INPUT-01` action/context registry and reference; `UX-FLIGHT-01` mouse/assisted/decoupled prototype; `UX-TARGET-01` selection/lock/lead/authorization; `UX-PORT-01` arrival news and local service directory prototype; `UX-PARTY-01` mission landing/trade/hostility clarity. Reviewer checks the end-to-end loop and binding conflicts. No large task called “make the entire UX intuitive”.

## 37. Babylon 5 visual fidelity: evidence and rejection gates

### 37.1 What will establish fidelity

The existing art pipeline supplies stages, but a stage name alone cannot establish resemblance. Each recognizable ship needs an approved **reference packet and recognition checklist**, followed by actual matched-view evidence. AI-generated concept imagery is never the canonical reference used to grade another AI-generated ship. The asset's producer cannot be its only reviewer. No current ship model is claimed accepted by this document.

Reference packet per ship: exact class/era/variant; traceable episode/production images from multiple independent shots; available front/rear/side/top/three-quarter evidence; chosen scale and uncertainty; paint/pattern/emitter details; and 5–10 identity-critical landmarks with proportional measurements. Record missing views rather than inventing certainty. A lore-familiar art lead resolves conflicting production/expanded-lore variants before geometry work. Do not combine the wings from one version, engines from another and an imagined cockpit into an unlabeled “canonical” hybrid.

### 37.2 Four visual checkpoints

| Gate | Required evidence | Reject when |
|---|---|---|
| A: reference/identity | Named variant, sourced contact sheet, recognition landmarks and chosen ratios | Reference is mostly unsourced generated images, or identity/scale choice is unresolved |
| B: gray geometry | Neutral matched-camera renders, silhouette overlays and landmark ratios | Major silhouette/negative spaces, engine/fin positions or hull proportions are wrong |
| C: surfaces/lighting | Same model under neutral reference light and approved game light; base color, panel/pattern, roughness and emissive comparisons | Generic material treatment replaces recognizable paint/patterns; glossy finish, bloom or darkness hides wrong shape |
| D: actual gameplay | Imported Babylon.js ship in cockpit/chase/flyby/combat, LOD transitions, weapon/engine effects and both supported renderer paths | GLB import changes scale/orientation, LOD loses identity, effects originate incorrectly, or budget/readability fails |

For geometry, compare matching perspective/camera as closely as reference permits. Do not score silhouette overlap against a different projection and call the resulting number proof. A provisional goal is landmark ratios within about 5% of the approved reference interpretation where evidence supports measurement; ambiguous references receive documented judgment, not invented canonical dimensions. All identity-critical discrepancies are blockers regardless of an average score.

Examples of what the checklist must capture: Starfury's engine-arm spacing and central cockpit, the selected Centauri hull's distinctive swept silhouette, G'Quan's separated forms and paint pattern, Sharlin's major fin proportions, the approved Sun-Hawk profile, and Shadow-vessel negative spaces. These prompts do not replace actual images. Compare the intended ship, not a generic “looks Narn” or “looks alien” mood board.

### 37.3 Establish the CGI look before scaling production

Approve a shared **reference lighting/material scene** in Babylon.js: fixed camera/exposure, simple star key light, restrained fill, dark-space contrast, controlled bloom and effects. Keep a neutral-light inspection scene alongside it. Original-CGI direction means bold silhouette, painted surface rhythm, faction palette and legible scale, with modern stability; it does not mean copying compression artifacts or adding generic cinematic haze.

Finish a Starfury benchmark and one representative alien ship for each common faction before mass-producing that faction's fleet/skin variants. Reference/blockout work on other ships can proceed in parallel, but final material batches wait for their faction benchmark. Review several seconds of motion as well as stills: scale, rotation, engines, pulse/beam timing and impact presentation contribute to the look. Use final approved in-engine benchmark assets as consistency references alongside source evidence, never instead of it.

Require editable source, UVs, textures, export script/settings, runtime GLB/KTX2, socket/collision manifest, matched-view contact sheet, gameplay captures, budget report, provenance and revision log in the acceptance packet. A smooth turntable or “high-quality sci-fi” prompt is insufficient. Generic primitive blockouts stay labeled development placeholders and cannot pass the final-ship gate.

### 37.4 Iteration, reviewers and fallback

Plan focused passes: reference/blockout → corrected geometry → corrected materials/effects → imported gameplay review. Feedback names specific discrepancies and their source views; “make it more Babylon 5” is not an actionable revision. Reopen geometry if later surface review exposes a wrong form. After roughly three unsuccessful focused revisions, the coordinator revises the brief or changes production method: controlled Blender modeling, a qualified artist, or a verified reusable asset with documented permission. Do not spend endless image-generation cycles on geometry problems or claim a tool produced a usable mesh when it did not.

The art lead/coordinator and an independent reviewer inspect the same acceptance packet; use a Babylon 5-familiar reviewer for initial faction benchmark judgments. Capture reasons for acceptance, not just a model's numerical self-score. Automated checks cover format, budgets, transforms, missing maps and regression captures; they cannot alone certify lore fidelity. The user can review the benchmark contact sheets/gameplay clips early, before a fleet of wrong-looking assets has accumulated.

### 37.5 Review outcome and implementation boundary

This revision makes the formerly underspecified UX concrete and strengthens existing art stages into evidence-based rejection gates. It resolves the initial keybinding overlaps by assigning one action per flight context, consolidates port navigation into five main tabs, preserves individual landing/loot and legal-hostility rules, and ties every hint/reference to the actual action registry. Actual fun and visual resemblance require working prototypes and rendered assets; neither is established by this design update alone.


## 38. Campaign correctness: authoritative lifecycle and regression contract

### 38.1 Review scope and source of truth

Version 1.3 reviews campaign state as interacting state machines, including shared history, personal progression, allegiance, cargo, rewards, archives and character presence. Two fresh independent audits identified twelve distinct lifecycle/transaction ambiguities (including one optional-region access clarification). The rules below resolve them; both reviewers rechecked their findings against the revised rules and reported no remaining confirmed P0/P1 issues in those reviewed cases. This is specification hardening, not evidence that an unbuilt game is free of bugs.

For campaign lifecycle, this section is the binding state contract; older diagrams are summaries. Do not implement separate interpretations from Sections 11, 26–29, 31 or Appendix B. M0 must encode the definitions/invariants below into types, transition handlers, database constraints and tests before campaign content expands.

| Record | Canonical fields / identity | Required invariant |
|---|---|---|
| Campaign | `chapterId`, monotone `phaseEpoch`, `revision`, sponsor availability, milestone slots | Older-phase results cannot reopen history or an unavailable sponsor |
| Character story | Arc/step receipts by `lineageId`, `storyRevision`, typed permissions, compact history | One active personal step intent per authored progression slot; no guest promotion on late claim |
| Patron choice | Character-scoped reservation, current compact, monotone `allegianceRevision` | At most one active compact and one unresolved patron-acceptance reservation across both arcs |
| Mission run | Unique `runId`, `attemptGeneration`, pinned template/content versions, chapter interval, mode/disposition | Terminal runs do not resume; retry is a new attempt, not cleared old counters |
| Run participant | Immutable launch class/lineage, support evidence, sealed reward IDs, story intent/result | Shared success is not personal completion; own landing remains required |
| Objective contribution | Run/attempt/objective plus source event and source entity/quantity identity | A notification retry or repicked pod cannot count twice |
| Cargo/passenger custody | Lot/entity ID, exact quantity, source/run generation, owner/custodian/version | One unit/entity can be delivered or lost once, not sold and delivered concurrently |
| Loot sequence | Character/reward-family sequence, pity state, realized entitlement | Generation and pity updates serialize; claim order cannot reroll them |
| Presence | Unique character row, state, room/phase, version, optional active-ship generation | A captain is present once, including during switching/rescue; ship identity is not character identity |

`atDestination` in earlier participant diagrams is a **derived claim-ready condition**, not a second independent location flag. Derive it from a sealed entitlement, successful shared run and the current versioned docking/archived-destination authorization. A cached UI indicator cannot authorize payment after undocking. Ordinary reward-claim status and story-intent status are separate: a superseded story intent does not erase earned ordinary loot.

### 38.2 Personal step intents and the opposite-patron race

At progression opt-in, acquire a unique `(campaignId, characterId, progressionSlotId)` story intent. A slot covers the intended step/lineage; patron-binding choices additionally use one **character-wide patron-choice slot across both Vorlon and Shadow arcs**. A second conflicting opt-in is incompatible until that reservation resolves or is explicitly relinquished. It can be played as an ordinary replay/guest only when its access rules permit, with no new personal binding choice.

An unresolved successful/sealed run retains its step/choice reservation through disconnect, party dissolution, ship death and chapter advance. Catch-up UI first offers its existing destination claim; it cannot create another progression run with a competing decision. A player may explicitly abandon the pending **story** intent after seeing consequences. That durable operation releases its reservation, preserves separately earned ordinary loot, cancels unclaimed acceptance-only signature/permission effects, and never rolls back an already committed shared world event. The original story intent thereafter cannot reactivate at a late landing.

Reserve irreversible choices with expected `storyRevision`, `allegianceRevision` and immutable per-character decision before the relevant success/debrief. Ordinary duplicate runs remain legal and retain distinct once-per-run rewards. At first-completion insertion conflict, grant only that run's eligible ordinary reward; do not roll back it or overwrite an earlier decision. A revision conflict is displayed as superseded/historical, not silently resolved by whichever UI button was clicked last.

Changing a currently active patron is an explicit **defection transaction**, not an ordinary second quest reward: end the old compact, increment allegiance revision, revoke its live permission, resolve/re-route any current restricted transit, record consequences, then allow the new binding intent. History and earned archived-access proof remain. No token alone is sufficient for current live entry, and no second claim can leave two active compacts.

### 38.3 Acceptance, refusal and historical sponsor grants

Seal each eligible participant's own declared accept/refuse outcome. Patron step 3 debriefs outside the homeworld. **Accept** grants the matching compact only if the reserved intent/revisions and current sponsor window permit; **refuse** records the refusal, grants no allegiance/homeworld permission, and offers a reachable exterior independent continuation. Author exterior alternatives within existing step-4/5/6 units so the 38-unit launch count remains unchanged. Do not require the refused homeworld key to finish that first-act path. A shared mission outcome cannot convert an individual's refusal into acceptance.

Typed permissions:

- `CIVIL_PERMANENT`: earned ordinary faction ship/outfit acquisition permission, still subject to current vendor/legal/fit rules.
- `PATRON_LIVE`: current personal compact plus earned entry proof, valid only while the sponsor/world live policy allows it and the compact is active.
- `ARCHIVE_HISTORICAL`: proof of an earned personal historical step/compact, authorizing only its appropriate archived branch/destination.

When a patron departs or a homeworld becomes unavailable, a late legitimate compact claim records the accepted **historical** outcome and earned historical proof; it never installs a new active compact, live visit right or expired obligation. It can grant its sealed lawful item reward once, independently of whether live access still exists. The UI explains this before debrief. If the player explicitly abandoned/superseded the story intent, only the remaining ordinary entitlement claims.

Historical progression has a lineage/cursor of its own and can unlock the next **historical** step. It cannot satisfy a live ancient-service prerequisite after the live service window ends. While the sponsor is still available, legitimate catch-up may grant a live compact only through the same reservation/revision/current-policy checks as any other binding claim. The finale closes live sponsor windows in campaign state; an old per-character receipt cannot reopen them.

Technomage step 3 grants its personal haven token at its reachable exterior debrief; step 4 checks it before travel. The haven follows its own live trust/availability policy, not an assumption that it disappears with the ancient patrons. Lost trust can revoke live entry, but historical proof still supports a previously earned restricted destination claim.

### 38.4 Atomic chapter cutover and active-run disposition

Every template must declare an allowed chapter interval and one cutover policy; reject content lacking it:

| Policy | Application | Result |
|---|---|---|
| `PORTABLE` | Ordinary jobs whose objectives/destination remain valid and have no obsolete world mutation | Atomically rebind run epoch/versions after revalidation; retain progress, cargo and reward terms |
| `ARCHIVE_CONTINUE` | Default for unfinished authored historical work | Pin/reclassify its old-phase instance; continue personal/historical objectives with no live-world effects |
| `CANCEL_RECOVER` | Work that cannot safely continue | Close attempt, publish stated compensation/refunds and critical-cargo recovery, release reservations safely |
| `BLOCK_CRITICAL` | Explicitly identified short indispensable historical transition only | Owner sees the blocker and must finish/resolve it; not an undisclosed default for arbitrary sidequests |

The owner-confirmed chapter transaction increments `phaseEpoch`, closes old live milestone windows and assigns every affected active run/destination reservation its disposition atomically. New run admission checks/locks the same campaign epoch, so a newly accepted old-phase run cannot slip between enumeration and commit. Use deterministic transaction lock ordering and retry serialization conflicts before publication. List affected active jobs, not only absent players, in the chapter notice.

A success racing cutover has one ordered result: if success commits first, it may apply its authorized old live outcome once and leaves sealed personal claims; if cutover commits first, the run follows its disposition and cannot submit old live mutations even if a world-local version number is unchanged. World effects check both world/milestone version **and campaign epoch/current temporal policy**. Empty world slots are not permission to create post-finale ancient alignment.

Successful sealed runs survive cutover unchanged economically; they do not need a new run or re-earned objectives. Completed world effects stay applied once. Personal landing/debrief never repeats them. The owner advances a main-spine chapter only after its required shared milestone and the owner's specified personal debrief receipt, plus deliberate chapter confirmation; side/patron arcs can be unfinished and follow the policies above. Readiness is not an indefinite absent-player veto.

### 38.5 Three explicit instance modes and restricted claim recovery

| Mode | Permitted activity | Export / history rule |
|---|---|---|
| `LIVE` | Current world economy, mining, encounters, authored work | Normal conserved physical sources and approved live world outcomes |
| `STORY_ARCHIVE` | Catch-up or preserved old-phase objectives with eligible personal progression | Never mutate live history; reconstructed physical inventories are non-exportable; bounded normal mission/personal bonuses remain allowed |
| `CLAIM_ARCHIVE` | Non-combat visit to an already-earned exact destination | No new objectives, markets, mining, boarding, loot generation or fresh story choice; claim stored entitlements only |

**Replay Mission (owner decision 2026-11-30).** The Journal has an Operations tab for tracked work and a Campaign tab for the current chapter, discovered story leads and resolved chapter campaigns. Resolved missions are grouped by chapter and show their recorded outcome, including failure and shared outcomes. If a resolved progress index survives but its mission history does not, show the known success from the completed index or **Outcome unavailable** when only resolution is known; never invent choices. A participant in a recorded terminal run may replay it for practice, including shared runs without that pilot's reward eligibility. If another pilot advanced the chapter without a run record for this pilot, show the recorded outcome and explain that replay is unavailable. A mission row opens its current briefing in a private, temporary instance through Replay Mission. The pilot can browse in flight and launch a replay from a dock. The pilot flies the mission and makes its choices through the usual controls. Their live ship stays at the departure berth. Only the latest eligible solo-success chapter mission can change its official outcome, and a later chapter mission must still be unaccepted. An eligible replay becomes official automatically, including on failure. The server checks eligibility again at settlement. Leaving before settlement keeps the previous outcome. The pilot can retry a failed official result while the mission remains eligible. Settlement updates the recorded result, choices, optional objectives and declared revisable story facts. The original completion record, reward receipts, campaign year and phase are retained. Earlier and shared completions remain practice-only and show **Outcome locked** in the Journal and debrief. This Journal action grants no repeat payouts or exports from the temporary instance.

Completing or cancelling a replay resumes the live ship in the replay's current system. Use the matching live berth when it is open. A pilot in flight resumes at a safe arrival point, and a pilot in hyperspace returns to the last reached system. Live access rules apply. A lost replay connection restores the departure berth.

The Campaign tab marks the current mission as a replay. Cancel replay sits next to Navigate to objective during the run. The completed replay's debrief provides Return to campaign and can be reopened through the Campaign tab.

At archived spawn, mark every reconstructed NPC hull/cargo/credit/ore/installed item `sourcePolicy=nonExportableArchive`. Boarding, sale, salvage, gifting and transfer handlers enforce the tag; a fresh encounter ID cannot turn a historical reconstruction into another real capital hull. Separately budgeted permitted ordinary rewards have their own generation event and source. Existing real player property or already-existing live contract cargo carried into an archive retains its original ledger/source identity and can be consumed/transferred only through declared contract handlers; it is not recreated on archive reset. No historical-market arbitrage or duplicate physical exports.

An accessible exterior archive/border offers a **claim-specific travel entry** for a sealed restricted-port entitlement. Authenticate that character's recorded historical proof and exact claim; use their recovered/insured ship with the usual single-owner transfer protocol, then require them personally to arrive/land at a non-combat instance of the same destination ID. Give a safe return route. This is an actual route, not merely a database port that cannot be reached. It grants no live-world coordinates/access and admits no unqualified guests. The entry/reward/exit operations are idempotent through disconnect/crash; no second active ship or PvP escrow is created by an archive transition.

Death after shared success does not destroy sealed account entitlements or change their locked results. Death/cargo loss before actual delivery does not magically create success. An ordinary accessible destination uses the normal route; archive travel is used only when required by the recorded historical/permission disposition. `CLAIM_ARCHIVE` keeps normal ship ownership and does not impose a second launch stake or duplicate/refund the existing stake twice. Its entry/exit and protected docking state are explicit character-presence transitions.

Silent Archive (system 40) is intentionally part of the **technomage-token-gated optional branch**, reached through Outer Veil (39). Gate entry to 39, passage toward 40 and haven landing per character; it is not a universal first-release destination. Show an undiscovered-region/assist-the-mages hint without leaking route coordinates. Authorized reachability tests include an eligible solo captain; do not confuse the connected baseline graph with universal access before unlocks.

### 38.6 Objective counters, attempt generations and freight custody

An attempt's mutable counters derive from committed objective contributions. Persist `(runId, attemptGeneration, objectiveId, sourceEventId)` and, where distinct objects are required, a unique logical source-entity contribution key. Insert/deduplicate the contribution and update the objective/success edge in one transaction. A rescued pod picked up twice is one pod, even with different notification IDs. A failed/abandoned attempt rejects late messages; retry increments generation or creates a new run and cannot inherit old contributions, timers, NPC kills or delivery IDs accidentally.

Every objective declares its count policy: `uniqueEntity`, `exactQuantity`, or `singleEvent`, with admissible source actors/instances and state predicates. Shared progress and individual support qualification are distinct records. Reconnecting/rejoining cannot reset contribution evidence, upgrade a guest to story-eligible or regenerate a target. Terminal-state notifications are idempotent; they do not add counters.

Contract cargo/passengers have explicit custody and provenance. Mission-bound lots cannot be sold, gifted, jettisoned as free trade goods or consumed by another contract; an authored transfer-to-carrier operation can move custody to an enrolled willing pilot without copying units. Ordinary commodity freight can use player-owned stock when the contract permits it, but the exact transferred units are consumed once. Passengers are entities/custody records, not freely tradeable ore counts.

Destination delivery is one version-checked campaign operation: verify current docking/destination and authorized custody → debit exact cargo lot units/move passengers into the delivery sink → insert the unique delivery/contribution record → update objective → if final condition, commit shared success and sealed rewards. Trade, jettison, damage/loss and other deliveries contend on those same lot/version records. A cached cargo count is insufficient. Duplicate delivery ID returns its original outcome; fresh IDs cannot consume already-delivered units.

If critical cargo is lost before success, an authored recovery/replacement transaction first retires the old delivery-custody generation, then issues a replacement under a unique recovery operation. Recovering the old physical object cannot satisfy the new contract or be sold for an unintended replacement-profit loop. Compensation/refunds and consumed collateral occur once. Delivered cargo is already in the sink and cannot later be “lost” when the former carrier dies.

### 38.7 Serialized reward generation and character presence

Each generation transaction locks/CASes `(campaignId, characterId, rewardFamily)` including sequence **and pity counter**, in deterministic character/family order. Under that lock allocate sequence, draw the result, update pity and persist the realized entitlement together with the event's frozen eligibility. Multiple drop slots use stable slot order. Aborts publish no roll or counter change; retries read the newly committed sequence. Duplicate committed source operations return prior entitlements without advancing pity. Claiming, gifting or opening an animation never modifies generation order.

One presence row per character, not per owned hull, drives same-system plunder eligibility. States include in-space ship, ejected pilot/rescue presence, docked, transit and absent. Ejected/rescue pilots count while physically present in that shared system; transit/absent do not. Docked ship switching atomically updates the active-hull pointer without removing the character's location. Destruction atomically records the old hull's terminal generation and the pilot/rescue destination/presence; replacement activates only through its recorded launch/recovery transition.

A plunder snapshot reads each qualifying character once, even if switching/being rescued; it never enumerates hangar hulls as extra players. Its immediate entitlement belongs to the character. Physical collection later checks the current ship generation, location, capacity and collection consent; a destroyed or previously active hull cannot collect. If a character has already transferred to another system before plunder commit, no old presence can backdate a share. These transitions use the campaign ledger/outbox/applied-tick mapping already specified.

### 38.8 Counterexample regressions required before campaign acceptance

| ID | Event sequence to exercise | Required result |
|---|---|---|
| C01 | Accept Vorlon and Shadow binding opt-ins concurrently | One character-wide acceptance reservation; conflicting intent rejected/ordinary-only |
| C02 | Complete binding quest, leave claim sealed, advance through sponsor departure, then land | Historical receipt/proof and earned loot; no new live compact/access |
| C03 | Refuse step 3, land, attempt step 4 | No matching patron key; reachable exterior branch and act completion remain |
| C04 | Seal live acceptance, launch catch-up same step with opposite choice, claim in reverse order | No competing progression intent; original pending claim or disclosed ordinary replay |
| C05 | Shared success and chapter cutover race, with world slot still unused | One serialization winner; no obsolete post-cutover live outcome |
| C06 | Owner advances while freight/escort and personal claims remain active | Explicit per-run disposition; no lost custody/progress or unreachable silent job |
| C07 | Die/defect after earning restricted-port claim | Accessible authenticated claim-only route, personal exact landing, safe return; no live bypass |
| C08 | Trade/destroy/jettison/sell the last freight units while delivering | Single lot winner; no success without consumed delivered units |
| C09 | Redeliver one rescue event or repick the same pod with a new message ID | Counter increases once for that logical entity |
| C10 | Old event arrives after an attempt fails/retries | Old generation cannot advance replacement attempt |
| C11 | Two rooms generate rewards while one character has nine misses | Serialized sequences; precisely ordered pity/results, no lost update |
| C12 | Plunder live target, reconstruct it in repeated archives, board again | No duplicated physical hull/cargo/credits; only declared separately budgeted rewards |
| C13 | Switch hull/destroy ship/rescue while plunder commits | One character share if present; no ghost collection or duplicate presence |
| C14 | One participant lands, another waits through reconnect/chapter change | First claims once; other remains sealed until their own authorized exact landing |
| C15 | Claim unique story reward in concurrent ordinary runs | One first-completion grant; every valid distinct ordinary run remains claimable |
| C16 | Unqualified friend follows mage route toward systems 39/40 | Entry denied; no borrowed token, alternate-side route or coordinates bypass |
| C17 | Crash at every contribution/delivery/success/claim/cutover boundary | Recover a committed prefix; no partial grant, lost escrow or duplicated world effect |
| C18 | Delayed old-patron debrief after explicit abandonment/defection | Ordinary entitlement survives; canceled story intent never restores permissions |

Cross-check all 38 launch mission units for reachable accept/refuse/failure branches, prerequisite acyclicity, exact destination access, guest restrictions, allowed chapters, cutover policy, cargo recovery, typed grants and finite continuation. Automated content validation rejects missing branch destinations, current-permission effects in claim-only archives, old-phase live mutations, and source-policy exports. A graph with a happy path is not enough; every explicit refusal and recovery branch needs an exit.

### 38.9 Correctness model and scope of evidence

A small reference transition model accompanies this review in Appendix E. Its bounded exhaustive searches exercise pending claims, chapter cutover, choice reservation, delivery races, generation-scoped objective events and serialized pity. It is a specification model, not the game's implementation, database or network. Passing it shows those selected modeled transitions preserve their invariants; it does not prove all campaign content or software bug-free. Retain it as an oracle/reference while M0 implements transaction/fault-injection tests against the actual game.


---

# Appendix A. Art production and asset pipeline

## Visual target and provenance

The visual target is the original television CGI: instantly legible silhouettes, industrial surface detail, strong faction color identities, and dramatic lighting against dark space. Preserve the character of the source-era designs without copying low-resolution artifacts, compression noise, or accidental rendering defects. Materials should read at game camera distance first and reward closer inspection second. Use restrained bloom, clear value separation, hard-edged spacecraft forms, and atmospheric depth; do not bury shape under panels, decals, scratches, or lens effects.

Every asset has a provenance record before production: `screen`, `production`, `licensed`, `inspired`, or `adapted` as defined in Section 3. Keep design provenance separate from the asset permission/usage record; a licensed lore source does not establish rights to a mesh or image. The record names sources, rights status, permitted use, creator, date, and approval owner. Screen recognition is a visual objective, not evidence of permission. Production and release decisions must resolve the applicable rights separately. Store source images and license evidence in an access-controlled reference library; never bundle unlicensed reference images in the game. Ron Thornton's account provides historical context, not a production license: https://www.lysator.liu.se/lurk/www.midwinter.com/lurk/making/thornton.html.

The initial recognizable ship roster covers Earth, Centauri, Narn, Minbari, Drazi, Vorlon, and Shadows. Each entry needs a visual reference packet identifying the intended screen-era variant, disputed views, scale assumptions, and features essential to recognition. The art lead and product owner approve that packet before modeling. Earth craft favor functional exposed structure and disciplined military markings; Centauri silhouettes are ornate, swept, and regal; Narn are broad, aggressive, and textured; Minbari are smooth, flowing, and organic; Drazi are compact, angular, and utilitarian; Vorlon forms feel luminous and living; Shadow vessels are dark, spidery, and unsettling. These are art directions, not substitutes for ship-specific reference.

## Production workstreams and deliverables

Assign named owners for modeling, UVs, materials, textures, outfitting and weapon assets, technical integration, and art direction. One person may own multiple streams, but each asset has explicit ownership and review status. Keep source and exports versioned together, with reference and approval records linked by asset ID.

1. **Reference and blockout:** gather traceable reference; write recognition features and dimensions; produce a neutral untextured blockout, orthographic contact sheet, and scale comparison. Review silhouette and proportions before details.
2. **Model:** deliver clean Blender source, evaluated export meshes, LODs, socket empties, collision proxies, and a short scale/orientation note. Keep major components editable and name objects consistently. Avoid unnecessary internal geometry and non-manifold geometry where it harms baking or collision.
3. **UV and bake:** deliver UV layout, texel-density notes, bake cage or settings, and baked normals/ambient occlusion where appropriate. Prevent accidental overlaps except deliberate mirrored or repeated regions, documented in the manifest. Avoid visible seams at likely camera distances.
4. **Materials and textures:** deliver editable source textures, exported KTX2 sets, material definitions, texture manifests, and a color-space declaration per map. Establish faction palette, finish and emissive limits on a representative asset before broad rollout.
5. **Outfits and weapons:** deliver reusable mountable meshes and data definitions, including attachment transform, compatibility tags, muzzle/emitter anchors, and material variants. Internal outfits deliver an icon/inspect illustration and configuration, plus a prop only when useful; only visibly mounted equipment requires an exterior mesh. Assess installed appearance, obstruction, firing direction, and animation clearance on representative hulls.
6. **Integration:** deliver validated GLB, runtime JSON, manifest, preview screenshots, automated validation report, and an in-engine review scene on both available renderer paths. Record exceptions and unresolved defects with owners.

A generative image is concept art or a reference candidate, not a usable 3D mesh. Do not imply that a 3D generation tool exists or will produce game-ready geometry. Terra may coordinate modeling and review through approved DCC tools when available; if a required DCC, plugin, access, or renderer is unavailable, report the specific blocker and provide the handoff package rather than claiming the asset was built or checked. Scripts used for export or validation should be versioned when actually developed; the Blender source itself remains the authoritative editable model.

## Runtime asset contract

Export glTF 2.0 binary GLB in meters, with +Y up. The game's local ship forward is **−Z**. Authoring tools and exporters can use different forward conventions. Record the exported effective forward axis, and apply a documented root adapter only when needed to meet the game contract. Never apply a blind 180-degree rotation to an already normalized asset. Verify with an asymmetric test ship and visible forward, right, and up arrows, including mounted weapons and movement; do not hide compensating rotations in individual ship definitions. Apply transforms before export and document any intentional pivot offset. Ship root origin is a stable maneuvering/reference point, not necessarily the center of the bounding box.

Provide named node anchors in each GLB: `mount_<role>_<index>` for compatible outfit attachment points, `engine_<index>` for thruster effects, and `cockpit_<role>` for view, pilot, or camera anchors. Include `muzzle_<index>` on weapon assets. Names are lowercase snake case, unique within an asset, and stable across LODs. Define local axes and any size/clearance limits in the manifest. Socket nodes persist independently of rendered LOD selection; a weapon mount is not inferred from a visual mesh. Invalid or duplicate required sockets fail validation.

Collision proxies are separate named primitives or simplified meshes under `collision_*`, with their own export and selection policy. They do not reuse or depend on the render LOD and must remain stable when visual detail changes. Define which proxies support broad-phase, physical collision, targeting, and damage hit regions; these purposes may use different shapes. Validate that colliders encompass the intended hull without enclosing empty silhouette gaps excessively, and test docking and close passes.

IDs are lowercase, dot-separated, stable, and globally unique: for example `ship.earth.starfury`, `outfit.earth.pulse_cannon`, and `weapon.pulse.cannon_a`. Filenames use the same ID plus a version or content hash where needed, such as `ship.earth.starfury.v001.glb`. The asset manifest maps IDs to versions, dependencies, provenance, LOD thresholds, material/texture variants, anchors, and collision files. Do not encode gameplay meaning solely in filenames or display names.

Author ship, outfit, and weapon content as versioned JSON against shared schemas. Validate at build time and again at runtime: schema version, unique IDs, supported component types, reference existence, numeric bounds, socket names and compatibility, and required asset dependencies. Invalid content yields an actionable error naming its file and field, and is rejected or safely disabled. Existing movement, mount, fire, damage, and visual primitives are configured through data; adding a ship that uses them requires no per-ship code. A genuinely new mechanic requires a reviewed engine extension, a schema change or supported component, and tests—not executable code embedded in content.

## Initial budgets and quality targets

These are provisional targets for representative gameplay on an agreed reference machine and browser, to be calibrated by measured frame time, memory, draw calls, and network size. They are not guarantees. Profile both Babylon.js WebGPU and WebGL2 paths, including multiplayer scenes, mixed factions, effects, and loading; availability and feature behavior depend on browser and device. See https://doc.babylonjs.com/setup/support/webGPU/.

| Asset | LOD0 triangles | LOD1 / LOD2 triangles | Typical texture allocation | Initial display target |
|---|---:|---:|---|---|
| Player fighter | 20–40k | 8–16k / 2–5k | 1–2 material sets, up to 2K each | Close chase and inspection |
| Large capital ship | 80–160k | 30–60k / 8–20k | 2–4 material sets, up to 4K each | Close flyby and fleet view |
| Mounted weapon/outfit | 2–10k | 0.8–4k / 0.2–1k | Shared atlas or up to one 1K set | Visible in loadout and flight |

Triangle counts include visible submeshes but exclude collision proxies; texture sizes are dimensions per map, not guaranteed resident memory. Establish LOD transitions by projected screen size and measured error, with hysteresis to reduce flicker. Keep silhouette-changing features at lower LODs and test transition during camera movement. A tiny distant representation may use an additional impostor or cull policy if profiling supports it. Budgets must cover per-instance cost, skinning or animation where present, transparency, shadows, effects and material draw calls, not triangle counts alone. Set explicit texture residency, download, and draw-call budgets once target devices and scene concurrency are agreed.

Use KTX2 for GPU texture delivery with a documented transcode/fallback policy for supported devices. Base color and emissive color are sRGB; normal, metallic, roughness, occlusion and masks are linear. Check the actual loader and compression settings with known test charts; avoid double conversion. Preserve high-quality editable sources, document generated mipmaps, alpha mode, channel packing, compression method, source dimensions, and provenance. Normal maps must be tested for correct tangent basis and green-channel convention. See https://github.com/BabylonJS/Documentation/blob/master/content/features/featuresDeepDive/materials/using/ktx2Compression.md.

## Review gates and acceptance

Section 37 supplies the binding reference-packet, matched-view, faction-benchmark and independent-review acceptance procedure; the stages below implement those gates.

Each ship receives more than one meaningful iteration: at minimum, an initial blockout review and a revised review that addresses documented feedback. Additional rounds are driven by unresolved acceptance criteria; do not demand arbitrary polishing iterations after approval. A contact sheet compares the same intended variant and matched views: front, rear, left, right, top, bottom, three-quarter, and a known-scale view, plus close-ups of signature features. Label missing or ambiguous source views. The reviewer records specific proportion and silhouette discrepancies with annotated reference, owner, and disposition.

**Hard gate:** the art lead and designated subject reviewer approve silhouette, overall proportions, distinctive features, orientation, and scale assumptions before detailed modeling or texture production. A later regression reopens this gate. Where references disagree, document the selected interpretation and approver. Texture and detail cannot compensate for a failed silhouette.

Subsequent gates cover UV/bake artifacts; faction material readability under neutral and game lighting; mount fit, thrust and muzzle direction; collision behavior; LOD stability; performance; and runtime schema/asset validation. Review the actual imported asset under representative Babylon.js camera, exposure and lighting settings, on available WebGPU and WebGL2 paths. Capture renderer/browser/device/build, screenshots and issues. Compare in-engine appearance to the approved contact sheet, including dark scenes and small on-screen scale. An unavailable renderer is a recorded outstanding gate, never a reported pass. Final acceptance requires signed-off visual review, passing validation, documented provenance and delivered editable sources.

## Landing art: style, generation and delivery

Landing art is a curated 2D background, not a 3D location or real-time generated view. Create a coherent widescreen portfolio with an optional safe crop for narrower screens. Reserve the lower center and side areas specified by UI layout for legible interface overlays; avoid embedded text, logos, watermarks, and tiny narrative details that need to be read. Use layered depth, atmospheric perspective, strong architectural silhouettes, and a plausible horizon. Keep faces incidental unless the location requires them. Use faction-specific materials and color accents while sharing cinematic framing, believable scale, and a restrained original-CGI sensibility. Generate concept candidates offline, select and art-direct them, repair artifacts, and approve final images for rights, anatomy, architecture, faction identity, and UI legibility. Record model/tool, prompt, seed if available, edits, creator, and usage rights. A generated candidate is not automatically accepted or canon.

Pre-generate and package or CDN-host reviewed variants. Select deterministically from a stable port ID plus an explicitly defined content epoch, so a location remains visually stable within that epoch for all players; version and cache the selected image and provide a bundled low-resolution fallback. An art epoch is a configured campaign-state tag such as peace, occupation, or reconstruction. Its approved asset bindings change through authored chapter/local-state transitions or content releases, never clock-dependent prompts. Optimize modern formats with a compatible fallback, responsive sizes, and declared color profile. No paid AI service or live inference sits in the critical play path. Coordinate any faction-specific art with the actual port and rights catalog rather than assuming every location has every faction variant.

### Eight initial briefs

1. **Earth — orbital departure concourse.** Cool blue-white daylight through vast windows; a functional terminal overlooking Earth and angular military traffic. Industrial beams, practical wayfinding shapes without readable text, human scale in foreground. The planet dominates the distance; keep UI-safe dark structure at the lower edge. Mood: orderly optimism with military restraint.
2. **Mars — frontier trade port.** Rust-red dust and muted ochre under a pale sky; pressure-sealed hangars, cargo crawlers and habitat domes embedded in rock. A small ship and distant settlement establish scale. Make dust atmospheric rather than opaque; mood: resilience and busy commerce.
3. **Babylon 5 — station approach and docking.** Use a recognizable exterior arrival establishing view of the long cylindrical station with Epsilon III, layered traffic and work lights. If an interior docking-concourse variant is chosen, show only physically plausible partial hull views through windows rather than the entire station from inside itself. Prioritize correct proportions and recognizable structural features against a clean silhouette. Mood: multicultural diplomatic crossroads, bustling but credible.
4. **Centauri — imperial port.** A grand terrace overlooking sweeping, ornate towers and a harbor of elegant curved vessels. Warm ivory, gold, wine red and violet shadows; decorative details frame rather than clutter the focal ship. Mood: aristocratic splendor with an undercurrent of decline.
5. **Narn — fortified trade basin.** Heavy angular stone and metal structures, rugged industrial cranes and broad vessels. The 2258 peace variant preserves surviving vegetation and civilian activity; the occupation/aftermath variant uses a damaged, dusty horizon and disrupted services. Do not apply later devastation to every historical state. Earthen reds, dark bronze, charcoal and restrained firelight. Human-scale traders suggest trade without softening the architecture. Mood: defiant, practical, hard-won stability.
6. **Minbari — serene arrival hall.** Flowing pale architecture opens onto a quiet landing garden and a sleek, organic ship. Silver-blue, pearl and soft teal, with controlled luminous accents; asymmetry and graceful curves carry the image. Mood: contemplative, ancient and technologically sophisticated.
7. **Drazi — working freight dock.** Compact angular ships, exposed gantries and stacked containers in a busy orbital port. Muted green-gray and industrial amber with sharp silhouettes and practical wear. Use workers and equipment to show scale. Mood: energetic, direct, commercially pragmatic.
8. **Ancient — unexplained ruin.** A remote landing shelf beside monumental eroded forms whose original purpose is uncertain, beneath a vast star-filled sky. Restrained indigo, stone and a single faint, otherworldly light; avoid explicit attribution to a known ancient faction until narrative approval. Mood: awe, age and mystery, with a clear safe route for the player's arrival.

---


### A.1 Version 1.1 asset work additions

Create bounded asset packets for starter mining beam/scanner/grapple, boarding pod/drone, ore chunks and three asteroid fracture families, personal loot icons/rarity presentation, the four core technomage outfits and haven illustration, and forty-system scene/port coverage. Every visible weapon/outfit follows the same reference→geometry→material→in-engine review gates; internal equipment uses inspect art/icons unless an exterior model is meaningful. Dynamic world alignment changes approved port overlays/traffic/lights, not the civilian species' entire architecture. Ship loot variants reuse approved silhouettes with bounded material/attachment variants. PvP/hostility/trade UI uses clear icons/text rather than a new ship-mesh family.

Each of forty system records needs a scene descriptor, backdrop/landmarks and service/encounter/ore profile; every normal inhabited launch port needs an approved illustration or an intentionally reused reviewed port-family variant. Ancient homeworld service scenes/haven need bespoke brief and access-state review. No GPU-budget exemption is granted for mining fragments, decoys or extra loot effects.

---

# Appendix B. Campaign content and player experience

## Promise and boundaries

The player begins in 2258 as a human businessperson arriving at Babylon 5 with a modest civilian ship, limited credit, and a reason to seek a new market. The game is a browser-based exploration and trading game: identify an opportunity, equip a ship, travel through a living sector, react to an incident, land, and see the consequences in the people and markets encountered there. Combat, negotiation, hauling, and rescue are viable tools, not separate campaigns that require a fixed class.

The authored main plot spans 2258–2262. It runs alongside the broad chronology of Babylon 5 without requiring the player to replace its principals or replay television episodes (the captain may take part alongside canon events as a civilian or auxiliary pilot; see Section 3.1). The Shadow–Vorlon confrontation and its resolution belong in early 2261, corresponding to season 4, not season 5. The 2262 chapter deals with the aftermath and the younger races' choices. Major dates and public turning points are authored and fixed; player choices decide local consequences, relationships, access, and which firsthand perspectives are available. All quantities below are **provisional gameplay tunables**, not claims about canon.

The busiest alien traffic and recurring commercial contacts are Centauri, Narn, Minbari, and Drazi, alongside humans. Their cultures contain competing interests; no reputation score makes an entire species behave alike. Canonical hubs remain represented on the map, with docking, access and services following authored historical conditions; Babylon 5 remains the primary return hub. Procedural content cannot destroy canonical hubs, kill protected canon characters, or advance the main chapter.

**Release boundary:** one pilot controls one ship; there is no multicrew in the initial release. Target persistent private campaigns support 1–8 players, with four concurrent players the initial release target and 5–8 a later capacity milestone subject to networking and playtests. Smaller groups can complete required objectives without filling slots. Ship and outfit ownership, character progress, and mission history persist between sessions. The host controls campaign access and chapter advancement; no public matchmaking is required.

## A first 20 minutes

1. **0–3 minutes:** Create a human proprietor, name the company, and arrive at Babylon 5. Establish movement and docking through a short supervised approach; accessibility options permit assisted flight and remappable controls.
2. **3–7 minutes:** Meet a dock broker and pick one of two equally profitable starting jobs: deliver medical supplies or move commercial components. Show cargo capacity, purchase price, promised payment, destination, and expected travel cost before acceptance. Provide a small reserve so purchasing cargo cannot soft-lock the player.
3. **7–12 minutes:** Launch, plot a short route, and encounter a harmless navigation obstruction followed by a simple signal. The player can inspect or ignore the signal. A short tutorial teaches scan, dialogue, and a low-risk escape; combat is optional.
4. **12–17 minutes:** Land, deliver, and see the ledger reconcile expenses and rewards. A named contact reacts to the signal decision. Present one affordable equipment choice, including a control retrofit preview, with no irreversible purchase required.
5. **17–20 minutes:** Offer three visible next leads: a second trade route, a faction contact, and a group-ready distress call. A friend can join at the station, fly their own ship, and accept a shared job. Set a clear goal for the next session, such as gaining a trusted introduction rather than grinding a currency target.

Onboarding succeeds if the player understands where profit came from, can launch and land unaided or with chosen assistance, and can name one choice they want to pursue. Never require reading a lore primer to navigate the first job.

## Persistent co-op and chapter ownership

A private campaign has a **shared world state** and each character has **personal story flags**. The shared world tracks the host's selected chapter, availability of authored locations, public consequences, and a small set of group decisions explicitly labelled before commitment. Personal flags track completed steps, choices, introductions, licenses, ships, credits, and relationship changes. The campaign owner advances a chapter only after completing its authored milestone and deliberately confirming the change at a station. The interface shows the year, affected activities, who is behind, and the catch-up option before confirmation; no vote silently advances someone's personal story.

A destination-authorized guest can join an eligible owner's mission, contribute as a pilot, earn sealed ordinary personal loot/base-pay entitlements and gain reputation for actual actions, then claim mission rewards only on their own exact-destination landing. Joining does **not** mark a skipped prerequisite or story step complete, confer a personal story reward, or force a personal choice. A player already on that exact personal step may opt in before launch to record it, including personal dialogue responses where the mission supports them; physical outcomes follow the shared approved branch; otherwise the mission is assistance only. Ordinary rolls are independent per qualifying participant, including guests; support pilots qualify without final hits. Sealed entitlements are revealed/granted only after each character lands at the exact destination, so one pilot cannot claim for the others. Ship/outfit licenses are earned through the player's own qualifying arc completion, not borrowed through the host.

A late arrival can launch earlier personal chapters as **catch-up instances** from a station archive. The instance preserves its original year and local outcomes, pays normal first-completion rewards, and returns the group to the current shared world afterward. The player may invite friends; helpers get published baseline compensation and ordinary personal equipment rolls on their own destination landing, but no skipped flags or unique first-completion rewards. A completed step can be replayed for story practice, ordinary randomized gear and disclosed baseline compensation, with no repeated unique story rewards, license grants or world-state changes. Only separately labeled bonuses may cool down. If a step's authored prerequisite is missing, the archive points to the next available prerequisite rather than pretending it was completed. Older instances update only the eligible personal historical lineage; typed grants cannot reopen a departed patron's live permission. A pending sealed story intent is claimed or explicitly abandoned before competing catch-up progression. Reconstructed archive goods cannot enter live ownership. Section 38 governs these states; earlier world events remain unchanged. Shared-chapter prerequisites are limited to the owner's main milestones, so an absent guest cannot indefinitely stall the world. The owner may deliberately advance after the notice/confirmation rules in Section 11; this never marks an absent character's steps complete.

## Faction journeys and ship access

Each four-step arc is an authored, original local story connected to major events but does not retell an episode. Each arc supports meaningful noncombat and piloting/combat approaches across its steps, with comparable progress; a dialogue investigation does not need an artificial combat branch. Finish the first two steps to obtain a reliable **purchase license** for the faction's starter hull and basic outfits; finish the fourth for an advanced outfit license, an authored relationship outcome, and a time-appropriate lead toward a larger hull. A license exposes stocked items at a named vendor at a stated price; it does not grant the ship for free. Mission rewards and an optional trade contract cover a reasonable path to that price, without requiring random drops or an opposing faction's hostility. A human-compatible control retrofit becomes available at the same vendor with the first license; it consumes a disclosed equipment slot and a modest fixed installation fee, with no hidden racial penalty. The retrofit applies to explicitly player-purchasable hulls, not every ship seen in traffic.

| Faction | Four authored missions: objective and meaningful choice | Unlock and outcome |
|---|---|---|
| Centauri | **1. A Better Manifest:** audit a disputed shipment; return missing goods or compensate the buyer. **2. Family Credit:** escort or negotiate passage for an indebted merchant; choose a transparent loan or help renegotiate it. **3. The Quiet Auction:** investigate stolen cargo at an auction; expose the broker publicly or provide evidence privately. **4. House Accounts:** prevent a commercial feud from endangering dockworkers; back mediation or a lawful seizure. | After 2: access a **Sentri** with the approved game-scale proportions and Centauri basic systems with retrofit. After 4: advanced Centauri outfit license and either a merchant-house patron or independent broker contact. Vorchan and Octurion can appear as traffic or major-story vessels; a later player Vorchan is planned after its command/handling gate, not a first-release promise. |
| Narn | **1. Missing Consignment:** trace relief cargo; recover it or arrange replacement supplies. **2. A Fair Berth:** secure a dock slot for displaced traders through scheduling or escort. **3. The Witness Ledger:** protect a witness to a corrupt requisition; preserve anonymity or pursue public testimony with consent. **4. A Route Worth Holding:** keep a civilian supply line open by scouting an alternative or defending the convoy. | After 2: access a **Frazi** and basic Narn systems with retrofit. After 4: advanced outfit license and a relief-network or transport-union contact. G'Quan appears as a story vessel; it is not a player purchase in the initial release. |
| Minbari | **1. A Delicate Delivery:** deliver an instrument without damaging its calibration; fly carefully or arrange protective packaging. **2. The Unanswered Signal:** investigate a survey ship; respect its crew's privacy or ask permission to share a useful finding. **3. Three Accounts:** reconcile contradictory reports of a border incident through evidence, not species stereotypes. **4. The Open Passage:** prevent a misunderstanding from closing a civilian corridor; broker terms or evacuate stranded crews. | After 2: access a **Flyer** with the approved game-scale proportions and basic Minbari systems with retrofit. After 4: advanced outfit license and a scholarly or trading contact. Nial is an advanced player fighter unlocked by the completed four-step arc in M3, with a higher price and required retrofit; Sharlin is a non-purchasable major vessel at launch. |
| Drazi | **1. Dockside Wager:** resolve a shipment wager by checking both manifests or arranging a rematch delivery. **2. A Crew in Need:** retrieve a stranded crew or pay for a recovery tug. **3. Right of Passage:** settle a disputed route through a timed demonstration or negotiated toll. **4. The Broken Agreement:** uncover who diverted a joint convoy and secure restitution through evidence or recovery. | After 2: access a **Sky Serpent** with the approved game-scale proportions and basic Drazi systems with retrofit. After 4: advanced outfit license and a convoy captain or port representative contact. Sun-Hawk appears in traffic first; later player command is planned after its handling gate, not a first-release feature. |

The starting civilian vessel handles cargo and exploration; the **Starfury** is an early player fighter and the **Thunderbolt** a later player fighter, time-gated to its story era. **Olympus** is a planned later player commission after its handling gate; **Hyperion** and **Omega** are required NPC traffic/story ships without a player-ownership commitment. A **White Star** is a planned late-story playable commission/assignment after its narrative and handling gate; it appears as an NPC before that release milestone. No player-purchasable capital ship is required for the campaign. Every named asset is subject to rights, canon review, and production feasibility.

## Three ideological routes

*Superseded by Section 29.1 (owner, 2026-11-27): the routes are now patron pull (◇ order / ◆ ambition) earned from story forks, with brokers approaching in social areas; pilots who sign neither compact follow the unaligned route. The text below is historical.*

These authored routes record a pattern of actions, then make their cost visible. They are not alignment buttons or mutually exclusive species scores. The player sees observable contact behavior and consequence clues, not the numerical hidden-attention score, and may refuse a request. Foreshadowing can begin in 2258, but explicit ancient recruitment and technology rewards are chapter-gated to the authored escalation rather than unlocked by two tutorial deeds. Choosing a route does not instantly turn former allies hostile; specific contacts respond to specific witnessed actions, with time to repair trust.

**Shadow attention — leverage and coercion.** The complete six-step first-release service arc is specified in Section 29; the three scenes below are its core themes, not a later-release deferral. Repeated piracy, intimidation, or manipulation can attract an intermediary after the player has made at least two consequential choices and received a clear warning. **1. An Offer of Protection:** a contact offers intelligence on a rival shipment; the player can use it, warn the target, or refuse. **2. A Useful Shortage:** the intermediary asks the player to engineer scarcity; sabotage, expose the plan, or find a voluntary alternative. **3. The Price of Influence:** the intermediary threatens a dependent NPC unless the player escalates. The player may comply, protect the NPC at a cost, or sever contact. Compliance provides a powerful but bounded trade advantage and worsens affected relationships; refusal opens a rescue/debt follow-up. This route must make escalating coercion legible rather than depict exploitation as free power.

**Vorlon attention — service and obedience.** The complete six-step first-release service arc is specified in Section 29; the three scenes below are its core themes. Repeated humanitarian acts, such as aiding neutral crews, can lead to a quiet request after two distinct deeds. **1. The Unmarked Supply:** deliver aid without publicity or insist on an accountable recipient. **2. A Necessary Silence:** withhold information from a trusted civilian or demand a safer way to protect them. **3. The Order:** a directive now conflicts with the welfare and agency that initially drew attention. Obey, question, or refuse and protect those affected. Obedience may preserve access to an unusual support benefit but damages trust with the affected people; defiance retains their agency and opens an independent alternative. The moral reversal is presented through concrete consequences, not a surprise irreversible punishment.

**Younger races — independent cooperation.** This path remains accessible whether ancient intermediaries have noticed the player. **1. A Shared Table:** bring representatives from two younger-race communities together over a practical supply problem. **2. The Evidence Commons:** help them exchange verified information without surrendering control to an outside patron. **3. Our Own Terms:** in the 2261 aftermath, support their chosen agreement, or help them revise it if they disagree. In 2262, the resulting network offers a mixed-faction trade contact and a repeatable, capped cooperation contract. The outcome reflects the player's prior contacts, but no one faction has to be an enemy. This route provides a full resolution rather than a consolation ending.

## Procedural activity with authored guardrails

Generate from authored templates, compatible locations, faction participants, and checked state, using deterministic campaign seeds. Compose incidents and NPC details from bounded pools; no runtime language model is needed. An event must validate reachability, player equipment, campaign chapter/year, faction relationships, and available responses before spawning. Outcomes write only allowed local variables, inventories, prices within caps, and NPC state. Story arcs, canonical dates, unique unlocks, and shared chapter changes remain authored. If a selected template fails validation, choose a safe fallback rather than block travel. Surface an event's expected risk and any timer before commitment; never insert unavoidable combat into a tutorial or a player who selected a low-risk route.

One playable civilian example starts in the Zócalo. A Wayfarer survivor asks after family if the wing brought survivors home. Recovering the archive instead exposes a duplicate pressure-plug batch. After the station breaks with Earth, the board can offer a disputed stamp or missing blankets. These are original incidents on the public New Harbor and Meridian Spur route. The campaign seed and pilot’s completed jobs vary the offer. Accepting locks the contact, evidence and ports across chapter changes and reconnects. The pilot can share the evidence or file it privately. The Journal, chart and wing HUD guide the same contract.

Six reusable archetypes:

1. **Distress and recovery:** locate a disabled ship, choose repair, tow, medical aid, or call a rescue service. The crew may return later with thanks, a debt, or a request.
2. **Pirate interception:** pay, evade, negotiate, or fight; a surrender can be honored or broken, and consequences depend on witnesses and conduct. A low-risk path is always signposted.
3. **Market disruption:** a delayed shipment alters local demand within a capped band; verify the shortage and supply it, or expose manipulation. Expiry prevents permanent price distortion.
4. **Navigation anomaly:** scan a hazard, plot a safe detour, or deploy a probe. Rewards are survey information or a modest salvage claim, never a canonical revelation.
5. **Cargo dispute:** inspect manifests and interview parties on landing; mediate, return cargo, or refer the dispute to authorities. Evidence can be incomplete, and the result follows what was actually established.
6. **Recurring contact:** a previously met NPC arrives with a personal problem tied to their persistent status; the player can help, suggest another contact, or decline without erasing the relationship.

**Worked chain: The courier who came back.** Stage 1, on a travel lane, the group receives a distress call from Drazi courier Vela, whose engine is failing. A scan reveals a coolant leak and a nearby unstable debris field. One pilot can stabilize the engine while another scouts a safe corridor; a solo pilot can do both sequentially or pay for a tow. The group chooses to deliver Vela and cargo, call a service, or depart. Record rescue method, whether the cargo was opened, and Vela's condition. Qualifying participants lock the displayed rescue payment and personal loot on success and claim separately by landing at the declared destination; a raw non-mission salvage interaction follows the immediate plunder rule instead.

Stage 2, on a later landing at a compatible port, Vela appears in person; if the group departed, a recovery service brought her home and she is cautious rather than dead. A consignee disputes her delivery record. Players can inspect logs, interview the dock clerk, or front a refundable bond; two pilots can investigate different leads in parallel, but either can do all tasks alone. The evidence points to a clerk's erroneous timestamp, with no forced villain. Choose private correction, public hearing with Vela's consent, or withdrawal. Persist Vela's trust and the resolution; a player who missed stage 1 can help without receiving its story flag.

Stage 3, at a later landing after a cooldown, Vela offers a cooperative delivery or asks for help if the dispute remains open. A complication involves a pirate demand, with negotiation, an alternate route, or defense available. One pilot can carry cargo while another scouts; select enemy pressure and required interactions for the active pilots when the event is accepted; do not invisibly rescale an underway event on disconnect. Finish with an itemized reward, Vela's response to the earlier choices, and a bounded vendor discount or new contact. Failing to deliver causes a repairable debt or replacement contract, not a dead NPC or a blocked main plot. The chain is one authored template with variable location and participants, not a generated main arc.

## Reputation, economy, and failure

**Encounter reporting and memory (December 15).** One authored story record per seasonal theme supplies the paired calls and acknowledgements, confidentiality policy, public outcomes and private patrol callback. Shared rules select the message using the encounter identity and actual rescue state. The authority at the reader’s port frames fleet news, including during occupation. A neutral report attributes support without claiming victory. The same incident controls private recognition, local consequences and public reporting. A patrol callback spends the existing favour only when a ship actually takes the assignment. See [Encounter voices and the Port wire](docs/plans/encounter-voices.md).

**Shipment relief (December 15).** Losing an accepted supply runner opens a shared 12-lot shortage. Food and spare parts carry a 15% premium, medicine 25% or 30% under siege, subject to market limits. A successful local supply handoff eases prices by 10%. Effects refresh without stacking and expire after three contract cycles or one simulation hour, whichever comes first. Verified imports sold or delivered on emergency purchase orders reduce the same remaining demand and premium proportionally. Local purchases cannot satisfy it. Public dispatches report progress, and trusted pilots can see current bids at observed markets. Ignored calls carry no penalty.

Track **trust** separately for each contact/faction, **conduct** tags for witnessed actions (aid, fair dealing, coercion, piracy), and **legal standing** by jurisdiction. Use public faction standing from −100 to +100 with +20 for introduction, +40 plus two arc steps for starter licenses, and +60 plus arc completion for advanced outfits. Contact trust is a separate value. Exact bands are hostile (−100..−50), distrusted (−49..−1), neutral (0..19), reliable (20..39), trusted (40..59), commissioned (60..100). A commission band does not automatically grant every military license. Quest completion supplies enough trust to meet its advertised threshold even after normal neutral choices; if a player incurred a specific penalty, a named remediation contract restores the missing amount in at most two completions. Show progress, the next qualifying action, and any conflicting prerequisite. Rewards never rely on rare random spawns. Trust changes apply to relevant witnesses and institutions, decay only if explicitly shown, and do not automatically lower all rival-faction scores. Violent acts can create immediate local consequences, but relationships and legal penalties change through attributable actions, not a global faction flip.

Prices are visible before transactions and include cargo volume, fuel, docking, repairs, and any tariffs in the projected margin. Regional stock and demand refresh on a campaign clock and react to completed deliveries within fixed bounds. Provisional rules: clamp ordinary price deviations to ±25% around a route baseline; each delivery reduces its own shortage bonus and increases destination supply; consume a finite per-market demand quota; apply transaction costs; and prevent instant resale of the same item at a profit in the same market. Generate offers from a route's full round-trip cost, not isolated buy/sell prices. Server-authoritative inventory and atomic transactions prevent duplicating goods on disconnect. Simulate repeated loops and groups pooling cargo to ensure no zero-risk, unlimited money path; a successful trade should remain worthwhile, and rare story rewards should not become essential capital.

A disabled ship triggers rescue, a repair bill capped to a provisional 10% of liquid credits, and partial loss of mission cargo where the contract states that risk in advance. Essential starter access and a small protected reserve remain. Players may borrow a basic loaner and take a recovery job. An important NPC is injured, evacuated, or otherwise preserved when required for an authored continuation. A failed mission records a consequence and offers an alternate recovery step or a paid retry; it never forces a campaign restart. On disconnect, the server retains committed inventory and story flags and applies Section 13's vulnerable safety-controller/reclaim/retreat rules; it never removes an endangered ship for a free escape. Reconnection resumes the existing authoritative ship or its persisted destruction/recovery outcome. A group may finish without them; a disconnected player retains a story-eligible sealed entitlement only if opt-in/participation were recorded before success; their personal story flag is written after their own later valid destination landing. Show the outcome and any recovery opportunity upon return.

## Production and evidence of fun

Within the dependency gates in Section 19 (which govern implementation order), prioritize content in this order: **(1)** flight, docking, one trade loop, saves and reconnection; **(2)** personal flags, assistance rewards, catch-up and chapter confirmation; **(3)** one two-player-capable distress chain and its solo route; **(4)** one complete faction arc and ship/retrofit pipeline; **(5)** the remaining three arcs and their starter assets; **(6)** both complete first-release ancient service arcs, the technomage haven arc, forty-system content, loot/mining/boarding/trade/PvP gates; **(7)** early-2261 finale/2262 milestones, further event breadth and late-game candidates. Validate each slice before adding assets. Initial content should prioritize the four common alien traffic groups and a handful of reusable locations, with limited voiced or bespoke cinematic material. Rights and canon review precede public release; named ships and characters do not establish licensing permission.

Run observational playtests with new players and fans, first solo and in pairs, then four-player groups with a deliberately absent and returning guest. Test 5–8 only when capacity work is ready. Give no explanation beyond the game UI. Record completion and time for the first 20 minutes, whether players can explain profit and plot a route, and whether they can identify a consequence of a choice. For a provisional target, at least 80% should complete a first delivery within 20 minutes and 75% should correctly explain why their balance changed. Track minutes between meaningful decisions, voluntary second-session intent, use of different approaches, deaths that require external help, and reported clarity of rewards. Ask players what they wanted to do next and where agency felt false; inspect drop-offs rather than optimizing only retention.

Run focused acceptance sessions for each faction: complete its first two missions with no grinding and purchase the promised hull and human retrofit; then complete the full arc using a noncombat approach. Test every ideological branch, including refusal, and verify that 2261 and 2262 outcomes are coherent. In co-op, deliberately join a later mission without prerequisites, verify money but no skipped flag or license, play the catch-up instance, and confirm the current world is unchanged. Disconnect during travel, a transaction, and immediately before and after mission commit; check for no duplication and a visible recovery state. Simulate repeated trade loops and procedurally generated events across seeds, checking price caps, reachable options, and protected-world invariants. Treat all targets as hypotheses to revise after observation, not as canon or commitments to ship untested features.


---

# Appendix C. Original design review log and remaining verification

## C1. Original version 1.0 review performed

The coordinator assembled the subsystem specification and the separate GPT 6.1 Terra art/content contributions, then assigned another GPT 6.1 Terra worker an independent critical review. The coordinator checked the findings against the user's requirements, corrected contradictions, and added binding implementation contracts and concrete catalogs. This is a **document/design review**. No playable build, mesh, texture, generated illustration, load benchmark, or human playtest was produced or passed as part of this document.

## C2. Findings and dispositions

| Finding | Severity during review | Resolution in this baseline |
|---|---|---|
| Reactor/capacitor consumers could double-count power | P0 | Section 26.1 defines reservations versus actual draws, tick order, capacitor eligibility/priority, and mutually exclusive charging/discharge |
| Governor behavior at zero power and after allocation change was ambiguous | P0 | Sections 6 and 26.1 define a bounded dissipative abstraction, frame, order, and current/full-power HUD values |
| Combat authority stopped before exact firing/hit ordering | P1 | Section 26.2 defines action IDs, authoritative ammo/energy admission, hit ordering and client-effect confirmation |
| Checkpoint rewind could conflict with spent inventory or destroyed/transferred ships | P1 | Section 26.3 defines committed tick journal, checkpoint boundary, idempotent replay, and owner generations |
| Guest/replay money and salvage could be farmed or claimed twice | P1 | Section 27 now defines stable claim keys, personal destination claims and repeatable ordinary loot; Section 28 separates shared physical lots from personal bonuses |
| Chapter readiness and mission branch disagreement had no selected policy | P1 | Section 26.4 selects explicit individual opt-in, unanimous affected-participant branch approval, and deliberate owner chapter advancement |
| Ship ownership promises differed between roster and content appendix | P1 | Section 26.5 unifies initial acquisition, later planned player hulls, NPC commitments and optional candidates; Appendix B wording corrected |
| Example loadout mixed mounts and internal slot identity | P1 | Mounted assignment now uses `mountId`; Section 26.2 requires exactly one target kind and a self-contained W0/G1 sample pack |
| Muzzle positions had no end-to-end server transform contract | P1 | Section 26.2 defines compiled socket/pivot/muzzle composition and asymmetric validation fixture |
| G1 required ammunition behavior without an explicit worker task | P1 | Section 19 queue and 26.6 add SIM-WEAPON-AMMO-01 and SAVE-JOURNAL-01, with dependency fixtures |
| “No grind” faction access lacked measurable economy proof | P1 | Section 26.6 supplies starting balance, net job pay, standing, package costs, stock guarantees and a Nial trade-in fixture |
| Appendix references preceded their actual content | P1 | Appendices A–D are included; navigation describes their purpose and the design-only validation boundary |
| Art contributor used a second provenance vocabulary | Integration finding | Appendix A uses the same screen/production/licensed/inspired/adapted tiers as Section 3, separately from asset permissions |
| Art epoch could be mistaken for a release version rather than war/occupation state | Integration finding | Appendix A defines campaign-state art tags; Section 12 binds reviewed variants to historical/local authority state |
| Disconnect recovery wording could grant a free combat escape | Integration finding | Appendix B now refers to the vulnerable safety-controller and persisted outcomes of Section 13 |
| Re-review found inconsistent physical collision/governor order | P1 | Section 26.1 now places physical hull sweep/impulses before governor, then weapon sweeps/damage, with one explicit tick sequence |
| Re-review found run-local keys insufficient for first-completion uniqueness | P1 | Section 26.4 adds a separate cross-run character/step/reward unique claim, committed atomically with completion and grants |
| Early faction stories were too abstract for operational delegation | Quality finding | Appendix D adds objectives, prerequisites, co-op roles, failure and acceptance for eight concrete scenario families |

P0/P1 above describe findings in the original draft. Version 1.1 changes rewards, first-release scope, mining and PvP as recorded in Sections 27–34; those current rules replace the prior historical dispositions where noted. Implementation can still reveal new issues; workers must raise contract conflicts rather than silently choose divergent rules.

## C3. Important risks kept explicit

1. **Handling fun is not established by equations.** The power-driven governor is intentionally nonphysical; tune transition rates and assists before increasing map size.
2. **Original-CGI fidelity needs actual references and renders.** A detailed prompt or generated concept does not prove a ship is correct. Silhouette, scale, paint, weapons and lighting require independent matched-view review.
3. **Four-player persistence has a correctness-first journal cost.** Benchmark durable per-tick commits, replay time, bandwidth and server tick latency before claiming eight-player capacity. Optimize the implementation without weakening ownership/resource invariants.
4. **The complete 2258–2262 campaign is large.** Ship and story breadth follows the staged release plan. The slice must be enjoyable on its own.
5. **More advanced technology can erase build diversity.** Minbari/ancient efficiency must retain price, compatibility, heat, obligations, and counterplay.
6. **Procedural surprises can become interruption spam.** Quiet periods, family cooldowns, escape choices, and recurring NPC continuity are required. Measure repetition rather than equating randomization with variety.
7. **Public release is a separate production decision.** Keep provenance and permissions records; do not assume fan status or an available reference grants distribution rights.

## C4. Implementation evidence still required

M0 must produce actual executable schemas/types, a complete sample content pack, reference packets, and supported toolchain decisions. M1/G1 must prove GPU startup and shared authoritative flight/fire. G2 must prove trade/jump/mission/reconnect correctness and the intended representative art. G3 must prove all four alien acquisition paths and recognizably distinct equipment. Human playtests and device benchmarks decide whether the game is fun and performs well.

The document is ready to drive that staged work. It does not authorize a coordinator to mark pending references, generated assets, gameplay tests, or performance measurements complete without doing them.

---

# Appendix D. Starter catalogs, visual packets, and executable scenario briefs

This appendix supplies bounded production tickets, not a claim that any listed asset or mission has been implemented. Equipment names below are original gameplay labels inspired by faction identity unless their provenance record later verifies a specific canonical designation. Damage, power, prices, and access are gameplay adaptations. A recognizable hull is not rescaled into a generic fighter for convenience.

## D1. Build identity and outfit acquisition catalog

Each faction should offer a useful low-tier reactor/drive/defense/weapon combination and at least one distinctive utility. A faction license is a reliable purchase opportunity, not a free hull; the economy must make the first purchase achievable through its arc plus a bounded amount of normal work. Vendors keep a reserved first-unlock unit for the qualifying captain so shared stock cannot invalidate a promised reward. Purchases use campaign-local character ownership.

| Catalog ID suffix, after `outfit.` | Presentation name | Registered mechanic / distinguishing cost | Access |
|---|---|---|---|
| `human.fusion_reactor_mk1` | Commercial fusion reactor | Reactor; low cost, modest output | Civilian |
| `human.drive_mk1` | Cargo-rated drive | Drive; dependable sustained thrust | Civilian |
| `human.cargo_scanner` | Trade survey scanner | Scan; cargo appraisal and signal search | Civilian |
| `human.light_pulse_cannon` | Light pulse cannon | Energy projectile; balanced charge/heat | Civilian defensive license |
| `earth.interceptor_array` | Interceptor array | Defensive interception; power and coverage limits | Earth contractor |
| `earth.burst_autocannon` | Burst autocannon | Ballistic burst; finite rounds and reload | Earth contractor, adapted |
| `earth.railgun` | Charged kinetic gun | Charge plus ammunition, strong recoil | Advanced contractor, inspired |
| `earth.heavy_reactor` | Military reactor | Higher output, mass and thermal burden | Earth commission |
| `centauri.refined_reactor` | Refined reactor assembly | Efficient output, expensive repairs | Centauri step 2 |
| `centauri.vector_drive` | Vector drive assembly | Strong maneuver response, capacitor demand | Centauri step 2 |
| `centauri.twin_particle_array` | Twin particle array | Paired energy projectiles; burst heat | Centauri step 2 |
| `centauri.plasma_accelerator` | Plasma accelerator | Slow heavy bolt, charge and lead skill | Centauri step 4; compatible hull |
| `centauri.targeting_package` | Precision targeting suite | Track quality, power draw and slot cost | Centauri step 4 |
| `centauri.defense_array` | Escort defense array | Interception; limited rear arc | Centauri step 2 |
| `narn.rugged_reactor` | Rugged fusion assembly | Robust output, high mass | Narn step 2 |
| `narn.heavy_drive` | Heavy thrust package | Loaded acceleration, lower speed envelope | Narn step 2 |
| `narn.frazi_particle_array` | Frazi particle array | Heavy energy projectile burst | Narn step 2 |
| `narn.reinforced_armor` | Reinforced plating | Passive armor; mass and maneuver penalty | Narn step 2 |
| `narn.heavy_beam` | Heavy beam package | Sustained power and heat, larger mount | Narn step 4; compatible hull |
| `narn.cargo_protection` | Armored cargo cells | Reduced cargo damage, volume cost | Narn step 4 |
| `minbari.compact_reactor` | Compact reactor assembly | High output per mass, high price | Minbari step 2 |
| `minbari.precision_drive` | Precision maneuver assembly | Smooth handling, specialized bus | Minbari step 2 |
| `minbari.light_neutron_array` | Light neutron array | Focused energy projectile/beam family | Minbari step 4 |
| `minbari.sensor_interference` | Sensor interference suite | Reduces hostile track quality, not invisibility | Minbari step 4 |
| `minbari.survey_suite` | Precision survey instruments | Better survey data, scan time/power tradeoff | Minbari step 2 |
| `minbari.defense_controller` | Precision defense controller | Interception coordination, coverage limit | Minbari step 2 |
| `drazi.modular_reactor` | Modular fusion reactor | Cheap maintenance, average efficiency | Drazi step 2 |
| `drazi.burst_drive` | Burst thrust assembly | Short strong boost, heat-limited endurance | Drazi step 2 |
| `drazi.pulse_battery` | Heavy pulse battery | Strong forward burst, small capacitor reserve | Drazi step 2 |
| `drazi.repair_rig` | Field repair rig | Repair consumables, stationary exposure | Drazi step 4 |
| `drazi.armored_baffles` | Armored defense baffles | Damage mitigation plus mass | Drazi step 2 |
| `drazi.salvage_grapple` | Salvage grapple | Retrieval interaction, utility slot | Drazi step 4 |
| `common.guided_missile_rack` | Guided missile rack | Finite ammo, lock and countermeasures | Licensed/black-market variant |
| `common.torpedo_rack` | Heavy torpedo rack | Slow heavy projectile, interceptable | Advanced combat license |
| `common.countermeasure_dispenser` | Countermeasure dispenser | Finite charges, limited decoy duration | Civilian defensive license |
| `common.capacitor_bank` | Auxiliary capacitor | More burst energy, mass and charge time | General outfitter |
| `common.cooling_loop` | Expanded cooling loop | Sustained output, volume/power draw | General outfitter |
| `common.smuggling_compartment` | Concealed compartment | Reduced detectable capacity, inspection risk remains | Smuggler contact |
| `common.control_retrofit` | Human-compatible control kit | Alien cockpit/interface adaptation | With eligible alien hull license |
| `ancient.defense_field` | Restricted defense-field prototype | Shield primitive, demanding power/thermal input | First-release eligible Vorlon service signature; bound story variant |
| `ancient.adaptive_skin` | Adaptive hull treatment | Bounded resistance adaptation, repair cost | Advanced later story variant; first-release patrons have compatible bounded signatures |
| `common.nuclear_torpedo_rack` | Restricted torpedo control package | Guided/area-effect fictional ordnance; finite ammo | Late authored license/illegal route |

The first-release production catalog selects roughly 30–40 baseline outfits plus four core technomage items, starter mining/boarding equipment and loot variants as coherent families; later entries remain expansion work. Adapters cannot fit enormous capital weapons to fighters: socket size, bus, recoil, mass, and thermal limits all remain binding. The alien acquisition arc's basic equipment must fit its rewarded hull without an additional hidden advanced license. For the Flyer, this can be a civilian noncombat fit; Nial and its weapon kit unlock together at step 4.

Ammo families are separate inventory IDs, initially `ammo.kinetic.light_round`, `ammo.kinetic.rail_slug`, `ammo.missile.light_guided`, `ammo.torpedo.heavy`, `ammo.countermeasure.decoy`; later `ammo.torpedo.nuclear`. Every family has mass, cargo volume, magazine compatibility, legal tags, and a reserve-storage rule. Nuclear and other advanced content cannot enter procedural loot before the configured chapter/access gate.

## D2. Faction build differences that survive balancing

| Faction | Positive identity | Real limitation | Noncombat value |
|---|---|---|---|
| Earth | Flexible mixed loadouts, accessible repairs | Average output and larger equipment footprint | Cheap logistics and interchangeable commercial components |
| Centauri | Fast attack windows and refined targeting | Costly maintenance and burst heat | Quick passenger/courier work and valuable contacts |
| Narn | Robust loaded performance and survivability | Mass, longer braking, less agility | Protected relief transport and hazardous salvage |
| Minbari | Efficient sensors, precise handling and tracking resistance | Price, permissions, specialized interfaces | Surveying, discretion and diplomacy |
| Drazi | Maintainable equipment and strong short bursts | Heat and capacitor limits on long engagements | Field recovery and practical convoy work |

These are starting game-build identities, not universal claims about species. Each faction needs exceptions and more than one useful build. Minbari technology can be prestigious without invalidating every other faction; sensing/lock resistance must have range and signature counters. Ancient equipment has narrative obligations and compatibility limits, not unlimited stat multipliers.

## D3. Main ship visual packet queue

Every row creates separate reference, geometry, material/texture, loadout/effects, and independent review tickets. Texture work begins after that row's geometry/UV gate, while a different row can advance independently. All recognition notes require image confirmation in the reference packet; they are art-direction prompts, not completed verification.

| Batch | Asset / content ID | Recognition focus | Initial game use |
|---|---|---|---|
| A | `ship.human.meridian_light_freighter` | Original practical civilian hull; clear cargo and drive forms | Tutorial owned ship |
| A | `ship.earth.starfury` | Four widely separated engine arms; compact central cockpit | Owned fighter / patrol |
| A | `station.babylon5` | Long rotating cylinder, recognizable forward structure and support geometry | Docking hub and landmark |
| B | `ship.centauri.sentri` | Broad swept fighter silhouette and selected era paint pattern | Faction fighter |
| B | `ship.narn.frazi` | Broad forward body and characteristic wing/engine arrangement | Faction fighter |
| B | `ship.minbari.nial` | Distinctive curved three-part silhouette | Advanced faction fighter |
| B | `ship.drazi.sky_serpent` | Heavy compact fighter form matched to approved views | Faction fighter |
| B | `ship.minbari.flyer` | Civilian flyer reference variant, clearly distinct from Nial | Trade/survey acquisition |
| C | `ship.centauri.vorchan` | Swept birdlike profile; preserve distinctive proportions | NPC; later lease/commission |
| C | `ship.centauri.octurion` | Twin-prong imperial battleship, built from the owner's reference images (replaces the retired `ship.centauri.primus`, owner 2026-12-04) | NPC fleet anchor |
| C | `ship.narn.gquan` | Distinctive separated structures and patterned hull | NPC fleet anchor |
| C | `ship.minbari.sharlin` | Major vertical fin forms and flowing blue hull | NPC fleet anchor |
| C | `ship.drazi.sun_hawk` | Characteristic Drazi gunship silhouette | NPC; later command candidate |
| C | `ship.earth.hyperion` | Recognizable early Earth cruiser geometry | NPC patrol/support |
| C | `ship.earth.omega` | Rotating habitation section with industrial fore/aft hull | NPC fleet anchor |
| D | `ship.earth.thunderbolt` | Four-engine fighter derivative with atmospheric forms | Later fighter |
| D | `ship.earth.olympus` | Compact Earth warship silhouette | Later commission candidate |
| D | `ship.earth.nova` | Heavy industrial hull with distinct weapon arrangement | NPC military context |
| D | `ship.alliance.white_star` | Flowing winged hybrid silhouette and signature surface pattern | Story assignment / later playable commission |
| D | `ship.vorlon.transport` | Organic segmented/living silhouette, selected Kosh-era variant | Ancient contact |
| D | `ship.shadow.battle_vessel` | Dark radial/spidery structure; negative-space gaps | Ancient threat |
| E | Vorlon/Shadow fighters and major warship variants | Verified design variants; no generic proxy in final story encounter | Late authored battles |
| E | Asimov liner, Raider craft, Narn freighter | Transport/encounter variety without diluting main anchors | Trade and side events |

Batches indicate art order, not a rule that all A content must receive final textures before any B reference research begins. At G2, one accepted final ship and one port scene prove the look; G3 requires the four alien acquisition ships at accepted gameplay quality. Preserve sockets and collision while revising mesh detail. Capital visual animation, including rotation, must never rotate the ship's entire collision/weapon frame by accident.

### Example bounded ship production card

```yaml
task_id: ART-SENTRI-GEO-02
worker: gpt-6.1-terra
asset_id: asset.ship.centauri.sentri
depends_on: [ART-SENTRI-REF-01-approved, CONTRACT-ASSET-v1]
scope: Revise accepted blockout proportions and produce game export
inputs:
  - verified reference contact sheet and chosen era/version
  - annotated silhouette review from GEO-01
  - approved scale and socket map
allowed_outputs:
  - assets/source/centauri/sentri/**
  - assets/runtime/centauri/sentri/**
  - assets/manifests/asset.ship.centauri.sentri.json
budgets:
  lod0_triangles_max: 40000
  material_sets_max: 2
must_preserve:
  - approved origin and meter scale
  - mount transforms and cockpit view anchors
not_in_scope:
  - inventing weapons, changing ship stats, new shader mechanics
review_evidence:
  - matched eight-view neutral contact sheet
  - in-engine chase/cockpit captures
  - socket/collision debug captures and validation report
acceptance:
  - previous blocking silhouette findings resolved
  - meshes import without compensating per-instance rotations
  - triangle/material budgets pass and source remains editable
stop_if:
  - the available tools cannot produce a real mesh or export
  - reference conflict changes the approved silhouette or scale
```

The same task structure applies to each visible weapon and outfit family. Variants that only change a skin or statistics reference a shared accepted mesh and material variant; do not schedule redundant model production. Each unique visible weapon receives a source mesh, LODs, muzzles, textures, installation preview, firing preview, and clearance review. Internal equipment receives an icon/inspect asset and data-fit review. Each ammunition family receives a projectile/missile presentation only where visually relevant, plus a HUD inventory icon.

## D4. Worked co-op operational missions

These scenario briefs constrain implementation tasks and make useful pilot roles explicit. All required interactions have a solo sequence or NPC-service alternative. Rewards and enemy composition are fixed when the mission is accepted within configured difficulty bounds.

### MISSION-TRADE-01: The first margin

**Prerequisites:** civilian license; tutorial stage; enough protected starting reserve. **Offer:** compare two routes with disclosed purchase cost, expected resale/payment, cargo capacity, and inspection risk. **Steps:** reserve goods → purchase atomically → launch → navigate → dock → sell/deliver → itemized ledger. **Co-op:** hauler carries cargo, friend scouts a traffic hazard and gets assistance pay; cargo title remains explicit. **Failure:** damaged goods reduce profit, but reserve/loaner prevents a soft lock. **Acceptance:** the player can explain the profit and make the return route without facilitator help. **Economy invariant:** total cargo bought equals retained, sold, delivered, destroyed, or jettisoned units.

### MISSION-ESCORT-01: A convoy worth keeping

**Prerequisites:** any usable ship; contract limit disclosed. **Offer:** escort a transport through a declared-risk route. **Steps:** rendezvous → scan an obstruction → choose bypass or clear the path → answer a raider demand → reach destination. **Co-op roles:** scout detects the demand early; escort intercepts missiles; hauler can accept emergency cargo; support pilot stabilizes a disabled transport with a repair rig or service beacon. **Counterplay:** negotiation, distraction, fighting, or retreat. **Failure:** partial payment by civilian/cargo survival, followed by recovery work; no automatic war declaration. **Acceptance:** a defensive pilot receives full advertised participation credit without scoring kills.

### MISSION-SALVAGE-01: Something left aboard

**Prerequisites:** scanner; optional grapple improves recovery. **Steps:** scan a derelict → discover survivor or hazardous cargo branch → secure safe approach → choose salvage rights versus immediate rescue → deliver findings. **Co-op:** one pilot maps debris while another retrieves a survivor pod; a third watches approaching contacts. **Procedural variation:** NPC identity, cargo, port, and claimant vary within an authored template. **Persistence:** discovered survivor status and claimed cargo do not reroll. **Acceptance:** a useful moral/commercial choice exists without requiring combat or a new boarding interior system.

### MISSION-SMUGGLE-01: The sealed container

**Prerequisites:** broker introduction; legal risk disclosed without revealing every twist. **Steps:** receive sealed cargo → choose direct inspected route or longer uncertain route → handle a checkpoint → deliver or investigate the consignee. **Co-op:** scout watches patrol traffic; decoy attracts a lawful inspection; carrier controls its own manifest and cannot blame another party member automatically. **Consequences:** actions determine witnessed heat and trust. A guest is warned about actual crime exposure before joining. **Acceptance:** no omniscient patrol knows concealed cargo without a scan, tip, or authored evidence.

### MISSION-SHADOW-02: A useful shortage

**Prerequisites:** authored intermediary relationship, not simply a high generic crime score. **Brief:** a patron wants a supply dispute to escalate. **Steps:** observe shipping → identify pressure points → choose sabotage, deception, voluntary alternative, or exposure → escape/reconcile → debrief. **Co-op:** reconnaissance, cargo transfer, electronic distraction, escort. **Agency:** the player may comply with coercive orders, resist at a cost, or seek help. The shared action branch is approved by eligible participants; personal refusal is not overwritten by a guest. **Acceptance:** the mission advances the patron's philosophy through a concrete local conflict without procedural destruction of a canonical world.

### MISSION-VORLON-03: The order

**Prerequisites:** authored humanitarian contact route and disclosed earlier obligations. **Brief:** a cryptic directive endangers civilians the player has previously helped. **Steps:** obtain intelligence → discover the human cost → consult a contact or obey → execute an evacuation/containment/refusal branch → face the patron. **Co-op:** navigation lead, refugee transport, protective escort, signal relay. **Consequences:** obedience and defiance each have coherent later scenes; no untelegraphed deletion of the player's ship. **Acceptance:** the player understands why their values conflict with their sponsor's demand.

### MISSION-WAR-01: Leave nothing living behind

**Prerequisites:** late authored chapter; title is an original mission label. **Brief:** evacuate civilians ahead of an ancient-faction attack, rather than defeat a planet-killer in a fighter. **Steps:** stage evacuation ships → identify blocked departure → allocate protection/transport effort → hold a departure window → jump out → debrief survivors and losses. **Co-op:** haulers carry people, fighters cover, scouts find a route, support restores a gate beacon. **Failure:** partial evacuation changes local NPC outcomes; the canonical historical anchor remains authored. **Acceptance:** every ship role has something urgent and readable to do, and performance remains inside the accepted large-encounter tier.

### MISSION-AFTERMATH-01: Whose ships are these?

**Prerequisites:** 2262 chapter and appropriate original investigator contact. **Brief:** attacks on commerce are being attributed to a familiar faction. **Steps:** inspect survivor accounts → collect ship signatures → escort a witness → choose the timing/audience for evidence. **Co-op:** parallel investigation, protection, retrieval. **Boundaries:** the player provides a local perspective on the broader shipping crisis, not an alternate resolution replacing television protagonists. **Acceptance:** faction identification, accusations, and actual hostile acts are distinct; evidence matters more than grinding kills.

## D5. Friends' campaign usability and logistics

Players can own multiple ships but have one active piloted hull. Inactive hulls remain in a named port hangar with inventory and loadout stored per ship. Switching requires docking where that ship is stored, or paying for an advertised delivery service with a clear arrival state. Ships do not teleport between ports for free. NPC wing fleets and player-owned automated capital fleets are deferred.

Fighters do not need to haul trade cargo to remain useful: keep the freighter, fly escort jobs, take a paid survey/defense contract, or cooperate with a friend's hauler. Every normally offered route for a gate-dependent player hull has reachable gate facilities or explicit contracted carrier transport. Purchasing a fighter must not strand the captain at a port from which it cannot depart safely. Human control kits are included in the advertised total fit price.

Party tools: invite via authenticated campaign link, ready checks, role notes, share contract, join briefing, objective ping, synchronized departure request, party system/instance indicators, and text chat with mute controls. Add player trade/gift and directed-hostility controls to party/target panels. External voice chat is sufficient initially; in-game voice is deferred. Players can decline a story mission and continue ordinary activity in another system. Split parties do not pause each other's rooms.

Protect ports and arrivals. Section 34 governs player consent, open-space combat, surrender and the victory transfer.

## D6. Missing-contract closure checklist for M0

Before implementation workers begin, the coordinator must freeze Section 38 campaign lifecycle/intent/cutover/source-custody invariants, then the loot/claim, ore extraction, boarding-lot, hostility/escrow, trade, access/alignment and forty-system graph contracts, then convert illustrative schemas into enforceable JSON Schemas/types, validate the Section 36 canonical input keybindings, choose exact dependency versions, define registered effect parameter ranges, and generate executable fixture files. These are explicit M0 outputs, not implied completed code. Attach a ship catalog coverage table and item-to-asset mapping so every promised hull, visible outfit, and weapon presentation has a task owner and review gate.

Before art workers begin final assets, the coordinator must approve actual reference frames, selected scale, material sample, import orientation fixture, and viewport composition. Before late-story production, approve a chapter beat sheet with availability, rewards, failure/replay branches, and world-effect scopes. The full television-length campaign remains authored production work, not a deliverable that this specification falsely declares complete.

## D7. Historical beat sheet for later authored acts

This is the coordinator's narrative scaffold. Terra workers receive one local mission packet at a time, with chapter/character availability fixed; they do not independently rewrite the historical timeline. Canonical principals appear freely and may direct the captain in person, in social areas, by hail and in briefings (Section 3.1, owner 2026-11-27), while original merchants, relief workers, investigators and intermediaries carry the repeatable generated work. Record character identity and availability by era so Sinclair/Sheridan command transitions and Kosh's changing status are not contradicted by random offers.

| Act | Historical background | Original captain's playable contribution | Exit / persistent consequence |
|---|---|---|---|
| 2258 — Opening the books | B5 is a diplomatic/commercial crossroads; concealed interference (visible to civilians as missing ships and rumors; Section 3.1(7)) grows | Build the business, meet four alien communities, trace a vanished shipment, choose profit or rescue | Broker network established; hidden attention accumulates; no ancient warship reward |
| 2259 — The price of a border | Narn–Centauri conflict and occupation reshape commerce | Run declared embargo risks, evacuate civilians, preserve supply contacts, decide who receives evidence | Local survivors, debts and licenses persist; occupation art and market state change |
| 2260 — A station apart | B5's separation from Earth and visible Shadow activity raise stakes | Support civilian logistics or covert interests, discover an ancient-linked cargo trail, accept or resist an intermediary | Explicit patron route opens; previously harmless favors become obligations |
| Early 2261 — Beyond obedience | Vorlon escalation and the ancient confrontation force a choice | Scout threatened routes, evacuate people, expose manipulation, support the younger races' autonomy or follow a patron | Historical ancient departure remains authored; local lives and allegiance resolve distinctly |
| Later 2261 — The road home | Earth's civil war and liberation dominate nearby space | Move witnesses and supplies, break local blockades, protect surrendering crews, recover a compromised contact | Earth access/legal state changes; earlier conduct shapes who trusts the captain |
| 2262 — What was left behind | Alliance tensions and attacks on shipping reveal unresolved influence | Investigate attribution, defend trade, choose how to present evidence, rebuild routes and repay obligations | Stable repeatable endgame economy, faction consequences and local epilogues |

Morden, Kosh, Delenn, G'Kar, Londo and station command are potential authored contacts when their verified era/location permits, not randomly generated quest NPCs. All canon-character dialogue is original; see Section 3.1(4). The Shadows' recruitment should reward effective leverage and engineered conflict, not merely a count of petty crimes; Vorlon recruitment should begin with service and develop into a test of obedience. Neither route removes the independent younger-races ending.

For each commissioned main mission, the coordinator must supply: chapter, verified canon constraints, original local premise, starting state, three to five objectives, co-op roles, optional approaches, irreversible branch rules, guest eligibility, rewards, failure/recovery, replay effects, port-art state changes, and a proof that canonical global anchors remain consistent. Chapter-completion missions require a separate integration review before they can alter the shared campaign phase.


---

# Appendix E. Runnable campaign specification-state models

## E1. What was actually checked

Copy the Python block below into `campaign_state_reference.py` and run it with Python 3.10+ (standard library only). It exhaustively traverses six small finite models of selected Section 38 rules. The corrected models explored **64 states and 106 state-changing transitions** without an invariant violation. Deliberately broken versions were each detected, with the following shortest counterexamples. These are review-time reference-model checks, not tests of the future game, all 38 authored mission implementations or database crash recovery.

| Model | Deliberately broken behavior detected | Counterexample order |
|---|---|---|
| Patron lifecycle | Late claim reactivates a closed sponsor | Reserve → succeed → finale → claim |
| Personal landing | Shared success pays players without personal arrival | Shared success before either player lands |
| Chapter/world epoch | Old active mission changes the new live world | Cutover → old run succeeds |
| Freight conservation | Cached cargo permits sale and delivery of the same unit | Observe → sell → deliver |
| Objective generation | Duplicate rescue notification counts one pod twice | Notify pod → notify same pod |
| Concurrent pity | Two stale readers both consume one guarantee | Read A → read B → commit A → commit B |

The bounds are intentionally small: two patrons, two players/rolls or two objective entities, and a single chapter cutover. They do not model networking, PostgreSQL, actual mesh/game code, full defection chains, all recovery alternatives, or every mission branch. Section 38.8 remains the broader implementation regression suite. Passing the models is evidence for these modeled invariants, not a bug-free certification.

## E2. Complete source

Source SHA-256: `a971c14452d6a3f5df33cfe8e3ca7df1cf4903e6c5d5deda37266b090cd55751`.

```python
"""Finite specification models. Not game/server/database implementation tests."""
from collections import deque
import json


def explore(name, initial, actions, invariant, flawed=False):
    queue = deque([(initial, ())])
    seen = {initial}
    edges = 0
    while queue:
        state, trace = queue.popleft()
        if not invariant(state):
            return {"model": name, "valid": False, "states": len(seen),
                    "transitions": edges, "counterexample": list(trace)}
        for label, step in actions:
            nxt = step(state, flawed)
            if nxt is None or nxt == state:
                continue
            edges += 1
            if nxt not in seen:
                seen.add(nxt)
                queue.append((nxt, trace + (label,)))
        assert len(seen) <= 20000, "Model exceeded finite exploration budget"
    return {"model": name, "valid": True, "states": len(seen),
            "transitions": edges, "counterexample": []}


def patron_actions():
    # closed, V stage, S stage (0/accepted/sealed/claimed), choice owner,
    # current patron, live permission mask, historical permission mask
    out = []
    for patron in (1, 2):
        def reserve(s, bug, p=patron):
            closed, v, h, owner, active, live, hist = s
            stage = v if p == 1 else h
            if stage or closed or (not bug and (owner or active not in (0, p))):
                return None
            return (closed, 1 if p == 1 else v, 1 if p == 2 else h,
                    p, active, live, hist)
        def success(s, bug, p=patron):
            closed, v, h, owner, active, live, hist = s
            if (v if p == 1 else h) != 1:
                return None
            return (closed, 2 if p == 1 else v, 2 if p == 2 else h,
                    owner, active, live, hist)
        def claim(s, bug, p=patron):
            closed, v, h, owner, active, live, hist = s
            if (v if p == 1 else h) != 2:
                return None
            bit = 1 << (p - 1)
            if bug:
                active, live = p, live | bit
            elif owner == p and not closed:
                active, live = p, bit
            return (closed, 3 if p == 1 else v, 3 if p == 2 else h,
                    0 if owner == p else owner, active, live, hist | bit)
        out.extend([(f"reserve_{patron}", reserve),
                    (f"success_{patron}", success),
                    (f"land_claim_{patron}", claim)])
    def close(s, bug):
        c, v, h, owner, active, live, hist = s
        return (1, v, h, owner, 0, 0, hist)
    out.append(("finale_closes_sponsors", close))
    return out


def patron_ok(s):
    closed, v, h, owner, active, live, hist = s
    expected = 0 if active == 0 else 1 << (active - 1)
    return live == expected and not (closed and (active or live))


def landing_actions():
    # shared success, current dock mask, claim mask, valid proof mask, pay A, pay B
    out = []
    def success(s, bug):
        done, dock, claim, proof, a, b = s
        if done:
            return None
        return (1, dock, 3 if bug else claim, proof, 1 if bug else a, 1 if bug else b)
    out.append(("shared_success", success))
    for i in range(2):
        def dock(s, bug, i=i):
            d, mask, claim, proof, a, b = s
            return (d, mask | (1 << i), claim, proof, a, b)
        def undock(s, bug, i=i):
            d, mask, claim, proof, a, b = s
            return (d, mask & ~(1 << i), claim, proof, a, b)
        def claim(s, bug, i=i):
            d, mask, claims, proof, a, b = s
            bit = 1 << i
            if not d or not mask & bit or claims & bit:
                return None
            return (d, mask, claims | bit, proof | bit,
                    a + (i == 0), b + (i == 1))
        out.extend([(f"dock_{i}", dock), (f"undock_{i}", undock),
                    (f"claim_{i}", claim)])
    return out


def landing_ok(s):
    done, dock, claims, proof, a, b = s
    return a <= 1 and b <= 1 and claims & ~proof == 0 and (not (a or b) or done)


def phase_actions():
    # epoch, finished, live patron alignment
    def finish(s, bug):
        epoch, finished, aligned = s
        if finished:
            return None
        return (epoch, 1, 1 if bug or epoch == 0 else aligned)
    def cutover(s, bug):
        epoch, finished, aligned = s
        return (1, finished, 0)
    return [("old_run_success", finish), ("chapter_cutover", cutover)]


def cargo_actions():
    # owned units, sold units, delivered units, cached observation, success
    def inspect(s, bug):
        owned, sold, delivered, cached, done = s
        return (owned, sold, delivered, bool(owned), done)
    def sell(s, bug):
        owned, sold, delivered, cached, done = s
        if not owned:
            return None
        return (0, sold + 1, delivered, cached, done)
    def deliver(s, bug):
        owned, sold, delivered, cached, done = s
        if done or not (cached if bug else owned):
            return None
        return (0, sold, delivered + 1, cached, 1)
    return [("observe_cargo", inspect), ("sell_cargo", sell), ("deliver_cargo", deliver)]


def cargo_ok(s):
    owned, sold, delivered, cached, done = s
    return owned + sold + delivered == 1 and bool(done) == bool(delivered)


def objective_actions():
    # attempt generation, current count, valid unique entity mask
    out = []
    for event_gen in (0, 1):
        for entity in (0, 1):
            def notify(s, bug, g=event_gen, entity=entity):
                generation, count, seen = s
                # Generation 1 can emit only after its attempt exists.
                if g > generation or count >= 3:
                    return None
                bit = 1 << entity
                if not bug and (g != generation or seen & bit):
                    return None
                valid_seen = seen | bit if g == generation else seen
                return (generation, count + 1, valid_seen)
            out.append((f"notify_attempt{event_gen}_pod{entity}", notify))
    def retry(s, bug):
        generation, count, seen = s
        return None if generation else (1, 0, 0)
    out.append(("retry_new_attempt", retry))
    return out


def pity_actions():
    # miss counter, committed sequence, snapshot A/B (seq,miss), committed mask, rares
    out = []
    for i in (0, 1):
        def begin(s, bug, i=i):
            miss, seq, a, b, committed, rares = s
            snap = a if i == 0 else b
            if committed & (1 << i) or snap != (-1, -1):
                return None
            return (miss, seq, (seq, miss) if i == 0 else a,
                    (seq, miss) if i == 1 else b, committed, rares)
        def commit(s, bug, i=i):
            miss, seq, a, b, committed, rares = s
            snap = a if i == 0 else b
            if committed & (1 << i) or snap == (-1, -1):
                return None
            if not bug and snap[0] != seq:
                return (miss, seq, (-1, -1) if i == 0 else a,
                        (-1, -1) if i == 1 else b, committed, rares)
            # Fix the ordinary RNG to misses, isolating the guarantee mechanism.
            rare = snap[1] == 9
            return (0 if rare else snap[1] + 1, seq + 1, a, b,
                    committed | (1 << i), rares + rare)
        out.extend([(f"begin_{i}", begin), (f"commit_{i}", commit)])
    return out


def pity_ok(s):
    miss, seq, a, b, committed, rares = s
    return (seq == committed.bit_count() and
            (seq == 0 or (rares == 1 and miss == seq - 1)))


def run():
    suites = [
        ("patron_lifecycle", (0, 0, 0, 0, 0, 0, 0), patron_actions(), patron_ok),
        ("personal_landing", (0, 0, 0, 0, 0, 0), landing_actions(), landing_ok),
        ("chapter_world_epoch", (0, 0, 0), phase_actions(), lambda s: not (s[0] and s[2])),
        ("freight_conservation", (1, 0, 0, False, 0), cargo_actions(), cargo_ok),
        ("objective_generation", (0, 0, 0), objective_actions(),
         lambda s: s[1] == s[2].bit_count()),
        ("concurrent_pity", (9, 0, (-1, -1), (-1, -1), 0, 0), pity_actions(), pity_ok),
    ]
    corrected, regressions = [], []
    for name, initial, actions, invariant in suites:
        good = explore(name, initial, actions, invariant)
        bad = explore(name, initial, actions, invariant, flawed=True)
        assert good["valid"], good
        assert not bad["valid"], f"Regression variant not detected: {name}"
        corrected.append(good)
        regressions.append({"model": name, "caught_trace": bad["counterexample"]})
    report = {"scope": "Finite specification models; not game implementation tests",
              "corrected_models": corrected, "deliberate_regressions": regressions,
              "total_corrected_states": sum(x["states"] for x in corrected),
              "total_corrected_transitions": sum(x["transitions"] for x in corrected)}
    print(json.dumps(report, indent=2))
    return report


if __name__ == "__main__":
    run()

```

### Playable landing, mission handoffs and flight presentation

**Docked story scenes (owner 2026-12-19).** Every docked scene uses one template. Nothing in it depends on a particular mission, scene or port.
- The waiting scene has its own first tab, named after the speaker, and opens when the pilot lands. The tabs and Request departure share one row at the top of every port page. A second Request departure sits at the bottom right of the panel, next to the pilot's credits and hold (owner 2026-12-20), and after an answer at the bottom right of the answered scene. The one at the top is always quiet; the lower one is gold unless a scene waits or contracts are open.
- The port art fills the screen and the dialogue sits in a panel on the right. The left side follows from the scene: a mission opening shows its full briefing illustration at its native aspect ratio; a speaker who is present stands in the port; a speaker who only sent a message appears in a comms frame; otherwise the port art stands alone.
- The nameplate gives the person and the port, never the berth name, which can read as a job title.
- Several answers are stacked rows with a number key, the pull marker, what the answer does, and its credits and remembered person in one column. None looks preselected. A single answer is one gold button. A locked answer keeps its facts and offers a course to the place that unlocks it.
- After an answer, the panel shows what it did and the next step.
- The illustration takes about 55 percent of the width. When the text does not fit, the panel first widens and tightens, which can make the illustration smaller, and the text scrolls only as a last resort. Answers always stay visible.

Illustrated outcomes show the complete scene with rewards and Continue alongside it where space allows. Replay debriefs give each recorded outcome its own equally sized illustration when art is available, and stack the outcomes on narrow screens.

Entering the Mission Computer plays a brief burst of typing. While the pilot reads or chooses a contract, only a quiet electronics hum continues.

A pilot landing anywhere enters a port directory with the same wide layout across News, Social, Shipyard, Outfitter, Trading post and Mission computer. The port defines its available services. The outfitter opens as a visual grid in ascending price order, with category filtering, alternative sorting, equipped quantities and detailed inspection. The trading post lists the cargo aboard with every quantity set to what the port accepts, one button to sell it all, and the goods the dealer cannot accept. Goods bought at this port are marked and left out of that button. Beside it, known ports are ranked by round trip profit after crew pay, and the chosen port fills in the best quantities to load. Cargo already aboard counts against demand at the destination. A local mission handoff marks its destination desk. At a social venue the corresponding contact identifies where the conversation continues.

A playable assignment needs a reason to act, a plan the pilot can follow from the Journal, a current instruction in Operations, and a follow-up that explains what changed. A consequential choice should identify the people affected and what each alternative secures. Side assignments use the local port, contact, field site and recipient to supply specifics. The six campaign chapters use their authored years, political context, choices and recorded outcomes. World consequences shown to the player must correspond to the actual mission state. Distinguish a dispatcher's reaction from a mechanical change such as opening a route or issuing a payment.

Use separate interaction and collision distances. Docking clearance reaches 1.8 times the original approach radius at most ports and 1.4 times at Babylon 5 to keep its departure lanes clear. A jumpgate answers within 190 m. Both maneuvers require a speed of 30 m/s or less. Ship hulls, weapon hitboxes and gate geometry keep their physical dimensions. The chase camera should expose the forward flight path from just above the stern. Exhaust should remain visible under sustained commanded thrust and show maneuvering traffic.

Confirmed beam fire drives a low electrical field tone with audible harmonics and a short release. Docking plays clamp, pressure and latch sounds. Each berth has an original synthesized acoustic environment. Babylon 5 carries transit chimes, Kilo has wind, freight machinery runs at New Harbor, and the Drillworks floor carries the rhythm of its borers. Entering the yard introduces working machinery, the outfitter engages a metal latch, the market carries overlapping voices, and the social venue adds a quiet local musical phrase. The existing mute setting covers flight, docking and rooms.

### Fleet recognition, regional movements and optional boarding

A selected contact identifies its role, condition and armament. A disabled pirate cargo ship is an optional boarding opportunity unless the tracked objective names that exact contact. In range, the HUD offers a boarding review, states the odds and suppresses the fire controls. Review opens the existing server-authoritative boarding flow. The green objective marker continues to point to the tracked assignment.

EarthForce, Narn, Centauri and Minbari traffic includes a fighter, a frigate, a larger escort and a capital hull. Complement these with industrial container traffic. The representative battery belongs to the hull class. Aurora Starfuries fire pulses and an unarmed freighter cannot return fire. Preserve an NPC’s identity and damage when its formation leaves one friendly or diplomatic system and arrives in a connected system. Trade restrictions affect route eligibility. Transit has a visible aperture and a period during which the ship is absent. Maneuvering gas fires from hull-mounted outlets in response to lateral acceleration and angular control. A ship coasting at a constant pose should look different from one actively rotating.

Model acceptance requires three separate checks: the silhouette against a named reference, the up-close material and fittings, and the in-flight behavior of emitters, moving parts and collisions. Dimensions in sortie space serve gameplay. Frigates sourced from licensed tabletop material should be identified accordingly. The fleet uses shared faction hull artwork, separate freighter dressings and original game geometry. Planet biomes have individual relief maps. The ocean biome separates water highlights from land and cloud, and the atmosphere changes with viewing angle and illumination. Station service panels and drum plating have relief lighting. See [ship briefs](docs/reviews/fleet-art-direction.md), [fleet models](docs/reviews/fleet-art.md) and [regional traffic](docs/reviews/faction-fleet-traffic.md).

### Flight deck, communications and shared jumpgate transit

Operations shows the wing’s tracked assignment, its next step and any action needed at the current site. The Journal carries the briefing, history and other missions. Hailing a selected contact belongs in Operations. Flight navigation, optional jobs, boarding and their receipts have separate controls so an unrelated encounter cannot bury a mission instruction.

The cockpit radar uses the ship’s own heading, pitch and roll. Its symbols distinguish ships, wingmates, hostiles, stations, gates and planets. The scope is a sphere with the ship at its centre, seen from behind and above (owner 2026-12-20). Position inside the sphere gives direction and distance, solid marks are ahead and hollow marks are behind, and stems show height above or below the ship’s own level. It redraws with every rendered frame. The targeting sight follows the fitted primary weapon’s line of fire. Target selection and the sight must remain distinct so a bracket alone never implies a shot will hit.

Give the radar the central instrument recess. Check the scope and its contact marks at 1280 × 720, with a selected ship above or below the flight plane. Preserve enough of each ship’s physical panel to recognize its switches, lamps, vents and material finish from the pilot’s seat. Fit live readouts inside the glass and keep the forward aiming area clear.

Flight begins with a hidden cursor. Escape clears held flight and fire commands and reveals the pointer for HUD interaction. Opening a dialog, docking or losing window focus also releases flight control. Clicking open space takes control without firing. Keyboard and gamepad movement resume with flight mode. Releasing controls preserves the ship’s ordinary inertial behavior.

Pilots and arriving or departing NPC formations share the physical gate. Accepted departures align under computer control, charge the pylons, traverse the central opening and emerge through the destination gate. Local observers see the same crossing as the traveler. A wing jump gathers consenting nearby pilots able to take the route. A pilot may still travel alone. The gate controller coordinates overlapping arrivals and departures with the traffic already using its aperture.

Cockpit glass preserves the shape of the authored instruments across viewport sizes. The Meridian dashboard scales uniformly around its lower glass edge. Measure the visible radar ring in browser captures after resizing and keep its width and height equal within rasterization tolerance.

### Wing formations and combat feedback

On patrol, a military formation places its largest hull at the center, with medium escorts on its flanks and fighters screening ahead or to either side. Formations turn with their route, compress for the gate and open out on departure from it. Role, hull clearance and the gate opening determine spacing.

Regional traffic and standing patrols give each escort room to drift smoothly within its assigned slot. The offsets vary by ship and retain hull clearance. This drift fades during gate alignment so fleets can still pass through the opening.

The pilot hears the reactor humming at idle. Drive load brings up low chamber resonance and filtered nozzle rumble. At jump entry the engines fire a short impulse after the gate opens, then settle to idle through crossing and arrival. Local operations sound like their source: barrel cycling, mineral fracture, hull resonance, cargo restraints, outfitter tools, radio squelch and console relays. Trigger consequential cues from confirmed state transitions and limit repetitions from rapid impacts. The laser carries a sustained low electrical tone while firing. A hit flashes at the contact point, with a larger burst for ordnance. A player hull loss starts with an alarm, interrupts the radar with a reactor-critical warning, then pulls the view outside before the ship breaks up. The crew hears staggered secondary explosions. Nearby pilots see the same loss from their own ships.

### Docked catalogs and mission navigation

Every berth uses the same service directory. Shipyard stock shows model thumbnails, a larger exterior view, price, cargo, loaded mass, rated speed, defenses and armament. Buying parks the hull at the berth. Trading shows the amount due after credit for the active hull. Outfitter stock defaults to ascending price. Selection shows the installed quantity, origin, artwork, operating statistics, fit changes and purchase conditions. Use the functional equipment type in player-facing names, including named shield generators. Art direction for the 38 base catalog records and their variants is in [the outfit artwork briefs](assets/source/outfit-image-briefs.md).

A tracked mission names its destination system in the Journal and Operations. A red arrow on the chart identifies its destination independently of the pilot's plotted route. In flight a red mission cue identifies the local objective or the next gate. Operations offers direct navigation by target name, and waypoint cycling includes the tracked field site. An older campaign that predates a configured inspection site must still allow the pilot to fly to the site, take the reading, and file it.
## Mission tracking and equipment balance
A tracked wing assignment uses each pilot's own outstanding objective and clearance. A wingmate without the assignment receives escort guidance. When the tracking pilot files first, the other pilot can still find and file their reading. The Journal names the destination and venue, the star chart marks the destination, and the HUD guides the current approach. See [Kilo flight evidence](docs/reviews/kilo-mast-wing.md) and [campaign review](docs/reviews/campaign-journey.md).

The Outfitter shows recognizable equipment portraits. Rare variants share the stock portrait, and each named Unique has its own illustration. The illustrated field guide derives item performance, compatible factory hulls, prices, alliance access and all quality rolls from the game catalog. Balance reviews compare actual loadouts at equal allocation and evaluate weapons separately against shields, armor and hull. [Outfitter balance review](docs/reviews/outfit-balance.md)

**Fullscreen and trackpads.** Shift + Enter toggles game fullscreen. Escape exits fullscreen and releases flight input. Relative mouse or trackpad movement steers. After 250 ms of inactivity steering fades to neutral over the next 250 ms. Arrow keys take over both steering axes immediately, and releasing an arrow leaves the ship pointing along its new heading. Keyboard thrust and mouse steering can still be combined.

### Station approach scale

Babylon 5 uses a 12× larger hull around a rotating, open freight lock. Its docking waypoint is ahead of the booms. Ships can also request docking inside the lock. Orbital ports use a 2.6× scale and a separate berth marker on the departure side. The renderer and collision simulation use the same scale, anchorage and lock dimensions.

*Babylon 5 bow (owner signed off 2026-11-26).* The bow is a closed bulb near the drum radius, with a solid face carrying a toothed rim and a red inner ring. The open docking bay in that face shows red light only inside it. Two flat, nearly parallel prongs stand on a toothed deck with clean pylons. Collision matches the model and the berth is unchanged. The legacy Silent Wayfarer Beacon in front of the station no longer exists.

### Planet approach, orbit protection and landing

On an intercept course, the flight computer sweeps the pilot’s trajectory against the globe and redirects remaining speed into a low orbit at 78 sortie metres of altitude. Pilots can coast around the horizon, brake to hold position, or point outward and thrust to climb. Both flight prediction and the authoritative room use the same dimensions and movement rule. The HUD reports altitude and offers a course to a surveyed landing site. Approach the marked pad, slow to 30 m/s or less and use X to land. X requests departure along the pad’s outward launch lane.

Weather Station Kilo on Epsilon III is staffed. New Harbor’s Tidewater landing platform and Meridian Spur’s Basalt survey pad are unattended landing destinations. Their location, arrival report and available services come from the port registry. Elsewhere the HUD reports when no surface port is charted. This iteration supports designated landings and low orbital flight. Continuous atmospheric descent and free terrain touchdown remain future work.

Surface relief starts to blend in at 12 km camera-to-ground distance. On the approach the orbital painting still supplies most of the surface color. Local color and relief take over progressively inside 2.6 km, reaching full strength at 360 m. The nearby material supplies both color and relief in world-space metres, with separate desert, ocean, basalt and ice treatments. Blending per surface point preserves distant geography toward the horizon.

The pilot selection camera frames the full station beside the entry panel and stages the selected ship in the foreground. Its distance follows station scale and viewport aspect ratio.

Regional fleets spend about 112 seconds in system before departing. On successive visits they alternate a planetary flyby with a pass near the main station. Escorts stay in formation.

### Host flight controls and gate approaches

The host’s private launch link enables **Full momentum control** in Settings. The default is assisted flight with each pilot’s existing handling preference. With full momentum enabled, pilots keep world-space velocity and angular velocity after releasing a control. Opposite thrust arrests translation or rotation. The normal speed governor, collisions, planetary protection and computer-controlled gate transits still apply. The shared setting travels with named campaign saves. Resolution and mute are personal display and audio preferences. Shift+Enter toggles fullscreen and Escape releases flight controls and exits fullscreen.

Ship drive speed ratings increase by 25% before outfit modifiers. Bow reverse thrusters emit forward-facing gas during reverse burns. Transfer gates sit about 2 km from system center along the clear approach lane, with a stable distance per system between 1.8 and 2.2 km. Epsilon uses 2 km. The four pylons energize in 0.9 seconds. Discharge pulses build into a thunderclap when the aperture opens, followed by overlapping low rolls. Gate contacts, routes and fleet travel use the system gate position.

The entry diameter measured between opposite pylon centerlines is 1.875 times the far-end diameter (about 393 m across the entry). The wide end faces the center of the primary station. A pilot may request a jump within 650 m of the center of the front pylon tips at 30 m/s or less. Flight guidance targets that same point. The four rails fire together. As the flash front moves toward the mouth, intervals grow with the local diameter and the discharge pitch falls in inverse proportion. At the Silent Wayfarer Beacon, both the flight decision panel and Journal describe the escape pod, the failing archive and who will carry out each task before the wing commits.

### Authoring mission decisions

*Owner, 2026-11-27:* at most three forks per mission, two options each (three at most), every fork order (◇) against ambition (◆); the choice card shows only credits, the pull marker and the one named person who will remember; the impact text below moves to the scene after the action and the result screen (Section 29.1).

Every consequential choice needs three pieces of writing. Set up who needs help, what has happened and why the pilot must choose now. Give each option a concrete action and its foreseeable impact on people, cargo, access, standing or payment. After the action, show the actual outcome in the debrief or filed work. Distinguish guaranteed effects from outcomes that depend on flying, interception or a wing vote.

Put each impact beside its action wherever a pilot can commit, including cockpit shortcuts and social conversations. A wingmate voting on a proposal sees the same stakes as the proposer. Keep individual rewards, personal clearance and shared world changes distinct. Generated cases draw context from the witness, evidence and local bulletin of the selected incident. A linear delivery needs a purpose, destination and completion receipt. Add branches only when pilots can make a meaningful decision.

Campaign order records carry a label, prospective impact, recorded result and standing. Faction commission records pair each field action with its resulting account. New records in both catalogs must pass the mission decision coverage tests.

### Writing missions alongside the television story

*Owner, 2026-11-27:* that someone is often a canon character (Ivanova assigning dock work, G'Kar handing over an evacuation list, Bester giving an order); each campaign mission names the canon event it is grounded in (Section 3.1(6)).

Give the pilot a dispatch from someone responsible for the problem. Identify what the crew observed, where it happened, why it matters now, and what the pilot can bring back or protect. Use the same terms for the equipment in the offer, flight objective, interaction and receipt. A local pilot can discover who needs an evacuation berth or authenticate a disputed transmission while the series characters and historical outcomes retain their roles.

| Episode reference | Application in this campaign |
| --- | --- |
| Midnight on the Firing Line and Signs and Portents | Preyed-upon merchant traffic motivates tender escort, convoy interception and the frontier cargo risk. Ragesh growers need an independent cargo ID after the colony changes hands. |
| A Voice in the Wilderness | Epsilon III generates unexplained instrument reports. The Kilo radio survey investigates a local approach-frequency fault. The pilot gets no privileged knowledge of the planet’s secrets. |
| By Any Means Necessary | Dock capacity, safe work and wages give the passenger berths and freight contracts in Opening the Books competing, credible claimants. |
| The Long, Twilight Struggle and Confessions and Lamentations | The Price of a Border weighs relief clearance against exposure of Narn suppliers. A Markab quarantine berth can hold medical cargo without offering a cure for the Drafa. |
| Severed Dreams and The Geometry of Shadows | Independence makes dispatch intelligence and sponsorship a real choice. Techno-mage assignments concern observers, protecting departure records and access to a private refuge. |
| Into the Fire and No Surrender, No Retreat | Evacuation during the Shadow War and civilian passage around Proxima put families, witnesses and surrendering crews in the pilot’s care. |
| Movements of Fire and Shadow and The Fall of Centauri Prime | In What Was Left Behind, convoy crews and insurers need independent evidence before they assign blame for shipping attacks. |

For local work, name the institution that will act on a report. Distinguish an individual contact, a commercial license, local enforcement heat, a campaign sponsor and a public news item. Only promise the consequence that the mission actually records. For hostile encounters, tell pilots why the hostile ship is there and what attracts its attention. Survey work inside a patrolled system can remain civilian.

Episode references: [Series episode guide](https://www.tvmaze.com/shows/475/babylon-5/episodeguide) and [Lurker’s Guide episode synopses](https://www.lysator.liu.se/lurk/www.midwinter.com/lurk/reference/episodes.html). Mission dialogue and field assignments are original.

### Living traffic, salvage and pilot feedback

**Chapter battles (December 15, 2026).** A captain crossing an active front should sometimes see other ships already fighting and be free to continue to port. Aim for nearby faction combat on 20–30% of eligible visits across active fronts. Preserve ordinary player raid odds, the ship budget, neutral space, mission priority and each war’s end. Use campaign milestones as well as the year, with no new required mission or save field.

| Year | Incidents on the route |
| --- | --- |
| 2258 | Raiders attack Earth commerce. Centauri and Narn border patrols trade fire. |
| 2259 | Narn fighters intercept Centauri supply convoys. Centauri ships threaten Narn evacuations before the surrender. Resistance follows under occupation. |
| 2260 | Shadow attacks reach League space. Rangers protect relief traffic. |
| 2261 | Shadows and Vorlons fight until the Ancients depart. Loyalists pursue defectors until Earth is liberated. |
| 2262 | Unidentified ships attack merchants. The Alliance and Centauri fight openly only during the crisis. |

Count nearby exchanges of fire separately from a patrol sighting, a distress call or an offscreen war report. Break out faction combat, piracy against civilians, optional noncombat encounters and raids targeting the pilot. Report the route sample, timing and quiet controls alongside results. A single visit can include multiple events.

**Rescue handoffs (December 15, 2026).** After earning a rescue share, one crew member chooses who takes responsibility for passengers or sealed cargo. A radio referral earns the rescue share and one point of standing with the receiving faction. Private arrangements pay more immediately and grant no standing. Both conclude by radio and leave the pilot’s hold empty of that transfer. Other eligible defenders can still collect their shares.

Personal carriage requires a free hold unit and an approach within 350 m of the freighter. Show the range and both destination quotes before pickup. Pay the rescue share on collection and award the additional fee and standing only on docking at the chosen port. The relief route earns 100 cr and +3 Civilian, the sponsor route 150 cr and +2 with the sponsor, subject to standing caps. Honor existing manifests. An interceptor can receive passengers or cargo only within the same transfer range. Paying the interceptor by radio keeps the load aboard.

**Life on local routes (December 15, 2026).** The player should see traffic going about its own business on most ordinary visits, including visits where the pilot ignores every call. Aim for civilian activity on 85–95% of visits, purposeful faction movements on 50–65%, optional interventions on 35–45% and witnessed NPC conflict on 15–25%. These categories overlap. Measure sightings on traveled routes and keep existing player-directed raid odds. Preserve safe gate approaches, story activity and local faction politics. Use existing service slots and the shared frontier scheduler. Redocking alone must not renew the extra opportunity.

Civilian captains need a departure port, customer, cargo and destination. A large freighter sets the convoy’s course. Escorts keep independent stations, turn at their own rates and break formation to defend the merchant. A freighter under fire attempts a visible gate escape and remains vulnerable in local space until crossing. Heavy carriers concentrate on capital and exchange routes, with an occasional frontier ore service. A boarding manifest must account for the cargo and money that actually changed hands.

Political hostility depends on place and campaign date. Border patrols can exchange fire without waiting for the player to shoot. Babylon 5 ordinarily protects neutral traffic. The Shadow War introduces additional hostile encounters during the appropriate chapters. A pilot hears a short klaxon when personally threatened and can identify the attacker on the HUD. Watching distant rivals fight should leave the pilot free to observe.

#### Commissioning NPC traffic

A flight starts with a contract. Its origin, sponsor and destination constrain the mission, then the mission determines which hulls are useful. Freight needs carrying capacity and may hire guards. Survey crews work a planetary approach. Patrols inspect a shipping lane. Smugglers move contraband and pirates look for prey. A local perimeter patrol may remain on duty. A mission vessel may hold an assigned rendezvous. Ordinary visiting ships enter through a gate, work their route, then leave through a gate. When a formation takes fire, the carrier's survival and the escorts' defensive duties take priority.

Keep legal status independent of equipment quality. A protected champion freighter can be a valuable prize and an unlawful target. A confirmed smuggler can be a lawful seizure while still posing little immediate threat. Distinguish permission to intercept from a ship actively attacking the pilot. Show the captain's tier, legal status and itinerary before the pilot commits. Ordinary equipment, veteran rolls and champion rolls must use the same boarding and trade inventory as other prizes. Signature Unique items remain tied to authored named captains.

Tune regional traffic mix, group size, hull selection and allowed simultaneous visits separately from captain strength and reward quality. Busy ports should offer a choice of contacts; quiet systems should have intervals of open flight. Gate queues must leave room for pilots and story traffic. Persist a commissioned group's ships, damage, captain and assignment through transfers and saved-campaign reloads. Compare traffic over multiple visits and include an actual pilot's view in release reviews.

The initial tuning lives in `content/systems/npc-traffic.json` and `content/systems/npc-captains.json`. Each public system declares a traffic role in `content/systems/public-2258.json`. Capitals support naval patrols and resupply. Exchanges support bonded freight and escorts. Industrial ports receive haulers and survey traffic. Border gates draw patrols and blockade runners. Regional ports, frontier stops and isolated systems have progressively less scheduled service. The role determines the number of regular services, capacity for concurrent visits, contract weights and the likelihood of a bulk freighter. Regular services link nearby ports and return home. Passing traffic can also arrive from adjoining systems. The star chart shows typical traffic before the pilot chooses a course. Track incoming ships per minute independently of ships visible at once, and distinguish distinct hulls from return visits. Local patrols and story encounters can add contacts. Escort counts range from zero to three. A survey usually flies solo, while a patrol is more likely to take escorts. Standard, veteran and champion captains have 20%, 32% and 45% Rare equipment chances after successful boarding. Champions have 50% more hull and armor, 40% more shielding and 30% more weapon damage than a standard captain flying the same fit.

Sound the contact alarm when a ship targets the local pilot, before its first shot. Persistent pursuit produces one warning, a newly hostile ship can trigger another, and simultaneous attackers share a warning. Use distinct recordings for light and heavy energy weapons, shield and hull impacts, and ship breakup. Large ships add a low-frequency tail at detonation. Engine audio follows thrust, with a short ignition at gate insertion. A latch marks docking. A pickup, incoming hail, reactor adjustment and confirmed transaction each have their own cue.

### Outer-system patrols and distress calls

Beyond 4 km from system center, ships can encounter a raider flight, a customs-flagged smuggling convoy, or raiders attacking a civilian freighter. A shared 45-second encounter check uses the most exposed eligible pilot. For an empty hold the chance per check rises from about 8% just outside patrol space to 56% near the boundary. More valuable cargo raises it further. Pilots in the same system see the same ships and distress call. Gate and port approaches retain protected space.

Customs identifies the smuggling ships before the pilot fires. The boarding pilot earns one local commendation for a successful seizure. Cargo and cash follow the normal wing prize split. Destroying a confirmed raider earns a commendation for the credited kill. Each commendation clears one existing point of heat in the same jurisdiction, down to zero. A pilot with a clear record still earns the commendation. Pilot information lists awards by jurisdiction.

The captain broadcasts a Mayday to pilots within 5 km, or within 8 km with a local Traffic Control relay. Regional gate relays guide pilots to a neighbouring system. Hail the freighter from anywhere in its system to volunteer or ask for the 20-credit advance. One advance is available per incident. Pilots who hit the attacking raiders or arrange their withdrawal qualify for a Freight Guild commendation when the freighter survives. Firing on the freighter disqualifies the attacker. The two-raider rescue has a 120-credit purse. Eligible defenders divide the balance after the advance and have 90 seconds to hail the surviving captain for payment. A lost freighter cannot pay a completion fee.

### Mining and impact balance

Meridian Spur introduces mining at a charted commercial vein near port. Every system has an orbiting survey deposit 6.5–7.35 km out. From the center, most systems offer a waypoint to it. Meridian Spur initially directs miners to its commercial vein. Sparse inner orbits begin 1.8 km from the center. Local traffic corridors can push the nearest rock farther out. Density increases toward 20 km, then drops across the 20–30 km fringe. The old belt retains its orbital slots and the extension uses separate bands. The surveyed starter deposit stays within reach of a first mining flight. The flight view shows prominent rocks up to 12 km from the pilot. It keeps every nearby rock visible and selects distant silhouettes by apparent size. A pilot can aim at a visible rock and press Shift+9 to identify its ore and remaining integrity before committing to the approach. Orbital paths keep clear of port and gate approaches. Rock radii range from 10 to 74 m. Pilots can watch the terrain drift past, match a rock’s movement to mine it, or trade a shorter route through dense rocks for a wider approach. Owner decision 2026-11-28 (render cost): ordinary rock density is half of the first design, set by one constant (`ROCK_DENSITY` in `packages/sim/outer-asteroids.mjs`). Slot occupancy keeps its hash, so every remaining rock keeps its id and old fracture records still match; the original belt retains its giant selection and the sparser outer bands use a separate giant fraction to keep distant landmarks visible.

Weapon hits accumulate damage at normal weapon range. The extractor requires a close approach and matched drift. Center and outer-belt rocks release a finite number of collectible chunks at breakup. The broken parent disappears from targeting and collision. A short, low fracture sound marks the breakup. If the pilot was tracking that rock, targeting switches to a released chunk so the pilot can plot an intercept. Each chunk retains its ore type and remaining quantity until collected. Flying within 18 m of a fragment’s surface collects as many crates as the ship can carry. Any excess remains available to a wingmate. Only the collecting pilot receives cargo and the corresponding cargo exposure. Standard markets pay 9 credits per ore crate and the industrial buyers at Spur Drillworks and New Harbor pay 14. Large deep-belt deposits can yield tungsten concentrate.

Impact severity follows the component of relative velocity into the surface. A matched drift or a light scrape is safe, while a hard impact can strip shields, damage the hull or trigger recovery. Ship-to-ship collisions use twice the base impact damage, up to 130 before shield, armor and hull modifiers. Asteroids retain the base curve. Consenting duelists can damage one another by ramming. Ordinary wingmates retain collision protection. Both ships take damage when the closing speed along the contact normal exceeds 12 m/s. Neutral accidents award no combat bounty. A disabled ship remains vulnerable during a boarding approach. Docked ships and vessels committed to jump transit are outside the collision simulation. At the outer survey limit the flight computer removes outward velocity and preserves motion along the boundary. Pilots can turn back immediately. The boundary itself causes no damage.

Price deep-belt mining against the full trip from a berth to a deposit and back to a buyer. The benchmark is three crates from the ordinary survey rock. A tungsten-bearing asteroid has a radius of at least 42 m and lies about 16 km out or farther. Tungsten bids range from 46 to 65 credits per crate across buyers. An escort can protect the miner, but the buyer pays the owner of the cargo. Pilots decide between themselves how to split proceeds. Flight assist should bring a wing to different points near the rock’s surface with room to brake and work.

Station clearance is measured from the station center and scaled to its structure. Regional station silhouettes, rotational sections and culturally distinct architecture should help a pilot identify a port during approach. Terrain should retain local detail near a planet while its geography remains recognizable from orbit.

Mission authors should name the person asking for help, establish why the work matters at this port in this year, and show who bears the cost of each choice. Place an original local story alongside a documented episode event. Briefing, field contact, choice and debrief should tell the same story. A reported supporter, a reputation change and a binding sponsorship are separate consequences and must be labeled accurately. See the living systems review for delivery priorities and scenario acceptance.

### Cooperative campaign design

A wing supports one to four pilots, including its lead. A field contact takes one report. Other joined pilots who are present within its stated distance and speed limits earn participation credit on the same action. Where a chapter has two sites, assign arrivals between them so a full wing can fly two pairs. Each pilot can take either post or cover a crewmate. The lead still needs the primary report before issuing an order. Every online member included when the order is proposed has a vote. A refusal returns the order for discussion. Each eligible pilot files their own debrief and collects their own pay.

| Chapter | Field work and further consequences |
| --- | --- |
| Opening the Books | Compare the two genuine bookings. At the Night Shift, Rana Vale can secure a shift’s pay from the harbor bond before Oren chooses who gets the deck. With the families aboard she needs the bond because the broker leaves. With the freight aboard it pays the crew up front. Oren sends the receipt to the clinic on the next run. |
| The Price of a Border | Check the manifest and optionally retrieve the courier’s temperature record. The public or sealed manifest changes the doctor’s options in 2262. A verified cold chain also supplies the Dawnlight medic, who can stabilize up to four additional injured passengers on a surviving damaged transport. |
| A Station Apart | Jessa’s captains need a route and Nell Calder has a live distress call. Respond aboard Night Ferry. Choosing between sending the medical launch or guiding a missing tender changes whom the chosen sponsor can bring through. Calder returns at the Teshar muster. Under independent dispatch, a successful tender-guidance order brings her tug back as a visible guide. |
| Beyond Obedience | For evacuation, form up with the transport and cover its relay during the crossing. For documentation, rendezvous with the Edda and hear Tavi Rell. Her public testimony names only herself. Her sealed list lets displaced families find one another. Luz hears from Tavi or the arriving evacuees in the next chapter. |
| The Road Home | Verify the surrender signal at Sol, then carry out the agreed order at Proxima. The quartermaster’s launch and Luz’s cutter are separate posts. Reconcile their counts or statements. The wing can release the cutter promptly for 130 credits per eligible pilot or retrieve Pela and return to Luz for 150. The courier must complete the delivery. |
| What Was Left Behind | Compare the intercepted signal with the original on the Cormorant if the wing wants a signed finding. With only the intercept, the hearing can suspend an accusation and a warning remains precautionary. The order changes the public port advisory and the ship the wing will encounter on the Zhabar route. |

When a wing plots a jump to a system containing its tracked objective, arrival should select the local mission contact for each pilot. An explicitly plotted destination berth takes precedence. A pilot should be able to follow the active story across a jump without reopening the Journal to recover a lost waypoint.

Give the second pilot a job the other pilot can recognize. At Relay Nine one ship reads the transponder and another can provide cover within 400 m when the transponder is scanned or answered. Accepting or filing the charter also qualifies that pilot for a share. Dispatch pays each eligible participant 110 credits. Explain the coverage distance before commitment and give the pilot a personal result at filing. Mercy Bell and a second ship are using the same clearance number. Dispatch must either honor it for both ships or freeze it for both pending inspection. Tell the pilots who bears the risk of letting both through and who suffers if both must wait.

For the optional Wayfarer escort, each participating pilot earns 30 credits for a diversion, 60 for delivering the tender, or 75 for a delivery with at least 70% tender hull. The extra 15 rewards preservation of the clinic’s oxygen rack. The crew should know this before departure and be able to read what happened to the shipment in their own Journal. A destroyed tender pays nothing and its surviving attackers attempt to jump out.

In *The Price of a Border*, the lead investigates the manifest. A wingmate can retrieve the clinic courier’s temperature log for a 15-credit supplement per eligible debrief. In *What Was Left Behind*, the lead examines an intercepted signature while a wingmate can fly to the Cormorant’s own recorder about 6.3 km from the center of Zhabar. The original recording earns a 35-credit supplement. Either investigation can be completed solo. Show the basic fee, the optional source and its supplement before the vote. The lead can proceed on the first source. A pilot can decline the proposed order to keep investigating. The confirmed order closes the evidence window and preserves the result for each pilot’s debrief.

Let earlier decisions change what a character can do later. In 2262 the Narn clinic doctor remembers whether the wing published the suppliers’ names or protected the clinic’s private channel. The journal records the source the pilots recovered and who benefited from their final order. Playtests should verify both pilots’ assignments, votes, individual payments and later consequences, including a run that skips optional work.

### Shared player trade

Present each pilot’s proposed items and cash side by side. Use the same instance artwork, rarity, rolled statistics and signature modifiers as the outfitter. An owner can move stored equipment onto their side or return it to inventory by dragging or using an item button. Opening the trade shares its initial contents. Later item moves publish immediately, and the explicit credits and cargo update publishes the entered quantities. A new revision clears both approvals. Settlement transfers the original instances and agreed cash only after both pilots approve that revision. Only offered items are revealed to the other pilot.


### Assisted handling and chase view

Assisted flight is the approved default for new pilots. Assisted pilots steer the nose directly. At cruising speed the velocity vector follows through the turn with a short delay. Side thrust carries briefly after release. Assistance tightens at low speed for docking and boarding. B applies deliberate braking. Z selects independent drift. Chase view shows a small cosmetic bank and lets the hull lead the camera into the turn. Weapon aim and physical attitude use the pilot simulation. New installations render at system resolution, with saved display preferences taking precedence.

Design references include the coupled and decoupled landing controls in the [Star Citizen landing guide](https://support.robertsspaceindustries.com/hc/en-us/articles/360020925254-How-to-Land-Your-Ship) and turn banking and damping in [FreeSpace Open physics](https://scp.indiegames.us/fsodoc/physics_8cpp.html). [Tuning and flight checks](docs/progress-report.html#assisted-handling)

### Maneuvering jets, weapons and test shops

Hull dimensions and loaded mass govern angular speed. Hulls without a fitted mass use a displacement estimate. In assisted flight the pilot can countersteer immediately and the thrusters arrest residual roll after release. Compare effective pitch, yaw and roll rates at the outfitter and pilot screen. Show outfitter stats to the nearest tenth and omit comparisons that round to the same value. A single maneuver slot accepts light Needlepoint Verniers, roll-biased Dockhand Pivot Jets, or the heavier all-axis Kestrel Gimbal Cluster. Its named Unique, Mothwing Crown, can enter the economy through mission rewards.

Beams have a full-damage band followed by attenuation. Every weapon has a maximum effective range. The heavy guided launcher has the longest seeking range. Unguided accelerator slugs retain full impact to their rated range (5 km for the standard coilgun and 11.25 km for the Tungsten railgun), expiring sooner on impact or at the system boundary. Intervening hulls and asteroid cover absorb them. Coilguns and railguns charge while secondary fire is held and discharge one metal slug when released ready. Missiles are visible by their exhaust, turn in broad arcs and can be intercepted by weapon fire.

2026-12-13 owner decision. Increase maximum missile reach by 33% and laser and railgun reach by 50% across player, NPC and station profiles. Keep laser full-power bands and falloff knees in place, stretching the final attenuation segment to the new limit. Other beam types, coilguns, point defense and sensor ranges retain their existing limits.

Invert flight stick defaults on for manual pitch from the mouse, keyboard and controller. Automatic approaches use the computed direction to the waypoint. Group Test mode and Force strict momentum mode (Server wide) under host controls. Explain the private host link beside the controls when a guest joins. Personal settings and the collapsible control reference share a viewport-bounded dialog. Test mode is a host setting shared by the room. It makes all flyable hulls and catalog equipment available at every landing destination for zero credits. An incompatible item can go into storage. Ordinary fitting limits, passenger occupancy and cargo capacity still apply. Disabling test mode restores dealer stock and prices. Purchased items remain with their pilot, including in a saved campaign.

Weather Station Kilo has a working weather mast, a tracking radio dish, linked crew modules and a marked apron. [Station design and landing review](docs/reviews/kilo-station.md) · [Flight checks and visual evidence](docs/progress-report.html#thrusters-and-ordnance)

### Epsilon title scene

The launcher opens with a live establishing shot from the far side of Babylon 5. Keep the station, Epsilon III’s limb, passing traffic and the face of the jumpgate visible together. A portrait composition leaves room for the connection form below. The scene runs locally before connecting. Reduced motion holds the composition still, and a frame captured from the scene covers startup and devices without WebGL.

### Capacitor balance for projectile accelerators

All coilguns and railguns, including rolled Rare and Unique equipment, wind at one capacitor unit per four points of rated impact damage. Holding full charge costs 10% of winding energy each second. Waiting at full charge buys timing flexibility. It adds no damage. The Flank coilgun spends 9.5 for 38 base impact HP, the Tungsten railgun spends 20 for 80, and the Unique spends 25 for 100. Show winding cost and ready drain when comparing outfits. Regulators reduce energy draw, weapon focus modifies damage, and the target’s defenses determine damage received.

Primary and secondary triggers operate independently and share available capacitor energy. Pilots can continue firing the primary throughout winding, holding and releasing the secondary.

### Warrant pursuit, freight prizes and Epsilon radio

A pilot with a local warrant can draw a bounty flight in open space. Roll every 45 eligible seconds, starting at 16% for heat 2. Each further point of local heat adds 7.5 percentage points. Each recorded civilian kill adds 2.5 points up to ten kills. Cap the chance at 78%. One pursuit can operate in a system at once. After a pursuit the pilot has 180 eligible seconds before another check. Most contracts send a lone light fighter (78%). Veteran-led pairs account for 18%, and a champion with two escorts accounts for 4%. Hunters enter through a free gate or approach from the system edge. The named pilot hears the demand and can buy off the whole flight within 1.8 km. Payment settles that contract only. The named pilot can defend themselves and board a disabled hunter without increasing heat.

Freighters carry larger purses and more freight. Split remaining credits and cargo among eligible boarding pilots. Preserve the commodity and apply its cargo hold-unit requirement on transfer. Unclaimed cargo remains aboard the disabled ship. Match the personal equipment roll to the boarded hull's role. Procedural champions have a 45% Rare and 5% Unique chance. Named champions retain their signature reward table.

Babylon 5 Traffic Control relays frontier distress and customs calls to flying pilots in protected lanes. The incident stays outside the berth and gate approaches. In a quiet eligible system, check every 45 seconds. Give an Epsilon relay a 55% first chance and offer one by the second eligible check. An exposed Epsilon belt pilot sees a local event by the third eligible check. Active encounters, departures and a cooldown space out new calls. Ignore, plot or hail through the flight HUD. A disabled prize can remain available for boarding as traffic resumes.

### Distress intercept navigation

The primary action on a Mayday plots the transmitting freighter and tracks its moving position. A local contact also offers separate actions to hail the captain or intercept an attacker. A neighboring system can relay a live Mayday over a direct, authorized jump route. Show the origin system and ship name before commitment. Set the gate destination on selection, let the pilot initiate the jump, and acquire the freighter as the local waypoint on arrival. Plotting alone accepts no contract or advance.

One quarter of eligible Epsilon distress relays try dispatching a rescue one jump away. Use a local incident if the neighboring freight lanes are unavailable. Give the relayed freighter extra time before the first attack so a pilot can reach the gate. End an intercept whose signal expires and respect a new course chosen by the pilot.

### Equipment inspection and testing

New hosts start with Test mode off. When the host enables it, every landing offers the flyable fleet, all catalog outfits and free ammunition. Ship mounts, magazine size and fitting mass still govern installation. Show each socket type, maximum size and equipped component in the shipyard before purchase. Show trigger, firing cadence, effective range and damage for factory weapons. Test purchases can include factory weapons and service tools on compatible ships. Campaign service authorization applies when Test mode is off.

Use the starter courier versus an Omega and the late-game Nial versus the same destroyer as head-on balance checks. A stock courier should lose the sustained exchange. Late combat fits can win at measurable cost. Long-range precision and close-range damage should offer distinct advantages.

Keep the active pilot’s total credits visible at the top, including port and information screens. Use one short-lived acquisition notice for cargo, credits and recovered items. Distinguish delivery to the hold from a prize awaiting collection. Outfitter transactions already display their result beside the action.

**Ship-tracking turrets (owner, 2026-12-18).** The Lumen and Twin-grid tracking turrets use Guardian ship tracking only while the pilot holds primary fire with a selected ship in range and a clear line of sight. Neither intercepts missiles or chooses a replacement target. Each weighs twice its fixed counterpart and costs slightly more energy per shot. Preserve Lumen beam damage and falloff. Twin-grid uses the pulse cannon's damage and projectile travel with the Guardian's ship-fire cycle.

Track the nearest missile locked on the local pilot with an on-screen sight or edge arrow. Ordinary aimed fire can destroy a guided round. A powered point-defense turret automatically engages the valid incoming round that will arrive soonest, subject to line of sight, its firing cycle and available energy or ammunition. Use a distinct midair rupture for an interception, staged winding lights and discharge vapor for accelerator fire, and a visible wake for the departing slug.

**Missile dodge target (owner 2026-12-01).** Aim to halve the Aurora's dodge success from repeated lateral strafing in a representative 2 km setup. Preserve a meaningful chance to evade with a timed change of direction, including in the Meridian. Compare matched seeds across ranges with straight flight, repeated strafe, a timed break and point defense. Measure direct strikes, interceptions and nuclear splash separately. Tune the shared tracking behavior against these tests.

**Nuclear launch warning (owner 2026-12-01).** A nuclear missile launch alerts each pilot within 5 km of the muzzle in the same flight space. The firing pilot hears the normal firing cue. Nearby pilots receive the alert regardless of the launcher's faction or the missile's target, including when point defense intercepts the missile immediately. The translucent HUD banner says “Nuclear launch detected” and shows the launch distance and bearing. A distinct alarm sounds once for a tight salvo, and the banner shows the launch count.

### Class-specific weapon mounts and point defense

Each flyable hull owns its mount layout. A mount specifies its trigger group, gun or rack socket, maximum class and muzzle position. The Meridian courier has one primary and one secondary. The Nial heavy fighter combines two primary sockets, a missile rack and a smaller secondary gun. The Gantry can carry two primary guns and use both secondaries for defense at the expense of its offensive secondary armament. New mounts are empty when loading existing ships. The outfitter lets pilots choose the socket and preview what it replaces. One trigger operates the whole group. Weapons share reactor energy but keep their own cooldowns, winding, lock and magazines.

Each powered defensive turret tracks one closing missile. Start tracking up to one second of closing travel before it enters range. Identify a new contact in 0.12 seconds, plus traverse at five radians per second for a change of bearing. Two turrets can split simultaneous threats. Point defense requires clear sight, capacitor, a ready mount and, for the rotary, ammunition. A lone heavy warhead approaching head-on at high closing speed should reward the pilot who helps with primary fire.

**Point defense (owner 2026-11-29).** The two turrets differ in kind, and neither catches every missile. Owner: the laser felt too strong against missiles because it always hit; some missiles should get through, more for the laser, and the minigun must not run out of ammunition fighting other ships. Each missile shot rolls a deterministic hit chance (seeded from tick, pilot, mount and missile, never random); a miss still spends the energy or round and the cooldown. Two profile stats: `acquireSeconds`, the time to lock a new missile (retracking the same one keeps its lock; it replaces the 0.12 s above for these turrets), and `interceptChance`, the hit chance per shot. The Guardian laser: acquisition 0.6 s ("slow on salvos"), missile cycle 0.6 s, hit chance 45% per shot, range and energy unchanged. The Cordon minigun: acquisition 0.15 s ("fast"), missile cycle 0.08 s, hit chance 25% per round, range and ammunition unchanged. The chances were first proposed as 85% and 30%; the leak bench (sim, real content) showed those leak only 3% and 10% of single light missiles because a turret gets two or more shots per missile, so they were lowered to reach the owner's targets of about 30% (laser) and about 15% (minigun) leaking against single light missiles. Salvos and capital missiles (two hits to kill) leak much more, and a second turret cuts leaks sharply. The minigun keeps `missileReserveRounds` 60: ship fire (auto fire and primary-held raking) stops when the belt reaches 60 rounds, and ship fire cycles at 0.16 s (`shipCooldown`) instead of 0.08 s; missile interception may use the reserve. The flight Point defense panel shows "Reserve 60" while the reserve holds the belt, and the outfit card and tooltip show acquisition, hit chance and the reserve in plain words. Rare and Unique grades inherit these values.

Weapon hits that penetrate to the hull leave local burn marks on the damaged plating. Shield and armor hits alone leave the hull finish intact. Marks follow the hull through flight and ship storage. Repairing the hull fully clears them. Keep at most six burns per ship and enlarge repeated strikes in one spot.

### Weapon signatures and visible hull damage

Accelerator discharge vents a brief directional plasma plume and barrel fragments around a fast metallic slug. Guided rounds show a hot nozzle and a cooling trail along the path already flown. Reactor failure spreads from hull compartments, with the sequence scaled to the hull. Penetrating damage leaves up to six marks fixed to the impacted hull plates. Repeated hits near the same spot enlarge the burn. Hull condition and marks travel with the ship through storage and saved sorties. Full repair or recovery clears them.

### Flight art direction at piloting distances

**Milky Way (owner selection C, 2026-12-18).** On High in normal space, show the Milky Way from within its disc. A band of fine stars, warm star clouds and branching dark dust lanes crosses the sky behind the existing system nebulae. Include a small distant spiral at roughly half the brightness of the original C preview, away from the brightest star clouds. Keep open stretches of dark sky and preserve the existing Low and hyperspace views.

Epsilon III casts warm reflected light on the station and nearby hulls. An active gate casts a local blue light during the charge and open phases. Off the main traffic lane, the Babylon 5 service tug, Kilo weather probe and New Harbor cargo crane provide recognizable examples of scale and local work. These station animations are scenery.

At a one-kilometre observation distance an EarthForce battery, a Minbari fin discharge and a Shadow cutter should be distinguishable by the shape and timing of their light. Start effects from the actual muzzle on a published shot. For a newly fired round, the first visible position follows the fitted socket on the rendered hull, including its bank in chase view. Energy bolts have a rounded leading edge, a tapered tail and a short wake that fades along the path flown. Shots already downrange when a pilot joins continue from their observed positions. Newly penetrating strikes cool from a hot mark to char. Severe freight damage can vent vapor. A disabled ship signals distress in amber; a boarding operation has a steady green hatch signal. Repairs restore the clean exterior.

**Flight visuals (2026-12-14).** In normal space each system has a repeatable nebula orientation and angular height, typically 45–55° within a 35–62° range. Leave irregular gaps for open starfield and preserve bright filaments over subdued haze. For close player beam strikes, project cooling scars onto visible target panels and break the trail across misses. Keep the molten line outside the bloom pass while the live contact glows.

**Weapon feel (2026-11-26, owner request).** Firing should feel like firing. Railguns leave a bright blue plasma contrail (about 1.3 s, widening and breaking up) and coilguns a shorter fainter one (about 0.4 s); missiles show an ignition flare, a persistent smoke trail and a slight guidance weave; coil collars flash in sequence and rail collars heat and cool over about half a second; energy bolts have a bright head. Hits read by layer: a shield ripple on the bubble, armour sparks and debris, a white venting jet from a hull breach; sustained beams leave a molten scar pinned to the hull that cools over several seconds; particle beams crackle along their length. The crosshair shows a hit marker and a distinct kill marker; being hit flashes the screen edge and the shield gauge and shakes the camera in proportion to the damage. A shield hit lights a pooled 3D shield shell fitted to the hull (brightest at the contact, a ripple across it, fresnel edge and a faint hex pattern on Medium and High, plain flash on Low); the contact that depletes shields briefly collapses the shell, then subsequent armour and hull hits show no shell. Hit markers use cyan for shields, amber for armour and red for hull, with a cyan ring on shield loss and gold on kills. Omit floating damage numbers. Railgun contrails scale with camera distance so they read at 300-800 m; the coilgun uses the same look at about 40 percent strength. Destroyed hulls add a bright flash, a lingering glow, a shock ring, debris and delayed secondary blasts for large ships, sized up so they read at 150-400 m. All of it is client-side presentation from published shot and impact events (effects start at the published muzzle), uses fixed particle pools, and follows the Weapon effects quality setting (Low, Medium, High). The camera-motion switch and the operating-system reduced-motion preference disable shake and ship recoil. Evidence: `docs/reviews/evidence/weapon-feel/index.html`.

The Meridian chase silhouette includes recessed engine bells, insulated shrouds and exposed copper feeds. A plundered freighter exposes the clamps and support frames for its emptied bays. When a nearby ore-bearing asteroid breaks, four to six irregular pieces of spent rock slowly drift outward and tumble to expose the collectible minerals. Keep the fragments small enough to see ore between them, and use the exterior rock material on their exposed faces. Larger asteroids shed more pieces. Only the authoritative mineral chunks enter the hold.

### Careers and the terms of an assignment

The rebuilt Mission computer uses shared operations with explicit individual enrollment. At Babylon 5, Oren Pell's starter order requests two real bulk ore crates delivered to Kilo for 45 credits per enrolled pilot. Its completion unlocks a two-hold-unit maintenance shipment from Babylon 5 to Kilo, also paying 45 credits on delivery. Renewable ore orders and a two-crate tungsten order follow the completed procurement stories. Ordinary goods may be mined, bought or legitimately traded; one present enrolled pilot must carry the entire order, which is consumed atomically at the named berth. Cargo hold requirements and opportunity costs are disclosed. This is shared-world procurement progression, not a new personal experience currency. The retired three-ore desk and two-report profession counters remain save compatibility history, not the current offer path. Existing faction licenses and authored requirements control military stock and relevant jobs.

Patron, campaign, social and Mission computer offers disclose who can accept, material hazards and choices, payees, credit amounts, any item family and rarity odds, and where each pilot collects. State time estimates separately from enforceable deadlines. Show payment and reward type before acceptance, keep the terms accessible from the Journal, and state when an assignment pays only credits.

### Finding equipment and spending surplus credits

Six current authored finales disclose plating, drive, auxiliary, reactor, shield or thruster equipment families through their actual mission definitions. Legacy Wayfarer, relief and commission rewards remain preserved for previously earned entitlements; the retired offers are not directions for new acquisition. An equipment-bearing mission uses the current default reward odds unless its definition specifies its own distribution. An already sealed entitlement keeps its original item. A selected boarding prize previews the equipment appropriate to its role. A named champion has a 7.5% signature chance after a successful boarding. Pilots can compare a recovered or offered item with the relevant mount on their own ship before fitting or agreeing to trade.

Outfitters sell mystery shipping containers for earned credits. Each contains exactly one stored, tradeable production outfit. Bonded costs 600 cr (70% Regular, 29% Rare, 1% Unique). Priority costs 1,800 cr (35%, 60%, 5%). Vault costs 5,000 cr (0%, 85%, 15%). Designs within the pool are equally likely at each rarity. Named auxiliary signatures and patron exclusives retain their original sources. Duplicates and incompatible outfits are possible. Show the pool, grouped by equipment family, and its odds before purchase. Require confirmation on the card, show the balance and issue one durable delivery receipt. These are optional purchases for pilots with surplus credits. Job access and campaign advancement never require buying a container.

In the Trading post, a matching confirmed purchase brings up a wide reveal with the sealed case. Click the case or press Enter to start its short opening sequence. Each tier animates its sealed, unlocking and open art before showing the delivered item's art, rarity, stats or rolled bonuses and storage status. Rare uses a bright yellow glow and a rising two-note cue. Unique uses a warmer gold sweep and a three-note cue. The cues use the effects volume. Pilots can skip the sequence, reveal the item immediately on opening with reduced motion, or expand the ship comparison. Return or Escape goes back to the Trading post, where the latest durable receipt remains available.

The current campaign finale offers the auxiliary equipment family. Previously earned auxiliary mission draws and named champion signatures retain their original identities. A generated champion of a compatible ship role can yield a compact-specific component to a pilot holding that compact as part of its existing Unique roll. The selected target lists the eligible component before the pilot risks boarding. These sources keep specialized equipment in circulation for player trading; actual long-term player demand remains a playtest question.

In player trade, each offered outfit occupies an art-and-name tile in its captain’s offer. Hover, keyboard focus or tap opens the detailed item and fitting comparison. Inspecting a tile leaves the offer revision and both approvals intact. Removing an offered item or changing cash still revises the agreement and clears prior approvals.

Use a purple frame on Rare outfit artwork and a gold frame on Unique outfit artwork, including small mounted icons, offer tiles and field guide illustrations. Frame the actual grade of the item even when its illustration is shared with a regular design.

### Beam aim: tolerance by angle, short held pulses · December 5, 2026
Owner decision: beams must be easier to aim, larger beams with a decent radius.
- **Hit width grows with range:** a beam's hit radius is its base radius plus a share of the distance, capped (about 25 m), so the aim tolerance is an angle, the same at 500 m and 3 km. Classes: light (civilian beams, the starter Lumen) 1.5 m + 0.2 %; medium (Vorlon fighter, Torotha) 2.5 m + 0.5 %; heavy (White Star, Sharlin, Vorlon transport, Shadow slicer) 4 m + 0.8 %.
- **Slow single pulses become short held beams:** the Vorlon fighter, Sharlin, Torotha and Vorlon transport beams hold about 0.4 s with the same total damage, so the pilot can drag the beam onto a target. Fast-firing beams such as the Lumen keep their pulses.
- **One rule:** players and NPCs use the same hit width; NPC accuracy still comes from their own aim error. The drawn beam matches its hit width.

### NPC beam tracking

Hostile pilots make an aim roll at each instant-beam discharge. Lateral velocity relative to the shooter and distance beyond full-power range reduce accuracy. Closing or retreating directly changes range while preserving the tracking solution. Champions gain seven percentage points. A missed ray still tests ship geometry and cover. Epsilon training pulses fall to 32% power at 1.15 km and 8% at 2.3 km. Fleet beams retain class-specific reach and fall to 10% power at maximum range. The scripted escort objective keeps its authored firing solution.

### Fine aiming under normal flight control

Pitch and yaw build from rest to the hull’s full turn rate over 220 ms at full input. Easing off trims the rate immediately. Reversing starts a fresh ramp. The mouse stick has a narrow center dead zone and a progressive curve for small corrections. Full-momentum rotation retains its torque control.

### Flight HUD priorities

Ship nearest sight (Y) and Destination nearest sight (U) stay visible in cruise and combat. Destination selection uses on-screen ports, jump gate entrances and the tracked local mission waypoint. Cruise also shows Cycle waypoint, Hail contact and More controls on the right. Under attack, Closest hostile takes the waypoint slot. A selected disabled prize exposes boarding immediately. Routes, law and command help live under More controls.

### Flight capture and target scope

The first click into open space after using Operations re-engages steering and hides the cursor. Subsequent mouse presses control the two weapons independently. In window-bounded steering, an outward mouse deflection at the edge sustains rotation.

A ship lock shows the selected flight model viewed along the pilot-to-target line with the pilot’s up direction. Display shield, armor and hull independently, along with target speed, course relative to the pilot’s axes, and signed range rate. Keep legal status visible and put captain, weapon and route information under Contact intel. Mineral targets retain ore and fracture or collection guidance. For a selected ship, show the intercept aim point of a direct-fire projectile from its fitted muzzle for a single mount or the shared centre sight for multiple fixed mounts. Account for both ships moving, the speed inherited from the shooter and the actual range limit. Beams use their ordinary sight. The Swift courier Rapier fires at 1,305 m/s. Give the mount plan and its stat inspector room alongside each other on desktop. Owner decision 2026-12-19: when a fixed plain projectile gun shares a trigger with a fixed beam, the pilot aims the beam and the plasma guns swivel up to 18 degrees toward the intercept of the hull point under the sight; that group shows no lead pip.

Multiple fixed guns in a firing group share the pilot's aim point when the sight overlaps the selected ship or its lead. Each shot starts at its own muzzle. Obstructions still intercept it, and unguided shots stay on their launch trajectory. Off-target fire retains its normal direction. Beam visuals use the resolved point of contact.

### Returning to a saved LAN campaign
A valid invite enrolls the current browser for 30 days. Use a stable server address across releases so Recent servers can reconnect to the same browser storage. The campaign checkpoint records only the digest and absolute expiration of a random device credential. Pilot ownership is independent of host authority. A verified private host link can remember host access for this browser on this campaign. A regular invite or recovery of a pilot on another browser grants only pilot access. The player can require an invite again from Pilot recovery key, and the host can clear all remembered browsers. A new browser needs an invite and the player's recovery key to resume an existing pilot.

### Hangar account controls
The shipyard and outfitter show the available balance beneath the berth image. When a local warrant restricts a purchase, the purchase shows a short warrant notice. One payment control in the left column clears the warrant and sits beside Repair ship in the outfitter. An unaffordable fine shows the credit shortfall.

### Repair prices (owner 2026-12-20)
Repairs are priced from ship stats, so a bigger ship and worse damage cost more. A full rebuild of a 100-tonne ship costs four times the berth's repair rate. Other ships scale by dry mass to the power 0.85, so capital ships cost more in total but less per tonne. The bill is a quarter of that for the inspection, plus up to three quarters by the share of hull and armor missing. Port rates are 18 to 28 cr. The Psi Corps surcharge and the standing discount change the rate. A patrol ship's field repair uses the same rule at 36 cr, above every port. A full rebuild at a port's base rate always costs less than buying the ship. One function sets every repair price: `packages/sim/repair-price.mjs`.

### Player trade rendezvous
A hail opens negotiations. Both pilots must approve the same revision before either helm engages. Credits can transfer across systems. Goods transfer at a common berth or in the same system within 80 m with both ships below 30 m/s. For an approved physical exchange outside that envelope, two airborne ships use their maneuvering jets to approach and brake. Manual controls, incoming guided fire or damage interrupt the approach and require fresh approvals. Different-system offers can plot a route to the partner; jumping and departure remain pilot actions. The host rechecks both inventories, capacity and item eligibility at handoff.

### Ranger White Star and line-capital encounters

From A Station Apart (2260), a Ranger White Star carries intelligence between Minbar and Luminous Reach. It uses the same winged hull as the player ship. In 2261, each pilot who earns a qualifying Beyond Obedience debrief can claim one White Star at the Minbar Shipyard. The yard parks it alongside the pilot’s existing ship. Qualifying receipts from earlier saves count. Test mode allows a 0 cr purchase at any shipyard.

The patrol fit carries a forward neutron beam, four fusion emitters on the secondary trigger and two spare gun mounts. The four line capitals (Omega, G’Quan, Octurion and Sharlin) occupy 50% larger combat envelopes, with proportionately spaced hardpoints and escort lanes. A fire command discharges two mounted guns simultaneously, followed by the class cooldown. Their base defensive-field capacities are 320, 300, 460 and 510 HP respectively. Dimensions and defensive fields use game scale and combat balance.

### Fleet weapons (2026-12-17)

Show manually fired guns at the reticle and automatic side batteries in the wing readout. A side mount keeps its firing arc after a refit. Guided and charged side weapons must lock or wind before release. Forward primary and secondary bursts progress independently.

Balance player fleet weapons by combat role. A captured ship carries only its remaining compatible ammunition. A paid rearm can fill the larger player racks. Keep the original factory outfit identifiers and the NPC combat profiles. Compare sustained fire at 900 m and 2.1 km with full and empty magazines, distinguishing close fighters, missile specialists and unarmed transports from line warships. Unguided main guns on player fleet ships deal 1.5 times their earlier damage per shot at unchanged cadence, range and energy use (owner 2026-12-18). Missiles, side guns and NPC profiles are unchanged.

### Caravan spine freighter and broadside gunship (owner decision 2026-11-27)

The Caravan is an original civilian hauler in the design language of the owner's reference picture. It has a thick red-and-white banded spine with two large ball joints and four pairs of chunky cargo boxes on short struts. An angular command pylon drops to a tilted, rotating red disc with a docking hook. A small four-bell drive sits astern. The player hull is about 100 m long and 43 m wide, which is about the bulk freighter's length. The same model replaces the NPC cargo freighter at about 59 m, inside that hull's old traffic envelope. An emptied or plundered NPC freighter shows the spine without its boxes.

- **Where and price:** the Caravan sells for 2,400 cr at human yards only: Babylon 5, New Harbor, Mars Orbital and Carthage Breakers.
- **Hold:** 40 units, four times the Frontier lighter's hold. With 2026-11-27 market data, the best full-hold run (pressure seals, Carthage to Sigma 957) clears about 1,360 cr after stock pressure. The Frontier's best run clears 414 cr.
- **Handling:** slow and heavy. Turning is at the hull-handling floor (0.38), under half the Frontier's rate. Top speed is 259 m/s against the Frontier's 328, and acceleration is about 72 % of the Frontier's.
- **Durability:** 300 armour and 460 hull. Its 100 m silhouette is a big target.
- **Default fit:** a forward cutting laser on the docking-hook bracket (the foremost point of the hull) and a Guardian point-defense turret on the spine. The turret automatically engages missiles and ships attacking the pilot.
- **Side hardpoints:** six empty size-2 hardpoints, three per side, sit on the outboard decks of the forward cargo boxes. The pilot fits stocked guns there at the outfitter (laser, pulse cannon or survey lance) and pays for the guns, not the hardpoints. These hardpoints are not the single hardpoint-retrofit frame, which still allows one frame per ship. The Caravan's retrofit frame is a ventral gun under the forward spine, priced at 520 cr.
- **How the side guns fire (owner 2026-12-18):** automatic broadsides are removed from every ship for now. Guns on side hardpoints fire forward on their trigger and draw on the ship capacitor like any other gun. Fitted guns are kept. The Caravan will be wired to a new turret weapon later.

### Shadow War capital encounter

During open war an occasional battlecrab appears off-lane at Gorash, closes on an opposing warship and withdraws after its attack pass or heavy damage. The smaller Shadow scout keeps its reconnaissance route through Silent Spire and Teshar Gate. The battlecrab is an encounter-only capital ship, approximately 256 m across, 128 m long and 25 m deep in tactical scale. It relies on a thick organic carapace and one axial slicer beam. Broad forked shoulders frame the recessed emitter. Long trailing spines split into finer filaments. Their paths also define the collision geometry, leaving open lanes between the branches. Existing war-phase rules govern aggression and withdrawal at the armistice.

### Narn hull recognition and frigate traffic

The G’Quan has two forward armor blades around a recessed axial battery, an open collar above and below the hull, and three stern engines in a triangle. The simulated paired salvos leave the four bores in the bow trench. The Frazi heavy fighter uses the same dark green airframe, silver saddle, twin bores and raised rudders for flyable and NPC variants.

The image supplied for the medium ship depicts the Dag’Kar missile frigate. Both the Dag’Kar and the existing Thentus serve in Narn fleets. Each newly rolled Narn frigate slot has a 40% Dag’Kar and 60% Thentus weight. The Dag’Kar alternates its two launch tubes. Its guided missiles can be intercepted by weapons or point defense. Older fleet records retain their assigned hulls.

### Centauri fleet silhouettes

The Octurion battleship is the single Centauri capital (owner 2026-12-04: the Primus is retired and merged into it, because the Primus was hand-built geometry that never had reference images). Its two long silver prows leave a deep slot ahead of the raised command spine. Smaller gold gun housings along both shoulders show the scale of the hull. The Vorchan cruiser carries a forward command section on an exposed neck, with paired vertical sails and horizontal wings around the stern. The Sentri fighter has an open crescent planform, a dark canopy and two forward guns visible inside the wing tips. The supplied images guide the geometry and paint scheme of each original in-game mesh.

Every Centauri capital slot is an Octurion (owner 2026-12-04; it was 70% Primus and 30% Octurion before). Old saves and pinned mission definitions that name the Primus load the Octurion with the same health fractions. The Octurion is a 280 m NPC battleship with 460 shield points and six turret sockets. Fire control cycles through three pairs. The gap between its prows stays clear to incoming fire. These are gameplay dimensions and encounter weights.

### Minbari model references

The Sharlin warcruiser uses a tall crescent profile with swept upper and lower fins, paired ribbed central lobes and recessed forward weapons. The Minbari Flyer uses an elongated ridged shell and four distinct outrigger fins supported away from the central body. The Nial fighter uses three organic fins around a dark spherical cockpit, clustered apertures and a long tapered nose. Blue and lavender striping follows the curves of the shell. The player-supplied image groups guide these models. Tactical dimensions support combat readability.

### Server worlds

A named PostgreSQL server offers a world chooser before its pilot roster. The existing named campaign is registered as Main without copying or resetting its saved pilots, inventory or story. A separate Test world starts with a fresh universe and Test mode enabled. Each world has its own persistent campaign row, pilots, equipment, legal status, story, encounters and settings. The selected world name stays visible in the flight header.

The host can create a fresh Test world or duplicate an existing world from the chooser. Duplication checkpoints the source first and then atomically stores the clone and catalog entry. Cloned pilots keep their owner so the same browsers can select them, but receive new public selection IDs. The copy starts in Test mode. Inventory and credit changes in a copy affect only that copy. Pilot recovery also selects within the chosen world.

Invites, remembered browser access and host authority belong to the server and are checked against Main. Host creation and duplication require server authorization. Forgetting access or clearing remembered memberships applies across worlds. Joining a room with another world's ID or pilot is rejected. Empty worlds pause simulation and retain their persistence locks until server shutdown. The initial catalog supports 16 worlds. All worlds run the installed server version, and a restart reloads them together.

### Boarding loot selection and storage mass

After a successful boarding, show credits received immediately and open the disabled ship's remaining cargo and outfit manifest beside the player's hold and stored outfits. Let the player choose quantities, transfer selected items, jettison owned cargo or stored outfits with confirmation, or leave items aboard for later collection. Cargo uses the commodity's existing hold-unit requirement. Fitted and stored outfits share the active hull's outfit mass allowance. Mounted ammunition counts in fitted mass. Stored outfits use mass only, with no storage volume limit. Items bound to active or parked mounts are counted once. Small auxiliary housings and legacy outfits without an authored mass default to 12 kg. Existing overweight inventories retain all earned items and can shed mass, but cannot add more weight. Fitted equipment and mission cargo cannot be discarded from this panel.

The finite ship manifest is shared with eligible wing pilots. Selection alone does not claim an item; the authoritative transfer reserves capacity and removes the item in one commit. Credits split once among eligible wing pilots. The successful disabled ship retains unclaimed cargo and its manifest across saves until destroyed. Jettisoned supplies persist as small physical salvage caches in the local system; empty caches clear after collection. Failed boarding retains the existing three-second self-destruct outcome. Jettison creates a physical recoverable drop visible to nearby pilots, with pickup rules and lifetime communicated. Migration must preserve cargo already earned into the older prize-office overflow fields.

The implemented loot panel uses the selected boarded ship and shows the remaining shared cargo, personal reserved outfit rolls, cargo capacity and outfit mass. Selecting a transfer checks the manifest revision, the available quantity and recipient capacity in the same transaction. Rejected or stale requests consume nothing. The original HTML mockup remains a design study.

### Dealer ammunition catalog

The Outfitter lists ammunition in Dealer stock with the other outfits. The Ammunition category isolates rounds, and prices are shown per round. The inspection panel names the compatible installed launcher and mount, loaded magazine count, quantity and purchase cost. Ammunition without an installed compatible weapon shows its requirement. A full magazine remains visible in the catalog with an explicit full status. The authoritative rearming order validates ammunition type, magazine capacity, credits, berth services and local law. Test worlds use the existing zero-credit rearming rules.

The separate ammunition section and ship refit package selector are removed from the Outfitter. Players acquire and install individual outfits through Dealer stock.

Boarding and loot transfer use a 100 m distance from the actual hull surface, increased from 55 m, while preserving the 12 m/s maximum approach speed. Stored outfit mass gates retail purchase, mystery container receipt, quest delivery, gifts, player trades and ship/refit changes. Quest equipment that cannot fit remains pending; failed container storage incurs no charge. Previously earned prize-office cargo remains collectible for save compatibility. New boarding cargo stays aboard its source ship.

### Mission audit and proposed rewrite priorities

Current engagement validation uses seeded imperfect aiming as a mechanical stress tool, not a model of human comprehension. Review four-player cooperation against useful contributions rather than mandatory role clicks. The accepted commodity-supply and individual-permit amendments in `docs/reviews/mission-engine-contract.md` precede implementation: real cargo is consumed atomically at a berth; personal ancient permissions require explicit enrollment consent, preserve opposing compacts, and have renewable verification routes for later pilots. The first supply implementation excludes nested compositions to avoid counting the same inventory twice. See `docs/reviews/engagement-validation.html` for current implementation and evidence status. Existing saved campaigns must not be reset during these reviews.

The November 22 audit documented an offline-owner activation blocker and repeated proximity/report loops in the former six-chapter spine. That historical plan was superseded by the implemented ten-episode graph and three continuing side arcs; the original report remains an audit record, not the current offer catalog. Current validation and remaining gaps are recorded in `docs/reviews/engagement-validation.html`.

Three renewable personal-access stories use distinct existing mechanics: protect a confidential packet past a visible broker patrol for an independent haven token; observe a boundary relay and report for a voluntary Vorlon compact; or disable a marked armed courier intact and report to an explicitly Shadow-linked broker. These local contacts and permissions are original game adaptation. Vorlon and Shadow compacts are exclusive, haven is independent, and acceptance/joining discloses the recipient's choice before enrollment. Later pilots can repeat verification without farming a credit reward. Successful personal receipts confirm actual permissions and point to the star chart; no world flag grants access to an uninvolved pilot.

The engagement candidate passed 602 integrated checks, including enabled PostgreSQL suites, and separate isolated browser routes. Tests and scripted pilots are not evidence of human comprehension, long-term economy balance or four-player campaign quality. The four-player matrix, narrow-screen HUD overlaps, remaining route observations and deployment status are explicit in the progress report. Routine testing must preserve the saved Main and Test worlds.

### Quest reference and interception review

Missions offers a read-only Quest guide. Initial guidance explains accepting, explicit wing enrollment, navigation, physical objectives and settlement without revealing authored outcomes. Detailed campaign and side-arc steps, branch conditions, eligibility, risks, payments and equipment rolls require an explicit **Reveal story spoilers** action. Reopening the guide restores the warning. Searching or reading never accepts a mission, makes a choice or plots a route. The child guide returns to Missions without independently resuming flight. The same generated guide is available in the LAN progress report. Catalog fingerprints and checks detect stale generated content; an existing active operation can retain an older pinned definition and should follow its own current instructions.

The reviewed Volunteer revision keeps trainees safely in port while the pilot intercepts and destroys two identified raiders before a disclosed timeout. It retains the contract's moral choices and later consequences. Failure postpones departure rather than inventing passenger deaths. This uses existing travel and destroy objectives; mission hostiles may pursue an enrolled nearby pilot rather than a fixed fallback route. Actual flight validation and release status belong in the progress report.

Explicit mission-on-mission pursuit must not freeze just because the enrolled wing is more than 2,500 m away, docked or elsewhere. While an enrolled pilot remains online, viable bound attackers continue ordinary pursuit and damage against their living NPC victim. All-offline pause clears new orders at the next operation update, preserving already-fired physical projectiles. Ordinary player-seeking encounters and neutral-convoy witness rules remain unchanged. This accepted runtime correction and its evidence are recorded in the mission-engine contract and validation report.

### Mission cargo blockers and disposal

Offers identify actual arrival at the exact issuer berth rather than offering a redundant navigation button. Cargo-loading choices disclose the required and available hold space beside the action. An enrolled wingmate physically at the pickup berth can carry the shipment when the viewer's own hold is full; the projected action identifies that carrier. Another mission shipment occupying the slot and the absence of a local eligible carrier have distinct explanations. The authoritative pickup still rechecks capacity and presence before committing.

Pilot information → Inventory allows confirmed quantity-based jettison of ordinary commodity cargo. In flight, the existing physical cache appears beside the ship. While docked, it appears outside the actual surviving port, offset from the departure lane, and confirmation names that location. Other pilots may collect it; recovery is not guaranteed. Mission shipments and installed equipment remain protected. Docked outfit discard is excluded. Debit and cache creation are saved atomically and roll back together. The bounded contract and actual verification status are recorded in `docs/reviews/mission-cargo-ux-contract.md` and the progress report.

### Mission offer briefs and failure endings · November 26, 2026

Every offer card says what the job is before the player accepts it, without giving away what happens later. It shows, in order: a plain **situation** of one or two sentences; **your job**; the **steps** up to and including the first choice (nothing beyond that choice is named, and the targets of destroy or disable objectives are never named); what **success** and **failure** look like; the **requirements** (rank, cargo, hold space, permits); general **risk tags**; and one **reward line**. Payment and collection terms are collapsed beneath the card. An optional recommendation appears only where combat is planned.

Risk tags are a closed set: `armed-opposition`, `lasting-choices`, `faction-standing`, `cargo-inspection`, `war-lane`, `time-pressure`, `escort-at-risk`, `legal-exposure` and `psi-attention`. A card names no hostile, ship, speaker or NPC that first appears after the start node, no canon character, and no twist, ambush or attacker count; danger is conveyed by tags only. A validator enforces the brief schema (job, success and failure of bounded length, risk tags from the set), and a spoiler audit rejects later-appearing names and surprise words. All 46 authored missions carry a brief. Generated contracts get templated briefs and steps from their own parameters under the same checks, as do the older station, commission, patron-service and career offers; the repeatable supply contract planned under the save compatibility policy (Section 18) follows the same rule once built.

Every authored mission has a real failure path beyond abandoning it: a choice that ends in failure, an authored failure condition, or a time limit. No failure pays, canon outcomes stay fixed (3.1(2)), and failures carry only modest local consequences such as lost contact trust. Supply objectives cannot report failure themselves, so the only trigger for them is a time limit (at most 30 minutes of flight time). Evidence: `docs/reviews/mission-briefs-20261126.md`.

### Third-person lower instruments

In third-person flight, favor a wide, shallow arrangement beside the radar: flight state, reactor and capacitor, integrity, then weapons and wing. Keep every numeric value, key hint and conditional charging/lock state. The group should be shorter than the radar at supported desktop sizes. Leave the scene visible beneath and between instruments: no outer frame or broad opaque rectangular panel. Use restrained local contrast for readability over bright worlds. Preserve the cockpit presentation and existing input behavior. Smaller viewports need a bounded fallback that does not overlap the radar or hide controls. Review mockups before changing the live layout, then verify the actual flight view and busy states; mockup dimensions are not live-game evidence.


## Visual inventory and outfitter · November 24, 2026

Pilot inventory presents owned equipment as visual, inspectable tiles. The outfitter joins selectable installed slots with ship locker, Bonded Storage and dealer views, respecting existing server-owned fit, storage and resale transactions. The contract, ownership distinctions and validation expectations are in `docs/reviews/visual-inventory-spec.md`; actual results and limitations are in `docs/status.md`.

## Outfitter factory parts, stat cards and art · November 26, 2026

**Factory parts.** Each hull's factory drive, reactor and thrusters are real catalog outfits generated from the hull's own data, not hand-authored, and are fitted to every factory loadout. They are the identity element: fitting one changes no performance figure, they weigh nothing and they carry no travel traits (hyperspace rating 1 and the 1,200 m clear-space lock range). The three core slots can never be empty. Swap fits the replacement and keeps the old part in the ship locker unless the pilot chooses to sell it or place it in Bonded Storage. Reuse an existing factory part before issuing another. Clicking an empty slot opens the Dealer on the parts that fit it. The Courier drive is sold at every outfitter port.

**Direct sales and storage (December 15, 2026).** Show the total price or fee on the action, including 0 cr for eligible factory stock without a catalog price. Sell and Store act immediately on a single item or an explicitly counted identical stack. A combined unfit or swap and sale or deposit succeeds as one transaction or leaves the ship and inventory unchanged. Keep the review for storing the whole locker and retain all protection and reservation checks.

**Stat card.** One compact card with no scrolling, in the Diablo II manner, describes every outfit in the Dealer, the ship locker, Bonded Storage and on hover over any installed ship slot. Grades are coloured by rarity: Regular white, Rare yellow, Unique gold, and the grade appears in tile names. The card shows the name, type, slot and mass; one plain identity line saying what the item does; up to three core stats chosen by category (point defence shows four: intercept range, hit chance, ship damage, ship range), each as its final value only; one short blue line for each boost of a Rare or Unique (the main boost first, never cut; a Rare's type line reads "Rare weapon · 3 boosts"); one short line for each property that differs from standard; the comparison against the installed item; and the requirements, red only when unmet. Price, actions, a collapsed "Show detailed stats" and a collapsed About follow. **Compact comparison (owner 2026-12-05).** The comparison lists only the stats that change, as "value (+delta)" in green when better and red when worse, including a derived damage per second for weapons; an empty mount shows "New in the <mount>" with the three key stats, never "— →" rows. A fit problem comes first, in red, with what to do about it, and fitting is one line with a bar ("2,787 → 3,176 / 2,790 kg"). There is no separate line against the regular version: the blue boost lines already show that difference. Secondary numbers sit behind "Show detailed stats", grouped, two columns, no prose; it starts closed on every card. Never shown: Base, Signature bonus and Final rows, duplicate numbers (energy per shot beside capacitor cost, nominal beside actual fire rate, repeated ranges or masses), internal values (intercept strength, burst size, base cooldown, mount socket ids, raw multipliers and damage-type ids) and behaviour prose that the identity line or About already covers. The triage per category is in `docs/reviews/stat-card-triage-20261205.md`. A Unique's signature capability line (gold, under the boosts) is reserved for the signature task.

**Art.** Every outfit and every factory part has original generated artwork, and the client draws an outline only for an outfit that has none. Art is generated in the house style (one component, three-quarter view, dark navy background, faction design language, no text and no screen-used props) and kept as 640 by 640 WebP files in `apps/client/public/outfit-art/`. Provenance rule: each image records its generator, its source file and its SHA-256 in the asset provenance file (`.toolchain/muzzle-compat/assets/source/outfitter-art-provenance.json`) before it ships. A Unique grade of an item needs its own signature image. Brief and batch record: `docs/reviews/outfit-art-brief-20261126.md` and `docs/reviews/outfit-art-batch-20261126/HANDOFF.md`.

## NPC combat response · November 24, 2026

Ordinary hostile traffic uses configurable hull-class pursuit and weapon-aware fighting distances, with bounded engagement, imperfect projectile lead and safe-zone protections. Omega, G'Quan, Octurion and Sharlin capitals have independently cycling finite guided missile launchers; Omega, Nova and G'Quan capitals have finite, budget-limited fighter complements. Fighters launch from separate bays in sequence, return to their own carrier and undergo repairs and rearming before another sortie. Destroyed fighters stay lost. A withdrawing carrier recalls its wing before departure, with a bounded rendezvous and independent fallback for stragglers. Missions can explicitly embark a wing and order its redeployment. See `docs/reviews/mission-engine-pass-20261212.md`. Existing scripted and specialist behaviors remain applicable. See `docs/reviews/npc-combat-overhaul.md` for the implemented scope, validation and balance limitations.

## Champion captains · November 23, 2026

New civilian, smuggler and pirate captain tiers use configurable role weights and system traffic multipliers, without rerolling existing captains. Nearby champions are discoverable with clear legal registration. Champion freighters carry functional defensive batteries while their role, civilian protections and freighter loot remain intact. See `docs/reviews/champion-mechanics.md` and `docs/reviews/champion-visibility.md` for odds, validation and limitations.

### Crew tiers for every NPC, missions included · November 28, 2026

Owner decision: the hidden mission `strength` multiplier is replaced by visible crew tiers shared by traffic and missions. Ladder: Green, Standard, Veteran, Elite, with Champion kept for named and rare captains. A tier sets structure, shield and weapon damage, and the loot odds (Rare and Unique chances), as traffic captain tiers already do. Mission difficulty comes from ship class plus tier. **The tier shows whenever the player targets a ship** (target card and target label), for traffic and mission ships alike. Rank difficulty for contracts is retuned on the new balance kit.

### Contract level: pick a lower level, raiders stay raiders · December 5, 2026

Owner decision (approved as proposed). (1) **Level picker:** the contract card offers any level from 1 to the pilot's current level (default current); the card's ships, pay and gear odds follow the picked level. Only a contract flown at the current level moves the ladder: winning or losing a lower level changes nothing. In co-op the run uses the starter's pick. (2) **Raiders fly like raiders:** raider (pirate) contracts never spawn capital ships (frigates at most) and field at most 4 ships; navy strike contracts keep capitals. The raider threat stops growing at level 15; past it a level raises crew tiers, leader gear (Rare and Unique fits), the named-champion chance, loot odds and pay instead of adding ships. Crews climb a tier at a time past level 15 until, at the top levels (about 20), every raider is a champion crew with the champion loot odds on each drop; if that proves too hard, the pack shrinks (for example to 3) rather than the loot. (3) **Waves:** from level 10 the opposition arrives in 2 waves, the second wing 30-45 s after the first from another direction. Saves keep their stored level.

### Contract level: generated work gets harder after every success · November 28, 2026

Owner decision (approved as recommended). Generated combat contracts (intercept, strike, favour, convoy, recovery) scale by a **contract level** per pilot:
- **Level:** it goes up one step for each successful contract and down one for each failure. The pilot's combat rank sets a floor (roughly Unrated 0, Rookie 2, Veteran 4, Ace 6, Elite 9).
- **Opposition:** each level is a notch on one ladder of ship class plus crew tier: Green fighters, then Standard and Veteran pairs, heavy fighters, frigates, and capitals with Elite leaders. Each step adds roughly 15-25% threat.
- **Variety:** each level picks from several mixes of equal threat, with different hulls of the side being fought and sometimes a leader one tier up.
- **War and wards:** war raises the level by one or two steps instead of a whole class. Raiders sent after a ward are one tier lower.
- **Shown and paid:** the contract card shows the threat (for example "Threat: Veteran-led Starfury pair · Level 5"). Pay follows the threat, and loot odds follow the toughest crew.
- **Saves:** the level is a new account field that starts from the kill-based rank, so existing saves keep working. Runs in progress keep their stored opposition.
- **Out of scope:** story missions keep their authored ships and tiers. There is one level per pilot (not per faction) and no Routine/Hard choice on the board for now.
- **Tuning (owner, 2026-11-28):** about 75% win at each level, in the typical ship for that level, with the average pilot model. A loss should be possible, not only lost health. The level keeps climbing while the pilot keeps winning, so upgrades and better ships are how a pilot progresses. A failure costs only one level step (+1 on success, −1 on failure), so a loss is not too punishing.
- **Ways to lose, beyond dying (owner: best value, KISS):** **damaged targets flee.** A hostile ship of an intercept or strike contract that drops below about 25% hull breaks off toward an escape point and withdraws (the existing `withdrawal` behaviour). The contract fails if the marked leader or more than half the marked ships escape. This is built together with the NPC "break off when damaged" behaviour.

### Rare and Unique drops halved · November 28, 2026
Owner decision. Rare items were close to guaranteed, mostly through boarding (easier since the 20% disable window), favour contracts and capital-led contracts.
| Source | Rare | Unique | Chance of any item |
|---|---|---|---|
| Green crew | 5% | 0 | per boarding / contract gear |
| Standard crew | 10% | 0 | same |
| Veteran crew | 16% | 0 | same |
| Elite crew | 19% | 2.5% | same |
| Champion captain | 23% | 5% | same |
| Story and side missions | 8% | 2% | as before |
| Favour contracts | 35% | 5% | 100% (was a sure Rare) |
| Capital-led contracts | by crew tier | by crew tier | 50% (was 100%) |

Named champions keep 65/20/15.

### Random Unique odds · December 8, 2026

Future random gear rolls use half their prior Unique chance, with the difference assigned to Rare. Ordinary mission drops use 65% Regular, 30% Rare and 5% Unique. Mixed generated rewards use 55%, 40% and 5%. Named champion prizes use 60%, 32.5% and 7.5%. Boarding crew Unique chances are 0%, 0.5%, 1.5%, 3% and 5% from Green through Champion. Rank-scaled contracts use the same crew odds and retain their separate equipment award chance. Guaranteed story rewards, fixed vendor stock, equipment already earned and rewards already locked in retain their existing terms.

### Any outfitter buys any sellable outfit · November 28, 2026
Owner decision. "No base-price quote" must never block a sale.
- **Value:** an outfit is worth its catalog price. Without one, it is worth the regular price of the same outfit type. Without that, a fallback by slot size applies.
- **Rarity:** Rare keeps +15% per extra boost; Unique is worth 3x the regular value.
- **Sale price:** the existing resale fraction of the value, never more than the pilot paid for it.
- **Where:** every outfitter buys every outfit, whatever that port stocks. Fitted, bound or protected gear and certificates stay unsellable.
- **Enforced by a test:** every outfit must have a sale price above zero at every outfitter port.

### Contract rewards in co-op: item to the top scorer, credits to everyone present · November 28, 2026

Owner decision for generated contracts (the Contracts terminal), after playtesters saw a pilot who did little roll a better item:
- **Gear:** a contract's gear item goes to one pilot only, the top scorer. A tie goes to the pilot who accepted the contract. Nobody else rolls an item. Solo play is unchanged.
- **Credits:** every pilot in the system where the contract completes gets the credits (the presence rule, with its 60 s grace).
- **Score**, per objective type, so every contract type is covered:

| What the pilot did | Points |
|---|---|
| Damage to the contract's marked ships | 1 per point of damage |
| Destroying or disabling a marked ship | +100 to the pilot whose hit did it |
| Completing a deliver, pickup, dock or scan step | +200 to the pilot who did it |
| Escorting | 1 per second within 2.5 km of the ward while it is under way |

- **New objective types:** a new objective type must declare its scoring rule; a test enforces it.
- **Result screen:** it shows the scores and who got the item.
- **Saves:** existing saves and runs in progress keep their stored claims.

### Asteroids: none in hyperspace; giant asteroids as cover · November 28, 2026

Owner decision:
- **No asteroids in hyperspace, ever.**
- **Giant asteroids in normal space.** A new class of giant asteroid gives cover in ship combat:
  - **Size and toughness:** 7.5x the size of the largest existing asteroid (owner 2026-11-28: first build at 5x, then 50% bigger), 4x its health, reusing the existing textures.
  - **Breaking up:** when destroyed it breaks into the existing smaller asteroids, and those can be destroyed for minerals as usual.
  - **Placement (revised 2026-11-28):** giants are generated, not hand-placed. A small fraction (`GIANT_FRACTION`, 0.04% of occupied belt slots, about 25 per system) of ordinary belt spawns becomes a giant, decided from the slot's own seed, and only on orbits at least 1 km outside where asteroids start (2.8 km from the centre). A giant rides its ring like any rock, and never crosses the dock and gate lane, the planet, port, gate or signal sites, the contract fight area or the sighting point at any moment of its orbit. A player in the belt usually has one within the 12 km view.
  - **Purpose:** protection in space battles. They block shots and line of sight like any solid body.

### Scanner ships hunt, mission blocks are explained · November 28, 2026

Owner feedback while playing *Chrysalis*:
- **Scanners hunt.** An inspection cutter or other scanner ship must not sit at its post while the pilot routes around it. Once the pilot is in the same area (about 2.5-3 km), it follows and tries to scan them. It flies slower than the pilot, so evasion stays possible through a wide route, speed and keeping moving. Today it only reacts within 2.5x its scan ring (about 1 km) and gives up after 40 s. The pursuit tests encode the old feel and need to be rewritten to the new rule, not just loosened.
- **Blocks are explained.** When an objective is done but the next step cannot start (for example a full hold, so a mission cargo cannot be handed over), the Journal and the objective line show the reason and the fix ("Cargo hold full: free 1 hold unit to take Rusk's record"). A brief that hands cargo names the hold space it needs before the pilot flies out.

### Co-op rewards need presence · November 28, 2026

Owner decision: a co-op pilot earns a mission's rewards (credits, gear, reputation, pull) only if they are in the system where the result is achieved, when it is achieved. Today every connected pilot gets a reward slot wherever they are.
- **Coordinator's detailing (KISS):** the result system is where the final objective completes (for a delivery or a dock finish, the system of that port).
- A member who was in that system during the last 60 s also counts. This covers a pilot destroyed in the final fight, or one who jumped out just before the end.
- Absent pilots get no rewards and a one-line reason ("You weren't in Selari Crossing when the job was done"). **Owner 2026-11-28 (later):** the result does not open the full-screen card for an absent pilot (it paused their flight); it goes to their Journal history only.
- **Collection:** a dock finish still needs the present pilot to dock to collect.
- **Saves:** existing frozen claims keep paying as stored.

### Disable window 20% · November 28, 2026

Owner decision (same day): the boarding range grows 50%, from 100 m to 150 m from the hull (`BOARDING_RADIUS`); the speed limit stays 12 m/s.

Owner decision: a ship counts as disabled at 20% hull or lower (was 10%), everywhere: boarding prizes, disable objectives and missions such as *Ship of Tears*. A wider window lets a pilot disable a ship without blowing it apart. This replaces the 10% figure wherever this spec still states it.

### Navy hostility: self-defence, no saved grudges, visible reasons · November 28, 2026
Owner decision after a playtest. Apollo was attacked repeatedly by Narn fleets.
- **Self-defence does not count:** hitting a ship that is already attacking you does not mark you as having "recently attacked" its navy.
- **Not saved:** the recent-attack memory (`attackedFactions`) and the contract side are cleared on load.
- **Visible reason:** when a navy turns hostile, the combat alert says why, for example "Narn Regime hostile: you're working for the Centauri".
- **Star chart:** each system shows how its navy treats you. The outline is green for friendly, blue for neutral and red for hostile.

### Systems: several bodies and a configured star each · December 5, 2026
Owner decision for season 4 and onward:
- **Several bodies per system:** a system can hold more than one planet or moon, each a real location (collision, orbital protection, navigation, encounter placement, strikes). Sol has at least Earth, Luna and Mars. Every other system keeps its current planet where it is today, so existing ports, missions and saves are unchanged.
- **Where bodies sit (owner 2026-12-15):** the real-space radius is 30 km. Moons stay within 12 km of their parent. Luna and Procyon II-a moved 30% farther from their primaries. Centauri Prime's moon anchors the shadow encounter and stays fixed. Outer planets move out proportionally, with Mars centred 27 km from Sol's origin. Their entire orbital clearance must fit inside the boundary. Primary planets, gates and stations stay put.
- **Canon bodies only, and not everywhere (owner 2026-12-05):** canon systems show only the bodies canon gives them. The Epsilon system (Babylon 5) has one planet, Epsilon III. Sol keeps Earth, Luna and Mars. Canon homeworlds (Centauri Prime, Narn, Minbar and the rest) get no invented moons or planets. One exception: Centauri Prime gets a moon for the chapter 5 finale backdrop (owner 2026-12-05: "Centauri moon- that's fine"). A system *can* have several bodies, but most should not: extra bodies are the exception, for a few non-canon systems where they add something.
- **Gates face away from planets (owner 2026-12-05):** each gate has its own facing, so its axis clears every body in the system, at least 45° from a body's centre and 30° from its edge. Ships entering or leaving never fly straight at a planet. Gates are repositioned, not rotated in place: each sits out from the system centre with its axis pointing outward, away from the centre and clear of the planets. Planets do not move. The station no longer has to sit on the gate's axis. The inner axis, out past the staging point, also clears every station and port by its radius plus a margin, so traffic never flies through a station on the way to or from the gate. **Landmark-relative mission points (owner 2026-12-05):** every mission position is written as `landmarkPoint(systemId, landmark, {along, across, up})` against the landmark it is about: `gate` (the gate frame; along runs down the axis, negative inside), a port id or `port` (along runs on the station-to-gate lane) or `planet` (from the surface toward the centre); encounter sites stay on `missionEncounter`. `mission-landmarks.test.mjs` refuses absolute coordinates in mission files. **Gate-relative mission points (owner 2026-12-05):** missions author every point near a gate relative to that gate (gate frame helpers), never as absolute coordinates, so they follow any gate move; a content test refuses absolute points near a gate. Saves migrate ships parked near the old gate and the stored mission snapshots of runs in progress.
- **One way to draw a planet (owner 2026-12-05):** every body uses the same planet renderer as the system's main planet: terrain textures, relief, gloss, atmosphere where it has one, and the same lighting. There is no second, simpler drawer. Painted stripes are not allowed on any planet: the last one, Vega IV, became an ice world (owner 2026-12-19).
- **A star in every system:** each system has its own configured star: spectral class, temperature (which sets its colour and the key light) and size, chosen from the real star where the system has one (Sol G2V, Epsilon Eridani K2V, Vega A0V, Proxima M5.5V, Tau Ceti G8V and so on) and plausibly for fictional systems. No two systems should look the same.

### Faction standing in flight and at port · December 13, 2026

The captain's existing public standing drives patrols, prices, port access and chart information. The authority on duty matters in occupied territory. Personal standing stays separate from a warrant, a recent attack, temporary mission orders and patron pull.

**Dealer access**

Participating dealers use the captain’s standing with their supplier. Friendly captains (+15) gain additional sources of regular equipment. Trusted captains (+40) gain access to advanced faction stock and selected pre-fitted ships. Allies (+75) gain access to elite stock and the Minbari and Ranger packages. Hull licences, pilot qualifications, commissions and supply limits still apply. Losing standing affects future purchases and leaves purchased equipment in place.

At a local dealer, daily rare consignments roll once at 2% for suspicious, 5% for neutral and 10% for friendly pilots. Trusted pilots get two chances at 20% each, allies two at 35% each and captains at +90 two at 50% each. Hostile pilots lose rare offers and access to most specialist equipment. The underlying physical lots are shared across pilots and refresh at midnight UTC. Visited public ports report dealer offers on the star chart.

At +90 with a supplier at its home dealer, the second slot becomes a choice of one available faction Rare. The first roll retains local odds. Each port shares its second slot across all captains and suppliers, including both suppliers at Minbar. Purchasing either a regular second-slot item or a requisition closes the slot until midnight UTC. Mission supply limits and embargoes still apply.

The shipyard discounts the included equipment by 20%. Existing exchange terms apply to the hull.

**Patrols and access**

- At +15, friendly authorities share coarse patrol and raider reports for known systems. At +40, available patrols can defend the pilot against outlaw attacks. Wartime opponents also treat that pilot as aligned with their enemy. At +75, an available patrol can escort the pilot for 30 seconds and a second ship can help in a fight.
- At −15, patrols can shadow the pilot. At −30, expect interception. At −60 or lower, station patrols pursue farther and the controlling navy can deny docking. The chart flags affected destinations and offers detours around hostile intermediate exits where possible.
- A pilot can hail a port and negotiate from anywhere in its system. Only landing requires proximity and low speed. Each offer needs a separate decision. The opening offer is 100 credits at 50% odds, then 200 at 75%, then 400 guaranteed. Only an accepted offer costs credits, and it buys one landing at that port. It never clears standing or a legal restriction. Keep Babylon 5 and required story landings accessible.
- Success on a wartime strike costs three points with the opposing navy. Each Babylon 5 contract rotation provides a local survey to repair the pilot's lowest eligible standing by up to ten points toward neutral. Pilots in a group settle individually.
- Participating dealers offer additional equipment at +40 subject to existing restrictions. Civilian repair charges at participating ports rise 10% at −15, fall 10% at +15 and fall 20% at +40. Hull purchases use the exchange quote even when parked.
- A resolved delivery, security job or contested escort or defence can change local prices or patrol activity for three contract cycles. The chart shows the next expiry, and the receipt records changes when a standing threshold is crossed.

### Getting out of a navy's bad books · December 4, 2026
Owner decision after a playtest. A pilot in Vega who had fired on Earth Alliance ships could not leave: each Earth wave through the gate attacked on sight, even after the station warrant was paid.
- **Self-defence holds for the whole fight:** hits on a navy ship that attacked you never renew the "recently attacked" mark, even after that ship's alert timer runs out mid-chase.
- **Paying the fine clears the mark:** paying a local warrant also clears the recent-attack mark for the navy that owns the system.
- **They stand down:** navy ships that attacked you only because of the mark break off once it expires and you have stopped firing for a few seconds. They do not chase you around the system.
- **Earn standing back in the field:** destroying a raider or pirate in a system a navy owns raises your standing with that navy by 1, up to 5 a day per navy. The kill notice shows the change, and the star chart's hostile reason says how to recover (fight raiders in their space or take their contracts).
- **No amnesty desk:** contracts are not gated by standing (+1 per success), so low standing can always be worked off. Revisit only if deep holes feel hopeless in play.

### Mission side: the faction you fly for is friendly and helps · November 28, 2026
Owner decision. In *The Coming of Shadows*, the Narn fleet attacked the pilot escorting a Narn relief transport.
- **The mission's side is friendly:** while you fly a story mission for a faction (from its contact and the standing it pays), that faction's navy is never hostile to you in the mission's systems. Stray hits are forgiven, and other contracts' sides don't count.
- **The side helps:** navy ships of that side nearby attack the mission's hostile ships.
- **Tolerance everywhere (one rule for every "you attacked us" reaction):** navy hostility, civilian reactions, local heat and warrants all use the same check.
  - Hits on a faction's ships add up as a share of each ship's total health, decaying over about 30 s.
  - Only past 25% of one ship, or a disable or kill, does the faction react.
  - Self-defence never counts: neither the ship attacking you nor the ships attacking what you escort.
  - The mission's side forgives everything.
  - The meter is never saved.
- **No per-mission patches:** the mission side is derived for every story mission from its contact and the standing it pays. A mission where that is ambiguous is reported, not hand-set.
- **The navy can hold back (owner 2026-12-11):** a mission may opt in to its side’s navy staying out of the fight (still friendly and forgiving), when the fight must be the pilot’s: a general mission option, first used by the chapter 3 Ranger missions (the route "officially doesn’t exist"). Without it, the side helps as above.

### Narn blockade response and local fleet defence · December 8, 2026

When the occupation customs ship completes a scan of undeclared relief cargo or comes under attack during the blockade run, it engages the responsible pilot and calls Centauri military traffic in Narn on the open channel. A confirmed scan still costs the shipment. The local alert covers the current system, and responders engage as they acquire the pilot on their sensors. The scanner can fight through the confiscation scene.

A navy ship that takes deliberate fire can defend itself and call nearby ships of its own navy. Epsilon remains neutral for routine traffic. A provoked response does not qualify the aggressor for hostile-kill XP.

### NPC engagement: who attacks whom · November 28, 2026

Owner decision, with the coordinator's detailing.
- **NPC shields (2026-12-12).** All active shielded NPC ships recover 1% of maximum shield capacity per second after 10 seconds without damage. Shield, armor or hull damage restarts the delay. Longer suppression still applies. This works for allies and enemies across ordinary flight and missions. It never restores armor or hull or adds shields to an unshielded ship.
- **Story flight (2026-12-12).** Ambient ships can engage a pilot during normal mission flight under the usual faction and local safety rules. Protect pilots during a live in-flight comms decision and resume normal targeting when it closes. Keep staged ships protected from unrelated combat. Friendly defenders of a mission ship also carry the green escort marker when they have no other role.
- **Hostile warships attack on sight.** Pirates, raiders and any navy hostile to the pilot attack a visible pilot within sensor range (about 3-4 km, or 1.5 x their longest weapon range). They close to weapon range and make attack runs.
- **Factions at war fight each other first.** A warship of a faction at war picks targets among the enemy faction's ships: warships, escorts and convoys. It weighs threat, distance and mission value, not "the player first".
- **The pilot is a target of a warring navy only when the pilot is on the other side:**
  - the pilot attacked that navy, or one of its ships or convoys, recently;
  - the pilot is flying a contract for the enemy faction (a strike, or an escort of its convoy);
  - the pilot's standing with that navy is hostile, or with the enemy faction high enough to count as allied (thresholds tuned later).
  Otherwise the pilot is a neutral bystander and is left alone unless it interferes.
- **Neutral and friendly warships never start a fight with the pilot.** They answer attacks as today.
- These rules are general engine behaviour in `packages/sim`, used by traffic, faction fleets and mission spawns alike. The behaviour change needs a flythrough as evidence (AGENTS.md).

### NPC combat (owner 2026-11-29)

**Reported battles (owner playtest, 2026-12-18).** Fleets begin fighting when a flying pilot comes within visual range of any participating ship. A pilot approaching from the star chart should see the engagement before passing the formation. Armed navy ships on either side can respond to the battle report and pursue the opposing ships, even if their own scouts have already been destroyed. Weapons still require local sensor contact and normal firing conditions. The incident leaves bystanders, protected approaches and unrelated pilots neutral.

Owner decision after the NPC combat review (`docs/reviews/npc-combat-review-20261129.md`): a Raider contract flagship felt docile and the fight too easy for a White Star. Four engine changes, no per-mission numbers:
- **Contract hostiles use the engagement rules.** A hostile mission ship wakes when a run pilot is inside its sensor range (3.6-4 km, from its longest usable weapon) instead of the flat 2.5 km, then chases while the pilot stays within twice that range. It flies with the same mover as fleet ships (`moveAlertTraffic`): closing boost outside weapon range, attack runs for fighters, break-off for ships that flee. A hit still latches `missionEngaged`. Wards, convoys, hold-and-flee objective ships, canon invulnerable ships and attackers bound to a ward keep their scripted behaviour.
- **Combat and mission membership are separate.** An unbound mission hostile can answer damaging fire from any pilot in the system through the shared self-defense rules, even while the mission clock is paused. It can acquire the nearest eligible wing pilot on sensors. Joining the wing determines mission participation and rewards. A ship with an explicit escort target follows its authored orders and escort provocation rules.
- **Capitals and frigates hold a weapon-range stand-off** (between the weapon's full-damage and maximum range, per tactical profile) instead of orbiting at 168 m, with the bow on the pilot so missile groups keep their 30 degree arc. They back off rather than ram.
- **Heavy weapons for heavier hulls** (`content/systems/npc-loadouts.json`): T'Loth, Thentus, Vorchan, Artemis and Maximus carry a forward missile or torpedo group; Sentri and Frazi racks hold 4 rounds, the Hyperion 6. Minbari hulls stay beam-only. Single shots stay under the `npc-damage-ceiling` limit.
- **Wing roles** (`packages/sim/npc-wing.mjs`) for hostile groups of three or more: the strongest ship is the anchor (a 25 % longer stand-off), the nearest other ship presses, the rest flank from alternating sides. Roles are reassigned every tick from the living ships.
- **Groups fight together (owner decision 2026-12-19; built).** Hostile ships that fly as a group fight as a group, everywhere in the game, not per mission. When one of them spots or is hit by a pilot, at any range, the whole group responds. Scripted holds and story orders still win, and the stray-hit rule for neutral ships is unchanged.
- **Thentus shield (owner decision 2026-12-19; built).** Every Thentus frigate carries a shield as standard: 30 points, about the same as the Vorchan.
Not built: threat scaled to the pilot's ship strength, crew-tier damage, experience guard rails (review fixes 3, 5, 7).

### Gate crossings with wards (owner 2026-11-29)

Owner: "Any way for them to stage at the gate and when I jump we go through together?" Design in `docs/reviews/gate-jump-review-20261129.md`. One engine rule for every mission, with no opt-in field: an escort node followed by a `transit` effect for the same group is a gate hop (`wardGateHop` in `mission-scenarios.mjs`). Users today: the generated convoy contracts (`escortAcrossGates`) and Chapter 1 "Mind War" (the ferry Quiet Ash).
- **Hold.** The ward waits at its stop. The leg completes only when the ward has gone through, never because a pilot is within 2.5 km.
- **Jump together.** When a wing pilot's jump toward the transit's system commits from within 2.5 km of the ward, the ward starts its own run into the gate on that pilot's clock (same charge sweep and vortex, `ward-gate.mjs`), published as the departing gate activity so every client draws the vortex. Any pilot of the run may take the ward in co-op. A jump withdrawn before the vortex sends the ward back to holding. If the pilot leaves or dies, the run still completes.
- **Arrive beside the pilot.** The `transit` effect, fired when the ward's run ends, puts the ward on the lane opposite the pilot's own on the pilot's arrival clock; with no pilot in the arriving phase it appears at the authored arrival point. Ambush spawns for escort contracts are staged from the gate exit point (`gateEmergence`).
- **Pilot jumps first.** The ward is not at its stop, so nothing happens; the leg timeout applies (a "wait for me" hail is not built).

### NPC flight performance (owner 2026-11-29)

Owner decision: NPC speeds are constrained by ship type, not hard-coded for NPCs. Every NPC hull has the speed limit, acceleration and yaw/pitch limits of its own hull, from `driveCapability` at the NPC default allocation (`packages/sim/npc-performance.mjs`): hulls that are also player hulls (Sentri, Frazi, Nial, White Star, Kestrel; the Starfury and Salt Jackal map onto the Kestrel and Frazi) use the player drive data, every NPC-only hull has drive data in `content/systems/npc-hull-performance.json` in the same format (fighters near their player equivalents, frigates and cruisers about 230-290 m/s, most large capitals 120-180 m/s, Earthforce Nova 198 m/s and Omega variants 210 m/s, acceleration and turn rates falling with mass). NPC movers are kinematic but bounded: speed never passes the limit, velocity changes no faster than the rated acceleration, the nose slews at the yaw and pitch limits (no instant snap); scripted ward and convoy pacing is still capped by the hull. Balance lives in the AI control layer: behaviours request a throttle fraction of the ship's maximum (`content/systems/npc-tactics.json` `throttle`: cruise and route 0.6, closing, chase, attack run and break-off 1.0, stand-off 0.3), and the crew tier scales throttle and turn (`npc-captains.json`: green 0.8, standard 0.9, veteran and elite 1.0) and the gun cycle (veteran 0.92, elite and champion 0.85). The class `speed` values and `CLOSING_BOOST` are gone. A mission hostile that has engaged (`missionEngaged`: hit, or a pilot inside its weapon reach) keeps chasing a fleeing pilot in its system; whether it catches the pilot depends on its real speed. Also: Hyperion pulse cooldown 1.2 s, Hyperion missile magazine 12. Ward-bound attackers hold missiles and turret groups until within 1500 m of the ward, so an escorted ship survives to the attackers' 24-36 s arrival.

### Canon-matched loadouts · November 28, 2026

Owner decision: every ship, NPC and player alike, carries weaponry matched to its canon armament. Large capital ships carry several guided launchers and/or railguns (or their faction's canon equivalents) plus point defense. They must not be invincible: their outfits are balanced through cooldowns, lock times, magazines, arcs and similar limits, measured on the balance kit. The same rules apply to player ships. Loadout changes go through the balance kit's ratings and sweeps before they land.

### Balance targets (provisional) · November 28, 2026

Chosen by the coordinator when the owner approved the realistic balance kit; the owner may change any of them. Contracts at the pilot's level aim for about 75% win (owner, 2026-11-28; this replaces the earlier health-band target, see "Contract level"). Equal fighters duel for 15-25 s. Ship price follows measured strength (one rating per ship from all duels), with story ships exempt. Missiles are a finisher with few rounds, not a main weapon. Balance runs use an average player model calibrated to the owner's own play log (hit rate and lock success per weapon), with novice and skilled models either side.

### Mission role markers and customs scans · November 26, 2026

Owner decision, after two reports: on "03 · Comms down" the player failed as "detected" with no idea who was scanning or that the scanner was closing, and on "04 · The Narn evacuation list" the protected transport looked orange.

- **Roles are derived, not hand-placed.** Every mission-spawned ship carries `missionRole` (`packages/sim/mission-detection.mjs`, `missionRoles`), set at spawn and sent in the flight snapshot. A group is `protect` when an escort objective names it or a hostile spawn is bound to it with `attackGroup`; `avoid` when a smuggle objective names it as its `detectorGroup`; `target` when a destroy or disable objective names it or it is a hostile spawn nothing else claims. Precedence protect, then avoid, then target. Groups with no role (survey contacts, hail-only speakers) are unmarked.
- **Colours (one source, `apps/client/mission-roles.mjs` and `flight.css`):** protect green `#6ee79a`, avoid amber `#ffb21e`, target red `#ff4f4f`. They colour the mission marker, the lock cue, the radar blip and a per-ship bracket (on screen) or edge arrow (off screen) with a "Protect, Avoid or Target" caption. A protected ship is never drawn in the hostile salmon, whatever its flags. The plotted waypoint cue changed from amber to periwinkle `#b9c3ff` so it cannot be mistaken for avoid; the neutral mission marker stays pale green `#79f5ad`.
- **Customs scans.** Detection is no longer instant. Inside the scanner's effective range (authored `detectionRadius` times the system's `inspectionStrictness`) a scan builds over 3 s (`SCAN_SECONDS`); leaving range cancels it; only a completed scan marks the cargo detected and fails the objective. The mission view sends `active.detection` (range and distance already include the strictness multiplier, progress 0..1). The client draws a three-band ring at the real trigger range around the scanner, a readout ("scan edge 480 m", then "SCANNING 46%") and plays the alarm sample once on entering 1.5 times the range. A smuggle objective may carry `scannerLabel`; its step then reads "Avoid the marked <label>". A hail trigger `{kind:'scanWarning',group}` fires once at 1.5 times the effective range. On completion the failure notice reads "The <scanner name> completed its scan. Your cargo was identified." and the scanner hails "Scan complete. Your cargo has been identified."
- "Comms down" (campaign-orders, version 13) uses the arrival hail "All ships in and out of this area are subject to scan." (presence trigger) and the closing warning. The other four customs missions get the roles, ring, readout, warning tone and build-up from the engine but keep their authored hails.

### Hired wings and trade · December 13, 2026

The captain can prepay up to four crews in any mix from the local licensed shipyard. A paid day ends on the next completed jump hop, voluntary landing or 15 minutes of active flight, whichever happens first. A landing defers renewal until departure. Docked and offline time is free. The Trading post holds back crew pay for the trip out plus one spare day, less what is prepaid, when it suggests a load. The spare day is held, not counted as a cost. It warns before a purchase spends held pay, and still allows it (owner 2026-12-19). Hail a crew at any range to end renewal or resume before expiry. At expiry a departing crew sells its cargo automatically against local demand, with salvage proceeds for the remainder. The captain never has to visit a particular station. Destruction loses that ship's freight.

Fighters intercept hostiles while freighters stay with the captain. Comma toggles Hold Position with defensive fire and Engage. Shift+H opens the crew radio. A successful jump restores Engage. Mission freight stays aboard the captain. Combined trade value drives existing raider and ambush rolls. Observed quotes support bulk and regular loads, with payroll for both legs and landings on the fastest route. Supplies recover over time and substantial imports against a named shortage can earn standing.

### Fair escorts and a pursuing customs cutter · November 26, 2026

Owner decisions, after two reports: on "04 · The Narn evacuation list" the player flew to the escort area, killed both raiders at once and still found the relief transport disabled; and on "Comms down" the inspection cutter sat still, so avoiding the scan carried no danger.

- **Attack orders use shared combat (owner decision 2026-12-01).** A spawned or retargeted `attackGroup` orders the ship to engage the live assigned group with its fitted flight and weapon rules. The HUD Target label informs the pilot. Missions that start with the wing away from its escort can explicitly set `escortGraceSeconds` on the attacker spawn. These attackers approach while holding fire on the ward, then release after the specified grace once an enrolled flying pilot comes within 2 km of the ward. Retargeting releases staging. Test the threat with actual shots and impacts against the assigned ship before its escape, and compare a passive escort against active solo and co-op play.
- **The chart boundary applies to NPCs and pilots in real space.** The 30 km limit cancels outward drift while preserving tangential and inward motion. It keeps a disabled target within reach of a boarding pilot. Frontier risk and raid sizes retain the pre-expansion curve, capped at 20 km. Hyperspace uses its own boundaries. The HUD omits the PRO and RETRO rings and keeps slip, braking and flip steering.
- **A disabled protected ship can still be boarded and looted.** The owner likes that, so protect-role ships are not made unboardable; only the escort objective counts a disabled ward as lost.
- **Every combat mission is flown in the test sweep.** `packages/sim/mission-combat-autoplay.test.mjs` plays each mission with an escort, destroy or disable objective with a bot that flies and shoots through the real controls (`combat-bot.mjs`; heading follows the target at the ship's own turn limits, an upper bound on human aim), from where the previous objective left the pilot or from the jump gate, and requires success with the wards alive and undamaged when the escort reached them. Missions the starter Meridian cannot win with that bot are listed in the test with the reason and run as `todo`.
- **The inspection cutter chases.** An avoid-role scanner turns on the cargo carrier after the carrier has stayed inside 2.5 times its effective scan range for 4 s (`PURSUIT_NOTICE`, so a ship arriving through a gate near a cutter can turn away), flies at 195 m/s (about 82 percent of a Meridian's 238 m/s top speed) with a limited turn rate (0.9 rad/s), and keeps 150 m from the carrier. It gives up beyond 3.5 times the range or after 40 s, rests 25 s back at its post, and stops when the carrier docks or the cargo is registered or detected. The ring, the 3 s escapable scan, the tone and the authored hails are unchanged. The mission view's `detection` record carries `pursuing`; the readout shows "PURSUING YOU · scan edge … · keep moving" and the cutter says once "Vessel on that heading, heave to and stand by for inspection." Measured with a flown pilot at Riftwatch: a pilot who idles inside the range is run down and scanned; one who flies straight at the port past the cutter is caught; one who swings 700 to 1400 m wide, keeps moving and docks is chased but not scanned.

### NPC Starfury and Frazi fire rate slowed · November 26, 2026

Owner decision: the November 25 retune (26d2388) made NPC Starfury and Frazi fire too fast. The pulse cadence goes from 0.65 s to 0.85 s (Starfury) and from 0.72 s to 0.94 s (Frazi), the same proportional slowdown (about 1.3x). Per-hit damage stays at 13 and 17. The values live in `packages/sim/faction-fleet.mjs` (`furyPulse`, `fraziParticle`). Other NPC fighters were not changed by that retune (it touched only these two weapons and the raider shield) and are unchanged now.

## Scripted mission hails · November 23, 2026

Mission definitions can configure one-shot radio transmissions for a system presence or proximity to an active mission group. Deliver only to eligible online participants in the same system, without blocking flight, replaying stale messages, inventing responses or changing the underlying mission. Saved active mission snapshots remain pinned. See `docs/reviews/mission-hail-contract.md` for the exact contract, tests and limitations.

Escort ambushes may opt into a split attack. A lone attacker stays with the transport. In a larger wave, every other attacker can switch to a nearby flying mission pilot while the rest pressure the transport. The split uses actual spawned ships, preserves the transport's opening grace, and keeps the previous target when two pilots are nearly tied. The Coming of Shadows and generated convoy ambushes use this pattern. The Coming of Shadows settles at Cutter Anchorage after the relief transport's arrival at Babylon 5 is confirmed.

A boarding objective completes on the existing successful boarding result. Disabling keeps the target available to board. Evidence recovered by boarding remains valid if the ship is destroyed afterwards. In Ship of Tears the intact manifest earns 650 credits per eligible pilot before choice bonuses. A destroyed courier leads to a report at Cutter Anchorage for 325 credits per eligible pilot, with the manifest lost. Previously accepted operations keep their saved definitions.

## Bonded Storage and salvage lockers · accepted November 23, 2026

Loose outfits use independent per-hull salvage mass capacity; mounted equipment retains normal fitting limits and cargo uses existing hold units. Defaults and overrides live in `content/systems/bonded-storage.json`. Per-pilot/per-world Bonded Storage holds 500 instances with preserved identity, rolls and provenance. Any valid landing berth can provide custody; deposit costs 1 credit per newly deposited outfit, explicit and atomic, withdrawal is free and there is no rent. No automatic paid reward deposit occurs. Same-berth source-tagged trades can settle directly to custody; only newly custodied ship items charge recipients, with final net cash checked. Dealer resale is 25% base price, capped by known purchase value, excluding new free Test purchases and protected property. Full storage state is private, never part of flight snapshots. Commands use revisions and idempotent sequences; success follows durable acknowledgement, and uncertain save failures fence further mutation. Mission cargo and mounted/bound trade restrictions remain protected. Boarding offers stable item selection, physical jettison where allowed and one atomic take-all-that-fits; unclaimed goods stay aboard. See `docs/reviews/bonded-storage-contract.md` and `docs/reviews/bonded-storage-review.html` for contracts, actual checks and limits.

- **Trading from Bonded Storage in flight (owner 2026-12-05):** the shipping guild holds Bonded Storage for the captain, so a trade can offer items from it, and receive items into it, while either pilot is in flight. Pilots need not be landed at the same berth. The guild moves goods between custody accounts. Custody fees still apply: 1 cr per newly custodied ship item, paid by the recipient. Taking items out of storage onto the ship still needs a berth. Direct deposits and withdrawals in Bonded Storage itself keep their landing rule.
- **Trade screen previews (owner 2026-12-05):** the item preview card opens in the empty space beside the inventory, never over the tiles.
