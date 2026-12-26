# Maintained browser checks

Generated 2026-12-01 (code review ENG-9). These scripts drive headless Edge or render in the real client and are kept
working. Older scripts were deleted on 2026-12-25; git history has them. Build new checks on `lib/` (`edge.mjs`, `host.mjs`, `bot.mjs`); template: `dry-fire-edge.mjs`
(simple), `compact-conversation-edge.mjs` (staging host plus scene), `ammo-default-edge.mjs` (Outfitter UI).

Rules: a script is listed here if it imports `lib/`, is named by AGENTS.md or docs/reviews/mission-evaluation.md, or is
named in a code comment as the source of measured values. `maintained-selectors.test.mjs` reads this table: every
element id a listed script queries must still exist in `apps/client`. Add a row when you add a script.

| Script | Kind | Purpose |
| --- | --- | --- |
| `aim-assist-edge.mjs` | check | Headless Edge check of the sticky-reticle aim assist (retuned 2026-11-27). |
| `aim-assist-host.mjs` | host | Staging host for aim-assist-edge.mjs. |
| `ambush-staging-edge.mjs` | check | Headless Edge flythrough: an escort into epsilon. Undock, the ward at the gate, the real transit, arrival, then the raiders stage 4+ km out and close  |
| `ambush-staging-host.mjs` | host | Staging host for ambush-staging-edge.mjs (pinned Linux Node in WSL). Stages a real generated one-jump escort contract into epsilon through the real |
| `ammo-default-edge.mjs` | check | Headless Edge check: the Outfitter ammunition inspector defaults to what the pilot can afford. |
| `apotheosis-lane-host.mjs` | host | Staging host for apotheosis-lane-edge.mjs and apotheosis-tow-edge.mjs: the real 4.1, walked to the climb. |
| `apotheosis-tow-edge.mjs` | check | Headless Edge flythrough of 4.1: the looters, Night Scale on the tow line, Ventari burning behind, the gate. Filmstrips. |
| `bake-orbital-native.mjs` | tool | Rebuild orbital WebPs with the project's Edge CDP harness, no network. |
| `caravan-edge.mjs` | check | Live browser check of the Caravan freighter: shipyard card at Babylon 5, buy and board through the shipyard |
| `caravan-host.mjs` | host | Staging host for caravan-edge.mjs (Linux Node in WSL, started by startStagingHost). Real sim paths only. |
| `caravan-model-review.mjs` | render review | Isolated render of the Caravan spine freighter model (apps/client/caravan-freighter.js) for art review. |
| `cargo-mass-edge.mjs` | check | Headless Edge check: the shipyard shows the new hold sizes, and fitting Mass expansion changes the hold and the fitting numbers. |
| `chapter-host.mjs` | host | Staging host for the chapter checks (tools/validation/chapterN-edge.mjs), under Linux Node in WSL, started by startStagingHost. |
| `chapter1-edge.mjs` | check | Headless Edge chapter check, chapter 1 (mission design plan 9a): one pilot plays the whole of chapter 1 in order on a staging host, |
| `chapter2-edge.mjs` | check | Headless Edge chapter check, chapter 2 (mission design plan 9a): one pilot plays the whole of chapter 2 in order on a staging host, |
| `chapter3-edge.mjs` | check | Headless Edge chapter check, chapter 3 (mission design plan 9a): real offers, venues and scenes on a staging host. |
| `check-orbital-native.mjs` | tool | Decode actual shipped maps, measure seams and poles, and make a 1:1 pilot crop. |
| `client-soak-edge.mjs` | check | Client soak: a headless pilot loops undock -> raid arena (primary, secondary, real Anvil missiles, kills, wrecks) -> dock -> port-service tour, |
| `client-soak-host.mjs` | host | Staging host for client-soak-edge.mjs (Linux Node in WSL, started by startStagingHost). Real sim paths only; a command stages a scene, never fakes a r |
| `compact-conversation-edge.mjs` | check | Headless Edge check: compact scenes as conversations (owner 2026-11-29) on a staging host with the real content. |
| `compact-host.mjs` | host | Staging host for compact-conversation-edge.mjs. Args: <port> <staticRoot> <address> <controlDir>. |
| `compact-signatures-edge.mjs` | check | Headless Edge check of the compact exclusive signatures (Harmonic crystal core, Living sheath, Veil phase drive; item-affix-design 3.2). |
| `compact-signatures-host.mjs` | host | Staging host for compact-signatures-edge.mjs. |
| `contract-fight-flythrough-edge.mjs` | check | Headless Edge flythrough of a real Raider intercept contract at a capital level (owner 2026-11-29, NPC combat): a bot pilot undocks and flies to |
| `contract-fight-flythrough-host.mjs` | host | Staging host for contract-fight-flythrough-edge.mjs. |
| `contract-gear-edge.mjs` | check | Headless Edge: a rank 3 pilot at a Narn port in 2260 sees "possible gear" on a combat contract's reward line. |
| `contract-level-edge.mjs` | check | Headless Edge, contract level (2026-11-28): the Contracts terminal card with "Threat: ... · Level N", and the result screen "Contract level N -> N+1" |
| `contracts-terminal-edge.mjs` | check | Headless Edge, mission design plan 4b: the Contracts terminal at a Narn port in 2259 (war work against the Centauri), a contract card with |
| `contracts-terminal-host.mjs` | host | Staging host for contracts-terminal-edge.mjs. |
| `convoy-gate-edge.mjs` | check | Headless Edge: a gate-crossing convoy card (jump count, pay, main risk), the freighter at the gate after accepting it, and the centred result |
| `convoy-gate-host.mjs` | host | Staging host for convoy-gate-edge.mjs (Linux Node in WSL). Moves the pilot, sets the year, fills the hold for a supply order and |
| `crew-tier-edge.mjs` | check | Headless Edge: target a mission ship of every crew tier (green, veteran, elite, champion) and check the target card and the target label |
| `crew-tier-host.mjs` | host | Staging host for crew-tier-edge.mjs. |
| `cutter-flythrough-edge.mjs` | check | Headless Edge flythrough of the hunting customs cutter on the real ch1-chrysalis 'home' node. |
| `cutter-flythrough-host.mjs` | host | Staging host for cutter-flythrough-edge.mjs. |
| `dagkar-closing-edge.mjs` | check | Headless Edge flythrough: a hostile Dag'Kar fires its 8 missiles from standoff, then (magazine empty) closes inside its 1.1 km turret range. |
| `dagkar-closing-host.mjs` | host | Staging host for dagkar-closing-edge.mjs. |
| `departure-catch-edge.mjs` | check | Headless Edge, departure catch (plan 3.5), real missions on chapter-host.mjs: a one-answer scene (ch1-firing-line charter) is answered inside the catch and the pilot stays docked; a two-answer scene (side-elder at Cutter Anchorage) offers Open the scene and Leave, and in flight the Journal and HUD say who waits and where, and docking again brings the catch back. |
| `diag-watchdog-edge.mjs` | check | Headless Edge check: the diagnostic watchdog records a forced render stall and the host writes it to logs/diag/<save>.jsonl. |
| `dock-scene-edge.mjs` | check | Headless Edge: the docked story scene (owner 2026-12-19). Reaches real scenes on the chapter staging host and takes the pictures of the port screen: a fork with a locked answer, the answered view, an opening illustration, the longest scene, a scene without a portrait, a message, and the other tabs while a scene waits. Then checks the tab, the keys, the course, departure and the fit at four sizes. |
| `dry-fire-edge.mjs` | check | Headless Edge: empty the starter coilgun, then press K and check the dry-fire line. |
| `fleets-formations-edge.mjs` | check | Headless Edge review of fleets, formations and faction wars (docs/plans/fleets-formations-plan.md). |
| `fleets-formations-host.mjs` | host | Staging host for fleets-formations-edge.mjs. |
| `gate-crossing-edge.mjs` | check | Headless Edge flythrough: a real convoy contract. Undock, fly to the freighter and escort it to the gate with no teleport, the freighter holds at |
| `gate-crossing-host.mjs` | host | Staging host for gate-crossing-edge.mjs (pinned Linux Node in WSL). Stages a real generated one-jump escort contract through the real mission |
| `giant-asteroid-edge.mjs` | check | Giant asteroid evidence in a real client build: scale next to a ship, a fight using it as cover, its breakup, and a hyperspace view with no rock. |
| `giant-asteroid-host.mjs` | host | Staging host for giant-asteroid-edge.mjs. |
| `hud-weapons-host.mjs` | host | Staging host for the weapons HUD screenshots. |
| `hyperspace-look-edge.mjs` | check | Headless Edge: the jump look end to end. Plots a multi-hop course from the star chart and photographs every moment. |
| `item-affix-cards-edge.mjs` | check | Headless Edge check of the item boost cards (spec 19.1): builds tools/validation/item-affix-cards with the client's Vite, serves it |
| `mage-sunhawk-edge.mjs` | check | Live browser check of the techno-mage transport and the Sun-Hawk: buy each through the real shipyard buttons |
| `mage-sunhawk-host.mjs` | host | Staging host for mage-sunhawk-edge.mjs (Linux Node in WSL, started by startStagingHost). Real sim paths only. |
| `mage-sunhawk-model-review.mjs` | render review | Isolated renders of the techno-mage transport and the Drazi Sun-Hawk models for art review (copied from |
| `missile-lock-edge.mjs` | check | Headless Edge check of the missile-lock banner against missile-lock-host.mjs (staged hostile missiles locked on the pilot). |
| `missile-lock-host.mjs` | host | Staging host for missile-lock-edge.mjs. |
| `mission-boarding-cue-edge.mjs` | check | Desktop smoke test from a staged disabled courier to a real boarding order and manifest scene. |
| `mission-boarding-cue-host.mjs` | host | Staging host for mission-boarding-cue-edge.mjs (disabled courier in range). |
| `mission-reconnect-edge.mjs` | check | Chapter 2 escort: two clients, wing pilot reconnects and keeps seat and target; single 420 cr receipt on docking. |
| `mission-reconnect-host.mjs` | host | Staging host for mission-reconnect-edge.mjs (story and travel around a real two-client reconnect). |
| `mission-result-edge.mjs` | check | Headless Edge, mission design plan P3 (E7, E8, E9), real missions on chapter-host.mjs: choice facts and the answered view (ch1-firing-line report), the full result screen with credits, gear, licence, pull and remembered name (side-remembrance list, derived from its content), the server result and the Journal history card. |
| `mission-scene-edge.mjs` | check | Headless Edge, mission design plan P2 (E4, E5, E6), real missions on chapter-host.mjs: the bar walk-up card (side-kindness), the Journal lead and person offer whose opening scene is Accept (ch1-firing-line), flying to New Harbor, and the report scene opening by itself in its own tab on docking. |
| `mission-settlement-edge.mjs` | check | Chapter 3 Ship of Tears: staged at the disabled-courier boundary, flies the return legs and checks the 650 cr result. |
| `mission-settlement-host.mjs` | host | Staging host for mission-settlement-edge.mjs (Ship of Tears, only the combat boundary staged). |
| `mission-side-flythrough-edge.mjs` | check | Headless Edge flythrough of the real ch2-coming-of-shadows 'escort' node at Narn: the pilot carries the bug-report state (attackedFactions |
| `mission-side-flythrough-host.mjs` | host | Staging host for mission-side-flythrough-edge.mjs. |
| `navy-hostility-edge.mjs` | check | Headless Edge check: the star chart outlines each system by its navy's stance, and a hostile navy's combat alert says why. |
| `navy-hostility-host.mjs` | host | Staging host for navy-hostility-edge.mjs. |
| `navy-rivals-edge.mjs` | check | Headless Edge flythrough: in Kar'Desh Belt (year 2259, war on) a Narn G'Quan and a Centauri Vorchan, both ordinary traffic ships, close and trade fire |
| `navy-rivals-host.mjs` | host | Staging host for navy-rivals-edge.mjs (Linux Node in WSL, started by startStagingHost). |
| `npc-engagement-edge.mjs` | check | Headless Edge flythrough of NPC engagement on a real generated intercept contract: undock, the marked raiders close and make attack |
| `npc-engagement-host.mjs` | host | Staging host for npc-engagement-edge.mjs (Linux Node in WSL, started by startStagingHost). |
| `npc-groups-edge.mjs` | check | Headless Edge: a hostile Vorchan engages the (stationary) pilot with its forward plasma gun and four ion turrets, then an Artemis point-defence |
| `npc-groups-host.mjs` | host | Staging host for npc-groups-edge.mjs. |
| `nuclear-blast-edge.mjs` | check | Headless Edge: an Anvil missile hits a starfury with others 100, 375 and 600 m from it; frames of the blast (AFTER) or of the plain hit (BEFORE). |
| `nuclear-blast-host.mjs` | host | Staging host for nuclear-blast-edge.mjs. |
| `nuclear-launch-edge.mjs` | check | Headless Edge: real fitted player fire and an occupation-raid NPC launch of Anvil missiles. |
| `nuclear-launch-host.mjs` | host | Disposable staging host: real fitted player fire and a real occupation-raid NPC launch. |
| `nuclear-outfitter-edge.mjs` | check | Headless Edge: the Outfitter card of The Long Night (Unique Anvil launcher) shows the new name, full damage over its whole range and the blast. |
| `nuclear-outfitter-host.mjs` | host | Staging host for nuclear-outfitter-edge.mjs: puts a regular and a Unique (The Long Night) Anvil launcher into the pilot's ship locker. |
| `outfitter-installed-edge.mjs` | check | Headless Edge check: installed state is by exact item id (fitted Unique squad + loose regular squad), "Unfit and sell" works, a Test-mode item sells f |
| `outfitter-installed-host.mjs` | host | Staging host for outfitter-installed-edge.mjs. |
| `outfitter-leak-edge.mjs` | check | Outfitter leak check: a White Star pilot with a crowded locker and Bonded Storage, docked at Epsilon in Test mode. |
| `outfitter-leak-host.mjs` | host | Staging host for outfitter-leak-edge.mjs (Linux Node in WSL, started by startStagingHost). |
| `outfitter-refusal-edge.mjs` | check | Headless Edge check: a refused Bonded Storage order shows its reason under the item's action buttons. |
| `outfitter-refusal-host.mjs` | host | Staging host for outfitter-refusal-edge.mjs (Linux Node in WSL). "stock": a Unique squad is fitted and a loose squad is in the locker. |
| `outfitter-scroll-edge.mjs` | check | Outfitter dealer list in Test mode with two pilots docked at Epsilon station: does the list keep its scroll across updates, |
| `outfitter-scroll-host.mjs` | host | Staging host for outfitter-scroll-edge.mjs. Commands. |
| `outfitter-stacks-edge.mjs` | check | Headless Edge check: identical regular items stack in the Outfitter's Ship locker; Rare and Unique stay separate; Sell 1 and Sell all. |
| `outfitter-stacks-host.mjs` | host | Staging host for outfitter-stacks-edge.mjs. |
| `outfitter-swap-edge.mjs` | check | Headless Edge check: a Unique reactor is fitted and a spare reactor sits in the locker; Swap fits the spare and sends the Unique to the locker. |
| `outfitter-swap-host.mjs` | host | Staging host for outfitter-swap-edge.mjs. |
| `pilot-inventory-selection-edge.mjs` | check | Regression: the Pilot inventory must redraw a pinned loose or parked outfit. |
| `planet-site-edge.mjs` | check | Headless Edge: screenshots of planet landing sites (approach and short final) in Epsilon, New Harbor and Meridian Spur. |
| `planet-site-host.mjs` | host | Staging host for planet-site-edge.mjs. |
| `playtest-log-edge.mjs` | check | End-to-end check of the host's playtest log: a real staging host runs the real ch1-mind-war mission, a pilot undocks and flies with the |
| `playtest-log-host.mjs` | host | Staging host for playtest-log-edge.mjs. |
| `render-bench-edge.mjs` | check | Render benchmark in a real client build: a staged heavy fight (render-bench-host.mjs), pilot firing, frame stats over a fixed window. |
| `render-bench-host.mjs` | host | Staging host for render-bench-edge.mjs. |
| `render-hull-art-edge.mjs` | check | Edge (CDP) port of render-shipyard-models.mjs for one hull: writes apps/client/shipyard-art/<hull>.webp |
| `retry-step-edge.mjs` | check | Headless Edge: a failed escort leaves the run at transportLost; the scene shows "Try again from ..." beside the failure choice. |
| `retry-step-host.mjs` | host | Staging host for retry-step-edge.mjs (Linux Node in WSL). Stages a Coming of Shadows run at transportLost through the real orders. |
| `scene-presentation-edge.mjs` | check | Headless Edge, scene presentation (owner 2026-11-29): plays chapter 2 mission 2.3 on a staging host to its final scene and shoots, at |
| `scene-scoped-edge.mjs` | check | Headless Edge flythrough: the 2.3 occupation customs ship sits at Narn while the declare node is current, then leaves for the gate once the run |
| `scene-scoped-host.mjs` | host | Staging host for scene-scoped-edge.mjs (Linux Node in WSL). Starts chapter 2 mission 2.3 through the real accept and choose orders, takes the |
| `ship-display-edge.mjs` | check | Headless Edge check for the ship-display changes: low-shield alarm state, own-ship hull damage and repair, White Star lead pip, |
| `ship-display-host.mjs` | host | Staging host for ship-display-edge.mjs. |
| `signature-fx-edge.mjs` | check | Headless Edge check of the weapon Unique signature fire looks and one trait cue, through the real controls. |
| `signature-fx-host.mjs` | host | Staging host for signature-fx-edge.mjs. |
| `sound-credits-edge.mjs` | check | Headless Edge check: Settings shows the Sound credits list (3 CC-BY sounds), the recorded clips are fetched, and the |
| `sound-levels-edge.mjs` | check | Sound level measurement (A1 audit, re-run after the A4 mix pass). Headless Edge renders each game sound event |
| `strafe-edge.mjs` | check | Headless Edge check of the NPC fighter strafing loop (owner decision 2026-11-28, spec 7.3): a hostile Starfury runs in on the pilot, |
| `strafe-host.mjs` | host | Staging host for strafe-edge.mjs. |
| `target-model-edge.mjs` | check | Target card model: a staged ship nose-on, broadside and turning away, and the crew tier badges, wide and narrow, in a real client build. |
| `unique-traits-edge.mjs` | check | Headless Edge check of the Unique signature capability cues (docs/reviews/item-affix-design-20261127.md part 3.2). |
| `unique-traits-host.mjs` | host | Staging host for unique-traits-edge.mjs. |
| `vorlon-model-review.mjs` | render review | Isolated render of the Vorlon ship models (apps/client/vorlon-ships.js) for art review, after caravan-model-review.mjs. |
| `vorlon-scale-review.mjs` | render review | Scale comparison for the Vorlon planet-killer: the planet-killer, the Babylon 5 station model (at its game scale), the |
| `vorlon-ships-edge.mjs` | check | In-game check of the Vorlon ships: buy the Vorlon fighter at the real Vorlon Homeworld yard with the compact, fly it, |
| `vorlon-ships-host.mjs` | host | Staging host for vorlon-ships-edge.mjs. |
| `ward-card-edge.mjs` | check | Target card and label of an escort ward in each state, wide and narrow, in a real client build. |
| `ward-card-host.mjs` | host | Staging host for ward-card-edge.mjs (Linux Node in WSL, started by startStagingHost). Args: <port> <staticRoot> <address> <controlDir>. |
| `ward-flythrough-edge.mjs` | check | Headless Edge flythrough of the escort ward rule on the real ch1-mind-war 'depart' node (ferry Quiet Ash). |
| `ward-flythrough-host.mjs` | host | Staging host for ward-flythrough-edge.mjs. |
| `weapon-origin-survey.mjs` | survey | Survey every hull model against its sim weapon mounts (muzzle hidden under or inside the hull?). |
| `weapon-quote-edge.mjs` | check | Headless Edge check: the Outfitter railgun card shows "Strong against hulls" and its in-world quote in italics (owner request 2026-11-27). |
| `weapon-rules-edge.mjs` | check | Headless Edge check of the 2026-11-27 weapon rules through the real controls: mixed secondaries and the 0 key, |
| `weapon-rules-host.mjs` | host | Staging host for weapon-rules-edge.mjs. |
| `weapons-balance-edge.mjs` | check | Headless Edge: (1) a Twin-grid pulse hit near maximum range does less damage than a close hit; (2) both point-defense turrets fire at |
| `weapons-balance-host.mjs` | host | Staging host for weapons-balance-edge.mjs. |
| `white-star-seams-review.mjs` | render review | Isolated render of the White Star model (apps/client/white-star.js) for art review. |

Support files (not listed above): `lib/` (harness), `hyperspace-live-lib.mjs` (used by `lib/bot.mjs` and the `hyperspace-live-*` scripts), `item-affix-cards/` (page built by item-affix-cards-edge), `weapon-origin-survey.js` and `.vite.mjs` (survey bundle), `chapter-host.mjs`, `compact-host.mjs`, `hud-weapons-host.mjs` (shared hosts).
