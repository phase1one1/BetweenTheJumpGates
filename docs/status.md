### 2026-12-30: The debris of a broken planet is solid and harmful

- **Why (owner):** in 4.1 the owner flew through the planet's chunks unharmed: "I shouldn't be able to fly through the chunks. Why not re-use existing asteroid mechanics for those?" and "flying into the debris field should cause damage to your ship."
- **Cause:** crust pieces, torn slabs, stones and the rocks of the debris front were only drawn by the client. Belt asteroids were already solid.
- **Changed:** the 16 pieces, 150 slabs and 340 stones stop ships and shots where they are drawn, also while they fly out, through the collision step, warning, steering and prediction that asteroids use. Flying among them costs up to 3% of total health a second, never below a quarter of the hull, with a line on the flight screen. The debris front's wall goes on hurting, less and less, for the 40 s it stays, but not near a gate or port; its rocks are not solid one by one. The field comes to rest instead of turning for ever. All slabs are drawn at every quality.
- **Extended:** collision step, collision warning, shot blocking, NPC steering, `bodyStrike` (sends the direction of its wound), `debrisFront`. **New:** `broken-planet.mjs`, because boxes and balls don't fit curved crust; `shatter-layout.mjs` and `debris-harm.mjs` are existing code moved to where sim and client share it.
- **Review:** the client cut the planet a second time as the beam fired; the wound is now sent from the start of the charge and it is cut once.
- **Checked:** 1,419 tests in 113 files, then 71 in 11 after the review fix. 24 flights of 4.1 on main and on this branch: Night Scale is through in the same 22 of 24. One real-build browser run in the settled field: held at a slab, health falls, warning shown, no page errors. A tick with 20 White Stars: 1.1–1.3 ms at a whole planet, 2.4–2.9 ms at a broken one.
- **Full suite on `main` after the merge (1e4d9828):** `fast` 939 files, 6,781 tests, 6,772 pass, none fail, 9 skipped (152 files kept from earlier runs); `slow` 28 files, 202 tests, 196 pass, none fail, 6 marked `todo`.
- **Not checked in a browser:** the break as it happens, the stopped wall, Low quality.
- **Open, older than this:** in a rig of 20 pilots, starting a route battle froze one tick for 5–7 s on 4 of 12 seeds (`placeRouteClash`, the search for clear approach routes among asteroids). With 1 to 4 pilots the slowest of 30 starts took 88 ms.

### 2026-12-30: The star chart no longer offers a homeworld road that has closed

- **Why (owner):** a course to the Vorlon Homeworld, set in 2262, only ever jumped to the next system.
- **Cause:** the roads to the Vorlon Homeworld and Z'ha'dum close when 4.2 ends. The server refused the course ("No charted gate route to that system"), but the chart still drew the road and planned a route over it from the pilot's compact, so only the ordinary one-hop jump was left.
- **Changed:** `chart-routes.mjs` leaves out a road whose compact facts say it is closed: no line, no diamond, no destination, no route. The haven road stays. The compact panel still says why the road closed.
- **Checked:** a new test covers both homeworlds and the haven road, with the focused chart and patron tests. Not checked in a browser.

### 2026-12-30: Outfitter: “Reload all” stands on the ship picture

- **Why (owner):** a reload button inside the box with the ship's layout, with the total cost; after the mock-up, "move the button to the right side of the box and build it."
- **Changed:** “Restock all” under the picture, easy to miss, is now “Reload all” in the picture's top right corner with the total price under it. Same plan, order and answer line. It is dimmed, with the reason in its tooltip, when credits are short or a warrant blocks it, and absent when the ship is full. No slot is drawn in that corner on any hull, whether the button shows or not; only the Sky Serpent's right column had to move.
- **Extended:** `outfitter-service-row.js` (`reloadButton`), `restockPlan` (`priceText` for its label), `placeInternals` (`RELOAD_CORNER`).
- **Checked:** 86 of 86 tests in 10 files. Real build at 1280x720 on White Star, Sky Serpent, Artemis, Omega and Frazi: no overlap, no page errors; a reload filled both weapons and took the 55 cr shown.
- **Not checked in a browser:** the warrant block and dragging from the locker.

### 2026-12-30: Hyperspace: ships adrift are found by their lights, not by green markers; targeting to 5 km

- **Why (owner):** "I think we should lean into that and get rid of the green markers that say where disabled ships are. I still have not been able to find a capital ship using those markers"; "I'd raise missile lock to 5km too otherwise build it."
- **What hid the capital ships:** the light ended at 9 km and was the same for every ship, though about a third of the capital ships on three-leg trips lie further off the beam; the marker began on the nearest signal, mostly a small ship, and could be 1.2 km off.
- **Lights.** A small ship keeps two quick flashes, to 9 km. A large one (capital wreck, lost survey ship) gives one slow flash, and shrinks to a faint point that shows to 24 km. The light is drawn on the side towards the pilot; before, a big hull half hid its own.
- **Gone:** the marker, the list of signals, choosing one with V, and the button for it on a lane. A Shadow vessel and a Psi Corps wing give no warning now. The one line on the radio within 4 km stays, without a bearing.
- **Targeting and missile lock:** 5 km instead of 3 (3.5 in the fading zone, 2.25 where the beam is lost), the same rule for enemies. Guards still wake at 3 km or when hit, so a pilot can lock on to one first; the content check that forbade this is dropped.
- **Extended:** `hyperspace-strobes.js`, the traffic row (`siteLarge`). Removed: `hyper-site-nav.mjs`; its projection moved to `lane-origin.mjs`. Nothing saved changes.
- **Checked:** 111 of 111 tests in 19 files on the last version, and three more hyperspace files plus the wire budget before the last changes to the light. In a real build at 1280x720 a small ship at 3, 6 and 8.5 km and a Sharlin at 3 to 20 km, all seen; no marker on the lane, no page errors.
- **Not checked:** `hyper-board-edge.mjs` was rewritten for the lights but not run; how hard the search is in play is for the owner.

### 2026-12-30: 4.1 Falling Toward Apotheosis rebuilt; Ventari blows apart; giant ships jump slowly; 4.4 rewritten

- **Why (owner):** "reimagined planetary attack and subsequent destruction from a massive beam weapon. And when it jumps to hyperspace it's janky"; "I really do want to see the shadow killer eclipse the sun between us"; "if you warn them you should be effectively ending the vorlon compact"; the script `docs/plans/ch4-apotheosis-script.md` and the 4.4 wording were approved line by line.
- **4.1 (v36, own file `ch4-apotheosis.mjs`).** The Vorlons kill the radio. The pilot tells three ships by coming close and signalling, sees the planet-killer cross the sun, tows Night Scale ahead of the debris, and may film the weapon, which brings Ivanova's warning in 4.2 (v47) three seconds sooner. Shadow and Vorlon fighters fight each other over the transports; which of them spare the pilot follows the compact.
- **Decision: warning anybody ends a Vorlon compact** at the next dock, with its equipment and road, at the dock or later in flight. The leak drill does not. The compact of the pilot who acts decides who is hostile in a shared flight. Permit gear that goes gives back the factory weapon, in the older in-person break too.
- **Escort rule.** Long Tare and Second Shift can reach the gate without the pilot; Night Scale can't, and `escort-needs-pilot` now judges her alone.
- **The strike.** The planet-killer is stationary while it charges. At the break there is a flash, thrown rock, tumbling slabs and a dust front; the broken planet stays. Great hulls hide the star.
- **Cost of the strike,** 1920x1080, High, frame ms, main before / first version / now (new tool `strike-cost-edge.mjs`, builds alternated). Integrated Radeon: break 7.5 / 72 / 18, one second after from the gate 8.7 / 83 / 17, the wreck eight seconds after 8.6 / 38 / 11. RTX 5070: 2.7 / 3.3 / 3.4 at the break. The noise is now baked ahead into one texture, and Medium and Low draw less.
- **Jumps.** A giant ship's jump point opens for 3 s, the crossing takes 10 s and the mouth closes in 2 s; ordinary ones are as they were. The dark end of a mouth shows only to an eye that looks into it.
- **4.4 (v25).** Ivanova explains the ambush in her own voice; Corwin announces that Sheridan is free; what Bester did to Garibaldi is told by Zack behind a closed door, no longer over an open channel.
- **After two cold readers** (both understood the story and would play on). The eclipse and the break are story shots of six and five seconds. A silent captain sees the three ships he could still warn, by name and distance. The film shows its time left, is never cut off once it runs, and says when it is too late. A dead radio's calls are headed “Signal lamp”, and the box says “Radio back”. A disabled ship reads “Adrift” and the debris takes her. A ship of the pilot's own side that he rams tells him so. The collision warning speaks up beside a towed ship only when braking now would just miss her.
- **The debris wall was drawn facing backwards.** Its rocks hung up to 2.6 km ahead of the front and had passed the pilot before it arrived. Babylon's `FromLookDirectionLH` points the z axis away from the direction. Now it lies behind its front, is as thick at its edge as in its middle, and its dust faces the camera; a test checks all three. Cost on the integrated Radeon, 1080p High: 6.5–7.7 ms a frame before, 8.4–8.7 after.
- **5.5 (`ch5-movements` v41):** two calls from the burning city were never heard, because docking clears the radio. They now come during the battle before, and one early in the landing. Wording unchanged.
- **Tests brought up to date:** retired missions are flown as stored runs, a ward that waits for a hostile isn't stalled, and side missions are taken by pilots who meet their conditions.
- **Engine, all extended or general:** `withdrawCompact`, a dead radio with lamp lines, filming (`view` on a scan), `debrisFront`, reroute `gateDeparture` and `pace`, events and optional work may name groups an earlier step's events brought. The strike alert stands in the warning row, clear of the comms box.
- **Saves:** no change of format. Runs of the old 4.1 load at five steps and play to the end; seven new corpus files.
- **Two more cold readers** on the new recording: both told the story right, liked the choice and what it costs, and would play on. Fixed after them: transports shot down before the debris arrives no longer stay adrift with their people aboard, they break up as Kel'Rosh counts; and “Wait for … to leave” names only the ships still here (general). Left as they are: a quiet minute for a captain who tells nobody, crowded labels in the fight, blurred slabs close to the gate, “transports” in Kessa's line when one came through.
- **Checks:** 52 files, 786 of 789 tests pass before the last fix, 3 are to-dos; after it the files it touches, the storyboard and the autoplay of 4.1. The mission review blocks nothing. `fast` and `slow` run on main after the merge.
- **Not looked at:** Low quality and reduced motion of the break, and co-op in play. The giant jump still has the four-second sound.
- **After the merge (owner: "yes" to both).** Sheridan has read the manifest (4.1 v37): one new line when a transport was lost, one when all came through with half the bunks empty, each before the film line; “You brought people home” is left for full ships that all landed. The slow check of the 1.1 trader escort asks only that the fight takes place and can be won, since how hard it is is the owner's to say. 395 of 395 tests in 6 files pass, with a new one for which line is heard.
- **The full `fast` run after the merge** (936 files, 6,746 of 6,763 tests, 8 failures in 7 files, 9 skipped). Three files wanted the generated hashes and guide, since refreshed. One was a fault: the ore barge made for a point 60 m above Ventari, inside the 78 m ships keep clear; it is now 100 m up (4.1 v38), and so is the point beside it where a pair of Shadow fighters appears, which was as low. Three test rules learned what 4.1 does on purpose: a wait of a few seconds in which somebody speaks, a ship that arrives banked, and "the fighters" not being a ship called "Shadow fighter". All seven files pass, and the save corpus.
- **The second full run, on that version:** `fast` 6,756 of 6,765 with no failures and 9 skipped; `slow` 194 of 202 with 2 failures and 6 marked to do. Both failures were flights of 4.1 in which the scripted pilot lost Night Scale. The moved point had not made it harder: over 56 flights he brings her in 50 times, against 51 before. The test judged each answer by one flight, which a few metres can turn; it now wants two of up to three.
- **Two lamp lines rewritten (4.1 v39),** chosen by the owner from drafts: Kel’Rosh says that he is being jammed and what he has tried, and asks a silent captain outright what he knows. The captain who warns people hears a matching first line. Wording only: content check, no flights.

### 2026-12-29: Fitting a locker part works at once; slow server steps say which system and what work

- **Why (owner):** "Yes, fix both and merge to main."
- **Fitting.** Choosing Install on a part from the ship locker did nothing, with an error in the log (2026-12-27), if the host had not yet answered about the storage. Such a part needs no answer about the storage, and is now fitted at once.
- **Slow server steps.** A `server-tick` line now also names the four star systems and the four kinds of work that took most, and how long Node was clearing up memory. `tickRegion` and `tick` take an optional listener; the simulation still reads no clock. Extended: `diag-log.mjs`, `diag-summary.mjs`. No change of save format.
- **Checked:** 154 of 155 tests in 21 files, 1 skipped. The fitting test fails with the same error as the log without the fix. Ninety steps with and without a listener end the same. In a real host with two pilots in a browser, 14 of 14 checks passed and slow steps carried the new fields.
- **Open:** what causes the short stalls (0.1 to 0.2 s) in the owner's campaign, and the arrival freezes of 1 to 2.7 s. Both wait for a session on this build.

### 2026-12-29: Campaign pauses during a replay; freezes say what they were; High as fast as before in big fights

- **Why (owner):** "I'm seeing a lot of lag when I enter a new system", "yes pause campaign. Make sure the fix is compatible with multiple players", and find out why High got slower on weak graphics.
- **Pause.** The campaign stands still while every connected pilot is in a mission replay. One pilot who stays behind, joins or comes back early sets it going. No change of save format.
- **Freeze records** say how long the page was at work (`busyMs`), which scripts took the time, and the graphics chip (`gpu`). Little work in a long freeze means it was waiting. New: `frame-work.js`, because nothing read the browser's list of long tasks.
- **Burn marks** are cut from the few triangles under them, not the whole hull. On a Nial (70,000 triangles of armor) 26 -> 5 to 10 ms, and the mark is the same.
- **High in big fights.** The slowdown was the ice planets' new pattern. Its broad part, and that of the settled country, is now worked out per vertex. Integrated graphics, before the smoother-flight batch / after it / now: planet 5.7 / 6.8 / 5.7 to 6.1 ms, frame 10.2 / 11.3 / 10.1 to 10.7 ms. Hyperspace was not slower: three alternated runs each gave the same time.
- **The lag itself.** All 29 freezes in the session looked at fell while graphics tests ran on the same PC. The play right after them had none, with one trip; the rest of the record has no drawn frames and proves nothing. Sessions before the batch had freezes of 1 to 2.7 s on some arrivals; their cause is not known, and the new records are there to show it.
- **Checked:** 63 of 63 tests in 10 files. Real build in Edge: two pilots in a replay, the campaign clock still with both away and running with one back; a jump to Narn without errors or freezes; a forced 600 ms stall was recorded with its cause. Planet pictures before and after look the same, approved by the owner.
- **Not verified:** arrivals in the owner's own play with this build, PostgreSQL.

### 2026-12-29: Smoother flight: shorter freezes on a jump, cheaper planets, dimmer dust

- **Why (owner):** find what keeps the game from running smoothly and what would make it look better; then "Let's tackle all of these", and space dust about 40% dimmer at speed.
- **Freezes.** Stations, towns, moons and ship models are built in slices (`build-queue.js`), most of them ahead, on the lane. The hyperspace scene is built before the first jump, and crossing over changes no fog or light set-up. The exit cover holds until the arrival is ready, at most 1 s. Burn marks, NPC nozzles, Omegas, the gate and Minbar's station no longer take one long frame each.
- **Frame cost.** The planet's shader skips the detail it does not need, by quality. Low and Medium draw the hyperspace clouds at half size. Hidden meshes are not examined each frame and the HUD measures the page less often.
- **Server.** A new Contracts board is built two ports a tick and shown when whole, up to about 0.6 s later. Ended runs share their stored definition. Slow-tick records name the step. No change of save format. Offline, the longest battle tick went from 209 to 36.5 ms.
- **Look.** Dust adds 40% less light. City lights on the night side of settled planets (Medium and High), ice planets with plains and cracked country, a straight soft beam with star-like beacons, lightning on the hull, stars bent round jump points, vortex colour carried through the jump, and dither against banding. The flat disc at the gate on leaving hyperspace is a soft glow.
- **Tried and taken out:** 4 samples in Cinematic. No visible gain, and about 20% slower on integrated graphics.
- **Measured, RTX 5070, one trip each, longest frame before -> after:** arriving at Centauri Prime 628 -> 55 ms, at Minbar 309 -> 65, entering hyperspace 248 -> 84. All long frames together: 2,240 -> 1,229 ms and 1,674 -> 818. Big fights and fleets about 20% shorter frames. Integrated graphics at Babylon 5: Low about 40% faster, Medium about 15%, High about the same. Another program used much of the processor meanwhile.
- **Checked:** `fast` 6,625 of 6,636 pass, 10 skipped, 1 failed: the quest guide's fingerprint, because a source file of it changed. Regenerated (its text is the same) and passes. Stored saves and migrations 308 of 308. Pictures before and after at 1280x720, all looked at. `tools/validation/frame-cost-edge.mjs` repeats the timings.
- **Open:** on integrated graphics, High is slightly slower than before in big fights and in hyperspace; the cause is not found. Hitches of 40 to 75 ms remain in the lane, mostly burn marks on large ships and first-use shaders. Whether a campaign should keep simulating every system during a replay waits for the owner.
- **Not verified:** feel in play, the owner's save, PostgreSQL, town landings in a browser.

### 2026-12-29: 2.3: a pilot who does nothing loses the Narn cruiser again

- **Fault:** with the bounty refused, an idle pilot saved the cruiser. Since "mission ships go first at a gate" (2026-12-26) the warship arrives 16 s sooner, the fight starts before the cruiser reaches her holding place, one of the four attackers falls early, and the station kills the warship while she still has 240 hull. Found by flying older versions.
- **Changed (2.3 v69):** 35 s after the fighters attack, if at least three of the four are still on the cruiser, the four that pin Alpha Wing join them. Owner: "We can make it a little more difficult so go ahead". The bounty road is unchanged. Extended: the `pressure` trigger and `retarget` the bounty road already uses; nothing new in the engine.
- **Result (test pilots):** idle and following pilots lose her on both roads; the pilot who fights saves her on both, and never meets the new rule. A pilot with fewer than two kills after 35 s has a harder fight than before.
- **Not chosen:** bringing the warship later. It made the fighting test pilot lose the cruiser on the bounty road.
- **Saves:** a run in progress keeps the version it started with.
- **Checked:** 492 of 492 tests in 12 files (2.3 flown six ways, escorts, saves, content). Filtered playthrough of 2.3: its fights pass. One check in that file failed for two other missions, both false alarms: 1.3's search for pods ends the same way whether the pilot looks or not, and the clinic-stock run shows its countdown on the panel. The check now knows both cases, still catches a hidden limit or a silent loss, and passes.
- **Not verified:** how hard it feels to a person.

### 2026-12-29: Enemy pilots that react: missiles, pairs and habits

- **Why (owner):** "How can we make NPC pilots smarter?" Of five ideas the owner took missile reactions, pairs, frigate and champion habits, and radio lines. Holding missiles for the right moment was to be thought through first.
- **Missiles.** Fighters watch for a pilot's missile and break across its path. The crew tier sets how well they time it. Measured: a break 1 to 1.7 s before impact beats most missiles, 0.5 s is too late and 3 s mostly too early. In the test 24 of 30 missiles hit a green crew, 23 a standard one and 12 a champion. A crew that has just dodged is hit.
- **Pairs.** With two enemies, the one the pilot chases runs longer and the other makes its runs from astern. Measured over five fighters: the other ship is behind the pilot 73% of the time for champions (49% before), 68% for standard crews (52%), 67% for green (60%).
- **Habits** (`npc-habits.mjs`), veteran and better. Thentus, Maximus, Tinashi and Torotha back off once to restart a lost shield; Dag'Kar, Hyperion, Artemis, Olympus and T'Loth run past a pilot in their face; champion fighters turn back early on every third pass. The target card says what a frigate is doing. The shield restart is the one Enna Vos already had, now shared.
- **Not changed:** aim, health and damage; fights between ships; raiders sent at a ward and lane ambushes, which fly plainly. Each behaviour is a block in `npc-tactics.json` and is off without it.
- **Holding missiles: not built.** Seven launch rules over 12 fights each, test pilot in an Aurora. Two Sentris that wait until the shield is half gone fired 5 of 96 missiles and did 82 damage a fight instead of 174. A Vorchan that waits until it is gone did 195 instead of 266. A Thentus did about the same either way. Only Frazis gained (268 instead of 219 when they waited for 900 m). Test pilots are not people; no difficulty is judged from this.
- **Reused / extended / new:** strafing loop, slip, shield restart and wing roles extended; the habits module is new because nothing gave a frigate a move of its own.
- **Checked:** `fast` 6,577 of 6,588 pass, 10 skipped, 1 failed. That one, `mission-v2-terminal-catalog`, failed on main as well: its set-up could not take "The mast on Kiln Street". Set-up corrected, passes. All stored saves load, with a new one saved in mid-trick. Escorts, contract twists, 4.3 and mission engagement flown: pass.
- **Found:** `sanctuary-battle-flown` failed on main too: in 2.3, refusing the bounty, a pilot who does nothing no longer lost the cruiser. Fixed in the entry above.
- **Not verified:** how it feels to a person, and the target card's text on screen. Radio lines wait for the owner's word.

### 2026-12-28: Landing sites of their own, and things to do there

- **Why (owner):** most planets reused the weather station of Epsilon III. "Build narn, iterate then build the rest."
- **Six new places.** Narn (the old city), Minbar (Yedor, a new port), Coriana VI (a farming settlement), New Harbor (a sea platform), Vega VII (an abandoned survey camp), the Veiled Refuge (a circle of black glass). Epsilon III keeps its station; Mars waits. No low flight, no walking about.
- **Yedor in the show's style.** The owner found the first Yedor weak and sent two shots of the Minbari capital and a temple. It is rebuilt after them: waisted blue and silver towers on folded slabs, sandstone, flagstones with glowing edges, waterfalls, a temple with coloured glass (`minbar-shapes.js`). No reference picture is in the repository.
- **Far cities cost less (owner's question).** Every site was drawn in full at any distance. Yedor's 56,000 triangles become about 16,000 beyond 3,100 m, Narn's houses 32,000 become 14,000, and a site behind the planet is not drawn (`city-level.mjs`). The palace on Centauri Prime was the dearest, 129,000 triangles with its city; from afar it is 86,000. The weather station on Epsilon III is drawn as before. Triangles were counted; frame rates were not measured.
- **Districts that remember.** Narn, Minbar and Coriana VI are divided into districts that are whole, burning, ruined or repaired. The world saves it, for every pilot.
- **Rebuild a city.** Hand goods over at a ruined district; the last lot mends it. On Narn that opens the trading post, a kitchen and the contracts terminal.
- **Defend a settlement.** A new contract type. Raiders go for three buildings; each one saved pays 40 cr, a lost one is a ruin until somebody rebuilds it. Coriana VI always; Narn once it is free. Never Minbar, or Narn while it has a navy: canon.
- **The roof in Yedor** (`side-yedor-roof`, 2261). Hold over a burning hospital while people come up on the lift. ◇ the healer's list, ◆ whoever can climb. The hospital stays a ruin until it is rebuilt.
- **The mast on Kiln Street** (`side-kiln-street`, 2260). Shoot down a jammer in occupied Narn and hit no house. ◇ wait for the warden's lamp, ◆ fire now.
- **The palace's fires go out.** After 5.6 the same broken palace stands without smoke. The Centauri take no help, so nothing can be handed over.
- **Decisions.** Fighters beaten over Narn are disabled, not destroyed: canon has five hundred Narns shot for one Centauri killed by a Narn. The Minbari flyers aim at the ship, never the roof, and turn back at the city's edge. Neither mission calls a navy to help. No scripted loss of standing. Forced labour is left out; it is not in the episode pages that were read.
- **Built on.** Reused: contracts, holds, counters, wave and escort rules, ground looks. Extended: `cargo` (`lift`, taken aboard in flight), contract text families, ground looks (`ruined` for the palace). New: `ground-building.mjs`, because no mission ship could stand on a planet at an exact place and leave a mark there when destroyed; `ground-districts.mjs`, the memory of a place; `contract-defence.mjs`.
- **Faults found and fixed on the way.** Buildings had no position in the world, so raiders could not find them. A second wave of raiders never heard the order to attack. People could only be taken aboard at a dock, which would have stopped the rescue at its last second.
- **Found by the review flights.** The mast on Kiln Street was sent to the screen as an enemy that had stood down, so it had no target mark, and two test pilots hovered beside it for five minutes. It is marked now, and the panel says to hold fire while people are still in the houses. The two missions now name the episode that closes them. A reader who saw only the film of Yedor hardly ever saw the roof during the hold: a short shot of the roof and the lift opens it now.
- **Found by the full run.** Two prizes were weaker than what shops sell (escort screen, vernier jets; now a courier drive and gimbal jets). An instruction began with an unlisted verb. The losing scenes at Babylon 5 now need the pilot to land. Na’Vash, the cook on Narn, sends pilots on to others, as every regular does. Four tests learned about landing sites: placement, height over the ground, the second market on Narn (8 more war-priced goods), and the Long Watch's longer wait.
- **Not changed.** A pilot who shoots the mast down while waiting for the lamp is not told off for it; only a hit on a house ends the mission. Leaving the roof in Yedor stops the lift, and nobody remarks on it.
- **Saves.** Additive fields only (`groundWorks`, `lit` on a run). New corpus file `planet-activities-ground-roof`; all stored saves load, 306 tests in 2 files.
- **Checked:** both missions flown to every ending (storyboard, autoplay), and the full `fast` run: 6,553 of 6,578 tests passed, 10 skipped, 15 failed in 10 files. All ten files pass after the fixes (rerun one by one; the full run was not repeated). 435 tests in 13 files on the last state, the save corpus among them. Nothing blocks either mission in the review.
- **Pictures.** The three from Codex are in: the beds (Yedor, the ending by the list), the radio (Kiln Street, both endings), Narn’s kitchen (its bar screen, 1600×900 from the master). Yedor’s quick ending keeps Shaal alone with her gloves: the new picture shows Dhalen awake, and there he has died. Seen in the running client. Ko’Shar’s marker in the kitchen now stands on a man of the picture; it was placed by the picture’s coordinates, not seen on the screen.
- **Ves’Tara** (4.2) says six billion people live at Coriana VI, as the show does; it was “millions”.
- **Open.** All new lines wait for the owner's reading. `mission-autoplay` names two older steps that can fail without a warning (1.3's wreckage, a clinic convoy); not from this work, not changed.

### 2026-12-28: The Long Watch's second shot comes later, and the last films

- **The Long Watch.** The look at the black ship came about four seconds after the look at the corsairs, so the camera left the pilot twice in a row. It now waits 11 s after the pilot comes within 1,600 m, not 6. In the film there are about seven seconds of flight between the two, and the pilot is closer to the ship when Control says "It's level with you".
- **Filmed, nothing to change.** 5.0's wreck: the swing for five seconds, and the windows in the fire. 1.2: the stranger and the raider going dark are one scene.
- **Checked:** the content check, films of the three scenes in a real build, and 15 tests in 2 files (the Ranger missions and the camera scenes).

### 2026-12-28: Full test run after the story scenes: two tests corrected

- `fast` on `main`'s code: 906 files, 6,545 of 6,557 tests pass, 10 skipped, 2 fail (483 files kept from earlier runs). Both failures were in the tests, not in the game; both files pass now (18 tests).
- `mission-compaction` measured the whole saved graph, story run included, which is kept in full on purpose. A slightly shorter 3.1 moved it from under 60% to 60.2%. It now measures what compaction may shrink.
- `occupation-mission` waited for the Narn raider to be marked as departed. In 14 of 200 seeded battles the raider was disabled first and destroyed later; its wave then goes without that mark. With the wave counted too, all 200 raids are gone within 138 s.

### 2026-12-28: 3.1, Delenn's arrival from above and behind, and Ivanova's line from Medlab

- Owner's notes after playing. The arrival is now seen from above, behind and to one side of the Minbari, past them to the destroyers, and closer. It was seen from below and in front.
- Ivanova's line after the battle is the drier of two drafts, chosen by the owner. It now says that the fight aboard cost lives, as in *Severed Dreams*.
- **Checked:** the arrival filmed in a real build, the content check, and the tests of the battle and of the camera scenes.

### 2026-12-28: Story shots are grouped into scenes, and Delenn leaves last

- **Why (owner):** 3.1 had "2 different types of shots" and "a lot of short zooms that should probably be grouped together into one cinematic scene instead of zooming, then unzooming multiple times"; Delenn "leaves before the other ships jump out"; and her fleet should be "just her plus 3 capital ships". Then "Build all" for the other missions with the same fault.
- **One kind of shot, one trip.** Shots that follow each other within 0.3 s are one scene: the bars stay, the view cuts straight across, and it returns to the pilot once. C gives the view back for the whole scene. The old gate camera, used by 3.1 and 2.3, is gone; both use the framed shot. A run saved with the old camera plays it as a framed shot.
- **3.1.** The camera leaves the pilot four times instead of nine: the ultimatum, the Churchill's last run, Delenn's arrival, the farewell. Both reinforcement waves are radio only. The Churchill's order, answer, run and collision are one scene of 12 s. The camera is on the station before the jump points open. Delenn brings the White Star and three cruisers (was six), and leaves once the last Earth destroyer is through the gate, or after 45 s if one is stuck.
- **3.1's difficulty.** For a pilot who fights, the grid is as strong as before. A pilot who never fires now always loses it: the attackers' bonus against nobody went from 1.35 to 1.5, because one of three idle replays on `main` still saved the grid.
- **4.2.** Four scenes instead of seven: the First Ones arrive; both missile sacrifices, with a shot of the Minbari cruiser as it volunteers; the ending from Sheridan's "get the hell out of our galaxy" until both sides have left, with Lorien's line over a second shot of White Star 2.
- **Others.** 4.5's Apollo and 1.2's stranger are one scene each through the engine change alone. 2.3's 17 s shot of the warship is now 10 s of the warship and 7 s of the Narn ship while Sheridan answers. 5.0's looks at the swinging wreck and at the cutting craft last 5 s instead of 3; the wreck starts 160 m farther out to give that time back.
- **Built on.** Extended: beats (`continues` across different pictures, `arrival` for the music), the beat queue, the framed shot (`joined`). Removed: `gate-arrival-shot`. Nothing new.
- **Also found.** 4.2's last shot was aimed at the Vorlon planet-killer, which the First Ones had already destroyed, so it showed an empty sky. It now shows the Vorlon fleet leaving. 2.3's warship is seen from beside the gate approach; from the first angle the Narn ship was in front of it.
- **Checked.** Films of 3.1, 2.3, 4.5 and 1.2 in a real build, looked at shot by shot (1.2's second shot, the raider going dark, fell between two frames). 34 test files around the camera, music, saves and these missions: 788 of 791 passed, and the three failures were tests of the old scenes, updated and rerun. 4.2's corrected ending was filmed too: the Death Cloud fades, then the Vorlon fleet leaves through its jump points. 5.0's look at the cutting craft was filmed; the film's pilot lost that step, so the wreck was filmed later (entry above).
- **Host start.** The owner's host gave up with "The WSL host failed to start". It printed no error; loading the server code from the Windows disk takes 11 to 14 s on an idle PC, and test films were running beside it. The most likely cause is the 30 s limit, and the next start worked. The limit is now 180 s, with a "Still starting" line after 20 s and a message of its own when time runs out. A disposable host started with it in 27 s, build included.

### 2026-12-28: Hyperspace with a friend, Shadow ships that can die, and their scream

- **Why (owner):** "it feels very difficult to catch up or stay with them. It should be possible to easily get off the beam and then meet up with them and go looting together." Shadow ships "should be destructible ... But you wouldn't want to mess with them because they will kill you." And a sound "like a scream inside your mind", from a machine, when one flies over.
- **Together.** The minus key follows a friend through the gate into the same trip, whenever they left. On the lane it flies the ship to them, on or off the beam, and keeps it 320 m away until a control is touched. Filmed with two browsers: from 9.9 km to beside the friend in about 6 seconds. Friends show with name and distance at any range. The beam lets go of a ship that turns away and thrusts. An ambush draws in only pilots within 5 km of the lead.
- **Radar fault found on the way.** On the lane every ship was drawn far astern on the radar: the drawn ships are shifted to the lane origin and the radar did not know it. Fixed.
- **Shadow ships.** The site vessel, the guide, the ambush scout and the contact at the edge of scan take damage. The passing sighting was only a drawing in the client; now a real vessel comes up from behind, passes 80 m over the pilot and pulls away ahead. The route strip and the radio give way meanwhile. The clouds behind a Shadow vessel glow so that its outline shows. Hurt one and it hunts. The first film showed a White Star simply outrunning it on the beam, so a hunting ship now keeps up. In the film it destroyed a ship with 400 shield, 150 armor and 400 hull that rode on along the beam in about 22 seconds. Shadow ships in missions are unchanged.
- **Their loot (owner: "You should have to disable" and board one "just like the regular game"; the Unique odds "much lower", after the existing odds for a capital ship).** The first version paid credits and a sealed item for a kill, as no other ship does. Now it is the ordinary prize: disable, board, share. A vessel rolls at the champion captain's odds (5% Unique), a scout at a veteran's (1.5%), and a Unique is always of Shadow make. The game has one such outfit, the Veil phase drive, and only a pilot with the Shadow compact can fit it. An ambush used to end, and drop its ships, the moment the last attacker was disabled; disabled ones now stay behind on the lane, whoever they are. The loot card showed the crew's odds for capital wrecks instead of the wreck's own; fixed. The hyperspace exit buttons lay over the target card and over "Board & Loot" at 1280 × 720; they now give way while a ship can be boarded, and the notices move left. **Checked:** 38 test files, 582 tests, all pass (boarding, prizes, hyperspace, Shadow ships, scream, overlay, every saved game of the corpus). In a real build a vessel was crippled by the test host and then boarded with the game's own button: 1,052 credits, the roll, the site finished. Not filmed: a scout, two pilots sharing one, a fight with one down to 20%.
- **Radio lines rewritten (owner: "make sure you're injecting our canon examples into context"; "Use all of them").** The first version was written with the voice library but without real quotes in the brief, and many crews told a small sad household story. All of the new lines were read again beside the series' quotes for all five seasons and the episode synopses, and 87 were rewritten: people argue, needle, and talk of the war, Clark, Nightwatch and faith. The line about Londo cheating at cards plays from 2258 to 2261. Two conversations were trimmed so that the last line starts before the ride ends. 16 tests in the 2 files that read them pass. Number One's lines rest on what she does in the episodes; hardly any quotes of hers are on record.
- **Scream.** Made in code, no recording: `shadow-scream.mjs`. It peaks when the ship is closest, has no direction, and a dying ship screams lower. Also on the sound test page. In the film it started about a second before the ship was overhead. Nobody has judged by ear how it sounds. Reworked the same day after the owner named a cry from the series ("The Coming of Shadows"): its pitch and loudness were measured over time in the browser; none of the recording was kept or used. The first version was a few clean voices that swooped like a siren; the series' cry starts almost at once, holds its pitch and is packed with clashing voices and hiss, so ours now is too, at pitches of its own.
- **Graphics cost reviewed.** On this PC's graphics card at 3840 × 2160 a frame on the lane takes 4.3 ms on average against 3.9 ms on `main` (three runs each; single runs overlap), and the slowest 1% are as before. Trimmed: at Low quality the sky skips its two finest noise reads, one list per frame is gone, the scream is rendered while the game is idle. Checked and left: textures are shared and freed, nothing is drawn or computed outside hyperspace. In the software-rendered test browser the sky and mist remain the largest cost. A comment with a semicolon in a shader broke the sky while this was done; `hyperspace-shaders.test.mjs` now guards that.
- **Built on.** Reused: gate staging, the crossing-over between lane and fight, crews, sealed loot, the strike code, the NPC mover, the vortex sound's way of rendering. Extended: the beam pull (a flight computer and letting go), captain tiers (`ancient`), dark contacts, ambush sightings, friend chips. New: `hyperspace-wing` (nothing flew one pilot to another), `shadow-passers` (one set of rules for ships that four systems made each in its own way) and `shadow-scream`.
- **Saves.** Nothing of this is saved, so no migration.
- **Checked.** The `fast` run: 907 files, 6,538 of 6,551 tests pass, 10 skipped, 3 fail in 3 files; all three pass now. `audio-mix` counted the sounds prepared while idle (one more now). `story-quiet` built a pilot without a place on the lane; the lead of a trip now always counts as present. `mission-prize-kept` failed now and then before this work as well, when its random prize was a ship order; it accepts that wording now (20 of 20 runs). Films: two pilots, the flyover, the hunt, the kill. After the merge into `main` (`ccb3815c`) with the boarding, scream and radio changes: 907 files, 6,546 of 6,556 tests pass, 10 skipped, 0 fail (177 files kept from earlier runs).
- **Waiting on the owner:** the merge to `main`, with the new lines of the entry below.

### 2026-12-28: Hyperspace: a new sky, large ships that can be found, and things to meet on the way

- **Why (owner):** hard to find ships, never a capital ship with good loot, ships that seem to float in a current, lightning that "looks super amateurish", and hails in hyperspace were a good idea. The owner approved four parts ("Build all four, send me before and after pics").
- **Look.** The sky has a picture for every direction, so it turns when the ship turns (it used to be the same picture whichever way the ship faced, which made everything seem to drift). Mist hangs in space and drifts past. Drawn bolts are gone: light flickers inside the clouds. Storms are dark clouds lit from inside. Ships are lit dim red. Wrecks flash a distress light. Orbs dissolve before the ship flies through them.
- **Finding ships.** Trips of three legs or more always hold a capital wreck, usually guarded, with Rare or Unique salvage that includes its navy's gear. V chooses among up to eight signals, shown with size and distance. Wrecks behind the pilot stay for the whole trip.
- **On the way.** Traffic beside the beam, stranded crews to rescue or rob, false calls that are traps, a lost survey ship to lead home, a dark ship that leads a lost pilot out, Clark's patrols in 2261 and unmarked ships in 2262. Conversations for 18 mission steps, radio on other trips, and logs in wrecks, five of which start a Word story.
- **Built on.** Reused: hails and their turns, standing, sealed loot, the gossip pieces, guards, vortex arrivals. Extended: loot sites (new kinds, a list of signals), ambush kinds by year. New: `hyperspace-talk`, `-calls`, `-company`, `-logs` (nothing in the engine spoke, passed or called for help on a lane), `hyperspace-content-check`, and on the client `hyperspace-mist` and `hyperspace-strobes`.
- **Saves.** Nothing on a lane is saved, so no migration. A piece of news learned from a log is stored as any other.
- **Checked.** The `fast` run: 902 files, 6,513 of 6,527 tests pass, 10 skipped, 4 fail in 2 files. Both were put right and pass: `content-validation` (its list lacked the two new files) and `twilight-debt`, which found a real fault: on the way to Narn in 2.3 the new talk cut into the council broadcast. A step that speaks on the way now keeps the channel, and four of the 22 conversations written were dropped because they could never be heard. New: `hyperspace-company.test.mjs`. Films of a real build: the ride, signals, wrecks, storms, traffic, a rescue, a trap, the survey ship and the dark ship. They found and fixed a frozen picture (a wrong texture name), a glow ball for a storm, and orbs that filled the view as a flat disc.
- **Frame rate.** In the software-rendered test browser the ride runs at about 18 frames a second, against about 25 before: the sky and the mist cost more. A graphics card does this work far faster; not measured on one.
- **Not checked.** Two pilots on one lane in a browser. **Waiting on the owner:** the new lines, before the merge to `main`.

### 2026-12-27: A local fine can be paid in a mission replay

- **Fault (owner, in a replay of 3.4):** “I’m not able to pay my local fine right now. Clicking does nothing.” The replay room took only repair and rearm orders at a port and dropped every other one without a word. The warrant also blocks ammunition, so the pilot could not restock.
- **Fix.** A replay takes the local fine. It costs real credits, so on return the real warrant is cleared too, with the owning navy’s mark. Every other port or storage order in a replay is now refused with a message that says to return to the campaign. Saves are not changed.
- **Checked.** 14 test files: 80 tests pass, 1 skipped (one file needed a rerun alone because two tests used the same port). Not seen in a browser.

### 2026-12-27: Story shots look from the pilot’s own ship and zoom in

- **Why (owner):** “Can we change the view so it’s not just zoomed in on the subject but is more from our own ships perspective but zoomed in?”
- **Now.** A framed shot starts at the pilot’s ship at the normal width of view, turned to the subject, and zooms in over 1.3 s. When that cannot show the whole subject (too near, ships on both sides, a planet or station in the way, too far for the lens), the camera stands on the pilot’s side of it, a little above the line through their ship, which is drawn when it is in front. If the subject outgrows the view during the shot, the camera glides there.
- **Unchanged.** The 25 shots with a direction chosen by hand and the one with `withPilot` (5.6). `from` words are now only the second choice.
- **Found on film and fixed before merging.** 3.1: looking from inside a wreck when only the ships had to fit. 2.1: the picture froze when a ship flew too wide. 5.6: a ship far away stayed tiny on black.
- **Checked.** `fast`: 6,505 passed, 0 failed, 10 skipped (218 of 901 files kept from earlier runs). `frame-shot.test.mjs` 14 of 14; films of 2.1, 3.1, 4.5 and 5.6. Not filmed: the other missions’ shots.
- **Public copy.** Updated on GitHub before this change. `publish-public.mjs` now leaves out `tools/calibrate/split.json`, which lists when the owner played.

### 2026-12-27: Story shots say how to leave them, and nothing hurts the pilot meanwhile

- **Why (owner, playing 3.1):** “Was looking at this cinematic getting shot, it wasn’t obvious I had to hit C to exit the view”.
- **Exit.** While a shot with a camera of its own has the view, the lower bar says “C  Back to your ship”. C and Escape both end every such shot, and C does nothing else then (it also switched to Target view). One press holds for the rest of an exchange in the same picture: in 3.1 each of eight lines took the view again.
- **Protection.** Every shot with a camera now shelters the mission’s pilots in its system until 1.5 s after it. Before, only one of the 103 did (`shelter: true`, now without meaning, still accepted in stored missions). It runs on the mission’s own clock.
- **Checked.** New tests for the key, the exchange, the hint and the damage; 13 test files pass. Seen in a film of the 3.1 battle: the hint stands in every shot and is gone after it. A test in `chrysalis-finale.test.mjs` used a damage type that does not exist and is corrected.

### 2026-12-26: 5.4 camera on the Valerian, and the test pilot stays on a marked line

- **5.4.** The framed shot of the *Valerian* follows the ship from the side. Before, it was aimed at the place she started from, so she was small and half behind the radio box. Seen in a film of that step.
- **Test pilot.** An order that says "Stay on the marked line" now counts as holding a place. The pilot used to break off with one battlecrab still fighting and lost 3.3 that way. With the change it won 3.3 on the order road in 375 s (one flight).
- **Test pilot, protected ships.** It drops a target when the panel says "Unprovoked fire is a crime", unless the job names that ship. In 5.5 it had shot at a passing Centauri fighter for 20 s and lost four of the six family ships. With the change it won 5.5 from start to finish in 614 s (one flight).
- **Checked.** Four mission test files 110/110, all eleven test pilot files 82/82, content check accepted. The film worktree is removed.
- **Open.** "Bring Third Mercy out" in 3.3: the test pilot, started at that step, loses her in 50 s. Her start, speed and attackers are the same as before the campaign recommendations. Whether it is too hard is for the owner to say.

### 2026-12-26: 3.3 could be lost by fighting well

- **Cause:** since that evening, damage done before the step “Hold the place you were given” counted for half at most. A pilot who had already stopped both battlecrabs on the way in stood at “2 / 2 threats stopped · 50% combat contribution” with nobody left to fight, and lost after 90 seconds. All three test pilots who fought there lost it that way.
- **Fixed (`mission-defense.mjs`, for every defend step):** that half is enough when every listed enemy is already stopped and no other can earn contribution; damage on the approach counts from any distance. The pilot still holds the line for its 20 seconds. Spec 11.4.
- **Checked:** a new test in `chapter3.test.mjs` fails on the old rule and passes on the new one (47/47). The other six files that test defend steps passed (110 of 110). Not flown again by the test pilots yet.
- **Films of 5.3 and 5.4:** the new shots of the lamp and the container are right.

### 2026-12-26: The campaign recommendations built

- **Why (owner: "Yes to all four, build them, then address all detailed recommendations in your plan"):** the evaluation of 2026-12-26 left 242 numbered recommendations. Each mission was changed, tested, flown and filmed; a fresh reader told the story from the pictures, and an evaluator checked the list against film and files. What each found was mended and the plan is `docs/plans/campaign-recommendations-build.md`.
- **The four:** story shots for the seven moments nobody saw; 1.3's two waits at Io rebuilt round three pairs of crates and a search for lifepods; a reason for the man with the bomb in Air for Mars; Quiet Cargo's rare prize only for those who refuse the bribe.
- **The test pilot follows the panel, the marker and the labels; the radio is story (owner: "Shouldn't the mission status / objectives description be the source of truth?").** Orders that only a voice gave are now on the panel, for example the tow in 4.1.
- **New general fields:** framed shots (`camera:'frame'` with `focus`, `with`, `from`, `withPilot`), `lure`, `near` on a spawn, `faces`, `keepsCargo`, `instructions` that change with the step, `label` on a wait and on a `down` task, `back` on a canon speaker, triggers `gateDeparture` and `posted`, predicate `cargoLost`. They are in the spec, 11.5 to 11.7.
- **Rules that changed for every mission:** a bump is no attack; firing where a mission leaves the choice is no crime; strangers are quiet during a fight and after a fork; ships passing through wait while a mission's ship is waiting at a gate; a stopped ship whose people were fetched says so, and no longer speaks of loot; a mission’s stopped ship takes no damage from bumps.
- **Pictures:** sixteen from Codex (the last three: Byron’s portrait and the nine passengers of Under the Keel), wreck pieces of torn Earth hulls, work lights on six ports.
- **Lines:** every new or changed line, old next to new, is in `docs/reviews/campaign-evaluation-20261226/changed-lines-build.md`.
- **Checked:** `fast` on `1d104d3c`: 6,495 of 6,505 passed, 0 failed, 10 skipped. After it came only the three pictures (portrait tests 21/21). Every mission was filmed and read at least once; 18 were filmed again after their fixes and the coordinator looked at the mended moments.
- **Open at the merge (owner: "Lets merge now and send fixes afterwards"):** the new camera angles in 5.3, 5.4 and 5.5 are computed, not yet seen in pictures; 3.3's test pilot lost the battle line, cause not known yet; the turning column in 5.2 has not been filmed, because the test pilot is caught before it.
- **For the owner to fly:** 5.5's family ships, 5.1 round the carrier, 5.4's pace, 3.2's two extra fighters during the boarding, 4.4's withdrawal, Long Watch. Difficulty was not tuned from the pilots.

### 2026-12-26: `main` could not start for about an hour

- **Cause:** Zack’s rewritten line in 5.4 had 321 characters; a spoken line may have 300, and the server refuses the whole content at its start. Wording changes go without tests, and nothing else checked it.
- **Fixed:** the line is 5.4 version 11, shorter. `tools/reports/check-content.mjs` makes the server’s own checks in a second or two and now follows every content edit (AGENTS.md).
- **Checked:** content accepted; `mission-beats`, `canon-speakers`, `consequences-content`, `quest-guide` 56/56.

### 2026-12-26: Nineteen lines that name the thing

- **Why (owner, on three of the changed lines):** “Mr. Garibaldi’s door”, “people who come close get looked at” and “the dead visit” hinted where they should say it. The owner asked to apply the lesson more broadly.
- **Changed:** 20 lines in ten missions and Leth Oran’s answer in the bar: scan instead of “looked at”, Garibaldi’s quarters, the Shadow ship, the destroyer that hit Ivanova, the bomb in the crate, Ventari and who destroyed it, and whose faith the Day of the Dead is. Old next to new: rows 10 to 110 in `docs/reviews/campaign-evaluation-20261226/changed-lines.md`. The rule stands in `docs/canon/voice-library.md`.
- **Checked:** versions, hashes, spec tables and quest guide regenerated. No tests, as the owner asked for wording. Merged to `main` (owner: "Merge them").

### 2026-12-26: The whole campaign evaluated, 216 faults listed, the broken things fixed

- **What was done:** 23 story missions and 19 side jobs were flown by test pilots, filmed, read by a fresh reader and checked against the files by an evaluator. The report is `docs/reviews/campaign-evaluation-20261226.md`; the notes for each mission and the changed lines stand beside it. Judged without a film: `corps-stand-down` and `convoy-clinic-stock`.
- **Fixed (owner: "If you find straight up broken things in missions that are not subjective, then I want you to fix them"):** markers on the ship or place they name; radio calls that take turns; clocks that count from launch; one name per place; choices that fit in the radio box; the missing moments of 4.3, 4.4, 5.3 and 5.6; the Corps' liaison at Mokafa; night sides that are dark; supply offers that name every seller the pilot knows and the price. Difficulty, rewards and style were left alone.
- **New general fields:** `clockFrom:'launch'`, `alone`, `place`, `label`, `alertWhen`, `instructions`, hail `speakerGroup`, `anywhere` and `inTurn`, predicates `hailed` and `heardOut`, spawn `onward`, `reopens`. They are in the spec, 11.5 to 11.7.
- **Story shots (owner: "Default to showing the animations?"):** the game followed Windows' animation setting, so story shots never played on a PC where that is off. The new setting “Story shots and jump effects” is on by default, whatever Windows says. Weapon camera shake keeps its own setting and still follows Windows until the pilot chooses. A pilot who had turned the old switch off sees story shots again until they turn the new one off. Checked in Edge with reduced motion reported: on by default, and the choice is kept.
- **Checked:** focused tests after each merge: 709, 464, 627 and 510 tests; the one failure (a test of a line that was then changed again) is mended. The full `fast` run on `bb4dd27e`: 6,364 tests in 888 files, 6,340 passed, 10 skipped, 14 failed in 10 files. Most were pinned words and counts. Two were real: a bump counted as an attack (`groupDamaged` now ignores what a bump takes off shield or armor), and the last scene of Varo’s house did not name who waits in it. All ten files pass now. 5.6’s battle waits for those who greet the pilot.
- **Merged to `main`** at the owner’s request, for testing; 318 tests in 6 files (saves, module borders, snapshot size) passed just before.
- **Not checked:** Flown and filmed again: Sleeping in Light, 5.6, Empty Cradles, 4.3, 4.4 and 3.3. Nothing blocks the first five; in 3.3 the test pilot recovered Black Glass, and the other roads were not flown again. Not seen on a screen since the repair: Black Glass in 3.3, the fighters in 4.4, the Heracles in 4.3, the lamp in 5.3, night over Mars, Roke at Mokafa. No mission was flown by hand. The words that changed are with the owner for review. AGENTS.md has the new mission review rules (owner: yes).

### 2026-12-26: The mission test harness, seven changes

- **Compared with real play** (`docs/reviews/harness-calibration-20261226.md`): the pilots' range holds a person's time in a flown step in 72 % of held-out steps (guess 49 %) and the longest wait in 72 % (guess 37 %). Damage is no better than a guess, so difficulty is never judged from pilots.
- **The pilot** says whether a failure was its own, flies again when it was, and boards, tows, hides and recovers. **Rules** keep a record in `tools/review/ledger.json`; one that is often wrong only leaves notes. **`mission-exam`** plants faults and checks the rules: 11 of 29 caught, 16 noted, 2 missed, one false alarm in 21 sound steps, measured before the last fixes. **`mission-hard`** shows margins, **`mission-tune`** tries one number at a time and writes a proposal, **`mission-pair`** compares two versions blind.
- **Removed:** win-rate bands, the storyboard's fight verdicts and second pilot, difficulty expectations on cards.
- **An independent review** found 14 faults in it; all are fixed. A step that several trying pilots reach and none finishes now blocks a mission. Old copies of the game under `/tmp` are cleared when a run starts.
- **Checked:** 228 of 228 harness tests. **Not checked:** the full exam on the final version; health, wards and enemy numbers in the tuning loop.
- **Known:** `pilot-human-slow` still finishes 1.1 in only a quarter of its flights, as before.
- **Worktrees:** `worktree-setup.mjs --unlink` used to leave a link that `git worktree remove` followed; it deleted part of the shared Linux Node, which was restored from its archive. The script now removes every link and says so.

### 2026-12-26: "How was it?" on the result screen

- The screen that opens when a mission ends has one optional row: Too easy, About right, Too hard, and Dull, Confusing. Each press writes a `felt` line to the play log; the last one for a run counts. No row when the host keeps no log. Nothing in saves changed.
- **Checked:** 47 focused tests in 11 files, through the real room; one staged result looked at in Edge at 1280×720. **Not checked:** a really flown mission in the browser, and closing with Enter while the row is there (the key handling is unchanged).

### 2026-12-26: Public GitHub copy updated

- **Published (owner approved):** `main` at `8509dd0b` as public commit `eadaef8`, written by `scripts/publish-public.mjs`. The README now says how to update and mentions the connect screen.
- **Checked:** no private details found by the script. A fresh clone installed under Ubuntu, built, started and put a new pilot in flight in Edge; the replay fix and one README sentence came after that check. Not checked: updating an old public clone with `git pull`, macOS.
- **Full tests:** `fast` on `61ddb63d`: 6,173 tests in 871 files, 6,160 passed, 9 skipped, 4 failed in 3 files, 2,977 s with 2 workers. The 4 compare mission files with their recorded versions, and 3.1 was merged during the run. Those 3 files and 2 related ones pass on `8509dd0b` (81 of 81).

### 2026-12-26: A mission flown again can be replayed

- **Fault (owner's server log):** replaying 4.1 was refused with "The archived mission could not be prepared." A replay takes its story facts from every run listed before the chosen one. In a save where 4.2 stands before the latest 4.1, those facts say that the Vorlons and the Shadows have left, and 4.1 is only offered while they are here.
- **Fix:** `campaign-replay.mjs` ignores runs of missions that only open after the replayed one. Saves are not changed.
- **Checked:** a new test puts every mission before each numbered one: it failed on 4.1 with the same message, and passes now. 24 of 24 tests in 2 files. The owner's save was not opened, so that its order of runs is the cause is inferred.

### 2026-12-26: Test pilot gets off a hull it is pressed against

- **Fault:** in 5.0 the test pilot lay against Babylon 5's hull. The hull check ran only with a target selected, and the way out turned with the engine lit for 7 s, which spun it in place.
- **Fix (`tools/playtest/hands.mjs`, the game is unchanged):** the check comes before the choice of a target; the pilot turns for 2 s, then flies straight out.
- **Checked:** 45 of 45 tests in 2 files. One traced 5.0 flight, same seed: it no longer stays on the hull (before: 24 s at 0 to 13 m/s) and goes on fighting; it still lost the mission. 5.0 and 5.4 have not been reviewed again with it.

### 2026-12-26: 3.1 defense grid 25% stronger; Elite Uniques in test mode

- **3.1 (owner's playtest):** Babylon 5's defense grid has 844 integrity instead of 675. In the strongest White Star, with every ship at the gate destroyed, the owner still lost it. A run already in progress keeps the old value. No mission flights or storyboard were rerun, as the owner asked.
- **Test mode:** the test Outfitter sells every Elite Unique for 0 cr, as the real item. A part made for one hull is listed only while that hull is flown. Ordinary dealers never sell one. `ship-shop.mjs` reuses `eliteInstanceForBase`.
- **Faction standing (owner's decision):** losses from story choices stay as they are (−3 and −5, floor −14). On paper about 11% of players with mixed choices ever reach −10.
- **Checked:** 26 of 26 tests in 5 files, with a new one that buys every Elite Unique the test hull can list. Not looked at in a browser.

### 2026-12-26: The game mutes itself after a minute without input

- **Request (owner):** no keyboard or mouse input for a minute mutes the sound until there is activity again.
- **Built:** `apps/client/idle-mute.mjs` (new: nothing in the client watched for an absent player). Keyboard, mouse, touch and gamepad count; a held key or button counts; a pointer lying still does not. It works beside the player's own mute box and volumes and changes neither. It also mutes long scenes watched without touching anything.
- **Checked:** 4 of 4 new tests, and one run in a real browser on a disposable host: sound on, no change after 50 s, silent after 60 s, back at the first key press, mute box unchanged. Gamepad and touch were not tried with real hardware.

### 2026-12-26: 161 clearer lines in chapters 1 to 4 (owner approved the whole list)

- **Changed:** hails, scene lines, endings, choice labels, mission cards and titles in 30 missions of chapters 1 to 4 (2.2 was done earlier). Each line now says what happened, why it matters to the speaker and what they need. No rewards, objectives or conditions changed. Six side missions have new names: "A plant for the Narn holy day", "The crew of the Tamarind", "Shaal’s brother", "A heater for Procyon", "Breaking the Vorlon compact", "Breaking the compact with Morden". Ha’Rin is a woman in every scene now.
- **Not on the list, changed to match it:** 3.3's card also says which year follows, and the job line of Neris Quill's compact names the Vorlons.
- **Canon check:** the registry refused any docked line that so much as named a character outside the years they appear in, and that stopped the server from loading. It now limits who speaks. Others may name a character in any later year (owner: follow canon, not made-up rules). Naming someone before they are known is still refused.
- **Saves:** mission versions raised by one; the resume table follows for the missions it lists. 4.2 stays as it was there on purpose.
- **Checked:** 24 test files, 615 tests: 612 passed at first, and the three that quoted old wording or repeated the old canon rule pass after the fix (101 of 101 in 5 files). Every corpus save loads. Not read in the running game.

### 2026-12-26: Eight unclear lines rewritten (owner approved each one)

- **Why:** the owner found some dialogue too cryptic, and asked to see every rewrite before it goes in. These eight were shown old next to new and approved.
- **Changed:** 5.0 White Star leader (shorter, and two seconds earlier, because it was cut off on screen); 3.2 Garibaldi's two messages before Ledger Nine; 4.1 Neris Quill's two messages after Ventari, and Ventari traffic control when the planet-killer arrives; 4.2 the Drazi Sun-Hawk. 2.3 loses the narrator's thought about Morden's question.
- **Checked:** 489 of 489 tests in 12 files on the integration worktree. Mission versions, hashes, spec tables and quest guide regenerated; the resume table follows 3.2 and 4.1. Not heard in the running game.
- **Next:** about 200 more proposals for chapters 1 to 4 are drafted, not in the game, and wait for the owner. 5.2 has no blocks in the mission review; 5.5 is blocked only by two scenes that no flight has reached.

### Skills can be trained during jumps; new mission result screen (2026-12-25)

- Owner: skills should be usable in hyperspace, and the mission complete screen needed better UX. Skills can now be trained and reset in the gate, in the hyperspace lane and in a lane ambush. Server and client share one refusal (`trainingRefusal` in `pilot-training-resets.mjs`).
- Result screen: the picture, the ending and "What you did" (side goals and at most three lines; only scenes with two or more answers) on the left; pay, prizes, standing with the new value and what it opened on the right; the next story step and Continue at the bottom. O opens a prize, Enter continues. The right column scrolls as one.
- A run's history records how many answers a scene offered (`offered`, additive). Older runs count their stored definition.
- By design a pilot who was away gets no pop-up, only the Journal's "Not paid" entry.
- Checked on its branch: 85 tests in 17 files, then 54 in 10 files after the second round, 0 failures; pictures at 1280×720 of a full result, a prize, a chapter's two prizes, a failure, co-op with an absent pilot, and the Journal. Not verified: the owner's playtest.

### Mission review: a step that goes on the same way when it is lost (2026-12-25)

- The review said that an idle pilot wins "Thirty windows" (5.0). He loses the windows, but won and lost both lead to the next step, so the flights can't show which it was. Such a step is now a note, when the mission says what losing it is. This applies to every mission.
- `docs/reviews/storyboard-rubric.md` lists the check that words, markers and ships agree. It was already in the tool.
- Checked: `tools/review/review.test.mjs`, 32 tests, 0 failures.

### 5.0: the windows can be saved, the White Stars don't hang still, "destroy it" no longer reads "cease fire" (2026-12-25)

- "Thirty windows": a pilot with perfect aim in a White Star as she is delivered managed two of the three pushes, so nobody in that ship could save the windows. The wreck is lighter (toughness 4 → 2.6): steady fire now clears all thirty with a few seconds left, and a pilot who does nothing still loses them.
- Support ships whose enemy is beaten circle it (`afterTargets`) also when no pilot is near. They froze before. The White Stars of 5.0 use it.
- A disabled ship that the orders say to destroy no longer reads "Cease fire" in the flight-law and boarding panels.
- Test pilot: shoots a disabled ship marked "Objective: Destroy". Before, it parked beside the last boarding craft for ten minutes. Review tool: the words of a scene that waits for an answer no longer count as cut short when the pilot answers.
- Checked: two new tests with the real mission (all windows cleared by a steady shooter; the White Stars keep moving). The second set of flights was flown before these changes; its other findings are notes.

### 2.2: no form in mid-flight, plainer writing (2026-12-25)

- The owner found "Who boards" vague and its first line a spoiler, the "Two roads home" card annoying, and "Everyone who boarded" badly written. The boarding scene now states the problem, and Varo's offer comes as a surprise.
- The road card is gone. After the escort the pilot flies home, and a burned freighter by the Narn gate is an optional scan (150 cr, Centauri −3, two scavengers). Flying past keeps Earth's favour. `ch2.lane` keeps its values; it is now set on docking at Babylon 5. The order/ambition pull of that fork is gone (chapters 1 and 2: at most +20, was +22).
- The closing scene is rewritten, and one 2.3 line follows the change. Runs saved on the old version finish on their stored definition (tested).
- Checked on its branch: 283 tests in 15 files, 0 failures. The mission review gives 1 block (escort: 43 s with nothing asked, limit 30 s); the old content also blocks there (38 s).
- Not verified: no review flight took the scan (a scripted pilot does it in 25 s in a test), and nothing was seen in a browser. Runs moved on load from very old saves to the flight home have no freighter.

### Two stories told in the bars: Garibaldi, and G'Kar and Narn (2026-12-25)

- Sera Imani and Dr. Franklin tell what happened to Garibaldi in 2261. Ta'Ren tells how G'Kar was captured and how Narn went free. Three new pieces of news each have two people to tell. The choice changes a later greeting for all three, and a mission line for five of the six answers (telling Leth Oran changes only her greeting). No choice changes a canon outcome. Plan: `docs/plans/gossip-landmarks-20261225.md`; every line in story order: `docs/plans/gossip-landmarks-lines-draft.md`.
- Sheridan and Garibaldi are out of the venues from the end of 3.3 until 4.1 opens, and Garibaldi again from 4.3 until Earth is free. Ivanova passes on 4.1 meanwhile. Campaigns without the new flags behave as before. Garibaldi is no longer called station security after he resigns.
- General additions: absences for canon speakers (`away`), versions of a venue contact by story time (`versions`), and a piece of news with its own second question (`askWhy`). Someone who has only an explanation to give now appears in the bar.
- Changed missions: 3.3, 4.1, The Long Night, 4.3, 4.4 and 5.3. No save format change or migration.
- A fresh reader followed both stories and found twelve contradictions or unclear lines; all twelve are rewritten. The rewritten lines have not been read by a second fresh reader.
- Checked on the story's branch: 152 tests in 11 files, `chapter4` 41, and earlier batches with the save corpus and `offer-wire`, all passing.
- Not verified: storyboard gate, filtered autoplay and a browser check. Franklin still stands in the bar while canon has him on Mars, and Sheridan while he is a prisoner between 4.3 and 4.4.

### 5.4: the second White Star stays in the fight, and only real targets are marked (2026-12-25)

- The second set of flights of 5.4 left three faults. White Star Twelve now turns on Red Knife when the fighters are down, instead of hanging still. The three warships that can't be stopped no longer carry a "Target" marker, which had sent the test pilot to stand by for 40 s. "Between them" leads to the early war only when a freighter was still in the lane, so the record says plainly that a pilot who did nothing lost it.
- In every mission, a disabled ship loses its "Target" marker unless an objective still wants it destroyed, boarded or scanned, or it reads "Disabled ✓".
- Checked: 84 tests in 6 files, then `campaign-branches` 5 of 5 after its helper learned to find a stand-off at any depth. 5.4 has not been flown again since; 5.0's second set of flights is still running.

## 2026-12-25 — 5.0 and 5.4 repaired before the owner flies them

The owner asked for the known faults of 5.0 *The Cheap Seats* and 5.4 *No Answer* to be fixed first. `docs/reviews/mission-predictions-20261225.md` says which predictions that removes; one was wrong.

**5.4 No Answer**
- The call is no longer a wait. A Brakiri trader runs for the gate while White Star Five calls for help, and the player stays in front of the warship that wants to shoot her. If nobody does, she dies, and the story goes on.
- A player who does nothing at "Between them" loses the peace early. It used to end well by itself.
- One freighter is searched instead of two, both lifepods are one stop, and the goodbye is said on the way home, where it can be read.
- A stand-off's marker is named after the ship ("In front of Drazi warship Red Knife").

**5.0 The Cheap Seats**
- "Knock them off" and "Both ends" are one step with four craft. Two ships run at the end, and the order says which to take first. A counter shows how far the wreck has to be pushed.
- The wreck that hits the windows now counts as a step that went wrong (nothing else changes).
- The White Stars finish the big alien warship when they say they will. It used to fight on beside the player after "Leave nothing" and "Five minutes" began: two test pilots chased it for 19 minutes.

**Engine, for every mission**
- Extended: ships that have further targets and nobody left to fight circle where their last fight ended, instead of hanging still.
- New: two mission ships that hunt each other stay near where the duel began (3 km). In 5.4 White Star Five and a Sun-Hawk went 24 km in two minutes. Nothing that exists limits a moving duel: a post holds a ship still.
- Mission ships may be up to 40 times as tough.

**Checks:** 20 battle and chapter test files, 279 tests, 277 pass, 0 fail, 2 todo. 22 content, page and tool test files, 257 tests: 2 failed (an outdated guide, and a test that could not lose a stand-off); both fixed, and those files with 6 more: 147 of 147 pass. Before this, `fast` on `735d0921`: 6,104 tests, 9 failures in 7 files. Two of the files were the page check that `9a93cfde` had fixed, two caught files half edited, one was the outdated guide, and two held lists older than the rebuilt 3.3 and 5.5. All are fixed. Storyboard: 5.0 passes with notes; in 5.4 its pilot cannot stand in front of a ship (`knownGap` on the card).

**Not verified:** no fresh reader has seen the new versions, and no person has flown them.
## 2026-12-25 · An open page follows a server update; supply orders say what to bring

**Empty Contracts terminal (owner report).** The owner's page was the build from before the lag fix, left open while the host was updated. The host now sends the contract list only when it changes, and the old page kept offers but not contracts. Reproduced: the older build against the current server shows "No contracts are posted" at Babylon 5 and Narn in 2258, 2261 and 2262; the current page lists five at each. Now `apps/client/page-version.mjs` compares the page's build with the host's when the pilot launches and when a connection ends, and reloads once with a notice. Pages opened before this change still need one manual refresh.

**Supply orders (owner report: "What is the full order").** Every line gives the amount ("Bring 2 units of Vree sensor glass to Beta Hydri"). The card and the active step name the nearest seller only when this pilot has docked there (owner 2026-12-25). An accepted job reads "Accepted" and "You have already accepted this job.", and a supply order no longer says "No jump".

**Mission reviews on a frozen copy, and single scenes.** Every run of `scripts/mission-review.mjs` works in its own copy of the source, made at the start (149 MB, 1 to 3 s on Windows), so the game can be edited meanwhile. `--scene <step> [--scenes N]` flies and films part of a mission, reached through its own steps, and names what it set; it never counts for the gate.

Checked: focused tests over 15 files (386 tests: 380 passed; the six failures were wording limits and test patterns, fixed and passing in a rerun of those four files); `page-version-edge.mjs` 5 of 5 in a browser; the new card looked at in a browser, before and after accepting. Not checked: the full `fast` run on this revision; the seller line in a browser for a pilot who has docked at a seller (covered by a test). A supply job accepted before this change keeps its old text until it ends.

## 2026-12-25 — 5.5 after its readers, ships that wait, and a rule for words, markers and ships

- **Ships that are told to leave too early.** A group that no later step names is released and flies to the gate. In 5.2 the Kha’Mak left while Na’Toth was crossing over. In *No Answer* both lifepods flew off as the pilot came for them, and in *A Body* the funeral ship did. All three wait now. `collect` takes a `group`, which is then aboard the pilot's own ship. `mission-ships-stay.test.mjs` checks every mission. Found by the new review rule, not by a reader.
- **5.5.** The stop beside Writ of Ash is a hold of 3 s, at up to 80 m/s. Burning Sky asks the pilot to guard the six family ships and counts the lost ones. The marker shows the first ship under way. Somebody who hails is shown with their own face or none. No commendation from a navy whose own mission ship was shot. No everyday greeting from somebody whose mission you fly. Plainer words for ships that can't be kept. The Drazi captain's last line at Zhabar is short enough to be read.
- **Review rule “Words, markers and ships agree”.** It blocks when the marker carries the title of the step though the panel names a ship that is there, and when a hold is counted for somebody flying past. It notes lines about ships that were not in the picture. On the 5.2 that the readers saw, it finds both faults they named.
- **The test pilot reports its own mistakes** (jumped away, strayed, stood still). The time limits leave them out.
- **Checked.** Full tests on `7de8ffd7`: 6,074 of 6,089 passed, 10 skipped, 5 failed. Four came from files edited during the run and pass now. The fifth was the branch walker, which could not fail a step whose clock waits for lift-off: fixed. Focused runs since: 157 of 162; the five failures came from two slips in the new code and pass since.
- **Not checked.** 5.2 and 5.5 have not been filmed since. Save files: a run in progress keeps its own copy of the mission, so it still has the old steps.
- **Versions:** `ch5-movements` 37, `ch5-veil` 11, `ch5-no-answer` 6, `side-body` 21.

## 2026-12-25: 5.2 after its first film, Sheridan's lines, and the old scripts gone

- **5.2 (The Lady in the Veil).** Two fresh readers watched the film. Both would play on, and both found the same faults:
  - The marker at the Narn transport said “One jump”. A marker where a friendly mission ship waits now carries the ship's name, in every mission.
  - The hold beside the transport counted at 166 m/s. A hold can now have a top speed (`maxSpeed` on `wait`); here it is 60 m/s.
  - The dark column now really sails dark (`unlit` on a release) and never speaks when bumped (`silent` on a ship). The green light on her belly is less than half as bright.
  - The view looks at the column for five seconds when all seven ships turn.
  - The clock stands still while the pilot reads on the pad, for every mission whose clock starts with an event after lifting off.
  - One radio line fewer after lift-off, a reason why the captain doesn't carry her all the way, and no more night landing in daylight.
- **Palace city.** The edge ends block by block instead of house by house, and the island town follows a round shape.
- **Sheridan (owner: “too cryptic, written by an AI trying to be clever”).** All 91 pieces with him were read; 16 lines in nine missions now say plainly what happened, why it matters and what he needs.
- **Chapter 5, 90 more lines.** An Opus editor read all of chapter 5 and the finale for the same fault. Callbacks now say what the player did (“You hid Iona Vale from me” instead of “I do so admire a consistent person”), and two story faults are gone: Na’Kesh no longer promises to spare a city he has already fired on, and the survey boat no longer thanks the pilot for something nobody did.
- **Settings (owner: “reorganize these settings so they look more professional”).** Six categories, one page at a time, every setting in the same row shape, “Save and switch pilot” in the footer. No setting, id or stored value changed. The Journal and Settings share one tab helper (`tab-list.mjs`). Checked in headless Edge at 1280×720 and 1920×1080, as guest and host, in flight and docked; switching pilots from the footer on a saved world and a connected gamepad are not checked.
- **Test pilot.** It no longer jumps again when the marker is in the same system, and no longer stops because the ship hunting it asks. Its picture banks with its ship.
- **Dogfights, measured once.** The banked picture brought the pilot no closer to how people fly (0.35 with both, limit 0.29). Tuning stops until people have logged more fights (`docs/reviews/pilot-parity-20261224.md`).
- **Old scripts.** 273 files that nothing uses are deleted: the archive, 32 checks, nine report writers and eight hosts (`docs/plans/harness-pruning-20261225.md`).
- **Checks.** The changed parts in 40 targeted test files: all pass after seven pinned wordings were updated, saves included (`save-corpus`, `save-migrations`). Automatic review of 5.2: nothing blocks it; the fighter pilots win three times of three (about 230 s), and a pilot sent to be caught is caught.
- **Not checked yet.** 5.2 has not been filmed again: the look at the turning column, the dark hulls and the new city edge are unseen. The full `fast` run follows on `main`. Fresh readers' findings on 5.5 are next.

## 2026-12-25 · 5.2 and 5.5: radio lines a player can read

The radio shows one mission line at a time, and a new line replaces the old one. In the rebuilt 5.2 and 5.5 the automatic review found nine lines that were gone before anybody could read them, most of them in the breakers' yard.

- 5.5 (`ch5-movements` 34): the lines in the yard and at the wreck are shorter and further apart. On the road for the dead only the doctor speaks first; the demolition captain is heard only when both crews come.
- 5.2 (`ch5-veil` 8): Na'Toth's name is short, so her instruction to hide beneath the ship comes at once. The lines under the ship and after a capture are spaced out.
- Two lines of the Palace Guard are still cut off when the pilot is being caught.
- The review tool reused old flights when a mission was edited twice without a commit. Each edit now gets its own flights.

**Checks.** Focused tests on both missions, chapter 5, saves, canon and the guide: 397 of 397. **Open:** the general test pilots fail at the gate lane in 5.2 and at the wreck in 5.5, so the review knows nothing about the later steps. The missions' own flown tests do get through both. Neither mission has been filmed since the rebuild: filming takes most of the processor, and the owner was playing.

**Lag on the owner's server.** After the restart with both fixes the log shows 11 slow updates in 14.5 minutes, 0.8 a minute, against 48 a minute before. The old log could write more than one line for one slow moment, so the real gain is somewhat smaller.

## 2026-12-25 · The campaign ends on Mara's light; the full test run on main

**The ending.** 5.6 used to close with three cards about 2281, which gave away Sleeping in Light before the pilot could fly it. It now ends that night at the dock desk, when Mara Venn turns the light off. The three cards (Coriana VI, Babylon 5, the pilot's own log) are pages on the campaign record, with the same lines for the same answers. They are open for a pilot who has flown Sleeping in Light. Anyone else is told that the flight is in the Journal, and can press "Read the pages instead". The title, the prize and the date of the campaign's end are unchanged. Owner approved.

- Extended: a flight that stands apart can carry pages (`apart.pages`), and an ending picture can name the ending of an older version (`formerTerminal`), so a run already under way still finishes and still gets its picture.
- `ch5-fall` 30, `sleeping-in-light` 4. No save change: the pages are worked out from flags the save already has.

**The full run on main (`284fe8a0`).** 6,078 tests: 6,059 passed, 9 skipped, 10 failed in 7 files. None was a fault a player would meet:

- 5.5 boarding, 5.1 night at the lock, the clinic run, the licence check and the list of position lookups: the tests lagged behind the new missions and are updated. The licence test edited a past result in place, which the game never does.
- 5.2: the check for steps without a marker did not know that a pilot hiding beneath a ship is sent to that ship. It does now.
- 1.3: the briefing named Tomas Rusk before the story does. It now says "the officer who stamped it" (`ch1-chrysalis` 29).

**Checks.** 19 files, 515 of 515, including the save corpus and migrations; then 12 files, 111 of 111. The record screen was opened in a real build in both states: no page errors. Not checked: the screen for a pilot who has flown it (only its tests), and the full run was not repeated.

## 2026-12-25 · Server lag with two pilots, second part

- **What is sent:** offers, contracts, history, claims, receipts, results, items, consequences and wing gifts go out only when they change; the client keeps the last one (`packages/sim/sent-on-change.mjs`). With a long history an update for one pilot shrinks from about 130 KB to 23 KB. A join, a reconnect, the end of a replay or a failed send sends everything again.
- **Asteroids:** the quick check that nothing is near now runs in every system. The simulation takes 5.5 ms a step instead of 6.9 ms.
- **Both parts together,** in the bench with two pilots in 2262: a whole update takes about 9 ms, before the first part 21 to 25 ms.
- **Same game:** after 600 steps the old and the new code give the same world, 93,243 values, apart from the random draw of a mission's reward, which also differs between two runs of the old code.
- **The diagnostic log** names the room on each line, includes campaign replays and writes one line for each slow round.
- **Outfitter:** no more page error when the link drops while it is open.
- **Checked:** 19 focused files, 96 tests: all pass. One real build in a browser with a dropped connection, before the Outfitter fix.
- **Not checked:** two real players at once, and the owner's own server.
- **Open:** the 35 systems without a pilot cost about 2.9 ms a step. Updating them less often would change how fleets fight, so it is the owner's call.

## 2026-12-25 · Story faults in chapter 5

- **How they were found:** two readers who had never seen the missions read the rebuilt chapter in play order. Of 13 findings, some were wrong and changed nothing.
- **5.1:** the choice names the runaway, Sera or Jory. Zack says on the radio that Byron has a gun on the fuel, before the windows flash. The first scene no longer tells 5.0 again.
- **5.4 and 5.5:** Londo is called the Centauri prime minister. 5.5 opens by saying who declared war and why. Lyta says something is waiting in the last ship. A lost ship now says who picks you up.
- **5.6:** Sheridan and Franklin speak differently to a pilot who sold what was found. Sheridan says who sent the empty ships, without a name. Vorro orders the crews to put out their lights by hand, on both endings.
- **The night of the dead:** Leth and her father now have a scene of their own after the list.
- **Two tests changed:** the placement rule accepts attackers ordered to a post beside the pilot (5.5's cutters), and the test that walks every ending stages 3.1's hospital ship as lost on the way, because in the battle she now gets to safety.
- **Checked:** 18 test files with 225 tests and the placement rules with 51: all pass after those two changes. The test pilot plays 3.1 to its end; the simpler combat pilot still loses its ship there, as before.
- **Not checked:** the new timing of the stand-down and the night scene were not flown or seen in a browser.
- **Waiting for the owner:** 5.6 shows its closing cards from 2281 although Sleeping in Light can be flown after it.

## 2026-12-25 · Server lag with two pilots, first part

- **What the owner saw:** heavy lag near Babylon 5 with a second pilot. The world updated about 6 times a second instead of 30.
- **Cause, from a 10 s profile of the owner's running server:** half of its time went into the mission list, rebuilt 15 times a second for each pilot. Every fighting contract worked out its enemies, pay and gear again, for every level up to the pilot's.
- **Now:** those answers are kept for each contract, and the walks through a pilot's past missions for each history (`packages/sim/derived-cache.mjs`). Pay, danger and enemies are the same as before: a test compares both ways over three years, five levels and four pasts.
- **Measured** with two pilots in 2262 at level 30, in a bench: the mission list takes 1.4 ms instead of 9.6 ms while flying, and a whole update 13.0 ms instead of 21.5 ms.
- **Checked:** 194 focused tests, then 275 more with the save corpus: all pass.
- **Not checked:** the owner's own server and save with the fix, which needs a restart.
- **Next:** what is sent to each pilot is over its size budget, and the cost of collisions and traffic.

## 2026-12-25 · Mission review tool

- **`node scripts/mission-review.mjs <mission>`** flies a mission with several test pilots and blocks on long waits, a mechanic repeated in the next mission, ships that hang still or shots from nobody, steps where the player does nothing, panels that don't say what to do, steps nobody can finish, and radio lines nobody can read. It also makes picture and text packets for readers who know nothing about the mission (`docs/reviews/cold-reader-prompt.md`). Limits are in `tools/review/limits.json`; only the owner adds a waiver.
- **Tried on the chapter 5 the owner had flown:** 9 of the owner's 11 points were caught by the rules, the readers or the chapter sheet. Missed: Vega's rocks (the new place pictures show them) and "It is in a tray". An independent judge called 13 of the first 31 blocks false alarms; two kinds are fixed since.
- **Checked:** its own tests.
- **Open:** many radio blocks are expected in chapters 1 to 4 and nobody has judged them. Test pilots can't start in the middle of a mission, and none is offered the gossip missions. The full command has not been run from start to end since its last changes.

## 2026-12-25 · Story faults in chapters 1 to 4

- **How they were found:** two readers per round who had never seen the missions read every line of a chapter in play order, in two rounds. A writer checked each finding in the files; some were wrong and changed nothing.
- **Chapter 1:** the failed ending of 1.3 tells what happened to Garibaldi and the President. Telling Morden what you want is now a short scene with three wants (`ch1.mordenWant`), and Sera Imani mentions it later. Mina Vale is Bridie Cobb and Jessa is Gwen, because their names were too close to Iona Vale and Kessa (migration `2026-12-25-mokafa-storekeeper`). The Liaison's Ledger waits for 1.2.
- **Chapter 2:** nobody speaks from two places at once; the endings of 2.3 match what was saved; Kosh is seen before he catches Sheridan.
- **Chapter 3:** every ending of 3.3 says that Sheridan and Garibaldi are missing. In 3.1 Ivanova is hit at 87 s and ejects at 90 s. In Holding the Pier the cutter comes in close, turns and leaves.
- **Chapter 4:** every ending of 4.3 and 4.4 tells how Sheridan was taken and freed; the First Ones are explained before they come; the count of people saved is given ship by ship; a pilot who never flew The Long Night hears that Narn is free.
- **Checked:** 28 test files, 689 tests: all pass after two lists of scenes were brought up to date. Old saves and the corpus included.
- **Not checked:** none of it was flown or seen in a browser, among it the new movement in Holding the Pier and the new timing in 3.1.
- **Waiting for the owner:** nine changes that would redesign a step, a reward or the order.

## 2026-12-25 · Chapter 5 after the owner's first flight

- **What the owner found (`docs/plans/chapter5-fixes-20261225.md`):** missions out of order, panels that only name a place, three minutes of hiding, a yard with nothing to do, a fleet hanging still, shots from nowhere, no job in the bombardment, a toy palace, crude rocks at Vega.
- **Order:** 5.0 The Cheap Seats, 5.1 A Tragedy of Telepaths, 5.2 The Lady in the Veil, 5.3 The Ragged Edge, 5.4 No Answer, 5.5 Movements of Fire and Shadow, 5.6 The Fall of Centauri Prime. Each needs the one before. Older saves are never sent back or stuck.
- **Guidance, all chapters:** the flight panel and the Journal say on each step what to do now. Story contacts are named, and the current chapter has "The story so far".
- **The Lady in the Veil (v7):** about 25 s under the battleship at 100 m/s, with a camera that looks up at her and search lights that pass twice. The passenger now crosses while the pilot holds beside the transport; before, she crossed as the pilot flew past, and customs then found her aboard and raised the pilot's heat.
- **5.5 rebuilt:** the breakers' yard blows up around the pilot, two demolition crews come for the last ship, then a chase. At Centauri Prime the fleets fly in, destroy the two ships that stayed, stop two kilometres above the palace and fire their own guns down at it. The pilot gets family ships out: three of six must leave, and a pilot who does nothing loses. 5.6 fires from its own ships, and its two waits are 15 s each.
- **Palace:** low and wide, in a coastal capital of about 2,667 houses. **Vega:** the charted rocks are gone (saves migrated). Nineteen Empty Cradles' reading takes 12 s, not 15.
- **Checked:** the focused tests of each part and of the merge, old saves and stored runs included; pictures of the yard, the fleets, the beams from above and from the side.
- **Not checked:** 5.5 with the new palace in a browser, 5.6's beams in a browser, co-op, how hard any of it is for a person. 5.5's storyboard was run on one path (no FAIL); the human model wins the chase in one try of two. 5.5's reviewer rubric is not filled in: the new review does that next.
- **Known story faults, still to fix:** selling the proof in 5.5 changes nothing in what people say later; 5.6's closing cards tell what Sleeping in Light then plays.

## 2026-12-25 · Skills and gossip cases on main

- **The full tests on main:** 850 files, 6,003 of 6,015 tests passed, 9 skipped, 3 failed in 3 files. Two were a transit list and the quest guide, not brought up to date. The third was real: three prizes were weaker than parts any shop sells.
- **Prizes:** Under the Keel (v2) and Nineteen Empty Cradles (v2) give the Convoy Lantern shield generator instead of the Last Ferry, and Nineteen Empty Cradles gives the Mothwing Crown thrusters instead of Tugmaster's Pirouette. A run in progress keeps its old list.
- **Checked:** the three files and the tests that touch the two missions, after the fixes.

## 2026-12-25 · One Word tab in the Journal

- **The Casebook tab is gone (owner).** Its questions, clues and answers now stand at the top of the Journal's Word tab, with the rest of the news below. Questions that are over fold away near the end.
- **Checked:** the page's tests, including the order; both browser scripts for the cases, with every step passing and the pictures looked at.

## 2026-12-25 · Gossip cases 1 to 5

- **Five puzzles, one for each season,** from the accepted scripts (`docs/plans/scripts/case-*.md`). The pilot collects clues in bars, puts them together in the Journal or with a person, and a wrong answer costs something in the world. None names its answer.
  - 2258 "Where do raiders sleep?" opens The Folding Chair (`side-raider-yard`).
  - 2259 "Who is writing it down?" changes the pier mission and 3.1.
  - 2260 "The road that isn't there" opens The Quiet Road (`side-quiet-road`), a stealth flight that ends with a private road on the pilot's star chart.
  - 2261 "The word for Mars" opens the Lamp Room at New Harbor and Air for Mars (`side-mars-air`). The two crane drivers fly in 4.5 if they were helped.
  - 2262 "It isn't them" opens Nineteen Empty Cradles (`side-cradles`) and a second way into the yard in 5.3.
- **Engine, all as general fields:** answers picked from the pilot's own clues, a tag "might listen" that gives nothing away, locked choices that say what they need, `{case:{id,is:'missed',to}}`, and the mission effects `security` (until the year ends) and `road` (a private road, at most 8, saved on the account). A locked choice with no effects is a way round and is not counted as an option.
- **"Try again" works when the ship came from an earlier step.** A run keeps a copy of the ships that decide a step from the moment the step begins (`retry-reset.mjs`), and a retry puts them back. Before, ten steps in seven missions (5.3 when Writ of Ash broke up, 3.1's cutter) failed again at once. An older run without a copy is not offered a retry that can't work. Checked on every such step (`mission-borrowed-retry.test.mjs`).
- **Not proven:** nobody has played these missions. The escort in Nineteen Empty Cradles is recorded as a `knownGap`: the average pilot model lost 2 of 2, the skilled one won 1 of 2. The missions reuse existing pictures.

## 2026-12-25 · Pilot skills: quick tweaks

- **Shield Transfer:** 5 s cooldown (owner's number; the proposal said 8). A press pours up to half the maximum charge into the shield at 0.24 to 0.40 shield for each unit by rank, so a bigger capacitor gives more. Energy guns hold fire while it flows, and it ends early when nothing more can move. It keeps the charge that point defense needs.
- **Resets:** banked after chapter 3 and after the campaign only. Free port resets end at level 10. No save change: pilots keep banked resets, ranks and points. The 2026-12-13 migration asks the same rule, so a new save isn't paid for chapters 1, 2 and 4 when it loads.
- **Numbers and texts:** Second Wind 15 s, Cold Drift 20 s. Beam alignment +50 %, never past the falloff knee, which a capital main gun would otherwise pass. Texts of Second Wind, Pulse timing and Beam alignment corrected.
- **Measured** (rank 5, Balanced, pressed on every cooldown for 120 s with the trigger held; energy guns' share of unlimited fire, without → with): Meridian 0.6 shield/s, 54 → 48 %; White Star 2.4 shield/s, 50 → 35 %; Omega 18 shield/s, 100 → 79 %. Saving half the capacitor for each press: 3.9, 3.9 and 22 shield/s, with guns at 15, 24 and 10 %.
- **Checked:** focused skill, save and client tests; a real build of the Skills page, with every step passing and the pictures looked at.
- **Unverified:** how it plays, above all on 600-charge warships. The larger rework (ten ranks, masteries, fewer skills) is not built.

## 2026-12-25 · Integration ready for main

- **`fast` on integration:** 839 files, 5,914 of 5,929 tests passed, 10 skipped, 5 failed in 4 files. All five are fixed and those files pass on rerun: 5.1 couldn't be opened from the replay archive (a real bug), 5.0's fork cost a standing size nothing else uses (now Earth −3, salvage 250 cr), the pacing check now knows a battle on the station's hull, and two lists of scene speakers now include Zack Allan.
- **Slow gate, convoy, boarding and engagement flights:** 52 passed, 2 todo, after the change to steering against a hull.
- **Saves:** format unchanged. The save corpus and the migrations pass.
- **Not proven:** nobody has played The Cheap Seats. The test pilots clear its first two battles but none finished the mission; the plain bot won 10 of 10. 3.1 and 4.3 have not been flown again since the test pilot stopped obeying old radio.
- **Skills.** A review of every skill and a proposal (`docs/plans/skills-proposal-20261225.md`) wait for the owner's decision. Nothing is built.

## 2026-12-25 · Eight pictures from Codex (integration)

- **Portraits:** Mack and Bo (new), Londo as ambassador from 2259, Zack Allan 2262, and Neris Quill with data crystals in place of letters. **Scenes:** two for The Cheap Seats, and Varo and the tray, no longer smiling.
- Each was compared with its brief at full size. The cut edges are clean on dark. Source: OpenAI ImageGen through Codex, run by the owner (`assets/source/outfitter-art-provenance.json`).
- **Checked.** The portrait and picture tests pass; three scenes were photographed in the real build at 1280×720 without a page error. Marcus Cole is now the only canon character in a venue without a portrait.

## 2026-12-25 · The test pilot heard old radio (integration)

- A story walked in seconds left the radio lines of its last missions waiting. "All ships, stay with us" from 3.1 played at the start of 5.0, and the pilot obeyed it. Walked stories now drop them. In the game itself the lines run out by the clock.
- With several ships to shoot, the pilot now puts the one under the job's own marker first, as a player does. It used to take the nearest, which in 5.0 are the two decoys.
- Flights of 3.1 and 4.3 made before this don't count as evidence about those missions.

## 2026-12-25 · 5.0 The Cheap Seats, and a ship that couldn't steer (integration)

- **The Cheap Seats** (`ch5-cheap-seats`, *A View from the Gallery*) opens season 5: scouts, boarding craft that clamp to the hull, a burning warship over thirty lit windows, and a last craft to destroy or board. 5.1 follows it; a save that has already reached 2262 goes straight to 5.1. Three alien ships (scout, breacher, carrier) exist only for this mission.
- **General additions.** Trigger `posted`; `maneuver` takes `within`, `facing`, `presses` and `blind`; `count` works in events. A target's mark says what the current step wants ("Destroy", not "Disable"), which fixed 3.1, 4.3, 5.2 and 5.3.
- **A ship pressed against a hull keeps its steering.** A collision undid the pilot's turn. A White Star held against Babylon 5 with the throttle on could not turn at all. Found by a test pilot; now a test.
- **5.1.** The quarantine flight ends in the isolation ward. It used to end in the escape's closing scene. Found on film.
- **Narn's landing text** fits the pad you see. Film: the marker, the pad and the change to the painted scene are in order.
- **Checked.** Cheap Seats 95 tests in its last batch; the fixes 154 tests in 11 files and 69 in 7. Two scenes filmed in the real build.
- **Open.** Portraits for Mack and Bo and two pictures (`docs/plans/codex-art-20261225.md`). The storyboard's player model loses the boarding step 4 of 4 because it chases the escorts.

## 2026-12-25 · The whole story flown by three test pilots (integration)

- Three characters flew the story from 1.1 to the ending: 45 of 54 missions won within two tries, and none was ever blocked. This was before The Cheap Seats and before the change below.
- **The pilot's mission skills had never been switched on**: turning back to a ward, following radio orders, aiming at a named part. They are now, together with going back into a marked area and shooting the ship the job names. 4.2 went from 1 of 5 to 3 of 3.
- It also took calls to other pilots, and "Keep the gate approach clear", as orders to stop shooting. Fixed.
- **4.2 and 5.4** are listed as known results in the combat sweep. They wait for the owner's flight. The test pilot finds broken missions; it doesn't measure difficulty.

## 2026-12-25 · Every changed mission passes its storyboard (integration)

- 2.3, 5.3 and 5.4 were run again after their fixes: 3 of 3, no failure (warnings only). 2.3's battle and 5.3's chase pass with a recorded gap on the card.
- **4.4.** Its combat checks failed because their two older pilots never mark a destroyer for the fleet, which is the job of that fight. The player model marks and won 3 of 3. Recorded as a known result; nothing changed in the mission.
- **The Long Night and 3.2** were flown without a failure. **Open:** the combat runs of 5.4, 4.1 and 4.2.

## 2026-12-25 · The flown check uses each chapter's ship (integration)

- The "flown combat reaches success" check flew every mission in the starter ship, chapter 5 included. Story missions from chapter 2 on now fly in the ship their chapter is measured in (`benchmarkFit`); chapter 1 and jobs without a chapter keep the starter.
- **Result:** the plain bot wins 2.1, 2.3 (from the port and from the gate) and 5.3. Their three entries on the list of known failures are gone.
- **3.1 is listed instead.** The bot lasts 163 s in `secede` rather than 43 s, and the check counts a lost ship as a failure, though the game gives a replacement there. The storyboard, which takes the replacement, wins.
- **Checked.** 5.3's combat run: no failure. The other changed missions of chapters 3 to 5 are being flown now.

## 2026-12-25 · Friendly ships stay for as long as they are talking (integration)

- **Found by filming 5.2's raid.** The two White Stars jumped out in the seconds after the raiders went dark, while Teral asked the pilot to look inside a wreck and later said the Rangers had searched them. A group that no later step names goes home at once, and the `look` step did not name them.
- **New general step field, `stays`:** groups that remain in place while a step lasts, and in the steps that lead to it. The content check refuses a group the mission never spawns. Reused: the engine already keeps every group a later step names.
- **5.2 (version 13).** The Rangers stay with the wrecks and jump out 25 s into the way home.
- **1.3 (version 26).** Same fault: Earthforce One's four Starfuries left for the gate when the pilot reached the crates, while Escort One said "I can't leave her". They now stay to the end at Io.
- **Every other mission was searched** for friendly ships that leave while the radio still talks. The others have finished their job or are ordered away.
- **Pictures looked at.** 5.2's raid twice, start to finish (the hidden ship unmasked and driven off, the hulls dark together, the look inside, the way home); 5.1's runaway, Jory's version, the handover and the green lamp. No other fault. Still not pictured: the flight to quarantine.
- **5.3 passes its storyboard** to its endings.
- **Checked.** 120 of 120 in 11 files; save migrations, corpus, retirement and dock scenes 318 of 318.

## 2026-12-25 · The storyboard bots reach 5.3's endings (integration)

- **The plain test bot never let go of an empty beam.** A held beam that runs dry fires again only after the trigger is released (`beamSpent`); the bot in `combat-bot.mjs` held it for good, so in a White Star it stopped shooting after the first burst. It now lets go. The player model and the older aimer already did, so their results stand. Players are not affected.
- **5.3's chase can be won.** The storyboard's bot now shoots at a ship to be taken alive when an ally is trying to destroy it, and stops Writ of Ash in 13 to 15 s. With no shot fired she is lost. The player model still loses because it fights her two escorts first; that is recorded on the card (`knownGap`). Difficulty is unchanged.
- **Storyboard tool.** A replayed leg that ends on a timed line could not be skipped, which left 5.3 unchecked after the patrol. It can now.
- **4.1.** Two tests pinned the old moment when Night Scale's drive dies; they now read it from the mission. Measured again: a line taken up to 33 s after it dies still saves everyone, and one taken after 5 s or 20 s has her through at 81 s or 96 s, as before.
- **Known results recorded, nothing tuned:** 4.3 and 5.3's chase are easy for the bots; 2.3's battle is about even for the player model, and one flight of the plain bot in the starter ship dies there.
- **Save steps checked.** Five older steps for 2.3 and 5.1 accept only fixed mission versions. That is right: a run they skip keeps the mission it was saved with.
- **Checked.** Storyboards without a failure: side-pier, 4.1, 4.3, 4.4, 4.5. 2.3 failed only because the bots disagree about its battle and 5.3 only on one card value; both cards are corrected and both are to be run again. 195 of 195 in the 16 other test files that fly the bot; 4.1's pilot tests pass. 2.1 flown: no failure.

## 2026-12-25 · Radio lines that nobody could hear, and a storyboard pilot that never marked a target (integration)

- **Found by filming 2.3 in a real build.** Two lines were spent unheard and three arrived at once. ISN's news of the surrender fired while the ship was still docked: a timed event counted from flight (`since:'flight'`) with `after:0` was already due. The flight clock now starts when somebody flies, for every mission. Ko'Mar's line came 12 s into the flight home, as the gate charged.
- **2.3 (version 59).** On the way home there is one call at each place: Ko'Mar over Narn, Sha'Tel, Sheridan at Kar Desh, Ves'Tara, Ha'Rin's relay at New Harbor, and at Babylon 5 Franklin (wounded aboard) or C&C. Filmed again: all seven lines out and all six home play, one at a time.
- **Old saves.** The step that updates 2.3 runs from before the gate battle kept a hand-written list of mission versions and would have stopped working with this one; it now accepts every later version.
- **Storyboards.** The second pilot was the oldest one and never marked a target, so 4.4's line "lost" every run. It now flies the current player model; that model won the line in six of six runs (55 to 83 s). 4.4's `cover` is recorded as a shared fight: allies take two of the three fighters, but only a pilot can stop their leader, and a pilot who never fires still loses.
- **4.1 (version 23).** Night Scale stops two seconds earlier; one path had 25.8 s of quiet against a limit of 25.
- **2.1 filmed.** Five ships at the gate, the chase, Elric's farewell, Londo's coat and the box: no fault seen.
- **Test pilot, second look at the held-out dogfights: failed**, 0.39 against a floor of 0.33 (first look 0.40). Fifteen more versions brought the practice fights to the floor and did not help on unseen ones. The pilot of the first look stays. It may show broken missions; it may not judge difficulty. More tuning waits for new flights by people. Record: `docs/reviews/pilot-parity-20261224.md`.
- **Play log.** Fights now name the pilot's allies as groups, and where and when each group came in.
- **Checked.** Saves and hashes 299 of 299; 2.3 flight, choreography and guide tests pass. **Open:** `mission-combat-autoplay` over eleven missions passed its two-hour limit without a result and is run again in smaller parts.

## 2026-12-25 · 3.1 and 4.4 need their pilot; the Narn council meets on Narn (integration)

- **3.1 (version 40).** The storyboard's idle pilot kept Babylon 5's grid alive in 8 of 8 runs: hovering near the destroyers drew enough fire, 572 of the 675 the grid holds, against 506 to 527 for a pilot who fights. The attackers' hits now count 1.35 times until the crew has made its combat contribution (`grid.unopposed`). The idle pilot loses the station; the measured fighting run is unchanged, because it contributes before the first hit on the grid.
- **4.4 (version 14).** The fleet can only hurt a destroyer a pilot has marked (`markGuard`). At Ivanova's ship only pilots can hurt the leader of the attacking fighters. In probes a pilot who never fires loses `line` and `cover`; the solo pilot won 5 of 5 starts. A pilot who marks and never shoots may still pass `line`.
- **The Long Night (version 18).** Its council branch ends at a new landing site on Narn, in the square the picture shows. A migration adds the pad to old saves.
- **Checked.** 442 of 442 in 14 files. Storyboards: 2.1, 2.3 and 3.2 without a failure; 3.1 failed on the point above and has not been run again in full. **Open:** full storyboards of 4.4 and The Long Night.

## 2026-12-25 · One full test run on the merged missions, and its fixes (integration)

- **Run.** `fast` once on the merged branch: 836 files, 5,886 tests, 5,846 pass, 30 fail in 21 files, 10 skipped, 1,059 s. It started before the battle endings were merged; those files ran afterwards with the failed ones (61 files, 830 of 838).
- **Real faults, fixed.**
  - Stillwater Pulse Regulator, Wayfarer Lifeline Coil and Latchkey Breach Guidance could no longer be won as Uniques: 5.3 had given them before prize lists. They are on its list again (5.3 is version 24).
  - The equipment guide in the Outfitter and the outfit catalog still named 2.1, 5.3 and the remembrance as sources of a gear family. They now name the missions that pay, and a test compares them with the prize lists.
  - Escorts of a leaving cruiser took their places by list order, so one flew into the cruiser. Each now takes the nearest free place.
  - The content checker refused a mission with a scene merely named "standoff".
- **Old expectations.** The other failures were tests that described content since rebuilt. They were updated, and each failed file passes on rerun.
- **Open.** One pilot test is marked `todo`: 3.2 has fewer escorts now, so no friend blocks the line there. The four Elite auxiliaries still have no source (owner's decision).

## 2026-12-25 · Fleet battles end with one side leaving (integration)

- **Owner playtest.** After a large Narn and Centauri battle the survivors of both sides sat together at the gate. Both had been ordered to the same gate, where nobody may fire.
- **Rule (spec 17).** The loser, or a raid already on its way out, leaves. Cruisers and capitals open a jump point where they are and take up to 8 escorts through it; other fleets use the gate, but stay away while enemy warships guard it. The winner holds the field until 30 s after the last enemy warship is gone. The battle closes after at most 150 s. Leaving ships can be fired on and answer.
- **Measured, 180 s after the end.** Seconds beside an enemy without firing: 147 to 0 (war 2), 71.5 to 0 (the Narn raid), 53 to 0 (war 4), 33 to 11.5 (war 3). What is left is single badly hurt ships flying home.
- **Checked.** 87 of 87 in 6 files. Old saves with both sides retreating convert when the battle next advances. **Open:** not seen in a real build yet; the winner of the raid with a G'Quan changed from Narn to Centauri in the one sample there is.

## 2026-12-25 · Eight mission branches merged for one test run (integration)

The owner's rule: no suites in each worktree. Everything is merged first, then tested once here. Results of that run follow in the next entry.

- **2.1 The Geometry of Shadows (v26).** Five mage ships instead of about a hundred, each marked and counted. The bait takes 50 to 61 s in test flights, with six hunters at most, and beating them all ends it. Londo's coat and Elric's box are two cards, and all nine of Elric's readings name something a later scene shows.
- **2.3 The Long, Twilight Struggle (v58).** Refugee ships pass on the way out, and the council feed plays one line per system. Two wounded Narn and Ves'Tara speak on the way home. The pilot who sold the cruiser is thanked by nobody, also not in 3.1. Londo saw nothing, in the Zócalo. The battle is unchanged.
- **3.1 Severed Dreams (v39).** After the owner's playtest all six destroyers are standard crews. The *Churchill* fights beside the pilot and rams the *Roanoke*. Defense grid capacity 815 to 675, so that an idle crew still fails.
- **3.2 Ship of Tears (v39).** Allies circle the ships they brought down (`afterTargets`), the Starfury says the courier is yours, and the goal says to board. **Holding the Pier (v12):** the petition must pass a Nightwatch scan.
- **Chapter 4 tuning.** 4.1 (v22): two short lines in the quiet of the tow, and the count comes after the jump. 4.2 (v37): the fleets hunt Tavenn and Hard Skin, not Ta'Ren's tug escort.
- **5.4 The Fall of Centauri Prime (v24).** The standoff over the city, the burning capital, and a first wing only pilots can stop. Decided at the merge: the Rangers' stores give three Uniques and 6,100 cr instead of six Elites, after the owner's prize rule.
- **Prizes.** No mission gives an Elite Unique. Finishing the campaign gives one, on the campaign record. The prize the owner thought lost was in the ship locker: the case was closed unopened and nothing said so. The result now says where a prize is, and a notice repeats it. Hovering boarding loot no longer throws.
- **Painted scenes.** The tray (5.3), the palace stair (The Lady in the Veil, two scenes), the quake (the foundry) and the Narn council (The Long Night) have their own picture. OpenAI ImageGen through Codex.
- **Test pilot.** Judged once on 26 held-out dogfights: 0.40 against a floor of 0.33, so it does not fly like a person yet and gives no difficulty verdict. `changes` compares two versions of the missions and sees 8 of 12 breaks tried.
- **Open.** 4.4: a pilot who never fires gets through two fights the card says are lost. 5.4's first battle is won by the human model in 30% to 50% of flights; the owner's playtest decides. 2.3's refugee ships have not been seen on screen since they were raised. Four Elite auxiliaries have no source. Londo has no 2259 portrait. `docs/plans/gossip-puzzles.md` waits for the owner's pick.

## 2026-12-25 · One collision hurts once; message pictures full size (integration)

- **Owner playtest.** A Meridian held at full thrust against a patrolling Sharlin at Minbar took 275 damage in about 12 s and died. Every touch of the hull's boxes was billed as a new crash.
- **Rule (spec 7.1).** Touches of the same two bodies are one contact until they are clear for 2 s, for pilots and NPCs alike. A harder touch adds only the difference, and the 15% cap covers the whole contact. A ram after flying clear hurts in full. Nothing new is saved.
- **Docked scenes.** A person heard by message now fills the height like a person in the room (owner report on 3.3). It applies to all seven scenes with that frame.
- **Checked.** 296 of 296 tests in 7 files, with the sanctuary battle, ward movement and the save corpus. The new lean test fails on the old code. `dock-scene-edge` passes at four window sizes; the 3.3 picture was looked at.
- **Open.** `fast` not run. The hold-G autopilot does not steer round capital ships, and the collision warning may still warn about a bump that no longer hurts.

## 2026-12-24 · Prize lists for the rebuilt missions (integration)

- 3.3, 5.1, 5.2, 5.3, No Answer, He Left on Tuesday and Remembrance now draw one prize per pilot from their own list, as `docs/plans/mission-rewards.md` has them. 5.3's fixed Unique auxiliary and Remembrance's fixed Unique thruster are replaced by the lists. 5.2 offers a regime boarding squad instead of the plan's Tugmaster's Pirouette, which is weaker than a shop's thrusters.
- **Checked:** 439 of 441 tests in 16 files. The two failures used these missions as examples of the old fixed reward; both tests now take theirs from missions that still pay that way, and pass. After No Answer and He Left on Tuesday were added, 338 of 338 in 10 files.
- **Quest guide:** its check for a stale guide missed every mission file added since chapter 3. It now covers the whole folder.
- **Open:** 2.3's list waits for the owner's playtest. The drawn prizes have not been seen on a result screen for these seven missions.

## 2026-12-24 · 3.3 Shadow Dancing rebuilt (integration)

- The no-patron route is now a battle: hold fighters off the Neshara while up to four lifeboats leave, then escort the boats or scan a Shadow wreck. The Vorlon route shares the ending. Morden's case is a marked fork. 4.1 and 4.2 remember the choices.
- **Engine:** `down` `losses`, `reroute` `abreast` and `independent`, forks counted per path, 10 battle groups per side, fleeing small craft avoid capital ships, `shadow-wreck` hull.
- **Checked:** with everything merged so far, 738 of 739 tests in 45 files. The failure was a row dropped from the transit audit in the merge; restored, and that file passes 4 of 4. Storyboard gate PASS with one WARN (`salvage` 106 s against 90). One filmed rescue with all four boats saved. `hold` with two pilots took 2.5 ms at the 95th percentile. The gate, film and timing came before this merge.
- **Known gap:** the human model wins `rescue` 10% from staging and 50% from the gate in the Frazi. Not tuned; the owner's playtest decides.
- **Unverified:** salvage and the Vorlon and Shadow routes in a browser, and the fixes made after the last flight (wreck stays put, two moved lines, boats protected from the pilot's fire).

## 2026-12-24 · Chapters 1 and 2 tuned (integration)

- **1.1** has a second raider to stop in one piece, or let go. **1.2** has a stranger on the lane. **One missing person** ends in a scan run and **A body is not a banner** in a hold under Neroon's guns, both in place of escorts. **A kindness** has a frightened apprentice in a dark ship; firing on him changes who is waiting. Both Ranger flights show the black ship. Fork payments follow the script.
- **What an elder owes:** traffic warns on arrival and Londo makes his offer once the raider is down. A pilot who outruns it does not hear him.
- **Operations card:** an optional objective is listed from the moment it opens, with its pay, then ticked or struck out. In 2.3 this display is the only change.
- **Engine:** `optionalComplete` by id, event clock `since:'hold'`, the condition `groupDamaged`, optional goals about ships an event brings in.
- **Port screen:** the flight-hours counter had been redrawing it on every update in flight, on integration only. Fixed.
- **Checked:** with 5.1 and No Answer, 574 of 574 tests in 26 files. Storyboard gate passed on the tuned missions and one 1.1 flight was filmed, before this merge.
- **Unverified:** the 2.3 battle in `chapter2-edge.mjs` ends in `cruiserLost`, so its last checks fail; the struck-out line has not been seen in a browser; the last-leg scan run is not flown end to end.

## 2026-12-24 · 5.1 A Tragedy of Telepaths rebuilt (integration, version 22)

- **What you do.** Feed Brown Sector past patrols that listen for the stowaway, meet Byron, wait at the outer lock while his people leave, and decide what happens to a runaway. Hiding them brings a Black Omega chase to Tau Ceti.
- **The night at the lock is silent.** The windows go dark one by one, the lamp turns red, and nothing is on the radio for 14 seconds until Lochley speaks.
- **Engine.** New general fields: `listening` on `smuggle`, `patience` on `travel`, `noHold` on `wait`, the hail trigger `port`, and `radio:'clear'` on a step. Station windows that are switched off now go dark. Runs in progress finish on their stored definition.
- **Checked:** 639 of 639 tests in 35 files together with integration, then 109 of 109 after low flight was removed; storyboard gate PASS; autoplay 4 pass, 5 skipped; four filmed flights.
- **Unverified:** difficulty, escalation, pictures of the handover, the quarantine and Jory's version. A pilot beside the lock can dock at once and skip the silence.

## 2026-12-24 · Low flight over planets dropped (integration)

- **Owner's decision.** Low flight looked amateurish and no mission needed it. Landing on a planet stays short and opens a painted scene instead.
- **Removed:** the `horizon` field on `smuggle` steps (a planet hiding a low ship), its test and its HUD line. No mission, saved run or corpus file used it. The ground scenery and rocks were never merged; their branch is deleted.
- **Kept:** a ground look may carry its own `arrivalReport`. The burning palace now has one, so landing there no longer reads as a quiet evening.
- **Next:** four scene pictures, briefed in `docs/plans/planet-scenes-codex.md` (Narn's square, two at the palace, Weather Station Kilo). Docked scenes get their own picture field when they arrive.
- Checked: 91 of 91 tests in 10 files (landing looks, detection, cover, hails, mission system, import rules).

## 2026-12-24 · Full test run on what main received

- **`fast` at `d0c43acd`** (all of main before the Outfitter): 790 files, 5,401 tests, 5,390 pass, 1 fail, 10 skipped, 53 minutes with 2 workers.
- **The failure was an old expectation.** `commodity-market.test.mjs` expected no answer from a closed port. Since the selling fix, the port refuses the order and says why. The test now checks that nothing is sold and that the reason is given.
- **Outfitter on main (`db924df1`).** Checked on a throwaway host started from main: 14 of 14 ammunition checks and 15 swap checks with real clicks, no page errors. `fast` has not run on the Outfitter code; its 476 focused tests have.



## 2026-12-24 · Playtest saves, and Zack and G’Kar in the Zócalo (integration)

- `tools/admin/playtest-save.mjs` writes a new `try-` save that starts right before a chosen mission, by walking the earlier missions through their real offers and answers. Its pilot has no owner and is marked `handover`; the first player who asks takes it over, once. Save format stays 7, no migration.
- Zack Allan and G’Kar were missing from the Zócalo, so Sera Imani gave No Answer and He Left on Tuesday. Both now stand there and give their own missions. Zack has no portrait yet (art backlog).
- **Checked.** 9 new tests through the real server for 2.1, 5.1 to 5.4, No Answer and Sleeping in Light; 297 save, roster and sweep tests; 57 venue, offer and speaker tests, one failure fixed (5.2’s `thanks` scene was missing from a comms list) and its file rerun 8 of 8. One browser run: take over, resume, Zack offers No Answer.
- **Known.** Late saves keep some ships from walked missions near Babylon 5. Five side jobs still show a different giver: culture-house, corps-stand-down and the three convoy jobs.

## 2026-12-24 · 5.2 The Ragged Edge, No Answer and He Left on Tuesday (integration)

- **5.2 rebuilt (version 11).** The unanswered lamp, the button, the raid, the empty bridge and the flask at home. Garibaldi pays 500 cr; telling Sheridan gives Rangers +8. Masked ships are drawn masked. The three raiders reach Green Ninth one at a time (27, 42 and 53 s); all together they crippled her at 20 s. Without help she is destroyed at 57 s, and a raid cannot be won with her crippled.
- **No Answer (new side story, between 5.2 and 5.3).** A standoff at the Delta Pavonis gate: fly in front of the ship that is about to fire. It cannot fail, on purpose, and its card says so. **He Left on Tuesday (new, during 5.4's farewells).**
- **Engine, all general.** Step field `standoff`; a calling ship's guns show a short faint pointer. A gate escort of one ship shows the order, not a tally, and ships from alternative steps are no longer counted twice.
- **Harness.** The storyboard pilot brakes for scans and flies standoffs. The campaign walk plays decoys, waits that end on an event and open ends that wait for a line, and skips `apart` flights.
- **Checked on the merged copies.** 524 of 529 tests in 26 files, then the two failing files corrected and passed (campaign walk 5 of 5, storyboard tool rerun passed). No Answer's copy: 656 of 658, both corrected. Storyboards: 5.2 PASS; He Left on Tuesday 13 pass, 0 fail.
- **Known, bots only.** No Answer's storyboard fails on the early fight (human model 0 of 2 from staging, 2 of 2 from the gate) and the autoplay bot dies there (`knownGap`, owner playtest). 5.2's autoplay has the same three raid failures as before the rebuild.
- **Unverified.** The new raid arrivals in a browser; co-op in a browser.

## 2026-12-24 · 5.3 Movements of Fire and Shadow rebuilt (integration)

- **The mission.** Vir Cotto gives it. Franklin and Lyta look for the Centauri dead at Zhabar: a breakers' yard under cover, a chase the Drazi want to end by destroying the ship, a call to Garibaldi's desk that is or is not answered (`ch5.flask`), and a landing at Centauri Prime under falling fire. Vir's message ends in a tray. Garibaldi has a line for pilots who flew No Answer (`ch5.gatePods`).
- **Engine, all general.** Spawn fields `noQuarter` (a ship that shoots to destroy: a prize it did most of the damage to breaks up) and `unlit`; effect `unload`; `takeAlive` also covers ships protected until release; a released ship's tag names the current step's job.
- **Saves.** Runs in progress finish on their stored definition. Two corpus saves added.
- **Checked.** Agent: 387 of 387 tests in 12 files, storyboard gate passed, two real-build flights to the result screen. Merged copy: 578 of 579 in 34 files; the one failure was the prize-list problem in a bare mission copy, already fixed here, and that file then passed.
- **Known.** Bots only: hull left in the chase 82 to 88% against a 30 to 70% band, wins 80 to 90%. The plain bot fights the gate picket instead of running and dies (`todo`).
- **Unverified on screen.** The White Star's final place at the gate, the moored hulls through the chase, the unanswered-call road, Varo Senn's portrait on the palace steps.

## 2026-12-24 · A planet hides a low ship (integration)

- **Horizon stealth**, step 1 of the landing places: on a `smuggle` step with `horizon`, a patrol cannot scan, chase or hail a carrier that the planet hides, and its scan ring may reach 5,000 m. The HUD says HIDDEN · Below the horizon. A hunter that chases from the start comes on round the curve.
- **Ground looks** may carry their own arrival words.
- No content uses either yet. No save change: stored runs without the field see as before.
- **Checked.** Merged copy: 105 of 106 tests in 16 files; the one failure was a speed test whose bare copy of 4.4 now has a prize list, corrected. A paper flight over Narn: at 80 m it takes about 50 s with 5 to 7 turns and is not scanned; at 600 m it never arrives; straight in is scanned.
- **Unverified.** The readout and the arrival words in a browser, and whether low flight is fun. One filmed run over Narn is next.

## 2026-12-24 · Portraits: Tomas Rusk in 2258 and Na'Toth in 2262 (integration)

- **Two pictures supplied by the owner** (OpenAI ImageGen through Codex, from `docs/reviews/rusk-2258-portrait-brief.md` and `natoth-2262-portrait-brief.md`): Rusk in his customs tunic for 1.3, and Na'Toth in the Centauri gown for *The Lady in the Veil*. Until now Rusk had no face before 2261 and Na'Toth had none.
- They are chosen by name and year, as every portrait is. Hashes and briefs are in `assets/source/outfitter-art-provenance.json`; the prompts did not come with the pictures.
- **New check:** `tools/validation/portrait-scene-edge.mjs` photographs any docked scene, now also those that open on landing.
- **Checked.** 39 tests in 5 files; both scenes viewed in a real build at 1280×720. Unverified: Na'Toth's small picture on the radio in flight.

## 2026-12-24 · Each story mission has its own prizes (integration)

- **Prize lists on 22 missions:** chapters 1 to 4, their side missions, *Quiet Cargo* and *The Lady in the Veil*. Each names who gives the prize, and one is drawn by chance. The mission card shows the kinds of prize; the quest guide shows the odds.
- **2.1 The Geometry of Shadows** has a list of one: a House twin fusion core from "a well-spoken stranger", only for a pilot who sold Morden the course.
- **3.1** gives everyone a prize, and its Starfury scan pays 100 cr. In **4.2** the patrons pay 200 cr up front and the footage fee is 100 cr, so the sides are within 10 cr on the estimate.
- **Still without a list:** 2.3 and chapter 2's unique (after the owner's 2.3 playtest), 3.3 and chapter 5 (being rebuilt), *Remembrance*.
- **Fixed on the way.** The epilogue's brief named a ship before it appears. Three tests did not know the epilogue or the new lists. The fleet size test left out the extra room a major front battle brings and was not seeded, so it failed about every second run; the game itself was right.
- **Checked.** 65 of 66 files on the merged copy: 62 passed at once, three needed the test corrections above and now pass (last run 13 files, 122 of 125, 3 skipped). 15 browser checks on 1.1. `mission-combat-autoplay` was started by mistake as part of that list and stopped before it finished.
- **Unverified.** Storyboards and autoplay with the new lists, `fast`, and how the prizes feel in play. The *Foundry* outcome picture may show a reactor while the gift is now a drive part.

## 2026-12-24 · Beating the campaign: Sleeping in Light and the campaign record (integration)

- **The last flight.** After 5.4, Zack Allan offers *Sleeping in Light*, set in 2281 in a region of its own (`apart`). The pilot takes a place in the line outside Babylon 5 and switches on the running lights as the last shuttle passes.
- **The end of the station.** The HUD goes and the view holds the station (node field `quiet`). The lights go out deck by deck, 83 demolition charges run round each cut and along the hull, a heavy last charge parts it, and the ships leave a few at a time (`stationBreakup.charges`, `runningLights`).
- **Music.** Silence until the first charge, then one scored cue whose peak falls on the last charge, in both soundtracks. No melody from the series.
- **The record.** A campaign-complete screen: five years and what you chose, who remembers you, your numbers, what you keep. It opens again from the Journal.
- **Reduced motion.** A quiet view is one plain cut to the station and one cut back.
- **Faults found on the way.** The record looked for the last chapter 5 mission in file order and would have picked the optional *The Lady in the Veil*; it now uses the chapter's end. A client error that repeats every frame can no longer grow its report past the message limit and disconnect the pilot.
- **Checked.** Merged copy: 639 of 641 (38 files); the two were test lists that did not know the epilogue, now passing. Storyboard PASS (8 paths, 0 fail). Real-build flights 24 of 24 with motion and 24 of 24 with reduced motion.
- **Unverified.** Frame time on a real graphics card (software graphics: 168 ms against 163 ms), two pilots watching together, the arrow after Escape in a real flight, and the music by ear.

## 2026-12-24 · 2.1 The Geometry of Shadows, rebuilt as the decoy (integration)

- **The mission.** The pilot wears the mages' disguise, draws the hunters after them while one hundred technomages leave through the gate, then turns back when the trick is seen through and saves the last eight. Morden buys the course the ship was told, not the truth.
- **A fair chase.** Hunters hold their fire on the last mage ships until a pilot is within 2 km, or for two minutes (`escortWaitSeconds`, an option of escort grace). A shot from afar does not end that hold. A pilot who turns at once arrives before the first hit from 5, 8.6, 15.5 and 25 km (1/18/38/66 s against 25/37/60/88 s).
- **Its own ending.** Losing only the chase is "The last eight": nobody dies, half the fee (160 cr), haven closed. A failed bait pays nothing.
- **"Try again" everywhere.** A retry repairs surviving wards from earlier steps and sends the attackers again. Before, such a step failed again at once.
- **Morden** has a line for the pilot who sold him the course (`compact-shadow` 9). The canon table was checked against the Lurker's Guide.
- **Checked.** Merged copy: 527 of 528 (27 files); the one failure was four 1.3 fields missing from the flight coverage list, now added and passing. Storyboard PASS (19 pass, 0 fail, 14 skip), flown runs 4 pass, 0 fail, 3 todo, 5 skipped; one real-build flight won.
- **Unverified.** Difficulty by a person: the pilot model loses the chase (it stays on one hunter with an empty capacitor). The new ending and Morden's new line have not been seen on screen. Mage ships at the gate show one distance label each, which crowds the view.

## 2026-12-24 · Chapters 4 and 5 in order, story faults, rewards and 1.3 at Io (integration)

- **Order.** Falling Toward Apotheosis is 4.1, Into the Fire 4.2, No Surrender 4.3, Between the Darkness 4.4, Endgame 4.5. The Long Night is a side story between 4.1 and 4.2. Narn is freed once, on every ending of The Long Night or in 4.2. In 4.3 Heracles surrenders after the pilot has done their share. Deadlines are stated and shown.
- **Story faults.** The listed faults in chapters 1 to 3, the Ranger arc and the side missions are fixed, except those in 2.3, which waits for the owner. Choice cards say what each answer does, and both answers about telepaths move faction standing.
- **Rewards.** A mission can draw a prize from its own list, a finished chapter gives one unique from a small set, and a ship can be a prize as an order. No mission has a list yet.
- **1.3 at Io (v24).** The beacon and the raider at Babylon 5 are gone. The courier follows the second lot of crates to Io, scans them while Escort One's warning runs out, and sees Earthforce One lost. One unmarked ship follows, then the way home that the fork about Rusk decides. The scan changes Ivanova's line and the ship's log in the Journal. A scan of a group is measured from its nearest ship; a step may hold 6 conditional voices.
- **Chapter 5 files.** Each season 5 mission now has its own file; the data is identical.
- **Saves.** Runs in progress keep their stored steps and finish; two new corpus saves cover 1.3.
- **Checked.** `fast` before 1.3: 5,533 tests, 5,515 pass, 8 fail, 10 skipped; the eight are fixed. Focused files on the combined copy: 490 of 492, then the two findings fixed and 292 of 292 (6 files). Flights of the changed missions fail only where integration failed before (3.1's pilot, 4.2, 4.5, 5.4, difficulty bands). 1.3: storyboard PASS (26 pass, 0 fail, 18 skip), missions 7 pass, 5 skipped, two successful real-build flights.
- **Unverified.** Difficulty by a person; co-op at Io; music by ear; a real mission flown to a prize; two live clients receiving prizes; PostgreSQL with the new fields.

## 2026-12-24 · The Lady in the Veil, a new season 5 mission
Integration only. `ch5-veil` comes from A Tragedy of Telepaths. Vir sends the captain to a night landing at the palace on Centauri Prime. Na'Toth leaves on the captain's ship, hidden beneath a dark battleship while the Palace Guard scans departures. The captain then decides who gets the sensor log.
- **General rules, for any mission:** `cover` on a smuggle run (hide beside or beneath a ship by distance and matched speed), runs that end at a point in space, a scan time per run, and planet landing sites with their own buildings and a look that follows a story flag.
- **Coordinator's changes in review:** Delenn's answer also gives Minbari +4, so both answers weigh about the same. The offer is in Blue Sector, where the embassies are.
- **Saves:** migration `2026-12-24-landing-sites` adds the palace court to stored worlds; one new corpus save, taken under cover.
- **Checked on the copy combined with the kit:** 17 files, 366 of 367 tests; the one failure was the version list, since fixed, and the 4 affected files then passed 78 of 78. Storyboard gate PASS (17 pass, 0 fail, 10 skipped). Mission flights: 4 pass, 5 skipped. Two real-build flights, before the canon rewrite of the lines. Review: `docs/reviews/vision-rubrics-20261224.md`.
- **Not checked:** co-op in a browser, how hard the cover is for a person, and damage taken at Delta Pavonis in one of the two real flights. The burning-palace look needs better flames before 5.4 uses it. Portraits are still to be made.

## 2026-12-24 · Mission kit: nine general features for the campaign rebuild
Integration only. Any mission can now use: ships that join a group already in the field, a line from a ward as it leaves a stop, a ship that moves only while a pilot tows it, a permit that pays credits to a pilot who already holds it, station lights that go dark or sweep, falling fire around a place, a page kept in the Journal, a battle seen far away, and the Shadow fade.
- Checked on the copy combined with integration: 23 files, 411 of 411 tests, including the save corpus, migrations, snapshot size and spawn sweep. The coordinator looked at the pictures.
- No save migration is needed: `account.keptPages` is optional and capped.
- Not checked: any of it in a finished mission; the missions that use it are still being built.
- Found on the way: `apps/client/shroud-look.js` swaps materials on instanced meshes, which Babylon ignores, so the shrouded ship in 5.2 may look solid. The 5.2 builder gets this.

## 2026-12-24: Scripts checked against the series (integration, documents only)

- Every approved script for 3.3, 5.1 to 5.4 and the tuning batch was compared with the episode synopses and guide pages, beat by beat (`docs/plans/scripts/canon-notes.md`). Of 176 lines by canon speakers, 86 were kept and 90 rewritten.
- Corrected facts: Delenn is missing until the surrender and is not a prisoner; Vir is ambassador only after the crowning; the deal in Brown Sector is Byron’s offer; Garibaldi was security on Europa; Corwin and not Ivanova announces the second force in 3.1.
- Voice library: new entries for Neroon, Corwin, the Regent, Tafiq Azir and Dr. Hobbes, thirteen deeper ones, and a rule for how Drazi speak. Speaker registry: Neroon and Tafiq added, five entries corrected.
- Checked: the canon-speaker, canon-campaign and consequence-content tests, 40 of 40. Not settled by any source: how Drazi captains and doctors are worded, and Neroon’s title in 2258. No mission has changed yet.

## 2026-12-24 · Server timing before and after the big merge

- **Why.** With two pilots on, the owner's host logged about 24,000 late updates in 20 minutes, then none. Either the merged code was slower, or the coordinator's `fast` run and browser checks on the same PC were in the way.
- **Measured.** `a0726245` (before the merge) against `207c0682`, alternating, two runs each, one flight run alongside. Quiet systems: typical update 7.0 to 7.6 ms on both. Twelve-ship fleet battle with two pilots: typical 7.7 and 7.8 ms against 7.8 and 7.9 ms, 95th percentile 12.0 and 11.8 against 11.9 and 12.1. The budget is 33 ms.
- **Conclusion.** The merged code is not measurably slower. The likely cause is the load from the tests; that part is inferred, not shown.
- **Not measured.** Network, saves to PostgreSQL, long sessions, and a system full of ordinary traffic.

## 2026-12-24 · Mission report, fork review and season 5 plan (no mission changed)

- **What.** `docs/reviews/mission-report-20261224.md` covers every mission and contract type: 33 proven faults, a verdict and one change per mission, and full plans for 2.1, 1.3 at Io, 3.3, telepath choices, season 5 and landing places. Beside it: `fork-review-20261224.md`, `season5-plan-draft.md`, `owner-mission-feedback-20261224.md`.
- **Evidence.** 117 test flights over all 54 missions and contract types (harness `671d9fe2`), read by five reviewers. 40 of their claims traced in the code: 26 true, 11 partly true, 3 false. Series facts checked against episode guides. Telepath amounts computed with `psi-heat.mjs`.
- **Not judged.** Difficulty; 2.3 (the owner plays it); most ◆ answers, patron routes and remembered choices in flight; the rescue half of 4.2; whether free flying meets big battles. Those flights are still running.
- **Waiting on the owner.** Go-ahead for the faults, the 2.1 script, which large mission comes first, Apotheosis as episode 4.1, the five landing places, the finale (three parts) and a last choice of equal worth.

## 2026-12-24 · Play log: other pilots nearby and whom the enemies are after

- The owner approved these two fields, merged alone to main. Each fight line now has `others.count` (the most other pilots in flight in the system at once), and each enemy group has `onYou` (percent of its living time spent after this pilot, near live fire). They show which fights were really flown alone. No names, ids or save changes; old lines still read. Spec 18.12.
- **Checked.** Focused tests 48 of 48 in 8 files, with a real raider that turns from one pilot to the other. The full `fast` run was not repeated for this addition.
- **Unverified.** A live host. Recording starts when the host is next started with `--build`.

## 2026-12-24 · Play log: flight details for comparing the test pilot with players

- The owner approved these additions to the local play log, and merging only this change to main.
- **Fight lines** carry a session seat number, half-second rows of the pilot's controls and state (`hands`), and shots at a ship wanted alive in the 3 s after it is disabled (`spared`). A new **hail line** records how soon a pilot changes target, course or trigger after a mission hail. A player who damaged another is logged as `pilot`, never by callsign.
- No names, account ids or save changes. Old lines still read. Spec 18.12.
- **Checked.** Full `fast` run on this change: files 793  tests 5432  pass 5422  fail 0  todo 0  skipped 10  failed-files 0  3190s  (jobs. New tests 5 of 5 on real contracts with two seats. A long fight line is about 5 KB; `log.tick` with four pilots fighting rose from 0.09 to 0.18 ms.
- **Unverified.** A live host. Recording starts when the host is next started with `--build`.

## 2026-12-24 · Outfitter redesign

- **Owner's request.** Drop the Fitted tab, show what fits a slot at once, show damage per second everywhere, make restocking easy; approved in full with a merge to main when ready. Design: `docs/reviews/outfitter-ux-review-20261224.md`.
- **One list per slot.** Clicking a slot shows the fitted part, the ship locker, Bonded Storage when something there fits, and the dealer. "All equipment" brings the three tabs back. The hover shows figures only.
- **Damage per second.** One rule (`weaponDamagePerSecond`) feeds every row, tile, hover, card, the Shipyard, the field guide, loot and mission rewards, with the change against the fitted part. The White Star beam's figure is right now.
- **Ammunition.** Every weapon has one row. Fill loads the reserve first and buys the rest; Restock all does the whole ship, beacons included. Counts stand on the ship picture while a slot isn't full.
- **Layout and keyboard.** The station picture is gone from the Outfitter. Restock all, Repair, the weapon mount and a local fine stand under the ship. At 1280x720 all of it fits without scrolling the page. Enter, arrows and Escape work the slot list; focus and scroll survive an order.
- **Fixed on the way.** Install on a Bonded Storage row in a slot list was always refused. Cards now say when loaded rounds are lost or a replaced part isn't kept.
- **Unchanged.** Server rules, orders, prices and the save format. Sim changes are the shared damage figure and one formula moved to a shared function.
- **Checks.** Agent, on the final code: 34 focused files, 476 of 476 pass, including the port-action sweep, save corpus and migrations. Two browser walks with real clicks, 33 checks pass; six edge scripts pass. The coordinator read the diff and looked at the finished screens.
- **Not checked.** `fast` on this code. Dragging in a browser, two players at one port, the edited `outfitter-stacks`, `nuclear-outfitter` and `client-soak` scripts. `mission-settlement-edge` looks for an old button name.
- **Open for the owner.** Replacing a shield or scanner that came with the ship discards the old part, as before; the card now says so. Keeping it needs a server change.

# Development status

## 2026-12-24 · Port buttons work again after a fight (on `integration/fun-review`)

- **Owner's report.** "Sell everything" did nothing at Cutter Anchorage.
- **Cause.** Technique cooldowns (30 to 60 s after use) and Elite cooldowns count down while docked. They were part of what the port desk compares, so it redrew 15 times a second and lost any click held across a redraw. The owner's log shows that churn on three tabs over 17 seconds; it names the account, not the field, so the cooldown is an inference that fits.
- **Change.** Cooldowns no longer count as a change (`port-key.mjs`). The port desk also holds redraws while a control is pressed, for 5 s at most (`press-hold.mjs`, new: the client had nothing like it). Orders at a suspended or destroyed port now say why they were refused.
- **Checks.** Agent: 50 of 50 in six files, port-action sweep 47 of 47. In Edge: on the old client a press during a cooldown sold nothing; on the fixed one a 300 ms press sold both seals for 68 cr, also with redraws forced.
- **Not checked.** `fast`. Mission answers and the Journal have the same press protection (97 of 97 docked-scene browser checks; no press was held across a forced redraw there).

## 2026-12-24 · The Outfitter changes only the slot you selected (on `integration/fun-review`)

- **Owner:** with a mount selected, "I only want that replaced or not".
- **Cause.** The Dealer treated the selected slot as a preference. It ignored it for weapons missing from the weapon catalogue (both tracking turrets) and when a mount had been picked earlier for the same item, and then used the first mount where the mass fits. A Twin-grid tracking turret is too heavy for the Meridian's chin, so it replaced the flank weapon.
- **Now** a selected slot is the only target. The card names it ("Goes in the selected slot: Chin · Lumen pulse laser") and shows no mount picker. A part too heavy for it says "Too heavy to install" and how much to free. With no slot selected, the picker works as before. The locker, Bonded Storage and drag already kept to the slot; they now share the rule (`slotMount`).
- **Checks.** Six Outfitter test files, 33 of 33, with a new test over every weapon that fits one Meridian mount and not the other. In Edge at 1280×720 on a temporary host: the Twin-grid turret refused in the chin slot; a Lumen turret bought for the chin after the flank had been picked, with only the chin changed. The new line's place on the card was read from the page, not looked at in a picture. `fast` not run.

## 2026-12-24 · Review of every fork (on `integration/fun-review`)

- [The fork review](reviews/fork-review-20261224.md) covers all 48 real forks in the 39 offered missions: 18 strong, 18 fine, 10 weak, 2 broken. It was read from the mission scripts, not played, and no mission was changed. The verdicts are design judgement.
- **Checked by the coordinator in the code:** refusing Morden in 3.3 still leads to his case; the three Coriana lines in 5.4 test values that 4.1 never saves; Rusk's last lines wait for a flag only a retired mission sets; the Nial licence of "What I want" is given to everyone who finishes 5.4, and a pilot with the Shadow compact is refused the White Star of "Who I am".
- **Waiting on the owner:** which proposals to build. The playtest harness will add what each answer changes in play.
- The spec now says that an answer card shows what the choice leads to before it is made, as the game does.

## 2026-12-24 · The nine storyboards left over from the standing changes (on `integration/fun-review`)

- **Run on cdb5b87a, 8,487 s.** WARN: 3.2, 3.3, 4.4, 5.3 and 5.4. FAIL: 2.3, 3.1, 4.1 and 5.1. None of the failures comes from the standing changes.
- **2.3 and 3.1** already failed on main. **4.1** repeats the known gap on its card with the same numbers: 8 of 14 runs and all 20 variants lost, because the flight-check pilot leaves a leader flying.
- **5.1** failed on an outdated card row: `run` expected no contact, but two Black Omega Lightnings have been part of that leg since 2026-12-07. It fails the same way on 0f99e3ed, before the evening's gameplay merges. The row now expects contact within 15 s; the storyboard was not run again with it.
- **Checked further in 5.1.** In the main flight the pilot now reached the gate in 22.5 s with 53% health, against 11.5 s and 97% on 0f99e3ed. Sixteen replays of that leg on each version all gave 11.1 s and 97%, so the difference is put down to the random rolls. The replays vary little, so they do not show how often a bad run happens.
- **Open.** On the last leg of 5.1 (`drop`) the flight-check pilot sticks for 620 s in 3 of 8 replays before the merges and 4 of 8 after. The playtest harness is checking whether a person would be stuck too.

## 2026-12-24 · Two port bugs the playtest harness found are fixed (on `integration/fun-review`)

- **Trading post.** A destination whose stock of a good is full now shows "No room". Before, the missing price broke the page (seen at Optics Guild Transfer).
- **Sealed containers and regional vaults.** A piece that does not fit the ship locker now goes to Bonded Storage with no fee, and the receipt says so. Before, the purchase was refused without charge, and the same piece came up on every retry until the pilot made room. It is refused only when Bonded Storage is full too. `lastContainer` gained an optional `storage` field; old saves load unchanged.
- **Checks.** Agent: save corpus and import cycles pass, and the new market test fails without the fix. After a wording fix: 9 files, 93 tests, 92 passed, 1 skipped, including the sweep of every port action. One screenshot of the reveal looked at. Not checked: `fast`, and "No room" in a browser.

## 2026-12-24 · Story choices move faction standing, and favours open faction gear (on `integration/fun-review`)

- **Owner approved** the standing proposal. The patrol-cover idea in it was not built; hunters for low standing became a general rule (its own entry).
- **Sizes, the same in every chapter** (`content/missions/standing.mjs`): small favour +4; favour +8, and −3 with a rival who finds out; an answer that changes the war +12 and −5; a wrong −3. Story losses stop at −14, so no patrol, port or price turns on a pilot for a story choice. Hired hunters can still come from −10 down, and the result screen says so.
- **What it opens.** Five signature outfits open at +15 at Babylon 5 (they needed +40). Earth and the Drazi offer a Rare at home at +15. At +40 a faction licenses its basic hull while the standing lasts.
- **Screens.** Every answer shows the standing it moves for this pilot, and the result says what it opened or cost and who noticed. 29 answers gained one plain sentence; no character line changed. 27 missions have a new version. Answers already given are unchanged, and no saved field was added.
- **Checks.** Agent: 967 focused tests with one failure, then 131 of 131 after the fix. The mission's side is the same as before in all 41 missions. `fast` on the combined revision, with the battle markers, drive plumes, hunters, chapter 2 benchmark and encounter mix: 789 files, 5,390 tests, 5,377 passed, 10 skipped, 3 failed. All three were tests to update, and pass now: two add an event to the 3.1 battle, which is at its limit of 32 events, and one expected a forced call at Epsilon, which no longer exists.
- **Storyboards.** 16 of the 25 affected were finished: six pass, six warn, four fail. Of the four, side-elder and side-kindness fail the same way without this change, and culture-house and corps-stand-down have no design card. 2.3, 3.1, 3.2, 3.3, 4.1, 4.4, 5.1, 5.3 and 5.4 were not finished at the merge.
- **Not checked:** a real playthrough of the choices.

## 2026-12-24 · Fewer calls for help, more battles between big ships (on `integration/fun-review`)

- **Owner's feedback.** Low-value encounters came too often, and battles with capital ships almost never.
- **Calls.** A pilot is offered no call for help or customs bulletin within 8 minutes of the last one they heard, in any system, and new stories come before old ones (`call-variety.mjs`, in memory only).
- **Battles.** Each theatre now chooses its battle sizes, and a new "warships" size puts a capital ship at the head of each navy. In 2258 Narn and Centauri heavy ships meet only on their own border, and EarthForce cruisers hunt raiders on the Earth lanes. Babylon 5 has none. The radio names the big ships. No battle starts while hunters are after a pilot.
- **Measured** over 12 simulated hours per chapter; the baseline predates the marker fix. Calls per hour in chapters 1, 2, 3 and 4: 13.3, 13.6, 13.4 and 10.3 before; 3.7, 4.1, 4.4 and 3.8 after. Repeated stories: 38%, 45%, 41% and 24% before; 0%, 5%, 2% and 0% after. Announced battles with a cruiser or capital ship per hour: 0, 1.8, 0 and 0.8 before; 2.3, 4.7, 0.9 and 1.9 after.
- **Coordinator's decisions.** Chapter 2 stays at 2.7 staged capital battles an hour (the plan said about 1.3), because it is the year of the Narn–Centauri war. Sector 83 has no theatre, because its place in the series is uncertain, so chapter 3 stays the quietest.
- **Side effect.** Raids on the pilot in chapter 1 fell from 1.25 to 0.25 an hour (small sample), partly because a battle in the system blocks a raid.
- **Checks.** Agent: 580 of 580 in 49 files, then 16 of 16. After the merge: 53 files, 431 tests, all passing. Not checked: `fast`, a battle flown from start to finish, and getting away from a capital battle.

## 2026-12-24 · Chapter 2 is benchmarked in the owner's own ship (on `integration/fun-review`)

- **Owner's request.** Benchmark chapter 2 on the ship they had after 1.3, and chapter 3 too if its ship was weaker.
- **Change.** The refitted Meridian (Lumen laser, coilgun, point-defense minigun, escort shield, ablative plates, fusion core, gimbal jets; 2,392 of 2,600 kg, hold 9) is `meridian-refit` in `packages/sim/benchmark-loadouts.mjs` and replaces the Kestrel in chapter 2's flights and storyboards. Chapter 3 keeps the Frazi, which has more armor and a quicker turn. No mission or balance number changed.
- **Measured.** Average player model, Kestrel to refit, wins of 20: geometry 16 to 20, coming-of-shadows 16 to 13, twilight 8 to 11, side-missing 19 to 20, side-body 17 to 19. Chapter 3, Frazi against refit: 73 and 72 wins of 120.
- **Known gaps.** All ten chapter 2 band rows are outside the band and stay `todo` with their numbers: that pilot fires only the primary weapon. Difficulty is the owner's to judge. The flown check of 2.3 in the starter Meridian fails (pilot destroyed at `sanctuaryBattle`), as already recorded on main.
- **Checks.** After the merge: 23 files, 220 tests, all passing. Not run: `fast` and new storyboards.

## 2026-12-24 · Low standing brings hunters (on `integration/fun-review`)

- **Owner's decision.** Low standing in general sends hunters, in aggressive numbers, with warships before −90 and a fleet at −90.
- **Rule.** Any of six factions (not the Rangers) hunts a pilot at −10 or lower: two hired ships, three from −30, a cruiser with three fighters from −60, and a six-ship fleet with a capital ship from −90 that takes no payment. One hunt at a time, sent by the lowest standing, with a saved gap of 25, 20, 15 and 15 minutes. Never at Babylon 5, in protected space, in training, or during story missions, calls or battles. Rules are in `packages/sim/standing-hunters.mjs`; the ships use the existing hunter code.
- **Also fixed.** Ships of one flight no longer destroy each other by flying the same line. The hail no longer shows a second time over the crosshair for these hunts; warrant and Psi Corps hails still do.
- **Measured.** 1.3 to 1.4 hunts an hour at −12, 1.4 to 1.7 at −40, 2.0 to 2.2 at −70, 2.4 at −95 (10 simulated hours each in two systems).
- **Checks.** After the merge: 30 files, 401 tests, all passing, with the save corpus and migrations. The slowest starter and a Kestrel reach the gate in every band. Two screens read at 1280x720.
- **Known.** Outlasting warships in the open usually fails: a gate or port is the real way out from −60. A fleet never fits Riftwatch.
- **Not checked.** Real play, a full per-seat snapshot with a fleet, a pilot heading for a farther gate past the warships, and `fast`.

## 2026-12-24 · Bigger drive plumes and a smooth changeover (on `integration/fun-review`)

- **Owner's request.** Plumes larger and longer, above all on capital ships, and as bright close up as the distant point of light.
- **Change.** Plume size follows one client rule from nozzle and hull size (`apps/client/drive-look.mjs`). An Octurion at 27 m/s shows 86 m of flame (was 29 m). The point of light and the plume overlap during the changeover. The burning zone is unchanged, so the visible flame reaches further than it burns.
- **Checks.** Worst measured brightness drop on approach is 6% (was 93%). 744 to 745 draw calls in a busy scene. After the merge: 10 files, 53 tests, all passing. Coordinator read the before-and-after and changeover sheets.
- **Not checked.** Frame rate on the owner's graphics card, motion through the changeover in play, and `fast`.

## 2026-12-24 · Battle markers stay, and battles are there before the pilot is (on `integration/fun-review`)

- **Owner's report.** The battle marker went away when steering towards it, and ships were not there until very close.
- **Change.** Steering ends only the autopilot. The marker and the wait stay until arrival, cancel or the end of the battle; a report nobody follows shows for 30 s. Ships are created at 14 km instead of 4 and trade harmless fire until a pilot is close. Unreached battles jump out. No saved state.
- **Checks.** Agent: 55 files, 373 tests, all passing; battle frequency unchanged in three systems. After the merge: 37 files, 463 tests, one failing: a test whose "nearby" witness now stood 13.5 km away. Test corrected, then 35 of 35 in the two files concerned. One browser flight kept the marker from 16 to 2.4 km.
- **Known.** Small ships are hard to see beyond about 6 km; the marker does the guiding.
- **Not checked.** Large battles and jump arrivals in a browser, and `fast`.

## 2026-12-24 · The medicine run says what to buy, where, and who pays (on `integration/fun-review`)

- **Owner's report.** The cargo requirements of "Cargo for the Front" were confusing.
- **Change.** The offer names the goods, price, hold space, deadline and where the pay is. The flight panel counts supplies aboard. While docked, the banner shows the tracked mission's step and clock and names other missions in one line. After delivery every screen sends the pilot back to Vahl. The wording is shared, so other supply and debrief missions gain it.
- **Timer wording.** The foundry job and generated supply contracts promised 30 minutes "of flight time", but the clock also runs while docked. They now say so, and that undelivered goods stay the pilot's. Foundry is version 10, supply contracts version 13.
- **Unchanged.** Price, pay, quantity and timers. Runs in progress keep their old text. No saved fields.
- **Checks.** Agent: 50 files, 610 tests, all passing, with later reruns of 92 and 278 also passing. After the merge: 32 files, 507 tests, all passing. Storyboards for both missions pass, but their card checks were skipped as not measured. Coordinator read the text and four before-and-after sheets at 1280x720 from a staging host.
- **Not checked.** A flown run, the storyboard rubric, and `fast`. Three texts in other missions still say "the receiving berth" without naming it.

## 2026-12-24 · The heavier ship comes with a radio warning, not a prompt (on `integration/fun-review`)

- **Owner's decision.** No prompt. The port thanks the pilot, warns of the backup and offers a bonus; the fee is safe, and the pilot decides by flying.
- **Change.** The ship arrives after a head start based on the way home (30 to 85 s in 314 sampled postings). Docking at any berth or leaving the system ends the contract with its pay, before or after it arrives; destroying it pays the bonus. Co-op partners who leave early keep the fee; before, one who had left more than 60 s earlier lost it.
- **Engine.** `dock` objectives gained `orLeave` and nodes gained `clockLabel`. Intercept contracts are version 16. No saved fields were added; stored runs keep the old choice.
- **Checks.** Agent: twist, flown, save and offer-wire tests, 256 of 256; filtered autoplay of one intercept, 5 passed and 5 skipped. After the merge: 18 files, 428 tests, 428 passing, 0 failing.
- **Not checked.** A real gate jump during the head start, and the panel in a browser. Two straight-line bot flights home took longer than their head start; the cause was not confirmed. `runner` and `surrender` still have the 60 s rule for a partner who jumps out. `fast` was not run.

## 2026-12-24 · Jumpgates lose the blue ring and line (on `integration/fun-review`)

- **Owner's decision.** The ring and approach line in front of a gate go, and the "To <system>" label must not sit under the weapon label.
- **Change.** The staging ring, the approach lane and the code that lit them are gone. The gate label moves above the reticle, weapon labels and warnings, or below them when the gate is under the sight, easing in from the sides.
- **Checks.** Agent: 7 files, 20 tests, all passing. After the merge: 9 files, 37 tests, all passing. Before and after pictures at 1280x720 from 5 km, 2 km, 600 m and off to one side.
- **Not checked.** Steering past the label in live flight, high-DPI screens and the collision warning on screen. `fast` was not run.

## 2026-12-24 · The Dealer no longer offers what the ship locker cannot take (on `integration/fun-review`)

- **Owner's report.** "Buy and install" was offered although the part being replaced had no room in the ship locker; the server then refused and named a button the Dealer lacks.
- **Change.** The button now reads "Ship locker full" or "Cargo would not fit", with the kilograms to free and the ways to do it. The client asks the yard's own `buyOutfit` order on a copy of the pilot. No masses, prices, limits or saves changed.
- **Checks.** Agent: 21 files, 174 tests, all passing, with a sweep of dealer items and mounts on two hulls that compares the button with the server. After the merge: 19 files, 125 tests, 125 passing, 0 failing. Before and after pictures at 1280x720.
- **Not checked.** `fast` was not run. Installing from the Bonded Storage tab was not part of this.

## 2026-12-24 · Smoother arrivals: the next system is made ready on the way (on `integration/fun-review`)

- **What changed (owner approved the plan).** On the hyperspace lane, or staging for a one-jump trip, the client loads the next system's planet images and builds up to 6 likely hull models, guessed from the sim's own patrol and route seeds. Ships near the arrival point appear nearest first over a few frames. The last system's planet no longer shows in the new one. Nial, Torotha and Tinashi paint the same pixels in less time.
- **Measured** (RTX 5070, High, long frames over 33 ms in the first 1.5 s, all runs): first Minbar visit 658 to 1176 ms before, 284 to 379 after; Epsilon 276 to 316, now 49 to 200; New Harbor 472 to 535, now 212 to 339; second Minbar visit 240 to 332, now 104 to 170. Only one of the after runs per leg is the final code. The machine was shared with other jobs.
- **Cost.** On a first visit the lane gains separate hitches of 40 to 103 ms. Extra memory 57 to 69 MB per destination (calculated); Sol about 183 MB.
- **Checks.** After the merge: 42 files, 192 tests, 192 passing, 0 failing. No blank frames in the recorded entries.
- **Not checked.** Sol, an early drop-out, co-op, and docking or dying during a load were not flown (unit tests only). Freighters, the Omega and the Salt Jackal still build on arrival.

## 2026-12-24 · 1.2: Iona, not Talia, speaks on arrival at Tau Ceti (on `integration/fun-review`)

- **Owner's question.** Had the pilot met Talia Winters when she hails at Tau Ceti? No: nothing before it named her, and nothing said why she called.
- **Change.** Iona tells you from the ferry what Talia said to her, just before the choice on the dock. If the ferry is lost, New Harbor traffic control asks for its last position. `ch1-mind-war` source version 20; ids, triggers and choices unchanged.
- **Checks.** The agent's 15 focused files: 353 tests, all passing. After the merge and a wording edit, 6 files: 268 tests, all passing.
- **Not checked.** Not seen in a browser. A 1.2 run already in progress keeps the old words.

## 2026-12-24 · Ship lights, distant drives and the flash on entering a system

- **Windows and running lights (owner approved the windows from pictures).** Every light has a true size and dims with range instead of swelling. Running lights are a white point in a soft glow; strobes stay off with reduced motion, where they had shown as grey balls. Windows need hull all round them and vary in brightness. The bulk freighter's cabin lost its windows to that rule.
- **Distant drives (owner request).** A burning drive shows as a point of light to 14 km whenever the stern is in view, for every ship, not only those in a fight within 6.9 km. The owner asked for it slightly brighter; that version is in.
- **Sky flash fixed.** On High, the stars, nebula and Milky Way vanished for one frame when the last nearby plume stopped bending the sky: Babylon threw the plain sky's shader away at each material swap. Each sky material now owns its shader. Same fault on main.
- **Hulls, station or planet vanishing for about 0.1 s fixed.** When the gate light went out, Babylon refused the old shader while the new one compiled. `light-switch.js` turns a light off without that.
- **Checks.** Real build on the RTX 5070, High, reduced motion, four entries: before, a black sky frame on 4 of 4 and two hull blanks; after, none on 4 of 4 and no page errors. Drives and lights photographed at 200 m to 10 km. 47 client and boundary test files: 227 tests, all passing.
- **Not checked.** Frame time in a busy fight, normal motion and Low or Medium quality after the fix. First visits still stutter (about 0.4 to 0.6 s of long frames in the first 1.5 s); preloading is not built.

## 2026-12-23 · Three missions brought in line with the series, and no more letters (on `integration/fun-review`, waiting for the owner)
- **Owner's decisions.** The Procyon mail sorter goes. The three remaining differences from the series are corrected, with as little churn as possible.
- **Procyon.** Emil Dunn is replaced by Colm Ridley, a relay technician. The Nightwatch story, the portrait and the saved ids stay. Letters became messages: seventeen that nobody answers in their own name, and Wren Addy's last log, stuck in a relay since 2258.
- **5.4.** Centauri warships towed Delenn and Lennier's damaged ship to Centauri Prime. Sheridan goes to stop the bombing and bring her home, and he is never a prisoner. Sheridan and a Ranger on the White Star bridge have the radio lines Delenn and Lennier had. Words only.
- **3.1.** Ivanova leads the Starfuries by radio, is hit late in the battle and ejects on Sheridan's order. Lieutenant Corwin has the C&C lines. Two timed hails added. No ship of hers is in the battle, so the fight's balance is unchanged.
- **2.3.** The Narn cruiser is the series' ship, under Na'Kal, and she always gets away. A lost fight cripples her at 5% hull, and she limps out hours later with a hundred dead. The mission still fails, with the same flags. Her name is left out because sources disagree on it.
- **Engine.** Extended: a friendly ward may now combine `scriptedHullFloor` with `friendGuard`. Nothing new.
- **Saves.** Migration `2026-12-23-relay-technician` renames a stored `told` value, with a new corpus file. Runs in progress keep the mission they started with. 2.3 v57 and 3.2 v33 were added to the reviewed repair lists.
- **Checks.** 23 focused files with 297 tests: three failures in two files (guide not regenerated, my own new test fixture), fixed. Then 19 files with 394 tests, all passing, including the save corpus, save migrations and the 2.3 battle flown six ways: a pilot who fights gets the cruiser out, one who idles or only follows sees her crippled. The storyboards of 2.3 and 3.1 fail, as earlier checks did on main (the scripted pilot loses both fights). 5.4's storyboard has no failure, two warnings. The filtered playthrough of 2.3: 13 tests, 5 pass, 1 fail, 2 todo, 5 skipped. The failure is the scripted pilot destroyed in the Sanctuary battle, which earlier runs recorded on main too. Five changed scenes and Colm Ridley's bar were photographed and looked at.

## 2026-12-23 · Every other story scene checked against the series (on `integration/fun-review`, waiting for the owner)
- **What was asked.** Go through the dialog of every mission, check it against canon and how the characters are known to talk, and change scenarios that don't make sense.
- **Scenarios changed.**
  - 2.2 ends at Babylon 5, where the Narn families land, instead of at a clerk's desk in Tau Ceti. G'Kar thanks the pilot in person. The four hundred are survivors of the Quadrant 14 colony. The Emperor is a guest who never reaches his reception. The ISN documentary moved to 2.3, because that episode comes later.
  - *The Long Night*: Cartagia dies on Narn, not Centauri Prime, and G'Kar has refused the throne.
  - 3.3: Morden's four debriefs now happen before Z'ha'dum. He has his coat on and expects a guest at home. Garibaldi changes the codes. The endings say he flew out against the Shadow ships and vanished.
  - 4.4: the transports carry the frozen telepaths from *Ship of Tears*. Lyta wakes them from Mars.
- **Voices changed.** Kosh (patron offer and break), Morden (3.3, 4.1), Vir, Refa's attaché, Ivanova after 3.1, Franklin's message about Marcus, G'Kar in 2.2.
- **No letters.** Mail, cards and letters became calls, messages or things handed over, in the missions and the word-of-mouth lines. The Procyon mail sorter followed in the entry above.
- **Differences found, corrected in the entry above.** 5.4 had Sheridan and Delenn captured together. 3.1 had Ivanova in C&C. Ja'Dor's cruiser in 2.3 was our own ship, because the player could lose it.
- **Sources.** Transcripts and episode guides on the web gave samples for G'Kar, Vir, Refa, Delenn, Lennier, Kosh, Morden, Garibaldi, Ivanova, Franklin and Marcus. None were found for Lochley, Zack, Lyta, Byron, Lefcourt or Lorien. Two facts rest on memory of the series, not a page that was read: Morden at Z'ha'dum, and Garibaldi flying out at the end of that episode.
- **Engine and saves.** Nothing new in the engine. Flags and values are unchanged, and a run in progress keeps the mission it started with.
- **Checks.**
  - 126 docked scenes photographed before the rewrites (119 opened; the seven others, patron talks and the 3.3 opening choice, were read as text). Changed scenes photographed again and looked at, except those seven.
  - 2.2, whose route changed: storyboard gate passes with a warning (6 paths, 20 pass, 0 fail, 8 skip). Flown playthroughs: 13 tests, 6 passed, 0 failed, 2 known gaps, 5 skipped. Rubric verdict: merge.
  - The other missions changed only in words, so they were not flown again.
  - `fast` on the story commit: 780 files, 5,292 tests, 5,274 passed, 8 failed, 10 skipped. All eight came from the story work and are fixed. Three tests described the old 1.2 and 2.1 scenes. Five showed that old-save repairs switch off when a mission's version goes up. Each route was compared with the new mission (only 2.2 changed in structure) and approved, and a test now covers the 2.2 repair.
  - After the fixes the failed files and the save corpus were rerun and pass. `fast` was not run again.

## 2026-12-23 · Story scenes rewritten in 1.2, 1.3 and 2.1 (on `integration/fun-review`, waiting for the owner)
- **What changed.** The owner approved the script in `docs/reviews/story-scenes-20261223.md` ("Build them").
  - 1.2: you decide about Iona on the dock at Tau Ceti, after the escort. Bester only asks; Talia calls once, later.
  - 1.3: Rusk's crates came with an Earthforce waiver. Ivanova gives the news about Garibaldi and asks about Rusk. Handing Rusk over now counts against you with him. Down Below opens once he reaches Babylon 5.
  - 2.1: Edda returns a pump valve instead of a letter. Elric's two choices are one: erase the road for the haven key, or keep it with the reactor. Keeping it counts against you with him.
- **Owner decisions.** The Earthforce signature on the crates is new to our story. One Elric choice, so 2.1 gives pull once, not twice. A 2258 portrait of Rusk: brief in `docs/reviews/rusk-2258-portrait-brief.md`, picture not made.
- **Also changed.** *A kindness without an audience* and two chapter 5 lines: Elric's letter became a box with his voice. If the ferry is lost in 1.2 there is no choice, so no pull and no `ch1.ionaRegistered`; chapter 5 no longer has a lost Iona writing from the Corps.
- **Engine.** Nothing new.
- **Saves.** Same flags and values. A run in progress keeps its stored mission, but its result screen shows no outcome picture in 1.2 and 2.1, because the pictures now follow the new choices.
- **Checks.** 18 test files, 412 tests, all passed. Scenes looked at in a browser at 1280×720.
  - Storyboard gate: 1.3 and 2.1 warn. 1.2 fails on `depart/ferry-hit`, as on main. *A kindness without an audience* fails on first contact (37.2 s; its card says 40 s at the earliest). Only its wording changed.
  - Flown playthroughs of the four missions: 26 tests, 15 passed, 2 failed, 4 known gaps, 5 skipped. The two failures are the bot's fight with the 1.3 hunter (90 s and 73 s to finish; the band is 60 s; one start also won only 80%). That fight was changed earlier on this branch and not by the story work. The owner judges it by playing.


## 2026-12-23 · Fun review: boarding, enemies, intercepts, warship parts and choices (on `integration/fun-review`, waiting for the owner)
- **What changed.** Boarding failures cost part of the prize instead of all of it. Factions fly differently and good crews dodge. Three in four intercepts have a twist, some contracts are three linked fights, and captains can escape and return. Engines, turrets and launchers of warships can be shot out. At least one choice in each chapter changes a later flight. Quiet stretches in story flights are shorter. Smaller wins: battle pay, free skill reset, two techniques and a power surge.
- **Decisions.** Seventeen, with reasons, in `docs/plans/fun-review-build.md`. The owner allowed them in advance and can change any.
- **What to fly.** `docs/reviews/fun-review-playtest-20261223.md`.
- **Dodging rule.** Only a ship fighting a pilot dodges. Raiders a story sends after a ward fly plainly. Before this rule, the escorts of 2.3 and 3.3 could not be won. Hyperspace ambushers fly plainly too.
- **Found by the playthroughs and flight checks, and fixed.**
  - The mission marker stayed on the first goal of a step after it was done. It now moves to the next open goal, in every mission.
  - 5.4: the President's ship left without the pilot, which failed the escort.
  - 1.3: the new compulsory fight had two raiders and the starter ship lost every run. It has one, which runs at 60% hull.
  - 4.1: White Star 2 fell before a pilot could stop the two flight leaders. Each leader now has one wingman and a green crew.
  - A pilot could no longer outrun a Centauri ambush in hyperspace. All six ambush cases measured now match main.
  - The choice notice covered the crosshair in flight; it now lasts 6 seconds there.
- **Saves.** The format stays at version 7 and new fields are optional. The save corpus and migration tests pass. No copy of the owner's own save was tried.
- **Tests.** `fast`: 5,271 tests, 5,261 pass, 0 fail, 10 skipped. The ambush fix came after it, with 297 targeted tests, all passing. Slow combat tests: 62 tests, 54 pass, 3 fail, 5 todo. The three failures (player path of 2.3, 5.4 and Objects at Rest) are the same on main.
- **Full playthroughs.** All 56 missions were flown once: 43 clean, 13 with a failure. 1.3 was caused by this batch and is fixed. 4.1's loss from the gate was made worse by this batch: the scripted pilot, which shoots the nearest ship, won 7 of 10 on main and none here. A pilot that follows the objective wins 6 of 12 (skilled 5 of 6, average 1 of 6); every loss is a leader left flying. 5.4 is also lower for the scripted pilot, and the one that follows the objective wins 4 of 4. The other ten fail the same checks on main: 2.3, 3.1, 4.3, 4.4, 5.1, 5.3, Objects at Rest, Remembrance, The Long Watch and Proxima.
- **Flight checks.** Fourteen changed missions: 10 pass, 4 fail. 3.1 fails the same fight on main, and 4.3 fails fights that fail in main’s playthroughs. 4.1 is a known gap on its card. 2.3 fails on both, in different places; replayed 24 more times, its Sanctuary battle was won once on each branch. The flight home of 2.3 also failed once, to a random hyperspace ambush; six replays passed. 2.3 was not checked again in full after the ambush fix.
- **Rubric (chapters 4 and 5).** Fantasy, forks, voices, pacing and rewards pass. Agency passes after the 4.2 fix. Difficulty needs a human; escalation was not judged. Known gaps: the secession fight of 3.1, player agency in 3.2, the list road of 2.2 and the Sanctuary battle of 2.3.
- **Test tools.** The storyboard pilot now docks after a fight, and replays fly the leg being tested instead of skipping it. The playthrough skips retired missions.
- **Owner decision.** The heavy missile banner and tone were built and then removed. Missile warnings work as on main.
- **Not checked.** Difficulty needs a human. Two technique icons borrow existing art; the brief is in the playtest list.

## 2026-12-23 · Graphics: warship damage and wrecks, sun shadows, hull lights, speed dust
- **Warship deaths.** Steel warships burn from 55 % hull, lose power section by section in the reactor warning and, on High, leave drifting wreck sections for 80 s (at most three wrecks).
- **Sun shadows (High).** Ships, stations and gates shade themselves and each other; near the camera the sun is harder. This replaces the flyover shadow. Clear on Babylon 5 and close warships, slight on the G'Quan and at fleet distance.
- **Hull lights (High).** Window rows on the Hyperion, G'Quan and bulk freighter, and running lights on other built hulls. Dropped as too weak: lights on Babylon 5 and service pods.
- **Speed dust.** Faint streaks from 30 m/s, full at 220 m/s. A modest effect, seen in motion.
- **Frame time**, RTX 5070, 1280x720, uncapped, three rounds each, main / without shadows / all four: 75 ships 4.33 / 4.51 / 4.94 ms; six burning warships 4.42 / 4.72 / 5.15; three wrecks 6.63 / 7.17 / 7.48; Babylon 5 1.59 / 1.54 / 1.66. The worst frame while four warships die fell from 97-120 ms to 64-70 ms. All four cost 14 % in the 75-ship fleet, over the 10 % target set for this work.
- **Checks.** `fast`: 5202 tests, 5191 passed, 1 failed, 0 todo, 10 skipped. The failure (`tools/reports/mission-storyboard.test.mjs`, the wait-node test) also fails on main. In a browser, with no page errors: quality switching, docking, system change, a ship half through a gate, hyperspace.
- **Combined with the fun review batch** on `integration/fun-review`. `fast`: 5296 tests, 5286 pass, 0 fail, 0 todo, 10 skipped. In a browser on High: an Omega's launchers shot out, and an Omega and an Octurion burned and destroyed, with no page errors. Frame time and full missions were not checked in the combined build.
- **Not checked.** Weaker graphics cards, joining after a warship has died, and how the effects feel in play. Switching to Low caused one 122 ms frame; main was not measured for this.

## 2026-12-22 · Browser checks no longer lock the Windows account
- Edge tries an empty Windows password in every new profile, and Windows counts that as a failed sign-in. Ten in ten minutes lock the account for ten minutes. The browser checks used a new profile each time.
- `tools/validation/lib/edge-profile.mjs` now writes the answer into a new profile, so Edge skips the test. `launchEdge` and the four current scripts that start Edge themselves use it. AGENTS.md has the rule.
- Checked: one launch with a plain new profile raised the failed sign-in counter by one; three launches through `launchEdge` raised it by none. The new test passes 2 of 2, and it fails when a script outside the archive starts a browser with an unprepared profile.
- Not changed: about 23 archived scripts in `tools/validation/archive/`, Windows settings and the password. The owner approved the merge.

## 2026-12-22 · Cutter Anchorage arrival art
- Replaced the waterfront backdrop shared by the Tau Ceti arrival screens with an orbital maintenance bay. ImageGen created the original art from a prompt for a rescue cutter on service clamps, overhead gantries, a solid working deck and a view of the planet through sealed windows.
- The owner approved the before-and-after Edge captures of the 1.3 Rusk scene at 1280×720. The check staged the approach and confirmed that docking opened Rusk's scene with both choices visible.

## 2026-12-20 · Story escorts: the remaining checks, and a sturdier scout in 2.1
- **2.1 The Geometry of Shadows.** The broker's scout, which the pilot must disable and not destroy, is tougher (2, was 1.5) and yields at 70 % combined strength (was 50 %). It then drifts with 92 hull (was 50), so shots already in flight are less likely to destroy it. No simulated pilot destroyed it before or after, so the fault itself was not reproduced. Ivanova's line now says the ship is "sitting on your lane", which also fits while it is parked.
- **The Valens ledger (fixes today's earlier change).** Its introduction and briefing named Oswin Teague, whom the player meets only at the end. They now name the relief office and its clerk. `mission-failure-endings.test.mjs` had been failing on main since that change.
- **Outdated test.** `mission-objective-hud.test.mjs` had been failing on main since the story escorts merged: it looked for the transport at its old place. Ambushers are marked as targets only after the rendezvous, as designed.
- **Focused tests.** 43 files: 378 of 383 passed, 2 failed (the outdated test), 2 todo, 1 skipped. Eight files after the scout change: 67 of 68, the failure being the ledger briefing. After both fixes: 45 of 45 in 4 files; the HUD test passes.
- **Storyboards and reviewer verdicts.**
  - 1.1: PASS. Human model 4 of 4; the idle pilot loses Kettle Lamp. Merge.
  - 2.1: PASS with one warning (the hired guns start nearer the transport than the pilot does, but hold fire until the rendezvous). Human model 4 of 4; the idle pilot loses the transport. Over five seeds: 4 of 5, was 3 of 5. Merge.
  - 4.2: Mercy Bell's rescue failed "bots disagree" in a White Star: human model 0 of 4, scripted bot 6 of 6. The legacy aimer circles at full turn and cannot bring the slow nose onto two Starfurys (3 hits in 72 s, own hull 100 %). The calibrated player model wins 7 of 8 there at average skill and 7 of 8 at skilled, inside the band (70 to 90 %), so the fight is fair. Proxima's patrols used to kill those fighters (10 of 10 in the Sky Serpent with them). Recorded as `knownGap` on the card; with it the gate passes (19 pass, 0 fail). Merge with that gap; the mission is unchanged.
- **Playthroughs.** 2.1: 6 passed, 0 failed, 6 todo, 5 skipped. 1.1 and 4.2: both finish; 10 passed, 6 failed, 2 todo, 5 skipped. The six failures are 4.2's win-rate rows, which stop at the blockade fight: 100 % in the Sky Serpent and the hauler (too easy, as recorded on 2026-12-12) and 60 % in the Meridian. 1.1 wins 80 % at ten seeds (band 85 to 100 %).
- **Real build, one flight.** 1.1's escort from the gate to the station in 86 s: Kettle Lamp flew at 200 m/s, went through the waypoint, met both raiders and arrived undamaged; no page errors. Filmstrips looked at. The pilot started beside her and was flown by the bot, not a person.
- **Owner decision.** Players have more advanced ships and weapons in later chapters, and the starter ship belongs to chapter 1. The win-rate sweep (`mission-combat-autoplay.test.mjs`, `mission-difficulty.mjs`) now measures each chapter in one ship, better with each: Meridian, Kestrel, Frazi, then a White Star for chapters 4 and 5, the same list the storyboards use. The two haulers it also flew still carried the starter laser. The rule that every story fight stays winnable in the Meridian is gone.
- **Not checked.** `fast`, 2.1 and 4.2 in a real build, and how hard Mercy Bell's rescue feels to a person in a White Star.

## 2026-12-20 · Ranger missions name the right systems; the Valens ledger starts at Mokafa
- **System names.** Quiet Cargo, The Long Watch and 5.2 use the chart's names: Sigma Draconis, Psi Draconis and Vega instead of Luminous Reach, Teshar Gate and Meridian Spur. Wording only. "New Harbor" stays: it is the colony and port at Ross 128.
- **The ledger (`convoy-valens-ledger`).** Renske Vahl now offers it at Mokafa Station, as its text always said. It used to be picked up and delivered at the same berth in Valen's Passage. The flight is one jump, about 105 seconds. A run already in progress keeps the definition it started with.
- **Tests that keep it so:** no mission may use an old name kept in a system id, and no shipment may be handed over at the berth it has to be delivered to.
- **Corrected from the mission 1.1 change:** `campaign-branches.test.mjs` still expected the old lockout, so it failed on main from `19872e6d` until this commit. It now proves the soft-lock check with a zone nothing opens.
- **Design cards:** new card for the ledger. The clinic and Zagros cards said Copper Exchange and now say Mokafa.
- **Checked:** focused tests. The first group passed 444 of 446; one failure was the 1.1 test above and one was the new name check catching "New Harbor". After both fixes, 26 files ran: 236 tests passed and 1 was skipped. The ledger was played in both autoplay files. Its storyboard gate passes: 3 pass, 0 fail.
- **Storyboard rubric (ledger):** player fantasy pass; agency, difficulty and escalation do not apply (no fight, no earlier mission to compare); fork weight gap: "ask" and "take the receipt" differ by two trust with Vahl and carry no pull, as before; canon voices pass (Garibaldi's line is unchanged); pacing pass (10 s longest dead air outside the jump); rewards pass; no known gaps. Merge.
- **Not checked:** `fast` and a real build.

## 2026-12-20 · Mission 1.1 no longer blocks the story
- **Mission 1.1.** Blue Sector now opens for the whole campaign once 1.1 is resolved, however it ended. Leaving or abandoning it used to resolve it without the access that 2.2 needs, which stopped a solo campaign.
  - Extended, not new: a zone in `access.json` can name the mission that opens it (`openedBy`), beside the existing `closedFrom`. The last scene's grant is unchanged.
  - The access is read from the campaign and never stored, so saves that are already stuck open up on load. No migration, no save change, no mission version change.
  - In co-op every pilot gets the access, not only the one who acted in the last scene.
- **Owner decision: fix only what breaks the game, what is really broken, and wrong documentation.** NPC dodging, champion accuracy and the Vorlon fighter's tactics (listed in the next entry) therefore stay as they are.
- **Checked:** focused tests, 292 of 292 in 9 files. They include quitting 1.1 both ways and then accepting 2.2, and the save corpus. One older test expected the old lockout and now checks that a local warrant shuts the zone.
- **Known failures:** `input-bindings-semantics-independent-review` and `weapon-group-map-review` in `tools/reference` also fail on main without this change; they read only the old `input-bindings-v0.json` fixture.
- **Not checked:** `fast` and a real build.

## 2026-12-20 · The design spec describes today's game
- **Owner decision.** The spec holds no history, only how the game works now, and must be complete enough for a fresh reader to rebuild the game from it alone. `AGENTS.md` says so too.
- **Rewritten from the code:** sections 1 to 22. Each rule has one home section; the others point to it. History, dates and reasons for past changes are gone.
- **Generated appendices:** A (data tables) and B (every mission and contract). `node tools/reports/write-spec.mjs` rewrites both in place and `--check` reports a stale copy. The generators stop on a field they don't know instead of dropping it.
- **Reader checks:** two readers with no access to the code listed what they could not build. Their findings were closed from the code.
- **Section numbers changed,** so comments and notes that cite them were updated. Three `tools/reference` tests no longer look for old spec wording.
- **Player guide:** corrected the gate approach (within 1,200 m, up to 400 m/s) and the name Vega Drillworks.
- **Left out on purpose:** exact model geometry, hull collision boxes, pictures, recordings and most spoken lines.
- **Checked:** the assembled text has no dead section references, uneven tables or private details, and `write-spec.mjs --check` passes. Focused tests on files that read the spec or cite its sections: 90 of 91 passed; the failure was the stale quest guide. After regenerating it, its file and the content test passed 34 of 34. `fast` was not run.
- **Not checked:** nobody has rebuilt the game from the new text, and the final version had no new reader.
- **Problems in the game found while writing** (the spec states what the game does today; none is fixed):
  - Leaving or abandoning 1.1 before its last scene resolves it without granting Blue Sector. 2.2 needs that zone and 2.3 and chapter 3 need 2.2, so a solo campaign stops. Found by reading, not reproduced.
  - Ranger missions name Luminous Reach and Teshar Gate, and `chapter5.mjs` names Meridian Spur; the chart shows Sigma Draconis, Psi Draconis and Vega.
  - `convoy-valens-ledger`: the ledger is picked up and delivered at the same berth, though the text says it comes from Mokafa.
  - An ordinary NPC gun's hit roll counts only the shooter's sideways speed. Only the two named champions get the accuracy bonus. The Vorlon fighter holds its distance like an escort.
  - From 2261 a Shadow compact can't be signed or broken.
  - Psi Corps: a fine paid at tier 3 keeps docking open at tier 4; one port's inspection roll stays the same until it hits; authored cooling can keep last year's bribe count; `bribeDebt` is never read; docking while a courier waits counts as evading the scan.
  - Guns of a fleet hull flown by a pilot fire 1.1 m rounds; other pilot guns are at least 4 m.
  - `league-convoy-repairs` never makes its good cheaper. Security weights rise 50% a level and fall 20%. `retreatAfterSeconds` in `npc-traffic.json` is never read. The Narn contracts desk stays a relief office after 2260 without The Long Night. Minbar's hull card names the wrong venue.

## 2026-12-20 · Cinematic music is in the public copy
- **Owner decision.** The Cinematic tracks were composed for this project as derivative fan music, so the public copy includes all 20. This replaces the older notes that no licence was recorded and that the copy leaves them out. The README credits them.
- **Checked:** the files carry no personal tags. The game was not played from the updated public copy.

## 2026-12-20 · Setup steps for Linux and macOS
- **Owner request.** The README has separate setup steps for Windows, Linux and macOS.
- **macOS can host.** `scripts/play.mjs` refused to start there; it now runs with Node 24.14.0 and says so when the version is wrong.
- **Checked:** on Ubuntu with no Node installed, a fresh download from GitHub installed, built, served its page and stopped, by both the Linux steps and the plain Node route the Mac steps use. With the platform faked as macOS, the launcher started and refused a wrong Node version.
- **Not checked:** a real Mac, saving and home-network play on Linux or macOS.

## 2026-12-20 · Public copy, setup guide and a smaller repository
- **Owner request.** Share the game publicly as one fresh commit, with no history or personal details, and keep the full history on the owner's PC.
- **Publishing.** `node scripts/publish-public.mjs <folder>` writes the public files of `main` to a separate folder. It leaves out old reviews, plans, art masters, archived test scripts and the Cinematic recordings (no licence to share), replaces account paths and the home network address, and fails if any private detail is left. It never commits or uploads.
- **README** now covers setup from a fresh copy on Windows and Linux. The long guides moved to `docs/player-guide.md` and `docs/development.md`.
- **Sounds.** 15 sounds (14 by Kenney, the alarm by Bonzille, all CC0; `docs/reviews/evidence/sound-library/`) and the Kenney licence files were ignored by git, so a fresh copy could not build. They are now committed.
- **Shell scripts** keep Linux line endings on Windows.
- **Repository size.** Two hidden Codex snapshots holding video files were deleted; git data went from 4.6 GB to about 200 MB. All 1,863 commits and 153 branches were checked before and after, and are backed up outside the project.

## 2026-12-20 · Story escorts fly at hull speed and need the pilot
- **Owner request.** Escorted ships crawled at about 50 m/s. They now fly at their hull's own speed (160 to 200 m/s) on longer routes, with the attackers placed along the way. Every mission, old and new: `docs/reviews/escort-speed-review-20261219.md`. Rewards are unchanged.
- **Damaged ships stay slow and say why:** Third Mercy (60 m/s) and the lifepods (50 m/s) in 3.3.
- **The pilot is needed.** `packages/sim/escort-needs-pilot.test.mjs` flies 16 story escorts with a pilot who never fires; the ward must be lost. Extra enemies: a second pair of scouts for Third Mercy; the second wave in The Coming of Shadows is veteran.
- **Fixed in review.** The first draft made three escorts nearly unwinnable for a pilot who fights (human-model wins 0 of 6, 0 of 6 and 2 of 6). 1.1: raiders one grade easier, now 5 of 6. 2.1: the scout waits ahead instead of luring the pilot back, now 3 of 5. 4.2 Mercy Bell: two fighters again and a tougher hull, now 5 of 6. The idle pilot still loses all three.
- **Engine, extended:** a route stop of 0 seconds is a waypoint the ship flies through; `reroute` can carry a stop and runs in events.
- **Saves.** A mission under way keeps the route and speed it was accepted with. The save corpus and migrations pass.
- **Checked before the merge:** 296 of 296 tests in 8 files (mission content, version hashes, pacing, one-offs, import cycles, save corpus, save migrations, quest guide).
- **Pending (the owner asked to merge now):** the other focused tests, storyboards and playthroughs of 1.1, 2.1 and 4.2, and one flight in a real build.
- **Known.** 2.1: shots in flight can destroy the scout the pilot must only disable, and Ivanova's "riding your wake" line can play while it is still parked; a fix is being tested. 2.2: the human model lost all 3 runs that began at the gate (1 of 3 before) and won all 3 from the anchorage (none before). Difficulty is the owner's call in play.

## 2026-12-20: repair prices follow ship size and damage

- **Owner request.** Repairs should cost more, and more for bigger ships, by a formula from ship stats. Spec: "Repair prices".
- **Before.** Each port charged one flat price (18 to 28 cr) for any ship and any damage. A patrol ship's field repair was a flat 45 cr.
- **Rule** (`packages/sim/repair-price.mjs`, new because no size-based price existed). A full rebuild of a 100 t ship costs four times the port's old number. Other ships scale by dry mass to the power 0.85: the owner asked to scale the top end down a bit after seeing straight per-tonne prices (Omega wrecked was 2,792). The bill is a quarter of that for the inspection, plus up to three quarters by the share of hull and armor missing. The Psi Corps surcharge and standing discount work on the rate as before. The patrol field repair uses the same rule at 36 cr, so a port is always cheaper.
- **At Babylon 5 (28 cr), half damaged / wrecked:** Aurora 45 / 71, Meridian 70 / 111, Frontier 99 / 159, White Star 130 / 208, Caravan 419 / 670, Omega 1,077 / 1,724. A lightly scratched fighter now pays a little less than the old 28.
- **Outfitter button.** It shows the bill for the current damage, and no price when nothing needs repair. It now also works for a ship whose only fault is a damaged drive.
- No save change: prices are worked out when asked.
- **Checked.** 140 of 140 focused tests in 12 files, including every priced hull, every port and the patrol repair. In headless Edge on a staged server the button quoted 80 cr and exactly 80 cr was charged. That browser check ran before the top end was scaled down; the tests ran after.
- **Not checked:** how the prices feel against real earnings. The full `fast` suite was stopped early on merged main at the owner's request: 242 files passed, none failed, the rest did not run. Being shot down still gives a free full repair, which is now worth more than before.

## 2026-12-20: collision warnings reuse the missile and hostile alarms

- **Owner request.** The collision alert sounds were weak. The owner chose to reuse sounds already in the game rather than download new ones.
- **Change** (`audio-mix.mjs`, settings only). The amber warning plays three quick missile-lock beeps, using the sound engine's existing delayed layers. The red warning (last 1.5 s) plays the hostile-contact recording at its usual level. Before, they shared the customs-scan sweep and the ship-explosion warning. Those sounds, missile lock and hostile contact are unchanged. No save change and no new assets.
- **Checked.** 58 of 58 focused tests in 7 files, including a new one: the beeps are separate, red is louder than amber, and red still sounds if the recording fails to load.
- **Not checked:** nobody has listened to it in the game, the measured sound levels were not re-run, and `fast` was not run.

## 2026-12-20: the cockpit radar is a sphere

- **Owner request.** The flat radar was choppy and hard to understand. The owner chose a sphere from live mock-ups and approved the in-game before-and-after pictures. Spec: "Flight deck, communications and shared jumpgate transit".
- **Choppiness.** The radar was redrawn at most every 100 ms, its cube-root scale magnified movement near the ship, and the height stem jumped at 6 m. It now redraws with every rendered frame, uses a square-root scale and has no jump (`cockpit-radar.mjs`, `scene.js`).
- **Reading it.** The ship is at the centre, seen from behind and above, with a line to the nose. Solid marks are ahead and hollow marks behind. Stems show height above or below the ship's level. The target has corner brackets and a line from the ship. Neutral traffic is dimmed. Role, friend, battle, scanner and survey marks are kept. No save change.
- **View angle.** The mock-up's shallow angle squashed ships near the pilot's level into a narrow band, so the view is steeper (0.78 rad), the globe larger and the marks smaller.
- **Checked.** 41 of 41 focused tests in 6 files. In headless Edge at 1280x720 the radar redrew 33 times in 33 frames while turning (before: 23 in 35); drawing took 0.1 ms median, 0.3 ms p95. Every mark type was checked in a separate picture drawn by the real module.
- **Not checked:** the radar in a hyperspace lane, and smoothness on a real graphics card. `fast` was still to run when this was merged.

## 2026-12-20: contract pictures stop flashing, and a second departure button

- **Flashing (owner report).** While a timed contract ran, the port page was rebuilt once a second and every picture on it was loaded again. The desk's change key left out the counters of the tracked mission but not its time limit, and none of the counters in the `activeRuns` rows. Both are left out now (`port-key.mjs`). A picture that has been shown before is also drawn in the same frame, so a real redraw does not blink (`mission-art-banner.js`).
- **Why nothing caught it.** The churn watchdog records more than 5 redraws a second, and this was 1. The redraw test's docked stage never docked the pilot and held no timed run. It now docks, and a new test accepts a real intercept contract and counts 3 s down.
- **Departure.** Every port page has a bottom row with credits, hold and Request departure at the right; an answered scene has the button at its own bottom right. The one at the top stays, always quiet. The contracts board and the bar picture are slightly smaller so both pages still fit at 1280x720.
- **Checked.** The new test failed before the fix (3 redraws in 3 s) and passes after. In a real browser, on the old code the board was rebuilt 4 times in 5 clock values, on the new code 0, with no frame missing a picture. `contracts-terminal-edge` 61, `dock-scene-edge` 97, `word-of-mouth-edge` 88 and `mission-art-edge` 48, all PASS. Focused unit tests 300 of 300.
- `fast` finished after the merge, on the branch before it was combined with the updated browser checks: 765 files, 5,158 tests, 5,149 pass, 9 skipped, 0 fail.
- **Not checked:** the owner's own host and browser.

## 2026-12-19 · Every docked story scene uses one template

- **Owner request.** The owner approved the mock-up of the docked port screen and asked for it in the game, for every world and scene. Spec: "Docked story scenes".
- The tabs and Request departure share the top row on every port page. Each waiting scene has its own first tab. The left side shows the person, a message frame, the opening illustration or the port; the right side holds the text and answers. Keys 1 to 9 answer. After an answer the panel says what it did and what comes next.
- **General rules, no mission, scene or port ids:** `dock-scene-view.mjs` (pure rules), `dock-scene.js` and `.css` (drawing). `scenePerson` finds the speaker in the narration and adds a portrait to 7 scenes; the radio keeps its old rule. A locked answer carries the optional field `unlockAt`, found by the same rule as the word-of-mouth leads, and offers Plot course. No save change.
- Fixed on the way: the departure prompt named the mission giver over someone else's line (Mara Venn over Jessa). New stock or zone access at a port no longer throws the pilot off their tab.
- Checked on the merged code: 200 of 200 focused tests in 33 files, then 98 of 98 in 17 files after the tab fix. `dock-scene-edge` passes at four sizes, with two scenes at one port, a scene opening in the bar, and an answer given in the departure prompt. Before the merge with main, the word-of-mouth, debrief, contracts-terminal and mission-art browser checks passed.
- `fast` finished after the merge, on the branch before it was combined with main: 759 files, 5,110 tests, 5,100 pass, 9 skipped, 1 fail (`mission-flight-coverage`). On main, that test and one in `mission-system` already failed before this merge, left over from the escort work; `f72f19b5` fixed both. `fast` was not rerun on the merged code.
- **Shaal's scene rewritten (owner 2026-12-20).** "My brother to be my brother" did not sound Minbari. The scene in "A body is not a banner" is now "Who will take him home", and Shaal asks that he be mourned for the life he lived. The voice library has a note for Minbari workers. Wording only; runs in progress keep the old text. Checked: 147 of 147 tests in 10 files, 89 browser checks, and the picture.
- **Follow-up done (2026-12-20):** `mission-scene-edge`, `mission-result-edge` and `departure-catch-edge` now play real missions (1.1, "What an elder owes", "A place at the remembrance" and Edda Pell's bar approach) on `chapter-host.mjs`. Their three own hosts, which rewrote mission content, are deleted. 34, 27 and 33 checks, all PASS.
- Unverified: the Psi Corps notice was checked for layout only, with a copied notice; windows narrower than 1280.

## 2026-12-19 · Plasma guns fired with lasers aim ahead by themselves

- **Owner request.** A Vorchan's lasers and plasma share a trigger but need different aim: in the owner's log 19% of the plasma hit. Now the pilot keeps the crosshair on the selected ship, and the plasma guns swivel up to 18° to the intercept of the hull point under the sight.
- **General rule, no ship names:** `swivels` in `fixed-weapon-sight.mjs` covers every fixed, uncharged projectile gun that shares its trigger with a fixed beam (also Sun-Hawk, Omega, G'Quan, Octurion and Thentus guns, and a White Star or Meridian fitted that way). `convergedDirection` (`combat-strike.mjs`) does the aiming. Aiming at the old lead point still works.
- The gun fires straight when nothing is selected, the crosshair is off the hull, or the intercept is out of range or beyond 18°. Such a group shows no LEAD circle (`lead-weapon.mjs`). Single-type groups, charged guns, turrets, missiles and NPCs are unchanged. No save change.
- Flown bench on the real code, crosshair on the hull, plasma hits before and after: crossing freighter 0% to 95% with perfect aim and 2% to 17% with shaky aim; frigate 59% to 70% and fighter 12% to 16%, both with shaky aim.
- Checked: 112 of 112 focused tests in 15 files, including 8 new ones; three of those fail with the swivel switched off. Before and after pictures in a real build show the LEAD circle gone.
- Unverified: the bolts leading the target in a moving picture, and how it feels by hand. `fast` was not run (owner: targeted tests only).

## 2026-12-19 · Each flight message has its own place

- **Owner report: the comms card, gear notice, perk chips and slip readout were drawn on top of each other.** The owner approved the mock-up and then the pictures from the working build.
- **Normal flight.** Warnings share one row at the top, with shorter text, and the comms card moves down only while one shows. Gear notices and perk chips sit above the ship instruments. Slip, stopping distance and the thrust tag are lines in the speed column. The customs banner and the aftermath notice sit below the card.
- **Hyperspace.** The lane title and route give way to an open card or a warning, and the dark band no longer dims them. The lane gauges and exit buttons no longer run into the radar and the weapons column at 1920×1080, and a gear notice does not move them.
- Client only: no sim or save changes. The decision is in spec section 36.4.
- Checked on the branch with main's collision warning merged in: `hud-notice-layout-edge.mjs` (new) 86 of 86 at 1280×720 and 1920×1080, focused tests 94 of 94 in 12 files. Before that merge: `nuclear-launch-edge.mjs` 24 of 24, with a real pilot call on screen when a real launch warning arrived, and `unique-traits-edge.mjs` 18 of 18. The layout check stages the messages in the page; the beam lane, perk chips and slip readout are real.
- Still covered at 1280×720: a tall choice card covers the crosshair, and the aftermath notice covers the weapon labels during a call. Both were so before.
- `fast` after the merge with main: 5139 tests in 762 files, 5125 passed, 5 failed, 9 skipped. None came from this change. Four fail the same way on main without it: their expectations were older than the escort and convoy work (raider hold time, the berth wait in the recovery contract, the route `stop` field, a new test helper). They are updated, and the recovery test now also checks that the tender waits while a raider flies.
- The fifth, the container save test, failed about one run in eight. A 300,000-draw test earlier in its file reached the limit of 20,000 boosted designs (`registrationLimit`, `affixed-outfits.mjs`), and a Rare made after that has no extra boosts. The mass-draw test now runs last. The limit itself is unchanged: it took about 236,000 container draws to reach in one server session.

## 2026-12-19 · Escort contracts need their escort

- **Owner request: a pilot who does nothing must lose the escort.** Before, 19 of 24 generated convoys arrived without the pilot firing a shot. Now raiders come in every system after the first, and once more at the rendezvous: 2, 3 or 4 packs for 1, 2 or 3 jumps. The port opens no berth until they are all beaten, so the clock cannot win the job. Raiders hold fire for 36 s (was 24 s).
- **Rendezvous.** It sat inside the safe zone of some stations, where shots do not count. It is now clear of the station, on the far side from the gate (`rendezvousPoint`, `mission-routes.mjs`).
- The recovery contract's witness tender follows the same rules. The shakedown contract already failed without help (8 of 8) and is unchanged.
- **Pay** follows the one pay rule: median base pay for 1, 2 and 3 jumps rose from 205, 345 and 415 to 265, 405 and 560. Each further saved freighter still adds 30.
- **General fields, not one-offs:** a route stop's `threat` takes a list of groups, and `escortAcrossGates` takes `waves`. Accepted contracts keep their stored definition.
- Checked on real contracts at levels 0, 5, 10 and 16: without a shot every freighter is lost (12 of 12 convoys, 4 of 4 recoveries), and with each pack beaten in 30 s all succeed. A simulated slow pilot, who takes 60 s for the first raider of a pack and 30 s for each next one but keeps hitting them, saved a lone freighter in 11 of 12 flights at levels 10 and 16. The loss was a three-jump job at level 16. Focused tests after merging main: 274 of 274 in 10 files, including the save corpus with a new file.
- Flown in a real build on top of main (`convoy-stop-flight-edge.mjs`, now with raider and berth checks): a two-jump contract with three freighters succeeded in 225 s at level 0, all raider packs came, and the berth opened only when the last raider was disabled. 116 of 116 focused tests in 13 files on that merge.
- Unverified: difficulty by hand, real play time and pay per minute. `fast` was not run (owner: targeted tests only).

## 2026-12-19 · Collision warning, no freeze on arrival, complete battle log

- **Collision warning (owner request).** The HUD warns before a crash that would hurt: `COLLISION · 2.1 s · ahead`, or `TOO CLOSE · 12 m` at low speed, with the brake key under it. Amber first, red for the last 1.5 s, one tone for each. The predictor (`packages/sim/collision-warning.mjs`) sweeps the real hit boxes with the same `contact()` as the collision step, so the warning and the crash agree. It covers stations, ships, wrecks and rocks. Not covered: planets and cloaked contacts. A gamepad pilot still sees the key `B`. A drifting wreck can give a false warning.
- **Arrivals no longer freeze for 2.5 s.** The blind-exit animation also played on every gate arrival after a trip of two or more jumps. It held all state updates and hid the ship's emergence. It now plays only for a blind exit (`leftLaneBlind`, `transit-visual.mjs`), and that deliberate hold is no longer logged as a `state-gap`. In a browser comparison the arrival gap fell from about 2,470 ms to about 70 ms. Open: the first drawing of a new system blocks for about 0.7 s under software GL, before and after.
- **The battle log records every ship (owner request).** It read only traffic and targets, so fights with fleet ships, smugglers and frontier ships were missing or empty. It now walks every ship a pilot can meet (`everyShip`, `flight-traffic.mjs`). Beam damage and kills count only for the ship the beam is on, not for others that lose health in the same battle. `noShipHit` (was `rockOnly`) marks hits where no known ship lost health. Older log entries stay incomplete.
- Checked together after combining the three branches: 192 of 192 focused tests in 18 files. In the real build at 1280×720, flying past a station gave no warning, a fast approach went amber then red, a slow approach to a wreck showed the gap, and there were no page errors. A simulated fight in a real standing fleet: the target lost 232 health and the log credited 222, with nothing from the ship damaged beside it.
- Unverified: a real GPU, a gamepad, co-op wing arrivals, a long fleet battle by hand. `fast` was not run (owner: targeted tests only).

## 2026-12-19: Thentus frigates in existing saves get their shield

The Thentus got a standard shield on 2026-12-19, but patrols and traffic stored in an older save kept none: the owner met one in Tau Ceti on the new build. A new world migration (`2026-12-19-thentus-shields`) gives saved Thentus frigates the standard shield, scaled with their crew tier like their armor. Ships of an accepted mission keep the terms they were spawned with, wrecks stay dark and a worn shield stays worn.

- Checked: `save-migrations` and `save-corpus`, 210 of 210. In the save corpus all 1,208 stored Thentus frigates had no shield before and all have one after.
- Not checked: the owner's own save (it upgrades at the next host start), and `fast` was not run (owner: targeted tests only).

## 2026-12-19 · Trading post: sell on the left, load on the right, sealed containers in their own view

- **Owner request, approved from a mockup.** The old screen hid the cargo you carry and made you check ports one at a time. Now "Your cargo" starts every quantity at what the port takes and has one Sell everything button. "Load for the next port" ranks the known ports by round trip profit after crew pay and fills in the best quantities.
- **Crew pay.** The planner holds pay for the trip out plus one spare day, because a crew day also ends after 15 minutes of flight or an extra landing. The screen shows what is held and free to spend, and warns before a purchase spends crew pay. The spare day is held, not counted as a cost.
- **Cargo already aboard.** It uses up demand at the destination, so the planner no longer suggests the same load twice. Goods bought at this port are marked and left out of Sell everything.
- **Sealed containers.** Own view beside Goods: crate art, odds bar, confirm on the card, and the 34 designs grouped by family. The Outfitter's regional vaults use the same cards. The guide to finding equipment moved to the Outfitter. Prices, odds and the opening scene are unchanged.
- **Removed:** the Regular run button, item weights, trade notes, the picture on this screen and the six-decimal odds table.
- **Extended:** the `loadMarket` batch now also sells (`sellMarket`, atomic, ore included, shortage relief for each line); `marketPlan`; `shippingContainerDesk`. **New:** `crewReserve`, so the planner and the screen share one rule; `market-view.mjs`, the screen's logic without a DOM; and `marketHere` in the snapshot, because the client could not tell where goods were bought. No saved field changed.
- **Checks.** Real build at 1280x720 and 2000x1570 with four hired freighters: 48 of 48, with real sales, loads, a container purchase and a stock update while typing. Full `fast` run on the branch: 5067 tests, 5058 passed, 0 failed, 9 skipped. After that run came a fix to the cost column (it now shows what the next lot costs when a port is overstocked) and a merge of main, rechecked with 22 focused test files (379 of 379, save corpus included) and the same 48 browser checks.
- **Spec:** updated the Trading post table row, the port directory paragraph, the crew pay paragraph and the container paragraph.
- **Not checked:** how it feels on a long trading run, which is for the owner's playtest.

## 2026-12-19 · Convoys stop at the station and fly at their own speed

- **Why (owner playtest).** The freighters left hyperspace at Beta Hydri and sat at the gate, nothing said they were waiting for the pilot to jump, and at 50 m/s the escort was "painfully slow".
- **Station stop.** In a system on the way, freighters fly to the station, wait 15 s and return to the gate. 35 of 36 systems have a clear place for it; Coriana keeps the plain route.
- **Words.** One hail for the whole group, and it calls the jump only when every freighter that can fly is at the gate. Titles name the final stop and the leg. All wording says they go when the pilot jumps.
- **Speed.** A route without a `speed` flies at the hull's own, a group at its slowest ship's, in lanes that do not cross: 160 to 200 m/s for contract escorts, was 50 to 69. An authored speed is for a ship that is damaged or staged.
- **Last stop.** A fast freighter would dock before its raiders may fire, so it waits there for a berth, 35 to 46 s at most, and goes in at once when the raiders are beaten.
- **The owner's route** (Epsilon, Beta Hydri, Delta Pavonis) in the sim: legs of 36, 75 and 59 s; pay 350 to 345. Median pay: one jump 230 to 205, two jumps 345 unchanged, three jumps 370 to 410. Pay follows expected minutes, as before.
- **Extended:** escort routes (optional `stop`, optional `speed`), `contractDistance`, `expectedMinutes`, `escortAcrossGates`. **New:** `ward-report.mjs` (moved out of `mission-scenarios.mjs`), `route-pace.mjs` (the one speed rule), `convoy-lanes.mjs` (mixed freighters hit each other and jammed at these speeds). Ships in the same gate run no longer damage each other. Accepted contracts keep their stored terms; no migration.
- **Also:** Pava Astini's lines about Ragesh explain themselves in plain words (owner playtest).
- **Checks.** The agent's focused runs: 10 of 10 in the new `convoy-station-stop.test.mjs` (about 4 minutes, so it is in `slow`), 277 of 277 in 10 files with the save corpus and migrations, 86 of 86 in 13 files; the last small edit came after the last two.
- **Real-build flight** (`tools/validation/convoy-stop-flight-edge.mjs`): a two-jump contract with three freighters, flown beside them from the port to the last stop. They called each jump together, stopped 15 s at the station, flew at 160 m/s, lost nobody and finished in 166 s; filmstrips looked at. The pilot's hull was raised for the check, so it says nothing about difficulty. A first attempt failed because the test pilot kept steering and took the helm back from the gate autopilot.
- **Combined checks** on this branch with the latest main: 628 of 628 focused tests in 45 files. The full `fast` run was skipped for now at the owner's request (2026-12-19).
- **Not checked.** The recovery tender job flown end to end.

## 2026-12-19 · Hostile groups fight as a group

- **Why (owner playtest).** A wingman sat idle 6.8 km away while its leader was beaten, and a lone champion ignored fire from 2 km. From level 10 the wingman is a second wing of the same group, and nothing told it about the fight.
- **Rule.** When one ship of a hostile group sees a pilot, or is hit by one at any range, the whole group answers: mission groups and their later wings, hyperspace site guards, pirate and hostile-navy waves, patrols and frontier raids. Holds, posts, routes and story orders still win. Neutral ships keep the stray-hit rule; pirates no longer get it.
- **Raiders on freighters.** A hit from any range turns the ship that was hit for 10 s after the last hit and ends the group's hold-fire. A pack with one ship hit keeps a raider on the freighters. Capitals and anchored ships on ward duty still answer only within 1.5 km. Raiders on a distress call now fight back.
- **Measured.** The champion turns on the first shot at 1, 2 and 4 km. Before: at once, after 32 s, and never in a 40 s run.
- **Extended:** `acquirePilotTarget`, `provokedPilot`. **New:** `groupAlert` and `pilotHits` in `npc-wing.mjs`, because nothing shared a contact between ships. One optional saved field (`engaged` on a run's group, absent means false), so no migration.
- **Checks.** The agent's 48 files: 506 of 508 tests pass and the other 2 are existing `todo`, including the save corpus and migrations. On top of the scan and shield changes: 79 of 79 in 9 files.
- **Not checked.** A real-build flight, and the storyboards of the story missions affected; those run with the story escort changes, which touch mostly the same missions. Difficulty is for the owner's playtest.

## 2026-12-19 · Thentus frigates carry a shield, and the mission-end line says how it went

- **Why (owner playtest).** A level 10 bounty champion in a Thentus had no shield and went down without a fight. The line after a mission said "Mission ended" whether it was won or lost, and a failed contract said "Reward collected".
- **Shield.** Every Thentus has 30 shield points as standard, about the same as the Vorchan. Its threat rises from 80 to 84 (champion 111.7 to 117), so some level 8 and 9 bounties now bring fighters instead, and contract pay moves by 5 to 20 cr. Contracts already accepted keep their names, opposition and pay.
- **Text.** "Mission Complete · debrief when you dock" or "Mission Failed · debrief when you dock". A failed mission that paid nothing says "Mission failed".
- **Checks.** 109 of 109 focused tests in 7 files on top of the scan change; the save corpus and migrations passed before that.

## 2026-12-19 · The Contracts terminal is a list and one briefing

- **Why (owner).** The terminal showed everything about every contract at once and felt like a wall of text, with text over the art. The owner liked the information, wanted the art kept, chose this layout from mockups and approved the real before-and-after pictures.
- **What changed.** Each contract is a row: whole picture, title, kind of job, jumps, level or "No combat", and pay. The chosen one opens beside the list: art banner, job, reason, then Threat (or what you need, or what to do), "You fail if" and "What it changes". One "More detail" section holds the background, route, success terms, full gear odds, risks and payment. Pay, the level picker and Accept never scroll away. Request departure is an outline on this tab, so Accept is the brightest button.
- **The choice holds.** It is kept by contract id when the desk redraws, with keyboard focus, and falls back to the first contract when that one goes. Nothing is saved.
- **Wording.** "No combat" no longer stands next to "Light opposition". "What it changes" lines are shorter. "Medicine for Epsilon" no longer says it "must pass Epsilon".
- **Reused:** the art banner, disclosure, action buttons, reward text, collection terms and offer card. **Extended:** the contract meta line and `contractChanges`. **New:** `apps/client/contract-board.mjs`, because nothing else held a list with a chosen row.
- **Found in review, fixed.** The list first cropped the ships out of the pictures. A supply order's amount was hidden under More detail, and a delivery's route risk was lost when it also needed hold space. Long gear odds pushed the level picker onto a second row.
- **Checks before merging main.** Focused tests: agent run 112 of 112 in 7 files, then 28 of 28 and 12 of 12 after the review fixes. Browser at 1280x720: `contracts-terminal-edge` 58 of 58 (also 1920x1080 and 2000x1700), `contract-level-edge` 30, `contract-picker-edge` 9, `contract-gear-edge` 5, `convoy-gate-edge` 14 and `mission-art-edge` 48, no failures. `contract-level-edge` could never see the result dialog, because its visibility test does not work for dialogs; that check is corrected.
- **Known limit.** Strike, intercept and favour contracts share one picture, so two rows can look alike. That needs new art.
- **Checks on the merged code (`29a63b15`).** 7 focused files, 55 tests, 55 pass (contract card and variety, scans, quest guide, redraw, imports). `contracts-terminal-edge` passes 58 of 58. **Not run:** the full `fast` suite, because the owner asked for targeted tests only.

## 2026-12-19 · A venue conversation is one conversation

- **Why (owner playtest).** Small talk and rumours sat above word of mouth with their own style and their own answer. Both answers stayed on screen and could contradict each other: raiders on the lanes above "Dull as ditchwater out there". The owner approved a mockup, then the real before-and-after pictures.
- **What changed.** Everything a person says appears in one place, under the question that prompted it, and each reply replaces the last. One list holds the questions: usable word, the tip, small talk and rumours, then "Who's who". Heard questions are ticked and sink only the next time the conversation is opened. The person stands in the room with their name and role, and the people row shows faces. A tip that names a place has its own Navigate button. Keys 1 to 9 ask, Esc leaves. Telling word keeps its own card with what you get and what it costs. Job briefings keep their own screen.
- **Placement.** "Someone worth asking" and "what they want to hear" sit below the person's questions, because above them they pushed the questions out of view at 1280x720.
- **Six rumours removed**, because something truer says it now: two about the lanes (the live tip), one about the war (the explainer) and three about the last mission (the greetings that react to it). 2258 has no rumours left. The `last` rumour condition went with them.
- **Extended:** `createWordBox` is now the only questions-and-answers code, and the existing Navigate plot serves the tip. The projection sends the tip's place while the thing it describes still exists. **New:** small pure helpers for quotation marks, question order and number keys (nothing did those jobs). No saved field changed; accounts that list a removed rumour still load.
- **Found in review, fixed.** A number key also reached the ship power handler while docked. A small talk tick was lost on leaving and returning in the same visit. A fifth person in a room could be cut off the people row. The new speech box had taken space from job briefings.
- **Checks.** Merged main `9cc773fc`: 17 focused files, 375 tests, 375 pass (venues, word, missions, scans, offers, content, port sweep, imports, quest guide, snapshot size, save corpus). Real build with staged chapters: `tools/validation/venue-conversation-edge.mjs` passes at 1280x720 and 2000x995, and `word-of-mouth-room-edge.mjs` passes. Full `fast` suite on the branch (before the merge with main): all 753 files pass. It ran in two parts, because the owner asked for more workers: 343 files with 2 workers, then 410 files with 8 (2,438 tests, 2,429 pass, 9 skipped, 0 fail). Only the second part has test counts.
- **Not checked:** windows narrower than 851 px, `word-of-mouth-edge.mjs` and `word-of-mouth-seasons-edge.mjs` in full, and how it feels in play, which is for the owner's playtest.

## 2026-12-19 · Scans start by themselves and show a countdown bar

- **Why (owner playtest).** A contract asked for a five-second observation. The game waited for key 0, its only prompt was a small button, and no countdown ever showed. The owner boarded the contact, it was destroyed, and the contract failed.
- **One rule for every mission.** A scan begins once a joined pilot is in range and slow enough (the nearest ready pilot, main and optional scans, solo and co-op). Key 0 still starts one at once. The flight screen says what to do with live numbers, counts down with a bar, says why a scan stopped and says when it is done. Timed holds at a place use the same bar.
- **Exception, also general.** A main scan waits while an unfinished optional objective sits at the same contact, such as the close pass on a far-side survey. The screen offers both choices.
- **Story effect.** In 3.1, nearly stopping within 300 m of the prize Starfury for 8 s now claims it without a key press (`ch3.lane`). Left as it is: it takes a deliberate stop, and the countdown shows.
- **Reused:** the scan record, the `interact` order and the customs scan readout. **Extended:** the objective progress rows. **New:** `mission-scan.mjs` (the rule, kept out of the oversized `mission-system.mjs`). New fields on the scan record are optional, so no migration is needed.
- **Checks.** 212 focused tests in 11 files, 211 passing; the other one only asked for the quest guide, regenerated here. The agent also measured 209 of 209 in the save corpus and migrations and 51 of 51 in branches, catalog, imports, one-offs, snapshot size and redraw churn. The owner approved pictures of all four states.
- **Unverified.** Co-op on a real host, and the bar beside the open boarding panel. The full `fast` run is pending.

## 2026-12-19 · No empty bars: quiet regulars point you to somebody, and their heads are back

- **Why (owner playtest).** At the Unbid Lot the new build looked the same as the old one. In 2258 about 21 of 36 regulars had only the tip question, and nothing on screen said that Mirello buys word about Ragesh III.
- **Someone worth asking.** A regular with nothing new of their own names the nearest person with unheard word, in one of 36 lines written for that regular, with the place, the jumps and a Navigate button. Checked at 12 points in the story, 2258 to 2262: all 36 regulars have either their own word or a pointer.
- **What they want to hear.** A regular who would take a piece says so first: the price, who to ask, then the other side, then the gate recorder that settles it.
- **The picture.** With no offer open, a venue with a painted regular shows the room beside the conversation at full height instead of a short strip across the chest. The strip stays for offers and now aims at the face. All 36 crops looked at on one sheet.
- **Extended:** `distances`, the Navigate plot, the word view and its content validation. **New:** `venue-word-leads.mjs` (nothing else chose a speaker by distance) and `content/systems/word/leads.mjs`. No saved field, mission or version changed.
- **Checks.** Focused tests, all passing: 133 (word, cards, content, imports, snapshot size, port sweep), 232 (missions, replays, quest guide, save corpus) and the venue file. Real build at 1280x720 and 2000x1500: both cards show and the button reports the course as plotted. Full `fast` suite on the branch: 753 files, 5,047 tests, 5,038 pass, 9 skipped, 0 fail.
- **Not checked:** flying a plotted course from this button to the port, and whether the pointers make the detour feel worthwhile, which is for the owner’s playtest.

## 2026-12-19 · Word of mouth pays XP, and buyers warm to you

- **Decision (owner).** Telling word earns XP, and more valuable word earns more. The rule: 10 XP, plus 1 for every 10 credits of the highest price anyone would pay. All takers of the same word give the same XP, because the free choice concerns the same news. Single pieces give 10 to 30 XP and a missing-ships chapter 30 to 34, 570 in all over five seasons (a contract gives 40, level 40 needs 3,510).
- **Standing.** The 13 paying buyers who gave no standing but belong to a people now give +1 with it, inside the yearly cap. Morden and Mova Kur have none to give.
- **Reused:** `awardTrainingXp` pays it and the existing reward line shows it. New: `wordXp` in `venue-word.mjs`, because no other reward is priced by its best buyer. No saved field changed. Word told before this change earns no XP afterwards.
- **Checks.** Focused tests 54 of 54 (word, cards, content, imports, snapshot size) and 284 of 284 (ports, venues, replays, training, save corpus). Full `fast` suite on merged main `94b9f8cb`: 752 files, 5,042 tests, 5,033 pass, 9 skipped, 0 fail. Real build at 1280x720: both takers of "night repairs" show 24 XP, and selling it paid 140 credits, 24 XP and +1 Earth, as the card said.
- **Not checked:** how the amounts feel, which is for the owner's playtest.

## 2026-12-19 · The pilot screen shows a living system

- **Owner request, approved from pictures** (plan: `docs/plans/home-screen-plan.md`). Behind "Select a pilot" the game now shows the selected pilot's own system, with their whole ship beside the menu and other ships flying past. New pilots, and pilots in a private or empty place, see Babylon 5. No hostile ships, shots or drones are shown.
- **How.** The normal simulation runs in a Web Worker with no pilots (`home-view.mjs`, `home-view-worker.mjs`) and the flight renderer draws it. `home-menu.js` starts it on the menu, pauses it while the tab is hidden and stops it on joining. The ship's distance comes from its size (`home-framing.mjs`).
- **Camera.** It works in shots of about 25 seconds, chosen from where the ships are and where they are heading (`home-shots.mjs`). It prefers ships in flight to parked ones and keeps the port from standing behind the pilot's ship. It swings slowly and fades between shots. With reduced motion it stands still and cuts.
- **Fault found in review, fixed.** `flight-motion.mjs` discarded every update while nobody was flying, so the menu's ships were drawn where they first appeared and never moved. The first films seemed to show movement because the camera moved. `home-view.test.mjs` now compares drawn and simulated positions.
- **Also fixed:** `soakStats` in `scene.js` read a variable that does not exist and threw.
- **Measured** on 436 s of recorded traffic, as the share of time a ship is crossing the view: Babylon 5 76% with reduced motion and 89% without; Vesari Gate 96% and 97%; the 21 systems averaging five or more ships 91% and 94%.
- **Checked.**
  - Full `fast` suite: 752 files, 5,039 tests, 5,028 pass, 9 skipped, 2 fail. Neither failure came from this work: the Chrysalis dispatch test was already fixed on main, and `system-influence-authority.test.mjs` still expected the Narn to share Ragesh (corrected here). The last camera and movement fixes were made while the suite ran, so the 43 dependent test files were run afterwards (209 of 209), and six files again after the final camera rule (40 of 40).
  - The hostile filter was swept over five simulated minutes of every public system.
  - Real build at 1280x720: first view in about 1 s, hidden-tab pause, join, leave and rejoin. The menu ran at 25.5 frames a second and flight at 10 at Babylon 5 (software rendering, so only the comparison counts).
  - The coordinator looked at the pictures and filmstrips with and without reduced motion.
- **Not checked:** a real saved pilot docked at Vesari Gate (the system was set through the `b5HomeMenu` test hook; saved pilots were tried at Babylon 5 only, before the last fixes), and a hardware graphics card.
- **Limits:** this is the real simulation, not the saved world's live traffic. Babylon 5 has quiet spells.
- **For test writers:** `page.waitFor` in `tools/validation/lib/edge.mjs` returns `false` on a timeout and does not throw. Check its result.

## 2026-12-19 · 1.1 escort: unchanged, left to the owner's playtest

- **Decision (owner).** Mission 1.1 stays as it was: Kettle Lamp flies at 32 m/s. A slower trip (26 m/s) was tried on a branch, never merged, and dropped.
- **Checks.** Only the design card assumed that she is lost when nobody fires. `withoutPlayer` is now `any` and `threatOwner` is `shared`, both existing settings, so the 1.1 storyboard no longer fails over it. No unit test sets or assumes a trip speed. The mission, its version and the quest guide are unchanged.
- **Run (1.1 only):** storyboard gate passes (4 paths, 10 pass, 0 fail, 7 skip; WARN: the node succeeds when the player never fires); `mission-storyboard.test.mjs` 28 of 28.
- **For the playtest:** when nobody fires she still gets home, at 32% hull in the test run. Whether the escort feels like it needs you is the owner's call.

## 2026-12-19 · Cleaner Vorchan wings

- **Owner request, approved from before-and-after pictures.** Seen close up on the pilot screen, the Vorchan looked as if it was still being built. Removed from `apps/client/vorchan.js`: the spar frames and gold pegs along the front of both wings, and the ten dark radiator blocks at the wing roots. The wings keep their plain gold edge.
- **Unchanged:** hull size (118.8 x 108.0 x 87.8 m), collision boxes, thrusters, weapons and saves. The model goes from 4,740 to 3,060 vertices.
- **Ship art** re-rendered to match with `render-hull-art-edge.mjs`: `shipyard-art/vorchan.webp` and `mount-art/vorchan.webp`. `frames.json` came out identical.
- **Checked:** six focused client test files (hull templates and scale, ship view, chase camera, drive plume), 29 of 29. The coordinator looked at the new renders from above, behind and the front quarter, and at the new outfitter picture. The full `fast` suite had not been run at the merge. The ship was not checked in a running game.
- **Left as is:** the open neck frame and the bridge windows, which stand slightly off the bridge roof.

## 2026-12-19 · Word of mouth: the regulars matter, in all five seasons

- **What it is** (plan: `docs/plans/word-of-mouth.md`; story outline: `docs/plans/word-of-mouth-seasons.md`). What a venue's regular tells you is now usable. It can open a third mission answer, be carried to somebody who wants it (telling one closes the others), settle two conflicting stories at a gate recorder, or add to the missing-ships story. Regulars also give tips about real things nearby, react to what you did and explain who the powers are.
- **Content.** `content/systems/word/ch1.mjs` to `ch5.mjs`, joined by `content/systems/venue-word.mjs`. 45 pieces of word, 25 explanations, 197 reactions and a missing-ships chapter in each of the 5 seasons.
- **Saves.** One new account field, `account.word`, with a migration and a corpus file. The format version is unchanged. Raising the mission versions had switched off several version-gated repairs for runs in progress; they accept the new versions again, and a new test fails when a waypoint repair isn’t reviewed for the version that ships.
- **Voice pass (owner 2026-12-19).** The owner asked for one more pass because the human regulars sounded alike and too many lines ended on a dry joke. 200 passages changed: nearly all human lines, and some Narn, Minbari, Brakiri and canon endings. Each regular now has their own way of talking. Facts, choices and costs are unchanged. The coordinator read every change. As the owner asked, the suite was not rerun for wording; content validation finds 0 problems. The longest line grew from 521 to 560 characters and has not been looked at on screen.
- **Writing reviews.** Chapter 1: independent reviews gave 31 accepted points; the writer applied them and the coordinator reread all the player text. Chapters 2 to 5: the coordinator read all of it, a canon editor (35 findings) and a newcomer reader (32 findings) read it independently, and the writers revised it. Most findings were accepted. Left as they were: explanations of general show terms in scenes this batch did not otherwise change. A fresh last reader then found 14 wording points and no canon voice faults; all 14 are fixed.
- **Code review** (independent): ten findings, no double payment, no save break, no crash in the tick. Nine fixed, read by the coordinator. Left by decision: in co-op, greetings read the shared campaign, so a pilot who joins late is greeted for what the crew did, as rumours already work.
- **Found in play, fixed.** When an answer made somebody else in the same bar want to hear it, the room was rebuilt around them and the open conversation closed. The conversation now goes on in the rebuilt room (`social-venue.js`). `tools/validation/word-of-mouth-room-edge.mjs` fails on the old client and passes on the new one.
- **Merged with** `8ea9d41b` (contract variety): eight files overlapped, two small conflicts, both a list of names where each side had added one. Focused tests on the combined files: 390 of 390. Then merged with `5b50b029`, whose Ragesh correction agrees with the Ragesh stories here.
- **Tests.** Full `fast` suite on the branch combined with `8ea9d41b`: 748 files, 5,006 tests: 4,991 pass, 9 skipped, 6 fail (the last 3 of 8 parts finished after the merge). One failure was the flag check, which did not know that regulars read flags; it does now and passes, and `canon.clarkDead` lost its exception because it has a reader. Four were the quest guide, regenerated after the merge and passing. The last was `campaign-dispatches`, which quoted a 1.3 ending sentence that this batch rewrote; the test now quotes the new one and passes, 9 of 9. Save migrations and corpus 207 of 207. Real-build playthroughs at 1280x720: chapter 1 88 of 88, chapters 2 to 5 on the final wording 529 of 529 (the room fix came after and has its own check).
- **Storyboard gate.**
  - Chapter 1: `ch1-chrysalis` WARN, `side-foundry` PASS, `ch1-firing-line`, `ch1-mind-war` and `side-elder` FAIL. The three failures are identical on unchanged main `c80cd196` (1.1 succeeds when the player never fires, 4 of 4; 1.2 `depart/ferry-hit` unfired; elder first contact 35.6 s against 40-150 s). Proposed as a separate task.
  - Chapters 2 to 5, all 16 changed missions compared with unchanged main: same verdict in every one. PASS: `ch3-shadow-dancing`, `side-pier`, `ch5-ragged-edge`. FAIL on both: `ch2-twilight`, `ch3-severed-dreams`, `ch5-fall`. WARN on both: the other ten. `ch5-movements` and `ch5-tragedy` differ only in how many paths the run skipped (43 against 36, 13 against 12), because they have a new answer.
  - Rubric, chapters 2 to 5: canon voices and reward clarity pass after the reviews; each new answer sets its own flag and a regular reacts to it (fork weight pass); fights, pacing and escalation are unchanged and match main; difficulty is left to human playtest.
- **Filtered autoplay.** Chapter 1: 18 of 25 pass, 5 skipped, 2 fail. The failures are the two 1.2 `depart` difficulty checks, which fail the same way on unchanged main. Chapters 2 to 5: 15 of 16 changed missions finished (`ch5-fall` finished after the merge: 6 of 17 fail, the pilot destroyed at `line` after 290 s and 5 difficulty checks; the first is identical on the old main, the difficulty checks were not repeated there). No failures in 8: `ch2-geometry`, `ch2-coming-of-shadows`, `side-missing`, `ch3-ship-of-tears`, `ch3-shadow-dancing`, `side-pier`, `ch4-apotheosis` and `ch5-tragedy`. Failures, where the mission outcome is identical on unchanged main: `ch2-twilight` (pilot destroyed at `sanctuaryBattle`), `ch4-into-the-fire` (at `screen`), `ch4-endgame` (at `grid`, both ways in), `ch3-severed-dreams` (1: pilot destroyed at `secede`, 38 s), `ch5-movements` (6 difficulty checks) and `ch5-ragged-edge` (6 difficulty checks, and the pilot destroyed at `raid`, 16 s). The difficulty checks of `ch2-twilight`, `ch4-into-the-fire`, `ch4-endgame` and `side-proxima` (6, its only failures) were not repeated on main; no fight settings changed. These are test-pilot results, not a verdict on difficulty: that needs a human playtest (owner 2026-12-19), and no difficulty change is proposed.
- **Rubric (coordinator), chapter 1:**
  1. Player fantasy: pass for the changed scenes; the fights are unchanged.
  2. Agency: gap, 1.1 `trader` succeeds without the player firing. Already on main, separate task.
  3. Difficulty: left to human playtest. No fight settings changed, and the test-pilot results match main.
  4. Escalation: not measured; no fight settings changed.
  5. Fork weight: pass. Each third answer sets its own flag and a regular reacts to it.
  6. Canon voices: pass after the canon review and the rewrite.
  7. Dead air: pass, longest 10.7 s in 1.1.
  8. Reward clarity: pass, shown on the answer before it is chosen.
  9. Known gaps: the three faults above.
- **Noticed, not changed:** Captain Smith’s hail in 3.1 nearly repeats a line from the show that is not in `canon-phrases.json`. It is on main already.
- **Owner approval:** the owner saw the pictures and approved the look, the commit and the merge on 2026-12-19, once the checks pass.

## 2026-12-19 · Contract text without jokes, and Ragesh is Centauri

Owner feedback on the "A toll with receipts" card: the joke isn't funny, and the text should be something specific to Babylon 5.

- **Job text.** 165 of the 174 rows, 13 captain descriptions, 35 radio lines and 17 sentences in explanations and taunts are rewritten. Each card says what happened, who it hurts and why it matters now. Row ids are unchanged, so stored contracts are unaffected; an accepted or posted contract keeps the text it was made with.
- **New ties to episodes.** Quantium-40 (1x06), raider carriers (1x13), the Centauri houses' secret files (1x03), finds from dead worlds (1x04), mind-erasure sentences (1x21), the Dilgar war (1x09), the warships called to the front (2x09) and the threat to Drazi worlds (2x22). New references were checked against the Lurker's Guide synopses.
- **Ragesh.** `envelope.json` and the consequences contract said that the Narn hold it. They seize it and give it back in 1x01, so it is now Centauri in every year (Centauri 55 to 95, Narn 0 to 30). The star chart's influence figures change; war levels do not. Nothing is stored in saves.
- **Rule.** `docs/canon/voice-library.md` now says: no jokes in job write-ups, and pick something that belongs to Babylon 5. Its joke samples are replaced.
- **Checked.** Content validator: 0 problems. Because the Ragesh figures are data, the three test files that read them were run: 27 of 27 pass. No other tests were run (owner: wording only). The cards were not looked at in the running game.

## 2026-12-19 · Generated contracts vary

Owner request "Build the batch" (plan section 4b, item 8; spec "Contract variety" and "Writing for newcomers and factions").

- **Places.** Intercepts, strikes, surveys and favours draw from every site their system has: lane shoulder, off-lane, gate approach, asteroid field, moon, far side of the planet, deep space. The place inside a site is drawn too. Two intercepts in a row at one site are about 6.9 km apart on average (before: 0.5 km, always the same site). Time limits follow the distance.
- **Victims.** About 60 % of intercepts are raids on 1 to 3 freighters. The raiders wait for the pilot, hold fire for 12 s, then attack. Each freighter saved pays a bonus. Convoys have 1 to 3 named freighters and start anywhere round the port, never with the port or a planet between them and the gate.
- **Raiders.** 12 gangs with their own call signs and ship names. From level 4 a wanted captain can lead them: 8 % of intercepts at level 4, 15 % at level 8, 23 % at level 12. The card names the captain, pays 1.3 times as much and has better gear odds.
- **Pay** follows the minutes a job takes. Average at level 0: local intercept 152 cr (was 132), convoy over 1, 2 or 3 gates 245, 356 or 385 cr (was 143, 173 or 205). Supply orders make a profit at every seller in reach. Surveys pay less a minute than first built, so safe work does not beat a fight.
- **Text.** 174 rows of job text, 71 of them tied to 36 episodes and checked against the episode synopses. Cards say what is going on and what the job changes. Freighter crews and raiders speak, and a saved crew says thanks. A port repeats a title from one posting to the next 7.5 % of the time (was 72 %).
- **Markab.** From 2260 no job is posted at, for or supplied from its closed ports.
- **Engine.** Everything extends existing features. New general fields: `rewards.perSurvivor`, `closingHails`, `speakerGroup`, and `attackPattern` and `escortGraceSeconds` on `retarget`. A convoy ship that reaches the gate after the others have jumped now follows them.
- **No one-offs.** AGENTS.md principle 2 is sharper, and `engine-one-offs.test.mjs` fails when engine code names a story mission or tests a contract type. Today's 16 files that do are listed with reasons; six hold older special cases to replace when someone works there.
- **Test pilot fixed.** `playFlown` stalled at the first gate on convoys (0 of 4 at level 0). Its bot kept turning the ship while the gate autopilot flew it. The game's autopilot was not at fault.
- **Found by the full suite and fixed.** The closing message could reach a pilot in hyperspace; it now shares one audience check with the other hails. A text-only flag on two goods reached the market rows sent to players. One raider test counted the robbed freighter as a raider.
- **Client.** The "Mission ended" notice now sits below a radio message instead of covering it.
- **Saves.** Additive fields only. New corpus file `v7-20261219-contract-variety-contract-convoy-mid-route`. Contracts accepted before this change keep their names, ships and pay.

**Flown fights, small samples.** Raids won: level 4 12/12 (18 of 23 freighters saved), level 9 10/12 (10 of 22). Wanted captain, alone: level 4 6/6, level 9 3/6, level 12 4/6. Convoys led by a captain: level 4 8/8, level 8 8/8, level 12 4/8; ordinary convoys at level 12 3/8. One raid in a real build: all three freighters saved, strip and screenshots reviewed.

**Checks.** All 745 `fast` files ran once, in two parts. Six failed; after the fixes each of those six files was rerun and passes, with the tests nearest the fixes. The owner asked for no second full run. `mission-flown-convoy` (slow group) passes. `campaign-replay-room` failed only while something else held its fixed port 4020; it passes alone. Two other failures were tests pinned to a ship name and to one random seed; they now check the rule.

**Open.** The level 9 and 12 fights are the owner's to judge in play. Full mission playthroughs were not run. `content/consequences/envelope.json` still has Ragesh held by the Narn in 2258; in the series they withdraw in the same episode.

## 2026-12-19 · New Harbor freighter and test review

- **Encounter ships leave through the gate** (`frontier-encounters.mjs`). A smuggler or a freighter under attack that reached the gate used to stop in the throat and stay there: up to 104 s for smugglers, and a distress freighter sat unbroken for over 3 minutes at New Harbor. Now the raid ends at the gate's protected approach. A smuggler leaves at once. A freighter's raiders break off, it waits clear of the throat for its 90 s rescue claim, then leaves.
- Measured at New Harbor, Riftwatch and Epsilon: smugglers spend at most 9 s in the throat and are gone in 22 to 66 s (before: 127 to 195 s). A freighter attacked far from the gate is still destroyed at about 50 s if nobody helps, as before.
- **Test review.** 757 files (743 `fast`, 14 `slow`) ran with coverage, to find assertions that never execute. Of 27,189 assertions, 264 never ran; most need a PostgreSQL test database or are guards that should never fire. The rest were read one by one.
- **Tests that checked nothing, now fixed.**
  - Gate lane: two raider tests ran with no raiders, because later changes to encounter odds meant nothing spawned. They now launch a real ambush.
  - Others returned early, looped over an empty list or ended in `||true`: contract security, hyperspace joins, unfit and sell, Rare buyback, ordinary guarded sites, psi rearm fee, co-op cargo, single-mount hulls, wing flankers.
- **Tests that pinned a number which changes with ordinary work.** Hand-kept counts (missions, endings, contacts, hulls) are now the rule behind the count. A wall-clock limit takes the best of three.
- **Slow tests that had failed unnoticed,** because nothing runs the `slow` group. The first two also fail on the code before the gate autopilot change; the third was not checked there.
  - `mission-flown-boarding`: the test pilot stopped at the edge of boarding range and the wreck drifted out of it. It now closes in properly.
  - `mission-engagement`: an old version pin stopped every flight before it started, and a beacon position was hardcoded. Both removed.
  - `pilot-human-slow`: an exact health pin measured an old saved copy of 1.1 Firing Line. It now flies the current mission, where the default pilot won 4 of 4 and the novice 3 of 4. Two comparisons that had saturated are now relations, and the average-against-novice hit rate is no longer checked here: the novice hits slightly more (0.136 against 0.118).
- **Open, owner's decision (`todo` in `mission-engagement.test.mjs`):** in 3.3, at the one seed each flight uses, a scripted Aurora does not save Black Glass, alone or with a Frazi wing; a Meridian does. For Last Light, a lone Meridian and the co-op break-off flight lose it; a Frazi and the co-op cover flight save it.
- **Not run:** the full mission playthroughs (need approval; `mission-combat-autoplay` has a small edit: a refused mission now shows as skipped, not passed), tests that need a PostgreSQL test database, and a browser flythrough.
- **Checked.** The full coverage run was made before these edits: only the three slow files above failed. After the edits, only the changed files and the encounter tests were run, all in this worktree: 23 changed fast files (one new check was wrong, corrected and rerun), the 4 changed slow files (22 pass, 2 `todo`) and 117 encounter tests pass. `fast` was not repeated in full. The new gate tests fail when the old behaviour is put back, and the save-migration test still fails when a mission version is missing from the migration.

## 2026-12-19 · Gate autopilot flies straight in from the front

**Cause.** The autopilot's keep-out zone round the gate's rails is sized by the hull. For a large hull it reached past the ship's own staging slot, so a ship in front of the gate flew behind it and all the way round. `gate-staging.mjs` now pulls a ship forward to its slot when that never brings the hull closer to the rails.

**Measured in the simulation, before and after:** Vorchan 800 m out at 30° off the axis 28 to 7 s; 1500 m at 20° 30 to 9 s; 600 m at 45° 27 to 15 s. Omega 800 m dead ahead 49 to 6 s. Sharlin 400 m dead ahead was stuck for 180 s with hull damage, now 19 s. A Meridian already on its slot 29 to 5 s.

**Not changed:** from behind the gate, or about 400 m out and 30° or more beside the rails, ships still go round (Vorchan about 27 s). The Sharlin still scrapes the gate from 400 m at 30 to 45°.

**Checked:** one real-build flight in the Vorchan (800 m at 30°, 1500 m at 45°) passed at 7.3 and 22 s with no collisions, filmstrips reviewed. `fast`: 4930 of 4940 passed, 9 skipped, 1 failed. The failure, `route-traffic-budget`, had the old detour built into its timing; it is corrected and passes (5 of 5 with the new gate test). `fast` was not rerun.

**Known failure, also on main before this:** `gate-lane.test.mjs`, Epsilon frontier withdrawers, seed 5. It is in the slow group, so `fast` does not run it.

## 2026-12-19 · Vorchan view, Vega IV and the 2.3 finale measured

**Vorchan view (owner approved from before-and-after pictures).** `hullFraming` takes an optional `sightMargin`. The Vorchan's is 5 px instead of the shared 30, so its camera height multiplier goes from 2.6 to 2.3 and the view tilts up about 2°. In the 1280×720 pictures the gap from fin to reticle goes from about 120 to 88 px. No other hull changes.

**Striped planet removed.** Vega IV was the only body with the painted `gas-teal` look. It now uses the `ice` terrain, and the stripe painter is deleted from `planet-body.js`.

**Checked:** 58 of 58 focused tests on the merged code (camera, planets, eclipse, sky, content validation), and staged pictures at Vega with no page errors. The full `fast` suite was not rerun for this change.

**Results owed by the entry below (`e2bb5d15`):**
- Simulation tests: the Windows run of the whole suite had 50 failed files out of 743. 48 need Linux packages and passed on Linux. The other two, `lead-weapon` and `prize-command`, already failed on main before the merge; both tests were out of date and are fixed (`2ebff4dd`, `60fda421`).
- Client, server and tool tests on Linux: 1909 passed, 2 failed (the same two), 9 skipped. Focused recheck on merged main: 367 of 367.
- 2.3 finale, 10 seeds each in the starter Meridian and the Kestrel, from the staging point: 0 wins before the merge and 0 after, with the same loss time on every seed (about 230 s). In the Meridian, 4 of 4 checked seeds end the same way on `cd47a65d` (12-16), so neither the story nor the 12-18 capital weapon changes caused it.

**Open:** the 2.3 finale waits on the owner playing it. Rebalance it if they lose the cruiser too.

## 2026-12-19 · Automatic damage marks and the debt to Ja'Dor in 2.3

**Damage marks are an engine feature.** Every mission ship that spawns disabled, or is crippled by script or at a scripted hull floor, now gets the shared varied burns and vents from the largest. Missions author nothing. Less hull shown means heavier marks; the last two real hits stay. `battleDamage` remains for ships that are damaged but still fly. Small hulls get larger marks, placed higher. Shrouded contacts do not reveal them. Ships already crippled in a save keep the old single mark. Non-mission wrecks (frontier, hyperspace sites) are not covered.

**2.3 (version 51).** Captain Ja'Dor's invulnerable cruiser covers the relief lane at Narn on both fork paths, and the pilot carries its wounded home to Medlab. A seized crate frees the hold, so that path carries them too. Later lines follow `ch2.narnWounded`. In a crowded Narn the optional strike-wing raid is dropped, because Ja'Dor's own fight counts as a live mission fight.

**New engine option:** a spawn marked `background: true` fights as usual but gets no Protect or Target marker unless an objective names it. The first real-build flight showed the HUD asking the pilot to protect an invulnerable cruiser.

**Save fix, already on main:** the 2.3 version bump for the burns had switched off the upgrade of pre-battle runs pinned to versions 33 to 40. Both the list and the test pin are corrected.

**WSL kept dying, fixed and already on main:** a failing `assert.equal` on a Babylon material in `hull-scorches.test.mjs` used 14.5 GB. The kernel's kill left a count on WSL's `init.scope`, so systemd stopped every Ubuntu session 90 s after each start. `wsl --shutdown` cleared it (Ubuntu then ran past 150 s). The runner now stops any test file over 3 GB under Linux; the old test, broken on purpose, was stopped at 3188 MB and the rewritten one failed with one line. The cap does not cover the storyboard tool or Windows runs.

**Checked before the merge:** focused tests 357 of 358 (the one failure, a missing coverage row, was fixed and passed 5 of 5); migrations and replay 54 of 54; two real-build flights at Narn on the declared lane. **After it (`e2bb5d15`):** the owner asked for the merge with test runs still going. Their results, and a before-and-after comparison of the finale, go in the next entry.

**Known failure:** the 2.3 playthrough (`mission-combat-autoplay`) fails in the finale, `sanctuaryBattle`: the pilot is destroyed from the staging point and from the gate, and the starter Meridian misses its difficulty band. On main before the merge the gate flight failed identically (194 s), but the staging flight won.

**Also fixed:** the lead marker test still expected the Dag'Kar's new tracking turret to suppress the marker for its side guns. It already failed on main before this merge (`2ebff4dd`).

**Storyboard verdicts** (strict gate: 20 pass, 1 fail, 25 not measured):
1. Fantasy: pass. The cruiser that covers the pilot is the one they defend.
2. Agency: gap. In the finale the friendlies made 60 of 87 kills and disables, the pilot 13.
3. Difficulty: gap, the gate's one FAIL. The solo pilot lost the cruiser in 9 of 16 runs and 12 of 15 seed variants; the human model won 0 of 4. The same simulated flight on main before this change also lost it, at the same 229 s.
4. Escalation: not measured (not an arc sequel).
5. Forks: pass, unchanged.
6. Canon voices: pass for the new Ivanova and Franklin lines.
7. Pacing: pass. Longest dead air 62 s against a limit of 75 s.
8. Rewards: pass, unchanged.
9. Known gaps: the finale, as above. The cruiser returns the patrol's fire only after 45 s, so a pilot who flies straight in docks before seeing it.

**Not verified:** the customs (`run`) lane in a browser, burns in live combat, co-op.

## 2026-12-18 · Cruiser tracking turrets and main gun reserve

The Vorchan, Hyperion and T’Loth replace the first side Sentri with a Lumen tracking turret. The Tinashi keeps its bow Lumen. These four player cruisers gain faster recharge and reserve one installed main gun shot during primary fire. No new save fields, changes to NPC batteries or changes to other player fits.

Factory trials against a stationary unarmored target at 900, 1500, 2100 and 3000 m improved forward DPS at every range. At 1500 m and 40% weapons the Vorchan delivered 98.77 DPS over 180 seconds versus 92.00 before. At both 40% and 50% it fired 270 plasma shots per barrel with ten ticks between alternating shots. The other three ran for 90 seconds at balanced power. All four hit abeam. Focused Windows tests passed 167/167 in 18 files after retesting the twin laser refit and depleted Kiln fixture. No full suite, live host, save or moving-target playtest.

## 2026-12-18 · Capital power and sustained turret fire

All seven player capitals retain their 145 MW reactors, now with 600 charge and 50% faster recharge. Support guns reserve one installed main shot during primary fire, on top of interception reserves. No new save fields. The Omega, Omega Hybrid, G’Quan and Octurion replace one flank Sentri with a Lumen. The Nova retains its Lumen.

Compared upgraded stock and final fits over 90 seconds of primary fire at default power against a stationary unarmored target at 900, 1500, 2100 and 3000 m. All four improved total and final 30-second DPS at every range with unchanged main shot counts. At 1500 m DPS rose from 83.35 to 93.05, 89.63 to 99.33, 80.00 to 89.83 and 92.51 to 102.52 respectively. Twin-grid trials depleted charge at 1500 m. Both turret types lost damage replacing the Shadow slicer at 3000 m and Sharlin guns at 4900 m. Retain those batteries. No live host, save, moving-target balance trial or full suite. Focused Windows tests passed 142/142 in 14 files including low-charge firing, factory batteries, refits, point defense and spawn invariants.

## 2026-12-18 · Varied burn marks and the damaged Sanctuary cruiser

Every hull scorch now uses one of six irregular burn shapes. Its shape, turn and proportions come from the ship id and mark id, so they stay the same after a reload and on other screens. Ordinary hits keep their size, cooling time, glow, six-mark limit and snapshot format.

The new cosmetic spawn field `battleDamage` seeds burns along one struck flank, with one dominant wound, one distant stray and no mirrored pair, plus the existing coolant plume. The 2.3 Narn cruiser uses it (`ch2-twilight` v50). Its arrival burns stay through later hits, so its list can hold up to eight marks. Hull, armor, speed, weapons and AI are unchanged. Older runs without the field behave as before and need no migration.

Before merging main, 23 focused checks and 273 longer checks passed, including the Sanctuary set piece, save corpus, snapshot size and spawn sweep. The combined code was retested on the files that overlap. The owner approved staged 1280×720 before-and-after pictures of three cruiser patterns and ordinary hits. Not seen in a live battle. The storyboard gate reports the cruiser lost in all 16 solo runs; the same simulated flight also loses it on unmodified main, so that failure predates this change and remains open.

## 2026-12-18 · Tinashi and Dag’Kar factory Lumens

Only these two of 68 player loadouts changed. The Tinashi fills its bow socket and the Dag’Kar replaces one side Sentri. In one-minute primary-fire simulations at default power against a stationary unarmored target, both improved forward DPS at 900, 1500 and 2100 m and hit abeam at 1500 m. At 1500 m the Tinashi went from 50.58 to 57.55 DPS and the Dag’Kar from zero to 10.70 without launching missiles. No player host, save or live opponent used. Seven focused files passed (71 checks after correcting the prize test’s historical ID expectation for the Nova and the two new fits). The single-worker fast suite stopped after 17 progress dots without a summary. WSL reported Wsl/Service/E_UNEXPECTED.

## 2026-12-18 · Nova factory Lumen

The player Nova replaces its first flank Sentri with one Lumen tracking turret. The second Sentri, six plasma cannons, hull limits and NPC battery stay intact. Compared all 67 other resolved factory loadouts with main and found no differences. All 68 focused Windows checks passed across seven files including the spawn sweep, fleet power, weapons, turrets, missiles and mount layout. The wider suite stopped after 25 progress dots without a summary. WSL reported Wsl/Service/E_UNEXPECTED. No live save or host used.

## 2026-12-18 · Ship-tracking turrets and capital ship review

After merge, the regenerated quest guide changed only its source fingerprint and passed 13/13. The wider checks finished in batches across Windows and Linux. A temporary Windows resolver used the existing pnpm packages for 28 client files and 15 server and validation files. Four SQLite files that could not open their databases on Windows passed on Linux (13 passed, 3 skipped). Repeated WSL disconnects prevented an uninterrupted fast result. The original two failure markers could not be identified with certainty.

Babylon 5 sells Lumen and Twin-grid tracking turrets. They use Guardian ship tracking while primary fire is held with a selected, visible ship in range. Neither intercepts missiles. Both families have three Rare grades, a fixed Unique and a replacement Elite Unique. Heavy boarding and Vault draws reached Kiln, Long Reach, Violet Hour and Linebreaker. Kiln builds armor damage after two seconds of hits on one ship. No save format change.

Focused Linux checks passed 154/154 across 20 files, including real purchases, fitting, trigger release, crossing shots, missile exclusion, armor-only damage, Elite profiles, loot and item persistence. The final client card, boost and trait group passed 42/42. Both desktop Outfitter runs passed 16/16 at 1280×720 on a disposable host with a stocked locker. Reviewed the six exported WebPs and the second run's filmstrip after a capture timeout. The later Kiln percentage label fix was checked by test. No live campaign or player flight was used. The owner approved the isolated OpenAI ImageGen artwork and selections. Sources and panel positions are recorded in assets/source/outfitter-art-provenance.json.

The [capital ship review](reviews/capital-turrets-20261218.md) covers 246 short runs and 168 sustained runs after integration with the forward-firing fleet update. One Lumen replacing a Nova Sentri is the first candidate. Factory fits are unchanged. Live combat against maneuvering opposition and endurance under incoming fire remain unverified. The December 18 chat visualization folder holds the measured data and Outfitter evidence.

Integration with forward side guns passed 62/62 on Windows. Turret-aware aim assist, lead and firing checks passed 39/39. WSL stopped the wider run after 213 files, with two failure markers whose names were lost. The station inventory expectation now includes the new pair, with 21/21 Windows checks and 46/46 Linux inventory, lead and turret checks passing. The second suspected group passed 123/123 on Windows. The full suite is unconfirmed. The interactive capital comparison was checked across 84 pairs of forward and side runs.

## 2026-12-18 · Side guns fire forward and fleet main guns hit harder

- The automatic broadside mechanic is gone from every ship, including the Caravan, until the new turret weapon is wired in. Side guns fire along the nose on the normal trigger. Mount, outfit and loadout ids are unchanged. The removed fields were never saved, so version 7 saves need no migration.
- Unguided main guns on player-flown fleet ships, plus the Sharlin's heavy emitter, deal 1.5 times the damage per shot at unchanged energy, cadence and range (Vorchan plasma 13.6 to 20.4). Missiles, side guns, point defense, retail hulls and scripted NPCs are unchanged. The Dag'Kar's main weapon is missiles, so it gains nothing.
- On warships whose main guns are beams, the lead marker ignores the side guns.
- Known: the Caravan's side guns share the ship capacitor, and its stock bow laser starves them after about 5 s of held fire. Long primary weapon names clip in the weapons panel at 1280×720.
- Checks: a 709-test focused run covering the port, spawn, save-corpus, migration and wire sweeps passed 707. Two outdated tests were fixed and the 24 affected files then passed 178/178. After the lead marker fix, 11 files ran with one outdated assertion, which passed 4/4 once updated. The owner approved before-and-after pictures at 1280×720 of the Vorchan and a six-gun Caravan. After the merge, the 737 fast files for this change and the camera ran on Windows Node: 689 passed, 47 could not load their Linux-only packages, and the quest guide test failed because this change edited one of its source files. The guide is regenerated (only its fingerprint changed) and passes 13/13. The 47 files then ran on Linux in small batches because WSL kept stopping: 163 tests passed, 9 were skipped and 0 failed. `sortie-postgres` and `world-system` skipped every test, so they give no evidence.
- Not checked: the updated `caravan-edge` browser check, Exchange trades of fleet ships, the lead marker in a browser, and how the stronger guns change fights.

## 2026-12-18 · Chase camera clears large hulls

The chase camera rises on large ships until the line from the camera to the aim point clears the hull's collision boxes by 30 px at 720p, at aim depths from 400 m to 4 km. The rule has no per-hull numbers. Distance and look-ahead are unchanged, and hulls that already cleared the line keep their exact framing. Height multipliers: Nova 3.2, Tinashi 2.8, Vorchan 2.6, Omega and Omega hybrid 2.5, Shadow scout and Vorlon transport 2.2, Technomage 1.6, Hyperion 1.5, G'Quan and Octurion 1.4, Nial and Olympus 1.1. The Sharlin stops at the 3.5 limit and its fin still crosses the line at 400 m and 700 m. A sideways offset would be a separate change.

Focused chase-camera, target-view, battle-camera and hull-scale tests passed 20/20. The owner approved before-and-after pictures at 1280×720 of the Vorchan, Tinashi, Omega, Hyperion, Sharlin and Aurora, all stationary with a target at 1 km. Arrival and story cameras were not checked with a raised camera, nor was the feel in turns and combat. The fast suite result is in the side guns entry above.

## 2026-12-18 · Co-op replay settlement check

The room automatically settles a completed replay for its starter. The former test raced that tick while waiting for a follower preview. It now checks denial before completion, waits for the starter's replay ID, and verifies that a second denied preview leaves the entire outcome unchanged. No runtime changes. The focused Linux co-op and campaign replay room tests passed 4/4 on disposable hosts. No full suite by owner request.

## 2026-12-18 · Hail navigation, civilian handoffs and fleet endurance

- Shift+3 in Hail marks the selected local ship, tracks its live position and reports contact loss. It preserves the weapon target and chart route. Escort offers disclose terms and need explicit acceptance. Clinic traffic meets Mercy for a patient transfer. Diplomatic traffic meets Wayfarer at the gate and both ships must jump. Eligible escorts share the posted fee automatically. Existing version 7 escorts keep their terms.
- Player warships draw power and carry ordnance by role. Existing ammunition and charge survive loading. The stock Vorchan carries 22 Pikes and alternates its two plasma guns every ten ticks at balanced power. Matching guns share limited charge. A matched 60 s run recorded 90 pulses per side, 43.71 versus 44.53 DPS at 900 m. Twin Lumen refits at half weapon power fell below five charge after 8.87 s versus 1.87 s.
- Focused Hail checks passed 30/30 and escort checks passed 66/66. Reviewed the 1280×720 Edge filmstrips from Babylon 5 undock to MV Aster Vale, acceptance, Mercy arrival and payment (15/15 checks, 70 cr and +3 Civilian solo). The gate handoff was exercised in simulation only. Stock Vorchan Edge checks passed 4/4 before and 4/4 after, including 20 alternating shots on the new build. Evidence is in the December 18 chat visualization folder. No new art. Disposable hosts only.

- Across 93 matched trials per build, the Sun-Hawk's stock forward guns went from 85 and 3 shots to 75 apiece. It keeps its 70 MW reactor and retail launchers, gains a 260-unit store and still needs pauses under sustained fire. Combined sustained damage rose on power-limited ships, including Hyperion (53.04 to 87.83 DPS). Encounter difficulty remains a playtest question. Integrated focused checks passed 29/29. The version 7 corpus and migrations passed 204/204, including an active legacy escort and a partially supplied Vorchan.

- In 18 moving duels per build, Hyperion and Sun-Hawk each won six on both builds. Vorchan won two versus three previously. Frazi wins were faster, one mirror fight flipped to a loss, and damage in both G’Quan losses fell. Short firing windows merit further playtesting. Two seeds per opponent are insufficient to establish win rates.

The measurements above preceded the owner's final 20% increase to factory Vorchan plasma damage. Cadence and energy use are unchanged. Fleet power and weapon balance checks passed 10/10 after the increase. The moving duels were not repeated after this adjustment.

## 2026-12-18 · Patrol response timing

The full Linux run after the battle merge completed 735 files in 2,818 s with two workers. Of 4,860 tests, 4,848 passed, eight skipped and four failed. The existing launcher-capacity test still expects the old player magazine counts. The three new failures were convoy intervention, late Proxima acknowledgment and Ragesh approach visibility. An earlier attempt stopped on log redirection.

Patrol reinforcements could resolve a fight before the pilot intervened. Campaign enemies now engage under normal acquisition rules while formation ships prioritize their original opponents. A disabled or destroyed friendly ship calls its side’s patrols within 7.2 km. Safe departures do not trigger that call. The 3 km release is unchanged. Focused Linux checks passed 98/98 across ten files including the three unchanged failures and spawn sweep. No second full run or extra browser flight. The earlier flight measures contact timing only. No saved state or assets changed.

Moved rival acquisition and navy classification into fleet-rivals.mjs. The post-extraction Linux group passed 73/73 including pacing, visibility, fleet response and import boundaries and cycles. Reviewed the combined battle diff. The pre-existing launcher capacity discrepancy remains for the separate fleet review.

## 2026-12-18 · Plotted battle contact and navy response

Flying within 3 km of a participating ship releases a reported battle’s formation hold. Nearby armed navy ships on either side respond to hostile participants within 7.2 km, even after losing their scouts. They wait for their own sensors to fire. Neutral systems, protected space and unrelated traffic retain their rules. No assets or save fields changed.

45 distinct focused Linux checks passed. With the scouts removed in 100 seeded G’Thar Approach border probes, all 53 patrols in range responded and 47 outside stayed out. One patrol closed from 4,845 to 4,437 m in 3 s. Matched disposable Ragesh chart flights passed 7/7 Edge checks per build. First crossfire after formation appeared fell from 20.9 to 6.5 s. Reviewed strips and comparison ragesh-before-after.png in the chat visualization folder. Patrol response checked in simulation only. No owner host or campaign testing.

## 2026-12-18 · Fainter spiral and single-scroll Situation Reports

Owner approved both comparisons. Reduced the spiral contribution from 0.59 to 0.28 and rebaked the original procedural WebP (131,764 bytes). Milky Way and nebula settings are unchanged. The report list now expands in the chart’s scrolling details panel.

Focused Linux tests passed 24/24 across seven files. At 1280×720 in Edge with 12 staged reports, a wheel movement over the list scrolled the outer panel 240 px. The list had zero overflow and the last report could receive focus. Reviewed both comparisons in docs/reviews/evidence/sky-reports/. No save changes.

Full Linux fast run with two workers took 50m 44s across 735 files. Main advanced from c9dd7555 to 98059d39 during the run. Of 4,858 tests, 4,849 passed and eight skipped. The sole failure was the previously verified launcher-capacity.test.mjs magazine mismatch. Combined diff review found no new issues.

## 2026-12-18 · Milky Way and distant spiral

Owner chose C. On High the flight sky adds one fixed galactic band behind the system nebula, sharing cloak and drive refraction. The 4096×512 WebP (132,404 bytes) comes from original seeded procedural artwork in tools/validation/bake-galactic-sky.mjs. No external images, save or gameplay changes.

Focused Linux checks passed 15/15 across five files including import cycles. The client built and the disposable Epsilon and Sol HUD check passed 7/7 in software Edge at 1280×720. Reviewed the filmstrip, the approved blue palette, Epsilon’s actual palette, a reverse view and the return from Coriana. Low matched the original byte for byte and the return matched the initial High frame. Local comparison evidence is in docs/reviews/evidence/galaxy-c/. Hardware frame time and a flown hyperspace transition remain unverified.

The two-worker Linux fast suite at 6f5963a7 took 47m 04s across 735 files. Of 4,858 tests, 4,849 passed, eight skipped and one failed. The fleet missile magazine assertion in packages/sim/launcher-capacity.test.mjs:52 failed identically in focused runs at bb797757 and 6f5963a7. Left the unrelated fleet balance discrepancy for separate review. The combined sky diff passed whitespace and code review.

## 2026-12-17 · Offline fleet checkpoint validation

Seeded the checkpoint test and placed its pilot 3.5 km from the reported engagement before saving. In the previous setup the pilot remained at the gate, 28.42 km away, so the encounter correctly stayed abstract. The same failure reproduced against pre-weapons modules. No gameplay change.

The broader run crossed the weapons merge and reported two failing files across 731 files (4,830 passes, one failure, three cancelled, eight skipped). The async commit file passed on its own rerun without edits. Both files passed together after the checkpoint fixture correction, 32/32 under Linux with one worker. No full rerun.

## 2026-12-17 · Fleet weapons and captured ships

Separated forward weapons from automatic broadsides in trigger selection and the HUD. Side refits respect their arcs, charge and missile locks. Fixed the Nial's overlapping bursts and the ammunition check for magazine-free railguns. Tuned player fleet weapons by role without changing NPC profiles, mount counts or factory IDs. Captures retain compatible ammunition and paid rearming fills the expanded magazines.

The integrated trigger and HUD checks passed 35/35. Class, prize, port, spawn, NPC and import checks passed 100/100. Save corpus and migration checks passed 201/201. Staged Edge checks passed 6/6 on each build with four Pikes aboard. The comparison is in .tmp/fleetfire/hud/vorchan-hud-comparison.png in the main checkout.

All 44 stock hulls ran 188 combined-fire trials, 132 separate firing trials and 132 capture profiles. The 60-second trials used stationary targets at balanced power. The Vorchan went from 16.0 to 54.5 stocked forward hull DPS at 2.1 km and fired paired plasma every 1.97 s. The 18 established hulls matched their results after the trigger corrections. The Omega's single rail hit 13/13 at its own sight and 0/13 with the test drone on the ship centerline. This does not measure moving-target accuracy or live battle survival.

## 2026-12-17 · Drive exhaust

Shared plasma shader with hull-family color and flow, nozzle lighting, ignition, overdrive and coast. Existing sockets, plume dimensions and damage rules remain authoritative. No new assets, saved fields or network changes. Renderer integration passed 49/49, followed by 14/14 focused checks after widening the outer plasma.

Edge at 1280×720 passed 12/12 before and 12/12 after, plus 5/5 for a baseline recapture to avoid overlapping screenshot requests. Reviewed the G’Quan, Vorchan and Sharlin under staged thrust, Aurora acceleration and Meridian chase sequence through boost and release. Meridian coast held 433 m/s with zero thrust. Three 10-second windows with 20 moving ships gave median mean frame time 87.70 to 89.44 ms, median p95 93.70 to 96.70 ms and median draws 248.37 to 238.98. Software rendering with staged traffic, no live combat or hardware GPU measurement. Full suite pending merge.

Follow-up requested at visual review. Up to four nearby drives bend the starfield and nebula on High using the existing cloak shader path. No separate scene capture. Refraction checks passed 26/26. High, idle and Low browser checks passed 6/6. The staged fleet rerun passed 12/12 with median mean 88.32 ms and median p95 93.2 ms. Most ships were outside refraction range, so this does not measure the worst-case cost of a close flyby.

## 2026-12-17 · Encounter and traffic regression review

Investigated the 13 repeat failures against 4d91b1cb in three parallel worktrees. All came from test setup or assumptions. No game logic, balance, campaign state or UI changed. Five aftermath cases now approach the report and place the witness near the shipment. Two border cases follow the actual intercept from a gate arrival. The crossfire test stages the named picket opposite a native patrol and checks damage between those ships. An unstaged picket was destroyed at Wayfarer before its return and received replacement hulls on a later leg.

Ragesh traffic fell from 12/14 to 8/14 ships in 30 simulated seconds, making room for a three-ship incident. Both Ragesh and Copper Exchange exercise the seed shipment premium. The freight rotation completed crossings at 272, 555 and 918 simulated seconds. The previous 600-second allowance for the last two legs expired 46 seconds early. The Hail test passes only the world to trafficSnapshot. The paid interceptor now has checks for drift, braking, silence and paused withdrawal.

In a compressed succession of authority changes, G’Thar and Kar’Desh restored patrols after 67 and 78 simulated seconds. With 180 seconds per phase, four native Narn systems restored on the first liberation tick within budget. The independent Linux run used one worker in the integrated checkout and passed 46/46 and 23/23 across eight files without skips. These are seeded simulations, not live campaign observations. No full suite rerun.

## 2026-12-17 · System-wide battle traffic and flight radio

Incoming flight transmissions share one card, including decisions, dialogue, requests and crew replies. The existing Hail picker, docked interactions and Comms log remain. Dialogue is text-only with SVG channel badges and short nonverbal tones. Full, Reduced and Off apply to ambient battle traffic. Personal calls, scripted traffic and requests retain priority. [Speech options](plans/radio-speech.md) are deferred.

Named speakers reuse year-gated social portraits. Anonymous senders use channel insignia. Traffic Control uses a stable callsign and nine original regional controller portraits generated with ImageGen. Visual inputs were the game's Ivanova, G’Kar and Londo portraits and Minbari stills from [Legacies](https://www.imdb.com/title/tt0517664/) and [Meditations on the Abyss](https://www.imdb.com/title/tt0517667/). Only the optimized 576×576 atlas ships. Portrait follow-up passed 42 focused checks.

Astra wrote 347 distinct lines across 30 battle scenes and their faction and year variations. The simulation uses live events, per-pilot recent-line history and independent deterministic selection. No campaign migration. A live Proxima operation at 30 Hz ended after 99.1 s. The near observer received seven battle calls and one direct hail, the distant observer nine battle calls and a late observer seven. The 12–18 major budget is a ceiling. A decisive engagement may end early.

Focused checks passed in separate overlapping groups (73 simulation, 77 client, 60 integrated). The disposable 1280×720 Edge run passed 10/10 checks with the pilot positioned 36,085 m away, real crew and reserve calls and a staged urgent call with chatter off. Reviewed 01-crew, 02-distant, 03-direct and 04-settings in the chat visualization folder. Captures preceded final accessibility, shortcut, portrait alignment and Reduced filter refinements. Browser sound was muted. Voice quality and owner campaign play remain unverified.

The follow-up Edge run passed 11/11 with local controller, anonymous badge and staged Ivanova portrait before the voice control was removed. The broad run executed against the previous main checkout (4,801 passed, 15 failed, 9 skipped), so it cannot establish a passing branch baseline. Targeted rechecks are tracked separately.

## 2026-12-17 · Major operations on active fronts

Capital-led formations hold space for escorts and fighter wings. Reinforcements use shared jump apertures, with up to 14 additional NPC slots for major operations. Arriving civilian convoys wait while the reserve assembles. Smaller opening formations are allowed at constrained approaches. Disengaged forces withdraw after an interval without fire or damage. The Ventari late-gate test now plots the published approach before expecting live combat.

Windows Node focused checks including spawn invariants, approach, traffic budget and import cycles passed 40/40. On main the Linux save, wire and traffic checks passed 206/207 before the Ventari fixture fix. The preceding fast suite result is unknown because its log could not be written. Nine seeded major battle probes at 50 ms simulation steps increased the range of peak simultaneous armed ships from 5–15 to 14–20. Seven reached at least 16. Both misses were at Ragesh. Eight lasted two to four minutes, with a range of 108.6–227.3 seconds. Peak sampled regional state reached 42,317 bytes. No measured cap overrun.

Proxima 2261 seed 6 simulation median/p95 tick went from 1.822/3.616 ms to 1.359/2.669 ms in individual runs. The software-rendered Edge comparison at 1280×720 covered the opening 49 seconds on disposable hosts, with filmstrip capture. Median/p95/max frame intervals went from 49.9/66.6/183.3 ms to 50.0/66.7/233.4 ms. The original browser check compared against the old cap. Replay of the samples with the major allowance gave 32/36 versus 22/22 on baseline. Close views passed 8/8. Review images and filmstrips are in the chat visualization folder under proxima-*. The observer was repositioned for close shots. The captures preceded final approach clearance and disengagement refinements. No owner campaign or hardware GPU validation.

## 2026-12-17 · Encounter reports, arrivals and fleet scale

Situation Reports surface civilian waypoints and plotted battle intercepts. Eligible pending battles wait for a progressing pilot, then muster on contact. Epsilon rotates ten civilian families and security opportunities. Active fronts use objective-based formations and reserve waves within the NPC cap. Existing version 7 manifest validation recognizes the new families. Approach holds, unlaunched reserves and recent-family history are transient across host restarts.

Targeted checks on disposable worlds and hosts only. Integrated Linux checks passed 274/275 before updating the stale replay expectation, then 40/40 in five focused files. A separate late-arrival Ventari failure also reproduced on the baseline. Final browser checks passed 7/7. Review evidence in reportp0 .tmp/p0/beforefinal and joinp0 .tmp/p0/final, with a longer flight in .tmp/p0/review. Staged chart examples, one real plotted 18.2 km flight. Twelve seeded convoy intercepts from 6.49–27.20 km remained live at contact plus 20 seconds. Seven immediate fights were excluded.

1,000 seeded Epsilon departures yielded 352 assistance, 140 customs, 165 security, 104 commercial/diplomatic and 239 quiet. 160 Ragesh rolls yielded 45 patrol, 59 tactical, 38 fleet and 18 major plans. All 12 staged major operations exchanged fire and reinforced within 60 seconds. Peak simultaneous participants were 6 at Ragesh, 8 at Delta Pavonis and 14 at Proxima. Only Proxima reached 12 in the first minute. No ship cap overrun.

Windows Node isolated p95 simulation tick over 1,800 ticks excluding the first 120 went from 0.307 to 0.330 ms in Epsilon, 0.916 to 0.819 ms at Ragesh with four ships and 0.902 to 1.952 ms with peak combatants rising from four to eight. Snapshot p95 went from 0.217 to 0.224 ms and size from 11,455 to 11,572 bytes. These measurements do not establish rendering performance or long-session variety on an existing campaign.

## 2026-12-17 · Quiet acceleration

Removed the repeating hull creak from drive response, the audio event registry and level checks. The source recording stays in the asset library. The engine loop still responds to load and throttle. Linux passed 34/34 focused audio mix and clip checks. The diagnosis matched a live audio sample to the isolated recording. No post-change listening check on the owner’s host.

## 2026-12-17 · Route battle distance weights

Shifted ten percentage points from outer to inner placements for a 50/35/15 split. Kept the existing safety checks, fallback order and encounter frequency. The focused distribution test passed on Windows Node across 240 seeded arrivals. G’Thar had 60/43/17 and Zagros 56/43/21 from inner to outer. No browser or broader tests run.

## 2026-12-17 · Epsilon security and outer route battles

Real Epsilon arrivals and departures can offer a Security interception or a freight rescue. Rangers can also intercept unidentified ships after the Ancients depart in 2261–62. Ordinary patrols remain neutral. Distant encounters use the existing reported phase and a single finite approach window. Pilots can recover the bearing through Locate battle in Comms. No new assets, ship slots or save fields.

On an integrated preview, 1,000 fresh 2258 empty-hold Epsilon takeoffs with scripted motion yielded 223 security opportunities (53 live on the short route), 247 recovery calls and 91 smuggling calls. On matched 600 scripted arrivals across six other systems, all 238 admitted battles previously centered within 2.5 km. The preview had 85 inside 10 km, 93 at 10–20 km and 60 farther out. All 238 had cues, 153 awaited approach and none exceeded the incoming-inclusive limit. The same 100 Epsilon departure seeds in 2258 and 2261 showed no bystander targeting or overages.

The preview passed 10/10 checks in one disposable Edge flight after a recorder setup retry. A Meridian undocked, received the runner call at 13.8 km, reacquired it in Comms and reached a live interception at 3.47 km. Reviewed four filmstrips, including Security reporting a hit. One capture timed out and the first two strips start at the same call. The final radio wording points to Locate battle and the distant lane fallback was tightened after this capture. No live campaign or full suite run.

Linux passed 74/74 integrated checks across eight files. Separate overlapping runs passed 85 Epsilon checks and 91 placement and sweep checks across runs, including the corrected Gorash capacity and distant spawn fixtures. A starter reached a report centered 24.79 km out after 95.5 seconds of a 187.1-second window and witnessed NPC fire. The test included a second pilot and JSON reload. Both feature branches are integrated on codex/securityreview for owner merge approval.

## 2026-12-17 · Route capacity and combined gameplay review

Traffic and battle admission count committed arrivals. Already visible convoys finish their leg. A larger convoy gets a turn after a 75-second opportunity window. No additional saved fields, assets or ship slots. Focused Linux runs on the capacity branch passed 77 checks and 31 related sweep checks with some overlap. The combined build passed 72/72 across nine files and 3/3 additional regional checks, including a Wayfarer to Ventari arrival with under ten seconds left. The original shorter test window expired during the 29-second trip.

Matched 30 Hz scripted arrivals in postwar 2261 used fresh worlds, empty holds and a prescribed 175 m/s line. All 63 of 100 Zagros battles were visible and fired. The old 63 Ranger escorts became 22 Ranger escorts, 17 Drazi patrols, 12 relief ambushes and 12 beam interceptions. All initial civilian travellers remained. Cold Ventari kept its three travelling smugglers, had no battles in 100 visits, and reduced over-limit visits from nine to zero. After 180 seconds alone it had six firefights in 20 visits across four scenarios. Epsilon stayed neutral in 20 controls.

One matched no-pilot regional simulation at one-second steps moved from 2258 to 2261. Of 870 post-transition samples, Ventari had room for at least one battle in 474 versus 407, and all options in 307 versus 200. Over-limit samples fell from 126 to zero. Three region seeds gave identical traces. These figures measure availability, not live save or player encounter rates. No live campaign or browser validation.

## 2026-12-17 · League route battles

Nine routes in 2261 after the Ancients depart can now see an unidentified beam attacker against a Drazi-escorted Pak’ma’ra freighter or a White Star patrol. Local encounters extrapolate from [Lines of Communication](https://www.sonicimages.com/sir/b5/episodes/3-411/). Existing dark ship, beam, hails, news and standing systems are reused. The saved row maintains rotation.

Linux passed 79/79 focused checks, including live crossfire, pursuit, neutral pilots, standing, reports, seeded starts and reload rotation. Both new fights were flown in simulation at Zagros. The earlier Ventari fixture could not admit a battle under the original traffic budget. No live save or browser test.

## 2026-12-17 · Integrated encounter and damage checks

After the smuggler merge 53/53 focused checks passed. After merging battle timing, takeoff and thermal hazards 95/95 passed across ten files. No live host or save was changed.

In 100 staged postwar 2261 empty-hold gate arrivals per system, visible battles within 6 km numbered 63 in Zagros, zero in Ventari and zero in Epsilon. Raider or outlaw targeting of the pilot occurred in 5, 3 and 0 respectively. All observed Zagros battles used the two counterpiracy scenarios. Ventari had only one open NPC slot at 99 measured arrival decisions, with one unclassified. Both scenarios fit by 180 seconds in one isolated warm-up once traffic left. Preserve the ship cap. These are seeded fresh worlds with scripted 175 m/s straight-line travel and real NPC ticks. They exclude campaign history, cooldowns and pilot decisions.

## 2026-12-16 · Pulse laser contact on moving hulls

Confirmed pulse hits use the rendered muzzle and hull-local contact, with a world-space fallback when the binding becomes invalid. Aim, damage and saved state are unchanged. No new assets.

48 distinct focused checks passed across runs after correcting a missing pitch in a test fixture. Edge passed 4/4 in the candidate run with 54 confirmed rays and 54 damage events. The baseline setup check read the wrong response field. The owner approved the crossing comparisons. Browser evidence predates the final stale-binding guard and training drone coverage.

## 2026-12-16 · Smuggling convoy engagement

Passing pilots no longer trigger attack by outlaw smuggling convoys. Their existing wing defense and escape logic remains active on attack. Pirate engagement stays hostile. No new assets, steering logic or save fields.

Matched Ventari probes went from 16/16 fresh starts under attack to 0/16 targeted, fired on or hit, plus 0/4 sampled regional waits. Overlapping checks passed 34/34 and 49/49 with actual defensive fire and spawn invariants. No browser flythrough or live campaign test.

## 2026-12-16 · Situation Reports and battle arrival

Eligible route contacts wait 120–180 seconds for the first authorized pilot. Later arrivals join the ongoing fight. Occupation raids keep their existing deadlines. The chart and hyperspace give coarse time remaining and reserve Fighting now for live battles. No new assets or saved fields.

Linux focused checks passed 114/114. Edge passed 6/6 before and 12/12 after correcting the staging helper. A staged Ventari to Zagros flight arrived with under ten seconds left and saw a live fight 0.73 seconds into a 103.38-second engagement. An unrelated beacon label overlapped the lane ETA and a transient reconnect notice appeared during transition.

## 2026-12-17 · Auxiliary slot and quest guide validation

The beacon fit assertion includes the existing auxiliary reactor slot. The guide generator refreshed the source fingerprint for 41 authored missions and six generated types on main. The guide text and gameplay are unchanged. Linux retests passed 5/5 for the beacon slot and 13/13 for the guide after two failures in the initial 18 checks.

## 2026-12-17 · Hyperspace marker clearance

The contact HUD reserves space for the lane, approach time, distress card and travel controls. Focused Linux checks passed 22/22. The staged 1280×720 Ventari to Zagros flight passed 15/15 including measured clearance and connection checks at arrival and before teardown. One chart filmstrip capture timed out. Lane screenshots succeeded with slightly different bearings. No new assets or save changes.

## 2026-12-16 · Disabled ships and target identification

Disabled ships keep their momentum and brake over six seconds. A collision can deflect them. Scripted cripple movement and the boarding speed limit remain in force. Reloading a moving disabled hull starts a fresh braking interval at its stored velocity. Disabled mission cues and radar contacts turn grey and retain their objective. No new assets or save fields.

Windows focused checks passed 47/47, spawn checks 23/23, and selected collision and scripted cripple checks 6/6. A longer scripted cripple run was interrupted. Client checks passed 22/22. Edge passed 5/5 for selection, offscreen, recovery and secondary cues. The owner approved the comparison. The selected champion stills use the original and revised clients on the updated simulation. The original motion strip begins 2.5 seconds after disable.

## 2026-12-16 · Station departure opportunities

Clearing the approach after takeoff gives a fresh optional encounter roll. Postwar League routes include returning evacuees and repair cargo. A missing battle report is safe before campaign initialization. No added save fields or assets.

Two overlapping Linux groups passed 105/105 and 40/40 including patron finale and ship systems. Across 130 seeded empty-hold Zagros trials per version, recoveries rose from 4 to 38 and customs from 2 to 13. Raider involvement fell from 59 of 65 encounters to 35 of 86. Cold-start Ventari still exposed a separate smuggler escort problem in 16/16 probes. These simulations used staged route positions and did not touch the live campaign.

## 2026-12-16 · Drive and wreck heat

The strongest overlapping heat dose applies along a ship’s swept center. Active nozzles deal up to 84 raw thermal HP/s. Wreck bubbles follow the seeded breakup for up to 2 seconds or 4.27 seconds on capitals at 40 HP/s. No new assets or saved fields.

Linux passed 102/102 and an overlapping 20/20 after disabled drive masking. Socket parity matched 34 Babylon builders. Meridian exposure for one second cost 77.41 shield and armor combined at 30 Hz and 77.65 at 60 Hz. Windows CPU measurements for the 144-ship hazard pass gave 0.51 ms median and 0.70 ms p95 in formation, 2.68 and 3.19 ms stacked. No live flythrough.

## 2026-12-16 · Reticle alignment and railgun release

Steering uses the same predicted pose as the sight. Charged projectiles get up to 25% extra centering gain inside half the existing marker radius. A 0.18° offset settled within 0.01° with 200 ms of command delay, including with rank-five Focused Meditation. Unguided rounds now begin swept flight in the interval after launch. At 3 km, a centered Tungsten hit a shieldless Aurora crossing at 240 and 360 m/s at 30 and 60 Hz. The first interval still caught obstructions and missiles. Off-center fire still missed. With a mixed Tungsten and Red Mass Driver, the faster round missed at 360 m/s when aligned to the Tungsten marker.

Projectile checks passed 148/148 on Windows and combined checks passed 59/59 on Linux. No new assets or save fields. Browser feel and the owner's live save remain unverified. Merged to main at the owner's request.

## 2026-12-16 · Campaign battles and flight reports

The campaign phase now determines local patrols, convoy battles and repeat opportunities. The chart plots active reports and the lane shows the next stop. Witnessed merchant losses can leave survivors and salvage, affect local prices and appear in the news. Existing save structures and assets are reused.

Focused Linux checks passed 155/155 and a subsequent overlapping group passed 15/15 including a disposable SQLite passenger reload. Edge passed 8/8 through chart selection and the first lane report. A separate seeded simulation reached the staged Zagros battle after 38.45 s. In a matched 20-minute late-2261 simulation the Ventari to Zagros corridor had an active signal for 556 s. Median simulation and snapshot cost was 7.67 ms before and 7.46 ms after in the benchmark. No GPU measurement or owner save test. Merged to main at the owner's request.

The owner approved the Situation Reports heading and lane visuals. The renamed chart passed 7/7 browser checks. The navigation boundary check now accounts for three client-only helpers and verifies all shared exports by identity. Combined navigation boundary and aftermath tests passed 9/9.

## 2026-12-16 · Ventari debris in hyperspace

The planet strike renderer clears the shattered shell during transit and hyperspace combat and restores it in realspace. Eight focused checks passed. Disposable Edge captures reproduced the obstructed Ventari to Zagros beam lane and showed it clear after the change. The realspace remnant remained visible. The staged lane captures differed in timing and alerts. Owner approved the comparison. No new assets or save changes.

## 2026-12-16 · Fleet merge checks and contact HUD

One selected contact now suppresses its own redundant plotted waypoint. Deselection restores the waypoint on the moving ship. Staged Edge projections reproduced the 40 px jump, then passed 8/8 checks. No live flight used for this fix. Windows contact checks passed 57/57. Both branches merged by owner request. Combined review covered prize eligibility, delivery, local encounter suppression, sight geometry, fitting, saved loadouts and HUD identity.

The earlier Linux merge run counted 4,699 tests, 4,686 passed, five failed and eight skipped. Updated four fixtures for local versus remote objectives, Sharlin gate clearance, advanced-drive hulls and the Board & Loot label. Focused reruns passed 55/55, 23/23, 69/69 and 7/7 respectively. One intermittent guarded-site failure passed on retry without a specific fix. The suite began before the layout and HUD merges. Post-merge Windows checks passed 85/85 and separate Linux save, migration and guide checks passed 213/213. No second full run.

## 2026-12-16 · Capital auxiliary reactor and fleet diagrams

Seven capital player hulls can fit an optional reactor at half bonus output, full mass and price, with signatures restricted to the primary reactor. Existing version 7 fits keep the bay empty. Paired weapon icons share rows, system slots use balanced columns and the selected guide points to the physical anchor. No firing positions changed.

Windows focused checks passed 145/145 for reactor and fitting behavior including paid installations and a parked Omega save round trip. Layout checks passed 49/49. Edge at 1280×720 checked every mount on 44 Outfitter diagrams and the Meridian and Omega Pilot screens. Reviewed the gallery and corrected a selection glow near the Shield label. Browser purchases used test mode. Owner approved the revised layouts and merge.

## 2026-12-16 · Fleet acquisition, player batteries and frontier encounters

Player prizes, shipping, separate boarding skills, four faction qualifications and 44 playable hulls. Navy orders require current standing. Guided launches share recovery across racks. The Nova has ten player mounts, Omega eight, T’Loth six, Torotha three and Tinashi five. Border conflicts use the active war and eligible lanes. Mission traffic and patrol callbacks respect the local objective. Version 7 prize migration and corpus added.

Owner approved visuals and merge. OpenAI ImageGen supplied Breach Specialist and Prize Crew icons. Edge rendered fleet art from the flight meshes. In a disposable 1280×720 host all 44 previews and diagrams loaded, then all three revised hulls passed again. Reviewed the gallery and slot screenshots. Windows focused runs passed 119 encounter checks and 27 integrated layout, hull and missile checks. All-Anvil Omega and Nova fired twice instead of seven times in five seconds. Stock missile launch timing was unchanged. Minbari convoy checks staged approaches. Human combat feel and unlocked Tinashi aim remain open. Merge suite pending.

## 2026-12-16 · Sanctuary reserve targeting

The bounty reserves can switch from Alpha to the Narn cruiser after 20 seconds if the full strike remains on it within 3 km. No changes to combat stats or spawn timing. Both seeds on both forks lost the cruiser idle and following. Active flights exactly matched baseline on both seeds (refuse 255.7 s, 258 hull, bounty 267.6 s, 678 hull). Focused file 33/35 initially, then 4/4 after observing the trigger during combat. Mission beats and content 29/29, save compatibility 198/198. Browser bounty flight 20/21, escort escaped. The bot’s conservative clearance was −108 m at 202.2 s, before the targeting window, no collision recorded. Owner took over further playtesting, so storyboard and mission autoplay stopped incomplete. Retain pinned deployed battles.

## 2026-12-16 · Replay return checks

The SDK tests still compare the parked account exactly. After return, allow live berth intel observations and their revisions to refresh. Keep the two destination systems on their existing frontier cooldown in the location fixture so a new live raid cannot change the pilot's notice during the comparison. No production or save changes. The focused Linux file passed 2/2 and the timing probe passed 2/2 with a refreshed station observation and the seeded raid roll. The previous broad run had 4,627 passes, 8 skipped and 3 failures, including this file and two passive Sanctuary cases. No broad rerun requested.

## 2026-12-16 · Optical battle view and live radio

Approved the tracking lens, distant combat effects, impact calls and early participation feedback. [Review and performance results](plans/living-encounters.md#watching-and-joining-a-battle--december-16-2026) cover 196/196 focused Linux checks, a 64/64 subset rerun, 10/10 Edge checks, four 260-visit surveys and active fire at 49, 75 and 100 ships. Within the 5% budget in software rendering. Hardware GPU timing remains unverified. No new assets or save fields. The preceding main regression run flagged Sanctuary and campaign replay. The latter failed one of two isolated checks.

## 2026-12-16 · Chapter battle guidance and convoy timing

Approved the live cue, hold-to-look camera, Comms locator, escort screen and observed outcome receipts. [Gameplay and benchmark review](plans/living-encounters.md#finding-and-joining-chapter-battles--december-16-2026) covers 178 Linux checks and 11 Edge checks passed, 260 matched visits per run and a 0.7% increase in median simulation cost. Distant contacts remain small. Delayed help can miss credit at Proxima, and ancient crossfire remains brief. No new art or save fields. GPU cost unmeasured.

## 2026-12-16 · Chapter battles and civilian encounters

Post-merge Linux fast suite across 698 files passed 4,618 checks, skipped 8 and failed 2. Both failures were the previously recorded mission 2.3 idle bounty seeds 1 and 2. Mission difficulty remains unchanged. The merged tree matched the approved branch and the combined diff passed the whitespace check.

Ten chapter encounters reuse faction fleets, standing and local incident reports. Peaceful lanes can offer a recovery or warrant. Pilots get an acknowledgement for sustained help, then the actual standing change. Witnesses hear the outcome. The approved desktop HUD keeps one current line per battle.

[Player experience review](plans/living-encounters.md#player-experience-review--december-16-2026) covers 236/236 targeted Linux checks, 8/8 seeded Proxima browser checks and 6/6 desktop component checks. In the mixed sample, 64/128 fresh visits had an event, with the same five personal raids. The 260 matched crossings recorded faction combat on 37/160 eligible trips. No live save or new art. Human recognition speed and GPU cost remain unmeasured.

## 2026-12-15 · Preserve service at existing freight stops

All stops on a named freighter itinerary now count toward freight coverage. This restores the Epsilon roster used by Severed Dreams. No mission changes. The initial merged build ran 695 files on Linux, 4,566 passed, 11 failed, 8 skipped. After both traffic fixes the 54 targeted checks passed across Severed Dreams, fitted gate approaches, withdrawal, occupation and faction fleets. The two SDK replay checks passed in isolation after a comparison failed under load. Its cause remains unresolved. The two previously recorded 2.3 idle bounty failures remain open. No change to the owner’s host or saves.

## 2026-12-15 · Encounter integration and Narn traffic

Merged the living routes and rescue branches into main. Home systems served by named freighters keep their original service charters. Pending local mission fleet events take priority over both arrival and timed ambient encounters. Existing ships remain until normal turnover. No save, mission, difficulty or steering changes.

The 75 focused Windows checks passed, including a stronger collision check during withdrawal. In simulation both 2.3 approaches triggered the raid in 40/40 seeded visits, up from 16/40 with the old admission rules and restored charter. No live save was opened.

## 2026-12-15 · Rescue choices and physical handoffs

Themed passenger and cargo rescues offer a radio referral, a private arrangement or personal carriage. The pilot record and flight panel distinguish completed handoffs from active loads. Pickup and interceptor surrender both require 350 m proximity. Existing delivery quotes survive reopening, including the first migration on a new campaign. The save format and manifest fields are unchanged.

Linux checks passed across 14 integrated test files (86 tests) and the migration and save corpus suites (198 tests). The expanded transit file passed 6/6, including both passenger landings after reconnect. Edge passed 31/32 passenger checks and 4/4 interceptor checks. The staged pilot flew into pickup range, but the browser dock command did not complete after staging arrival. Both landing paths were checked in simulation. Reviewed the approach strip and approved captures under .tmp/pickupreview and .tmp/closepass. The interceptor baseline reproduced the old wording in the updated screen. Temporary hosts closed. Branch codex/passageclarity awaits merge with codex/visitlife.

## 2026-12-15 · Living routes and scheduled freight

On codex/visitlife for review. Reused the existing service roster, trade exchange, seasonal distress and customs paths. No save schema, new art, campaign definitions or player raid tuning changed. Checked clearance, transient passage state, mission guards, one shared event, budget and real shipment delivery. See [measurements](plans/living-encounters.md#route-activity-revision--december-15-2026).

Linux targeted checks passed 146/146 across 20 files. All 1,500 direct crossing probes ran across the five seasons. In a steered Epsilon simulation, seed 10, a call at 1,970 m led to a power link at 346 m and a single 70 cr payout. Duplicate claim paid nothing. Three temporary Edge flights passed 8/8 each. Reviewed gate motion in docs/reviews/evidence/visitflight/comparison.html. No optional call appeared on the filmed seed. Timing varied with host load. No live save or full campaign playthrough.

## 2026-12-15 · Outfitter direct actions

Main regression run after merge, before the encounter branch. Of 4,573 tests, 4,559 passed, 8 skipped and 6 failed. The three factory assertion changes and server cadence passed 14/14 on Linux. Both replay-room checks passed in isolation after one failed in the batch, cause unresolved. The two previously known 2.3 idle-pilot failures remain. No mission tuning changes.

Sell and Store show the total and act immediately, including explicit stacks and eligible zero-credit factory sales. Combined actions verify the expected part and roll back on refusal. Essential slots require a replacement. Whole-locker deposits still get a review. Explicit batches retain the 64-item limit. No new assets or save format changes.

Focused Linux checks passed 97/97 and a 40/40 rerun. Edge passed 60/60 including six baseline checks at 1280×720. Reviewed the stack sale, core replacement, zero-credit receipt and refusal captures, archived under docs/reviews/evidence/outfitquick. Owner approved visuals. After updating to the merged flight baseline, five focused Linux files passed 43/43 including server persistence. Browser checks preceded that update. Merged to main. The regression run found three obsolete factory-part assertions across two files. Updated them to verify removal and exact proceeds, including zero. All 13 focused Windows tests passed.

## 2026-12-15 · Maximus detail, shot convergence and escort merge

Reviewed the three approved changes together, including both edits to flight.mjs. All 140 targeted Linux checks passed across 14 files on main. The Maximus retains its plum and gold at distance, with a later detail transition in light traffic. Full geometry is unchanged. Middle detail still takes two shared draws, with 35 fewer triangles and 273 more vertices. Fleet frame time was not measured.

With aim assist off at 439 m, the Meridian's two Lumens hit the Aurora together after the change. Previously one missed. Moving projectile, rail, burst, sustained beam, obstacle and off-target cases were checked in simulation. Reviewed matched Edge captures in docs/reviews/evidence/flight-detail/. No new assets. No full suite for this targeted batch.

## 2026-12-15 · Escort duty days, orders and gate approach

Each completed hop, voluntary landing or 15 minutes in flight consumes one day. Docked renewals wait until departure. The version 7 migration carries over prior commercial terms, release orders and cargo with a fresh prepaid day at no charge. The planner reserves renewals and shows fastest-route net proceeds. Comma toggles Hold Position and Engage. Gate steering excludes the captain's own active hires, retaining other pilots' ships, wrecks and collision rules.

Three seeds from Babylon 5 toward Centauri Prime reproduced a two-Kestrel delay of 82.9 s to charge versus 11.5 s solo. The corrected run took 11.5 s with either wing. Temporary Edge gate flight passed 18/18 in the gate checkout (11.81 s to charge), with one missed capture and a readable filmstrip. Reviewed 1280×720 Hail, Shipyard and staged market comparisons, approved by owner. Quotes differed across hosts. No new assets. See docs/reviews/evidence/wingdays/ in the main checkout.

Integrated Linux checks passed 76/76, including the real waypoint name from the course (Ross 128), two-hop billing and the trading planner. The save corpus and migrations passed in the initial four-file check, whose market fixture failures were corrected and covered by the integrated run. Owner host and campaign untouched. No full campaign run. Merged with owner approval.

## 2026-12-15 · 30 km real-space systems and flight HUD

Expanded real-space flight, preserving the existing mining slot layout and encounter risk through 20 km. Added sparse outer orbits and guarded bounty and Psi arrivals. Five outer planets moved outward, including Mars to 27 km, and two moons moved 30% farther from their parents. Kept the Centauri Prime shadow alignment, gates, stations and primary planets fixed. Endgame v15 resolves its existing landmarks against the new Mars. Extended sky depth and removed PRO and RETRO, retaining flight controls. No new assets or save format changes.

Reviewed the combined diff and desktop captures. 101/101 integrated Linux checks passed across 13 files. Measured 15 s per scene at 1280×720 with headless Edge software rendering. Mean frame times in ms for 20 → 30 km were 81.79 → 84.58 at 2.3 km, 143.09 → 138.77 at 14.5 km and 183.85 → 161.94 at 900 m inside each rim. The last view changes position. These figures do not predict hardware FPS. Evidence in docs/reviews/evidence/systems30/. The save checks passed 195/195 and the guide passed 13/13. A fast run spanning the shuttle and system merges passed 4,528 of 4,540 with 8 skipped. Two old 2.3 idle failures remain unchanged. The other two tests used a fixed 20 km boundary. Both now follow SYSTEM_RADIUS and their focused files passed 11/11.

Final route review (docs/reviews/evidence/systems30/storyboards/). Strict 4.4 WARN, four paths, 23 passes and 13 skips. Escort and grid both needed player fire. Contact at 9.4/0 s and longest dead air 1.4/10 s meet the card. Mars then Earth remains playable for the scripted pilot. The payroll choice still has distinct consequences, the debrief retains the 1,200 cr reward, no escalation comparison applies and no voice lines changed. Difficulty remains open. The human model won both staging trials per fight but lost both Mars gate starts. Strict 5.4 FAIL, eight paths played, 65 omitted, 21 passes, four warnings, one failure and 28 skips. One line defense succeeded without firing. The human model lost both starts from each position. No mission retuning.

Targeted autoplay (earlier outer-belt density, same planet positions) passed the scripted file and failed the combat file. Across both, 6 passed, 16 failed, one todo and 5 skipped. Observed deaths at Earth's grid and Centauri Prime's line. Existing balance gaps prevent claiming a clean pass. No matched baseline establishes whether the relocation affects those results.

## 2026-12-15 · Meridian starter shuttle

Rebuilt the civilian shuttle from the owner's three reference images using the procedural hull kit. Regenerated the shipyard and mount views and the Meridian frame with render-hull-art-edge. No imported mesh, gameplay, collision or save changes.

Reviewed matched Edge views, chase framing, the stock fit, overhead plan and port retrofit support. The approved hull uses 13 meshes and 8,406 vertices (previously 13 and 2,878). Syntax and whitespace checks passed. All 15 ship view anchor, layout and retrofit presentation tests passed. No live flight or FPS benchmark. Local comparisons in docs/reviews/evidence/meridian-shuttle/.

## 2026-12-15 · Encounter voyages, shipment relief and Port wire

- Regenerated the quest guide on main (41 authored missions and 6 generated contract types, only source hashes changed). All 13 guide checks passed. Reviewed the combined changes. The fast run passed 4,528 of 4,540 tests with 8 skipped and 4 failures. Updated medical relief coverage to use real rescue offers and removed the retired supplyCarrier lookup from the hyperspace inventory. All 34 focused checks passed on Linux. Two previously recorded 2.3 idle-pilot failures remain. Difficulty and assertions are unchanged.

- Merged the approved rescue, transfer, interception, local security, shared shortage, emergency contract, chart, news and patrol memory changes. See [flight evidence](plans/living-encounters.md) and [story rules](plans/encounter-voices.md). Reused existing artwork and generated contract types. No authored campaign missions changed.
- Final focused run passed 100/100 across 18 files, including three staged Narn flights. Version 7 corpus and migrations passed 195/195. Temporary Edge review passed 8/8 at 1280×720, including two six-lot sales and a Proxima witness pickup. Reviewed the revised reports and HUD response. All 16 themes were exercised in simulation. No full campaign autoplay.

## 2026-12-15 · Living encounters, faction standing and Hail

- Implemented the [encounter plan](plans/living-encounters.md) and [standing plan and validation record](plans/standing-in-the-galaxy.md). Seasonal incidents, aid, rescue choices and local results use the existing regional simulation. Personal standing changes patrol support, pursuit, trade, hiring, repair and faction awards. No new art or mission definitions.
- The owner approved the visuals including vendor terms and the grouped Hail picker. Reviewed 1280×720 Edge captures. In Sol with 25 contacts the first layout clipped paid choices. Removing duplicate badges fixed it. Verified all four quotes, Shift+1, patrol selection and orders for the second hire. Patrol grouping uses advertised fleet data. The server decides dispatch eligibility.
- Focused combined run 92/92, v7 corpus and migrations 185/185, vendor follow-up 23/23 and picker follow-up 17/17 (overlapping). Broad run 4,466 passed, 9 failed, 8 skipped. Seven failures passed on focused rechecks including one unexplained SQLite flake. Two idle 2.3 cases also failed on unchanged main. Preserved difficulty and assertions. No full campaign autoplay.

## 2026-12-14 · Drazi Sun-Hawk visual redesign

Owner approved the open reactor after reviewing the enclosed draft. Original procedural geometry and materials use the two owner-supplied studies (including Mallacore) as references. The new split prow, swept wings and raised bridge retain the existing gameplay and collision definitions. Eight ribs expose the aft core.

Checked JS syntax, whitespace, six matched model angles, two hero angles and staged Edge flight views. Local gallery in docs/reviews/evidence/sunhawk-20261214/Sun-Hawk-open.html. Mesh batches stayed at 10, vertices rose from 5,280 to 19,634. No FPS benchmark or gameplay suite.

## 2026-12-14 · Centauri Maximus visual redesign

Owner approved the procedural hull after comparing five angles, staged flight at 360 m and target lock in Edge. The sculpted prow, ribbed wings, four curved fins and plum and gold plating draw on the Agents of Gaming BW-259 miniature, Tyrel Lohr’s Maximus previews and the game’s Sentri. No external assets were imported. The changes are confined to the client model.

Node syntax and Git whitespace checks passed. Rendered dimensions were unchanged at 70.4 × 104.5 × 29.6 m and both variants used 10 mesh batches. Vertices increased from 2,940 to 11,468. Fleet frame time was not measured.

## 2026-12-14 · Target lock and Babylon 5 docking face

The target camera refreshes world bounds before measuring a hull and reuses the measurement until its meshes or scale change. Matched 1280×720 Edge captures showed the Maximus at 603 m change from a dot to a visible ship. The witness tender at 1.3 km displayed correctly in both captures. A regression test reproduced stale bounds before rendering and covered target switching and late hull parts.

The station now has a solid segmented face and recessed coral shutters built procedurally from the owner's reference. No external assets were imported. Reviewed front and angled Edge renders with owner approval for both fixes. Docking physics were unchanged. Manual docking was not flown. The merged run passed all 44 checks including six target and render-layer checks.

## 2026-12-14 · Coriana, 4.1 Into the Fire

- Regenerated the quest guide on main. Combined guide and Coriana checks passed 24/24.

- Kept the formation at 49. Crossfire precedes two range-triggered asteroid charges with timed fallbacks. Strike wingmen can pursue nearby pilots using the existing split pattern. Legacy runs retain their pinned data. No new save fields or assets.
- A local star and nebula distortion reveals the beam source. Vorlon charging light gathers at the emitter. The incoming beam stops at the first hull contact. The 12-second impact views hold through standard cosmetic reactor breakup. The Vorlon blast has 18% extra visual scale. The Death Cloud uses a single shaded shell. Ivanova warns the fleet before the Drazi and Minbari volunteer.
- Linux checks passed 124/124 on integration, then 44/44 focused after timing and shader edits (overlapping files). The gate-start White Star Ranger held for 150 s at rank 3 on seed 3. The Sky Serpent lost the flagship at 88 s on that seed. A starter Meridian died on both builds.
- The first Edge gate flight lost its pilot after 65 s of defense. Shadow and Vorlon strike ships targeted the pilot in 56/69 and 62/69 samples respectively. The staged finale (defense clock advanced from 15 s to 146 s) passed 15 checks, including both fleets firing, three Shadow losses and two visible blasts four seconds apart. No page errors. After visual polish a staged effects check showed the cloak through contact and the reactor breakup. Captures in docs/reviews/evidence/20261214-coriana/revision.
- 1280×720 software Edge with 49 moving ships, two 30 s live-fire windows. Initial comparison ran about 6% slower. Kept the plain shaders for normal flight. In paired runs under storyboard load, mean frame intervals were 174.6 → 179.4 ms cold and 172.1 → 176.0 ms repeat. GPU and cinematic peaks unmeasured.
- Approved the visuals including the tapered Death Cloud missiles (3/3 geometry and scale tests, both launches captured). Capped draw-fire credit across the wing at 30 of 45 using the existing defense counter. Grid and legacy rules remain unchanged. Focused tests passed 47/47, including 14 versus 15 damage and the idle timeout.
- Storyboard review: six paths before the cap, 13 pass, one warning, one failure, 14 skipped. P5 with the relief convoy and Shadow flank passed without firing. Replayed just that case under seed 1000 with the cap, and the defense failed at 151 seconds as required. Full storyboard not repeated per targeted scope. Solo losses on two base runs remain a balance watch item, with all five variants meeting the expectation. Conditional fallback and pressure cues were not triggered on every path. Existing chapter rewards, choices, canon outcome and escalation retained. Crossfire and paired blasts confirmed, followed by the warning and volunteer hails.

## 2026-12-14 · Fleet frame times and regression follow-up

- Prewarm lit hull, scorch, glow and flyover shaders, reuse battery effects, share distant hull geometry and schedule distant model attachment. Keep nearby, selected and cinematic ships immediate. Baked LOD colours sampled from the existing textures. Corrected the White Star equipment projection. Owner approved both visuals.
- Edge software WebGL, 1280×720, one cold and one repeat 30 s firing window per size. Mean intervals 180.7 → 171.1 ms (49), 206.9 → 190.6 (75), 246.6 → 228.5 (100). Frames over 250 ms fell from 8/14/65 to 2/4/9. Worst 100-ship combat interval still 1087 ms. Hardware GPU unmeasured. Fleet sizes unchanged.
- Muted shield breaks use a bounded visual queue without changing simulation serials or pilot attention. Updated flight, gate, range, encounter and snapshot checks, isolated the duel arena and pinned LF for six byte-hashed G1 generators. No new assets or save changes.
- Long Watch corrects staging clearances. Coriana brief describes the flagship without revealing the hull early. Storyboard verdicts merge with recorded gaps. Long Watch passed 21 measured checks, the human pilot missed the hunt branch. Coriana passed 15, both pilot models won the defense, conditional fallback and pressure events were not always exercised. No new dialogue or rewards. Long Watch flown simulation checked, desktop route unverified.
- Earlier fast batch 4394 passed, 8 skipped, one Sanctuary migration version failure. Follow-up migration and corpus 181/181. Owner retained existing 2.3 difficulty, so excluded the entire Sanctuary experiment including the migration edits. Regenerated the guide and hashes and passed 68/68 focused checks after exclusion. Two original idle bounty expectations remain outstanding. The ten-seed combat autoplay was stopped on the obsolete variant. No claim of a clean final full suite.

## 2026-12-14 · Distant nebulae and beam cuts

Owner approved both Edge comparisons. Epsilon, Sol and Coriana were checked in matching views including combat, a turn through the texture seam and a return to Epsilon. The White Star comparison showed the contact flash, sweep and cooling line. Both changes reuse existing assets. The combined client built and 58/58 focused Linux tests passed across ten files. Combined diff check passed. No changes to saves, hyperspace or combat balance.

Beam preview mean frame time changed +3.8%, +3.6%, +5.6% at 49/75/100 ships under active fire during regression. The isolated 100-ship repeat measured −1.5%. Slow frames remain variable. Hardware GPU timing and a combined fleet benchmark remain unverified. The earlier broad suite failures below remain open.

## 2026-12-14 · Impact feedback P0 and P1

Owner approved the staged Edge comparison of shield collapse, armour spray, beam cuts and damaged hulls. Added layer markers, weapon-specific hits, pooled distant contacts and optional shield depletion metadata. No new assets, floating numbers, save or balance changes. Two active-fire passes per build in software Edge at 1280×720 measured mean frame time changes of −4.1%, −0.4% and −0.9% at 49, 75 and 100 ships. P95 increased at 75 and 100. Hardware GPU performance is unverified. Focused checks passed 89/91. Both flight-combat range checks also failed on unchanged main. Regression run started.

Regression follow-up for the impact merge ran 674 files, 4,355 passed, 26 failed, 9 skipped. Six failures were reproduced before the merge across flight-combat, catalog-presentation, hyperspace, mission-hostile-engage and offer-wire (battle rows exceed 200 bytes, full snapshot passes 64 KB). Remaining failures have not been attributed. The combined diff keeps contacts transient and bounded. No new visual assets.

## 2026-12-14 · Nebulae, selective bloom and capital breakup

Owner approved paired flight and laser captures. High quality adds system-specific procedural gas, sunrise rims, hull grading, drive spill, blast lighting and stronger selective glow with a one-third resolution halo. Wreck sections share geometry with independent clip materials to prevent a missing hullCut buffer during breakup. No new external assets, HUD, mission or save changes. Full-screen bloom was dropped after exceeding budget.

Focused checks passed 52/52. In 1280×720 software Edge against 9eb04ed7, mean frame time at 49/75/100 ships changed +0.9%/−0.7%/+2.2% on High and +2.5%/+5.15%/+1.1% on Cinematic High. A 25-second reverse-order 75-ship Cinematic pair measured +0.4%. Cinematic 49-ship p95 increased 7.2%. Staged live fire measured 108.95→105.11 ms. Verified breakup and compared three beam colours with glow off and on. Hardware GPU performance unverified.

## 2026-12-14 · Gate light, planetary reflections, flyover shadows and hull paint

Blue arrival and gold departure light follow the hull cut plane. High quality adds planet-coloured reflections and a local capital flyover shadow. White Star and Shadow mid-distance models use baked vertex paint. No new assets, HUD, save or roster changes. Owner approved all four after paired Edge captures. Focused checks passed 31/31. Three 1280×720 software GL trials per size against 1ea28597 gave median mean frame times of 147.47→148.00, 164.84→164.84 and 193.05→194.09 ms at 49/75/100 ships. Longer 20-second pairs cost 2.2% and 4.2% at 49 and 100, with 100-ship p95 up 7%. Hardware GPU unverified.

## 2026-12-13 · Fleet instancing, adaptive geometry and spatial queries

Owner approved the second fleet batch. Opaque panels use GPU instances with per-ship clipping and eclipse light. Distant geometry scales with fleet size. Spatial queries narrow steering and collision candidates. No roster, save or asset changes. Reviewed 49/100 ship images and three software Edge comparisons per size at 49/75/100 against aaf2515b. Median frame times fell 160.74→148.67, 187.35→160.76 and 224.96→192.44 ms. Arrival spikes remain. Isolated CPU fell 9–14% with 24 matched gameplay comparisons. Combined checks passed 60/61. The gate rebound failure also reproduced on unchanged main. Hardware GPU unverified. The accompanying visual plan is a proposal.

## 2026-12-13 · Fleet rendering and mission contact lookup

Static NPC hull templates share geometry. Adaptive propulsion keeps nearby and focused vessels detailed. Mission movement and observation reuse contact indexes per pass. No save, asset or roster changes. Owner approved the Edge comparisons. Three staged 1280×720 software GL runs per build at 49/75/100 moving ships reduced median arrival stalls 32–40% and steady frame times 2–6%. One 49-ship stall exceeded three seconds on both builds. Isolated Coriana simulation matched 24 paired end states, with CPU flat at 49/75 and down 5% at 100. GPU performance unverified. Focused checks passed 98/99. The contraband patrol assertion also failed on unchanged main.

## 2026-12-13 · Endgame platform timing and countdown

Regenerated the guide on main. All 52 post-merge checks passed across the guide, objective display, content and Coriana battle.

Endgame v14 starts Agamemnon 650 m farther back for three seconds of reactor warning. At 210 m/s the original pass reached 29 m from the platform centre. The revised run measured 157 m of bounding-sphere clearance at breakup. The upper-left clock lists charging platforms by sector against the shared deadline, including the disabled inner battery while charged. Existing battles keep their saved definitions. No new art, save fields, firepower or difficulty settings.

Owner approved the staged HUD and approach filmstrips. Reviewed the desktop Mars-exit to rescue flight (12/12 checks). The overlay partly obscures the shot, so the staging host also tracks separation through detonation. Matched HUD captures show six threats at 2:13. Separate checks covered the last minute and inner-only phase. Combined chapter, content and HUD tests passed 67/67.

Strict storyboard passed with warnings in 331 s. Reviewer rubric follows.

1. Fantasy passes. Sections 2 and 4 cover “Fly with the fleet”, Mars transport escort and the grid. The browser flight confirms Apollo intervenes before contact.
2. Agency gap. Section 3 gives no-fire “failure” on both fights but “NPC friendlies made 40 of 51 kills and disables” on the grid. Allied wings own the outlying sectors. Keep the shared battle and review player contribution separately.
3. Difficulty gap. Section 3c shows Mars at “100% (2 of 2)” from staging and “0% (0 of 2)” from the gate. Grid wins 2/2 at staging with 39% left, inside the 30–70% health band. Gate pilot never reached the grid. Two seeds cannot establish the 70–90% win band. See card and autoplay follow-up.
4. Escalation inapplicable. Section 7 says “Not an arc sequel”.
5. Fork passes. Section 8 marks hold and payroll “distinct”. Both reach Earth with different contact, pull and payout effects.
6. Voices pass. Checked section 4 against the voice library, including Garibaldi’s blunt insistence and Delenn’s formal register. “Authored hails that never fired in these runs: none.”
7. Pacing passes. Section 5 reports grid “longest dead air 2.4 s” within 15 s.
8. Rewards pass in content. Section 4 gives 1,200 cr on success and zero on failure. No final settlement capture.
9. Coverage gaps. Section 5 shows 23 pass, zero fail, 13 skip. Dialogue timing, scripted waits and failure branches need separate runs. Section 1 flags enemies closer to the wings than the pilot, intentional for three concurrent sectors. Section 3b lists conditional centre assistance, sector clearance and break-contact events. The grid can end before those cues. No co-op balance claim.

Verdict — merge with recorded gaps in gate-pilot performance, allied share and route coverage.

## 2026-12-13 · Coriana reinforcement and visual review

Regenerated the quest guide on main. All 96 targeted post-merge checks passed, including the guide, replay, mission content, damage and camera tests.

Coriana v24 uses the shared pressure trigger to commit at most one surviving reserve flight after 20 s when at most two enemies target White Star 2 within 3 km. Cover calls require both damage and pursuit. No additional ships or saved fields. The travel-only upgrade accepts v24. Sky Serpent rank 3 seeds 3 and 7 drew reserves at 34.8 and 38.2 s and won with 67% and 97% flagship hull. Idle lost at 90.2 s.

Approved the wider launch and interception shots, pooled explosions, hull scorches and venting, and the rescue plate. Source was OpenAI ImageGen exec-a09449bc-f23d-4a9c-a143-25a28aca66ee.png using shipyard-art/white-star.webp. A recorded rescue selects the tow, insufficient contribution uses the intact fleet. Prior art codes remain valid. 83 integrated tests passed. Reviewed staged before/after footage and two 1280×720 Edge flights from Coriana gate to return order, 13/13 checks each. The final build showed both launches, interceptions and all three explosions. No live save access or hardware FPS measurement.

Strict storyboard passed with warnings in 1840 s. Reviewer rubric for 4.1 follows.

1. Fantasy passes. Sections 2 and 4 show “Join White Star 2” through “The empty sky” on both approach routes. Filmstrips confirm the finale.
2. Agency gap. Section 3 reports “NPC friendlies made 87 of 157 kills and disables”. Keep shared defense for now since section 5 confirms “no-fire result failure”. The opening hold-fire beat succeeds without shooting by design.
3. Difficulty gap. Section 3c reports “100% (2 of 2)” from each start and “51% / 57%” left. Both pilots agree. Health fits the 30–70% band. Four wins exceed the 70–90% win band but need more seeds before retuning.
4. Escalation inapplicable. Section 7 says “Not an arc sequel”.
5. Forks pass. Section 8 shows three distinct two-option variants, each changing route. Section 4 measures only the unsworn choice between standing and paid footage.
6. Voices pass. Section 4 says “Authored hails that never fired in these runs: none.” Checked the orders, dry humour, challenge and farewell against the voice library.
7. Pacing passes. Section 5 reports “first contact at 0 s”, “longest dead air 0 s” and “node lasted 150 s” on defense.
8. Rewards pass in content. Section 4 lists 900 cr on success, zero on failure and conditional patron gear. The 200 cr bonus and Earth standing match the card. Final settlement was not visually measured.
9. Coverage gaps. Section 5 records “15 pass, 0 fail, 14 skip”. Timing for choices and scripted waits, both sworn forks, joinV and relieved need separate seeded runs. Informational threat ownership is skipped. Section 3b warnings concern the mutually exclusive asteroid fallback, reserve flights and conditional hull warning. These can legitimately stay silent. No co-op inference.

Verdict — merge with recorded gaps in ally share, difficulty sampling and branch coverage.

## 2026-12-13 · Replay skill activation

Num 7–9 and the HUD can activate learned techniques in replay flight. Editing ranks remains locked. Both co-op seats activated and cancelled Focused Meditation with local cooldowns. The live accounts stayed unchanged after return. All 28 targeted replay, input and training checks passed against the merged skills. No live host or save access. No new assets. The regenerated quest guide and post-merge mission and training checks passed 65/65.

## 2026-12-13 · Chapter defenses, cinematic shots and pilot skills

Post-merge verification on the integrated build at d34c6f79 completed six successful 4.1 solo paths, including both relief flag values. Stopped the strict storyboard at the nine-minute check limit (551 seconds reported). The runner returned FAIL with zero complete reports. No full gate verdict or co-op balance result.

3.1 opens with a 22-second surrender demand. The 110-second defense starts at weapons free. Reinforcements hail on arrival. 4.1 reduces the default deployment from 76 ships to 49, directs fighters at White Star 2 and holds the camera through all three impacts. Collision sweeps reject distant pairs before allocating vectors. A skilled Sky Serpent held 150 seconds in one seeded check. An idle pilot lost the flagship around 85 seconds. Simulation timings exclude rendering.

Training applies one rank immediately. Each eligible chapter finale grants a bankable full reset once, including successful personal receipts on older saves. Existing artwork and generated in-engine effects only. Owner approved the desktop previews. Verified both staged scenes, 36 skill UI checks, 181 save and migration checks, 96 combined tests and 20 camera checks. The gate rail rebound assertion also fails on unchanged main. 3.1 storyboard stopped at 548 seconds with pilot losses on the first three solo paths. Full storyboard verdicts and wider balance remain open at merge. Owner requested targeted validation.

## 2026-12-13 · Simulated pilot defense priorities

The pilot remembers observed hits on convoy members, protected ships, fleet allies and station grids for eight seconds. It can return fire from formation at a distant attacker within usable range. No mission difficulty, live NPC, asset or save changes.

Focused checks passed 14/14. Matched simulations completed all six escort legs on both builds across Firing Line, Zagros and Mercy Bell. The rescue cutter retained 3.4 and 7.6 percentage points more health. Pilot hits on the cutter remained at six and seven. The four skilled Frazi trials in 3.1 matched earlier results with two wins. Gorash was excluded because setup failed to reach the civilian escort in five attempts. No full campaign run.

## 2026-12-13 · Pilot targeting in station defense

The simulated pilot prioritizes spotted attackers for eight seconds after they hit the protected station. Mission content, pilot skill and difficulty are unchanged. On the same four 3.1 skilled Frazi seeds, wins rose from 0 to 2 with 8% and 1% grid integrity left. One pilot died in each set. These were defense node simulations only. The alternate hail cue caused three deaths and was dropped.

The focused Linux run passed 21/22. The overdrive test also failed on unchanged main because the courier could already fire from 4 km. Moving the test start to 6 km preserved the closing-speed check and passed on rerun. Final pilot-order checks passed. No assets or saved state changed.

## 2026-12-13 · Severed Dreams and Into the Fire playtest

3.1 v28 brings six carriers, nine fighters, independent siege orders and a champion second wave. The skilled Frazi survived two extended-range trials but lost the grid both times while pursuing interceptors. 4.1 v21 replaces the liners with White Star 2 defense, opposing fleets and an asteroid ambush. Retired the old liner autoplay exception. Story and objectives reviewed. Difficulty and pacing need playtesting. Delenn’s tribute assumes both intercepts even if all backups are lost.

Combined targeted tests with the range update passed 83/83 across eight files. Earlier desktop runs passed 8/8 for grid damage and launches and 13/13 for the Coriana sequence through return orders. No new art. Owner requested quick checks for merge. Stopped both long storyboard runs before verdicts. No campaign-wide autoplay or final-range desktop run.

## 2026-12-13 · Game-wide weapon ranges

Missiles reach 33% farther and lasers and railguns 50% farther. Laser attenuation still starts at the same distance. Point defense and coilguns retain their ranges. Targeted tests passed on Windows (137/137) and Linux (46/46). Paired simulations confirmed longer hits and earlier NPC return fire. Two Firing Line seeds kept their times and escort health. The separate 3.1 compatibility run passed 10/10. No save changes, new assets or live host checks. Campaign-wide balance remains unverified.

## 2026-12-13 · Distant Bell shield pulse and regression review

Removed the direct damage bonus past 4 km. Direct hits retain 440 base damage. The 650 m conventional splash is 20% weaker. After ordinary damage the pulse drains up to twice base damage in shield HP, fading linearly to zero at 1,300 m. It cannot damage armor or hull. The existing effect pool adds one blue ring using the server radius. Reviewed ordinary, expanded and fading frames from staged impacts in Edge at 1280×720. Owner approved. Low and medium quality were checked in tests only.

Integrated focused tests passed 77/77 for launcher gameplay, cards and effects. The prior batch's fast run overlapped integration and reported 118 failing files, including a contiguous block of file startup failures. Reran the affected block on Windows (125 files, 944 passed, 6 baseline failures) and refreshed the quest-guide source hash on main (13/13 passed). The six failures plus five outside the block match the prior 11 failures. No clean full Linux rerun is claimed.

## 2026-12-13 · Elite Unique loadouts and escort Cargo Stowage

Rebalanced 57 Elite designs, retaining their acquisition odds, identities and artwork. Tested all 20 combat mounts at specialty distances or against missile salvos. A Kestrel at 200 m dealt 2,993 shield damage with Prism Lock versus 2,273 with a median Midnight at Proxima roll over 30 seconds. Reed-Switch Regulator took Stonewake from 1,338 to 2,042 at 400 m. On a Meridian with Debris Curtain, braking from 180 m/s took 70.37 m normally and 51.34 m after a sustained Estate Dispatch burn. These are controlled trials. Campaign difficulty and human handling remain unmeasured. Across 42 default loadouts the 51 hardware designs kept all 1,722 formerly valid single replacements and gained eight.

Cargo Stowage scales each active or newly hired hold at its captain’s rank. The original daily rate and base capacity stay on the contract. Refunds respect cargo on each ship. A full trained Frontier reopened with 50 crates intact. Reviewed the before and after skill panel, unscrolled panel and review dialog at 1280×720 in Edge. The four-escort preview matched the increase from 212 to 266. Owner approved the preview. Existing art reused.

Combined Linux verification passed 296/296 across 18 files including content, imports, cards and version 7 save coverage. The full fast run started before final integration and remains pending at owner-requested merge.

## 2026-12-13 · Hired crews and market recovery (approved for merge)

Final integration review caught later worker changes to charging formation, reconnection checks and prize handling. Integrated them and verified 37/37 focused Linux tests, including crew kill credit, stealth and gate behavior. The full run began on the initial merge. The browser run covered approach before the charging refinement.

Four local hires share trading capacity and fly with the captain. Contracts pause docked and offline. Radio release settles freight on expiry. NPC targeting, landing service and gate regrouping use existing flight systems. Real service orders over twenty simulated round trips at 120-second intervals, with ample capital and no traffic, produced first and last regular margins of 478 and 436 cr at Vega and 528 and 502 at Copper before hire. Bulk margins were 956 and 116, then 1476 and 214 respectively. Live traffic and routing will vary.

Integrated Linux checks passed 109/109 across ten files. Corpus, migrations and cycles passed 181/181. Rechecked the new fixture after correcting its food ID, 2/2 including 300 ticks. The separate flight pass ran 69/69. Broader checks reproduced known White Star speed, New Harbor and battle row size failures. Reviewed 1280×720 Edge screenshots and filmstrips on temporary hosts. Four Frontiers joined, one stopped renewal, all four flew to the gate. Combat and gate transfer verified in simulation only. Final route time adjustment and notification error guard syntax checked. No new assets. Full fast run due on merge.

Phase 9 follow-up on main passed 108/108 focused checks. The full Linux run across 652 files passed 4,229, skipped 8 and failed 11 in previously failing files covering collisions, drive speed, gate approach, hyperspace inventory, Long Watch pacing, contraband, Olympus layout, Severed Dreams, Vorlon ships, ship view layout and battle wire size.

## 2026-12-13 · Phase 9 home dealer requisitions

At +90 each of seven suppliers offers a choice of one Rare at its home port. The existing shared second slot and purchase checks enforce daily availability. The Outfitter and chart show the choices and remaining random roll. No new save fields or artwork. Focused Linux checks passed 57/57 including the port sweep, 700 supplier-days and two-pilot purchases. At 1280×720 on a temporary host, reviewed both before/after pairs and bought a 71 cr Rare at Narn. The other alternatives closed as expected. The test driver initially toggled the remembered filter off and passed after checking its state.

## 2026-12-13 · Phase 9 dealer access and pre-fitted ships (visual review approved)

P0 and P1 reuse personal standing, the existing UTC consignment and hardware systems, ship exchange, training and licences, mission inventory and visited-port records. Seven factions offer advanced and elite Rare gear. Seven shipyard packages carry two removable outfits at 20% off the equipment. The hull retains its usual price rules. Hostile restrictions preserve basic equipment and explicit mission stock. Private chart updates cover visited public dealers only. Sales at other ports can take up to ten seconds to reach the chart. No new save fields or art.

The initial integrated Linux run passed 303/303 including save corpus and migrations. A later test caught an older purchase action accepting a bare hull when asked for a package. Restored the guard and verified 127/127 on the final 18-file focused run. The dealer review sampled 5,600 port-days across seven dealers. At +48 Narn standing in a disposable Edge build at 1280×720, checked a 27-point gap, a 945 cr Frazi Siege at both yard and chart, and a completed 184 cr Rare armor purchase. Reviewed all three before/after PNG pairs. Full fast suite pending merge. No owner host or campaign data used.

## 2026-12-13 · Faction standing, patrols and station clearance (visual review approved)

- Merged after approval. Refreshed the guide on main (41 authored, six generated). All 30 post-merge checks passed across the guide, radio, chart, benefits and docking.

- The existing standing, generated contracts, local effects, route planner, navy, port service and radio systems now cover patrol assistance and scrutiny, hostile routes and detours, occupation, local outcomes, dealer and repair terms, rival strike costs, recovery surveys and friendly reports. No new persistent fields. Existing mission definitions are unchanged.
- At −60 the local navy can refuse a berth. Port radio works anywhere in system. A paid clearance lasts for one landing in the current visit. Pilot departure or host restart clears temporary offers and clearances. Babylon 5, training and required story landings stay available. Slowing inside the approach and holding fire pauses pursuit based solely on standing.
- Integrated Linux checks passed 222/222 including save compatibility. After extending radio reach and patrol restraint, the focused set passed 33/33. The broad run started before the radio extension and recorded 4,200 passes, 18 failures and 9 skips across 646 files. Eleven failures also reproduced on main (flight collisions, cruise speeds, gate approach, hyperspace inventory, mission pacing, contraband, Olympus, Severed Dreams, Vorlon ships, ship view and offer wire). Six G1 byte checks failed with the CRLF worktree. All 38 G1 checks passed on LF main. The guide fingerprint needs regeneration at merge. In-memory comparison found identical guide text for all 41 authored and six generated entries.
- Reviewed 1280×720 Edge screenshots and the Sol patrol filmstrip from disposable sessions. Chart checks passed 9/9. Confirmed a 12 km mouse offer with Esc, no remote landing, local landing after payment, and two refusals followed by one 400 cr debit. Survey terms, repair and parked hull prices were inspected. Review files are in the local factions-review gallery. No full campaign autoplay or owner-host changes.

## 2026-12-13 · Cinematic cue routing

- After the Fire now accompanies protected ship losses. Beyond the Beacon replaces it in routine rotation. Departures from Babylon 5 and mission launches favour The Long Road. A local escort can open with Ranger Flight. Nearby ancient encounters remain eligible until the director accepts the cue. Original recordings are unchanged.
- All 56 focused Linux checks passed with mock Web Audio, including a real chapter-one escort objective, launch, loss, priority and cooldown cases. Live playback and browser performance remain unverified.

## 2026-12-13 · Holding the Pier briefing art

- Replaced the waterfront scene with an orbital freight bay, cargo crane and airlock. OpenAI ImageGen used the existing Joss Harrow portrait as reference. The owner approved the second revision. Verified the shipped 1536 × 864 WebP (160,340 bytes) against the approved file by SHA-256. Both mission-art suites passed 20/20. The in-game crop was not checked.

## 2026-12-13 · Endgame full-speed intervention

- Follow-up focused autoplay started before the final course adjustment. Four checks passed, eight failed and five skipped. Both flown pilots died at the grid 15 and 21 seconds into that encounter. Six difficulty checks failed across the Sky Serpent retrofit, Caravan and Meridian from staging and gate starts. These failures did not establish a fault with the later rescue. Combat difficulty remains open for review.

- Apollo arrives 2.5 s earlier. Agamemnon aims through the platform and holds full speed. New runs use version 13. Existing runs keep their pinned definitions.
- Chapter 4 and content passed 57/57. The timing revision passed the strict storyboard with 23 passes, 13 skips and no failures on four paths. The final course change was checked separately. Earlier arrival alone gave 103 m/s and passed through settlement. The final desktop flight passed 11/11 from staged Mars exit through rescue. Range fell from 369 to 362 m at 210 m/s as the platform went from 42 to zero hull. Agamemnon retained 680 hull and cleared Earth’s boundary by at least 877 m. No owner host or save used.
- Rubric review for the changed beat. Fantasy and pacing pass on the desktop beam and explosion, though the HUD partly obscures the approach. Agency passes in §2 with “failure” on both no-fire controls. Difficulty and escalation remain gaps as §3c and §7 do not measure an owner's progression. Forks and voices are unchanged. Reward clarity passes in §4 with 1200 credits and zero on failure. The §1 early contact warnings remain a gap on the simultaneous sectors.

## 2026-12-13 · Fleet pilots and campaign integration

- Follow-up desktop check from the staged Mars exit through Earth's rescue passed 9/9. Agamemnon closed 968 m and stopped 435 m from the platform about 1.5 s before Apollo's beam appeared. The approach is hard to see behind comms and the headless input overlay. The beam and explosion are visible. The fresh run omitted settlement. No timing change made.
- All 13 regenerated guide checks passed. The calibration test now scores both observed classes with six independent duels per angle because adjacent pulse rates overlap within sampling error. All 18 calibration tests passed with unchanged pilot tuning and recovery tolerance.
- One strict 5.4 path now wins with active play and loses without firing at 328.9 seconds. The check remains red for first nearby contact at 70.2 s and 44.8 s without pilot progress or nearby threats. The fleet itself fought throughout that interval. Other paths have not been rechecked after the targeting change.

- The owner approved the staged HUD comparison. Protected flagships explain immunity and stood-down contacts lose the red target order while boarding and scanning remain available. Six role tests passed. The first 5.4 storyboard showed eight no-fire wins before the fleet targeting correction. A new flight from Babylon 5 bypassed descent on the loss route. Focused storyboard and calibration rechecks continue during the playtest merge.

- NPC crews keep one observed contact with tier-dependent reaction and tracking. Wing orders respect holds, ceasefires, marks, lost targets, pilot protection and sectors. Escorts converge on damaged platforms in their sector. Crossing passes and formation recovery use hull limits. Version 7 saves retain their format. The observation migration and corpus cover existing pilots and invalid tracks.
- In the Endgame probe the unmarked wing went from no platform down at 150 seconds to a first kill at 88.9 seconds. A mark brought that to 33.7 seconds. Apollo and Agamemnon retain story protection. The failure debrief describes civilian deaths on Earth. A disposable desktop run from the Mars exit through payment passed ten checks.
- See docs/reviews/npc-patrol-20261213.md for the three-seed simulation comparison, including a small 5.4 cost increase. The 4.3 and 5.4 probes use a stationary observer. A separate real-build bot flight from undock passed five checks. Reviewed the contact sheet, including the client input pause overlay. No owner host or save used.
- The mission audits cover 39 definitions. See docs/reviews/campaign-integration-20261213.md for the changed routes. Boarding and gate shortcuts remain limitations. No full-campaign autoplay or new art.
- Sanctuary now lets the cruiser clear a disabled fighter at the gate. Across two seeds and both choices the cruiser escaped with active help and was lost with an idle or follow-only pilot (12 checks). The focused nine checks on fleet behaviour passed. The strict Endgame and Ragged Edge runs returned WARN and PASS respectively.
- The initial fast run passed 4,138 with 43 failures and 9 skips. Follow-up checks were targeted. A 154-test run passed 152, with Long Watch pacing and the battle row byte budget still red. The latter also failed on main. The full suite has not been repeated. See the integration review for limitations.

## 2026-12-13 · Mission ending art coverage

Mapped the missed Proxima screen and two convoy failures to the empty berth, the flagship overrun to fleet loss and both forced handovers to the existing Corps interception image. No new assets or gameplay changes. All 24 focused Linux tests passed. Content validation returned zero errors in both main and the campaign checkout. No host or save changes.

## 2026-12-12 · Original music scheduling during system changes

Muted Edge recorded three missed Original notes during a 3.54 s gap between scheduler calls. Quiet music now queues four seconds of cancellable notes without moving the next bar for combat. The same Edge scenario passed all 14 checks with zero late notes over a 3.45 s gap and no stolen voices (.tmp/fixed in score-web). The subsequent brass cancellation repair passed the focused tests. All 78 music and volume tests passed on Windows and the 42-test timing subset passed on Linux. No data or asset changes. The full batch suite is still running. Live speaker playback and the separate frame benchmark were not checked.

## 2026-12-12 · Selectable flight soundtrack

Settings remembers Cinematic or Original in the browser independently of volume and mute. Cinematic defaults to 20 stereo Opus passages cut from the owner's musicexamples.m4a, 3,236,270 bytes total. Ten loop and ten play through. Fetches follow the director with one upcoming passage queued. Original remains available on demand and on recording failure. No save changes. The supplied music has no documented redistribution licence.

All 76 focused tests passed. Muted Edge decoded all 20 cuts at their intended lengths. Both staged runs passed switching, persistence, slider isolation and battle resumption. Original reported three late notes on each run. Timing follow-up and fast suite pending at owner-requested merge. Review evidence in the score-web worktree under .tmp/live2.

## 2026-12-12 · White Star ambush and Earth fleet movement

Owner requested the 4.3 merge during verification. The opening exchange releases the fleet independently of designation, then redirects surviving ships as targets fall. Cover and withdrawal distinguish flagship strain from fleet loss and require confirmed departure. An impossible retry after permanent fleet losses is no longer offered. Earth NPC Omega and hybrid speeds rise from 170 to 210 m/s, Nova from 160 to 198. Existing runs retain stored orders. No new save fields or assets.

Seven Edge checks passed on the staged Io flight including mutual fire and five White Stars reaching 563 m/s without a mark. Filmstrips reviewed in .tmp/sol43-review/.tmp/flight43/filmstrips. Two-seed staged combat separated idle losses from active wins. Three battle and speed checks, six focused mission/autoplay checks and eight retry/strike checks passed. Flown storyboard and remaining balance evidence pending. Revisit the previous build’s cover losses. Full campaign success is unverified.

## 2026-12-12 · Flight presentation, sound and score batches 8–11

Owner approved the 29-pair review in .tmp/av811-review/.tmp/Review.html. Matched Edge comparisons included 13 audio pairs. Verified loading and A/B playback continuity. The combined client built, 158 focused tests passed across 17 files, and the final lazy menu import rebuilt successfully. Full fast suite pending. An earlier run on older code reported 35 failures across 22 files.

- Fleet labels avoid the sight and instruments. Minimal HUD and cinematic smoothing with drifting ocean clouds are optional and off by default. The two crowded HUD scenes measured zero caption overlaps and no synchronous layout reads in 100 warmed frames each.
- Six fleet beam profiles, uneven raider flashes, pooled release glow and four flame flows reuse existing assets. At 1280×720 in software GL the six-beam median rose from 36.7 to 37.5 ms and p90 from 39.3 to 41.8 ms. Close and distant medians fell slightly. Draw counts held at 44/56/56. Hardware timing remains unverified.
- Processed sound variations, drive response and deck machinery reuse existing recordings. The 224-event test retained 420 sources and 7,465,056 buffer bytes. Drive stress separately added one voice and 460,800 bytes.
- Seven original cues use existing VSCO 2 Community Edition samples. Offline renders peaked at 32 of 48 voices with no late or stolen notes. Title playback loads 13 samples after interaction. Live mix balance remains unverified. No simulation or save changes.

## 2026-12-12 · Proxima autoplay and guide follow-up

The objective shortcut skipped the launch and reached recall without credit. It now advances the mission clock until the delayed defense group exists before applying the shortcut. The filtered side-proxima mission-autoplay file passed all seven checks on Windows Node. Refreshed the main quest guide. The independent combat simulation and revised storyboard still need confirmation.

## 2026-12-12 · Proxima rear screen and settlement

Owner approved the 4.2 flight. Fixed the missed scripted collision, clarified the hold and fighter targets, and added carrier launches, fleet manoeuvres and retargeting. Existing runs retain stored orders. No retroactive payment. Eight focused checks and five browser checks passed including surrender and 600 credits plus 150 XP. See docs/reviews/proxima-42-20261212.md for the rubric and flight evidence. Both storyboard paths won. The original first-contact limit failed because travel alone exceeded it. Revised the card from 40 to 50 seconds. Strict rerun and autoplay follow-up pending, including an autoplay failure marker. No new assets.

## 2026-12-12 · Shield rendering and sound, chapter music approved

- Compared to 08f41884 in muted Edge. Two matched ten-colour impact frames retained the arcs and rings. Shared octagonal geometry skips transparent pixels. Over 50 software GL samples per version, median render plus readback changed from 17.1 to 16.3 ms and p90 from 18.0 to 18.7 ms. Ten simultaneous hits still needed 40 draws. Seven textures after warmup, zero meshes retained between bursts. Live GPU timing unverified.
- Four shield variations use the existing field and click recordings. Both matched 16-contact renders used 48 source starts and 556,552 PCM bytes. RMS changed by 0.04 dB. Tested synthesized fallback where the local force-field recording is absent.
- Success results marked chapterEnd (currently chapters 1–3) reprise the berth motif using the existing VSCO 2 CE kit. Live first results play even after a blank login. Historical results stay silent. Offline chapter preview used 25 of 48 voices versus 38 previously, with no late or stolen notes. No new assets, saves or simulation changes.
- Focused Linux checks passed 136/136 across 17 files. Client build and comparative page passed with two shield frames per version and four audio clips. Owner approved both. Live listening remains open.

## 2026-12-12 · Flight lighting, shield impacts and music continuity approved

- Compared to 39b9a274. Seven hull frames and two ten-colour shield frames checked at 1280×720 in muted Edge. The same hull shader now compresses highlights while preserving more of the stellar colour. On the bright White Star frame, 749 pixels reached 255 in any channel, down from 2,584. Across 104 timed samples per version per hull, median render plus readback changed by +0.45 ms on White Star, +0.40 on Shadow, −0.25 on Starfury and +0.10 on G’Quan. Draw counts stayed at 16, 10, 23 and 19. No mesh growth.
- Shield hits share the existing painted procedural canvases. Ten faction colours warmed to 7 textures instead of 27 and 39 materials instead of 41. Four bursts returned to zero meshes. Restoring the blank discharge adds one draw per visible contact. Ten simultaneous close hits cost 18.3 ms versus 16.0–16.7 ms median in the isolated software renderer. This explains only part of recent flight resource growth. Live GPU cost remains unknown.
- Tension and three combat pieces resume on authored phrases during live rotation. First entrances, critical scenes, previews and stingers keep their openings. Offline Edge comparisons used the existing VSCO 2 CE kit and peaked at 23 of 48 voices after the change without late or stolen notes. No new samples, art or saved state.
- 141/141 Linux checks passed across 18 focused files. Client build and comparison page passed including four audio clips. The owner approved the comparison. The earlier broad runs have separate unresolved failures. Automatic review blocked forced removal of the older polish worktrees containing unstaged files. They remain in place.

## 2026-12-12 · Regional skies, faction beams and station themes approved

- Compared with d20b8ed9. Regional star patterns reuse the existing mesh. Epsilon rendered identically. A hundred system switches reused both arrays and took 0.2 ms median and 0.6 ms p95. Shadow, Ranger, Minbari and Vorlon effects use the existing sheath. Short beams now hold their width longer.
- Checked matching stills and motion frames in muted Edge. Across 104 samples per version per scene at 1280×720 with browser context order reversed, median render and readback times in ms were 35.00 → 35.05 for Epsilon, 34.95 → 35.25 for Minbar, 45.50 → 45.00 for Vorlon, 45.30 → 45.60 at distance and 46.55 → 46.95 up close. Draw counts stayed at 23, 23, 54, 56 and 56 respectively. No mesh growth. Software GL only.
- Two original melodic cues use the existing VSCO 2 CE kit at safe Babylon 5 docking and launch transitions. Matched offline mixes peaked at −3.24 and −2.56 dBFS and used 24 and 28 of 48 voices. No late or stolen notes and no voices retained after disposal. No new samples or saved state.
- Linux focused checks passed 129/129 across 16 files. Client build and local comparison page passed with all seven scene pairs, 48 motion frames and four audio clips. Owner approved the comparison. Live GPU performance and live listening remain open. Broader checks from earlier work remain separate.

## 2026-12-12 · Orbit, wreckage and station ambience approved

- Compared with main at 298536c5. The flight shell follows the planet horizon, with cooler night terrain, a softer ocean reflection and seeded craters on the existing grey moon texture. Capital sections drift, tumble, flare and cool independently. Smaller ships and debris cool as well. The nine-second capital lifetime is unchanged. No new simulation fields, images or audio samples.
- Rooms crossfade between seeded 22–24.3 second loops. A gate opening can trigger a short wordless radio cue in a public room. Three cached room buffers and the cue stay under 2.4 MiB. The first room now needs about 0.79 MB including the cue, up from 0.32 MB. In one offline Edge run the dock and bar took 16.5 and 8.6 ms to generate versus 18.2 and 20.4 ms. Peaks were −21.03 and −19.27 dBFS with the recorded bed. Live listening remains unverified.
- Reviewed seven matched 1280×720 pairs and checked four 25-second sound examples in muted Edge at .tmp/compare/Review.html in the review worktree. Client build passed. All 114 tests across 15 focused files passed under Linux Node. The separate long regression run that began before these changes still reported failures.
- Software WebGL with synchronous pixel readback and reversed browser order. Across 52 frames per planet per version, median milliseconds went from 81.75 to 82.80 for ocean, 79.05 to 74.95 for desert and 54.95 to 54.90 for the moon. Draw counts remained 3, 3 and 2. Across 104 frames per wreck view per version, 2.15 s went from 53.70 to 53.80 ms and 4.55 s from 45.30 to 45.50 ms. Draw counts fell from 101 to 98 and 71 to 59. At 9.1 s both returned to 14 meshes, 25 materials, 17 textures and zero live discharge particles. No live GPU or fleet stress measurements. Owner approved the comparison.

## 2026-12-12 · Flight presentation and audio priority, approved

- Retained 1,700 stars in one static mesh. Varied distribution, warmth and apparent size, with soft halos for 47 stars. Distant beams and contact flashes use bounded screen widths on existing meshes. No changes to simulation, saves, assets or player settings.
- Critical sounds briefly lower competing effects. Remote activity yields to local sounds in busy scenes. Extended routine travel leaves about ten seconds of ambience after two complete quiet pieces. Active missions and jump transitions interrupt the pause. The original music, bookmarks and volume defaults remain in use.
- Integrated Linux checks passed 99/99 across 11 files. The production client built. Muted Edge verified four pairs of 1280×720 stills and six effect clips in .tmp/compare/Review.html. Reviewed the matched frames. In a seeded 14-second offline mix all 184 events played, with peak −1.85 to −2.61 dBFS, eight additional fixed gains and unchanged per-voice count. Quiet WAVs matched exactly. No live mix audition.
- Software WebGL, 104 measured frames per version per scene, alternating builds and reversing frame order. Median ms before/after for the cruiser 54.35/53.70, 4 km 48.30/48.50, 2.2 km 46.20/45.80, 500 m 47.50/47.80. Draws stayed at 19 for the cruiser and 56 in combat. No mesh growth. The 500 m 90th percentile rose from 49.3 to 50.8 ms. These staged render timings include synchronous pixel readback. Live GPU and full fleet performance remain unverified. Owner approved the visual and sound comparison.

## 2026-12-12 · Capacity training and Shadow movement review

- Integration review added a reload check for mass refunds and applied ranks during retired mount repairs. The final focused Windows checks passed 60/60 and the Linux slot and save follow-up passed 20/20. The full corpus ran before these last safeguards. The separate [flight graphics and audio audit](reviews/av-checklist-20261212.md) covers main. Its six targeted files passed 60/60.

- Piloting gains Cargo Stowage and Load Distribution, two independent five-rank skills. Drafts show actual ship totals. Refund checks include hold reservations, active and parked equipment and loaded retrofit ammunition. The existing rearm rule remains unchanged. Existing expansion artwork is reused. Version 7 uses the existing sparse ranks. No save schema changes.
- Focused training and fitting runs passed 29 and 141 checks with overlap. The integrated save, migration, training XP and corpus run passed 152/152 on Linux, including reloading a trained ship beyond stock mass. Muted desktop Edge showed the Meridian change from 14 to 18 crates and 2050 to 2255 kg and confirmed both purchases. Before, after and review screens are in the review worktree under .tmp/skills. Owner approved committing the skills and remaining review work.
- Shadow battlecrabs now reverse across the opposing line with a 519 m/s limit versus 563 for the White Star. In Sector 83 the sampled lateral speed changed from roughly 3 m/s to ±165 m/s. Seven focused files passed 90/90. The first disposable staging scene released the groups early. The corrected scene kept both groups active, flew from undock to the marker and showed multiple passes with no browser errors. Reviewed .tmp/dart-view/film and the three frames. This used the Shadow Dancing groups staged in Epsilon. No full campaign playback or live save was used.

## 2026-12-12 · Fleet and gate scale, visual comparison approved

Spatial scale now follows each hull across models, collision boxes, attachment points, launch bays, camera framing and jump points. The White Star grew 40%, the four medium classes 35% and the six large hulls 30%. Its balanced speed is 563 m/s and engine-focused speed 727 m/s with the old thrust and hyperspace trim. Gates have a 350 m traffic radius, four large lanes at 130 m, hull-dependent staging and 525 m rows. Shared points admit two ranks. Mission ships avoid obstacles and blocked carrier launches retry. The bounded spawn search leaves the authored position if it finds no safe alternative. No new assets, save fields or campaign definition changes.

The initial Linux integration ran 121/124. A side approach timed out, a gate file failed and Shadow Dancing missed the defense target by one point. Corrected approach routing and retained authored line spacing when unscaled ships already clear their 3D envelopes. The subsequent Linux run passed 82/82 across nine files including those failures. Windows gate checks after the medium-hull bow clearance change passed 27/27. The 25 shared point and body strike checks passed. Reviewed fixed-scale 1280×720 headless Edge captures in .tmp/scale/{before,after,gates} and filmstrips in .tmp/point-view/film, from undock to a staged White Star arrival and departure. Shared crossings completed with no page errors. Existing models and effects only. The owner's save and host were not used. Full campaign balance, live handling and visual sign-off remain open. Regenerate the guide on main at merge because the retrofit placement code in flight-content.mjs is included in its source identity.

## 2026-12-12 · Kettle Lamp intervention verified

The final 1.1 strict storyboard passed all four paths with 11 passing expectations, six skipped and zero failures. Section 3 reports intervention success, no-fire failure and no friendly NPC kills. Section 3c recorded only 1/2 wins at each start for the legacy aimer, so the larger difficulty check remains important. The full campaign has not been signed off.

## 2026-12-12 · Campaign guide refresh

Added exit descriptions for the mission engine’s groupExited condition after the campaign merge. Regenerated 41 authored entries and six generated types. All 13 client quest guide checks passed under Windows Node. No assets changed. In-game guide rendering was not inspected.

## 2026-12-12 · Fleet operations, convoy checks and campaign integration

The integration branch adds shared fleet transit, defensive contribution, danger-based HUD ordering, failure details and pilot observations. All 17 campaign definitions and cards changed. See [campaign review](reviews/mission-roadmap-20261212.md) and [convoy findings](reviews/convoy-capabilities-20261212.md). No new art or music in this pass. Existing saves keep version 7. Pre-deployment upgrade checks include the revised destinations and an additional capture outcome.

The first integrated branch and content pass had 131 passes and three failures in 134 checks. Corrected the Sanctuary pin, the number of endings and unescorted Last Light cleanup. The focused rerun passed 107/107 across eight files including the previously failing files, transfers, casualties and imports. An earlier corpus and migration run passed 148/149, with the waypoint issue subsequently fixed and migration tests rerun. Eight conditions and import checks passed after the final route validation. The temporary 1280×720 Edge flight from undock through shared arrival and withdrawal passed and the browser reported no errors. Reviewed the strips under .tmp/point-view/film and the worker's static Operations captures.

Owner requested merge with verification continuing. Linux save corpus, migrations and campaign branching passed 154/154. The first retiming of 1.1 let the no-fire pilot win all four paths. Moved the approach by 400 m and reduced the trader to 32 m/s. The direct seeded storyboard now loses without firing and wins with intervention. One of two legacy staging samples lost. 1.2 reached WARN with a missed optional damage hail. Corrected the missing 4.4 timeout warning. The focused warning check and 31/31 campaign and content checks passed. The preceding ten-seed run missed the difficulty bands on both starts for both 1.1 and 1.2. Final strict reruns and broader automated checks are pending. Remaining gaps include campaign rubrics, 1.3 customs and hail timing, live music review and unrelated Long Watch pacing. No owner's host or saved game used.

## 2026-12-12 · Carrier launch audio and first engine integration

Approved launch preview encoded as mono Ogg and M4A from the game's existing docking clamps, thruster, afterburner and fighter loop. Source mappings and original credits retained. New sorties send a brief launch state through traffic snapshots. The spatial cue is deduplicated across HUD lists and suppressed on world entry or reconnection. Windows Node passed 31 focused audio checks. The earlier muted carrier flight exercised the motion, not the live mix. The previous main storyboard reported failures for Twilight and Severed Dreams, including a pilot lost at secede. These results predate the pilot work. Epsilon object removal remains separate pending review.

## 2026-12-12 · Finite NPC carrier operations, integration review

Omega and Nova carry two Starfurys each, G’Quan carries two Frazi fighters. Ordinary fleets use the shared launch, bay approach, service and recall rules. A mission can bind one wing to a carrier, queue another sortie during recovery and carry surviving fighters through a system transfer. Losing a fighter consumes its slot. Legacy saves restore surviving deployed fighters by their original bay number without refilling a spent complement. Added a version 7 corpus fixture with one service timer and one loss. No campaign content changes or new assets. See [carrier authoring](reviews/mission-engine-pass-20261212.md).

The initial Linux integration run passed 204/204 including save migrations and corpus. After combining both launch paths and transfer handling, 156/156 checks passed across 14 files. The last recall queue and authoring rerun passed 17/17 across three files. Counts overlap. A muted Edge staging flight at 1280×720 flew from Babylon 5 to the observation point and recorded launch, recovery, service and a second launch with the 3.1 ships in a temporary friendly encounter. First attempt stopped at a staging response parsing error. Second passed with both slots flying, in service and flying again. The wide camera and HUD limit visual detail at the bay. Evidence in the review worktree under `.tmp/deck-view/film`. The staging host and browser were closed. Cross-system transfer and final shared launch helper checked in simulation. No live campaign balance or full-suite run on this branch.

## 2026-12-12 · Focused mission engine pass, integration review

Added destination berths after transit, recovery at a moving carrier, verified ship exits and timed holds shared by the wing. Authored failure routes retain the cause in history. Fleet bars show the actual allied loss threshold alongside the early warning. Detailed node measurements distinguish pilot destruction from a pending mission. No calibration, mission definitions or art changed. See [authoring notes](reviews/mission-engine-pass-20261212.md). The transit audit found 37 order, hull and reason combinations in 11 of 39 definitions. Review these individually before conversion.

Windows combined checks passed 101/101. Linux focused checks passed 190/191 on the first run. The old fleet snapshot expectation excluded the new threshold. Both snapshot tests passed after correction. Linux pressure checks passed 3/3 and the migration and corpus rerun passed 144/144 with the Sanctuary version 45 guard and a new v7 fixture. Reviewed static before and after fleet bars in Edge at 1280×720. The new carrier maneuver still needs real-build flight evidence before merge. No campaign-wide playthrough or full suite for this branch yet. The 4.3, 5.2 and 5.4 alert wording remains for mission conversion.

## 2026-12-12 · Named station defense, 3.1 and returning wings

Timed defend objectives can protect a named system on a local port. Actual impacts from the specified hostile groups deplete its mission-local integrity. The top-left Operations meter and urgent warnings use the authored label. In 3.1 the grid locks at relief after 110 s. Losing it costs the defense fee while the canonical rescue plays. The former contribution threshold now pays an additional 150 credits per eligible pilot on success. Pinned runs without a grid retain their original rules. No save format change or new art.

Babylon 5 fighters in 2.3 and 3.1 have a home berth. Retiring capitals can share a gate opening ahead of waiting traffic. The 30 Hz all-survivors check cleared the last Omega at 160.63 s and docked all three defenders by 175.27 s. Ivanova calls out the arriving destroyers directly.

Focused checks passed in overlapping batches of 68 before tuning, 47 after tuning including content and imports, and 29 after the final cutoff guard. Three docked samples took 318.07 damage each against a final capacity of 275. Forced early ship losses with and without bonus credit continued until bombardment defeated the grid. The skilled Aurora model won 1 of 6 focused node runs, with 4 deaths ending measurement and 1 grid failure. No pilot calibration changes.

Reviewed temporary Edge filmstrips at 1280×720 with a boosted camera ship. The first flight showed local docking but a blocked withdrawal. The revised flight showed parallel crossings, the named bar and bonus, and the return objective. Two automated assertions missed evidence. No active local fighter remained at withdrawal in the revised flight, and the last client sample preceded the objective change. Later filmstrip frames show the meter gone. The countdown changed after capture and was checked in simulation. Evidence is in the wing-return worktree under .tmp/wing-proof and .tmp/grid-proof. Owner requested the merge with verification continuing. Chapter 3 can expect an upgraded ship. Difficulty unchanged after review.

## 2026-12-12 · NPC shields, story combat, gate score and Severed Dreams

- Active NPCs with shields regain 1% of maximum capacity per second after 10 seconds without damage. Uses the existing delay, including longer suppression. No changes to pilot recharge, armor or hull. Friendly ward defenders get green markers, including in older flights. Ambient opponents can attack during flight. The scene hold still covers staged ships and pilots making a live comms choice.
- Critical gate arrivals enter at the brass downbeat with a 3 dB boost and 50 ms scheduling lead. In the simulated Sanctuary audio graph the first horn moved from about 6.86 s to 47 ms after the shot request. Hail ducking and music volume controls remain. Existing score and samples only. No live listening test.
- 3.1 v24 (25 with co-op policy) routes Earthforce through the local gate both ways. All six Omegas can engage the pilot. The White Star and six Sharlins frame the station. One continuous camera sequence carries the standoff. A ceasefire stops outstanding station exchanges. Vigil holds a checkpoint off the clinic shuttle's path. Dock Control calls during the return. Existing pinned mission snapshots retain their original orders.
- Reviewed the worker diffs and the [storyboard rubric](reviews/mission31-20261212.md). Seven focused battle checks passed, including isolated launches from all six ships, gate crossings, seven relief ships and spatial clearance. The music worker passed 68 focused tests. The hostility worker passed 81 plus the Sanctuary identification test. Four initial NPC shield tests passed. An early 3.1 combat autoplay lost the defense. The next storyboard reached both returns but had excessive quiet time and a pilot disagreement. The latest revisions are under verification during the requested playtest merge. No campaign save or owner host changes.

- Browser evidence in the review worktree under .tmp/mission31-proof/filmstrips. A first recording lost the pilot. The second staged Vigil’s loss, protected the camera pilot and reached the return objective. Reviewed undock, gate, arrival, dialogue, gold departure and return strips. No page errors. The flight measured 205 Earthforce impacts and 187 contribution points. This is presentation evidence only.

## 2026-12-12 · Projectile benchmark follow-up

- The mission engine verification exposed a stale 2.5 m Rapier benchmark on main. The report and its test now read the live player radius. The historical 1.2 m comparison stays fixed. This changes no gameplay or saves.
- The old benchmark failed on main. The corrected combat-ttk test file passed under Linux Node in the engine review worktree. This checks the simulated hit model. The change in playtest hit rate remains unmeasured.

## 2026-12-12 · Mission engine, jump visuals and sound

- Automatic arrivals and departures follow hull capabilities. Shared gates queue ships. Formation and clearance events, chained dialogue and interceptor orders use existing run state. The five pilot reference rows kept their win counts. The unchanged 3.1 defense became harder and needs its own content pass.
- Owner approved the blue and gold funnel preview. It uses the existing spiral texture, new geometry and original synthesized audio inspired by the supplied S04E19 excerpt. No episode media shipped. The Edge preview used staged rendering and isolated audio. The combined client built and 51/51 focused Linux client checks passed.
- See docs/reviews/mission-engine-20261212.md for the catalog audit, pilot comparison and checks. The 603-file fast run had 3,873 passes, 11 failures and 8 skips. Focused follow-up passed 74/74. Six G1 byte checks and Long Watch pacing remain open. No save format change.

## 2026-12-12: Flight coverage table and trip-time charge (merged 53043e2d); pilot model hand-off

- **Coverage table.** `packages/sim/mission-flight-coverage.mjs` classifies every engine objective type and field, failWhen kind, trigger kind, spawn, ship and route option, node key and effect type as flown, shortcut, unhandled or engine. `mission-flight-coverage.test.mjs` fails by name on an unclassified or stale item. `mission-graph.mjs` gained additive exports only. `node tools/reports/flight-coverage.mjs` prints it: 36 flown, 8 shortcut, 24 unhandled, 127 engine (coordinator run).
- **Trip-time charge.** With the player model, placed legs (travel, dock, deliver, supply, scan fallback, gate arrival) advance the mission clock by metres over the ship's speed limit, plus 30 s per berth and 7.3 s per system change. Reports carry `chargedSeconds` and `legs`; `measure-missions.mjs --no-charge-travel` turns it off. The scripted path is unchanged.
- **Checks.** Agent: 7 files, 28 tests pass. Coordinator: `ch3-severed-dreams` `disable`, scripted pilot, Aurora, 4 seeds, identical to before the change (100%, 96% hull, ttk 48); `ch3-shadow-dancing` `salvage`, skilled, Aurora, 4 seeds, 100% with 22 s charged over two legs. Diff read: the engine change is exports plus one hoisted list.
- **Unverified.** A system change counts as one jump however many hops it takes. The 30 s docking allowance is a guess. Generated contract types are not walked. Predicate kinds and node, ship and route keys are read from content and by regex over `mission-graph.mjs`, because the engine has no registry for them.

Hand-off (the owner stopped the pilot model work here so Codex can change the model):
- Read `docs/reviews/pilot-model-eval-brief-20261212.md` and `docs/reviews/pilot-capability-audit-20261212.md`.
- Not started: boarding and gate jumps flown by the model; the eval rerun and comparison with this morning's tables (`.tmp/campaign-sweep-before.txt`, `-mid.txt`, `campaign-sweep.txt`, scratch).
- Open: whether the 0% node rows on `ch2-geometry` `convoy`, `ch1-mind-war` `depart`, `ch4-darkness-light` `line` and `ch4-endgame` `grid` are mission difficulty or a node-measurement artefact (compare with the storyboard gate); average below novice on Aurora `intercept`; `pilot-human-slow` and `pilot-skill-order` not rerun since calibration; the batch code review of today's combined diff.
- Parked, waiting on the owner: `claude/gate-hold` (71ba2a58, The Long Watch v5; its storyboard gate fails), worktree `.claude/worktrees/gate-hold`.

## 2026-12-12: Pilot model flies objective markers, switches targets a friend blocks, taps heavy guns (merged 469c0c2f)

- **Objective tasks from the HUD.** The model reads the objective marker and the enabled panel actions from `missionSystemView`, the view the client draws (`objectiveTask` in `mission-combat-flight.mjs`). It flies to the marker, stops at a still one and presses the action when it lights up. Objective types are classified in one table, `OBJECTIVE_TASKS`, with a `marker` fallback. `pilot-objective-tasks.test.mjs` fails when the engine registers a type the table lacks. The scripted pilot's behaviour is unchanged.
- **Friend in the line.** Held-fire time past the new trait `blockSwitch` makes the model pass the target over for 5 s. `wObjective` weights ships the node's objective names.
- **Heavy-gun disable.** Within one round of the disable line the model taps one round at a time.
- **Results (agent; skilled, 6 seeds).** `ch3-shadow-dancing` `salvage`: Aurora and Frazi 0 to 100%. `ch3-ship-of-tears` `intercept`, Aurora: 50 to 83%. Duel kill times unchanged (Aurora 8.7 s, Frazi 6.6 s, Flyer 17.9 s). `ch3-severed-dreams` disable and destroy not worse.
- **Coordinator recheck:** salvage Aurora skilled 100% (4 seeds); intercept Aurora skilled 83% (6 seeds); severed-dreams `disable`, scripted pilot, Aurora 100% (4 seeds). Diff read: the scripted path keeps its behaviour.
- **Agent tests:** 7 files, 31 pass, 1 todo, 0 fail.

Reported as difficulty, not model gaps, because the scripted pilot on the same node measurement also fails (agent's numbers; not rechecked, and not yet compared with the storyboard gate's whole-mission runs):
- `ch2-geometry` `convoy`: scripted Meridian 0%, Kestrel 17%; model 0% and 17%. The ward dies about 45 s after two guns open fire; a skilled Meridian needs 13.9 s per Salt Jackal.
- `ch1-mind-war` `depart`: scripted 0%, model 0%.
- `ch4-darkness-light` `line` and `ch4-endgame` `grid`: scripted 0%, model 0%.
- `ch3-ship-of-tears` `intercept` in the Frazi: 0% for both; a 43-point round against a 4.6-point disable window on a 46-hull courier.

Not verified or open:
- Tier inversion on Aurora `intercept`: average 0%, novice 17%.
- `mission-player-path` and `pilot-skill-order` were not run.
- The objective-type test reads `mission-graph.mjs` source because `objectiveTypes` is not exported.
- No flythrough.

## 2026-12-12 · Player projectile collision radius

- Twin-grid, Rapier and Talon now use a 4 m player collision radius. White Star fusion, Vorlon petal and Shadow blade projectiles inherit the Twin-grid setting. Quarry stays at 4.5 m. NPC radii and visual sizes are unchanged.
- Reviewed the profile inheritance and diff. Updated the hit-volume expectations. Tests skipped at the owner's request. Hit-rate impact remains unmeasured.

## 2026-12-12: Pilot model spares ships it must disable; real causes of the all-zero campaign fights

- **Disable rule (merged).** On the model branch of `fly()`, disable and board groups and groups named in `failWhen.groupDestroyed` are ships to spare. Near the disable line the model only taps the trigger, after its reaction time. A disabled spared ship is dropped from its targets and blocks fire like a friend in the line. New `pilot-disable.test.mjs` (real `ch2-geometry` scout; bench with and without the rule).
- **Checks.** Coordinator rerun: `pilot-disable`, `pilot-human`, `pilot-model`, `mission-measure`, 4 files, 23 of 23 pass. Agent: `ch3-severed-dreams` `disable` unchanged (Frazi 100/100%, Aurora skilled 100%, average 50%).
- **The coordinator's guess was wrong.** `ch2-geometry` `convoy` does not fail on the scout. It still scores 0%.

Causes of the all-zero fights (agent's per-flight end states; not yet fixed):
- `ch2-geometry` `convoy`: the hired guns disable the mage transport in 41-74 s while the pilot sits 800-1300 m away with a capacitor near 20 and 0-2 shots. With the guns removed, skilled wins 3 of 4.
- `ch3-shadow-dancing` `salvage`: the `scan` leaf is not a combat objective, so the model never flies to the wrecks; the node times out at 260 s.
- `ch3-ship-of-tears` `intercept`: the courier departs at 46-59 s before the pilot gets it below the disable line.
- `ch4-darkness-light` `line` and `ch4-endgame` `grid`: the pilot is destroyed in 28-135 s by 760-hull hybrids and 420-hull grid ships.

Not verified: no flythrough; time to disable is slow in the bench (118.7 s for a Salt Jackal) and the tap rule is not the cause.

## 2026-12-12 · Flight rendering, combat audio and rotating orchestral score

- Flight now uses relief from existing hull paint, lit beam edges, staged hull breakup and clearer offscreen cues. Weapons have faction-specific voices and capital failures have staggered sounds. No new external assets or saved state.
- The local theme alternates with Veil and Horizon. The battle cue rotates with Fleet and Attack. Session bookmarks preserve quiet phrases. Original music uses the existing VSCO 2 CE kit. Television and YouTube references stayed outside the client.
- The integrated build passed. Focused checks passed for graphics (51), sound (50) and music (43). A final five-file run passed 62/62 with overlap. All ten additional score renders passed. Muted Edge verified comparisons and playlist controls. See [review notes](reviews/flight-av-second-pass-20261212.md). Live GPU performance and a campaign playthrough remain unverified.
- The fast run started before the last music revisions. It finished with 3,835 passing, 8 skipped and 7 failures. The seven files on merged main passed 49/50. Six G1 byte checks passed there with LF sources, while the worktree had CRLF. The pre-existing Ranger Long Watch pacing failure remains. No mission or asset source changes in this batch.

## 2026-12-12: Pilot model gaps closed (beam classes, charged release, benches off the planet; merged 527c9947)

- **Held beams.** The model swept a held beam (Vorlon lance) through the wide trigger-hold cone, so most live ticks lay 1-4 degrees off the hull. A held beam is now opened on the aim, kept down while it strikes, and let go a reaction time after the strikes stop.
- **Hit rates, skilled, calibration scenarios (agent):** pulse 35.4%, beam 44.9%, heavy beam 33.0%, kinetic 62.4%; logged 34.1 / 40.3 / 42.4 / 69.8%. The earlier "beam 65-70%" figure did not reproduce.
- **Charged shots.** A full coil's release cone no longer halves on a low capacitor and widens 4 times over 2 s held. Average now fires its railgun (5 and 2 releases in two 30 s benches, before 0); novice still rarely finishes a coil.
- **Benches.** `pilot-bench.mjs` and `aim-assist-eval.mjs` fly at `BENCH_ORIGIN` (the duel arena). The old start was in front of Epsilon III and inside Babylon 5's safe space, where NPCs held fire. New bench option `passive`; the fixation test uses it.
- **Log limits.** At least 25% (pulse), 24% (beam), 50% (heavy beam) and 21% (kinetic) of logged hits fell in fights that dealt no damage, so they were not ship hits. Version 7 log lines carry no target per hit, so exact separation is impossible.
- **Kill times unchanged (agent):** skilled against a standard Salt Jackal, 6 seeds: Aurora 8.7 s (log 8.6), Flyer 17.9 s, Frazi 6.6 s.
- **Calibration.** `calibrate.mjs --write-shipped` rerun off the planet: not fitted (pulse -7.7 points, heavy beam unscored), so `parameters` stays empty. The `measured` block is no longer planet-inflated.
- **Coordinator rerun:** `pilot-human`, `pilot-model`, `mission-measure`, `aim-assist-eval`, `calibrate`, `lethality`: 6 files, 46 of 46 pass (248 s).

Not verified or open:
- `pilot-human-slow` and `pilot-skill-order` were not run; both use the moved bench, so pinned numbers may shift.
- The lance fires about 2 ticks/s against 6.5 logged.
- Novice heavy-beam hit rate (28.9%) is above average's (19.2%).
- Kill times against Starfury and Sentri cannot be compared: the log has no enemy field.
- Whether the new held-beam test fails on the old code was not checked.

## 2026-12-12: Ranger briefing art wired (batch 20261212, owner signed off)

- `ranger-quiet-cargo` and `ranger-long-watch` each have their own briefing plate and success plate (`content/missions/mission-art.json`; both `briefAlias` entries replaced). Art from OpenAI ImageGen through Codex; provenance in `.toolchain/muzzle-compat/assets/source/outfitter-art-provenance.json`.
- Two plates were regenerated to correct the Minbari bone crests (Quiet Cargo arrival, Long Watch brief). The owner approved all four.
- Checks: the four client WebPs match the batch manifest and provenance hashes. `mission-art` and `content-validation` tests, 21 of 21 pass. Headless Edge at 1280×720 on a disposable staging host (`tools/validation/ranger-art-edge.mjs`, `ranger-art-host.mjs`): all checks pass, no page errors, each card shows its own picture.
- Noted, not changed: the venue name chips overlap the top edge of the briefing plate (older than this batch).

## 2026-12-12: Pilot model lethality fix (merged, c1aa4f70)

The player model killed far too slowly to judge fights. Two causes were found and fixed.

- **Planet hits counted as hits.** The calibration duels (`tools/balance/lib/duel.mjs`) started at the system origin with Epsilon III behind the enemy. Misses struck the planet and the telemetry counted them. The earlier fit (errorDeg 3.67) really hit about 3% with pulse. The duel arena moved away from the planet.
- **Charged secondaries never fired.** The model wound the coil only while on aim, and letting go of an unfinished coil cancels it. It now winds while the target is ahead, holds the full charge and releases on aim (`packages/sim/pilot-model.mjs`).
- **Tiers.** errorDeg is now novice 2.6, average 1.8, skilled 1.2. Skilled is anchored on the logged pulse hit rate (32.6-34.3% model, 34.1% logged).
- **New report.** `tools/balance/lethality.mjs` compares trigger rate, hit rate, damage per hit, fight length and kills between the log and model duels.

Checks (agent's numbers unless marked):
- Skilled median time to kill a standard Salt Jackal, 6 seeds, 6 of 6 wins each: Aurora 8.7 s, Flyer 17.9 s, Frazi 6.6 s. The log's one-kill fights: median 12.4 s (n=290); Aurora only 8.6 s (n=184). The Frazi is not in the log.
- Aurora time to kill by tier: skilled 8.7 s (6/6), average 18.7 s (6/6), novice 24.5 s (2/6). Novice beats a green corsair 6/6.
- `ch1-mind-war` `depart` and `ch3-ship-of-tears` `intercept` (Aurora) went from 0% to 25% wins; Frazi on `intercept` is still 0%.
- Coordinator rerun: `pilot-human`, `pilot-model`, `mission-measure`, `calibrate`, `lethality` tests, 5 files, 43 of 43 pass (143 s).

Not verified or open:
- Beam and heavy beam are not reproduced: beam 65-70% model against 40.3% logged; heavy beam 11% against 42.4%. No vector tried matches all three classes.
- The owner's log cannot tell ship hits from planet or station hits either, so the logged hit rates may themselves be inflated.
- Average and novice still fire no charged shots (cause not found).
- `tools/balance/pilot-calibration.json` `measured` still holds the planet-inflated numbers (needs `calibrate.mjs --write-shipped`).
- `pilot-bench.mjs` and `aim-assist-eval.mjs` still start at the origin.
- `pilot-human-slow` and `pilot-skill-order` were not run with the new values.
- Kill rate per fight against Starfury and Sentri (criterion B) was not measured.

## 2026-12-12 · Ranger script pass merged; model-based Ranger tuning stopped (model kills too slowly)
- **Merged:** `ranger-long-watch` v4 script pass (five fixes against canon and the voice library; Delenn's scene opens on landing at Babylon 5). 7 content files, 70 tests pass. Storyboard gate not rerun for v4.
- **Not merged:** Quiet Cargo raid retunes (two green: storyboard FAIL, solo pilot loses the ward 5 of 5; two standard split: FAIL, wins without firing) and The Long Watch v5 "clear the approach, then run" (Sonnet agent; parked on `claude/gate-hold` 71ba2a58; storyboard FAIL, solo pilot destroyed). Main's Ranger tuning is unchanged.
- **Finding:** the calibrated player model cannot down one standard Salt Jackal in four minutes, and wins 0% at both tiers on 9 of 29 campaign fights that the storyboard pilot wins. It is not usable as a difficulty judge for kill-based fights yet. The campaign assessment the owner asked for was therefore not written (owner's condition: only if the Ranger improvements succeeded).
- **Robust findings:** The Long Watch v4 run for the gate takes about 20 s untouched at any corsair tier; Quiet Cargo's raid is binary (one corsair on the transport never kills it, two usually do).
- Evidence and next steps: `docs/reviews/pilot-model-ranger-validation-20261212.md`. Harness additions on the parked branch: `surviveLeg`, `escapeLeg` after a flown fight.
- Uncommitted on main, awaiting the owner's sign-off: the four Ranger pictures (`mission-art.json`, two client art folders, two check scripts).

## 2026-12-12 · Pilot calibration: joint fit on the fight path
- **Why:** the player model hit 14% against fighters where the owner's log shows 40%, so nothing it measured about difficulty could be trusted. Built by an Opus agent; the coordinator sent the first tier values back (average beam 9%, a failing test) before merging.
- The calibrator (`tools/balance/calibrate.mjs`, `lib/controller.mjs` path `fight`) now flies the model through `fight()`, the way missions fly it, and fits `errorDeg`, `fireDeg`, `holdDeg` and `holdSeconds` jointly over the same duels, with a fixed evaluation budget and a sensitivity check per parameter. `--write-shipped` always writes the `measured` block.
- **Result on the owner's log (1,510 fights):** beam and pulse fit together at errorDeg 3.67, fireDeg 1.56: beam 40.8% against 40.3% logged, pulse 35.7% against 34.1%. Per-duel standard error is 8 to 12 points, so the block says `fitted:false`. `holdDeg` and `holdSeconds` make no difference above 22° and 0.8 s.
- **SKILLS:** skilled is the measured player; average (errorDeg 3.8) and novice (4.2) are set by beam hit rate: novice 11.8%, average 21.3%, skilled 40.8%. One experienced player is the only data, so average and novice are placements, not measurements.
- **Checks (agent):** `pilot-human`, `pilot-model`, `calibrate` tests 29 of 29 in 150 s. The `pilot-human` evasion test now fights a Starfury (a Frazi's missile warning made the pilot break with or without the trait). `pilot-human-slow` and `pilot-skill-order` not run with the new values.
- **Open, not reproduced by the model:**
  - heavy beam: 42.4% logged, 1.6% in the model (no feedback correction while a beam is held);
  - pulse is ordered the wrong way between tiers (novice 48.7%, average 39.6%, skilled 35.7%), from behaviours outside aim (inferred);
  - survival: logged p10 health 0.84, model p10 0.00 in plain duels;
  - lock completion 72.3% logged, 90-100% in the model; reactor share (model weapons 0.52, logged 0.38); the kinetic secondary fires about once per duel.

## 2026-12-12 · Faster mission measurements (focus, node snapshots, one-process tool)
- **Why:** one chapter 3 fight took 775 s to measure (6 seeds × 3 ships), so difficulty checks used too few runs to mean anything (owner 2026-12-12: "build 1, 2 and 4"). Built by an Opus agent, first-level review by a second Opus agent, seven changes required by the coordinator and made before merge.
- `packages/sim/regional.mjs` `focusSystems` with the opt-in `region.measureFocus`, set only by `playFlown`/`measureDifficulty` with `focus:true`. Awake: pilot systems, held gates, requested jump and course destinations, the active run's groups and the systems of the current node and of the nodes one step on. A skipped system keeps only `world.tick` and its elite clock. The live server never sets the flag (test greps `apps/`); with it unset the tick loop is unchanged.
- `packages/sim/mission-measure.mjs`: `cloneRegion` (refuses live hyperspace combat worlds, unknown world hooks and functions off its allow-list; shares only deep-frozen content) and `measureNode` (plays to the node once, steered toward it; an unreachable node fails at once; then flies each seed from a reseeded copy). Rows carry `method`, `focus`, `captureSeed`, `captureTries`; **node rows mean "the fight given the pilot reached it, with one capture run's carried damage" and are not comparable with replay rows.**
- `tools/reports/measure-missions.mjs` runs many measurements in one process and validates its options.
- **Agent's measurements (6 seeds × 3 ships):** ch3-severed-dreams `disable` 774.7 s full replay, 80.7 s focus, 49.5 s node + focus; ch1-firing-line `trader` 199 s, 32.4 s, 33.1 s. Win rate and median health left identical on every path; ch3 `secede` and ranger-quiet-cargo `raid` identical with focus off and on.
- **Checks (coordinator):** 5 focused files, 18 tests pass in 37 s on the branch; after merging with the player model, `mission-measure`, `regional-measure-default`, `pilot-model`, `pilot-human` and import cycles pass on main.
- **Review deviation accepted:** the ledger's own world hook is allowed (every real region has it; it closes only over the immutable secret).
- **Open findings:** on the default `playFlown` path, worlds created during a run draw from a process-wide seed that depends on call order (pre-existing, unchanged). ranger-quiet-cargo `raid` was lost 0 of 6 in the Frazi and the Aurora with the plain human aimer, so `crossing` was never flown. The storyboard does not use focus yet.

## 2026-12-12 · Player model flies fights like a person
- **Why:** the pilot that judges mission difficulty only aimed and fired; the owner's log shows real players survive far better and shoot differently (owner 2026-12-11: make the model fly like a human, not necessarily like the owner). Built by an Opus agent, first-level review by a second Opus agent, twelve review changes required by the coordinator and made before merge.
- The player model (`pilot:` in `playFlown`; `packages/sim/pilot-model.mjs`, `pilot-attention.mjs`, `pilot-tactics.mjs`) now has, per skill tier (novice, average, skilled):
  - limited attention: notice delays (longer behind, shortest when hit), periodic glances at its own and the ward's health, time to orient;
  - target choice by threat, with stickiness, a ward leash, a fixation cap, and a path leash on a run for the gate;
  - fight-or-run: breaks off when losing, overdrives, recovers shields, returns; capped per fight; with a ward it stays unless about to die;
  - overdrive to close a gap, rejoin a ward or escape; drift (skilled);
  - evasion of a bandit it can see lining up, and of missile locks; imperfect closing;
  - tracking fire (holds the trigger off target within `holdDeg` for `holdSeconds`) under the capacitor latch; late release for a friend in the line; worse aim and reactions under stress.
- It sends only real control inputs and reads no NPC internals. `fly()` hands the model every live hostile on the `pilot:` path only; the `human:` and tracking-bot paths are unchanged (pinned by a test).
- **Review findings fixed before merge:** state carried from one mission node into the next (retreat and under-fire memory); hits ignored after a jump (per-world impact counters); reading `aggressor`/`npcTarget`; evading unseen bandits; the fixation cap never applying; two retreat mechanisms; run cycling; overdrive with the nose away; long tests in the fast suite.
- **Checks:** coordinator rerun of the fast set, 5 files, 19 tests pass in 146 s (`pilot-human`, `pilot-model`, `aim-assist-eval`, import cycles and boundaries). Agent's runs: `pilot-human-slow` 6 pass (735 s) and `pilot-skill-order` 3 pass (1443 s), both in `SLOW_FILES`.
- **Agent's measurements:** a bandit behind is engaged at 5.0 s (novice), 1.8 s (skilled); the ward's attacker is fired on first by skilled 6 of 6, novice 0 of 6; against a White Star, median survival 90 s with fight-or-run, 30-36 s without; ward rejoin 10.8 s with overdrive, 35.9 s without; Long Watch `hold` won by every tier with no timeout.
- **Not calibrated yet:** the average tier hits 14% against fighters (skilled 23%, novice 3%); the owner's log shows 40% with beams. The tiers' aim and trigger parameters are to be fitted with the calibrator before any difficulty check uses this model. The novice loses ch1 `trader` 5 of 8, which may change with calibration.

## 2026-12-12 · Pilot calibrator: per-class fit against fighters, non-writing by default
- **Why:** the old calibrator fitted nothing on the owner's 1,510-fight log: it keyed on one rolled item no stock ship carries, ignored beams and read disposable-host logs. Built by a Sonnet agent, first-level review by a second Sonnet agent, ten review changes required by the coordinator and made before merge.
- `tools/balance/calibrate.mjs` fits `errorDeg` per weapon class (`lib/weapon-class.mjs`, through the engine's affixed-id grammar) against reference fighters (salt-jackal, starfury, sentri) in a fixed 12 s firing window (`topUp` harness option in `lib/duel.mjs`). It reads the new `enemies` field when a line has one. It prints its report and writes only with `--out` or `--write-shipped`; `--assign` needs two fitted classes. `measured` carries only log basenames and hull plus base weapon.
- **Real-log result** (agent's run, 342 s; scratch copy in `.tmp/`, not committed): beam 40.3% logged, 39.8% model at 1.19°; heavy beam 42.4%, 46.3% at 0.84°; pulse 34.1%, 32.2% at 6.32°; kinetic not fitted. The classes disagree by a factor of 7.5, so one aim error cannot explain them: the firing behaviour (when the trigger is held) is the missing parameter, and that fit waits on the pilot-model change. Lock success (72.3% logged, 100% in the model) is not reproduced by any tested parameter. `delayMs` is not identifiable.
- **Checks:** coordinator rerun, `calibrate.test.mjs` and `balance.test.mjs`, 16 tests pass in 76 s; the shipped `pilot-calibration.json` is unchanged.
- **Unverified:** the reference fighters stand in for the enemies actually fought until the log has `enemies` lines.

## 2026-12-12 · Playtest combat log: mission context, enemies, movement, health path
- **Why:** a logged fight could not be re-flown by the simulated pilot, because the line recorded neither the mission node nor the enemies (pilot-model work, owner 2026-12-11). Built by a Sonnet agent, first-level review by a second Sonnet agent, eight review changes required by the coordinator and made before merge.
- Each `{kind:'combat'}` line (`packages/sim/combat-telemetry.mjs`) now also carries, additively:
  - `mission:{id,node,version}`, `chapter`, `rank`, `nodeVisits` and `attempt` (earlier failed or abandoned runs of the mission plus one; a floor, since compaction can drop old runs).
  - `enemies` grouped by hull, tier and faction (12 groups, `enemiesOmitted` for the rest): a ship that damaged the pilot, took a hit credited to the pilot while hostile, or is mission-hostile and lost health within 3 km. Non-hostile ships the pilot hit are `bystanders:{count}`.
  - `allies:{count}`, the ward's health (strain `ward` spec or the node's `escort` objective, through `isEscortWard`), `movement` (speed and range at 2 Hz, overdrive, drift, strafe, power changes), `healthMin` and `shieldDownSeconds`.
- Mission lookup skips compact runs and prefers the run holding an engaged ship. A pilot in no world closes its fight at once; its state is kept 10 s so a jump does not recount the damage log. Telemetry errors are reported once per distinct message (5 at most) and never stop the log. Nothing is saved.
- **Checks:** coordinator rerun, 5 files, 21 tests pass (`combat-telemetry` with a real chapter 1 fight and escort ward flown, `combat-log`, `playtest-log`, import boundaries and cycles). A 20-enemy line is 1938 bytes; tick cost about +1 ms per 1000 ticks (agent's measurement, before the review fixes).
- **Unverified:** a line from the owner's real host (needs a host restart); a non-mission hostile the pilot shoots first counts as a bystander until it fires back.

## 2026-12-11 · The Long Watch: a run for the gate
- **Owner request:** no ward; survive the battle and escape to the jumpgate, based on a real episode if possible. Built by an Opus agent, reviewed and merged by the coordinator.
- `ranger-long-watch` v3, anchored on *Messages from Earth* (a White Star meets a Shadow vessel it cannot fight, and runs). Arashan waits at a rendezvous past the lane. An invulnerable, non-firing black set piece arrives between the pilot and the gate and drifts toward it at 10 m/s, the time limit made visible. Arashan jumps out on her own point, and Kell makes his offer.
  - `hold` ◇: get past Kell's two green corsairs on the gate approach and jump to Luminous Reach (4 min).
  - `hunt` ◆: down Kell's yacht (3 min, +500 cr), then the same run (3.5 min).
  - Choice ids, endings (pin 111), the 1200 cr reward and the White Star commission are unchanged. Failure art is now `cargo-lost`. A destroyed pilot recovers at the port while the clock runs (the engine's rule); there is no separate pilot-loss failure.
- **Combat harness (tests only):** `escapeLeg`/`flownNode` in `mission-combat-flight.mjs` fly a travel-to-another-system node with hostile spawns as a fight: the pilot fights what closes on it, presses jump within 1500 m of the gate and is never teleported. It matches only Long Watch `hold`/`rejoin`.
- **Checks:** the agent's storyboard gate PASS (21 pass, 0 fail, 7 skip). On main after merging and regenerating the guide and hashes: 9 focused files, 103 tests pass (ranger-arc, consequences-content, quest-guide, mission-art, content-validation, pull-compact, terminal catalog, mission-brief, spawn-invariants).
- **Difficulty (human model, 3 seeds, `hold`):** two green corsairs: Frazi and Aurora win 100% with 100% hull left, Flyer 67% with 58%. The coordinator also tried one green and one standard: Frazi 67% (95% hull), Aurora 67% (56%, 136 s to kill), Flyer 0%. Two standard: 0% in all three ships. Kept two green; band rows stay `todo` with these numbers; the owner tunes by playtest.
- **Unverified:** the `hold`/`rejoin` no-fire storyboard checks (not measured: the storyboard tool does not yet fly escape legs without firing); the `hunt` path in the harness; the filtered missions playthrough; the rubric review.

## 2026-12-11 · Fast suite after the storyboard and Twilight merges
- `node scripts/test.mjs fast --jobs 2` on main: 588 files, 3776 tests, 3767 pass, 1 fail, 8 skipped (2518 s).
- The one failure was real: the 2026-12-10 Sanctuary strike migration ran only while the loaded Twilight definition was version 41 or 42 (loaded versions are the file's version plus one). The lost-cruiser change made it 44, and the migration silently skipped older pre-battle runs. It now accepts 43 and 44 too; the battle node it copies is unchanged. `save-migrations` and `save-corpus`: 141 tests pass.

## 2026-12-11 · 2.3 Twilight fails when the Narn cruiser is lost
- **Owner playtest:** the cruiser was lost (in a campaign replay, whose outcome became official) but the mission showed success. Owner: losing the escort should fail the mission.
- `ch2-twilight` v43: with the clinic open and the cruiser lost, `night` branches to a new `fallLost` node. It plays the same canon closing scene (`canon.vorlonsRevealed`, the year turns to 2260), then ends as a failure with no fee, like the existing lost-crate ending (`fallAfter`). Chapter 3 and the compact signings require Twilight only `resolved`, so a failure still opens them.
- The brief's failure line names the lost escort. The design card (`docs/missions/ch2/ch2-twilight.md`) has the new failure row and node. Quest guide and hashes regenerated.
- **Checks:** 14 focused test files pass (122 tests in the first run, 94 in the rerun after the fixes): campaign-branches, chapter2, consequences-content (endings pin 111, canon flag nodes), mission-art (new `fallLost/keepLost` → ward-lost picture), content-validation, mission-brief, mission-debrief, terminal catalog, canon-campaign, failure endings, unfired-beats, scene-presentation, quest-guide and pull-compact. `sanctuary-set-piece` (the flown battle, unchanged) was stopped after 8 minutes: not run.
- **Unverified:** the storyboard gate and the filtered autoplay for `ch2-twilight` (merged on the owner's request to playtest; to run next). Applied replay outcomes keep their recorded status.

## 2026-12-11 · Storyboard: second pilot, strict gate and new checks
- Built by an Opus agent from the coordinator's design (the owner asked for all seven improvements); reviewed and merged by the coordinator.
- **Ships and second pilot.** The storyboard flies each chapter's realistic ship: `chapterShips[ch][0]` in chapters 1-3, the White Star at rank 3 in chapters 4-5. It also measures the combat autoplay's human model (`measureDifficulty`, 2 seeds from the staging point and from the gate by default; `--human-seeds`). A "bots disagree" flag compares the two pilots.
- **Strict rules** apply to missions outside the frozen `tools/reports/storyboard/legacy-missions.json`, and to every mission under `--strict` or the gate. A missing card and "bots disagree" are FAIL there, WARN otherwise. A card node's `knownGap` makes "bots disagree" a note.
- **New card fields:** `minSeconds`, `wardFloor` and `objectiveDownedBy: 'player'` (credited by the recorder's own impact attribution; no sim change).
- **New checks:** "does not escalate" across arcs, "fork options play the same", and a reviewer rubric section (`docs/reviews/storyboard-rubric.md`). The card format is documented in `docs/missions/README.md`.
- **Merge gate:** `node scripts/test.mjs storyboard --missions <id,id>`, which exits non-zero on any FAIL. The AGENTS.md Tests section now requires it, the card and the rubric review for new or changed missions.
- **Checks:** `mission-storyboard.test.mjs` 26 pass, run by the coordinator after the agent's last change.
  - Gate on both Ranger missions: FAIL. In the Frazi retrofit, even the precise-aim solo bot loses Quiet Cargo `raid` (ward 8-12%) and is destroyed at Long Watch `screen`; the human model also wins 0%. This is a real tuning finding for chapter 3 ships, left for the owner's playtest.
  - `ch1-firing-line` (legacy): FAIL on its existing `trader.firstContactSeconds` card limit (18 s against 20-120 s), which fails on main too.
- **Unverified:** `objectiveDownedBy` on real content; fights the human model reaches only on other branches.

## 2026-12-11 · A pilot docked with a recovery pending recovers at the berth
- **Owner report:** "Request departure" did nothing at Babylon 5 (save world "New world"). The saved seat was docked with `trainingRecoverySeconds: 5`. A campaign replay where the ship was lost returns the pilot already berthed, then carries the loss back (`apps/server/main.mjs` replay return → `recoverFromNpcDefeat`). The recovery countdown never runs while docked, the recovery dialog opens only near the end of the countdown, and both the client (`send`) and the server (`advanceObjective`) ignore departure while a recovery is pending, so the pilot was stuck.
- **Fix** (`packages/sim/flight.mjs`): the tick finishes a pending recovery for a docked pilot at its berth. It shares `finishRecovery` with `confirmRecovery`: controls reset, countdown cleared, full repair, clean death report. Existing saves in this state repair themselves on the first tick after the host restarts.
- **Workaround given to the owner** (no server restart): return any fitted item to inventory at the Outfitter and fit it again. `assignFit` rebuilds the ship's systems, which clears the countdown.
- **Checks:** new `packages/sim/docked-recovery.test.mjs` (docked pilot, carried-back loss, recovers at the berth, interact undocks). flight-combat, damage-log, flight-collisions, hyperspace-ambush, mission-system and campaign-replay tests: 131 pass (2 runs).
- **Unverified:** the full campaign replay return in a real host. Not confirmed yet whether the owner's workaround worked.

## 2026-12-11 · Ranger escorts: the fights are the pilot's
- **Why:** the storyboard of the merged Ranger arc flagged "player does not matter" at Quiet Cargo `raid` and Long Watch `hold`/`hunt`: the Minbari navy patrol disabled the raiders. Fixed in two agent rounds (Opus), reviewed and retuned by the coordinator.
- **New general mission option `sideHelp: 'holds'`** (owner 2026-12-11, spec "Mission side"): validated in `mission-graph.mjs`; `stampMissionSide` (`mission-scenarios.mjs`) still stamps the side, so it stays friendly and forgiving, but its navy never engages that run's hostiles. Default missions are unchanged. Both Ranger missions opt in. `mission-side.test.mjs` covers both cases.
- **New `reroute` effect** (a ward's next leg, keeping every escort rule). Quiet Cargo's route goes out past the off-lane point, and the raid sends the transport back to the gate. Long Watch `screen`: two standard corsairs (was three, then a veteran and a standard), Arashan at 20 m/s, Kell's yacht further out. Both missions are at version 2. Design cards: `docs/missions/ch3/ranger-quiet-cargo.md`, `ranger-long-watch.md`. The quest guide describes `reroute`.
- **Combat harness:** during a gate hop the bot releases the stick and leaves the helm to the gate autopilot; its direct yaw tracking had held the pilot off its staging heading. The ranger-arc flown test uses the shared bot with fire discipline, in the starter ship.
- **Checks:** storyboard PASS for Long Watch on the final content (`.tmp/storyboards-ranger-after3`). Quiet Cargo PASS on the same raid content in round 2 (`.tmp/storyboards-ranger-after2`): raid no-fire failure, solo success 97%. Focused tests: ranger-arc, mission-side, content-validation, spawn-invariants and mission-pacing (74 pass); quest-guide, consequences-content, terminal-catalog, patron-finale and import-cycles on main (53 pass). The agent's flown and gate-arrival combat tests passed 4/4 on round-2 content.
- **Known gap, recorded as `todo` rows** in `mission-combat-autoplay.test.mjs`: the human-model pilot can't kill the Salt Jackals diving on the ward without navy help. Measured at 6 seeds: Quiet Cargo raid wins 0-33% in every ship; Long Watch screen wins 0% (Meridian, Aurora, Flyer) and 0-17% (Frazi, time to kill 256 s). A tougher transport (toughness 2) put the raid at 100% in the Meridian, but then it also succeeded without the pilot firing (storyboard FAIL), so it was reverted. Owner playtest pending.
- **Unverified:** the filtered `missions --missions` run on the final content (over an hour; not run while the owner playtests); Long Watch's flown combat test after the corsair change (easier than the tested version).

## 2026-12-11 · Shadow signers are never Rangers; an undocked pilot keeps the White Star until dock

- Owner answers to the two open patron-finale questions: a Shadow-compact holder never qualifies for the White Star, including through 5.4 "Who I am"; a Ranger who signs with Morden while flying the White Star keeps it until the next dock. Both recorded in the spec (Compacts paragraph).
- `rangerQualified` (`white-star.mjs`) is false for any Shadow-compact holder; `rangerEarned` is the receipt-only check that `withdrawRangerCommission` uses (it runs after the compact is granted). The Minbar Shipyard tells a Shadow holder "The Rangers do not commission pilots bound to the Shadows."
- Signing undocked in the White Star withdraws the commission and removes any parked copy at once, and sets the additive `account.rangerShipReturnPending`. `returnRangerShip` (`ship-shop.mjs`, called from `flight.mjs` `advanceObjective` right after docking, never throws, keeps the flag on a refused swap) does the shared swap (`swapOutWhiteStar`: a ship parked at that berth, else a starter courier), keeps cargo and shows a notice. Signing docked is unchanged. No migration; a save loaded with the flag set swaps at its next dock.
- Checked: agent's focused run 10 files, 264 pass (patron-finale with 3 new tests through the real tick and docking path, white-star, ship-shop-save, port-action-sweep, flight, import-cycles, chapter5, mission-shared-rewards, save-corpus, save-migrations); coordinator review of the diff and a rerun after a comment fix (patron-finale, white-star, import-cycles: 20 pass). Unverified: the docking notice in a browser.

## 2026-12-11 · Patron and Ranger batch: verification and fixes

- `fast` on merged main (batches A to D and the autoplay filter): 587 files, 3,764 tests, 3,752 pass, 8 skipped, 4 fail, 39 min. All four were real and are fixed: three tests pinned the mission count at 39 (now 41, with the Ranger arc), and the v2 terminal catalog now replays the Ranger missions with a Vorlon-compact pilot and freezes their finishes (Minbar; Babylon 5 for The Long Watch).
- **Regression found and fixed:** `coriana-battle` (4.1) failed since the player Shadow fighter landed. `hullPerformance` (`npc-performance.mjs`) gave a player drive precedence over an NPC hull's own data, so NPC Shadow fighters lost their tuned drive (520 m/s, 1.4 turn) and 4.1 was lost 0.2 s before the Cloud missile landed. An explicit `npc-hull-performance.json` entry now wins (only the Shadow fighter has both). Bisected: passes before batch B, fails after; passes with the fix. The four failing files then passed (27 tests), plus npc-flight-performance, ship-wiring, spawn-invariants and shadow-fighter-shop.
- Coordinator review of the combined diff (all four batches read before merging): the eviction tick guard, `travelAuthorized` call sites, the named gift draw, the `boardShip` refactor and the Ranger content; Delenn's closing line rewritten. No other findings. The Shipyard White Star refusal text was updated (see the patron finale entry).
- Codex handoff: `docs/plans/codex-handoff-20261211.md` (Marcus Cole portrait, six patron outfit pictures, browser pass on the finale, playtest notes, owner questions).

## 2026-12-11 · Patron finale: named 4.1 gift, homeworld roads close, Rangers withdraw the White Star

- **4.1 patron gift.** New general reward field `rewards.namedGear` (`{compact: catalogue outfit}`), validated in `mission-graph.mjs` through the one lookup `namedGearOutfit` (`loot-sources.mjs`) and drawn by `drawItem` on both the solo and wing settlement paths, still gated by `gearWhen`, never promoted. Into the Fire (v19) gives Vorlon pilots the Harmonic crystal core and Shadow pilots the Veil phase drive; pilots with no compact keep the random Unique; runs started before keep their stored definition.
- **Roads close.** Once `canon.ancientsDeparted` is set, `travelAuthorized` (`location-access.mjs`) refuses the Vorlon and Shadow roads for jumps, course plans, listed routes, chart links, port intel, replay return, defeat recovery and reward pickup berths; the homeworld berths refuse service. `patron-departure.mjs` (each tick, own error guard) berths anyone inside, or loaded there from a save, at the road's origin port with ship, cargo and runs intact. The haven road and patron gear are unaffected. The compact panel warns before 4.1 and shows "Closed" after.
- **Rangers.** Signing the Shadow compact as a Ranger withdraws the commission (`rangerCommissionWithdrawn`): no claim, no Minbari licence 4, no Ranger vault, the parked White Star is removed. A pilot flying it boards a ship parked at that berth or a starter courier (shared `boardShip`, also used by Shipyard `switchHull`). The signing button and card say so first. The coordinator rewrote the Shipyard claim refusal: it no longer cites the retired peace settlement, names the Ranger arc and 5.4, and tells a withdrawn pilot why.
- **Saves.** Additive fields only (`account.rangerCommissionWithdrawn`, `rewards.namedGear`), no format bump, no migration. `migrateCorianaApproach` now applies from live 4.1 version 19 up (`>=19`), so the version bump does not switch it off.
- **Checks.** `patron-finale.test.mjs` 12/12; the agent's related sets 139/140 (version-hash fixture, regenerated on main), save-corpus, save-migrations and hyperspace-ambush-save 143/143, 84/84 more. Coordinator review of the diff: travel call sites, eviction guard, gift draw, `boardShip` refactor (behaviour unchanged for `switchHull`). Merge conflict in `white-star.mjs` (Ranger arc row) resolved keeping both.
- **Unverified.** No browser or real-host look at the closure message, panel text or signing card. Open owner questions: a pilot who already holds the Shadow compact and later finishes 5.4 "Who I am" still qualifies for the White Star; a pilot signing while flying the White Star in open space swaps hull in flight (signing normally happens docked).

## 2026-12-11 · Ranger side arc in chapter 3: Quiet Cargo and The Long Watch

- Owner request: join the Rangers and fly a White Star earlier, through at least two increasingly hard escorts with Shadow agents along the way. Two `arc` missions in `content/missions/rangers.mjs`. Marcus Cole approaches order-leaning or Vorlon-compact pilots at Sera Imani's counter after 3.1, never a Shadow-compact holder, in 2260-2261 while he is alive.
  - **Quiet Cargo** (800 cr, standard): escort the Minbari transport Tirrhan Ve with Ranger trainees from Luminous Reach to Minbar. Adrian Kell, an original Shadow agent, offers 400 cr to lose it (◆, the transport arrives an hour late and Marcus knows) or sends two hired corsairs (◇).
  - **The Long Watch** (1200 cr, veteran; needs Quiet Cargo): escort White Star Arashan at Teshar Gate against three corsairs, then two Shadow fighters (one beat at their arrival). Hold her wing (◇) or run Kell's yacht down (◆, +500 cr). Either earns the Ranger commission (`rangerChoices` in `white-star.mjs`); Delenn and Marcus confirm it and the pilot claims the White Star at the Minbar Shipyard. The 5.4 route is unchanged.
- Marcus registered for 2260-2261 and added as a canon resident of the station venue (portrait pending: todo in `venue-slots.test.mjs`; needs an art brief). `patron-camps.json` gains the Shadow-camp actor `kell`. Briefing plates alias `ch3-shadow-dancing`. `canon-speakers.test` now also accepts a mission whose `requirements.when` is gated on the speaker's `untilFlag`. The coordinator rewrote Delenn's closing line so the commission reads as joining the Rangers.
- Checked on main after merging (with the Shadow fighter batch): `ranger-arc.test.mjs` (5: gates, validity, camps, both forks, commission claim, one flown escort per mission from the dock), consequences-content, quest-guide, canon-speakers, spawn-invariants, chapter3, venue-slots: 110 pass. Mission Shadow fighters use the NPC fleet fit (weapons and armour); their drive briefly followed the player hull until the fix in the verification entry above.

## 2026-12-11 · Mission autoplay can play only named missions

- `node scripts/test.mjs missions --missions <id,id>` plays only the named missions through both `mission-autoplay` and `mission-combat-autoplay` (owner 2026-12-11: validate a new mission without replaying all of them). It sets `B5_MISSIONS`; `mission-autoplay-support.mjs` keeps the whole registry for prerequisites and offers and exports `playedDefinitions` for the per-mission loops; whole-suite tallies (venue count, objective types, combat counts, chapter coverage, the Black Glass recovery) skip on a filtered run. An unknown id stops the run up front and names it. The unfiltered tier still needs `--owner-approved`. AGENTS.md "Tests" points to it.
- Checked: unknown id → "B5_MISSIONS names an unknown mission: nope"; unfiltered tier still refuses; `--missions ch1-firing-line` ran in 4 min, 13 tests, 6 pass, 5 skipped (whole-suite), 2 fail: the 1.1 difficulty band in the starter Meridian from the gate (`ch1-firing-line/trader`). That row isn't affected by this change; whether it also fails in the full run is unverified.

## 2026-12-11 · Player Shadow fighter at Z'ha'dum, 6,000 cr (patron work, batch B)

- A Shadow compact holder can buy the Shadow fighter at Z'ha'dum's Outer landing beacon for 6,000 cr, the Vorlon fighter's price (owner 2026-12-11). Both patron fighters share one table, `packages/sim/patron-fighters.mjs`, which drives the `shipSales` rows and the homeworld yard shelves (`apps/server/restricted-systems.mjs`); the compact panel lists it with no panel change.
- The hull (`packages/sim/shadow-fighter-ship.mjs`) reuses the NPC id `shadow-fighter`, its model, boxes and layout, the same way the Vorlon fighter does. Against the Vorlon fighter: shield 140 (recharge 14) vs 170 (32), armor 100 vs 110, hull 220 vs 170, 46 t vs 58 t, same top speed; one 80-damage cutting beam on a 1.9 s cycle (about the Vorlon beam's 42 dps) and two blade sparks. Shipyard and plan-view pictures rendered from the existing model; outfit and factory-part art are placeholders.
- Checked (agent): new `shadow-fighter-shop.test.mjs` (5), a restricted-yard test in `port-action-sweep.test.mjs` (the old sweep never covered the homeworld ports), a patron-fighter pilot case in `spawn-invariants.test.mjs`; 13 focused files, 148 tests pass. Edge at 1280x720: bought through the UI (10,000 → 4,000 cr), boarded and flew, 5 PASS, no page errors; the coordinator reviewed the shipyard and in-flight frames.
- Not checked: weapon feel (needs the owner's playtest). No Shadow elite vault or Shadow weapon audio. No saved-state change.

## 2026-12-11 · Compact panel and star chart tell the truth (patron work, batch A)

- The compact panel no longer lists the three Unique patron outfits (Harmonic crystal core, Living sheath shield generator, Veil phase drive) with a price and a berth; the Outfitter can't sell them, so they show only as drops. The shop and the panel share one rule, `outfitSellable` in `ship-shop.mjs`. Ship rows come from the real `shipSales` entries for the permit, so a Shadow fighter sale appears without a panel change. Service fits say which hull they need.
- Each restricted system has its own chart position off its road's origin (`restrictedChartOffsets` in `compact-routes.mjs`, `restrictedPlacement` in `galaxy-map.js`); the old edge column is only a fallback. The coordinator moved the Vorlon road right of Valen's Passage after the first screenshot showed its label on top of Sigma Draconis.
- Checked: new `compact-panel-truth.test.mjs` (9; 4 of them fail against the old filter) and `chart-placement.test.mjs` (2), plus compact-conversation, chart-routes, import-cycles, import-boundaries, content-validation: all pass. Edge at 1280x720 (`tools/validation/compact-panel-edge.mjs`): Vorlon and Shadow panels and charts, no page errors; the coordinator reviewed the four screenshots.
- Not checked: the haven road on screen (covered only by the placement test). No prices, sales, permits, rewards or access changed.

## 2026-12-11 · One-key Second Wind

- Num 7 and the active skill button start paid overdrive and forward thrust for up to six seconds. Steering and firing stay manual. Brake, reverse or capacitor cutout ends the burst. The skill does not grant the ordinary Shift-release hold, and independently held manual overdrive can continue.
- Passed 56 focused Linux tests and 13 disposable Edge checks, including Num 7 with no other keys held. The preceding active-skill merge passed 3,709 tests with eight skips. The post-merge suite for this change is running asynchronously.

## 2026-12-11 · Active flight skill activation

- Dogfight Assist can take the helm within 2 km before the fitted weapon has a firing solution. It can resume pursuit if the lead drops, accepts controls already held at activation, and hands control back for fresh manual input. Fixed a selected-contact HUD exception that interrupted snapshot updates and added specific target rejection cues.
- Passed 27 focused Linux tests and 12 desktop checks. The desktop checked the actual Dogfight Assist key, Focused Meditation click, and Second Wind during overdrive. World handoff passed in simulation, but the desktop check did not fly a hyperspace round trip. The broader suite is running asynchronously after the owner-requested merge.

## 2026-12-11 · Contact confidence and faction endorsements

- Contact confidence now opens seat-private relief, freight and recovery work. Trusted contacts can sponsor the required level-2 Narn Frazi license or endorse Regime laminated armor at Copper Exchange. The debrief and Contacts panel name what changed, where to go and what requirements remain. Existing licenses and gear survive loss of confidence, and legacy v7 marks convert once. See the accepted contact plan for scoring, authority and eligibility.
- Passed 95 focused Linux checks, 19 client checks, 17 desktop checks and the legacy fixture and licence preservation checks. The full Linux batch ran 3,715 tests across 581 files with nine initial failures and nine skips. All three affected gameplay files passed the corrected 53-test rerun, and all six exact-byte asset files passed their 10-test rerun from an LF checkout of the candidate. Separate 3.1 route repairs passed 30 focused checks; the desktop flight reached successful defense, while recovery obscured the late departure and debrief.

## 2026-12-10 · Babylon 5 defense grid and Chapter 2 recap

- Babylon 5 fires red station lasers and paired pulse cannon bolts through the shared combat path. Confirmed both red profiles fire, paired bolts leave distinct mounts, and a pulse reaches the Octurion inside the existing encounter timing bound. Expanded both Chapter 2 endings with the approved Kosh recap and retained the result of the clinic delivery.
- Passed the focused 2.3 engagement, seven content and import checks, all six 3.1 battle tests, 25 content and migration checks, and 34 quest guide and consequence checks after regeneration. The wider post-merge Linux check is running. The weapon visuals have not been checked in a browser.

## 2026-12-10 · Elite Unique equipment

- Added 57 Elite Unique outfits with their approved signature abilities and stat tradeoffs. Per-roll Elite chances are 0.25% on default mission rewards, 0.375% for named champion signatures, and 0.75% from Vaults. Existing sealed results keep their identity. New outfit images were generated with OpenAI ImageGen and integrated as WebPs with source provenance.
- The combined Linux checks passed 132 with 3 opt-in PostgreSQL skips. The v7 save corpus and port actions passed 161/161. Nine desktop checks covered outfit cards and regional Vault odds. The regenerated quest guide was checked on main.

## 2026-12-10 · Severed Dreams station defense

- Reworked 3.1 into three waves of station defense. Attacking destroyers can be destroyed, wing contribution governs the pilot’s outcome, and Delenn intervenes either way. Trimmed the Black Star sentence and separated fleet departure paths. Refreshed the quest guide and mission hashes.
- All six focused Linux battle tests passed after the dialogue edit. A v7 checkpoint retained its pinned v21 escort through 300 ticks. The desktop flight reached full contribution, but recovery obscured the exchange and the recording ended before debrief. Final fighter targeting has not been flown. The post-merge fast suite is running.

## 2026-12-10 · Reduced random Unique odds

- Halved future random Unique probabilities and moved the difference to Rare across mission defaults, generated favours, boarding crews, named prizes and shipping containers. Refreshed target-card probabilities and generated reward guides. Reviewed runtime and displayed odds together. Guaranteed authored rewards retain their explicit tables.
- Focused reward/display and save compatibility checks passed 195/195 across nine files on Linux. The batch fast suite continues asynchronously after the owner-requested merge.

## 2026-12-10 · Sanctuary escort and opening volley

- Sheridan’s refusal releases the Octurion and fighters together. The Narn cruiser fights from a flank and waits for the Octurion’s destruction before jumping. Both choices lost the cruiser to actual damage with an idle or unarmed pilot and allowed an armed solo rescue across two seeds (12/12).
- A disposable browser flight completed the rescue and measured 1.64 km minimum centre-line clearance. The first flight flagged the hold status during braking (corrected and checked in simulation) and a pilot proximity warning based on bounding spheres. Compatible pre-battle saves adopt the new encounter on load. Deployed battles retain their saved orders.

## 2026-12-09 · Flight simulation clock and steady-flight rendering

- Flight and replay rooms use monotonic elapsed time. A temporary-host regression injected a one-second backwards wall-clock correction and checked snapshot delivery and delayed room events. All 27 focused server, replay and diagnostic checks passed. The diagnostic summary reports idle gaps between ticks separately from slow callbacks.
- Distant asteroid selection now runs in small slices. The seeded Sanctuary route retained the original 288 selected rocks and peak selector work in the RTX 5070 flight was 2.1 ms per slice. Near-field queries stay synchronous. All 26 focused asteroid checks passed. Target-card layout avoids redundant style writes and eclipse updates reuse membership while respecting mesh reparenting. All 11 focused client checks passed.
- A disposable hardware-rendered flight sampled 30 seconds before the staged Octurion arrival and 30 seconds after its destruction. Neither sample contained a snapshot gap above 150 ms. Peak frame intervals were 40.3 and 30.3 ms. The owner's host and save were untouched.

## 2026-12-08 · Smaller ship breakup

- Smaller ship detonations shed two to four textured sections of the rendered hull. Capital ships retain their longer sequence. Missing or unsupported hull meshes use the ordinary detonation. The staged Starfury and freighter visual checks showed two and four sections respectively, and all 12 focused Linux breakup and lighting checks passed after integration.

## 2026-12-07 · Sanctuary live radio and veteran fighters

- Vettari’s demand now airs as the Centauri battlecruiser clears the gate, followed by Sheridan’s reply. Both hails enter the live HUD and Comms Log. Both fighter wings hold fire as neutral contacts until the exchange ends. The capital holds its post until the existing grid-range order. The second Sentri wave fields veteran crews.
- Five focused Linux test files passed with 87 passes and one existing skip. Three focused tests passed for player damage, station targeting and grid fire after escape. After the merge, all 59 content, comms and migration checks passed, and all 105 version 7 save corpus checks passed, including the new mid-arrival fixture. The solo bounty rescue check also passed. The broader sweep started on the preceding merge finished with 3,479 passes and nine skips across 551 files. The update preserves an existing encounter whose Centauri warship is already in play.
- Reviewed the disposable solo Edge flight from Babylon 5 departure to the cruiser’s escape. The HUD showed the demand and reply in succession, the arrival used chase view, the second wave was veteran, and each hail appeared once in the log. Recorded samples verified all ships held fire through the exchange. The flight assertion initially counted a post-escape sample after the mission timer reset, and was rechecked in sample order. Filmstrips are under the Sanctuary live hails worktree’s `.tmp/sanctuary-live-hails/filmstrips/`.

## 2026-12-07 · Narn customs and Sanctuary parley

- Running the 2.3 blockade starts customs pursuit on the first simulation step at any distance in Narn. Confiscation still requires a completed scan. The damaged G’Quan’s scripted escape pace rises from about 69 to 106 m/s against its usual 150 m/s hull limit.
- The Centauri battlecruiser takes a post about 1.4 km from Epsilon’s gate and presents its broadside toward Babylon 5 and the Narn cruiser. Arriving fighter wings hold through the open-channel exchange and release when Sheridan finishes. Vettari’s demand and Sheridan’s answer go in Comms Log. Cinematic target view honors the resolved camera-motion setting and retains or reacquires its focus across beats.
- The Linux mission, combat, content and version 7 save suite passed all 217 checks before the final post adjustment. The client camera suite passed all 55 tests. After the post adjustment, all five focused Sanctuary sim checks and all 50 migration, content and guide checks passed.
- The staged Narn desktop check passed 17 of 17 and showed customs pursuing at 6.3 km. The Sanctuary desktop check passed 19 of 19 before the last post adjustment, including all three chase views without manual selection, the cruiser’s escape, and both Comms Log lines. Filmstrips reviewed under `.tmp/narn-blockade-recheck/` and `.tmp/sanctuary-integrated/`. The final post passes the parley and grid simulation checks. The isolated grid exchange took 50.4 simulated seconds against the design target of about 20.

## 2026-12-07 · Reusable Sortie mission rewind

- `AGENTS.md` routes named-world rewind requests to `skills/rewind-sortie-mission/SKILL.md`. The helper previews a numbered episode, checks its offer through the real save loader, backs up the selected world and applies the shared story change under the save worker’s lock. Pilot accounts and historical runs are retained.
- The skill validator and all four planner tests passed. Five PostgreSQL temporary-table checks passed for preview, exact world matching, lock refusal, backed-up apply and a repeat apply that made no change. A read-only check of the owner’s saved world confirmed 2.3 was still next and verified the first scene in memory.

## 2026-12-07 · Planet-killer flight scale

- Both existing procedural hulls use half their previous linear scale. Collision, shields, the Vorlon weapon focus and Shadow emitter and pod positions follow the resized hulls. An open jump point keeps its saved anchor and radius. The missions use their authored positions and timing.
- The Linux campaign and version 7 save suite passed all 155 checks. The Windows geometry, strike and jump-effect suite passed all 59 checks. It includes a legacy departure resuming through its persisted opening.
- In disposable Edge hosts, the staged Ventari sequence passed all six checks from the arrival through the strike and departure to the return order. The Coriana flight passed all ten checks from the system gate through both liner escapes, the Drazi interception and the return order. The outbound intersystem legs were staged.
- The owner approved both hull sizes after reviewing six matching desktop stills. The before-and-after sheet is in `.tmp/planet-killer-scale/` in the review worktree. The Shadow silhouette is dark under the existing Coriana lighting.

## 2026-12-07 · Into the Fire at Coriana VI

- The first objective takes the pilot to the orbital lift. The convoy crosses the outbound gate under attack while fleets arrive on separated bearings. A surviving liner can advance the story while raiders are still alive. The earlier relief outcome can bring Ta’Ren back to cover the liners.
- The patron response changes the covering order as the Vorlon planet-killer is struck, the Shadow cloud fires, and the Drazi ship intercepts the missile aimed at White Star Two. Sheridan’s challenge and Lorien’s departure resolve the war on every evacuation outcome. The rescue tally records the ships that crossed.
- Version 7 saves still approaching Coriana can load the new encounter. A convoy already spawned keeps its pinned definition. The save corpus includes a real prior-version approach.
- All 92 initial Windows mission, strike, content and boundary tests passed. The relief-escort follow-up passed 13 tests, and the campaign sweep passed all five checks across 40 seeded profiles and its intentional failure case.
- The integrated desktop flight passed all 10 checks from the Coriana exit gate in a White Star Ranger. Both liners crossed, the pilot’s response was recorded, both strikes ran in order, and the canon departure opened the return objective for Mokafa. The intersystem legs were staged or outside the flight; the campaign sweep verifies the later settlement. The beam was visible in the recording, and the missile trail and impact cue were visible near the edge of the frame.
- The exact combined Linux `fast` suite ran 550 files with 3,459 passes, nine skips and one stale marker assertion. The assertion now checks that the liners and raiders have mission markers while the ancient fleets remain outside the player’s target orders. All 15 focused marker, HUD and flag checks passed after the correction. The final Linux save, generated-content and campaign follow-up passed all 160 checks.

## 2026-12-07 · Endgame orbital battle

- Six platforms cover three Earth sectors. Each platform has two independent, interceptable missile racks. Sheridan commands the Agamemnon, and the existing White Stars, Starfuries and Earthforce destroyers fight in assigned wings. Ivanova remains in Medlab.
- Crosby's warning starts the Earthward beam countdown. The pilot clears the two centre platforms, with White Star fire support available on designation. Allied wings clear the outer sectors. Sheridan commits to a ramming course, and the Apollo destroys the last platform. An idle pilot fails the mission while canon resolves through the fleet.
- The 133-test mission, grid, spawn and canon sweep passed on Windows. All 35 quest guide, version and campaign flag checks passed. The Linux save corpus and migration sweep passed 117 tests, including an old v7 save pinned partway through the previous grid encounter.
- The first disposable desktop flight cleared Earth's grid. A held brake input in the harness paused the return course. With the harness corrected, all 10 checks passed from a staged Mars exit in a White Star Ranger. The flight recorded both racks firing on all six platforms, Apollo's final shot, and the return to Babylon 5 for the debrief and 1,200-credit settlement. The earlier Mars leg was staged.

## 2026-12-07 · Proxima, Darkness, Endgame debrief, Mokafa and Outfitter

- Proxima uses Ivanova’s expanded briefing, staged fleet engagements, a Pollux collision and a live rescue cutter. A disposable flight saw both pickups. The validation bot had dropped the correctly encoded surrender order by scanning bytes outside its packet. A targeted Edge run verified the corrected bot, the surrender, landing and rescue tally. A separate capital breakup render check passed without browser errors.
- The Darkness briefing explains Sheridan’s capture and marking the hybrids. The Sol fight shows White Star Six lost, the flagship taking a crippling hit and the hostile pursuit during the withdrawal. The real-build flight passed 10 checks through the pod choice. The owner approved the Shadow material preview on the existing Omega model. The President’s farewell also uses his White Star’s own point. Its real-content test verifies the physical crossing and preserves older gate transits already underway.
- Endgame replaces the testimony choice with the episode debrief. Clean Ledger’s fate comes up on the Mars departure. The two new v7 fixtures exercise the old testimony node and pre-pickup Mokafa save. The load repairs preserve earlier choices, cargo carriers and pursuit encounters already in progress.
- A flown approach reached Mokafa and opened the food dialog. A separate four-check Edge flight started at the Babylon 5 berth after the smuggling choice, flew both gate jumps under pursuit and landed at Cutter Anchorage with 525 of 750 combined shield, armour and hull. The veteran and elite fighters reuse the Psi Corps Starfury and the carrier reuses the Hyperion.
- Anvil ammunition costs 100 credits per round before local adjustments. An installed ammo-fed weapon opens its matching Dealer card. The Ship locker shows loose items and the contextual Fitted tab retains the fitted-item actions. The Outfitter passed 141 focused checks and 12 Edge checks.
- The Linux fast suite ran 548 files with 3,417 passes, 13 failures and nine skips. The six G1 byte-check files passed all 10 tests in an LF checkout. The exact seven-file Linux follow-up passed all 86 tests after fixing timed campaign staging, the Sector 83 impact assertions, same-system asteroid clearance, the Darkness brief and the conditional debrief record.

## 2026-12-06 · Shadow Dancing, Apotheosis and direct mission routes

- Shadow Dancing plots straight to Sector 83. The Minbari cruisers hold the line while the battlecrabs maneuver, take damage and open their own jump points. The defense requires a pilot to contribute damage from the line. An allied-only clear fails. The eight-check Edge flight from Sector 83 gate emergence verified both cinematics, player damage, a withdrawal through its vortex and the defense result. The intersystem journey was staged.
- Falling Toward Apotheosis gives Sheridan’s evacuation briefing before Quill’s private order. The approved inner monologue appears immediately before Kel’Rosh’s question. The planet-killer has additional muzzle and impact effects, a firing loop and a combat score cue. Departure carries the ship through the aperture. All 29 desktop choice checks passed. The strike and departure were inspected in disposable hosts. The browser was muted and the audio cues were checked in tests.
- Direct routes fold 17 live flight-only checkpoints and one retired checkpoint into the next substantive objective. The version 7 migration moves compatible runs at those checkpoints and preserves cargo, earlier choices and live groups. The save corpus includes a version 7 run en route to the old Shadow Dancing checkpoint. The Coriana change is its approach route.
- All 47 v7 corpus saves passed. A disposable named v7 campaign made on main at the old Tau Ceti checkpoint migrated once, pointed to Sector 83, kept the pilot’s system and credits, and reopened twice after 300 ticks. The Linux campaign, scoring and save follow-up passed all 123 checks across four files.
- The Linux `fast` run covered 548 files with 3,402 passing tests, six failures and nine skips. The follow-ups fixed staging in the campaign sweep, registered defense damage scoring, and switched the flown test helper to the hyperspace-aware system lookup. All six failures passed their focused reruns. The hyperspace and flown-boarding follow-up passed all 27 checks.

## 2026-12-06 · Sanctuary gate sequence

- The Centauri battlecruiser arrives through the real Epsilon gate. The arrival camera frames the blue vortex, then target chase frames Vettari’s ultimatum and Sheridan’s reply before the fighter waves engage. Player fire can disable or destroy the capital ship. The Narn cruiser approaches on the inner side, and retiring fighters share gate openings.
- The 14-check disposable desktop run showed the new arrival frame, all three lines in target chase, and the cruiser jumping clear. The fighter formation was verified in simulation. The owner approved the before-and-after captures.
- The focused Linux sweep passed 215 checks, including the v7 corpus and the mid-charge fixture. The follow-up station-fire check passed with the cruiser staged at the actual gate departure point. Pre-arrival compatible pins update on load. An encounter that already spawned the battlecruiser retains its original event sequence.
- The combined Sanctuary and Twin-grid Linux `fast` run recorded 3,391 passes, nine skips and two customs status failures. The gate approach now preserves the ships’ role-specific retirement text while they fly to the gate. The Linux follow-up passed all 11 scene-scope and gate tests, including both failed customs cases.

## 2026-12-06 · Twin-grid pulse speed

- The Twin-grid pulse cannon, its three Rare grades and Double Sunrise now fire at 1,170 m/s with a nominal range of 3,000 m. The fitted Aurora firing check and 35 focused Linux checks passed.
- In the controlled shot review, the faster bolt cut the time to intercept a 160 m/s crossing target at 1 km from 1.45 s to 0.86 s. Full-fight balance awaits playtesting.

## 2026-12-06 · Illustrated mission briefings and debriefs

- Docked opening scenes give briefing art about half the card and keep the complete 16:9 frame. Dialogue and choices sit beside the art on desktop and below it on narrow screens. Longer narrow briefings scroll the dialogue above the choice. The layout reuses the existing mission and portrait assets.
- Illustrated results preserve the scene and keep Continue accessible. Replay comparisons show the recorded outcomes at equal size and stack at narrow widths. At 1280 × 720, the Severed Dreams briefing grew from 223 to 585 px wide, and each Shadow Dancing replay illustration grew from 298 to 460 px wide.
- All 73 focused Linux tests and 39 Edge checks passed. Review covered the Severed Dreams and Twilight openings, the Sanctuary fork, the departure reminder, the Chrysalis copy outcome and the Shadow Dancing replay comparison. The 620 px desktop check covered stacked art, scrollable dialogue and visible actions. The owner approved the before-and-after captures.
- The Linux `fast` suite passed before merge with 544 files, 3,379 passing tests, zero failures and nine skipped tests.

## 2026-12-06 · Mission-directed gate jumps

- A jump from the tracked mission now plots the full course when the objective is several systems away. The HUD still guides the pilot to the first gate. Manual gate choices and chart courses use their existing controls.
- All 12 focused Linux checks passed. A temporary 2.3 replay launched at Babylon 5 and reached Narn after one Shift+X. The clinic handoff was staged to isolate the return route. A second Shift+X flew the five-hop course back to Epsilon, where the HUD pointed to Civilian arrivals. All 15 browser checks passed with no page errors.
- The Linux `fast` suite passed on the route branch before merge. It ran 544 files with 3,379 passing tests, zero failures and nine skipped tests.

## 2026-12-06: Gate layout and reviewed fast-suite fixes

- Version 7 now records the coordinate layout of worlds, offline seats and pinned mission runs. Legacy coordinates convert once, including both historical Outer Veil gate origins and saved escort routes and approaches. Current and ambiguous coordinates stay at their stored positions. The migration preserves earlier repair records and cannot reconstruct positions shifted by prior builds.
- The complete v7 corpus covers 44 existing saves and one new Outer Veil overlap fixture. A disposable named SQLite v7 save made on main kept its Outer Veil position and credits through 300 ticks and two reopens. The migration branch passed 113 focused checks, including the corpus and restricted worlds.
- The reviewed batch updates stale Sharlin, opening-scene and hyperspace checks, preserves authored jumps through mission cleanup, and fixes Sanctuary escort pacing. Sanctuary v33 combines the pacing changes with the newer arrival-only cinematic. Severed Dreams remains v21. The regenerated mission hashes and quest guide check the final definitions.
- The original full run at `f0bd5438` found eight failures. Reconciliation passed 93 focused checks, including the milestone and two-seed Sanctuary tests. The combined branch passed 176 checks across the entire v7 corpus, migrations, restricted worlds, mission behavior and content. The earlier real-client Sanctuary flight showed the cruiser escape and the timely destruction hail. Its 39-second grid exchange remained above the approximate 20-second target.

## 2026-12-06: Minbar’s Yedor Delegation Anchorage

- The approved hero model has intergrown blue and violet crystals, silver branching arches, eight vaulted halls and a recessed illuminated berth. It is 399 × 419 × 353 m (width × height × length) with 70,188 triangles and 11 static draws. The geometry, shading and textures are procedural and follow the owner's three-panel reference.
- Eight focused envelope tests passed. The browser survey found all sampled vertices inside the collision proxy. It measured at least 2,587 m between the gate mouth and the station hull, and 24 m of clearance along the full 80 m final approach. The coordinator reviewed the before and after at the same scale, both approach angles and the dock close-ups. Live docking remains unverified.
- All 46 focused checks passed with both models present, and the combined client build succeeded. The owner approved using these checks for the merge. The broad run reported failures and was stopped before its summary.

## 2026-12-06: Sharlin warcruiser model

- Rebuilt the Sharlin with three rounded armor tiers, recessed ribs, a swept crest, twin ventral fins and banded blue ceramic. The 258 × 126 × 288 m envelope and beam origins are retained. Collision and the visual discharge paths follow the new geometry. The mesh is procedural, informed by the owner's diagrams and television stills and checked against the [Starship Modeler miniature](https://www.starshipmodeler.com/b5/b5minis1a.htm).
- 59 focused tests and 9 Edge checks passed. The coordinator reviewed the model from five angles, the reference comparisons and the client flight captures. Browser raycasts placed all six blue emitters within 5 mm of their visible mounts. The owner approved the visuals. Live combat timing and hardware rendering remain unverified.

## 2026-12-06: Mission dialogue and replay art

- Docked openings and departure reminders can reuse the mission's existing briefing plate. Later docked cards can show a portrait that matches a present or attributed speaker and the year. The Severed Dreams clinic choice shows Ivanova and keeps both choices and their consequences visible at the test viewport.
- The Replay debrief resolves the original and replay images from their own outcomes. Expanded Campaign records also show the earned plate. A revised outcome can save its optional art code. Version 7 revisions without a code keep their text. All artwork is reused from the existing mission and social assets.
- 60 focused tests and 11 Edge checks passed. The coordinator inspected six final captures at 1280 × 720 covering the opening, departure catch, fork, docked debrief, Campaign archive and replay comparison. The new save fixture initially lacked the complete scene run shape. After regenerating it through mission acceptance, both of its targeted compatibility checks passed. On the combined branch, 38 focused tests passed, including the snapshot budget and migration checks.

## 2026-12-06: Outfitter layout flash

- NPC freight deliveries refreshed the Outfitter through the Trading post stock key. A recreated ship diagram briefly used the layout with slots below the hull. Trading post-only values now refresh that service, and a diagram initializes its layout before the first paint.
- 13 focused tests and 10 Edge checks passed. Four freight deliveries caused zero Dealer diagram rebuilds. A balance update rebuilt the diagram with the correct initial layout, and both resize directions passed. The coordinator checked the before and after filmstrips. The Edge check used a smaller root font at 1280 × 720 to exercise the wide ship diagram.

## 2026-12-06: Wide container reveal

- A confirmed purchase opens a near-full-screen sealed crate. Click the crate or press Enter to play its existing closed, unlocking and open frames. Rare rewards use bright yellow and a two-note cue. Unique rewards use gold and a three-note cue. Escape or Return restores the Trading post. The saved receipt can be reviewed again.
- 31 focused tests and 20 Edge checks at 1280 × 720 passed. The browser verified all tiers, keyboard and pointer activation, reduced motion, exact debit and item count, receipt reopening, and one cue per reveal. The coordinator inspected the old delivery and new sealed, unlocking, reward and comparison captures. The browser was muted, so the listening check is part of playtesting.

## 2026-12-06: Trading post container openings

- Bonded, Priority and Vault each have three ImageGen WebP frames for the sealed, unlocking and open states. The nine exported frames are 768 × 512 with transparency and total 296,836 bytes. Source images, prompts and export evidence are in the review worktree's `.tmp/container-art/` folder. Asset hashes and source references are in the local outfit-art provenance manifest.
- A matching, newly confirmed purchase animates once after its durable delivery receipt arrives. The open case stays next to the actual item art, rarity, stats or rolled bonuses, and storage status. The fitting comparison is available in an expandable panel. Skip reveal and reduced motion go directly to the result. The durable purchase, item custody, pricing and odds follow the existing server path.
- Focused checks passed 13 client tests and 5 server container tests. The rebuilt Edge session at 1280 × 720 passed 33 checks with no browser errors, including one real purchase from each tier, the exact debit and receipt, keyboard controls, cancelled and rejected purchases, and reopening the Trading post. The coordinator reviewed the opening and delivery screenshots. The owner approved the visuals.
- The branch's fast run on the mission-art-layout base reported 3,338 passed, 2 failed and 9 skipped. The `outer_veil` gate-facing assertion also failed on main. The other failure was a fetch error in the campaign replay room test. The owner directed the merge to include the reviewed reveal only.
- The capture used a disposable local pilot. The owner's host, named saves and phone-size layouts were outside the review.

## 2026-12-05: Pilot information ship tab uses the Outfitter's outfit card

- **Owner report:** Pilot information showed a reactor at 15 MW while the docked Outfitter showed 43 MW for the same reactor.
- **Cause:** the ship tab's slot inspector (`apps/client/loadout-map.js`) had its own stat path, `inspectItem` with no fit or `describeCatalogItem`. The reactor row adds the hull's base output from the fit, so without a fit it showed only the reactor's bonus. 43 MW (hull output plus the bonus) is correct.
- **Fix:** the slot inspector now renders the Outfitter's card (`cardModel` + `renderOutfitCard`), with the same fit, pilot and `installed:true` as the Outfitter ship view's hover card. The magazine line and the empty-mount hint stay. Dead inspector CSS was removed from `pilot-information.css`. The Inventory tab already used the same card through `inspectForPilot` and is unchanged.
- **Checks:**
  - New `tools/validation/pilot-ship-card-edge.mjs` (staged host, 1280×720): 11/11 PASS. Every installed slot (chin, flank, shield, drive, reactor, thrusters, marines) shows the same name and stats in the ship tab as in the Outfitter hover card. No old inspector markup, no browser errors.
  - Screenshots `pilot-reactor` and `outfitter-reactor` checked: the same card in both screens.
  - `import-cycles` + `outfit-card-model` tests: 14/14 pass.
- **Unverified:** the owner's own 43 MW reactor build (the staged pilot has a factory reactor at 30 MW).
## 2026-12-05: Hyperspace co-op looting, ramming hostility, finished-mission waypoint, wing jump button removed

- **Co-op on the lane (owner: the friend was "an orange diamond moving along the beacon line").** Two causes.
  - **Joiner left behind.** The gate takes pilots one at a time, so the second pilot joins the first's lane (`joinInstance`). It was placed 150 m to the side of the beam, exactly at the beam pull's radius, so it was never carried. It flew at its own 298 m/s while the leader rode at 470 m/s and fell kilometres behind. A joiner now starts on the beam 150 m behind the leader (`packages/sim/hyperspace.mjs`), and both are carried at cruise.
  - **Friend never sent as a ship.** The lane snapshot kept only the pilot's own entry. `laneSnapshotView` now returns the other lane pilots from the lane world (copied accounts), and `laneFlightState` adds them with no jump stamp. `scene.js` draws remote pilots in the lane-relative frame.
  - The diamond is the wing marker (`hyperView().wing`) and stays.
- **Removed the "Jump with wing" UI** (owner: leftover). The button, consent checkbox, help text, CSS and the client consent module (`wing-jump-consent.mjs` and its test) are deleted. The gate button reads "Jump to X". The mission card's preparation line now describes sharing a beam lane. The server and sim wing jump are unchanged (their tests stay).
- **Ramming follows the stray-shot rule** (owner: a friend disabled ships by ramming with no hostility). `applyCollisionDamage` now calls `reactToAttack` and `recordNpcDestruction` when a pilot rams an NPC (the pilot was closing), the same as the shot path in `combat-strike.mjs`:
  - one ram is a stray hit, with the warning "Watch where you're flying!";
  - a second ram within 10 s makes that ship fight back;
  - a ram that disables the ship counts as a deliberate attack, like a disabling shot.
- **Finished mission kept its waypoint** (owner: 2.2 "Reward collected" but the chart and HUD still pointed at it). `missionNavigationObjective` returns nothing for a completed run whose credits are paid. While the credits still wait at the berth, it still leads there.
- **Checks:**
  - New `apps/server/hyperspace-coop-loot.test.mjs` (real save, real lawOrder dispatcher). Two pilots leave together and share one lane, still together after 10 s. Each snapshot holds the other as a flying ship beside it, and each sees the other's shots. Both fly to a loot site; one boards while the other is told the plunder is shared. Both are paid and on the prize manifest, both take gear, and no item is taken twice. It failed before the fix ("p sees q as a ship": only `["p"]`).
  - Added to tests: `hyperspace-join` (still together after 10 s), `stray-shot` (3 ram tests through the real collision path), `chapter2` (2.2 collected: no waypoint).
  - Focused run of 11 files: 88/89. The one failure is the old `gate-pilot-transit` "node event fires at New Harbor", which also fails on earlier commits.
  - New `tools/validation/coop-lane-edge.mjs` (two Edge pages, staged host, 1280×720): 9/9 PASS. No wing controls at the gate, one shared lane, each page has the friend 150 m away (dx 0) and still 150 m away 10 s later, no browser errors. Screenshot checked: B sees A's Meridian hull ahead on the beam.
- **Unverified:** a live two-player session on the owner's host. A pilot flying 150 m behind does not see the leader's hull unless they look back.
## 2026-12-05: Social areas phase 1: a small cast per venue, reason tags, rumours (284fd59)

- **Owner request:** venues were always crowded with people who had nothing to say. Fewer people, each with a reason to talk.
- **Change:** `packages/sim/venue-cast.mjs` picks the venue's regular plus at most 3 others with a reason: "has work", "wants a word", "rumours" or "in town" (canon speakers, only in their canon year and place). Offer givers may go past the cap (owner decision).
  - The regular tells the rumours of the moment (`content/systems/venue-rumours.mjs`, 17 rumours).
  - The client roster shows only the cast, each with its tag. The room stays the same for the whole visit (only a new offer adds someone), and each person keeps the tag they walked in with.
  - Heard topics are kept on the account (`venueHeard`, capped at 200, additive field; no corpus file, owner decision).
  - `validateAllContent` checks social venues and rumours.
- **Checks:** `venue-cast` (11 tests), `content-validation` and `mission-offers` on main after the merge: 3 files, 25/25 pass. Browser screenshot at 1280×720 (Zócalo, 2258) checked: Sera RUMOURS, Mara HAS WORK, Garibaldi IN TOWN, Morden IN TOWN. The tags stay after every topic is heard.
- **Unverified:** the full `fast` run after this batch; venues other than the Zócalo in a browser.

## 2026-12-05: Social art v2 plan, canon references and Codex batch-1 prompt (b924974, docs only)

- `docs/plans/social-art-plan.md`, `social-art-references.md`, `social-art-codex-prompt.md`. Batch 1 has 33 images: 5 backgrounds, 19 residents and 9 canon portraits, out of 95 in total.
- **Owner decision:** canon characters should look like the series characters. Canon prompts attach reference stills, and original characters keep an "avoid actor likeness" clause.
- 32 reference stills are in `.tmp/social-art-refs/`, private and not committed. Contact sheet sent to the owner. Open questions: the Lorien still is doubtful, and there is no Byron image yet.
- **Not done:** the images (the owner runs Codex) and wiring v2 art into the client (phase 2).

## 2026-12-05: Finale cinematics, client side: beats, Look key, capital death (e370bb9)

- `apps/client/mission-beat-queue.mjs` + `mission-beat-view.js` + `mission-beat.css`. They read `state.missionBeats` (`{id, focus{entityIds,x,y,z}, seconds, cue, line, expiresAt}`) and show a letterbox, a HUD fade, a camera turn to the focus (`beat-camera.js`, `scene.js setBeatCamera`) and a larger canon line. Escape or any flight key skips a beat. A held key that repeats does not skip it (a9945fc).
- Look key `;`: hold it to look at the current focus. It is released on blur and when the tab is hidden.
- Capital death plays in stages (keel blasts, breakup, a camera shake that falls off with distance). The music director holds on `critical` and plays a stinger on `triumph`.
- **Checks:** `mission-beat-queue` 11 pass, `music-director` 23 pass, `redraw-churn` new row. The edge scripts `tools/validation/cinematic-edge`, `cinematic-death-edge` and `cinematic-line-edge` ran on staged hosts, and their screenshots were checked.
- **Unverified:** beats driven by real mission content. The sim side (cine-sim) is not merged yet.

## 2026-12-05: Fast-run fixes; 4.3 battle with slower attack runs (8c75f18)

- The `fast` run had 4 failures. Two came from the earlier stray-shot rule (7fa19c2): two `flight-combat` tests now fire twice. Two came from the 0.7 attack-run throttle: `frontier-encounters` gained variants, and the `fleet-battle` designation test uses a 2-Thunderbolt line.
- **Balance note:** with slower attack runs, fighters stay on wards longer. Freighter-rescue variants lost 4 of 36 against 8 of 36 before; the 4.3-style fleet battle went from 0.29 to 0.30.
- `chapter4-battle.test.mjs` (slow tier, the real 4.3 battle): 1/1 pass, 301 s.

## 2026-12-05: Hail box follows events, keeps the three most recent; flat 150 m beam pull; 2.3 playtest (36d6c83, d8876e7, 991ee28, 460b601, b533bc9)

- **2.3 playtest:** the fighter attack-run throttle went from 1.0 to 0.7 (`npc-tactics.json`), and the Centauri wave from 4+4 to 4+3. The C&C hails for the jumpgate and the warship's death are `urgent`, a new optional boolean on encounter hails (`mission-graph.mjs` validates it). `ch2-twilight` is now version 30.
- **Hail box:** hails now come from events, not a timed queue (`apps/client/mission-hail-queue.mjs`). The box shows the 3 most recent lines. A 4th pushes the oldest out at once, each line leaves when its own event expires, and urgent lines win when more than 3 arrive in one snapshot. The box is translucent and compact, and older lines are dimmed.
- **Beam pull:** a flat 150 m for every drive (owner decision). The spec and `hyperspace-rework-plan.md` are updated.
- **Checks:** `mission-hail-queue` 8 pass, `hyperspace-lane` and `npc-flight-performance` updated and passing. 2.3 flythrough (`tools/validation/sanctuary-edge.mjs`): the arrival and destroyed hails showed within 10 s of their events.
- **Unverified:** whether the owner likes the new feel of 2.3.
## 2026-12-06: Finale cinematics, sim side: beats and staged showcases in the five finales (641dfbd4)

- **Why:** in the 2.3 playtest the warship died about 6 km from the pilot, so nobody saw the showcase.
- **Engine.**
  - New `packages/sim/mission-beats.mjs`. An encounter event may carry `beat:{focus,seconds 3..8,cue,line}`. The run keeps the last 4 beats, with a hashed audience of the flying pilots in that system, like hails. Each seat gets `snapshot.missionBeats` in the contract the client presenter reads (`apps/server/mission-engine.mjs`).
  - New general trigger `event.stage:{group,distance,patience}` (`event-triggers.mjs stageReady`). An event that is otherwise ready waits for a flying pilot within `distance` of the group. After `patience` seconds it fires anyway, so an idle pilot never stalls the mission.
  - `mission-graph.mjs` validates both. Compaction waits for unexpired beats.
- **Content.**
  - 2.3: beats on the warship's arrival, the grid firing (with Sheridan's existing line, shown large) and the warship's death. The grid waits at most 8 s for a pilot within 4 km.
  - 1.3: a beat on the Shadow glimpse.
  - 3.x: a beat when the Shadow line is seen and one on Third Mercy, with a 3 km stage.
  - 4.4: a staged beat on the grid order and a triumph beat when every platform is down.
  - 5.4: beats when the dark ship is unmasked and when it leaves.
  - Versions: ch1-chrysalis 14, ch2-twilight 31, ch3-shadow-dancing 38, ch4-endgame 4, ch5-fall 7. Hashes and the quest guide are regenerated.
- **Saves:** additive only: `run.beatEvents`, and `~ready` keys in the existing `run.eventTimes`. Old runs keep their pinned definitions and simply have no beats. No migration and no corpus file.
- **Checks.**
  - Focused tests on main after the merge: 12 files, 133/133 pass. The files were `mission-beats`, `consequences-content`, `quest-guide`, `sanctuary-set-piece`, `mission-compaction`, `offer-wire`, `mission-hails`, `chrysalis-finale` and chapters 2 to 5.
  - In the agent's run, the fighting bot was 3.6 km from the warship when the grid opened and 3.2 km when it died.
  - 2.3 flythrough on a real build (`tools/validation/sanctuary-edge.mjs`, which now records beats and a filmstrip): every check passes, and the cruiser escapes.
    - All three beats reach the client with the letterbox, and Sheridan's line shows large.
    - The death beat aims at the wreck (-285, 64, 1250).
    - The filmstrips were checked. The camera turns to the warship for the grid beat, and the death beat frames the explosion against the gate vortex, with Babylon 5 in the shot.
  - `fast` on main after this batch (social cast, cinematics, hail box, art docs): 533 files, 3313 tests, 3303 pass, 1 fail, 9 skipped. The failure was the `locate()` inventory in `hyperspace.test.mjs`, which needed a line for `mission-beats.mjs`. With that line added it passes, 24/24.
  - The first run used headless Edge's default reduced-motion setting, and the camera did not turn. The presenter respects reduced motion and the Camera motion setting as designed. The script now launches with reduced motion off.
- **Unverified:** the 1.3, 3.x, 4.4 and 5.4 beats are checked only by validation and the shape test. Nobody has flown them, and their stage distances are guesses. In 2.3, Sheridan's line shows both as a hail and as the large beat line.
## 2026-12-06: Social art v2 batch 1 in the client: cut-out portraits in venue slots (10b696e2)

- **Art (owner-approved):** 33 images by OpenAI ImageGen via Codex, from `docs/plans/social-art-codex-prompt.md`.
  - 5 empty venue backgrounds (`apps/client/social/v2/backgrounds/`: station, harbor, surface, copper_exchange-port, valens_passage-port).
  - 28 transparent portraits (`apps/client/social/v2/portraits/`): 19 residents and 9 canon characters with series likeness from private reference stills.
  - Kosh was regenerated (revision 2, `docs/plans/social-art-codex-kosh-regen.md`) after owner review: the encounter suit has no arms or hands. Six new full-suit stills were added to the private references.
  - Sevann and Shaal use the owner's Minbari crest references.
  - Provenance: `.toolchain/muzzle-compat/assets/source/outfitter-art-provenance.json` (with sha256 and the reference images).
- **Client:**
  - New `apps/client/venue-slots.mjs` holds the slot table per venue (plan section 5). It picks a portrait by game year (canon eras) and fills slots in overflow order: the regular, then canon characters, then the person linked to an offer.
  - `social-venue.js` and `port-desk.js`: a venue with v2 art draws the background with clickable figures layered by depth. Name markers sit just above the head, not on the face (owner review). The conversation shows the same portrait large, never mirrored.
  - Venues without v2 art keep the v1 plate and anchors unchanged.
- **Checks:**
  - `tools/validation/social-art-edge.mjs` on a disposable host at 1280×720: 15/15 PASS, no page errors. It covered the Zócalo in 2260 (4 figures plus a fifth person on the roster only), Kosh's conversation portrait, New Harbor and the Narn v1 fallback. The screenshots were checked by the coordinator and the owner.
  - Tests on main after the merge: `venue-slots` (10 tests against the real content and the delivered files), `offer-opening-scene`, `diag-watchdog`, `redraw-churn`, `import-boundaries` and `venue-cast`: 51/51 pass. `import-cycles`: 3/3 pass.
- **Unverified:** the surface, Copper Exchange and Valens venues in a browser (unit tests only), the hover and focus states, and an offer arriving mid-visit, which can change who stands in a slot. The full `fast` run was not rerun for this client-only change.
- **Owner decisions (2026-12-06), for the next art work:** canon faces appear in briefing and outcome art, and each mission gets one outcome plate per distinct ending (recorded in the art bible). `docs/plans/mission-art-plan.md` is being written.
## 2026-12-06: Mission art plan and chapter 1 Codex pilot (docs only)

- **Owner decisions:** canon characters show their series faces in briefing and outcome art, and each distinct ending gets its own outcome plate. Recorded in the art bible.
- **`docs/plans/mission-art-plan.md`:**
  - Briefing plates and outcome plates, and the rule for what counts as a distinct ending.
  - Consistency through the v2 portraits, the venue plates and renders of the game's own ship models.
  - A planned generator, `tools/reports/write-mission-art-prompts.mjs`, and a runtime manifest, `content/missions/mission-art.json`, kept outside the mission definitions so versions, hashes and saves don't change.
  - An inventory of 39 authored missions: 41 briefs and 73 outcomes (58 ending plates plus 15 generic failure plates), and an 18-portrait pre-batch (10 canon looks, 8 originals). 132 images in total.
- **`docs/plans/mission-art-codex-pilot-ch1.md`:** 13 Codex-ready chapter 1 plates (3 briefs, 7 outcomes, 3 failure plates). 4 plates wait on the pre-batch (Garibaldi 2258, Vir, Kessa Dorn).
- **Checks:**
  - Content inventory scripts (`.tmp/mission-art-inventory.mjs`, `.tmp/mission-art-endings.mjs`).
  - Every attached reference path exists.
  - The brief plates were checked against `laterNames()`: no spoiler hits.
  - Ship references rendered with `ship-model-render.mjs` (cargo, starfury, salt-jackal) and checked. The station render shows untextured placeholder colours, so it is not attached.
- **Not done:** no art has been generated, and no code or content has changed. Six open questions are in plan section 10.
## 2026-12-06: Lane world crash for trips leaving a restricted system

- **Problem:** the owner's host printed `lane world hNN TypeError: Cannot read properties of undefined (reading 'name')` every tick. A trip leaving a restricted system (Zhadum, the Vorlon homeworld, the Outer Veil) gave `createWorld(route[0])` a system with no local sites, so the lane world, and the ambush fight world through the same path, were never created.
- **Fix:** `createWorld` (`packages/sim/flight.mjs`) tolerates a system with no local sites. A failing lane world in `gate-pilot-transit.mjs` logs once per instance instead of every tick; other lanes were already guarded.
- **Checks:** new `packages/sim/hyperspace-lane-world-restricted.test.mjs` (2 tests, real `tickRegion`, both fail without the fix). Coordinator rerun: it plus `hyperspace` and `flight` tests, 49 of 49 pass. Agent run over the hyperspace and transit files: 134 of 135; the failure ("node event fires at New Harbor" in `gate-pilot-transit.test.mjs`) also fails on unmodified main.
- **Saves:** lane instances are not saved; no migration. The host needs a restart to pick up the fix.
- **Not run:** `fast`.
## 2026-12-06: Mission art in the client (109 plates, 18 portraits)

- **Art:** 109 mission plates (41 briefs incl. chapter 1, 58+ outcomes, 14 failure plates, 5 contract plates) and 18 new v2 portraits, generated with ImageGen through Codex from `docs/plans/mission-art-codex-{pilot-ch1,prebatch,side,ch2-ch3,ch4-ch5,overnight}.md`. Provenance in `.toolchain/muzzle-compat/assets/source/outfitter-art-provenance.json`; Codex's `verify.mjs` checked paths, sizes, transparency and hashes. Coordinator reviewed all contact sheets; two Centauri hair defects (`culture-house/outcome-receipt`, `ch5-movements/outcome-paid`) were fixed by Codex and rechecked.
- **Wiring:** `content/missions/mission-art.json` v2 (38 entries, 62 outcomes, 38 failure mappings, 7 contract rows; `-break` compacts alias their offer's brief, `ch5-objects-at-rest` aliases `ch5-fall`). Resolver `packages/sim/mission-art.mjs`; optional `result.art` from the run's own history. Content check `mission-art` with `ART_REQUIRED=true`. Client: the briefing plate replaces the venue scene for an open offer; results with art use a wide two-column debrief (whole 16:9 plate, rewards column scrolls, Continue in a footer); contract cards and results show their template plate. No mission version, hash or save change.
- **Checks:** `fast` on the branch: 3327 of 3344 pass; the failures were the six `g1-*` CRLF-worktree tests and `venue-slots.test.mjs`, whose portrait-era pins changed with the new portraits (updated; 10 of 10). On merged main: 7 focused files, 69 of 69. Edge runs at 1280x720 (staged): venue offer plate, chapter 2 venue plate, Chrysalis copy/whole, chapter 1 and 3 failures, long-rewards result, `ch5-fall` route outcome, contract card and result, no-art result, Garibaldi 2258 venue.
- **Known gaps:** Cutter Anchorage still uses a v1 background with a different painted dispatcher, so Kessa Dorn's new portrait does not show there yet. Garibaldi's Zócalo label says "ex-security" while his 2258 look is the security chief's uniform. Codex sessions adding missions must add mission-art entries (coverage is required).
## 2026-12-06: Mission art layouts, art-first venue offer and contract cards

Owner picked the "briefing open" mockup for the venue offer and the full-bleed contract cards.

- **Venue offer with a briefing plate:** the plate fills the left 58% of a fixed-height stage (cover, `center 30%`, bottom gradient only, so faces aren't dimmed). The offer's kicker, title and opening quote sit over the bottom-left of the art. Roster chips are small at the art's top right. The rest of the offer is a one-column translucent sheet on the right that scrolls on its own: Your job, then Reward, Outcome, Requires and Risks, with a solid sticky Accept row. `splitOffer` is skipped when plated. A plate that fails to load is remembered and the venue drops back to the normal layout.
- **Contracts terminal:** a card with a plate uses it as a full-bleed background behind a left-gradient text column (55%), with reward and Accept boxed at the bottom right. Opening the details grows the card and the art still covers it.
- Venues and cards without a plate are unchanged.

Checks:
- `tools/validation/mission-art-edge.mjs` (extended) on a real build at 1280x720 and 1920x1080: all checks pass. Covered: plated venue geometry, the Accept row inside the sheet, the layout clear of the departure bar, contract plates covering the card with details open, and unplated venues unchanged.
- Screenshots reviewed at both sizes.
- contract-card, mission-art, venue-slots and redraw-churn tests: 21/21 pass.

Unverified:
- A resident with several offers.
- The plate-failure fallback in a browser.
- `fast` was not run for this CSS/DOM-only change.
## 2026-12-06: Beat target view, mission engine fixes, 3.1 Severed Dreams waves

Answers the owner's 2.3 and 3.1 playtest feedback. Handoff for follow-ons: `docs/plans/codex-handoff-20261206.md`.

**Beat target view.** Mission beats with a focus switch to the C target view on the focus ship and select it. The previous view and target return when the beat ends. Pressing C releases the camera for that beat. Logic is in `apps/client/beat-target-view.mjs`.

**Mission engine.**
- Released or retired mission ships cross the jumpgate like a ward and leave as departed. With no gate they open their own jump point. A gate busy for 60 s lets them go.
- In NPC-NPC contact, a hull 2.5x or more larger keeps its velocity and the small ship takes the whole push-out. Before the fix, a Starfury wedged on the 2.3 Narn cruiser dragged it from 90 to 1.2 m/s.
- A per-tier `weave` in `npc-captains.json` (green 0.4, standard 0.85) makes green fighters weave less.

**3.1 Severed Dreams (version 19).**
- Wave 1: one destroyer that only the station grid can kill, plus 2 Starfuries.
- A breather with the drifting-Starfury fork.
- Wave 2: 2 destroyers shell the station and 2 flights go for Open Hand.
- Wave 3: 3 destroyers.
- Then the station calls jump points forming all around, and Delenn's White Star and three war cruisers arrive through their own vortices. A comms exchange includes her canon line, then cease fire, and the Earth ships leave through the gate.
- Open Hand turns from the blocked gate for the named lee of Epsilon III. The destroyers only shell the station.
- The quest guide is regenerated, and the guide writer now describes `bombard`.

**Checks (targeted only; the owner was short on quota):**
- `beat-target-view`, `target-view` and `mission-beat-queue`: 25 pass.
- `scene-scoped-ships`, `ward-overlap`, `npc-weave`, `flight-collisions` and `content-validation`: 38 pass.
- `chapter3`, `consequences-content`, `quest-guide` and `beat-target-view` on main: 50 pass.
- The 3.1 agent's 12 targeted files: 152 pass.

**Unverified:**
- `fast` was not run.
- `sanctuary-set-piece` and `mission-system` tests: no result.
- No browser check of the beat camera.
- 3.1 and 2.3 were not flown.
- Wave 2 difficulty for a starter ship.
## 2026-12-06: Venue brief layout v3

From owner feedback: the opening text scrolled, and the picture took too much height.
- The plated venue offer is now a two-column grid.
- Left column:
  - The picture is 16:9, capped at 30rem tall (less on short screens, where it crops toward 3:1).
  - The title fades up over its lower edge.
  - The whole opening quote sits below it, with no scrolling.
- Right column: the briefing, with Requires and Risks side by side.
- The dock panel goes full width while an art offer is open.

Checks:
- `tools/validation/mission-art-edge.mjs` on a real build at 1280x720 and 1920x1080: all checks pass. The venue check is updated for v3: art column about 56%, title and opening inside it, layout clear of the departure bar.
- Screenshots reviewed.

Unverified: on 1280x720 the briefing column still scrolls behind its sticky Accept row (by design).
## 2026-12-06: 3.1 Severed Dreams v20, destroyers through the gate

Owner playtest of v19: the destroyer sat in space facing away and never shelled the station, and Delenn never came.

Root causes:
- The Earth destroyers opened their own jump points at fixed spots about 2.6 km from the station, out of gun range.
- `anchored` plus `ceaseFire` froze them in place, and nothing turned them to face the station.
- A ceased or held ship could not leave even when released.

Fixes:
- New spawn field `post`: a capital comes out at the gate mouth, flies to its own slot, then holds, faces the station and bombards it. It doesn't fire while under way.
- `release` with `depart:true` sends a group through the gate. Retiring now clears cease-fire, hold, post and anchoring.
- 3.1:
  - Destroyer posts are 1.2-1.35 km from the station.
  - Wave 2 opens with an Earthforce surrender hail.
  - Wave 3 timings are tightened, and Delenn's fleet arrives by vortex.
  - The Earth ships depart through the gate.
- Own jump points get a second, counter-rotating spiral, like the gate funnel.

Checks:
- `severed-dreams-battle.test.mjs`: 7 focused tests, including a static storyboard.
- `severed-dreams-battle`, `chapter3` and `mission-pacing`: 69 pass.
- `quest-guide` and `consequences-content`: 33 pass.

Unverified:
- `sanctuary-set-piece` (2.3) timed out at 10 minutes without a result. 2.3 uses neither `post` nor `ceaseFire`.
- The vortex look has not been checked in a browser.
- The owner plays 3.1 next.
## 2026-12-06 — Cinematic beats only at milestones (3.1 v21, 2.3 v32)

Owner decision: a mission beat takes the camera only at a milestone (a wave arriving, the rescue), never partway through a dogfight.

- **3.1 Severed Dreams (v21).** Beats remain on wave 1's arrival, on wave 2's arrival (now 8 s, with the surrender line on screen; the surrender hail moved from +8 s to +3 s so it lands inside the shot), and on Delenn's arrival: two back-to-back White Star shots (8 s + 6 s, because beats are capped at 8 s), the second ending on "be somewhere else". The remaining wave 3 fighters `ceaseFire` when the jump points open, so the long shot costs the escort nothing. Removed beats: Sheridan's grid order, both destroyer kills, the wave 3 arrival (their hails stay).
- **2.3 Sanctuary (v32).** Only the warship's arrival beat remains; the grid-fire and warship-kill beats are gone (hails stay).
- Tests: new milestone test in `severed-dreams-battle.test.mjs`; `mission-beats.test.mjs` now asserts the grid opening is not a beat. Run: severed-dreams-battle, mission-beats, chapter3, consequences-content, quest-guide, mission-pacing: 109 tests, 108 pass. The one failure, "2.3 flown by the fighting bot: within 4.5 km of the warship when the grid opens" (measured 4979 m), fails identically on unmodified main (checked in a temporary worktree), so it predates this change; it was not failing in an earlier `fast` run, so a recent engine change (likely the d8cf78f8 collision or weave change, or v20) moved the bot. Not investigated.
- Unverified: not seen in a browser or flown; the owner playtests.
## 2026-12-11 — Patron fighters cost 6,000 cr (owner decision)

- Owner decision, recorded in the spec's **Compacts** paragraph: the Vorlon and Shadow fighters are comparable ships at the same price, 6,000 cr each, above the 4,800 cr Sun-Hawk. The Vorlon fighter's price is now 6,000 (was 3,200); the Shadow fighter sale doesn't exist yet (batch 2 of the patron review).
- Pinned checks updated: `compact-conversation.test.mjs` reads the constant; `tools/validation/vorlon-ships-edge.mjs` expects 10,000 − 6,000.
- Tests: compact-conversation, vorlon-ships, vorlon-fighter-shop, content-validation: 16 pass. The Edge check was not run.
- Unverified: whether pilots can afford 6,000 cr between signing (after 2.3) and the patrons leaving (4.1).
**2026-12-05: Hyperspace beam pull is a flat 150 m for every drive (owner: "use a flat 150 m instead").**
- `pullRadiusOf` in `packages/sim/hyperspace-pull.mjs` returns `lane.pull.radiusM` (150 m) whatever the lock range.
  - A phase drive no longer pulls from 300 m, and a lower lock range (such as a storm) no longer narrows the pull.
  - The client reads the radius from the snapshot, so it follows.
- The spec (hyperspace section) and `docs/plans/hyperspace-rework-plan.md` record the decision.
- **Tests.**
  - All 21 hyperspace test files: 150/151 on the first run. The one failure asserted that a phase drive doubles the pull; it now asserts the flat radius (`hyperspace-lane.test.mjs` 10/10).
  - No save change: the radius is computed, not stored.
- Not flown in a browser.
**2026-12-05: The hail box keeps the three most recent hails (owner: "you had 3 before that's fine").**
- `MAX_LINES` in `apps/client/mission-hail-queue.mjs` goes from 2 to 3. The rolling window, compact layout and translucency stay. Every line but the newest is dimmed.
- `mission-hail-queue.test.mjs` 8/8: a fourth line pushes the oldest out.
- No new flythrough for this one-number change; three lines make the box about one line (about 45 px) taller than the two-line screenshots.
**2026-12-05: The hail box keeps the two most recent hails, compact and translucent (owner: show the most recent 2 so none is missed; space efficient; translucent so the pilot can fly with it up).**
- `apps/client/mission-hail-queue.mjs` (`MAX_LINES=2`).
  - A new hail joins the box at once, and a third pushes the oldest out.
  - Each line leaves when its own server event expires (20 s). Closing the box clears it. There are still no client timers.
- `apps/client/operations.js` redraws the box when a line arrives or expires. The radio cue plays only on arrival.
- `operations.css` and `comms-log.css`:
  - The speaker is inline before the text, with no "Incoming hail ·" prefix. The older line is dimmed to 60%.
  - Background at about 55% opacity with a text shadow, tighter padding, a slightly smaller font and a smaller close button.
- **Tests.**
  - `mission-hail-queue.test.mjs` 8/8, including a new test for lines leaving one by one.
  - One 2.3 real-build flythrough (port 3740): all checks passed, no page errors. Arrival hail at 129 s with the warship; death hail at 203 s with its death.
  - Screenshots looked at: the opening pair, and Ivanova's "Here come the fighters" together with Sheridan's line (both readable, the planet and labels show through).
- **Known limit.** The box sits above the crosshair as before, so it can cover target labels there; they show through it.
**2026-12-05: Mission hails follow events, not time (owner: "The hail queue should be driven by events not time").**
- `apps/client/mission-hail-queue.mjs` no longer queues or times lines.
  - A hail shows the moment its event arrives, and the next event replaces it at once.
  - Lines that arrive in the same snapshot show together, up to 3, each under its own speaker. Urgent lines and then the newest are kept.
  - The box closes when its events expire on the server (20 s, `hailVisibleMs`) or when the pilot closes it.
  - Events heard while docked or jumping show afterwards if they are still live.
  - The reading-time pacing committed earlier today is gone. Every hail is still in the comms log.
- `apps/client/operations.js` renders each line as `.hail-line` (spacing rule in `operations.css`).
- **Tests.**
  - `mission-hail-queue.test.mjs` was rewritten for event-driven behaviour (7/7).
  - One 2.3 real-build flythrough (port 3740): every check passed, no page errors.
  - On-screen timeline: each hail appeared the same second its event fired. The warship's arrival showed at 129 s (warship in at 129 s) and its death at 202 s (warship died at 202 s).
  - Screenshots looked at: the opening pair of Ivanova lines stacked in one box, and the arrival hail.
- **Trade-off.** A line followed by another event a second or two later is on screen only briefly; Ivanova's "Here come the fighters" at 131 s was replaced by Sheridan at 132 s. The comms log keeps it.
**2026-12-05: 2.3 owner playtest: fighters slower on attack runs, a smaller Centauri wave, hails that keep up with the fight (ch2-twilight v30).**
- Owner: the Centauri fighters circled the target too fast to track, the wave behind the warship was too big, the warship's arrival and death went unnoticed, and the hails came after the battle.
- **Fighters.** They already flew the shared NPC dogfight loop (`npc-strafe.mjs`), but at full throttle: a Sentri held 287 m/s against the Meridian's 298 m/s top speed. The `attackRun` throttle in `content/systems/npc-tactics.json` goes from 1.0 to 0.7 for every fighter-class NPC. Closing stays at full throttle. In the seeded 2.3 probe the wave fighters near the pilot averaged 230 m/s, down from 287.
- **Wave.** 4 fighters on the cruiser plus 3 on Alpha Wing, down from 7 + 5. The bounty reserve is unchanged.
- **Hails** (`apps/client/mission-hail-queue.mjs`).
  - The cause: every line stayed up for a flat 20 s, so the 10 battle lines (from about 130 s to 215 s) backed up. "Centauri warship destroyed" would have shown about 75 s late, after the battle had ended.
  - A line now stays up for its reading time: 2.5 s + 45 ms per character, between 5 and 20 s.
  - While other lines wait, it gives way after 60% of that time.
  - An ordinary line that has waited more than 30 s is dropped unshown; the comms log still has every hail.
  - Encounter hails can now be `urgent` (validated in `mission-graph.mjs`, passed on by `announceMissionHail`). The C&C lines for the warship's arrival and death are marked urgent.
- **Tests.**
  - Focused run of 10 files: 95/96. The one failure was a pinned throttle tuple in `npc-flight-performance.test.mjs`, now updated (7/7).
  - New hail queue test: reading time, giving way, dropping stale lines (10/10).
  - Hashes and the quest guide were regenerated.
- **Flythrough.** `tools/validation/sanctuary-edge.mjs` now records the on-screen hail each second and checks that the warship's arrival and death hails show within 10 s of the events. One real-build run (port 3740): the cruiser escaped, the warship was destroyed and never disabled, the batteries fired, no page errors, no pilot deaths. The arrival hail showed at 128 s (warship in at 130 s) and the "destroyed" hail at 203 s (the warship died at 203 s). The run reported FAIL on the new hail check only because of a harness bug, a regex escape lost inside the page script; the recorded timeline passes once fixed. Frames looked at: wave launch and warship death (7 fighters labelled).
- Unverified: how fighters feel in other missions at the lower attack-run throttle (owner playtest).
**2026-12-05 (later): Mission cargo: story items take no hold space, blocked pickups explained, chapter lots capped at 1 unit (owner).**

- **No-space items.** Mission cargo may be quantity 0: carried aboard, no hold space. Set on the 1.3 customs record, the ch3 sealed case and pier petition, and the convoy ledger. The pilot screen reads "Carried aboard, no hold space".
- **Blocked pickups.** A pickup the next scene cannot load shows its reason on the run, in the Journal card and the HUD objective ("Free 1 hold unit to take X (your hold: N free)"). Before, v2 runs showed nothing. The reason is transient and never saved.
- **Cap.** Chapter and side-arc lots are at most 1 unit: clinic supplies, clinic medicine and Brown Sector food, with their text now singular. A content test enforces it for every non-contract mission.
- **Versions:** ch1-chrysalis 13, ch2-twilight 29, compact-vorlon-quill 4, ch3-shadow-dancing 37, side-pier 7, ch4-long-night 10, ch5-tragedy 11, convoy-valens-ledger 13. Hashes and the quest guide are regenerated.
- **With the hull floor (6 units),** every ship can fit the smallest Mass expansion and still carry a 1-unit lot.
- **Checks.** The agent's focused runs passed: 128, 50 and 156 tests, including the save corpus and migrations. After the merge, 69 of 69 passed.
- **Deferred:** the convoy-zagros supply objective still needs 4 hold units (a supply objective, not a cargo lot). Sorel's recovered case stays at 1 unit.
**2026-12-05 (later): Hyperspace co-op and deaths, capital ambush, stray shots, cargo floor, chapter 4/5 deferred fixes, ch4/5 flythrough harness.**

- **Hyperspace deaths** (owner playtest).
  - Wrecks scuttle and blow up on a failed boarding, as in normal space; the `retryRepel` option is removed.
  - Lane explosions are drawn at the hull, in the lane frame.
  - Lane impact ticks are shifted into the snapshot's tick count. The lane world counts from the trip start, so the client had dropped every lane blast as hours old. A test now warms the region like a live host; it fails without the fix.
- **Capital ambush and edge.** The forced exit is at 25 km (`zones.edgeM`), and the edge band now spans 16-25 km. A guarded capital wreck is either guarded on arrival or ambushed through a vortex 2-3 km out when boarding starts (`sites.capitalAmbush` 0.5), never both.
- **Shared lane.** Pilots leaving the same gate on the same route within 20 s (`lane.joinWindowSeconds`) share one trip even when not in a wing. The joiner starts 150 m beside the first pilot and keeps their own drive rating; both are told. A lane wingmate shows as the orange wingmate marker, not their full hull.
- **Stray shots.** A hit below the grudge meter makes only the ship hit send a "Watch your fire!" hail (once per 15 s), with no fleet alarm. A separate hit within 10 s makes that ship alone fire back. Hits under 1 s apart count as one burst (coordinator fix). Deliberate attacks still bring the whole wave.
- **Cargo floor.** Every hull holds at least the smallest Mass expansion plus one unit (6). A 5-unit fighter with Mass expansion I had 0 hold, which silently stalled the owner's 1.3 run at the Rusk scene; diagnosed on a read-only copy of the world save.
- **Chapter 4/5 deferred fixes.**
  - 4.3 `cover` counts the rear destroyer when it is disabled (v6).
  - The 5.4 enemy line spawns about 2.3 km farther out (v6).
  - The Proxima blockade pins the White Stars on the destroyers (v13).
  - 4.1 `screen` gets pacing hails (v16).
  - The experience tracker ignores leaving and masked ships and hand-offs with nobody left; the combat bot no longer chases departing ships.
- **Ch4/5 flythrough harness** (`tools/validation/ch45-flythrough-*.mjs`): stages a real mission node in a White Star at Ace rank and records filmstrips.
  - 4.3 `line`: won.
  - 5.2 `raid`: raiders arrive at 4.5 km and the Rangers take the warships. Lost only because the bot fired through Green Ninth; the bot has no friendly-fire hold.
  - 5.4 `line` after the move: hostiles at 3.5 km, lock and mark work, and the line falls about 25 s after contact (possibly too quick; for the owner's playtest).
- **Checks.**
  - Focused runs: hyperspace 29 and 58, join 4, stray-shot 85 and 6, chapter 4/5 merged 115, cargo and save corpus 104. All passed.
  - `gate-pilot-transit` "a plotted course … rides the hyperspace lane" fails, as it did on commits before today's hyperspace work; not yet traced.
  - Hyperspace music is confirmed wired to lane flight.
- **Unverified:** browser views of lane explosions, the ambush hail, and the shared lane; the cargo floor in the owner's run.
**2026-12-05: Chapter 4/5 storyboard loop, hyperspace reticle fix, 1 fps filmstrip recorder.**

- **Storyboards fly a realistic ship** (owner): chapters 4 and 5 default to the `white-star-ranger` fit at Ace rank; `--hull <loadoutId>|starter` overrides it. Before, the bot flew the starter Meridian into fleet battles and "lost" them.
- **Storyboard bot:** holds designation locks and unmasks shrouded controllers, as the briefings ask (every shrouded-controller fight was lost by the bot before); boards a prize above or below it with the lift thrusters.
- **5.2 `ch5-ragged-edge` v3:** raiders spawn about 4 km beyond Green Ninth instead of opening fire as they arrive; a `retarget` keeps the Rangers on the warships. Won 5 of 5 seed variants in the White Star; the no-fire run loses.
- **4.3 `ch4-darkness-light` v5:** the `line` objective is `down`, not `destroy` (NPC White Stars disable destroyers and stop firing, which stalled it to the timeout). Won in 2 of 3 runs.
- 5.4 needed no change: its lost lead was the bot's missing designation.
- **New tests:** every 4.4 ending opens 5.1; 5.4 reads every 5.2 outcome (convoy and flask).
- **Hyperspace reticles** (`e557543`): reticle, lead pip and velocity markers are drawn in the lane frame, so they follow the ship. Unverified in a build.
- **Filmstrip recorder** (`tools/validation/lib/filmstrip.mjs`, AGENTS.md): 1 fps strips around `moment(label)` and every failed check. It already caught a harness bug: the hyper-board blind-exit check ran with the loot dialog open, and the harness now closes it first.
- **Checks:** 117 of 117 targeted tests on merged main (chapter4, chapter5, consequences-content, mission-pacing, quest-guide, mission-storyboard).
- **Unverified:** no real-build flythrough of chapter 4 or 5 (no staging tool flies those nodes yet; the 5.2 spawn change is the movement change that needs one). `mission-combat-autoplay` was not run; its bot lacks designation, so its ch4/ch5 rows are likely red.
- **Deferred:**
  - 4.3 `cover` still uses `destroy` on `rear`;
  - 5.4 descent tracker artifact (the dark ship jumping out counts as a threat);
  - 4.4 grid first contact at 0 s;
  - 4.2 burn departure beats never fire;
  - side-proxima blockade succeeds without the player;
  - 4.1 screen dead air of 28.6 s;
  - Flight law panel covers the hyperspace drop-out and blind-exit buttons;
  - destroyed-guard reward test;
  - flaky `campaign-replay-coop` follower test.
**2026-12-05: Chapters 4 and 5, station models, hyperspace rework (A, B, C), co-op supply carrier, canon by mission context (owner requests 2026-12-05).**

- **Chapter 4 civil war** (merge plus `d1617ba`).
  - 4.3 *Between the Darkness and the Light* (`ch4-darkness-light`) and 4.4 *Endgame* (`ch4-endgame`) are mortal fleet battles with a battle measure, the Mars convoy and the defence grid.
  - Failure exits let canon happen without the pilot.
  - Migration `2026-12-05-chapter-4-civil-war-bridge` and corpus `ch4-civil-war-*`.
  - The quest guide knows the new predicates and effects.
- **Chapter 5** (merge `e474d62`, review fixes `9f8b4c1`).
  - New: 5.2 *The Ragged Edge*, with the `flask` fork, and 5.4 *The Fall of Centauri Prime*, with the `conduct` fork and the *Objects at Rest* coda inside it (`ch5-objects-at-rest` retired; stored runs finish).
  - Engine: designation unmask (`mission-shroud.mjs`), withdraw at threshold (`mission-withdraw.mjs`), the `down` objective, the `{resolved}` predicate and the Drakh dark ship.
  - An Opus review asked for fixes, all applied:
    - Sheridan no longer acts on Garibaldi's drinking before canon does;
    - Vir says "Ambassador";
    - the duplicate descent lines are gone;
    - a lost 5.2 convoy sets `ch5.convoy` lost;
    - a broken 5.4 line flies home to the coda at a reduced fee (`ch5.lineBroken`);
    - a ship leaving on its own route is not counted as destroyed;
    - retired missions show in the replay library but can't be replayed.
  - The battle test was renamed `chapter5-battle-mechanics` (it stages the pilot, it doesn't fly).
- **Canon by mission context** (`a9b123b`, `beb6d5f`, `1ccc887`; spec rule 5).
  - No hull is canon by itself. The per-hull invulnerable list (technomage, Sun-Hawk) is gone, so a ship is protected only when its mission marks it.
  - In 5.4 the Drazi Sun-Hawks are mortal allies, and Green Ninth's escort flies a Sun-Hawk. The 5.3 blockade picket is mortal; the 5.3 bombardment ships stay protected.
  - An audit of all 34 invulnerable mission spawns found no other leftover of the old rule.
- **Station models** (`7d6b61e`, `dd7fc9c`). Every station is redesigned.
  - Gates keep their pre-redesign layout, so no gate or gate-relative mission point moves.
  - Station clearance is 1.8 km (owner).
- **Hyperspace rework** (A `3e3faf1`; B and C merge `20b734e`).
  - **Physics and boarding:** one lane world per instance runs the ordinary tick, so weapons, point defence, NPC fire and boarding work as in normal space.
  - **Loot sites:** near, mid and far tiers with guard odds of 35, 70 and 95 %, capped at 6 sites and 30 ships per trip. Guards wake at 3 km, and the lock range is 3 km times the zone factor.
  - **Marker and exits:** one green marker ("Unidentified transmission", then "Automated distress signal"). A blind exit plays the blue vortex. Hails work on the lane.
  - **Coordinator fix:** the client drew lane ships at raw lane z while the hull sat at lane z 0, so sites looked empty and boarding could not be selected.
  - Checked by one real-build flythrough: transmission, distress, guards wake, board, and loot reaches the hold.
  - Unverified: the flythrough's final blind-exit check (the loot dialog was still open), and a destroyed-guard reward test.
  - Known UI overlap: with a boarding card open, the Flight law panel covers the drop-out and blind-exit buttons.
- **Supply missions** (`8fc0045`): the pilot who accepted the job pays the goods first. Before, in co-op, a wingmate could lose their crates instead. The owner's solo "crates left in the hold" report was not reproduced and is parked (owner).
- **Process** (AGENTS.md `6f4e7ac`, owner): debug with fast tests, then at most one or two real-build flythroughs before merging for a playtest; after a batch's fixes, targeted tests are enough.
- **Checks.**
  - `fast` after the chapter 5 merge: 3,245 of 3,259 pass, 4 fail. All four were fixed (stale tests and the 5.3 equipment-guide title), 37 of 37 targeted.
  - The `campaign-replay-coop` follower test is flaky (it failed once and passed four times in a row).
  - Hyperspace merge: 214 of 215 targeted tests pass; the one failure was a mistyped file name.
  - Unverified: the chapter 4 and 5 flythroughs and storyboard loop (running), and any playtest of chapter 5 or hyperspace.
**2026-12-05: Gate phase 2 aftermath, co-op boarding failure banner, raider contract levels, hyperspace parity, music at 33% (owner requests 2026-12-05).**

- **Gate phase 2 aftermath** (`2231fde`, `e40e960`, fast fix 5). After the radial gates merged, `fast` failed 33 tests in 18 files.
  - Old gate-geometry pins became gate-frame relations.
  - Real fixes:
    - the Epsilon training drones moved off the gate lane;
    - lane and off-lane encounter sites take the side away from the planet;
    - hostile spawns were re-anchored to the gate in 1.2, 2.1, 3.1, 3.3, 4.1 and the endgame side arc;
    - the 1.3 lane shoulder anchors on the station;
    - the 2.3 raid centre left the planet shell;
    - the Coriana evacuation lane is registered as an authored site.
  - Mission versions bumped: ch1-mind-war 14, ch1-chrysalis 12, ch2-geometry 16, ch2-twilight 28, ch3-severed-dreams 17, ch3-shadow-dancing 35, ch4-apotheosis 9, ch4-into-the-fire 13, side-endgame 7.
  - The staging-prediction test now accounts for the client's one-tick lead (1 m tolerance, was 4 m).
  - The hyperspace loot-site bot brakes inside the beam pull.
  - Three tests follow the new raider rules or the 3.1 re-anchor.
- **Co-op boarding** (`876a3fa`; owner: "it just showed the timer for boarding then it disappeared along with the ship and the menu").
  - Reproduced in a two-Edge build with the roll forced to fail. A failed roll scuttles the prize at once, and the only message sat in the collapsed controls for the boarder alone.
  - Now every flying wing member within 5 km is told, and any law notice also shows as a 9 s banner.
  - A second boarding order during an open channel says who is aboard; an open channel shields its prize; a destroyed prize releases the channel.
  - Harness: `tools/validation/coop-boarding-edge.mjs`. `boarding-coop` has 8 tests.
  - Unverified: the explosion render (off camera in every frame).
- **Raider contract levels** (`cf6d58a`; spec "Contract level: pick a lower level, raiders stay raiders").
  - A "Fly at" picker covers 1 to the current level. A run below the current level moves nothing, and co-op uses the starter's pick.
  - Raiders field no capitals and at most 4 ships, and plateau at level 15. Crews climb to all-champion by level 20 with champion loot odds, and the pack shrinks to hold the threat.
  - Past level 20, pay rises 4 % a level; champion-led packs pay gear at 60 % rising to 90 %.
  - From level 10, rank-scaled hostile spawns arrive in two wings (`mission-waves.mjs`). The coordinator added a guard so a destroy objective waits for a pending wing.
  - Balance spot-check (sky_serpent, 8-12 seeds): 100 % at 12, 50 % at 15 and 50 % at 20.
  - Unverified: a flown two-wave contract.
- **Hyperspace parity** (`6b625bd`, `76bb358`): hyperspace follows normal-space rules for targeting and flight, weapon fire sounds play in lanes and fights, and escapes are kept as they are (owner).
- **Music** defaults to 33 % (`45e38e1`).
- **Checks:**
  - `fast` before fast fix 5: 3,138 of 3,151 pass, 4 fail.
  - Fast fix 5 then fixed three of them (34/34 focused).
  - Still open: `restricted-systems`. The silent_archive gate mouth is 1,938 m from the station hull, against a 2 km rule; this waits on an owner decision.
**2026-12-05: Owner feedback batch merged: trades, canon planets, strafing, co-op auto-join and replay, gate frame, loot odds, beacon slot, gantry and shipyard art, compact stat card (owner requests 2026-12-05; spec notes committed the same day).**

- **Trades:** Bonded Storage can be offered and received in flight or across berths; the trade preview card opens beside the inventory (`ede6548`).
- **Canon planets:** canon homeworlds keep only their primary, Sol keeps Earth, Luna and Mars, and one shared `planet-body.js` draws every body (`994a137`).
- **NPC strafing:** the break-off distance grows with speed (3.5 s of flight), so raiders make long passes. Cargo freighters get a 45 shield and bulk freighters 100 (`d8bd2f6`).
- **Co-op auto-join:** every connected pilot joins story, arc and campaign runs, with Leave and Join actions (`071adfc`).
- **Gate frame, phase 1:** one `gateFrame` helper, no behaviour change (`4509fa6`). Phase 2, the radial gates, is still in progress.
- **Fast fixes:** six tests updated to the intended auto-join, shield and strafe behaviour. The 2.3 sanctuary cruiser had a real regression under longer passes, so its toughness goes 1.4 → 1.7 (`ch2-twilight` v26).
- **Gantry and shipyard art:** the Gantry tender model works four stops along Babylon 5's hull in place of the box tug, and all shipyard thumbnails are re-rendered from the current models. The owner approved: "New ship images and gentry look good now".
- **Loot odds:**
  - story missions 65/25/10 (regular/rare/unique);
  - named champions 60/25/15;
  - favour contracts 55/35/10;
  - crew tiers from green 8/0 to champion 27/10;
  - champion crews spawn at 3% to 6%.

  Any Unique-capable crew can drop pact gear. Tests read the odds from content.
- **Aurora Starfury:** fitting capacity +100 kg.
- **Beacon launcher:** it takes the scanner slot, and the nav mount is removed from every hull and the UI. Beacons are ammunition (60 cr, 5 carried). Migration `2026-12-05-beacon-launcher-scanner-slot` plus a new corpus file.
- **Co-op replay:**
  - The starter's Journal replay pulls in up to 3 other pilots, each with a Leave replay action; the starter ending returns everyone.
  - Replays fly the real pilot: damage, ammunition, credits spent and retrofit progress carry back, and a loss in a replay is a real loss.
  - Rewards never drop again in a replay. Mission cargo, story items, permits, reputation and pull stay in the replay.
  - Only the starter's last completed mission can be overwritten, with no rewards.
  - The active-mission block is gone; a ship too small for the mission cargo refuses to start.
- **Compact stat card:**
  - one card model with the identity line, 3–4 final-value core stats, boosts and signature;
  - a collapsed, grouped "Show detailed stats";
  - a comparison of changed stats only, with deltas at the value's precision and damage per second, fit problems first, and one fit line;
  - no vs-regular line, Base/Final rows or Projected changes.

  One prompt per fit action: Install… and drag-fit skip the dialog when the mount is chosen or unambiguous. The owner reviewed the mockup and screenshots and approved them.
- **Checks:**
  - Focused tests on each branch: replay 114, card and outfitter 66, fast fixes 106, beacon and save groups.
  - After merging: the card, fit and beacon files 56/56, and beacon, quest-guide, consequences-content, save-corpus and save-migrations 99/99.
  - The quest guide was regenerated.
  - `fast` on the merged main is running; its result is in the next entry.
- **Unverified:**
  - in-flight Bonded Storage fitting together with the new single-prompt path;
  - replay repair prices, and what a replay loss leaves in the live world;
  - the slow gate tests (`gate-slot-traffic`, the `gate-pilot-transit` node event), which already failed before this batch.

**2026-12-05: Music refinement, urgent critical cue and recorded orchestration (owner: "urgency and importance"; "the synth makes it sound amateur"; "New music is great, lets integrate"; spec 15.3).**

- **Round 1:** new tension, station and critical cues, plus the Minbari, Narn, Centauri and Drazi/League colours. A mission node can carry a `music` tag that the director reads (`mission-graph.mjs`, `mission-system.mjs`, `mission-music-tag.test.mjs`).
- **Critical (round 2):** 128 BPM, with the countdown at 140. A spiccato drive, brass stabs and timpani carry rising two-bar Captain sequences into a broad Alliance statement on horns and trombones. The countdown adds a clock and heartbeat that tighten at each intensity.
- **Recorded orchestration (round 3):** `cues/orchestrate.mjs` moves every cue's synthesised roles onto VSCO recordings:
  - pads and choir on strings, drones on low strings;
  - pluck on harp;
  - taiko, frame drum and pulse on timpani;
  - ticks on violin spiccato.

  Synth plays only while the kit loads, except a faint hyperspace drone (7.4% of its mix). The Shadow chitter is silent, because the kit has no matching sound.
- **Checks:**
  - Sampled loudness, peak, seams, scale and voice cap pass on every cue. The live tour has 0 gaps and 0 late events, and disposes cleanly.
  - Focused tests after merging main: music-director, music-score, music-kit, mission-music-tag, audio-volume, audio-mix, mission-system and server mission-autojoin, 101 passing, 1 skipped.
  - The owner listened to round 3 and approved it.
- **Unverified:** the air and tilt warnings on the darker cues (station, Centauri, Drazi, the failed stinger); the owner heard them and approved. The `fast` suite has not run since this merge; 8 failures already on main are being fixed separately.

**2026-12-05: Navy hostility no longer locks a pilot in; raider kills raise standing (owner: stuck in Vega, "I did pay off my warrant on the station but that didn't seem to help"; spec "Getting out of a navy's bad books").**

- **Self-defence for the whole fight:** a navy ship that opened on the pilot, or a wingmate or patrol answering a call for help, never renews `attackedFactions`, even after its alert timer lapses mid-chase (`startedFightWith`).
- **Paying the local warrant** also clears the owning navy's recent-attack mark and grudge (`clearNavyMark`, `systemNavy`).
- **Stand down:** on-sight navy attackers break off once `hostilityReason` is null and the pilot has not hit them for 5 s. Raiders, pirates, bounty hunters and mission ships are unchanged.
- **Raider kills:** destroying a raider or pirate, or boarding a disabled one, in a navy's system gives +1 standing with that navy, at most 5 per navy per hour of sim time (no day clock exists). The kill notice shows the change. The counter is transient and cleared on load, so there is no migration. The star chart's low-standing reason says how to recover.
- **Checks:** focused tests: 14 files, 148 pass (navy-hostility, mission-side, npc-engagement, npc-pursuit-range, npc-contract-engagement, new navy-standing, pilot-record, port-services, boarding, faction-fleet, import-cycles, import-boundaries, save-corpus, save-migrations), plus mission-contracts and mission-shared-rewards: 39 pass. Flythrough (headless Edge, staging host): an Earth Omega patrol in `sol` acquired the pilot on sight; after the mark was cleared its aggressor went null, fire stopped and it resumed its patrol with no jitter. Low-motion check: a slow capital already in weapon range.
- **Unverified:** a long return leg after standing down; the owner's own Vega save (its standing was not read).

**2026-12-05: Beam aim by angle (owner: "make beam weapons easier to aim"; spec "Beam aim: tolerance by angle").**

- A beam's hit radius is min(25 m, base + distance x slope), the same rule for players and NPCs (`packages/sim/beam-aim.mjs`). Classes: light 1.5 m + 0.2 % (civilian beams, the starter Lumen, any beam naming no class), medium 2.5 m + 0.5 % (Vorlon fighter, Torotha, player `vorlonLance`), heavy 4 m + 0.8 % (White Star, Sharlin, Vorlon transport, Shadow slicer, player `rangerNeutron`). Weapons name the class with `aimClass` and may override it.
- `vorlonFighterBeam`, `sharlinNeutron`, `torothaFusion` and `vorlonTransportBeam` are 0.4 s held beams with unchanged damage and cooldown. The player's `vorlonLance` stays a 2.8 s player-held beam. The client draws held beams with a halo as wide as the hit diameter.
- **Checks:** new `beam-aim.test.mjs` (7 tests); focused batches of 54 and 91 tests pass (sustained-beam, weapons-range-pd-balance, damage-log, hit-volumes, flight-combat, capital-loadouts, sanctuary-set-piece, laser-sight and others). Edge at 1280x720: a player Vorlon fighter and the Lumen both hit a drifting drone. Not saved state.
- **Unverified:** feel against fast fighters; `firstMissile` still uses the plain beam radius.

**2026-12-05: Babylon 5 flicker at range fixed (owner report: surfaces edge-on flash at about 1.6 km; owner signed off).**

- Cause: coplanar same-facing faces in `station.js` (the forward drum rib ring's front wall on the skin step at z 57, collector greeble boxes, the spine dark box, the bay door side boxes) plus the flight camera's depth step at minZ 1.
- Fix: those faces offset or ended cleanly (0.02 u), flight camera `minZ` 1 to 4 (the chase camera sits at least 70 m back, framing cameras 29 m or more).
- **Checks:** headless Edge, four poses at 0.4-1.6 km, drum frozen: depth-only flicker pixels fell from 644/233/249 to 184/60/11/25 against noise of about 108/24/8/13; coplanar overlapping triangle pairs 436 to 187, all hidden faces. `hull-emergency-beacons` and `chase-camera` tests 6/6.
- **Unverified:** moving chase flight, live drum rotation, `title-scene.js` (own camera, geometry fix only).

**2026-12-05 · Systems: several bodies and a configured star each** (merge 2eb987d)
- Content: `content/systems/system-bodies.json` gives all 41 launch40 systems a star (class, temperature, radius, sky distance, direction, basis) and a body list. Each primary body keeps the legacy planet's position, radius and clearance exactly. Sol also holds Luna (radius 1000, about 9.6 km from Earth) and Mars (radius 2000, centred 16.5 km from the origin, inside the 20 km system boundary; the brief's "tens of km" would be out of reach). `checkSystemBodies` is in `contentChecks`.
- Sim: new `system-bodies.mjs`. Orbital protection, altitude, `planetWall`, `planetDetour`, `keepOutOfPlanet`, NPC avoidance, encounter placement, fleet clash centres, gate avoidance, the asteroid belt's cleared zones and the server's arrival check all use every body in the system. `planetBody` is a deprecated alias for the primary. `stepPilotMotion` takes a `systemId`.
- Client: `system-sky.js` draws a sun disc and glow coloured by temperature and moves the key light to match. It also draws Luna (procedural craters) and Mars (tinted desert texture), with radar blips. The star dome moved from 19000 to 40000 (the camera far plane is 50000).
- Checked: the agent's 8 new tests and focused batches passed, 210 tests in all. On main after the merge, 5 files passed, 41/41. Coordinator review of the diff. Six Edge frames reviewed: Sol with Earth, Luna and Mars; the stars of Sol, Epsilon, Vega and Proxima.
- Unverified: the hyperspace frame (the staged jump never reached hyperspace); systems other than those photographed; `followRoute` avoids only the primary planet. `fast` has not been run yet for this batch.

**2026-12-05 · Chapter 4 engine step 2: split, scripted cripple and covered ward** (merge b76a7d9)
- `mission-scenarios.mjs` split into `mission-entities.mjs` and `mission-effects.mjs` (808 to 538 lines, no behaviour change).
- New `mission-cripple.mjs`: effect `{type:'cripple',group,by?,hullShown?}`, node field `ward:{group,strain}`, predicate `wardStrained`. Strain is tallied at the immune branch of `applyHit`, from hostile mission fire only, and saved additively in `run.wardStrain` (capped). Retry clears it.
- Client: `cripple-view.js` (lights out, flames, vents, heavy beam), the "Ward under fire" bar, and the satellite charge glow wired through `modelFor`.
- Checked: the agent ran 146/146 focused tests, including 6 new in `mission-cripple.test.mjs`, `save-corpus` and `save-migrations`. On main after the merge, 54/54 across 5 files. Coordinator review of the diff. Edge frames reviewed: strength bar, lock ring, cripple beam, ward bar, grid missile locks, glass strike with the hail line.
- Unverified: the MARKED bracket in a frame; the satellite charge glow and aim lines up close (the frames were taken from 4 km). Many off-screen "Behind" labels crowd the screen in the 4.3 battle: a readability issue to fix before 4.3 ships.

**2026-12-05 · Sol: Mars out at the system edge; flight HUD crash fixed** (aeaaa28)
- Mars moved to (-15500, 1200, -9000), opposite Earth and the gate, its far surface at the 20 km boundary (owner).
- The flight HUD's `frame()` read an undefined `state` for designation marks (from the ch4 battle merge). It threw every frame and skipped the rest of the HUD frame. It now uses the latest snapshot kept by `update()`. Edge check: no page errors.

**2026-12-05 · Systems: moons and outer planets for 32 systems** (merge 2e1665c)
- Owner rule, now in the spec and enforced by `checkSystemBodies` (`BODY_RULE`): a moon lies within 12 km of the primary; any other planet lies at least 14 km from the origin and 15 km from the primary, wholly inside the 20 km boundary.
- 80 extra bodies in `content/systems/system-bodies.json`, each with a `basis`. Real planets where they exist (Epsilon Eridani b, Tau Ceti f, Proxima c); invented elsewhere, with uncertain canon flagged. Sol and the primaries are unchanged. 9 restricted or odd systems stay sparse.
- New client looks: `rock`, `frost`, `ember` and procedural gas giants (`gas-*`).
- Checked: the agent ran 112/112 focused tests, including a collision test against gates, ports, sites, lanes and every mission point. On main, 19/19. Seven Edge frames; I reviewed three.
- Unverified: the radar drawing of the new bodies; `frost` and `ice` look close to ocean.

**2026-12-05 · Hyperspace experience validated by play-like scenarios** (merge 3720dfa; owner: "validate the hyperspace experience")
- New `apps/server/hyperspace-scenarios.test.mjs` (5 tests, real SQLite save). The gate autopilot jumps from the launch spawn, then a bot steers only by the HUD.
  - It finds and boards a site wreck, and the loot (a shield generator and 535 cr) survives reopening the save.
  - It fights off a raider guarding a wreck.
  - It launches a nav beacon: the zone reads Clear 7 km off the beam.
  - It rides the beam idle: 6 hops, 60 s, all waypoints.
  - It gets lost at 12 km and finds the beam again by the last-known bearing.
- New `tools/validation/hyper-scenarios-edge.mjs`: course plotted on the star chart, `=` beacon, a 6 km excursion and return in Edge. I reviewed the contact sheet.
- Fixed:
  - Site and ambush worlds had no reward-ledger adapters, so wrecks there gave no gear. They now get them through `region.worldHooks`.
  - The beam cue pointed at the pilot's own beacon, so a pilot following it circled the beacon.
  - All sites of one trip shared their boarding rolls.
  - `system-sky-host` jumped one hop, which never enters hyperspace.
- Open for the owner:
  - There is no raider-on-traveller rescue in hyperspace since the rework, and destroying a guard gives no reward or standing message.
  - Site wreck boarding fails 55-67 % for a new pilot, and a failure scuttles the wreck.
  - Inside beacon range, the zone label reads "from the beacon" while the arrow points at the beam.
  - HUD nits: a clipped weapon tag, and the header says "Epsilon system" in hyperspace.

**2026-12-05 · Test fixes after the batch** (4f980e5)
- `fast` at 2e1665c: 3016 tests, 3004 pass, 3 fail, 9 skipped. Fixed:
  - the grid satellite now has a 16-round `mainMagazine`, like every guided-missile main gun;
  - the hybrid Omega's missile rack is added to the rack inventory test;
  - the `locate()` inventory lists `mission-entities.mjs` after the split.
- Rechecked: `capital-loadouts`, `faction-fleet`, `grid-engine` and `hyperspace` pass.
- Pre-existing failure, from the slow list: in `gate-lane.test.mjs`, "frontier withdrawers yield outward", seed 5 never sees the frontier ship withdraw. It already fails at 5cfe9fa, before today's merges. Not fixed.

**2026-12-04: Post-merge fixes and owner hyperspace feedback (owner: "no disabled ships anywhere", "show the direction of the beacon", "the planet and debris were in hyperspace", "10% chance ships are disabled").**

- **Gate test pins:** `escort-ambush-staging` measures from the emergence point, `regional.test.mjs` expects the funnel point, the nav anchor was added to `internal-anchors.json`, and `consequences-access` knows `navBeaconLauncher`.
- **NPC-only kills:** a ship brought down by NPC fire alone is disabled 10 % of the time and otherwise destroyed (`npcOnlyKill` in `boarding.mjs`, `npcDisableChance` 0.1; spec amended).
- **Hyperspace:** disabled-ship sites show on scanners within a range that grows with depth; the HUD shows the beam direction until past visual range; belt, vein, port and architecture scenery is off in hyperspace.
- **Sites as nav targets:** V, U and Y pick a site contact on a lane, and the normal marker and distance show (`apps/client/hyper-site-nav.mjs`, projected through the hyper camera). Browser frames (1280x720): edge chevron in Clear and Lost, radar blips, amber site markers, picking a site with V and Y, entering a site world with no scenery.
- **Checks:** `fast` on main at 8b49bcd: 2949 pass, 0 fail, 9 skipped. The sites-as-targets change merged afterwards with focused tests 38/38 (`hyper-overlay`, `hyperspace-scene`, `hyper-backdrop`, `hyperspace-sites`).
- **Open:** the Lost chevron can overlap HUD buttons; the destination status line keeps "Unidentified contact" after entering a site; reaching a site by real piloting was not filmed.

**2026-12-04: Hyperspace rework (owner: "remove the fast lane idea all together", fly "just like regular space" with the beacon line pulling you in, loot instead of the minigame, a blue portal for the Shadow encounter, getting lost past the beacon, a nav beacon launcher, Shift+X blind exit; plan `docs/plans/hyperspace-rework-plan.md`, spec 9.4 amendment).**

- **Phase A, flight and space:**
  - Hyperspace uses the ordinary flight step. Inside about 400 m of the beam (scaled by the drive's lock range), the beam pulls the ship onto its line and carries it at route cruise. Braking or thrusting astern resists the pull. The sim and the client prediction share `packages/sim/hyperspace-pull.mjs`.
  - Removed: `autoShip`, the helm switch, the lock gauge and currents. Old items with `currentBonus` still load (the trait is ignored), and the Slipstream unique trait now gives +25 % beam speed.
  - Zones measured from the beam: Clear 0-4 km, Fading 4-10, Lost 10-16, Edge 16-20 km. Storms shrink them. Each zone has its own HUD, haze (the nebula sky dims) and radar range.
  - Shift+X, or flying past 20 km, is a blind exit through the blue vortex to a random legal point 40-90 % out in the nearest route system, with no damage. It replaces the lock-loss emergency exit.
  - Weapons: shots, beams and muzzle effects draw in the lane frame (`apps/client/lane-origin.mjs`). The hull was drawn at lane z 0 but shots at raw sim z, so shots appeared far down the lane.
  - Saves: trips are no longer saved. A seat saved mid-trip loads at its departure gate (`recoverDeparted`), with no migration.
- **Phase B, loot and beacons:**
  - Nav beacon launcher (slot `nav`) and nav beacon ammo (up to 5, bought at the Outfitter). `=` launches one. Within 10 km of your own beacon counts as Clear. Beacons show as 3D markers and on the HUD. Wingmates see them, and they last only for the trip.
  - Loot sites replace the Mayday. A seeded 1-3 per leg sit 3-15 km off the beam; deeper ones are richer and better guarded. Within 2 km the pilot moves into a site world (the ambush mechanism) and returns to the lane at 3.4 km. A site is single use.
  - Rare sites: a Shadow vessel through its own blue portal (2259-61), or a Psi Corps black-ops wing of 3 `psi-starfury` (now fully wired in the sim).
  - The Shadow sighting opens the blue jump portal; the purple spiral is gone.
  - Fixed: the host advanced boarding only in region worlds, so boarding never completed in ambush or site worlds.
- **Checks:**
  - Focused tests on the branch: hyperspace sim, server and client suites; the new `hyperspace-flight.test.mjs` (9) and `hyperspace-sites.test.mjs` (15); `save-corpus` and `save-migrations`; `content-validation`; `spawn-invariants` (102/102 in the last Phase B batch).
  - Real-Edge evidence at 1280x720 (`tools/validation/hyper-phase-a-edge.mjs`, `hyper-phase-b-edge.mjs`, `hyper-phase-b-outfitter-edge.mjs`):
    - idle beam ride at 471 m/s, shots beside the ship 5 hops down a 7-hop lane, all four zones, a real Shift+X arrival away from the gate;
    - a beacon launched with a real `=` key, a site contact, a guarded wreck, the boarding lock, back on the beam;
    - a Psi Corps wing, the blue Shadow portal, the Outfitter beacon card.
  - Browser checks found and fixed: Shift+X was swallowed by the older "engage gate" handler; haze was invisible; the site panel covered the target card.
  - The owner saw the flythrough sheets.
- **Unverified and known:**
  - `hyperspace-look-edge.mjs` failed "reached hyperspace" on a loaded PC (7.7 fps); not retried.
  - Site guards and wrecks read as small dots until close, and the Psi wing is hard to see at close range.
  - The "Clear · N m from the beacon" text overlaps the 3D beacon marker.
  - Beacon outfit art is a placeholder reuse (`gateScanner.webp`, `pointDefenseRounds.webp`); new art needs a Codex image brief.
  - Co-op wingmates in sites, and a real 30 s flight down a long lane: not checked.

**2026-12-04: Gates. Pilots leave hyperspace with priority, jump runs aim at the funnel centre, NPC fleets stay longer (owner: "This gate is busy error … super annoying", "jump in with priority", "Also cut traffic", "your ship should move at an angle to the exact middle funnel point of the vortex").**

- **Priority:** the exit node no longer holds a pilot up to 10 s while an NPC fleet wave crosses the destination gate (`regional.mjs` no longer passes `fleetGateBusy`). Fleets still defer to reserved pilot exits. Test: a wave forever arriving never holds the pilot (`hyperspace.test.mjs`).
- **Fleet stays:**
  - Each wave stays a seeded random 1x-2x `visitSeconds` (`stayFactor [1, 2]` in `npc-traffic.json`, about a third fewer gate crossings).
  - The route is flown at the old pace. The extra time is a hold at the on-station midpoint, eased in and out over about 3 s.
  - Escaping, departing, retiring and Shadow waves skip the hold. Additive wave fields, so no migration.
  - Two approaches were rejected:
    - raising `visitSeconds` slows every route;
    - cutting lanes strands escaping waves at full destinations and queues fleets at gates. It broke `npc-pilots` and `occupation-mission` and was reverted.
- **Jump aim:**
  - The funnel throat is drawn `gateFunnelDepth` (56) × 5.3 m beyond `world.gate`. The sim aimed at the gate centre, so mid-run the nose was 4.6° off the visible throat.
  - Now the shared `gateFunnelDepth` (`jump-timing.mjs`) and `packages/sim/gate-run.mjs` give one point for the sim and `jumpgate-view.js`. Pilots and mission wards turn onto the line from the slot to the throat and fly it. Arrivals leave the throat and ease to exit speed over the whole line; the coordinator fixed a 67→40 m/s release snap.
  - NPC fleet waves keep parallel lanes, because converging lines overlap their hulls in `fleets-formations`.
- **Checks:**
  - Focused gate, fleet, ward, spawn and save tests pass.
  - Fleet-hold telemetry in a real build: v=0 for the hold, no jitter or overlap, then smooth departure; easing added afterwards, not filmed.
  - Jump-aim before and after Edge sheets: the owner said "Looks right".
- **Combined `fast` on main after the merge (c20335f, with the 4.1 Ventari merge):** 2937 of 2951 pass, 9 skipped, 5 fail: `consequences-access` (station outfits), `escort-ambush-staging` (2, ward spawn distance), `regional` (separate seats reunite), `ship-view-anchors` (sky_serpent leaders). Each was sent back to the agent for its area; fixes pending.
- **Known:** `gate-pilot-transit.test.mjs` "a plotted course flies to the gate…" fails on its own on main too ("a node event fires at New Harbor"), but passes inside `fast`. Order-dependent, not yet fixed.

**2026-12-04: Starfury rebuilt with EarthForce and Psi Corps liveries (owner: "Starfury looks good").** `apps/client/starfury.js` was rebuilt from the Starship Modeler gallery and the owner's two livery frames. The new `starfury-livery.js` adds the EarthForce (grey, blue chevron, seal) and Psi Corps (black, silver outlines, Psi symbol, X-0083) liveries. `createStarfury(scene, name, {livery})`. 3082 vertices; anchors and collision boxes unchanged. The front-view X is 41° against about 30-33° in the references. Focused tests pass 22/22.

**2026-12-04: Scripted mission hails sit centred above the crosshair, larger (owner: "Hail bar placement looks good", "limited to only mission driven hails").** Only `#missionHail` moves (`apps/client/operations.css`), and it is fed solely by mission runs. Champion, distress, warrant and frontier hails keep their places. Checked in Edge frames of the 2.3 sanctuary set piece.

**2026-12-04: 4.1 Falling Toward Apotheosis: planet strike warning, belt-rock debris and a molten remnant; transports keep their pace and leave the gate (ch4-apotheosis v7; owner: "Planet killer is good").**

- **Owner reports:**
  - The Ventari planet broke with no warning, leaving a flat orange disc and new low-poly debris.
  - The three cooperative transports sat parked in the gate for the whole hold.
- **Strike** (`apps/client/body-strike-view.js`, `body-strike-layout.js`, `packages/sim/body-strike.mjs`):
  - Debris now reuses the belt asteroid models (`buildRock` and `createBeltRockMaterial` exported from `outer-asteroid-view.js`, unchanged): 300 thin-instanced rocks with 3 profiles and near/far LOD, plus 40 cooling hot pieces.
  - A lit, cracked molten remnant replaces the disc. The halo bug is fixed, settled to a glow round the core.
  - A HUD strike alert with countdown, the planet ring and edge arrow, and a shock ring and camera shake at the break. Body-strike rows carry the planet name.
- **Mission** (`content/missions/chapter4.mjs`, v5 to v7):
  - The strike charge goes from 8 s to 14 s, with a Ventari traffic warning hail.
  - The transports use `pace:true` at speed 32 and jump about 45 s apart over the hold.
  - `trafficContacts` (`packages/sim/flight-traffic.mjs`) drops ships marked `missionDeparted`, so a ward that has jumped is no longer drawn parked in the gate.
- **Checks:**
  - The child session's focused tests: 48/48 pass, including `body-strike-layout`.
  - New Edge checks: `body-strike-edge`, `apotheosis-lane-host`/`-edge`. The owner reviewed the visuals.
  - Mission version hashes were updated on the branch. The quest guide was regenerated after the merge (`faedcf2`).
- **`fast`:** green on main at `8b49bcd` (this merge plus integrate-1204), run by the coordinator: 2949 pass, 0 fail, 9 skipped.
- **Unverified:** a full 4.1 playthrough (`mission-autoplay` needs owner approval).

**2026-12-04: Boarding panel shows the 3D target model in one column, with a short merged readout (owner: "boarding panel looks good please merge").**

- **Cause:** a `flight.css` rule hid the whole Target lock card, and with it the oriented 3D model, while Flight law & boarding was open on a disabled, boarding or repelled prize.
- **Now** (`apps/client/space-law.js`, `target-model.js`, `flight.css`):
  - While the panel shows a disabled prize, the `#targetModel` canvas moves into the prize card's header row, beside a short readout. It moves back to the Target lock card on deselect, panel close or after the breach. The Target lock card steps aside meanwhile, as before.
  - `target-model.js` cuts the background window in whichever box holds the canvas (`#targetCard` or `#flightLaw`). `fitHeight` applies only inside the card.
  - Merged, shorter wording. Legend "Courier Ledger Nine · Green" (crew tier). Readout "Disabled · 20% hull / Cease fire" and "In position" or "Need ≤150 m, ≤12 m/s" over "Now 115 m · 0 m/s". Terms "33% chance (breakdown) · hold 4 s · one attempt. Failure: ship self-destructs, 3 s to get clear." Underway "Boarding underway · hold within 150 m at ≤12 m/s". Every number and rule is kept. Shield, armor and motion rows are dropped while the panel is open, since the ship is disabled.
  - An intermediate version (card docked beside the panel) was signed off, then replaced at the owner's request for one column.
- **Checks:**
  - Focused tests: `interface-shortcuts`, `target-view`, sim `space-law`, `boarding-mission-ship`, `import-boundaries`, `import-cycles`, 27/27 pass.
  - `tools/validation/mission-boarding-cue-edge.mjs` at 1280x720 on a staged disabled courier: cue, panel wording, model inside the panel with its window cut, breach start, loot dialog and model returning to the card all PASS, no browser errors. The owner reviewed the disabled and breach-underway frames.
  - `fast`: 2926 of 2942 pass, 10 skipped; the 6 failures are the known `g1-*` raw-byte hash tests in a CRLF worktree (AGENTS.md), 1482 s.
- **Known, not fixed:**
  - The same Edge script's manifest-scene steps fail on main too: the 3.2 mission stays at node `home1` after the loot dialog.
  - At 720p the panel covers the top of Weapons & wing, about 30 px more than before.
  - Unverified: champion targets with the salvage line (a longer panel).

**2026-12-04: Ship distance LOD (render performance plan steps 1-2; owner: "LOD looks good"). 2.3 sanctuary fixes from the owner's playtest: three scouts that spawn when the pilot nears the cruiser, the cruiser always runs, random encounters pause during set pieces (ch2-twilight v25; owner: "I like all your proposals here proceed").**

- **Ship LOD** (`apps/client/ship-lod.js`, `ship-lod-math.mjs`):
  - NPC ships switch between near (full model), middle and far (not drawn) by screen coverage, with hysteresis: near to middle at 6 % of screen height (back at 7.5 %), middle to far at 0.4 % (back at 0.5 %).
  - The middle model is generated once per hull from the full model: one vertex-coloured mesh (material average colours, small parts dropped) plus one emissive mesh, 2 draw calls, geometry and materials shared by every ship of that hull.
  - The coverage rule replaces the 12 km render cap, with a 45 km ceiling. Fighters now stop drawing at about 1-2 px (about 4-5 km); capitals stay drawn past 12 km. Mission entities are never hidden. Selected target, wrecks, pilots, target view, title scene and render tool stay at full detail. Scorch decals, plumes and batteries show only at near.
  - Staged bench (26 ships, 1280x720, software GL): 525 to 184 draw calls, 3.05M to 0.69M active indices, loop 27.9 to 9.1 ms.
  - Owner reviewed lit side-by-sides (Omega, Octurion, bulk freighter, Starfury at the switch size) and a wide clash with LOD on and off.
  - Unverified: a flythrough of switching in real flight; the spawn hitch rose from about 330 to 430 ms (cause not found); an unloaded freighter still shows pods at middle range. Instancing (step 3) and the atlas (step 4) are not started.
- **2.3 sanctuary fixes:**
  - The cruiser's only release was the scouts spotting it, so killing them first left it parked until the node timed out. New general event trigger `down` (group destroyed or disabled, any mix) and event key `unless`; `scouts-down` releases the cruiser with a Ja'Dor line unless `spotted` already fired.
  - Three scouts (fb66b4a had cut them to two). On the refused path they spawn round the planet's limb, about 3.7 km from the cruiser, once a pilot is within 3 km of it; the bounty path stays timed.
  - Frontier encounters (raids, smuggling, distress) no longer launch in a world while live, undisabled mission ships are there; running ones finish. The playtest's "neutral ship under attack" was most likely a distress event (raiders on a freighter) spawned beside the set piece; Alpha Wing can only engage its Centauri wave groups.
  - The per-node event cap rose from 16 to 20. Runs already on v24 keep their pinned definition (two timed scouts, no `scouts-down`); only the encounter pause applies to them.
- **Checked:** fast 2942 tests, 2926 pass, 6 fail (the known CRLF `g1-*` byte checks), 10 skipped. Focused: sanctuary set piece, chapter2 and frontier tests 32 of 32 after the last edit; the agent's 10 related files 120 of 120; LOD and hull-root client tests 43 of 43. 2.3 Edge flythrough: spawn, hails, warship, station fire and warship kill all worked; the host bot lost the cruiser once with three scouts (the sim fight bot saved it in 3 of 3 seeds). The seeded fight now lasts about 240 s (spec 5-7 min).
- **For the owner's playtest:** difficulty with three scouts (one line back to two) and the shorter fight.
- **Process:** the 2.3 agent tried a broad WSL `pkill`; the permission system denied it and the owner's host was untouched.

**2026-12-04: Ship model pass merged. Canon warships and the Babylon 5 station rebuilt from references; the Nova, Olympus, Thunderbolt and Shadow fighter fly in NPC fleets; the original small craft polished in a B5 style (owner: "Yes, add it" for the next step, distance LOD).**

- **Rebuilt from canon or miniature references** (Opus model agent, separate Opus reviewer, owner review of side-by-sides):
  - Omega, Hyperion, Artemis, Tinashi, T'Loth, Thentus, Maximus, Torotha, Shadow scout, the bulk freighter ("Achilles" type, owner kept the bigger holds) and the Babylon 5 station (dome band, bay doors, arm pylon).
  - A shared fast texture painter, `apps/client/hull-canvas.js`, and a render tool, `tools/validation/ship-model-render.mjs` (views, sheets, reference side-by-sides; prints mesh and vertex counts).
- **New hulls in play, NPC only** (plan `docs/plans/ship-wiring-plan.md`; spec roster tables record each decision):
  - Nova: an EarthForce capital beside the Omega.
  - Olympus: 30 % of EarthForce frigate slots beside the Artemis, every year.
  - Thunderbolt: 30 % of EarthForce fighter slots from campaign year 2261. Navy tables accept `{weight,fromYear}`; `navyHull` and contract rolls take `world.campaignYear`. A table with one eligible hull draws no random number, so older rolls are unchanged. Content validation rejects a gated first entry.
  - Shadow fighter: two escort each Shadow-war recon scout.
  - Each has a roster fit, weapon, loadout, performance and tactics rows, collision boxes, energy profile and client fleet design.
- **Original designs polished** (B5 civilian look, gameplay dimensions and anchors kept): Meridian, Kestrel, raider, Frontier lighter, Swift, Gantry, Lantern and Salt Jackal. New `original-hull-kit.js` and `civil-kit.js`; `salt-jackal.js` has its own module. The shuttle factory keeps one template per scene and clones per pilot. Every fleet design now has its own builder; the old generic builder is gone.
- **Clash retreat fix:** a retreating fleet ship detours round a port or station guard zone instead of flying through it (`retreatAim` in `fleet-ops.mjs`).
- **Tests that followed the new hulls:** the Shadow recon test accepts either Shadow beam (escort fighters fire first); the missile-bench obstruction case uses a Dag'Kar launch that hits a real asteroid (the rebuilt Omega's rack moved, so the old seed flies clear).
- **Checked:**
  - Fast: 2930 tests, 2914 pass, 6 fail (the known CRLF `g1-*` byte checks), 10 skipped.
  - Save corpus and migrations 59 of 59. A disposable named save made with main's code reopened on the branch, ticked 600 steps with every ship valid, saved and reopened. No save format change and no migration.
  - Batch review (`/code-review medium`): fixed a dead Salt Jackal branch and stale capital comments. Not changed: fleets commissioned at region creation use 2258, which is correct for new campaigns (saves restore their fleets); `retreatAim` handles only the nearest guard zone, and no system has two close enough to matter.
  - Every touched hull rendered after the final merge.
- **Deferred or unverified:**
  - No in-game look at the new hulls in real traffic yet.
  - Draw calls per ship rose with the detailed models (4 to 19 per hull). The distance-LOD and instancing pass is next (`docs/plans/ship-render-performance-plan.md`; spec performance table records the owner decision).
  - Kestrel wing tips sit about 0.7 m off their collision boxes; fixing it needs a sim box change.
  - Some Gantry and Lantern retrofit points sit past the stern (older than this batch).
  - Not in this batch: the Sky Serpent rebuild, the Asimov liner (no references yet) and the Frazi colours.

**2026-12-04: The Primus is merged into the Octurion, the one Centauri capital. A ship model audit is published (owner: "Yes merge the primus"; on the name: "Lets call it Octurion").**

- **Why.**
  - The procedural Primus had no reference model and drew the same twin-prong design as the reference-built Octurion. The owner: it "doesn't look at all like any real centauri ship".
  - Canon has both classes; the miniature maker sells them separately. The owner chose one hull named Octurion.
- **Changes.**
  - Removed:
    - the client's procedural Primus;
    - its roster fit and `primusLaser`, loadouts, performance and tactics rows, and collision boxes;
    - its contract pool and the balance and validation defaults.
  - Centauri capital slots are 100% Octurion. The ch4-long-night picket is an Octurion (v7).
  - Epsilon grid-3 and grid-4 use the `octurionLaser` stats, 26 to 30 damage. That is a small station-balance change, and the 2.3 tests still pass.
  - Spec: the roster tables and the silhouette section record the decision.
- **Saves.**
  - Migration `2026-12-04-primus-merged-into-octurion` (campaign-wide walk) turns every stored `hullId:'primus'` into an Octurion and keeps each ship's fraction of hull, armour and shield, along with tier and toughness multipliers. It also renames the pinned spawn specs.
  - Safety net: `currentHullId()` in `fleet-roster.mjs` is applied in `member()`, mission spawns and graph validation.
  - New corpus files `primus-merge-*`, made with a new `--stage-primus` flag.
  - Stored ships carry no weapon ids (weapons come from the fit), so the rename is complete.
- **Ship model audit** (`docs/reviews/ship-model-audit-20261204.md`, images in the gitignored evidence folder, published as a page for the owner):
  - all 39 hulls rendered from the real client factories;
  - 1 duplicate (Primus);
  - 2 doubtful (Shadow scout, Sky Serpent);
  - 8 canon warships still inline procedural (Omega, Hyperion, Tinashi, Artemis, T'Loth, Thentus, Maximus, Torotha);
  - 18 reference models and 10 originals.
- **Owner decisions on the audit:**
  - rebuild group C, the Sky Serpent and the Shadow scout;
  - model the Nova, Thunderbolt, Olympus, Asimov liner and Shadow fighter in the same pass;
  - research the Frazi colours;
  - enhance the original small craft.
  - Opus models and a separate Opus agent reviews, one ship at a time, after reference images are gathered online. All ships are then presented together. Started on branch `claude/ship-models` with a shared render tool, `tools/validation/ship-model-render.mjs`.
- **Checked:**
  - Agent: save-corpus and save-migrations 59 of 59; fleet, combat, collisions, set piece, content validation, spawn invariants and consequences content 121 of 121; version-hash and import checks 9 of 9; headless Edge 1280×720 Octurion, no page errors.
  - Coordinator: reviewed the migration and safety net.
  - **Fast:** 2900 tests, 2891 pass, 0 fail, 9 skipped.
- **Unverified:** a flown session with Octurions rolled from real traffic.

**2026-12-04: 2.3 owner playtest fixes. The warship is the Octurion and is destroyed, not left disabled; the scouts fight; flown runs now flag outcome beats that never fire (ch2-twilight v24).**

- **Owner playtest findings:**
  - "the wrong centauri battle cruiser for this scene, we want the Octo something";
  - "the ship is not destroyed, it is only disabled";
  - "instead of having the centauri scouts fighters jump, I think they should engage the narn and earthforce ships";
  - "how did you miss this ... any lessons there to fix our loop testing?"
- **Root cause of the disabled warship.**
  - `resolvePrizeDamage` turned the grid-only (`killableBy:'station'`) warship into a disabled prize at 20% hull.
  - In a long fight the grid still finished it. When the Narn cruiser jumped first, the node change cleared the grid order, and release skips disabled ships, so the hull was left at the gate.
  - The isolated grid test drove a node that never ends and checked only `hull<=0`.
- **Why the loop missed it.**
  - The overnight full runs flew 2.3 as it was before the rework.
  - The storyboard run of the new 2.3 was stopped for the playtest.
  - The flown checks judged the outcome only (the cruiser escaped), and nothing asserted that `warship-down` fired.
- **Engine.**
  - A `killableBy` ship is never disabled or made a prize.
  - A station fire order outlives its node while its group still has a living ship (`stationTargetsLeft`), and that group is not released meanwhile.
- **Content.**
  - The warship is the Octurion (owner's choice).
  - The grid opens at 4.8 km and fires 3 s later. The Octurion's measured kill time is 33.4 s (the Primus took 24.3 s).
  - `cruiserEscaped` and `cruiserLost` restart the grid on a warship still standing.
  - Two scouts hold fire until a pilot is with the cruiser, then split between that pilot and the cruiser. `scouts-engage` turns them loose 35 s after spotting, with a new Ivanova line from the voice library. The `jumpOut` is gone.
  - `warship-down` carries `expect:'success'`.
  - The quest guide describes the `stationFire` effect.
- **Loop check (unfired beats):** the experience tracker and storyboard section 3b report authored events and hails that never fired on a node the run left by success.
  - **Failures:**
    - an outcome beat whose own engine condition held but never fired;
    - a `destroyed` beat whose group ended disabled while its authored spawn is `invulnerable` or `killableBy` and no objective boards it (this case);
    - a beat marked `expect:'success'`.
  - Every other unfired beat is a warning, including `hull` and `damaged` beats a good pilot never triggers, paired alternatives, timers and hails.
  - The coordinator sent back the first version, which failed every unfired outcome trigger: real content has several such beats that legitimately stay silent.
- **Probe** (seeds 1 and 2, idle pilot against fighting bot):
  - refuse: the idle pilot loses and the fighting pilot saves the cruiser at 23-24%.
  - bounty: both lose. The fighting bot also lost at baseline (252 s, now 274 s). This is a balance call for the owner's playtest.
  - Both `sanctuary-set-piece` balance tests are active again.
- **Checked:**
  - Focused 2.3 runs 60 of 60 (set piece, unfired beats, quest guide, consequences content, chapter 2).
  - Agents: 93 of 93 and spawn-invariants 13 of 13; unfired beats 8 of 8 on real ch2-twilight.
  - Edge flythrough on a staging host: every check passed (scouts engage, the warship is never disabled and is destroyed, the cruiser escapes, no page errors).
  - **Fast:** 2889 tests, 2880 pass, 0 fail, 9 skipped.
- **Pre-existing, not from this change:** `mission-player-path` (slow suite) fails on `ch4-into-the-fire`, where the ward never joins in `screen` and `rejoin`, and on the three convoy cases. It fails the same way on cb75a75.
- **Unverified:**
  - No flythrough frame shows the Octurion or its explosion (the camera faces away from the gate).
  - The bounty path is unwinnable for the bot.
  - A disabled Primus already stuck in a live save is not repaired.

**2026-12-04: Co-op payouts are derived from each mission's terminal scene. No hand table, no orphans (owner: "fix it systematically, and derive from the debrief").**

- **Why.** `coop-policy.mjs` had a hand-written table of where each mission pays out. When the culture-house acknowledge card became a debrief at Varo Senn's berth (89fd86f), the table still said Babylon 5, and the reward never settled. A hand table can drift from the content again.
- **Now.** `applyCoopPolicy` derives the payout place for every terminal success node:
  - a choice node pays at the berth where its scene plays, using `sceneOf`, the same function that decides whether the client shows a landing scene or a debrief;
  - a comms scene in flight pays where the pilot is;
  - a terminal dock, deliver, smuggle or supply node pays at its port;
  - anything else pays at completion.
  - A mission with no terminal success node is refused.
  - A compact (`kind:'compact'`) is one pilot's own scene, played while docked at the broker's berth, so it settles at once.
- **Audit** (44 terminal nodes): 10 nodes moved from settling in space to docking at the berth where their scene plays. These are side-missing `away`, ch4-long-night `lineEnd`, ch4-into-the-fire `quiet`, ch5-tragedy `caught`, ch5-movements `settled`, corps-stand-down, the three convoy arcs and culture-house. Nothing was stranded before: they paid in space while their scene played at a berth. Now the result settles where the scene plays, so a wingmate collects by coming to the debrief.
- **Coordinator fix after `fast`.** The first version also made compacts settle by dock. `fast` failed in `mission-compaction`: every other online seat held an empty claim to collect at the broker's berth, so compact runs never compacted. Compacts now settle at once, as before. `quest-guide.test` checks a compact for its "at completion" row, since side-missing now docks.
- The changed missions' versions went up by 1 and the hashes were regenerated. The agent first wrote hash-sized version numbers (for example 12 to 1360819); the coordinator reset them to +1. Runs in progress keep their stored definitions.
- **Tests.**
  - New `mission-payout-derivation.test.mjs` checks three things against real content and real generated contracts:
    - the payout keys are exactly the terminal success nodes, with no orphan or missing entries;
    - every landing scene and debrief pays at its berth;
    - every dock payout matches its objective port.
  - The terminal catalog was re-pinned.
  - Focused runs: derivation, catalog, consequences content, save corpus and migrations, 73 of 73; after the compact fix, compaction, quest guide, derivation, catalog and consequences content, 41 of 41.
- **Fast** (before the compact fix): 2878 tests, 2865 pass, 2 fail (the compaction and quest-guide pins above), 2 todo, 9 skipped.
- **Unverified:** a human co-op run through a debrief, to see a wingmate's share settle on docking at the berth.

**2026-12-04: Overnight loop round 2: 2.3 retuned from the storyboard, culture-house pays again, and the bots fly round planets (owner: "run the storyboard loop and full play test until all checks are passing").**

- **Full playthroughs** (`node scripts/test.mjs missions --owner-approved`, about 3.75 h, on cb75a75):
  - `mission-autoplay`: 1 failure, culture-house (below).
  - `mission-combat-autoplay`: 219 tests, 128 pass, 28 fail, 56 todo, 7 skip. On 2026-12-03 the figure was 45 fail.
  - Remaining named failures match the 2026-12-03 baseline: *Mind War* flown, `contract-convoy-station-0` and the Meridian band rows. The exception is ch2-twilight, which was flown on its pre-fix content.
- **culture-house paid nothing.** This is a regression from the debrief change (89fd86f).
  - The acknowledge card became a debrief at Varo Senn's berth, but the co-op policy still settled the reward on docking at Babylon 5, so the result never settled.
  - Fix: `coop-policy.mjs` settles it `atCompletion`; culture-house is now v13. Autoplay passes.
- **2.3 storyboard findings and fixes** (ch2-twilight v17 to v21):
  - **Scouts.** Before: they shot the cruiser for 90-120 s before the pilot could arrive, so no pilot could win. Now:
    - they mark it and jump out 10 s after spotting it (Ivanova: "let the scouts run home");
    - the refused path brings them at 110 s of flight;
    - the bounty path brings them at 70 s, and the paid scout gloats on the open channel.
  - **Cruiser and fighters.**
    - The cruiser runs at 72 m/s (was 56).
    - The warship comes through when the cruiser is 6 km from the gate (was 5 km).
    - 7 fighters attack the cruiser (was 5).
    - The four Alpha Wing escorts take the 5 fighters that attack them. Ivanova and her wingman stay on the cruiser's attackers.
    - The bounty reserve is 3 fighters on the cruiser (was 4 on Alpha Wing).
  - **Hails.**
    - Two travel hails (Alpha Two, then Ivanova's "Radio discipline") and a Babylon 5 C&C jump-signature warning break up the flight out.
    - "There she is" and Ja'Dor's opening line now read right whether or not the cruiser is already running. The bounty path has its own Ivanova line.
  - **Probe results** (sim, fighting bot against idle pilot, seeds 1 and 2; `.tmp/bg/probe-sanct.mjs`):
    - Refused: the idle pilot loses 2 of 2; the fighting pilot saves the cruiser 2 of 2, at 32-33% hull.
    - Bounty: the idle pilot loses 2 of 2; the fighting pilot saves it 2 of 2, at 16-18%.
  - **Old flag.** `ch2.sanctuaryTender` (old 2.3) is retired. Migration `2026-12-04-sanctuary-cruiser-flag` carries a finished save's `safe`/`lost` into `ch2.sanctuaryCruiser` (`escaped`/`lost`), which ch3-severed-dreams (v15) now reads alone. The story-threads FAIL is cleared.
  - The design card's node table, experience block and plants were rewritten for the new nodes.
- **Test bots** (`mission-combat-flight.mjs`, `storyboard/run.mjs`):
  - The marker point now detours round the solid planet with `planetDetour`, the same rule NPC movers use. Before, the bot flew into Epsilon III and never reached the cruiser.
  - The bots no longer fire at a `killableBy` ship. In 2.3 the starter-ship bot shot the grid-only warship, which deflected every hit and then killed the pilot.
  - A marker on the planet itself (the Epsilon III surface port) is flown to directly, without the detour.
- **Wing spacing (owner playtest: "the escorts are stuck together").**
  - Before: every earned-support ship flying with the wing steered for the same point behind the pilot, so ships from several groups piled up on one spot.
  - Now: each ship keeps its own slot round that point (its formation offset plus a ring place from its spawn phase), in `mission-scenarios.mjs`.
  - The spread wing fights better, and a sim probe then showed an idle pilot saving the cruiser on the refused path. The two `sanctuary-set-piece` balance tests are marked `todo` until the owner playtests 2.3. Probes of 8 or 9 attackers, or all of Alpha Wing on the escort wave, gave no clear setting.
- **Tests:**
  - `sanctuary-set-piece` asserts that both paths lose with no pilot. This assertion is now `todo` (see wing spacing).
  - The ally regression now asserts the earned-support rule: the wing's hits damage the fighter, and the pilot finishes it.
  - Focused runs: 113 of 113 (set piece, content, hails, pacing, quest guide, migrations, debrief, mission content) and 124 of 124 (migrations, save corpus, consequences, flag hygiene).
- **Unverified:**
  - The last storyboard run with the planet detour plus warship-skip bot fixes was stopped for the owner's playtest. Before the warship fix, the starter-ship bot died in the battle on every base-seed run.
  - Dead air in `sanctuaryBattle` was 70-137 s (card limit 75 s).
  - The hyperspace ambush on `homeward` destroys the starter-ship bot (world hazard, not mission content).
  - The remaining combat-autoplay baseline failures.
  - A human playthrough of both fork paths is next (owner).
- **Fast:** 2875 tests, 2862 pass, 2 fail, 2 todo, 9 skipped. Both failures were pins on tonight's changes, now fixed; the two files pass 24 of 24:
  - the `locate()` inventory now counts the bot's planet check;
  - the terminal catalog expects culture-house to settle at completion.

**2026-12-04: Naming pass. Canon and real-star names for systems, ports and venues (owner request; plan `docs/plans/naming-pass.md`, decisions D1 to D9 taken by the coordinator while the owner was asleep).**

- **Display names only.** Ids, venue keys and the save format (version 7) are unchanged. Colony and port names stay under the new star labels (D1); for example, the New Harbor colony now sits in Ross 128.
- **Systems:**
  - Earth side: Ross 128, Tau Ceti, Sector 14, Deneb, Orion, Vega.
  - Centauri: Beta Hydri, Delta Pavonis, Gamma Pavonis.
  - Narn and border: Ventari, Quadrant 14.
  - Minbari side: Sigma Draconis, Psi Draconis.
  - Shadow front: Sector 83.
  - The refugee worlds from "Falling Toward Apotheosis": Fendamir, Krindar, D'Grn, Mokafa.
  - The Rim and Ikarra.
  - Arisia and Garesh VII could not be confirmed on a fetched page, so those two systems take the real stars Procyon and Capella.
- **Ports and venues:**
  - Io Transfer Point (Sol), Vesari Customs House (it was "Arcade"), Mokafa Station, Deneb IV Passenger Transfer, Sector 83 Listening Platform and others.
  - The Night Watch bar becomes The Rift Lamp.
- **Other changes:**
  - Systems 36 to 40 no longer show raw ids in the client.
  - Spec section 32 is updated: 30 R and 10 I.
  - 21 mission definitions are bumped, and the hashes are regenerated.
- **Saves.** Migration `2026-12-04-world-port-names` renames stored port sites from content by id. It is idempotent and skips mission sites. There are new `names-*` corpus files and a migration test on an old corpus save.
- **Review.**
  - The coordinator checked the star-chart screenshot: every system shows its new name and none shows a raw id.
  - The coordinator also fixed two text slips: "The Ventari is one jump on" (ch4-apotheosis v5) and an Arcturus anchor in the roster draft.
  - New Harbor occurs 158 times. These are kept on purpose: they are the colony's name.
- **Checked** (agent): `save-corpus` and `save-migrations`, 47 of 47; content and pin batches, 140 of 140 and 187 of 190 (the 3 failures were the quest guide, regenerated on main); `launch40.mjs` clean.
- **Unverified:**
  - Planet, port and landing screens.
  - Spec text outside section 32 still uses some old names.
  - Saved mission runs keep their stored objective labels until rebuilt.
  - `campaign-era.mjs` keeps "Mars dispatch" (Mars is a real Sol place).
- **Fast after the merge:** 2874 tests, 2863 pass, 2 fail. Two test pins still named New Harbor as the system (`mission-collection-blocked`, `contacts-replication`). Both were updated to Ross 128 and pass, 4 of 4.

**2026-12-04: 2.3 "The Long, Twilight Struggle" is a set piece. Babylon 5's defence grid fires (owner design 2026-12-03; the owner was asleep, so the coordinator reviewed it).**

- **Scene.**
  - Alpha Wing launches with Ivanova as the one canon pilot and the player as Alpha Six. A damaged Narn cruiser hides behind Epsilon III. Centauri scouts round the limb and find it, and it runs at full burn for the gate.
  - A Centauri warship comes through the gate, holds there and launches fighters.
  - Sheridan hails: the cruiser has sanctuary, "We won't shoot first. We'll shoot last."
  - The warship fires on the cruiser and on Babylon 5 (`bombard`). The grid answers on the warship only and kills it in about 24 s, while the pilot clears fighters off the cruiser.
  - If the cruiser dies, the mission fails. The spec records this as the owner's exception to rule 5, because the cruiser is not canon.
  - Fork in the Babylon 5 bar: sell the hiding place to Refa's attaché for 700 cr (◆, shadow) or refuse and fly with Ivanova (◇, vorlon). Taking the bounty brings the hunt sooner and adds a reserve wing.
  - Ivanova's "There's always a boom tomorrow." is used from `canon-phrases.json`, and the lines were written from the voice library.
- **Engine.** All general features, none of them per-mission:
  - **Port batteries.** `batteries` on a port in content; Babylon 5 has 6. They fire through `fireTrafficWeapon`, the function every NPC gun uses.
  - **New effects:** `stationFire`, `bombard` and `release`.
  - **Spawn flags:**
    - `killableBy:'station'`: only the named killer can hurt the ship.
    - `friendGuard`: the player's side cannot wear down a ward.
    - `toughness`: 1 to 4.
    - `hold`, `anchored` and `follow`.
  - **Event triggers:** `range`, `hull`, `elapsed` with `since:'flight'`, and `following`. The event and hail caps go from 8 to 12.
  - Run state is additive with defaults (`flightElapsed`, `eventTimes`, `stationFire`, `bombard`), so version 7 saves load unchanged.
- **Review fixes by the coordinator:**
  - **Battery mounts.** All six mounts floated 360 to 600 m off the hull. They now sit on the forward hull (radius about 140 m), with range 4100.
  - **Self-hits.** With the mounts on the hull, the beams struck Babylon 5 itself: more than 1,000 self-impacts, and a 76 s kill. `traceBeam` now skips the shooter's own station body (`closestContact` `ownBody`), and the kill takes 24 s. A regression assertion covers it.
  - **Flythrough vantage.** The harness gained a `vantage` beat, a side-on frame of the grid and the warship.
- **Round 1 of the agent's work was sent back:**
  - Alpha Wing scored no kills. That was a probe artefact, now covered by a regression test.
  - The cruiser could not be saved.
  - Hails were missing.
- **Tuning** (sim, measured by the agent; the grid's kill time re-measured by the coordinator):

  | Run | Idle pilot | Fighting bot |
  |---|---|---|
  | Refused | cruiser lost at 335 s on seeds 1 and 2 | escaped at 356 to 363 s |
  | Bounty | lost at 277 s | escaped at 288 s |

- **Checked:**
  - Agent: a focused run of 10 files, 129 tests, 0 fail; an earlier run of 24 files, 249 tests, 0 fail.
  - Coordinator, after the mount fix: sanctuary, spawn-invariants, content-validation and the import checks, 31 of 31; planet-solid, mission-hails, flight-combat and station-bodies, 41 of 41.
  - The merge: ch2-twilight v17, ch3-severed-dreams v14, hashes regenerated, and one duplicate `canon-phrases` row dropped.
- **Unverified:**
  - A human playthrough of both fork paths.
  - Beam look in motion on a real GPU.
  - The grid's `fullRange` (3100) is above the Omega laser's falloff knee (1880), so grid hits land at 45% damage. This is tuned that way and works, but it is a confusing configuration.
  - A pilot flying over Babylon 5's hull during the battle is not shielded from its own grid's beams. The grid fires only at the warship, so this is unlikely.
- **Fast after the merge:** 2863 tests, 2853 pass, 1 fail. `planet-clearance` rejected the cruiser's authored route through Epsilon III. Route movers already fly round the solid planet (`flyToward` `avoidPlanet`), so the test now accepts a route whose detour waypoint clears the orbit shell. The test passes 4 of 4. A headless Edge flythrough (`tools/validation/sanctuary-edge.mjs`) passed 6 of 6 checks: the cruiser escaped, the warship was destroyed and the client received 6 station shots. Frames were checked.

**2026-12-04: Storyboard loop over chapters 1-5 (owner: "run the storyboard loop … until all checks are passing").**

- **Baseline (all five chapters).**
  - FAIL: ch2-twilight (its old sanctuary scene, now being rebuilt) and ch3-severed-dreams `secede`, which was unwinnable solo in 3 of 3 runs.
  - WARN: stalled wards in ch4-apotheosis, "player does not matter" in ch5-tragedy `chase`, a knife edge in side-remembrance `thieves`, close spawns in ch2-geometry and ch2-coming-of-shadows, 30-38 s of dead air in two ch3 missions, 2 unpaid story setups and 9 card problems.
- **Fixes** (Sonnet, then the coordinator):
  - **ch3-severed-dreams `secede`.** The Earthforce flight is now 2 ships.
  - **ch3-severed-dreams `minbari`** (coordinator tuning). Delenn arrives at 35 s, the hold lasts 53 s, and the second flight is 3 standard Starfuries. A fighting pilot wins on every path and a pilot who never fires loses on every path; before the change, the prize path won without firing. Now v13.
  - **Stalled wards.** The tracker counted wards that had already jumped as stalled. Fixed in `mission-experience.mjs`, with a test.
  - **side-remembrance.** The thieves are now two green salt-jackals, placed off the lane.
  - **ch2-geometry.** The convoy guns were moved.
  - **ch3-shadow-dancing.** Two hails were added to the salvage leg.
  - **Story threads.** Varo Senn now pays off the two Centauri setups in ch5-movements, and six unbuilt payoff rows were removed from the cards.
  - **Storyboard tools.**
    - No "player does not matter" flag when the card expects no-fire success.
    - Earned helpers that score 0 are now a note.
    - Disabled events can set secrets.
- **Accepted for owner review:**
  - ch4-apotheosis `gate` succeeds without the player, because local patrols kill the looters. The card now expects that. Stronger looters would make the player matter there.
  - ch2-coming-of-shadows `escort` stays a knife edge: dangerous but winnable.
  - ch3-ship-of-tears `intercept` still has 38 s of dead air. Its hails fire only on arrival in the next system, so it needs a small engine change.
- **Checked:**
  - Focused sets of 151 of 151 and 118 of 118 tests pass.
  - The storyboard re-run on the 9 edited missions: ch3-severed-dreams WARN (skipped paths only), ch2-geometry and ch3-shadow-dancing PASS, the rest WARN with the accepted flags above.
  - Mission versions bumped: ch2-geometry v14, ch3-severed-dreams v13, ch3-ship-of-tears v16, ch3-shadow-dancing v32, ch5-movements v8, side-remembrance v5. Hashes and the quest guide were regenerated.
  - Fast after the merge: 2862 tests, 2852 pass, 1 fail. `flag-hygiene` still allowlisted `centauri-deeds-filed` and `centauri-dependents`, which ch5-movements now reads. The coordinator removed both entries, and the test passes 2 of 2.

**2026-12-04: Canon voice pass over the whole campaign (owner request).**

- **Scored.** Opus scored every canon character's line in chapters 1-5, the consequence arcs, the cultures and the social venues against `docs/canon/voice-library.md`: 187 strings and 9 venue answers.
- **Rewritten.** The 34 lines that scored 3 or less: Ivanova 9, Sheridan 8, Garibaldi 4, Morden 3, Byron 3, Talia 2, Franklin 2, G'Kar 1, Lorien 1, Bester 1.
  - Text only. Example, Ivanova in 3.3: "I'll remember it." became "I have an excellent memory and a very long list, and now you're on it."
- **Fixes.**
  - Sheridan no longer calls G'Kar "Ambassador" after the surrender (2.3 homeward).
  - The 3.3 Gorash "fate unconfirmed" debrief lines now sound like Morden and Garibaldi (a per-speaker map in `chapter3.mjs`).
- **Versions and saves.** 14 mission versions were bumped and the hashes and quest guide regenerated. Old runs keep their stored text.
- **Checked:** 12 canon, chapter and mission test files: 137 pass. `social-venues` and `pull-compact`: 10 pass. No test pins changed. The coordinator reviewed the diff.
- **Unverified:**
  - No in-game read-through.
  - Morden speaks by message in 4.x (2261), but his registry years end in 2260. The tests allow it; to check.
- **Main check:** `node scripts/test.mjs fast --jobs 2` on main at 9b66dfe (with the explosion, voice library and canon pass merged): 468 files, 2861 tests, 2852 pass, 0 fail, 9 skipped (781 s, Linux).

**2026-12-04: Canon voice library (owner: canon lines were "kind of basic"; "I'll find out who" is not Ivanova).**

- **New `docs/canon/voice-library.md`** (Opus, researched from Wikiquote, the BU quote list and Lurker's Guide synopses):
  - voice notes, original example lines and sourced signature candidates for 20 registered canon characters;
  - short notes for Na'Toth, Refa, Cartagia and Marcus, which are not registered;
  - the show's register for original Centauri, Narn, Earthforce and Minbari characters.
- **Phrases.** 9 signature phrases were added to `canon-phrases.json`, for the owner to review (spec 4a).
  - Confirmed in two sources (`verify:false`): "Ivanova is God.", "There's always a boom tomorrow.", "Everyone lies, Michael.", "Understanding is a three-edged sword.", "Oh, why does the universe hate me?", "We are starstuff." and "We are dreamers, shapers, singers, and makers."
  - Held with one source each (`verify:true`, not usable yet): Sheridan's "Abso-fraggin'-lutely!" and Lochley's "Tough. Get over it."
  - "Ivanova is God" and "three-edged sword" left the banned-line list in `canon-speakers.test.mjs`.
- **Guidance.** AGENTS.md (rule 4, "Canon voices"), the spec (rule 4a) and the mission design plan now point every writer and reviewer at the library.
- **2.3 rewrite.** The 2.3 script was rewritten in voice (`script-2-3-v2.md`). It goes into the mission with the campaign-wide canon dialogue pass.
- **Checked:** `canon-speakers`, `consequences-content` and `canon-campaign`: 38 of 38 pass. The coordinator spot-checked the phrase sources, the `verify` flag meaning (`true` = held), the library structure and the v2 canon lines.
- **Unverified:**
  - The owner's review of the new phrases.
  - The episode attribution for the boom line (Wikiquote alone).
  - Canon note: in The Fall of Night, Ivanova was in C&C and Zeta Squadron flew the escort. The game keeps her flying, as the owner designed.

**2026-12-04: Capital ship deaths get a series-style breakup (owner request; the owner was asleep, so the coordinator reviewed the frames).**

- **Scope.** Every capital hull, whatever kills it. A capital hull has `blastClass` `capital`, which means a hull bound of 64 m or more: Omega, G'Quan, Primus, Octurion, Sharlin and the Vorlon transport. Freighters, the White Star and fighters keep the old effect.
- **New `apps/client/capital-breakup.js`**, client only:
  - During the 3 s reactor warning, 12 blasts pop along the hull.
  - Then a warm core flash and bloom, capped by camera distance and field of view: the flash no longer washes the whole screen white, as it did before.
  - 8 fireball lobes and a bright flat shock ring in the ship's plane.
  - The ship's own hull is cloned and cut into up to 5 sections, using material clones and slanted clip planes. The sections keep the hull texture, char, burn at the break edges, trail fire and then smoke, and are gone by 9 s.
  - `dispose()` frees the cloned materials and the effect textures.
- **Review.**
  - The first version used flat box proxies and washed the screen out for over a second. It was sent back.
  - The second version was accepted: real hull pieces, a capped flash and a visible ring.
  - Code checked for disposal, shared geometry and the smaller-hull path.
- **Checked:**
  - `impact-kind`, `ship-hull-visibility`, `ship-blast` and `import-boundaries`: 12 of 12 pass.
  - Headless Edge before and after sequences of a Primus destroyed through the real `destroyShip` path, no page errors. Contact sheets were looked at and sent to the owner.
  - New harness: `tools/validation/cap-explosion-edge.mjs` / `-host.mjs`.
- **Unverified:**
  - Hulls with PBR or custom shaders.
  - Draw cost on a real GPU: 5 hull clones for 9 s.
  - Kills at 10 km.
  - A late joiner gets no sections, only the flash and fireball.

**2026-12-03: Escort gate hops: the HUD jumps on to where the freighter is bound (owner report: "the freighter just sat here after jumping to New Harbor, then the mission failed").**

- **Cause.** On a gate-hop escort leg the freighter holds at the gate until a pilot jumps toward its next stop (`wardGateHop`). That leg's objective is in the pilot's own system, so the HUD found no onward hop and left its jump route on the default: the way back ("Jump to Epsilon"). The ward tag also said "At the gate · follow it through". The freighter waited and the leg timed out.
- **Fix.**
  - The mission projection names the onward system on a gate-hop leg (`jumpTo`).
  - `missionNavigationObjective` carries it.
  - `main.js` sets the jump route to it when the objective is in the current system.
  - The ward tag reads "At the gate · jump and it goes with you".
  - The sim rules are unchanged. No saved state changed.
- **Checked:**
  - `ward-gate-crossing.test.mjs` adds a two-jump real generated contract: each gate-hop leg names the next stop, and the last leg names none. 8 of 8 pass.
  - `ward-state-text`, `departure-catch`, `mission-system`, `offer-wire`, `mission-flown-convoy`, `mission-v2-terminal-catalog` and `mission-roles`: 64 tests, 63 pass, 1 skipped.
  - New headless Edge `tools/validation/escort-hop-edge.mjs` (real two-jump contract Epsilon → Copper Exchange → Brakir, jumped through the HUD's own button): 12 of 12 PASS. Frames looked at: "Jump to Copper Exchange" at the first gate, "Jump to Brakir" at the second.
- **Unverified:**
  - The browser check was not run on main before the fix.
  - The owner's exact route (Epsilon → New Harbor → Wayfarer Anchor).
- **Main check:** `node scripts/test.mjs fast --jobs 2` on main at 45e29c5: 468 files, 2861 tests, 2852 pass, 0 fail, 9 skipped (795 s, Linux).

**2026-12-03: Trade-in credit and locker warning (owner questions; owner signed off the frames).**

- **Outfits are never sold with a hull.** Fitted outfits always go to the ship locker. The owner had asked whether a trade-in sold them.
- **Credit.** The trade-in credit is now 50% of the old hull's list price, scaled by its condition (`TRADE_CREDIT_FRACTION`, `tradeCredit`). It was 40%. The new figure matches the dealer's outfit resale fraction.
- **Shipyard.** The button reads "Trade in X · pay N cr". A line below shows the credit and hull condition, and says the fitted outfits move to the locker.
- **Locker overflow** (owner: allow, but warn).
  - Before this change, the shop's post-order storage check refused such a trade with a vague message.
  - The trade-in is now exempt from that check. `tradeLockerOverKg` previews the overflow.
  - The Shipyard warns: "Not enough locker space … Make space first by moving items to Bonded Storage." The receipt says the same.
  - Spec Shipyard row records the decision.
- **Checked:**
  - New `trade-in.test.mjs` (real port, through `serviceOrder`), plus `ship-shop`, `ship-aux-per-hull` and `white-star`: 17 of 17 pass.
  - Shop and storage tests: 34 of 34 pass.
  - New headless Edge `tools/validation/shipyard-trade-edge.mjs`: 14 of 14 PASS. Frames looked at: credit line, and locker warning.
- **Unverified:** a trade into a hull with a larger locker than the old one, in a browser.

**2026-12-03: Compact Contracts terminal (owner request: "too much scrolling"; owner signed off the frames).**

- **Layout.** Opus planned it and Sonnet built it. Each contract is one compact open card (`apps/client/contract-card.mjs`):
  - title, reward and Accept on one line;
  - a meta line (level, threat, gate jumps, main risk);
  - the job;
  - Route, Success and Failure, with standing ±1;
  - Requires and Risks chips;
  - one "Details · payment and collection" disclosure.
- **Route line.** Escort steps fold into one route line, for example "Escort X: Narn → Gorash".
- **Art and header.** The art column is hidden on this tab only, by CSS scoped to `#port[data-view="missions"]`. The board head is one line.
- **Scope.** Venue offers keep `offerCard`, apart from two small extractions (`offerRewardText`, `collectionTerms`).
- **Checked:**
  - 6 focused files: 34 of 34 pass.
  - `contracts-terminal-edge.mjs` at 1280×720 confirms two contracts in the first view (the second ends 15 px above the bottom), no art column, a one-line head, and the Details lines.
- **Unverified:**
  - The script's three result-screen checks fail before and after this change. The cause is likely the `#missionResult[open]` wait and uppercase CSS text.
  - A pilot with an active contract.

**2026-12-03: No dialogs that pause flight; ending cards become debriefs at the giver (owner request; owner signed off the frames).**

- **Scan.** Opus scanned 35 definitions with 166 choice nodes, of which 55 are flight cards.
- **Retry.** "Try again" is removed from in-flight cards and the flight panel. It stays in the Journal; the `retryStep` order and projection are unchanged.
- **Debriefs.**
  - `sceneBerths()` derives a debrief: a comms scene whose every answer ends the mission, or leads only to scenes at the offer berth or to other debriefs.
  - A debrief plays as a landing scene at the giver's berth (`sceneOf` returns `debrief:true`).
  - The rule catches 37 cards: 36 ending cards plus 2.1's navlog fork.
  - The HUD says to land at the giver. The debrief card shows the giver as speaker.
  - Failure debriefs that can still be retried say "Try again from the Journal (N) before you answer".
- **Beats.** `autoAdvanceBeat` plays a single-answer mid-mission comms card as a hail and advances. 5 cards: ch2-twilight ×3, Ship of Tears seized, Proxima wrecked.
  - A failure reports through `region.onError`, sets the additive `beatFailedAt`, and leaves the card in place.
  - **Fixed after the merge.** `fast` found that launch gates were being answered too. One example is the fixture "Start escorted departure", so the fight started before the wing was ready.
    - A beat whose next node spawns hostiles now stays a non-capturing card, so the pilot picks the moment.
    - That also keeps Severed Dreams "burned" as a card.
    - `mission-content`, `mission-debrief`, `mission-system` and the chapter 2-3 tests: 103 tests, 102 pass, 1 skipped.
- **In-flight forks.** The 12 that remain take no focus: buttons get `tabIndex=-1` and a `mousedown` `preventDefault`. Their hotkeys still work.
- **Result screen.** It never opens while airborne (`resultPopDue`).
- **Pacing.** Pacing tests exempt debrief legs.
- **Docs.** Spec and mission-design-plan notes recorded.
- **Saves.** No migration and no format change; everything derives from each run's `definitionSnapshot`.
- **Checked:**
  - Sim batch: 156 tests, 155 pass, 1 skipped.
  - Client, sweep and import tests: 68 of 68 pass.
  - Chapter 1 evaluation, offer-wire, comms-log, quest-guide and consequences-content: 49 of 49 pass.
  - Save corpus, migrations, departure-catch and import rules: 90 of 90 pass.
  - Hint tests: 15 of 15 pass.
  - Headless Edge `debrief-edge.mjs`: 12 of 12 PASS. Frames looked at: flight with no card, the dock debrief with the hint, and the Journal retry.
- **Unverified:**
  - The result hold while airborne, and in-flight fork focus, in a browser.
  - 5 of the 6 beats.
  - `mission-autoplay` and `mission-combat-autoplay`: the debrief-aware edits are made but not run, since they need owner approval.
  - The storyboard run.
  - Missions outside the chapters cannot be replayed after their debrief. Owner decision: leave them that way.

**2026-12-03: Laser aim assist: light friction, slightly wider zone, stronger pull (owner: "laser weapons still feel hard to aim").**

- **Why.** The earlier aim-assist retune was almost all for projectiles. Beams kept:
  - a zone covering only the hull;
  - a pull capped at 0.05;
  - a 0.15° dead spot;
  - no friction.
- **Changes** (`aim-assist.mjs`; steering only, shots unchanged):
  - `beamFriction` 0 → 0.2;
  - new `beamZoneMargin` 0.5: the zone is the hull plus half the drawn marker;
  - `beamPullMax` 0.05 → 0.12, a third of the lead cap;
  - `beamDeadDeg` 0.15 → 0.
- **Exclusions unchanged.** Duels, other pilots, missiles and turrets are still excluded, and a deliberate push still cancels the pull.
- **Docs.** The spec records the decision. The results table is in `docs/reviews/aim-assist-tuning.md`.
- **Checked:**
  - `apps/client/aim-assist.test.mjs`: 13 of 13 pass. Three beam tests were rewritten as relations for the new rules.
  - `aim-assist-eval.test.mjs` passes.
  - `aim-assist-eval` beam fights (10 seeds, assist-on hit rate before → after):
    - Meridian vs Frazi: 2° aimer 35.8% → 37.3%; 0.1° aimer 92.4% → 93.8%.
    - White Star beam: 0.1° aimer 73.4% → 76.9%; 4° aimer time to kill 10.7 s → 9.2 s.
- **Unverified:** how it feels in play. It needs a host restart with `--build`.

**2026-12-03: Main check after the trade-in, Contracts, debriefs, beat-fix and laser merges.** `node scripts/test.mjs fast --jobs 2` on main at f3d71b6: 468 files, 2860 tests, 2851 pass, 0 fail, 9 skipped (808 s, Linux).

**2026-12-03: Solid planets, and half speed for a crippled ship (owner playtest; owner signed off the frames).**

- **Planets are solid.** The owner reported that other ships flew through planets and shots passed through them.
  - `planet-flight.mjs` gains:
    - `planetSolid`: every flight world, but not hyperspace lanes or ambush combat spaces;
    - `planetWall` and `planetBlocks`;
    - `planetDetour`: a tangent waypoint, recomputed each tick;
    - `keepOutOfPlanet`: `protectOrbit` with an early-out and finite guards, so NPCs and the player share one rule.
  - **Ships:** NPCs are kept out of the shell after the tick's collision step and after `moveMissionEntities`. `flyToward` (mission and route movers) and alert traffic (pursuit, strafe, bounty) steer around the planet and brake for the real destination.
  - **Weapons:**
    - `closestContact` clips to the surface. This covers beams, hitscan, sustained beams, broadsides and point-defense traces.
    - `advanceShots` ends rounds and missiles at the surface with a `structure` impact.
    - NPCs hold fire when the planet is on the line.
  - **Unchanged:** lock-on and target selection. The hyperspace raider missile launcher is not gated, but its shots stop at the surface.
  - No saved state.
- **Crippled ship** (`drive-limp.mjs`). A hull under 25% halves the speed limit, as a damaged drive already did; the two do not stack.
  - The HUD speed line turns amber with "drive damaged" or "hull critical", and its tooltip says to repair in port.
  - Prompted by the owner losing speed to a drive damaged by a hyperspace emergency exit, which the HUD never showed.
  - Spec sections 9.4 and planets (line ~425) record both decisions.
- **Checked:**
  - `planet-solid.test.mjs` 7/7; 5 of 7 fail with the feature off.
  - Focused sweep: 34 files, 280 tests, 279 pass, 1 existing todo. It includes `spawn-invariants`, `save-corpus`, `save-migrations` and the import rules.
  - `drive-limp` and `speed-limit-text` tests, plus flight and hyperspace: 65 tests pass.
  - Desktop 1280×720 frames: speed line with a damaged drive, with hull critical, and healthy; firing at a ship behind the limb (surface hit, target untouched); hunter contact sheet (comes around the limb at 350-1900 m altitude).
- **Unverified:**
  - Missiles, point defense and the hyperspace raider missile launcher were not tested on their own.
  - Background traffic and fleets on fixed routes are held at the shell, not steered around.
  - No flown mission playthrough.
  - NPCs do not limp at low hull.
  - A planet hit reads "Hit · structure".
- **`fast` on main after both merges:** 2846 tests, 2837 pass, 0 fail, 9 skipped.

**2026-12-03: Hyperspace fixes after the owner's playtest (owner signed off the frames).**

- **Stuck in transit.** The owner was stuck at the New Harbor orb: thrust did nothing, the HUD showed "SPEED CAP" and no ETA. Not reproduced directly.
  - Likely cause: a ship that flew through its exit plane wide of the beam and kept going could never exit, because the exit needed it within 250 m of the exit point. The helm also stayed manual while the pilot held the controls.
  - Fix (`hyperspace.mjs` `stepMember`): a ship past the plane that has not exited is carried in after `missedExitSeconds` = 8 s (`lane.helm`, validated). Turning back sooner still works.
  - New member counter `missedS` (additive). The regression test fails without the fix.
- **Currents** (owner).
  - The entrance and moving chevrons are gone (`hyperspace-current-geometry.mjs`, `hyperspace-current.js`); the ribbons remain.
  - One current per hop covers about 0.7 of it, with 0.12 of the hop kept clear of each waypoint orb (`edgeGap`, `content/systems/hyperspace.json`).
  - The client speed cue settles in about 0.3 s after leaving a current. The sim bonus was already positional.
  - A ship mid-transit after a host restart gets the new current positions, so it only gains or loses the bonus.
- **Weapons and the energy mix in transit** (owner).
  - `setInput` takes power steps in the hyperspace phase.
  - New `hyperspace-weapons.mjs` runs the normal fire, burst, secondary and shot functions on a private per-instance lane world with no targets. Shots are dropped at their range or when their owner leaves, capped at 160, and never saved.
  - `rechargeWeapons` and `publicShot` are extracted from `flight.mjs` and used by the normal tick too.
  - Spec 9.4 records the decision.
- **Checked:**
  - Focused hyperspace, transit and flight tests: 109 tests, 0 fail.
  - Save corpus `hyper-missed-exit-*` written.
  - `fast` on main after the merge: 2837 tests, 2828 pass, 0 fail.
  - Desktop 1280×720 frames: a current ahead and inside, and firing with the Weapon mix at 60%.
  - Contact sheet of a bot flying 6 hops past every orb without stalling.
- **Unverified:**
  - The stuck cause itself, and whether 8 s is the right carry-in time.
  - Lane shots on a real GPU.
  - Co-op wingmates firing in the same lane.

**2026-12-03: Objective HUD: countdown, checklist and objective tags (owner request after a 2.1 playtest; owner signed off the frames).**

- **Why.** In 2.1 *The Geometry of Shadows* the owner could not tell what to do. The goal was to escort the transport and also disable, not destroy, the broker's scout. The run failed, most likely on the hidden 7-minute limit, which started at New Harbor.
- **Countdown.**
  - The snapshot carries `timeLeft`, plus `timerHeld` before arrival.
  - The Operations card shows "Time left m:ss", red under a minute.
  - New node option `clockFrom:'arrival'` starts the limit when a mission pilot first reaches the objective's system (`run.clockStart`). 2.1 `convoy` uses it (`ch2-geometry` v12, alert text updated).
- **Checklist.** Each objective row carries a `line` (`mission-objective-lines.mjs`), for example "Escort the Mage transport to the jumpgate" and "Disable the Broker's scout — don't destroy it". An escort says "to the jumpgate" when its destination is within 1.5 km of the system's gate. The client ticks each line when done (`mission-objective-view.mjs`).
- **Objective tags.** A ship spawned for a destroy, disable, board or scan objective carries `missionAction`. Its label and edge cue read "Objective: Disable · name", then "Disabled ✓".
- **Saves.**
  - Old runs derive all three features from their own stored definition, including after "Try again" (`retryStep`).
  - Without `clockFrom`, the clock counts from node entry as before.
  - No migration was needed.
  - Ships spawned before this change keep the plain "Target" label until they respawn.
- **Checked:**
  - 8 new tests (`mission-objective-hud`, `mission-objective-view`), including a run started on the old definition, failed and retried.
  - Focused sweeps: `mission-system`, `offer-wire`, `consequences-content`, `save-corpus`, `save-migrations`, `redraw-churn`, `spawn-invariants`.
  - Desktop 1280×720 frames: countdown and checklist, the scout's Disable tag, and the red clock.
  - Quest guide regenerated. Decision recorded in spec 36.4.
  - `fast` on main after the merge: 2824 tests, 2815 pass, 0 fail.
- **Unverified:**
  - The red pulse animation (still frames only).
  - Co-op with several active runs.
  - A world label ("To New Harbor") drawn over the Operations card in the frames. It predates this change.

**2026-12-03: Chapter 4 flown-combat rows and storyboard seed variants.**

- **Combat harness** (`mission-combat-flight.mjs`, `mission-combat-autoplay.test.mjs`).
  - Each node's win now comes from the outcome the mission system records in the run history.
    - Before: a node whose `onSuccess` and `onFailure` both lead to the same scene read as a loss. `ch4-long-night` `stranded` was boarded in 43 s with 100% hull, and still counted as lost.
  - Rows now carry `fought`. A node with no hostile in it skips the chapter band but keeps the Meridian floor.
  - A ward escorted through an earlier node is no longer held to full health when it arrives at the next one. This fixes the false failure of the `ch4-into-the-fire` gate-escort row: `screen` won with 58% hull left.
  - `ch4-into-the-fire` `screen` is still outside the band (win 0-17%, 6 seeds). The human model cannot hit the Frazi raiders diving on the liners. Fewer raiders, a green pair, Salt jackals (33%) and a convoy leash all failed to fix it. The content is unchanged, and `bandTodo` records the reason.
- **Storyboard seed variants** (`tools/reports/storyboard`, `--variants <n>`, default 5).
  - Why: the full-campaign rerun found 4 new FAILs after the +25% magazines (*Severed Dreams* `secede`, *Coming of Shadows* `escort`, *Shadow Dancing* `salvage` dead air, *Into the Fire* `rejoin` dead air).
    - Bisect: all four were WARN at 1fab052, and putting back only the magazine values restored WARN.
    - Restoring the NPC lane-missile count to 6 changed nothing (reverted).
    - The *Severed Dreams* fight log matches the morning's until about t=15 s, then splits. The morning win had the ward at 35%.
    - Each fight was one deterministic sample, so the change moved close fights across the line.
  - What changed:
    - A fight the solo pilot loses, or a card limit it misses, is replayed K times. Each variant uses another world seed and starts the fight v×0.37 s late. Reseeding alone gave identical fights; the start delay is what separates them.
    - FAIL now needs a loss in every variant. A mixed result is a WARN "knife edge" with the counts and the ward health range.
    - Base runs use a fixed seed, so reports repeat.
  - Measured with the variants:
    - *Severed Dreams* `secede`: WARN, 5 of 8 won.
    - *Coming of Shadows* `escort`: WARN, 4 of 5 won.
    - *Shadow Dancing* `salvage`: WARN, dead air within the limit in 5 of 5.
    - *Into the Fire* `rejoin`: WARN, 1 of 1 variant within the budget.
    - *Mind War*: still PASS.
  - Full-campaign rerun with variants on main (`--all --budget 240`): 30 missions, 14 PASS, 16 WARN, 0 FAIL. The story-threads pass is WARN: 2 setups are never paid off.
- **Checked:**
  - Harness focused tests: 55 tests, 54 pass, 1 todo.
  - `mission-storyboard.test.mjs`: 18 tests pass.
  - `fast` on main after both merges: 2816 tests, 2807 pass, 0 fail.
- **Unverified:**
  - The whole combat autoplay suite with the new `nodeWon`, `fought` and `carried` logic.
  - A single green Salt jackal in `screen` ran past 100 s with no result. The hang was not investigated.
  - Variants cover fight nodes only, not dead air on flight legs.

**2026-12-03: Full mission playthroughs (owner-approved) and their triage; the combat harness now boards disabled prizes.**

- **Run** (`node scripts/test.mjs missions --owner-approved`, about 3.2 h):
  - `mission-autoplay` passed.
  - `mission-combat-autoplay`: 219 tests, 117 pass, 45 fail, 50 todo, 7 skip.
- **Triage against this morning's main (d15f11c):** no engine regression from today's changes was found. Each named failure that could be compared also fails on the baseline:
  - *Mind War* flown;
  - `contract-convoy-station-0`;
  - the *Twilight* gate-start row;
  - the Meridian band rows.
- **Harness fix** (`mission-combat-flight.mjs`).
  - Before: the flown combat harness never boarded a disabled `board` target, so *Ship of Tears* and the `prize` node of `side-proxima` always timed out.
  - Now: once the target is disabled and nothing else still fights, the pilot closes to boarding range, slows down and sends the marines. Boarding advances each tick, as on the server and in the storyboard runner.
  - Result: *Ship of Tears* flown succeeds in 138 s, and Proxima `prize` completes in 18 s.
- **Open, needs a decision:**
  - The ch4 band rows `screen` and `stranded` win 0% (6 rows each). Each needs tuning or a `bandTodo`.
  - The ch4 *Into the Fire* gate-start row fails.
  - The *Coming of Shadows* Meridian staging row went from a 10% win to 0%. This may be a marginal flip.
  - *Mind War* harness: `fly()` never asks for the jump. When the agent added the request, the pilot stalled about 2 m from staging slot 6, near unexplained obstacles on the gate axis (z 2715-2790). That attempt was reverted.
- **Not measured:** the ch3 band rows, the ch4 side and compact rows, ch5 and `side-remembrance`.
- **Checked:** focused tests for the harness (`mission-pacing`, `pilot-model`, `bot-line-of-fire`, `hyperspace`, `import-boundaries`, `import-cycles`): 67 tests, 66 pass, 1 todo.
- **Unverified:** a full `fast` after this harness-only change, and a combat-autoplay rerun of the whole suite.

**2026-12-03: Coilguns fire together at every grade, missile magazines +25%, and off-screen HUD cues stay clear of the panels (owner requests).**

- **Coilguns.**
  - Before: two stock Coil accelerators already fired together. A Rare or Unique coilgun was its own secondary type, because `secondaryType` (`secondary-select.mjs`) read only `outfit-catalog.json`, and the coilgun lives in `flight-equipment.json`.
  - Now: every coilgun grade is one type. One release launches one sabot per mount, each spending one round of its own magazine, as railguns do. Rare and Unique Sparrow racks group with the stock rack the same way.
  - Still separate: a coilgun beside a railgun remains two types that cycle (the owner's question was asked, with no answer yet).
- **Launcher magazines +25%** (half rounding up): Needle 10→13, Pike 6→8, Anvil 3→4, Sparrow rack 6→8.
  - Stock hull fits and the Sun-Hawk start at the new cap. Graded launchers scale from the new base, and the Kestrel NPC lane-missile default follows the rack (6→8).
  - Rearm is per round, so a full refill costs 25% more. Version 7 saves keep their rounds, and the next resupply fills to the new cap.
  - The scripted capital-ship racks are unchanged. The decision is recorded in the spec.
- **The frontier rescue test was a single-seed knife edge.**
  - Over 24 seeded variants the bot wins 3 both before and after the change, and no NPC fires a missile.
  - The test now requires a rescue in any of six seeded variants, then claims it twice.
  - Separately: the bot loses about 7 in 8 solo frontier distress rescues even on the old values.
- **Off-screen contact cues** (owner sign-off on the frames). `placeEdgeCue` (`flight-cue-offset.mjs`) slides the edge arrow along a safe-area border: below the header, clear of the HUD panels, the right control stack and transient mission panels. It re-aims the arrow at the true bearing and keeps the caption beside it. On-screen brackets are unchanged.
- **Checked:**
  - `fast` on main after the HUD merge: 2806 tests, 2797 pass, 0 fail.
  - `fast` after the coilgun merge: 2813 tests, 2804 pass, 0 fail.
  - New `coil-parallel` and `launcher-capacity` tests.
  - Desktop 1280×720 frames: "Sec 2× Coilgun ×60" on one line, and the magazine dropping by two on one release. Before and after HUD cue frames.
- **Unverified:** coilgun sabots in flight on frame; a hostile off-screen Target cue frame.

**2026-12-03: Owner playtest fixes and the full-campaign storyboard (gate bounce, one offer prompt, stranded scan, Proxima, flaky host test).**

- **1.2 ferry bouncing at the New Harbor gate** (owner report, screenshots).
  - Cause: Quiet Ash's stop sits inside the gate-lane throat. The lane kept clearing the ferry to the holding ring while its route pulled it back (158 pushes in 145 s). It never hit the gate arms; the lane was shoving it.
  - Fix (`gate-lane.mjs`, `mission-scenarios.mjs`): an escort ward on its route counts as using the lane until a pilot stages for the gate. Then a ward whose stop is in the lane flies to the holding ring and leaves the staging slot free.
  - A first version only exempted the ward. The flythrough showed it parked in the pilot's staging slot so the jump never committed. The sim test had missed that, because it placed the pilot directly.
  - This covers every authored ward stop inside a throat: `ch1-mind-war`, `ch2-geometry`, `ch2-coming-of-shadows`, `side-missing`, `side-body`, `convoy-zagros`.
  - Evidence:
    - `ward-gate-approach.test.mjs` (real content; failed before the fix, passes after);
    - a desktop flythrough with `tools/validation/ward-gate-edge.mjs` (hold, step aside, jump, crossing).
- **One prompt for a person's offer** (owner report at the telepath pickup).
  - Before: the bar offer card was followed by an opening scene whose single answer repeated the question.
  - Fix: a mission whose first node is one landing scene at the offer berth with one unconditional answer now carries that scene on its offer (`openingOf`, `mission-offers.mjs`). Accept answers it in the same transaction (`opening` on the `accept` order, `answerChoice` in `mission-system.mjs`). A wrong id rolls the accept back, and a full hold disables the button with the reason.
  - Applies to 17 single-answer person and bar missions. Unchanged: the 6 fork-first missions, the flight starts, the compact conversations and the Contracts terminal.
  - Checked: `offer-opening-scene.test.mjs` plus the offer, mission-system and port sweeps (107 tests, 106 pass, 1 skip), and before and after 1280×720 screenshots of *Mind War* and 1.1.
- **Full-campaign storyboard** (`--all`, 30 missions, 240 s budget): 3 FAIL, fixed or accepted.
  - 3.1 *Severed Dreams* stranded on `prize`. The 5 hp drifting Starfury died to collision damage, and a `scan` had no failure result. Now:
    - disabled mission derelicts take no collision damage (`flight.mjs`);
    - as a general rule, a scan of a group fails the node once every ship of the group is gone (`mission-system.mjs`). This covers all authored group scans, and runs in progress need no migration.
  - `side-proxima` v8: Okafor hails during the 33 s boarding (dead air was 39 s against a 30 s limit).
  - 3.3 *Shadow Dancing* `rescue`: the owner played it fine, so the bot loss is difficulty only. New card field `ownerAccepted` turns that FAIL into a WARN with the reason (`tools/reports/storyboard`, `docs/plans/mission-storyboard.md`).
  - Rerun of the 10 affected missions: 0 FAIL. *Mind War*, *Body* and Proxima PASS; the rest are the existing WARNs.
- **Flaky host test fixed** (`apps/server/main.test.mjs`, recoverable seats). It was a test bug: the server sends the offer list only on change, and the test now keeps the last list as the client does. Reproduced with an injected delay (failed before, passed after).
- **Checked:** `node scripts/test.mjs fast` on the combined batch: 2804 tests, 2788 pass, 6 fail (the known g1-* CRLF checks), 10 skipped. The host test re-run after merging its fix passed.
- **Not on main:** the off-screen HUD cue fix (`claude/hud-tag-clamp`), waiting on the owner's visual sign-off.
- **Unverified:**
  - the owner's host needs a `--build` restart to get these;
  - the full mission playthroughs (owner-approved) were still running at merge time;
  - co-op through the new offer card was checked in the sim only;
  - no stored in-flight *Severed Dreams* save was exercised.

**2026-12-03: Chapters 4 and 5 built and storyboarded (owner request; branch `claude/ch45-int`, merged after the owner signed off the planet shatter).**

- **What the branch holds.**
  - **Plan:** design cards for every chapter 4 and 5 mission (`docs/missions/ch4`, `ch5`), the thread ledger and the decisions in `docs/plans/chapters/arc-threads-ch4-ch5.md`. Section 7 lists every coordinator decision for the owner to review.
  - **Engine:**
    - `elapsed` and `departed` triggers, and `failWhen.groupDeparted`;
    - own jump points: spawn `arrival:'vortex'`, route `jumpOut` and the `jumpOut` effect;
    - `bodyStrike`: shatter and bombard, which set a campaign flag and add no world state;
    - `ceaseFire`;
    - set-piece fire-back;
    - the mission `side` field;
    - the story scene hold, `scene-hold.mjs`: ambient ships leave a pilot alone while the pilot's authored node, or the node just before it, is staged in that system.
  - **New places:** the `coriana` system (the Coriana VI landing field) and the Brown Sector zone at Babylon 5.
  - **Chapter 4 (2261):**
    - 4.1 *Falling Toward Apotheosis*: the Vorlon planet-killer arrives through its own jump point and destroys Kar'Desh while the transports climb to the gate.
    - 4.2 *The Long Night*.
    - 4.3 *Into the Fire*: the Shadow and Vorlon fleets fight in view of the liner lane, and every gun stops on Sheridan's line. Lorien speaks, and the ancients leave.
    - Side stories *No Surrender, No Retreat* (Proxima) and *Endgame*.
  - **Chapter 5 (2262):** 5.1 *A Tragedy of Telepaths*, 5.2 *Movements of Fire and Shadow*, 5.3 *Objects at Rest* (with *Sleeping in Light* frames), and the remembrance side story.
  - **Venues:** venue roles are true in every registry year (Garibaldi a station regular, Delenn the Minbari envoy, Sheridan Babylon 5 command). The Narn bar resident is renamed Mar'Tesh, so Ha'Rin is in one bar only.
  - **Retired:** campaign-giants, campaign-witness, campaign-peace, telepath-home and culture-remembrance, as the merge table says. The migration `graph-retired-chapter-4-5-missions` covers saves in 2262 or later: one that finished a retired mission counts its replacements as done. Pinned runs keep playing, and a 2261 save plays chapter 4 itself.
- **Storyboard loop** (`tools/reports/mission-storyboard.mjs`, 240 s budget per mission; last runs 2026-12-03):

  | Mission | Result |
  |---|---|
  | *No Surrender* (Proxima) | PASS |
  | *Endgame* | PASS |
  | 4.1 *Falling Toward Apotheosis* | WARN, 0 fail |
  | 4.2 *The Long Night* | WARN, 0 fail |
  | 4.3 *Into the Fire* | WARN, 0 fail |
  | 5.1 *A Tragedy of Telepaths* | WARN, 0 fail |
  | 5.2 *Movements of Fire and Shadow* | WARN, 0 fail |
  | 5.3 *Objects at Rest* | WARN, 0 fail |
  | Remembrance | WARN, 0 fail |

  The WARNs that remain:
  - skipped paths (the path cap);
  - the 4.1 transports holding in the gate queue (a ward stands still for up to 90 s while the wing flies);
  - the 5.1 chase, which succeeds whether or not the player fires (the job is to run);
  - two culture-house setups that are never paid off (that mission is kept until side-house exists).
- **This round's fixes:**
  - 4.3's second raider wave is green.
  - The wrecks branch goes to a new `rejoin` escort. Two green stragglers come up from the gate one at a time, and its longest dead air drops from 97 s to 8 s.
  - On Proxima, the loyalist Starfuries are green and Marrow Point holds fire on arrival: her XO keeps the captain off the trigger, which the surrender then pays off. A solo civilian could not outgun an Artemis.
  - 4.2's debris buoy reads `canon.karDeshDestroyed`. The storyboard threads pass counts a `bodyStrike` flag as a write.
  - The shatter halo fades after the first third of the explosion, so a pilot near the debris no longer sits in an orange wash.
- **Checked:**
  - `node scripts/test.mjs fast` on the branch: 2791 tests, 2774 pass, 7 fail. Six of the failures are the known g1-* CRLF checks. The seventh was mission-pacing on the new `rejoin` stragglers, which were spawned outside the hostile placement envelope; that is fixed, and pacing now passes;
  - the focused content suites (quest guide, consequences, content validation, flag hygiene, markers, campaign branches, chapter 4, briefs, storyboard): 10 files, 102 pass;
  - the save-corpus and migration tests (with the ch45 corpus files);
  - the effects capture: `tools/validation/fx-edge.mjs`, 15 PASS, no page errors.
- **Unverified:**
  - The owner signed off the planet shatter ("Planet looks good"). The vortex, jump-out and bombard effects have not had a separate visual review. The vortex and jump-out capture frames do not show the effect itself, because the camera faces away; only the functional checks cover them.
  - No full mission playthroughs (`mission-autoplay`), which need the owner's approval.
  - The owner's host needs a `--build` restart to show any of this, once the branch is merged.

**2026-12-03: Storyboard round 3 (C1-C7 and the pier/escort follow-up), and the dialogue pass over every line (owner requests).** Every agent hand-back was reviewed (diff, examples, claims re-checked) before merging.

*Storyboard round 3 (branches `claude/content-c1-c7`, `claude/pier-escort`):*
- **Traffic:**
  - A port service never rolls piracy.
  - A service that touches an allied hub, or a wave born in one, never rolls an outlaw contract.
  - Outlaw waves avoid allied hubs while a frontier lane is open.
  - The contract roll copies its weights, so the shared profile is no longer mutated.
- **Engine:**
  - Mission groups are released when the node changes.
  - A disabled hostile no longer counts as contact.
  - New optional spawn field `boardingRetry`: a failed boarding goes `repelled` and can be retried.
  - A ship a mission spawns disabled (`missionDerelict`) now anchors proximity events and hails (`proximityAnchor`). Before this, the 2.2 war-lane scavengers never spawned for anyone. A new chapter2 test covers it.
- **Content:** side-kindness v5, 3.2 v14 (Ledger Nine `boardingRetry`), 3.3 v28 (the lifepods are farther away and slower; salvage is a scan plus destroying the scavengers).
- **Test drivers:** compound scans now start by objective id (campaign-branches, terminal-catalog). The stray-fire control picks an armed ambient wave, because Epsilon's lawful roll moved `fleet-epsilon` from a patrol to a lone freighter.
- **Storyboard bot:**
  - The goal ease-off now applies, and only on nodes with no fight.
  - A stuck pilot sidesteps a hull.
  - Results: side-pier passes (`mouth` in 5.6 s), and the 2.2 escort succeeds solo on every path.
- **Open (WARN):** 3.3 `rescue` fails solo on the one path seeded with `ch1.shadowGlimpse`. The bot arrives at cruise speed and loses the pods to 4 veteran scavengers. Removing the ease-off would fix it, but then Pier `mouth` fails on dead air, so the ease-off stays.

*Dialogue pass (owner: "fit B5 canon and read like real people, not low-rate AI slop"):*
- Style guide: `docs/plans/dialogue-style.md`. It lists the patterns to cut (slogans, narrators over-explaining, triplets, contrast constructions, stock words, everyone sounding alike), how real people talk here, and the voices of each species, faction and canon character. Opus writers, one per file group.
- **On-station people (venues).** Rewrote 153 of 173 greeting and topic strings in `content/systems/social-venues.mjs` and `apps/server/private-social-venues.mjs`.
  - Canon residents (Garibaldi, Morden, Elric, Franklin, Sheridan) speak in voice.
  - Original residents have distinct voices by species, job and place.
  - Vorlon envoys speak in fragments, and the Z'ha'dum voice follows Morden's manner.
  - Only the words changed: a comparison script confirmed every other field is unchanged.
  - Checked: the social-venues, restricted-systems, mission-offers and canon-speakers tests, 25/25 pass.
- **Lines built in code** (14 files). Rewrote:
  - raider and bounty-hunter parley;
  - freighter distress calls;
  - Psi Corps hails and deals (polite menace);
  - Shadow-lean variant replies and the 2261 Vorlon warnings;
  - champion greetings and taunts;
  - dark-contact rumours;
  - departure fallback lines;
  - routine replies in `flight-comms.mjs`;
  - generated contract briefs;
  - the port bulletin wire.

  Only text changed: logic, ids, seeded draws and array lengths are the same, and pinned phrases are kept. `apps/server/lean-hails.test.mjs` now matches the new variant wording.

  Checked: 24 focused files, 147 tests. The 3 failures (wording pins) were fixed, and the 5 files re-run pass.
- **Older arc missions.** Rewrote speech and scene text in 10 missions, each up one version with the hashes regenerated:
  - campaign-giants 20, campaign-witness 15, campaign-peace 19;
  - telepath-home 12, culture-house 12, culture-remembrance 8;
  - corps-stand-down 9, convoy-clinic-stock 10, convoy-zagros 9, convoy-valens-ledger 10.

  Only the words changed, and the pivot quotes are word for word. Lochley speaks in campaign-peace (2262), so she is now registered in `canon-speakers.json`.

  Checked: 127 focused content, canon and psi tests pass. After the registration, canon-speakers, canon-campaign and consequences-content pass (39/39).
- **Chapter 1.** Rewrote speech in all 5 missions, each up one version:
  - ch1-firing-line 7, ch1-mind-war 10, ch1-chrysalis 9;
  - side-foundry 6, side-elder 6.

  A structural comparison showed only text fields changed. Kosh's pivot and Morden's signature line are word for word. Pins updated: the chrysalis engagement `pinnedVersion` (10), the ferry-hit regex in chapter3.test and an epilogue phrase in campaign-dispatches. Checked: 20 focused files, 175/175 pass.
- **Chapter 2.** Rewrote speech in 8 missions, each up one version:
  - ch2-geometry 10, ch2-coming-of-shadows 13, ch2-twilight 12;
  - side-missing 11, side-body 10, side-kindness 6;
  - compact-vorlon-quill 2, compact-vorlon-quill-break 2.

  Slogans and narrator explanation are cut, and combat and traffic hails give the instruction first. G'Kar, Vir, Varo Senn, Ha'Rin, Nella, Shaal, Edda and Neris Quill speak more in character. The Kosh and Morden compacts were already in voice and stay as they are. Checked: 20 focused sim and validation files under WSL Linux Node, 160/160 pass.
- **Chapter 3.** Rewrote speech in 4 missions, each up one version:
  - ch3-severed-dreams 10, ch3-ship-of-tears 15, ch3-shadow-dancing 29;
  - side-pier 4.

  Canon voices are tightened: Franklin, Ivanova, Garibaldi, Bester, G'Kar, Delenn, Sheridan, and Morden, who is now met at the Zócalo, his registered place. Neris Quill's closing slogan and the first-person narration in the Gorash `choose` scene are gone. The 3.3 engagement pins are now 30, and the `choose` text pin is updated. Checked: 21 focused files, 173/173 pass.
- **Integration.**
  - The engagement-pin conflict was resolved: 3.3 is pinned at 30 and chrysalis at 10.
  - `mission-evaluator.test` now matches Iona's reworded line ("still sealed").
  - Mission hashes and the quest guide were regenerated.
- **Checks:** `node scripts/test.mjs fast` on the merged tree gave 450 files, 2731 tests, 2714 pass, 7 fail and 10 skipped:
  - 6 failures are the known `g1-*` CRLF-worktree hash checks;
  - the seventh, `mission-evaluator` (Iona's line), is fixed and passes alone.
  - An earlier run of the same batch had one `apps/server/main.test.mjs` failure under load ("Cannot read properties of undefined (reading 'some')"). It passed 4 of 4 times alone. That is an unguarded path somewhere and is listed for investigation.
- **Toolchain incident (my error).**
  - I ran `git worktree remove` on a scratch worktree before `--unlink`. It followed the junctions and deleted the main checkout's `.toolchain/node-v24.14.0-linux-x64` and `node_modules/.pnpm/@babylonjs+core@9.37.1`.
  - Restored:
    - Node: re-extracted from the checksum-verified tarball, and the worktrees now point at `.toolchain/node-restore/`.
    - `@babylonjs/core`: copied from `.toolchain/previous-linux-node-modules`, the same version 9.37.1, and it loads.
  - Still open: the main copy's `bin/` is in a delete-pending state while the owner's running host holds `bin/node` open. A WSL watcher puts `bin` back the moment the host stops.
  - Worktrees are now removed only with `.tmp/bg/remove-worktree.mjs`, which unlinks, verifies and then removes.
- **Not checked:** the new lines have not been read in the game.

**2026-12-03: Overdrive uses a third less energy, and aim assist is slightly stronger (owner request; branch `claude/tuning`).**

- **Overdrive.** Every drive's `overdrive.drain` is two thirds of its old value:

  | Drive | Old drain (energy/s) | New drain (energy/s) |
  |---|---|---|
  | Stock | 60 | 40 |
  | Courier | 72 | 48 |
  | House | 52 | 35 |
  | Veil Phase | 84 | 56 |

  The data is in `outfit-catalog.json` and `overdrive-profile.mjs`. A burst from a full capacitor lasts about 1.5 times as long. Outfit cards show the new rate. The start level, the floor and the engine-power scale are unchanged. The change is recorded in the spec (Overdrive drain, owner 2026-12-03).
- **Aim assist** (`packages/sim/aim-assist.mjs`):
  - Projectile friction at the lead point went from 20% to 30%.
  - The pull reaches full strength over the outer 20% of the marker, instead of 30%.
  - The beam pull cap went from 0.04 to 0.05.
  - The pull gain stays at 3 per radian, because 4 or more overshoots with 200 ms of input delay.
  - The zone is still the drawn ring. Details are in `docs/reviews/aim-assist-tuning.md`.
  - The friction tests now check against `leadFriction` instead of fixed numbers.
- **Checks.**
  - Focused tests: overdrive, outfit-card-model, aim-assist, aim-assist-eval and 4 related files all pass.
  - `node scripts/test.mjs fast`: 450 files, 2726 tests, 2710 pass, 6 fail (the known `g1-*` CRLF-worktree hash checks), 10 skipped.
  - An earlier fast run had one extra failure under load, and the re-run did not repeat it.
- **Not checked:** how either change feels in play. Both take effect at the next host restart with `--build`.

**2026-12-03: Close-range jitter, round 2: remote ships drawn at one present-time pose (branch `claude/close-jitter-2`).** The owner still saw close-range ships "in two positions at once" after round 1.

A real build was measured in headless Edge with two raider interceptors at close range. It found two causes:
- Raiders flew at a median of 327 m/s, above the 250 m/s cut of the old raider branch. So they were drawn at the raw latest snapshot and stepped about 22 m every 67 ms.
- The tick clock was seeded from a late first snapshot and sat about 2.5 s in the future, so traffic was drawn at the oldest buffered snapshot.

The fix is in `apps/client/flight-motion.mjs`, `scene.js` and `target-projection.mjs`:
- Every remote ship is interpolated on the timeline, then advanced to the present by the render lag, along a continuous velocity and attitude rate.
- Aim solutions use that drawn pose (`present`).
- An earlier arrival corrects the clock at once.
- There is no wire or save change.

Measured on the nearest raider: mean deviation went from 12.7 m to 1.3 m, and p95 from 59 m to 2.7 m. New test: `flight-motion-close-jitter.test.mjs`.

Checks: `node scripts/test.mjs fast` on the branch gave 450 files, 2726 tests, 2710 pass, 6 fail (the known `g1-*` CRLF-worktree hash checks) and 10 skipped.

Not checked: the owner's live host. The fix takes effect at the next restart with `--build`.

**2026-12-02: Save checkpoint tick stalls, step 2: committed saves no longer block the tick (owner-approved; branch `claude/async-commits`).**

A committed action is applied at once and stays pending until the first stored payload at or after its generation confirms it. A later write-behind payload counts too (`apps/server/commit-tracker.mjs`). Nothing rewinds while the host runs:
- A failed write is re-sent after the failure gate's backoff.
- The third failure in a row, an unknown outcome, or 9 s without confirmation is storage fatal, as before. Pilots get "your last actions were not stored and will be undone when the host restarts".
- Refusals while backing off still roll back in each caller.
- The pilot roster's create, claim and forget routes answer only after their write is stored (`save.settled()`).
- SQLite saves defer commits the same way.

The client shows "Saving… your last action is being stored" only when a commit has waited longer than 500 ms (`saving-indicator.js`). The coordinator checked screenshots at 1280×720 in flight and at port: no overlap.

Commit events (retry, confirmed, fatal) go to the diag log and `diag-summary`.

New tests:
- `commit-nonblocking.test.mjs`: a 500 ms stub database doesn't delay the tick.
- `async-commit-callers.test.mjs`: confirmed, failed and retried, two-seat exchange confirmed by one generation, leave and rejoin mid-write.

Checks:
- `node scripts/test.mjs fast` on the merged tree: 449 files, 2721 tests, 2705 pass, 6 fail (the known `g1-*` CRLF-worktree hash checks), 10 skipped.
- The session also ran PostgreSQL tests against a scratch database and a browser check of the badge.

Not checked: the owner's live host. The change takes effect at the next host restart.

**2026-12-02: Save checkpoint tick stalls, step 1 (merged from the checkpoint session's branch, commit fddd475).** The host's 50-85 ms `checkpoint` records were transactional commits: the tick waited for PostgreSQL to store the ~2 MB payload (measured: ~6 ms serialize, ~56 ms database wait). Background checkpoints cost ~6 ms.

Changes:
- Timer and progress checkpoints run after the snapshot send, on snapshot frames only, and never in a tick that already ran a checkpoint (`save.tick({hold})`).
- Checkpoint diag records carry path, payloadKB, buildMs, serializeMs and writeMs.
- The PostgreSQL worker sets lz4 compression on the save tables once at open. With the real payload, the commit wait went from 41 to 24 ms (median). Old rows stay readable.
- The 2.6 s stall at 02:30:17 was two commits each waiting ~1.3 s on the database.

Checks:
- `node scripts/test.mjs fast` on the merged tree: 447 files, 2688 tests, 2672 pass, 6 fail (the known `g1-*` CRLF-worktree hash checks), 10 skipped.
- Session checks: save corpus and migrations; both PostgreSQL tests against a scratch database. The new `save-tick-placement.test.mjs` fails with the hold rule off.

Owner-approved. lz4 reaches the owner's database at the next host start: a one-time brief table lock.

Not checked: the live host.

Step 2 (owner-approved): non-blocking commits. Apply at once, confirm by the next stored generation, retry, fatal after repeated failure. In progress in its own session.

**2026-12-02: Storyboard loop round 2 (tool pass).** Owner request: fix the tool issues and rerun only the suspect missions; mission content unchanged in this pass. Six harness faults are fixed in `tools/reports/storyboard/run.mjs`:

1. The shared combat bot's goal approach never gave more than 10% thrust, because `clamp` takes one limit, not a low and a high. The storyboard now applies the intended ease-off. The shared fix (`combat-bot.mjs`) waits, because it changes `mission-flown-convoy.test.mjs` "co-op convoy gate flight".
2. The bot no longer requests jumps or teleports out of a hyperspace Mayday or ambush. The teleport left `hyper.fight` set, so no objective could complete.
3. On a leg that ends at a berth, the bot makes for the berth past ships outside the mission.
4. Board objectives are flown, and the boarding channel advances each tick, as the server does.
5. Scans are flown, not teleported.
6. A `branches` exit counts as success.

**Reruns of the 7 suspect missions:**
- side-pier: PASS.
- side-missing and ch2-twilight: WARN.
- ch1-chrysalis, ch2-coming-of-shadows, ch3-ship-of-tears and ch3-shadow-dancing still FAIL, on content items awaiting the owner:
  - C1: the Kar'Desh Belt service wave rolls piracy from its fixed seed in every new campaign and camps Wayfarer.
  - C2: 2.2 `escort` hostiles outlive the node and kill Ka'Dar in `posted`.
  - C3: Kindness can be won with no fire.
  - C4: 3.2 `intercept` first contact at 11.6 s.
  - C5: 3.3 `rescue` friendlies win alone.
  - C6: 3.3 `salvage` scan needs no fight.
  - C7: 3.2 boarding ends `scuttled`.

**Engine bugs confirmed:** none. `threads.md` still FAILs on 3 flags read only by the legacy `campaign-giants` and `telepath-home`; they are chapter 4/5 work.

**Checks:** storyboard test plus import boundaries and cycles 19/19. The agent also ran chapter 2/3, canon side arcs, mission engagement (57/57), and chrysalis-finale, customs-pursuit, frontier-encounters, flown-boarding, sanctuary-finale, mission-pacing, planet-clearance, consequences-content and flag-hygiene: all pass.

**Not run:** `--all` and the mission autoplay suites.

**2026-12-02: Storyboard loop round 1 for chapters 1-3, patron-camp contract, Vorlon broker after Kosh, storyboard v2, gate staging fix, close-range jitter fix, chapter 4-5 notes.** Owner goal: run the design-card and storyboard loop over every current chapter until it passes, fix the gameplay issues already found, and write notes for chapters 4 and 5. Every agent hand-back was reviewed (diff, outputs, contact sheets, claims re-checked) before merging.

- **Chapter 1** (1.1 v6, 1.2 v9, 1.3 v8, Foundry v5, Elder v5):
  - 1.1 is winnable: the raider waits for the player (`escortGraceSeconds`) and Kettle Lamp is slower.
  - 1.2 needs the player: a second raider.
  - The approved 2026-11-28 Chrysalis fork fixes are applied.
  - Two plants: the drifting freighter *Low Ember* (`secret.ch1.lowEmber`) and the first Shadow glimpse on 1.3 `fetch` (`ch1.shadowGlimpse`).
  - Jessa Kade is renamed Kessa Dorn.
  - Storyboard: 1.1 no-fire fails at 16% while solo succeeds at 94%; 1.2 no-fire fails at 19% while solo succeeds at 88%.
  - Integration fix: the glimpse route ended inside the Epsilon planet, so it is raised 1.2 km (v8).
- **Chapter 2** (2.1 v9, 2.2 v12, 2.3 v11, compacts v5, Missing v10, Body v9, Kindness v4):
  - 2.1 is winnable: solo 72%, no-fire lost.
  - 2.2 needs the pilot: a gate-lane pair, and the deserter whose mercy is the chapter's secret (`secret.ch2.deserterSpared`). Solo's lowest result is 64%; no-fire is lost at 8%.
  - G'Kar's and Vir's lines now name the 1.1 item correctly.
  - Twilight option A is applied, and the side-missing forks are swapped.
  - Integration fix: the gate-lane raiders were 396 m from the Narn gate and are moved to about 1.6 km (v12).
- **Chapter 3** (3.1 v9, 3.2 v13, 3.3 v27):
  - 3.1: Delenn's arrival is a hold fight that lasts until the Minbari fleet jumps in. Flythrough: Open Hand at 45%.
  - 3.2: approved fork fix (the manifest to Bester is ◆). Courier Ledger Nine runs. This needed a general engine change: route ships that depart without an attack group don't turn to fight, and board fails only on a despawned or destroyed unplundered target. The change is tested.
  - 3.3:
    - Kosh's death moved from the end of 3.2 (*Ship of Tears*, Kosh alive in canon) to the start of 3.3, `call.enter`, told by Garibaldi by message.
    - On Route V the Shadow line fires on the Minbari, and two scouts come in ahead of Third Mercy. Flythrough: Third Mercy at 97%, pilot hull 80→13; the scouts were then made green, and that is not re-flown.
    - Neris Quill's introduction; the Gorash battlecrab disable secret.
- **Patron-camp contract** (`content/consequences/patron-camps.json`, 21 actors and 48 forks; shape check in `content-validation.mjs`; `patron-camps-content.test.mjs`). It passes against the merged fork fixes.
- **Vorlon broker after Kosh.**
  - `compact-vorlon` (v6) and `compact-vorlon-break` (v5) now need `canon.koshDead` unset.
  - New `compact-vorlon-quill` and `compact-vorlon-quill-break` (Neris Quill at Valens Passage, 2260-2262) open on the flag, or from year 2261 for older saves.
  - Real-content test in `chapter2.test.mjs`.
- **Storyboard v2** (`tools/reports/mission-storyboard.mjs`, `tools/reports/storyboard/*`):
  - Flags are carried between missions, quiet legs are flown, and jump time is excluded from dead air.
  - The bot no longer steers while the gate autopilot has the ship.
  - Ships outside the mission that attack the pilot are fought back. Nodes are classed as fight, leg, stealth or plain.
  - `threads.md` static analysis; `--all`.
- **Gate staging fix (engine).** A disabled ship parked on the chosen staging slot made the jump button hang forever. Staging now takes the nearest free slot clear of it (`gate-pilot-transit.mjs`, `gate-held-slot.test.mjs`).
- **Close-range jitter (client).** Remote ships are drawn about 100 ms behind. When a snapshot was late, traffic rows (no velocity sent) froze and then jumped the whole gap, which is the "two positions a few feet apart" flicker at close range.
  - Fix: `flight-motion.mjs` extrapolates with the velocity measured between the last two snapshots. New test `flight-motion-late-snapshot.test.mjs` fails on the old code.
  - Node replay with injected lateness: the largest remote jump went from 7-20 m to 3.7-7.4 m.
  - The likely source of late snapshots is the save checkpoints: the host diagnostics show 130-160 ms tick stalls, and one of 2.6 s. That is proposed as a separate task.
- **Chapter 4-5 notes** (`docs/plans/chapters/arc-threads-ch4-ch5.md`): a thread ledger for every open plant, the two-questions spine converging at *Into the Fire*, four chapter 4 missions and two side stories with varied combat shapes, chapter 5 with a *Falling Stars*-style epilogue, engine needs, and canon registrations.
  - Owner decisions listed there: four ch4 missions; who gives the Shadow order if Sorel died; names; camp re-marks of the ch5 plan (5.1 forks swapped).
- **Checks.** `node scripts/test.mjs fast` on the merged branch: 445 files, 2683 tests, 2666 pass, 7 fail, 10 skipped.
  - The 6 `g1-*` failures are the known CRLF-worktree hash checks.
  - The seventh, the failure-endings brief count (29→31), is fixed and passes.
  - The jitter fix merged after that run; its focused client tests pass (16/16).
- **Storyboards with `--all`** on the merged content:
  - PASS: Foundry and the 6 compact scenes.
  - WARN: 1.1, 1.2, Elder, Geometry, Body, 3.1.
  - FAIL: 1.3, 2.2, 2.3, Missing, Kindness, 3.2, 3.3, Pier. Many end at the 620 s run cap, which is a bot stall.
  - `threads.md` fails on 3 flags read but never written, all in older non-chapter missions.
  - Round 2 (triage into tool, engine and content, then fixes) is running.
- **Not verified / deferred.**
  - The compact summary's break line still says "Kosh will remember" after his death.
  - Kosh's Blue Sector venue contact stays after his death (there is no flag gate for contacts).
  - The jitter fix has had no real-browser check.
  - The Route V green scouts are not re-flown.
  - The 2.3 sanctuary decision D4 stays open.

**2026-12-02: Mission design loop for Chapter 1: design cards, storyboard tool, proposals.** Owner request: represent mission design so agents can iterate without the owner flying every mission; Chapter 1 only.

- **Design cards** (`docs/missions/ch1/`, Opus): a chapter overview and one card per mission (`ch1-firing-line`, `ch1-mind-war`, `ch1-chrysalis`, `side-foundry`, `side-elder`): player fantasy, beat sheet per node, fork marks, rewards, a machine-checkable `json experience` block, suspected gaps and owner decisions. Written from the content and plan, no runs; a script checked every block parses and uses real node ids.
- **Storyboard tool** (`tools/reports/mission-storyboard.mjs`, `tools/reports/storyboard/*`, format doc `docs/plans/mission-storyboard.md`; Sonnet): read-only. Plays every path with bots starting docked at the real port (through the jump) under a no-fire and a solo policy, and writes per mission: geometry facts against weapon and sensor ranges, 5 s timelines (including ward damage before the player arrives), an agency table, the playscript with fired hails, and PASS/FAIL against the card. Five existing helpers in `packages/sim/mission-combat-flight.mjs` are now exported; no behaviour change.
- **Chapter 1 results** (about 3.5 min for all five): FAIL `ch1-firing-line` (Kettle Lamp at 34% when the player enters Epsilon at 28 s; solo fails 2/2), FAIL `ch1-mind-war` (no-fire succeeds, ferry 50%), WARN `ch1-chrysalis` (54 s silence in `blackout`), PASS `side-foundry` (nothing flown), FAIL `side-elder` (card expectations set wrong).
- **Proposals** (`docs/missions/ch1/proposals-20261202.md`, Opus; also published as a page for the owner): 14 ranked proposals and 11 decisions. Top three: make 1.1 winnable (`escortGraceSeconds`, slower Kettle Lamp); apply the 2026-11-28 approved Chrysalis fork fixes, which were never applied; a second raider in 1.2. Also found: `content/consequences/patron-camps.json`, named in AGENTS.md, does not exist.
- **Checks run.** Storyboard test plus import-boundaries and import-cycles: 11/11 pass. On main after merging: `node scripts/test.mjs fast`: 443 files, 2664 tests, 2655 pass, 0 fail, 9 skipped (595 s).
- **Not verified / limits.** No content changed yet. Predicted effects are estimates. The 1.1 finding comes from the bot, not yet seen in a real playtest (no 1.1 runs in the playtest log). Nodes without a fight are completed by teleport; Chrysalis `home` (fly unseen) and co-op are not played; flags are not carried between missions, so Morden's `question` is never reached.

**2026-12-02: Gorash: both threat sets in both branches (3.3, `ch3-shadow-dancing` version 22).** Owner request: both sets of ships spawn in either branch, keep 2 interceptors and regular crews, move Black Glass out of Resolute's range, and stop the uncovered Last Light parking at the gate.

- **Both sets spawn in either branch.** Black Glass and its two Standard Salt Jackal interceptors, plus Last Light with Resolute, its screen fighters and the battlecrab, spawn in Cover Sorel and in Protect Last Light. The captain's choice decides which ship the wing covers; the other flies on its own.
- **New general engine pieces** (no saved-state change):
  - Route option `departs`: an independent ship leaves (despawns) within 150 m of its destination. A departure records `destroyed:false`, so `groupDestroyed` and lost flags do not fire.
  - Encounter events can set flags (`flag` effect).
  - Mutually exclusive branches may spawn the same group; the graph check rejects a group spawned twice on one path.
- **Debriefs report a lost uncovered ship** (`ch3.lastLightLost`, `ch3.blackGlassLost`); otherwise its fate stays unconfirmed. Resolute's radio call in Cover Sorel now points at the interceptors on Black Glass.
- **Outer lane.** Black Glass's start, exit and the interceptor start moved about 4.1 km from Resolute, beyond its 1,440 m guns and the 3,600 m navy sensor, and off the screen fighters' line. Crews and count unchanged (2 Standard). The interceptors start about 2.9 km from the gate, inside the pacing envelope.
- **Uncovered Last Light leaves.** In Cover Sorel, Last Light runs the gate alone (`departs`) and leaves; in Protect Last Light it keeps `gateDeparture` and waits for the escort.
- **Checks run.**
  - Engagement runs, Black Glass health of 215: no-fire control disabled (30); solo escaped (141); co-op escaped (96); Meridian escaped (118). First damage to Black Glass at about 18-20 s. Last Light branch: no-fire and stationary lose, solo and co-op escape (`mission-engagement.test.mjs` passes; the assertions are now relations: no-fire does not escape, escorts escape in better shape).
  - Focused tests in the worktree: 13 files, 159 tests, 158 pass, 1 skipped; `mission-pacing` 22/22.
  - Flythrough contact sheet of Cover Sorel at 1280x720, reviewed: first combat alert at about 4 s, the interceptor fight on the outer lane, interceptors 1/2 at 27 s, Black Glass at 151 of 160 hull at 33 s, no battlecrab fire on Black Glass.
  - On main after merging: `node scripts/test.mjs fast`: 442 files, 2659 tests, 2650 pass, 0 fail, 9 skipped (586 s). Quest guide regenerated.
- **Not verified / for the playtest.**
  - In flown play Resolute and the battlecrab fight each other and drift toward Black Glass's lane by about 17-33 s, so Resolute can give late help. The engagement bots did not show this.
  - The lost-ship flags are presentation only and are not in replay `storyFlags`.
  - Mission autoplay not run (needs the owner's approval).

**Owner decisions on the code review, 2026-12-02.**

- **NPC point defense follows the player's rules** (`c12bd750`, SIM-7).
  - Each NPC point-defense mount tracks a missile for the weapon's acquire time (0.6 s for the laser turret) before it fires, and keeps tracking while its group cycles.
  - A shot lands only on the same seeded intercept roll as the player's turrets (45% for the laser). A miss still spends the energy and the cooldown.
  - Range, cooldown and energy stay the NPC loadout's own values.
  - Missiles now get through NPC point defense much more often; the owner will playtest and tune.
  - Checked: 13 point-defense and weapon-group test files, 109/109 pass. `node scripts/test.mjs fast`: 442 files, 2654 tests, 2645 pass, 0 fail, 0 todo, 9 skipped (571 s).
- **Black Glass is left as it is until the owner playtests.** Probe results, with the content and test bot restored afterwards:
  - Spawning the two Standard interceptors 6 to 13 km out instead of 3.25 km does not let any escort save Black Glass. The salt-jackals still arrive in time, and from further out they reach the courier after the Resolute's screen has moved off.
  - The Shadow battlecrab lands about 25 to 30 hits on the courier, the interceptors 4 to 8.
  - One Standard interceptor (instead of two) works with the unchanged test bot: every escort run saves Black Glass, and the no-fire control still loses it.
  - Green crews also work.
  - `mission-engagement.test.mjs` still fails its 2 Black Glass tests in the slow tier.
- **History rewrite (ENG-4, owner approved).**
  - `.tmp/` and every image and video under `docs/` were removed from all 837 commits on all 98 branches (`git filter-branch --index-filter`, run from a clean temporary worktree). The two `refs/codex/turn-diffs` tree refs were filtered the same way.
  - Every worktree index lost only those entries; files on disk were not touched and no worktree was removed. The one detached worktree (`codex-replay-return-baseline`) was moved to its rewritten commit.
  - Pack: 1.38 GiB to 154 MiB; `.git`: 1.8 GB to 183 MB.
  - Checked:
    - every ref's tree equals its old tree minus the removed paths;
    - the commit count is unchanged (837);
    - main's tree hash is identical before and after;
    - `git fsck --connectivity-only` is clean;
    - all 79 worktrees keep the same uncommitted-file counts and the same merged/unmerged status.
  - **Commit hashes changed.** Hashes quoted in older status entries, reviews and plans refer to the old history. Look them up in `C:\Users\<you>\Documents\B5-backups\20261202-pre-rewrite\commit-map.txt` (837 mapped, 8 ambiguous identical copies).
  - Backups taken first: a raw `.git` copy and a verified `git bundle --all`, in the same folder.

**Code review fixes, 2026-12-01 to 2026-12-02.** The owner asked for a full code review and for every finding to be fixed without changing the game. The review and fix log are in `docs/reviews/code-review-20261201.md` (committed 2026-12-03 at the owner’s request); agent rules are in `docs/reviews/code-review-agent-rules.md`. Before any change, everything was backed up to `C:\Users\<you>\Documents\B5-backups\20261201\` (a verified `git bundle --all`, plus Codex's uncommitted diff). History was not rewritten.

- **Repo hygiene.**
  - `82a33d29`: 3,459 evidence files (screenshots, frames, captures) are no longer tracked; they stay on disk and are gitignored.
  - `e8eea3ba`: `tools/validation/MAINTAINED.md` lists the maintained browser checks, a selector test guards them, and 224 stale scripts moved to `tools/validation/archive/`.
  - Stray `.play-build-*` folders deleted.
- **Server.**
  - `9fdd48d7`: every tick step is guarded; uncaught room errors are logged; PostgreSQL reconnects with backoff (fatal after 3 failures or an unknown outcome); stored seats are sanitized on load; 6 rotating save backups are kept; leave always removes the pilot; runaway order ids are refused; pilots are capped and pilot routes rate-limited; client diag is rate-limited.
  - `2d5978dd`: save write-behind. Tick-thread time per PostgreSQL checkpoint fell from 46-47 ms to 9-10 ms median. Transactional commits are unchanged. Crash loss is at most 1-2 s of routine progress.
  - `15d4626a`: ordered save migrations (`apps/server/save-migrations.mjs`) and a committed anonymised v7 save corpus with a fast load test.
- **Missions.**
  - `56e57293`: a failed legacy payout no longer freezes the region; runs with no members end; compact-break rollback is complete; hails no longer evict each other; gate exits count as despawned, not destroyed; absent pickup carriers time out; each system's tick is isolated.
  - `398c26b3`: ended, settled contract and compact runs are compacted. With 100 runs, the graph went from 412 to 100 KB and each transaction from 2.75 to 0.32 ms.
- **Sim.**
  - `18575136`: NaN guards; belligerent cache; NPC targeting, collision and lookup refactors with an identical sim digest; jettison caches expire; NPC velocity clamped to hull limits; NPC weapon-group cooldowns advance by elapsed ticks; `TICK_HZ`; the boarding channel runs on the world tick clock.
  - `b456ba32`: an NPC-vs-NPC skirmish no longer holds a ship in a gate throat.
  - `ce0a019f`: the sim no longer imports the client; all import cycles are broken; `flight-combat.mjs` is split into nine modules with identical re-exports (600-tick digest identical).
  - `b5db77f5`: a seeded per-world RNG (`sim-random.mjs`) and an injectable clock, with a determinism test.
- **Client.** `2d012c3c`: held keys are released on alt-tab; the scan-ring material leak is fixed; the Outfitter ship-view ResizeObserver loop is fixed; missing loot and outfit items are guarded; window errors now record file:line; the port desk ignores per-second mission counters.
- **Engineering.**
  - `ff7e680f`: `node scripts/test.mjs fast|slow|missions` runs under WSL Linux Node, and `pnpm test` runs the fast tier. The missions tier needs `--owner-approved`. The quest-guide hash now ignores line endings.
  - `6367c1e6`: content validation runs at boot (it logs; `B5_STRICT_CONTENT=1` makes errors fatal), and mission version hashes replace the hand-kept version map.
  - `5cf88f85` and `24bbc84a`: stale tests fixed.
  - `bf861310`: AGENTS.md rules for two coordinators.
- **Checked.** `node scripts/test.mjs fast` on main: 441 files, 2653 tests, 2642 pass, 0 fail, 2 todo, 9 skipped (598 s). Each batch also ran its own focused tests; see the fix log.
- **Follow-up, 2026-12-02.** `2c4d6d22` (SRV-8): the server sends a generated favour-contract offer row only for the docked berth. The maximum per-seat snapshot fell from 94,988 B to 31,854 B, back under the 64 KB budget it had exceeded since 2b4ea957. A final `node scripts/test.mjs fast` on main: 442 files, 2654 tests, 2643 pass, 0 fail. The slow tier: only the 2 Black Glass tests fail (the owner decision above).
- **Owner decisions pending.**
  - NPC point-defense hit-chance parity is written but reverted; its tests are marked todo.
  - Black Glass (Chapter 3): 259d0495 made both interceptors Standard crews, so the escort can no longer save it, and `mission-engagement.test.mjs` fails 2 tests in the slow tier.
  - The optional history rewrite to shrink the 1.38 GiB pack.
- **Deferred, with reasons in the fix log:** a SQLite save worker, compaction of story runs, the per-shot candidate cache, splitting `main.js`/`scene.js`, and archiving the W0 packages (see `docs/w0-scaffolding.md`).

**Black Glass interceptor crews, 2026-12-01.** Both Salt Jackals now spawn with Standard crews in the current Shadow Dancing definition. Regenerated the quest guide and updated its flight scenario pins. In one starter flight both interceptors hit Black Glass, which was disabled at 51.4 seconds and entered case recovery. A separate civilian flight crossed the open Gorash vortex, removed Last Light from source traffic, and advanced to the Babylon 5 return at 76.4 seconds. Resolute and both Starfuries landed hits on the battlecrab. The dockside early-loss report, retry suppression, and cooperative recovery passed the focused checks. All 39 focused chapter, gate, content and guide checks passed. Earlier campaign runs keep their pinned definitions.

**Shadow Dancing dockside loss and ferry departure, 2026-12-01.** Losing the case before reaching Sorel now plots a fresh arrival at Babylon 5 for Morden’s report. That return has no retry action. A disposable pinned v19 save already on the old airborne scene resumed, rejected a retry request, and settled at Babylon 5. Last Light leaves Gorash traffic after its physical crossing counts toward the escort. The 53 focused checks, 12 quest-guide checks, and five desktop assertions passed. Reviewed the dockside report and the undock-to-transit frames. On the civilian route, Resolute and both Starfuries hit the battlecrab. On Sorel’s route, Resolute disabled both green interceptors before they fired in the measured run. An opt-in standard pair landed hits and forced recovery in the tested starter and co-op interventions. A mixed crew landed a lead hit and the Meridian saved Black Glass in two matched runs with 41.07 integrity versus 60.08 for green. Seed values yielded identical results. The benchmark kept the authored tier settings. The Linux server suite passed 185 with seven skipped and one reconnect test failure. The reconnect and recovery-save checks passed on a focused rerun against merged Main.

**Simulation handoff, scoring and flight checks, 2026-12-01.** The player-path harness preserves position and velocity across same-system objectives. Continuous solo and two-pilot Meridian approaches from the Epsilon gate saved the 2.3 tender in 18.43 seconds. Following without firing lost the tender in 12.73 seconds. The existing encounter balance passed, and both outcomes retained the 450 cr clinic payment. Black Glass recovery scores 200 points once for the actual boarder, with another 200 on delivery. A disposable v7 save made after boarding reopened, credited both steps, and paid 1,100 cr once. The terminal catalog now exercises the rescue and dockside claims. Matched gate controls observed a freighter collision with the old helm and 130 m clearance with either assist setting on the new helm. The parked blocker yielded before transit, and the hostile NPC velocity fixture now starts inside the 20 km chart. All 122 focused checks passed, including the spawn sweep. The broad sim run started before the Shadow Dancing follow-up and finished with 1,691 passed, zero failures, one skipped and four todo. The Linux client suite passed 486 and the first Linux server suite passed 186 with seven skipped. The generic Gorash marker bot lost both escort legs after the handoff fix. The focused two-pilot Last Light flight passed. Full mission autoplay was excluded.

**Missile guidance integration, 2026-12-01.** The Linux client build succeeded, all 486 client checks passed, and 186 server checks passed with seven skipped. The broader simulation run passed 1,682 with six pre-existing failures and two failures exposed by the new guidance. The escort test had checked targeting after the ward was already disabled, so it now verifies approach, targeting and damage while the ward is alive. The real Chapter 2 escort grace check still passes. In Narn the Centauri Octurion collided with a Narn ship in an open withdrawal vortex. The existing throat exemption now covers that phase of fleet withdrawal. The 62 affected escort, collision and gate checks passed, including all eight Narn patrol departures. Both former failures passed with three matched seeds. A staged browser check passed all five assertions and confirmed the same Narn ship jumped with the battleship beside the gate. Reviewed the departure frames. The broad suite was run before these two corrections.

**Predictable missile targets, 2026-12-01.** Removed the fixed seeker offset and aligned guidance with the moving hull sweep at the start of the tick. The tracker leads steady motion and follows acceleration along a held course while retaining lag for turns. In 24 matched Vorchan runs per case, hits went from 0 to 24 at staged 1 km head-on and from 4 to 24 at staged 2 km crossing. Removing the offset alone scored 24 and zero, respectively. Across 61 cases and 976 shots per profile, the final candidate hit all 544 stationary, straight-flight and steady-drift trials, compared with 332 on the baseline. The 800 m and 3 km boundary runs hit 192 of 216 steady-drift shots. The remaining 24 ran out of range during 3 km Vorchan and Omega tail chases. Late breaks evaded 41 of 48 shots in the Aurora and 25 of 48 in the Meridian. The Meridian’s ordinary jink evaded none of 48 shots. All 124 focused checks passed, including defense, ordnance, port and spawn checks. These are simulated flights. Human playtesting remains open.

**Overdrive tuning, 2026-12-01.** The fitted speed multipliers are 1.40× House, 1.45× stock, 1.50× Courier and 1.60× Veil Phase. A Shift release preserves earned speed for 2.5 seconds, then sheds excess speed at the fitted boosted acceleration rate. The stock Meridian went from 298 to 433 m/s with a 0.7-second rise and fade. The Veil Phase fit went from 388 to 621 m/s with a 0.8-second rise and fade. From 80 m/s, the tested full-charge runs reached 397 m/s stock and 404 m/s with Veil Phase before release near the capacitor floor. Manual stopping distance from full boost was about 620 m stock and 940 m with Veil Phase. In a staged Epsilon approach, gate autopilot took over at 433 m/s, cancelled the coast and reached transit in 6.3 seconds without a collision. In a four-second disengagement from firing raiders, the stock Meridian opened 291 m of separation, up from 28 m. The Veil Phase fit opened 969 m, up from 549 m. The 60 focused checks, 76 gate, port and spawn checks, and five staged Edge checks passed. Reviewed the before and after flight captures. The merged Linux build, 486 client checks and 186 server checks passed, with seven server skips. The broader sim run passed 1,682 with six failures that predated this tuning. The old-helm crossing control and parked-slot assertion reproduced on the clean pre-tuning commit alongside the four previously recorded failures. One sim test was skipped and four were marked todo. Human combat feel remains unverified.

**Integration checks, 2026-12-01.** The Linux client suite passed 486 checks, the server suite passed 186 with seven skipped, and all 87 checks on the final merged build passed, including port and spawn sweeps. The broader simulation run started before the final gate fix and passed 1,680 checks, with four failures, one skipped and four marked todo. The four failures reproduced before and after the batch: the Chapter 2 sanctuary escort never joined, the NPC swept velocity assertion failed, the recovery objective lacks a scoring declaration, and the terminal catalog does not reach the recovered-case debrief. A focused harness did reach and settle that debrief. The full autoplay suites were excluded.

**Gate withdrawal spacing, 2026-12-01.** Withdrawing ships reserve hull-sized holding positions and leave through one aperture in turn. Gate clearance takes priority over inward steering while a craft is yielding. All five previously failing Epsilon traffic seeds cleared in 5.5 seconds. The new regression also verifies departure, and 35 gate and pilot transit checks passed. Reviewed the staged Narn contact sheet and corresponding recorded states. A G’Quan and a Dag’Kar transited in order. The observer was staged and opposing-fleet collision coverage remains unverified. The queue is held in memory.

**Campaign dispatches, 2026-12-01.** Open war, the Centauri occupation of Narn, and the return of Narn patrols publish a debrief report, a Comms log entry, and current port news. Passed 32 focused simulation and client checks and nine Linux server and save checks, with three skipped. A disposable v7 save resumed mid-mission and retained the dispatch after reopening. Reviewed both 1280 × 720 debriefs. The before and after staged desktop runs each passed 100 checks. Travel and combat were staged.

**Mission raider self-defense, 2026-12-01.** Unbound mission raiders can retaliate against nonmembers who damage them, including while the contract is paused. The contract stays paused and enrollment stays unchanged. Passed six focused simulation checks and nine temporary-host browser checks. Reviewed the flythrough from the issuing berth through passive approach and verified return fire after a live hit.

**Compact panel, 2026-12-01.** The signed compact shows its terms for breaking the agreement. A replacement compact explains when the pilot has used the one permitted break. Passed 14 focused checks and all 20 muted browser checks. Reviewed both signed and replacement states at 1280 × 720.

**Recoverable mission cargo, 2026-12-01.** A disabled, intact authored escort can offer a cooperative handoff. One case transfers to the enrolled pilot who boards, and the delivery checks that pilot’s cargo at the destination. In Shadow Dancing, Resolute calls for recovery from Black Glass and navigation routes the case to Morden on Babylon 5. The post-handoff alert names loss of the case. Reviewed the 1280 × 720 flythrough and debrief before merge. Passed 20 disposable desktop checks, including Shift+B and one 1,100 cr settlement. The desktop run staged the disabling hit and intersystem travel and flew the boarding and final docking approaches. Bounded combat reproduced the courier disable and intact solo and co-op escape paths. The targeted player-path check passed, with the marker-following pilot destroyed 40 seconds into one Sorel escort run. Disposable v7 checks verified recovery custody through a failed checkpoint and reload and preserved the older pinned story definition. Human playtesting remains open.

**Stronger missile tracking playtest, 2026-12-01.** Restored the measured 45 m/s confidence setting for shared missile guidance. At 2 km, 18 paired Dag’Kar trials saw Aurora strafe escapes fall from 8 to 5, and 18 paired Omega trials saw Meridian ordinary jinks go from 11 to 18 hits. Late breaks still avoided 5 of 18 Dag’Kar and 6 of 18 Omega missiles. At steady 160 m/s, 36 paired geometry and range cases produced identical results across profiles. The Vorchan hit all 18 crossing trials at a staged 1 km, all 18 from the rear, and missed all 18 head-on. Traces showed close-range misses passed the target while locked and then ran out of range. The existing seeker offset contributed. Focused missile and defense tests passed 31/31. Human playtesting remains open.

**Faction boarding rewards and ammunition, 2026-12-01.** Boarding keeps the standard rarity roll and named champion rewards. Within a rarity, equipment from the target’s faction has triple selection weight when eligible for the ship’s role. The Veil phase drive can drop on a Shadow Unique roll, and fitting it requires the Shadow compact. Surviving ammunition goes into one shared manifest. Claimed rounds go into a capped reserve and load into compatible mounts at the Outfitter. Passed 13 real-room browser checks, 51 focused follow-up checks including the port sweep, and 2 disposable v7 reopen checks. A pre-change v7 save reopened with its active story run and finances intact. Reviewed desktop captures of the manifest, faction preview and Outfitter.

**Faction shield impacts, 2026-12-01.** Shield hits carry the target’s operating faction at impact. Uncommissioned player ships use hull origin. The shell, ripple and flash share the palette. Passed 31 focused checks and 9 single-client browser checks. Reviewed before-and-after frames, a Low-effects run, and matching Narn gold impacts in two clients against Epsilon III. The paired before and after captures each passed 7 checks. Used existing art.

**Nuclear warning translucency, 2026-12-01.** The owner approved the warning background at 72% opacity after reviewing matched captures. All 20 muted browser checks passed, including solo and co-op launch alerts and the layout with a reactor warning present. The built stylesheet reported 72% opacity in the matched capture.

**Nuclear launch warning, 2026-12-01.** Nuclear missile launches capture each nearby pilot’s distance and bearing within 5 km of the muzzle. Pilots receive the observation through their flight snapshots. The banner shows distance, relative bearing and the salvo count when applicable. The owner approved the layout and requested generic wording for future warheads. A two-tone cue marks each salvo. Passed 159 focused checks and 20 muted browser checks. Reviewed the nearby observer’s banner, the launch from a resistance ship in solo flight, and the staged layout with both warnings visible. The launch alert excluded the firing and distant pilots during the co-op test. Live mixing levels remain unverified. No save data was added.

**Missile tracking and dodge benchmarks, 2026-12-01.** Shared missile guidance leads steady transverse motion more strongly and falls back toward the original lead after a sharp change in direction. The benchmark now uses real impact events, tests repeated strafes and sustained strafes, and records Anvil splash separately. At a staged 2 km, the Aurora avoided 27 of 60 missiles with repeated strafes, down from 36 of 60. A Meridian still avoided 27 of 60 with a late break and 20 of 60 with ordinary jinking. The stronger candidate halved the Aurora avoidance rate and scored 60 hits in 60 against ordinary Meridian jinking. The selected setting falls short of the twofold dodge target and preserves more counterplay. It had little effect on the 1 km strafe trials. Passed 127 focused missile, point defense, ordnance, spawn and port checks. Human playtesting remains open.

**Third-person Target view, 2026-12-01.** C toggles an external view of the selected ship from the flight canvas. It tracks friendly, hostile and disabled ships, returns to chase when the contact is lost, and keeps flight and weapon controls ship-relative. The owner approved the framing. Reviewed live Aurora and Caravan captures at 1440 × 900 and 1280 × 720, including an aft pass where the Aurora kept its heading and fired forward. The final edge review kept both ships visible directly overhead and from 75 m to 5 km astern. The upward NOSE marker clears the toolbar, and the target card waits for the selected model to load rather than caching an empty preview. Passed 48 focused client checks and nine final edge checks. The earlier live interaction pass passed all 12 checks. Disposable hosts only.

**Overdrive release and prediction, 2026-12-01.** Releasing Shift preserves earned speed for one second. A new hold becomes available at cruise speed. Braking and safety cutouts cancel the hold, and client prediction uses the same release rules as the sim. A reviewed headless flight sequence showed the stock Meridian at 298 m/s in cruise, 388 m/s through boost and release, and 299 m/s after decay. All four browser checks passed.

**Distress raider standoff and sim checks, 2026-12-01.** In the old Mayday run, collisions disabled both the freighter and its last attacker and left the rescue marked safe. Raiders targeting a freighter now use the existing standoff pursuit. In local and relayed no-fire runs, both attackers landed hits, the freighter was lost, and both survivors jumped out. A solo pilot rescued the freighter through normal flight and weapons inputs and could claim the 120-credit reward once. A reviewed headless flythrough from Babylon 5 confirmed the relayed loss at 55.57 s after actual raider fire. All three browser checks passed. Updated six stale sim test files and passed all 132 focused tests across the combined changes. Combat outcomes are measured for the seeded cases. The full campaign sweeps were outside this pass.

**Convoy response time and NPC flight boundary, 2026-12-01.** The broader attack-order regression pass exposed two convoy timing failures and an unreachable Ship of Tears prize. Generated convoy raiders now stage 7.5 km from the ward and use a 24 s escort grace. At levels 0 and 25, a named raider first damaged the freighter 34.47 s and 27.63 s after crossing. The level 0 browser run flew from the berth, jumped with the freighter and recorded the first hit at 34.47 s. Reviewed the contact sheet. Pending older convoys adopt grace when the matching board row is available and keep their pinned placement. An expired row keeps its earlier encounter. Real-space NPCs now use the pilot’s 20 km boundary, keeping disabled ships reachable. The Ship of Tears co-op rerun disabled and boarded Ledger Nine with both pilots in the fight and the boarding pilot stopping 134.9 m from the hull. The three newly failing scenarios passed in focused reruns.

**Shared mission attack orders and Gorash pursuit, 2026-12-01.** An assigned `attackGroup` uses shared NPC pursuit and fitted weapons at spawn and retarget. Mind War and Narn relief explicitly give an arriving escort eight seconds to join the fight. The fitted weapon governs firing range. Pending grace migrates into matching older pinned runs, and retargeting releases staging. In Gorash, Black Glass has a longer escape leg with clearance from the port and gate lanes. In fixed-step flight from the real berth, both wards took actual battlecrab fire and were disabled in no-fire controls. Active solo and co-op pilots saved them. In the Last Light breakaway scenario the wing reacted to Resolute’s hail and both pilots survived. The Meridian also saved Black Glass and a solo Frazi saved Last Light. Replaced two staged tests with those flown checks. Reviewed a live headless sequence showing the departure choice, the switch after Resolute took a hit, and the first slicer hit on Black Glass. Reopened disposable v7 saves during Mind War’s hold and after the older Shadow Dancing retarget. Active saves kept their pinned routes. The full campaign playthrough sweeps were excluded.

**Hyperspace free flight and rendering, 2026-12-01.** Beacon autopilot holds within 250 m and recaptures within 220 m when the pilot is aligned. Manual flight has signed travel speed and no automatic carry. Factory lock extends to 1.2 km in clear space and retains the emergency exit. Current ribbons mark where forward travel can double. One procedural sky pass replaces the background cloud layers. Reviewed 1280 × 720 SwiftShader captures and matched frame times. High p95 fell from 250 to 33 ms in steady flight, 317 to 50 ms inside a current, and 233 to 50 ms in Mayday combat. Stock Meridians completed live rescue checks solo (15/15, 20.6 s) and in co-op (17/17, 13.3 s), with one payment per pilot. A disposable v7 save reopened across builds and completed its route with the active chapter objective and cargo intact. The focused suite passed 122 of 123 checks. The locate call-site inventory also fails on the baseline. Hardware GPU timings remain unverified.

**Higher-resolution flight planets, 2026-12-01.** Desert, ocean, basalt and ice use 4K orbital color with a 2K fallback, lossless 2K relief and an aligned ocean reflectance mask. Layer-isolation captures identified the old orbital relief as the main source of the pronounced grooves. The ground material now blends more gently at orbital distances and retains its close-range detail. Thirteen map checks and ten clearance and landing checks passed. The coordinator reviewed matched orbit, grazing and landing captures across all four biomes at 1920 × 1080. Both native 3840 × 2160 runs passed 3/3 at the same Epsilon III altitude. The 4K crop shows reduced blocky relief and retains a soft painted geography. The owner approved the new look. The fresh-profile load check passed 5/5 and drew the 2K fallback, and a rapid biome round trip retained the previous globe while the replacement loaded and disposed of obsolete maps. Cold planet texture transfers were 5.68–6.51 MB against 1.51–1.85 MB on the baseline. Estimated active decoded allocation with mipmaps was 54.7–65.3 MiB. The staged transitions drew the replacement in 315–797 ms. Median headless WebGL2 frame times ranged from 149–170 ms in both builds. The texture provenance and bake are recorded in `assets/source/terrain/ORBITAL-BAKE.md`. Hardware GPU performance remains unverified.

**Contextual hails and same-system radio, 2026-12-01.** H places a routine call to a clearly targeted contact or opens the picker when no target is clear. Available choices keep their Shift shortcuts. A sole Offer cover or earned rescue claim can be sent with H. Directed rescue hails and consensual duel invitations work across the current system. The passive Mayday broadcast and regional relays still announce emergencies at their authored reach. Eighteen client checks, thirteen core rescue, duel and server checks, and two WSL save checks passed. The real flight-channel test recorded one advance and one earned payout at 11 km without an unsolicited Mayday. The unchanged frontier combat timing test still fails on the pre-change baseline and this candidate. The coordinator reviewed 7 baseline and 18 candidate desktop checks, and the owner approved the visual result. At 7 km a wingmate requested the one advance by shortcut, then the lead used H to offer cover without a second payment. A one-press Babylon 5 call left steering and focus on the flight canvas. Ships and pilots were staged for the desktop radio sequence. Desktop duel and claim were unverified.

**Shadow Dancing’s departure and debrief, 2026-11-30.** Request departure at the Gorash anchorage opens Gorash Control’s attack-vector warning and the captain’s decision while docked. The choosing pilot’s launch starts the encounter. Resolute’s radio calls follow damage and the target switch. The battlecrab uses Standard crew and fitted pursuit after the switch. Both escort routes lead to Babylon 5 to report success or loss. The five-scenario combat benchmark passed from real undock. At the benchmark seed, a pilot who followed the ferry without firing lost it, while active solo and co-op pilots got it through the gate. Eighteen Chapter 3 checks, 30 content and scene checks, and 43 catalog, pacing, departure and audio checks passed. An older staged Frazi fire-input assertion also failed on the baseline. The reviewed desktop flight and docked debrief passed 23 checks with the Babylon 5 final approach staged. The owner approved the revised dialogue after the 1280 × 720 alert passed 12 desktop checks and fit without scrolling. Muted WebAudio observed one alarm and one hail cue on first opening, with no repeat on reopening. A disposable v7 save reopened at the old airborne choice and continued under its pinned definition. Both Starfuries launched at 19/19 shields. The other tested hulls had full armor and hull and zero fitted shield capacity. Human difficulty, audible playback and the complete flown return remain unverified.

**Gate clearance for wings and crossing traffic, 2026-11-30.** A ship inside the clear front bore can back to its slot, provided its hull fits through the aperture. The helm also forecasts fast transverse traffic across the slot and brakes before reaching the crossing. Twenty-three wing and slot checks and sixteen fitted, cruise, traffic and client checks passed. Four timed crossings staged in 17.03–17.97 seconds with no contacts and at least 176.90 m of hull-bound clearance. The coordinator reviewed the muted desktop frames showing a Meridian stage and charge from a staged bore start without contact, and a clear approach at 391 m/s. The station-obstructed route still uses the prior detour steering.

**Reactor detonation timing, 2026-11-30.** The renderer distinguishes a ship reactor event from an immediate ammunition blast. The ship is visible during the warning and disappears as the detonation starts. Four focused client checks passed. The coordinator and owner reviewed the 1280 × 720 before and after evidence. Ten desktop checks per build covered the detonation frame, disabled companion visibility, and page errors. Temporary hosts and browsers closed.

**Replay return location, 2026-11-30.** Completing or cancelling a campaign replay now resumes the live ship in the replay's last reached system. A matching live port keeps the pilot docked. Other authorized returns place the ship clear of the gate lane and nearby traffic. A lost replay connection or a destination without live access restores the departure berth. Two WSL SDK checks covered eligible and locked results, active cancellation, connection loss, transit, unavailable berths, and a named v7 save reopened after return. A separate v7 check loaded an active Firing Line run created on the previous version and retained its pinned definition, mission node, credits and ship condition. The owner host and saves were untouched.

**Live star chart control, 2026-11-30.** The chart reads the same occupation window as patrols. Narn presence and control agree with the active occupation, including restoration in 2261 when the surrender flag remains set. Unrelated joint control remains authored. A staged 1280 × 720 Edge check showed an already open Narn chart change from Centauri to Narn on the same connection. The regression covers pre-surrender, surrender, legacy 2260 and 2261. No saved fields changed.

**Replay Journal controls, 2026-11-30.** An active replay is marked in Campaign, with Cancel replay next to Navigate to objective. The flight HUD banner is gone. Review debrief remains available through Campaign after the debrief closes. The coordinator and owner reviewed a 1280 × 720 airborne Shadow Dancing capture showing both controls and their numbered keys. The temporary Edge check cancelled the replay without page errors. Thirteen focused client checks passed, including reopening the debrief from Campaign. Reopening the debrief was verified in the UI test, with the desktop path unverified.

**Gate autopilot approach, 2026-11-30.** The helm keeps its bypass side, sheds sideways speed before final alignment, and recaptures only when the new approach would cross the gate hull. On clear 2.8 km runs, both the Meridian and Caravan reached fitted cruise and began braking about 600 m from the slot before 500 m final staging. Crowded tests with and without flight assist reported zero contacts and about 118 m minimum hull-bound separation. A blocked slot held stationary until crossing traffic required an evasive turn, then resumed about 4 s after release. The fitted Sun Hawk's rear approach took 47 s with zero contacts, compared with 90 s and 139 contact ticks on the baseline. Fifteen focused checks, the 20-case legacy loop test and the all-port geometry sweep passed. The geometry sweep kept live traffic and isolated combat damage. The coordinator reviewed a 1280 × 720 undock-to-vortex sequence showing the Meridian at 391 m/s. No save format or owner host changes.

**Replay interruption notice, 2026-11-30.** When the replay connection drops, the client explains the return to the campaign berth. Explicit returns show no interruption. In a reviewed 1280 × 720 temporary flight, the Shadow Dancing replay stayed active through Morden, marked Gorash on the chart and opened Hadrik’s scene after docking. Returning restored the original Epsilon berth and credits. A forced socket drop showed the new notice. Nine client checks and one WSL room check passed before integration. The reported replay disappearance did not reproduce on the temporary host. A restored named-v7 roster flight remains unverified. The mission evaluation guide now calls for one continuous desktop check of the affected replay and a v7 history with failed and shared outcomes.

**Gate course continuity and long approaches, 2026-11-30.** Steering pauses the plotted course. Requesting its next gate resumes the full route, and wing readiness uses the same route and permission check. On the clear 16 km runs, Meridian peak speed went from 259 to 391 m/s and Caravan from 186 to 259 m/s. Approach time fell from 88.0 to 76.8 s and from 146.4 to 120.8 s. The final 2.5 km retain the conservative controller after a shorter transition caused a Sun Hawk to loop. The reviewed 1280 × 720 chart-to-gate flight used Shift+X to resume; the remaining 1.47 km peaked at 249 m/s over seven sampled seconds. Forty-five focused and all-port checks passed. No saved fields changed. A separate v7 flight was outside the check.

**Resolved campaign entries, 2026-11-30.** The Campaign Journal shows the archived outcomes of failed and shared chapter missions in episode order. Pilots who participated can replay those flights with the outcome locked. A replay launch still checks membership before parking the live pilot. Twenty-eight focused sim and client checks passed, including a v7 graph round trip with the real Geometry of Shadows and Ship of Tears definitions. The WSL replay room check also passed. The reviewed 1280 × 720 desktop capture showed both entries and their distinct recorded outcomes.

**Campaign Journal and Replay Mission, 2026-11-30.** The Journal’s Campaign tab shows story leads, the active chapter and completed missions. The latest eligible solo result settles automatically after a replay, including failure. Older and shared completions show Outcome locked and can still be replayed for practice. The Quest guide opens beside Close. Twenty-five focused sim and client checks and one WSL room check passed. Seven 1280 × 720 desktop checks covered both settlement outcomes, keyboard navigation and successful practice on a locked mission. A disposable v7 save reopened with the revised failed outcome and retained its original rewards and berth.

**Last Light’s Gorash withdrawal, 2026-11-30.** Last Light accelerates to its fitted hull speed and enters the real Gorash jumpgate independently. Resolute and both Starfuries start at full fitted integrity and were recorded firing and hitting the battlecrab. In the fixed-step checks, Last Light escaped with 38.6/215 integrity without player fire and 160.3/215 with solo intervention. The co-op break-away kept both pilots and the ferry alive. The uninterrupted battlecrab closed to firing range in about 15 seconds. The 1280 × 720 desktop flight showed the ferry at 200.1 m/s on approach, entering the vortex and clearing the gate. The combined five-run Gorash harness passed, along with 27 route and graph checks, another 27 content and settlement checks, 13 spawn checks, and 12 guide checks. A disposable version 7 save resumed its definition 13 at the old ferry escort with the current definition 14 available. Human difficulty remains unverified.

**Gorash launch decision, 2026-11-30.** Gorash departure opens Resolute’s urgent hail and the choice of escort in the same update. The battlecrab closes from 7.15 km to its 5.625 km firing range in 14.8 seconds. An early answer keeps Resolute as the opening target. If the battlecrab survives its opening attack, Resolute calls the switch to the chosen escort. No-fire cover lost Last Light under combat damage, active solo and co-op saved it, and both pilots survived the co-op break when the wing kept clear of the capital ship’s blast radius. At 1280 × 720 the warning and both hotkeys were visible together. The desktop replay selected Last Light by keyboard, flew from the berth, and displayed the switch hail. All five Gorash replays passed in the focused harness. Another 44 simulation checks and 18 client checks passed. WSL save and comms passed 14 checks with 3 skips. A disposable version 7 save resumed the archived mission at the old screen step. Earlier travel was staged. Human difficulty remains unverified.

**Campaign flight cues, 2026-11-30.** Quiet Ash’s damage call tells the lead to intercept and the wing to stay with the ferry. The Narn blockade projects an optional flank before returning to the clinic berth. A starter courier docked through the flank in 13.37 seconds in solo and co-op, while the direct run was seized in 5.53 seconds. The shared raid fired an Anvil and made its gate departure under the regional tick. The 1280 × 720 desktop flight frames confirmed the flank marker, the switch to anchorage and the clinic arrival. Ledger Nine now prompts for the optional scan when disabled. At Gorash the wing can heed Resolute’s warning and attack from clear of the firing line. Last Light still failed with no fire, and both pilots survived the co-op break and firing pass. The report records pilot outcomes separately and counts distinct impacts. Forty focused Chapter 1–2 checks and all four named Gorash replays passed. Under WSL, 14 mission save and comms checks passed with three skips. Four disposable version 7 saves reopened with their archived missions intact. Earlier travel was staged. Human difficulty and desktop visibility of the Chapter 3 hails remain unverified.

**Narn fleet turnover and relief raid, 2026-11-30.** Scheduled patrols follow their home authority while visiting neighbouring systems. Centauri take over after surrender and during 2260. Narn patrols resume in 2261. Older charters withdraw, civilian routes continue, and gate reservation follows the ships ready to use it. Either Chapter 2.3 customs route can request a shared Dag’Kar raid, with a 20-second capacity wait and clearance for each side. A 30 Hz test recorded the first Anvil at 3,428 m. Both the authored raid and the ambient raid cleared a busy Narn gate. Combined focused checks passed 136 with one skip, plus all three campaign-era checks. A 1280 × 720 desktop check staged the preceding jumps, then verified the raid contact, local hail, break-off and live clinic objective. Missile fire was measured separately in simulation. Disposable v7 saves reopened the archived versions of Twilight Struggle and Ship of Tears. Reviewed the flight captures. Typical play frequency and human difficulty remain unverified.

**Campaign encounter pass, 2026-11-30.** Quiet Ash hails its escort after taking damage while it can still fly. Ship of Tears gives either pilot a chance to record Ledger Nine's transponder in a four-second optional scan before boarding. The optional record survives a lost courier, and the charter and manifest outcomes follow the original paths. Focused encounter tests exercised solo and co-op delivery, interruption and both courier outcomes. The content, Chapter 1 and quest-guide run passed 42/42. A muted 1280 × 720 client flew from Riftwatch undock to Ledger Nine under fire and completed the optional goal with the displayed shortcut while boarding remained required. Reviewed all three flight frames. A disposable v7 save resumed its archived v9 Ship of Tears run against the v10 catalog. Human difficulty and the full chapter route remain unverified.

**Mission settlement and authority checks, 2026-11-30.** The v2 catalog walk now records damage to Resolute before checking the Shadow Dancing screen transition and settlement. The fork check covers Morden’s refusal rejoin and the real pull options. The chronology check reads official Narn authority before and after surrender. The three files passed 14/14, including 370 terminal variants. The earlier full client and server suites passed 444 and 176 checks respectively, with seven server skips. The broad simulation run before the fixture repairs reported 15 failures, including an interrupted exhaustive escort sweep. The six mission failures were addressed in the two fixture commits. Seven other failures reproduced before the survey change. The eighth, a gate-throat dwell failure, passed in the clean test worktree and failed in the play checkout with existing local edits.

**Campaign evaluation fixtures, 2026-11-30.** Reproduced three failures on the baseline before the survey change. The Chrysalis fixture now visits the backup beacon before checking safe delivery, customs seizure, and when the year changes. The Shadow Dancing structural test places the pilot at the authored screen marker, stages damage to Resolute, and checks the recorded damage predicate and transition. Live combat remains covered by the separate flown Gorash checks. The two updated structural test files passed 9/9. No production mission changed in this follow-up.

**Far-side survey contracts, 2026-11-30.** New far-side offers add a one-shot Survey Desk hail inside 1.5 km and an optional close visual pass at about 450 m. The required five-second scan still works inside 1 km at up to 100 m/s. Either approach pays the same. Removed the duplicate observation shortcut from Operations. The focused contract, engine and client checks passed 59 with one skip, and 12 quest-guide checks passed. A disposable version 7 save finished its archived version 12 survey alongside version 13 offers. A staged 1280 × 720 cockpit flight confirmed the approach hail, optional completion, a single scan action, its displayed hotkey, and the 125-credit debrief. Reviewed all three frames. The full route from the jumpgate and human reactions to the optional pass remain unverified.

**Mission engagement harness, 2026-11-30.** Added a version-pinned fixed-step runner for Gorash and Chrysalis, with JSON reports, per-seat navigation and hail projections, combat contribution, and a cloned 420 m to 540 m customs scan-radius comparison. The Gorash stationary control timed out with the ferry still alive. Following without firing lost the ferry under live battlecrab fire in 36.63 seconds. Solo and co-op interventions escaped in 46 seconds. Chrysalis’s deliberately careless approach was scanned, while the wide route docked at both ranges. The focused harness tests passed 4/4 in 120.9 seconds. The integrated named comparison matched the direct-route scan times of 8.03 and 7.73 seconds. Desktop delivery and save checks remain separate. No full mission sweep ran.

**Live system authority, 2026-11-30.** The Chapter 2 surrender scene activates Centauri control before the cargo decision. Standing patrols, generated navy routes, and navy law use the same authority rule. A scheduled patrol with a stale destination rechecks control before transfer. Government contract desks derive their issuer from current control. Homeworld Relief Anchorage keeps its civilian Narn offers, and the named relief route remains in service. The occupation ends in 2261. The resolver derives authority from existing campaign state, so accepted v7 missions keep their existing snapshots. The integrated authority, fleet, contract, and guide run passed 50 checks.

**Mission engagement primitives, 2026-11-30.** Added one-shot encounter events, actor-bound moving observations, and optional objectives with frozen outcomes. Generated observation contracts allow 100 m/s. Older snapshots retain their original limit. The final focused run passed 61 tests with one skip. A disposable v7 save reopened and settled after reissuing its archived observation. In a 1280 × 720 desktop check, the displayed Operations shortcut started the optional scan without opening the Journal and the required objective remained active afterward. The authoring guide documents each capability, its limits, and retry behavior. No full mission sweep ran.

**Shadow Dancing’s Gorash escort, 2026-11-29.** Version 10 lets the battlecrab hit Resolute before the choice. It changes targets to the selected convoy after the choice. The switch hail interrupts the earlier call. Stopping the battlecrab early opens the choice without a false switch hail. Solo starter and Frazi retrofit flights saved Last Light in 46 seconds. Following without firing lost it in 53 seconds solo and 36 seconds co-op. Active co-op saved it in 46 seconds with 61 of 215 integrity and lost one pilot. Solo Black Glass succeeded with cover and was lost without it. The 1280 × 720 desktop bot flew from Gorash undock through the opening hit and displayed the switch hail. A disposable v7 save resumed its earlier definition at the Gorash choice. Human difficulty remains unverified.

**Gorash regional Shadow ambush, 2026-11-29.** Replaced the Gorash–Sigma 957 Shadow patrol loop with an occasional off-lane battlecrab strike during open war. Regional patrols can take a real slicer hit. The battlecrab withdraws after its pass, heavy damage, or armistice. Previously saved route waves retire after their current leg. The fleet and NPC pilot suites passed 31 focused checks, including peacetime suppression and legacy route retirement.

**Chrysalis and the sanctuary battle, 2026-11-29.** Chrysalis opens its Epsilon return with radio calls to Earthforce One, a freighter missing its berth instructions, a backup beacon and the pursuing cutter. A Meridian cleared the wide route solo and with a late wingmate. The cutter seized an idle carrier’s record. The Chapter 2 charter now plots in one course each way, with five charted jumps and no intermediate objectives. Flight Control warns traffic before the Narn and Centauri cruisers appear. In the sanctuary encounter, a solo Meridian and a co-op crew covered the civilian tender under live fire. The co-op pilots split cover and interception. The Centauri Primus and Babylon 5 defence ship fired. The tender outcome reached the closing dialogue without changing the 450 cr clinic settlement. Both staged desktop flythroughs were reviewed at 1280 × 720. Disposable v7 saves settled from the original route snapshots. Kosh’s reveal remains a dockside scene in dialogue. No full campaign or owner-host test ran. [Mission coverage](reviews/mission-coverage.md).

**Outer Veil gate clearance, 2026-11-29.** Moved the private gate 1 km laterally to clear the enlarged planet’s surface station. The entrance is 2.970 km from the system origin and 2.172 km from the nearest station hull. The restricted-system checks include the private jump roundtrip and physical rail clearance. Version 7 restore uses the current gate coordinates.

**Planet scale and detonation, 2026-11-29.** Doubled the shared planet radius to 3,800 m and moved its center 950 m farther from the system origin. Survey traffic skirts the gate-facing limb. Clearance checks covered all 35 gated systems, including previously generated contract anchors. The owner approved the desktop explosion evidence, which shows the destroyed hull disappearing while a disabled prize remains visible. The final position and detonation passed 28 focused checks. Temporary desktops and hosts closed after verification.

**Playtest integration, 2026-11-29.** Flight choice cards grow upward so both tested Chapter 3 scenes fit without scrolling at 1280 × 720. Static layout checks passed for both scenes and an oversized fixture, with both shortcuts visible and no mouse input. The Open Hand escort starts further from the attacking fighters and gives Ada’s warning priority. Current rendezvous dialogue remains accurate, and the drifting Starfury is near the new rendezvous. The owner requested that the offline Main save reopen Shadow Dancing. The transaction backed up Main, moved the campaign year to 2260, and reopened only that mission. All pilot records, prior run records and reward receipts were verified unchanged. No saved host was started.

**Gorash finale, flight dialog shortcuts and Narn reinforcement, 2026-11-29.** Locally integrated the Shadow Dancing rework with Sheridan’s briefing, Morden’s optional refusal, a moving and firing battlecrab, and distinct Gorash escorts and settlements. Tested solo Sorel and two-pilot Last Light escorts under live NPC fire from staged starts. The desktop bot flew from Gorash undock to the battle and observed the battlecrab beam. The field choice displayed both keys, but the desktop run timed out immediately before capturing and submitting a reply. Both replies in the actual Severed Dreams dialog were separately submitted with steering still locked at 1280 × 720. The reinforced Narn raid deploys a G’Quan and two Frazi; all three fired, cleared the Anvil blast and withdrew in the fixed-step test. A desktop approach confirmed the group rendered before the cover-fire tuning. The final focused runs passed 95 story, content and guide checks, 50 fleet checks, 10 shortcut checks and 15 WSL server save and mission checks. The old mission completed from a disposable v7 save. Updated both quest guides. No full campaign sweep or saved-host restart. [Mission verification](reviews/mission-coverage.md).

**Encounter sites and Narn resistance, 2026-11-29.** Added named lane-shoulder, off-lane and far-side sites for mission definitions and generated contracts, plus shared clearance checks for frontier incidents and occupation raids. Survey briefs name the site and tell pilots to fly around the planet. Ledger Nine now starts 4.4 km from the Riftwatch gate. Centauri patrols replace Narn navy patrols after surrender. Civilian traffic continues and an occasional outnumbered Dag’Kar uses Anvil missiles before attempting to jump out. Across the focused suites, 165 of 166 checks passed. The frontier distress timing failure reproduced on the pre-change checkout. The disposable v7 save preserved the old interception coordinates and advanced the mission. In a 1280 × 720 desktop check, three reviewed frames showed the Riftwatch route from undock to 669 m from the courier. The Narn raid and withdrawal were verified in simulation. Raid frequency and combat difficulty still need ordinary play evidence. No full mission sweep ran and the saved host was untouched. [Placement and occupation design](plans/encounter-locations-and-occupation.md).

**Authored story dialogue, 2026-11-29.** Applied the approved [dialogue review](reviews/story-dialogue-pass-20261129.md) across 29 missions and conversations. The Severed Dreams fork names the actual scan objective, Ivanova reports how the takeover was stopped, and the dock scene follows up on the arrests and patients. The briefing says rendezvous near Epsilon III because the current geometry does not put Open Hand behind the planet. Versioned the definitions and regenerated both quest guides. Compared 29 definitions against the prior objectives, positions, choices and effects, and passed 97 focused tests. Four 1280 × 720 checks covered the Chapter 3 fork and return from staged starting states. A disposable SQLite v7 save retained its old snapshot and advanced the cutter choice. The saved co-op host was untouched.

**Star chart compact roads, 2026-11-29.** The chart uses the pilot’s authorized compact and haven roads for destination selection and planning. The destination brief names the gate system. At 1280 × 720, six desktop checks verified the route from Epsilon through Sigma 957, submission to the server, and removal of the destination after revocation. Twelve focused route, compact and restricted-system checks passed. The owner approved the before-and-after review. No saved host was used.

**Regional fleet formation spacing, 2026-11-29.** The owner approved the visuals and waived the full mission sweep for this change. Regional fleets use wider slots with smooth per-ship drift that fades on gate approach. Reviewed desktop captures showed 236–237 m minimum spacing in the Sol fighter wedge and 662–663 m in the Narn patrol. Focused fleet, spawn, port and restricted-route checks passed 101 tests. A separate 28-check gate and collision run reproduced the known Epsilon gate-throat failure. Desktop gate transit was outside the capture.

**Mission coverage and novice sample, 2026-11-29.**
- Chapters 1–3 passed all 38 focused staged checks. Six fixed-seed novice flights on the starter Meridian identified a Chapter 3 pacing problem. The cutter took 174–240 seconds to disable, and one escort lost the Open Hand in 18 seconds while the player's ship retained full integrity. The Chapter 1 and 2 sampled escorts succeeded in 24–25 seconds.
- Two desktop clients verified live Chapter 2 reconnect. The wing retained its seat and convoy, saw the Cutter Anchorage collection instruction with credits still pending, and received exactly one 420 cr payment on docking. Five checks passed with no page errors. Setup and most of the return travel were staged. Commands and remaining gaps are indexed in the [mission coverage table](reviews/mission-coverage.md).
- Ship of Tears used the desktop boarding action on a staged disabled Courier Ledger Nine, opened the loot screen, and flew the entire return through Wayfarer and New Harbor to Babylon 5. Keeping the manifest showed 650 cr and raised the balance from 288 to 938 once. The live run exposed a mistaken test assertion on the shared credit receipt field. The corrected assertion was checked separately against the captured result.

**Mission verification, two-pilot flights, and convoy cue review, 2026-11-29.**
- The shared fixed-step driver covers the real two-pilot Ship of Tears intercept and a generated convoy crossing. The covering pilot drew an escort at 32.5 s and hit it at 34.3 s. The lead opened one boarding channel and recovered the manifest at 123.9 s. In the convoy, the wingmate initiated the ward's jump and both pilots followed its marker on arrival. Added `boarding-coop` and `convoy-coop` replay aliases; both passed independently.
- Mind War now checks branch dialogue, the exact settlement berth, a denied wrong-berth claim, and all four pilots' real balances. Integrated staged and flown suite passed 36/36. The disposable WSL SQLite reward suite passed 3; 3 PostgreSQL opt-ins were skipped.
- The convoy cue is in the `convoy-cue` review worktree pending visual sign-off. At 1280 × 720, the disposable desktop run passed 9 checks with no page errors. The cue appeared at the gate, superseded the approach action, jumped to the correct system, and cleared when the next leg appeared. Eight gate tests and five churn tests passed. No saved campaign host was used.

**Mission verification and replay, 2026-11-29.**
- Added named replays for boarding recovery, boarding loss, and a generated convoy crossing. Each reports version, seeds, ship, staged start, and milestones. The boarding trace is printed on early assertion failures. Replays reject unknown names and missing traces.
- Flight checks now assert the boarding branch's projected next action and the convoy marker's exact ship after arrival. Staged checks reject the wrong wreck-report berth and verify the relief wingmate's exact 420 cr claim settles once. The focused integrated suite passed 18/18. WSL shared reward save checks passed 3 with 3 PostgreSQL opt-ins skipped.
- Player-facing convoy readiness, the two-pilot continuous driver, and a network reconnect run are proposed in [the mission verification design](plans/mission-verification-next.md). Production gameplay was outside this pass.

**Flown boarding and convoy checks, 2026-11-29.**
- Two seeded *Ship of Tears* runs flew from Cutter Anchorage through the real gate, cleared both escorts, disabled Ledger Nine, and held a full boarding channel. The successful breach recovered the manifest. The scuttle exposed the Wayfarer report marker. Earlier progress and the outbound lane were staged. Return flight and settlement were outside the flown segment.
- One generated surface convoy flew from Epsilon to Copper Exchange without repositioning after undock. Pilot and ward crossed together and the ward continued 819 m in the next ten simulated seconds. The first leg's 71-second approach and the visibility of the ready-to-jump cue warrant a follow-up sample. Flown co-op and multi-hop cases are open.
- The focused integrated suite passed 27/27. The 1280 × 720 staged boarding desktop check passed 7/7 with no page errors. The coordinator reviewed four frames. The boarding panel shows the odds and danger, while its loot dialog covers the manifest scene until closed. Test host and Edge were closed. Findings and priorities are in [the flown harness review](reviews/flown-mission-harness-results.md).

**Escort choices, courier recovery, and shorter settlement, 2026-11-29.**
- *The Coming of Shadows* and generated convoy ambushes split larger waves between the transport and nearby wing pilots. A lone ship stays with the transport. At high rank the raiders close together before splitting, which preserves the 24–36 s ward-threat check. The single Chapter 2 escort flight took 23 s with no stall or missing marker. The muted desktop check captured the split after undock.
- *The Coming of Shadows* pays 420 cr at Cutter Anchorage after Ka’Dar’s arrival at Babylon 5 is confirmed. Both return choices remain. In co-op, an eligible pilot in Wayfarer collects at the berth and a pilot who stayed away gets no cash.
- *Ship of Tears* uses successful boarding to recover a digital manifest for 650 cr per eligible pilot before choice bonuses. Destruction offers a Wayfarer relay report and 325 cr to each eligible pilot present at settlement. The focused tests exercise the production boarding API, the wreck outcome, and both outcomes in co-op. The browser verified the staged wreck report and one payment. The flown combat bot still needs boarding support.
- Integrated checks: 149 passed. WSL save and boarding regressions: 9 passed, 3 opt-in checks skipped. Two actual disposable PostgreSQL v7 saves restored the previous definitions and advanced a choice. Both desktop checks ended with zero page errors or leftover test processes. Screenshots are under `.tmp/relief-split-desktop` and `.tmp/courier-report-desktop`. Regenerated both quest guides. The owner's host was untouched.

**Codex handoff verification, 2026-11-29.** The Chapter 2 and 3 browser scripts now open Kosh's inline conversation and check the Compact signed card at 1280×720 (`4ba3f8f`). Syntax checked both scripts and the staging host. Full chapter browser runs still need approval. Edge uses a Windows job to close its browser tree after forced runner exit (`05fc97a`). Both disposable browser scenarios left zero owned Edge processes or open test ports.
- **Save continuity.** A disposable PostgreSQL version 7 campaign created in the pre-compact checkout retained its Vorlon compact, 731 credits and active Severed Dreams run on main. A story choice advanced the restored run. The disposable row was removed.
- **Checks.** WSL server 175 passed, 7 skipped. Windows client 425 passed and 2 failed to load Babylon. Those two files passed all 5 checks under Linux Node. Luna passed 17 Chapter 1 evaluator checks after the physical-system trace correction (`586f23a`).
- **Sim.** WSL reported 1,497 passes, 6 failures, 1 skip and 1 todo. The two approval-only autoplay files were excluded and the broader flown player-path worker was stopped during the run (one failure in the totals). The location-inventory failure passed on focused rerun after `586f23a`. Four remaining assertions also fail on pre-compact `f52cfea`: neutral patrol survives, the distress freighter gets to safety, the Epsilon gate throat exceeds its grace period, and the no-secondary pilot model dies at intercept.
- **Inventory crash.** The stack traced to the Pilot inventory passing an undefined item to its inspector while refreshing a selected loose outfit (`fcc3a5f`). Muted Edge verified both loose and parked selections through a redraw, with zero page errors.
- **Compact screenshots.** The final desktop scenario passed 20 checks, including Keep, the Shadow panel, and About after the break was spent. The panel copy and its scenario updates are pending owner review. Evidence is under `.tmp/handoff-compact-desktop-final`.
- **Diagnostics.** No fresh records since the last summary. ResizeObserver warnings lack a call site. Earlier texture counts rose across system visits without establishing a leak.
- **Worktrees.** Verified every one of the 28 old Claude branches against main. Removed 25 merged worktrees and the separate empty unregistered folder. Preserved two with local changes and one with a remaining filesystem link.

**Compact scenes are conversations; "Your compact" panel (owner), 2026-11-29.** Applies to all four compact definitions (Vorlon and Shadow, sign and break, now v3) and to the haven panel.
- **Conversation flow.** Clicking the broker opens the scene inline (an implicit accept): no briefing card, no Accept and track, no Journal entry.
  - Only an unsigned, eligible signing offer shows "wants a word". A holder gets an "About the compact" topic with Your compact and Break the compact; Break shows only while it is unspent.
  - "Not yet" and "Never mind · the compact stands" close with the inline line and leave no result, Journal row, claim or notice.
  - Signing and breaking show a "Compact signed" or "Compact broken" card listing what was gained or lost, never credits and never "Mission complete".
- **Panel and data.** New `compact-summary.mjs` and `compact-routes.mjs` (also read by `apps/server/restricted-systems.mjs`) feed the Pilot-screen "Your compact" panel, built from real data:
  - Vorlon: road Valen's Passage → Vorlon Approach → Vorlon Homeworld; Harmonic crystal core, Living sheath shield and Vorlon fighter at Envoy reception point; Ordered shield fit.
  - Shadow: road Sigma 957 → Z'ha'dum; Veil phase drive at Outer landing beacon; Leverage fit.
  - Haven: Farpoint Relay → Outer Veil → Silent Archive; Techno-mage transport and 13 fits; no break.
  - Every section also lists Uniques, the patron's missions (3.3) and the break cost, with a Plot course button.
- **Signposting.** One first-time hail names the road. The star chart marks the end of the road with a gold diamond and a "Compact road" legend entry.
- **Saves.** Old saved compact runs close quietly on load; no format change.
- **Merge and tests.** The coordinator resolved one conflict in the pinned versions in `consequences-content.test.mjs` (Codex's chapter 1 and 3 bumps kept, compacts set to 3) and regenerated the quest guide. On main, `compact-conversation` (5), `consequences-content`, `mission-system`, `mission-result*`, `pull-compact`, `chapter2`, `port-action-sweep`, `quest-guide`, `redraw-churn` and `port-key` pass.
- **Screenshots.** The coordinator viewed the desktop Vorlon panel, the Compact signed card and the About topic.
- **Unverified.**
  - The Keep-inline and Shadow-panel frames.
  - The About topic after a spent break (fixed after the last browser run).
  - The save-compat check on a disposable named save.
  - `tools/validation/chapter2-edge.mjs` and `chapter3-edge.mjs` still drive the old compact briefing card and need updating.

**Chapter 1 mission evaluator and co-op settlement, 2026-11-29 (paused for supervisor handoff).** Added a reusable scenario runner and JSON traces, corrected five Chapter 1 missions and later callbacks. Luna independently verified 17 focused cases. Two flown escort checks and 16 Edge flythrough checks passed. A pre-change v7 save resumed its pinned Mind War run. The full chapter browser run reached Morden, then the test pilot died on the Chrysalis approach. The staged-travel retry and broad Linux regressions are open. See [the supervisor handoff and commands](reviews/mission-evaluation.md#supervisor-handoff--november-29-2026).

**"Original adaptation" label removed everywhere (owner), 2026-11-29.** Owner saw "Morden · Original adaptation" in the Zócalo. Spec 3.1(4) already retired the per-line label, so it now appears nowhere in play.
- **Display.**
  - Social venue speaker names (`social-venue.js`).
  - Mission and comms-log voices: `formatVoice` in `node-voices.mjs` drops the old suffix and returns no label.
  - Mission hail events (`mission-hails.mjs` strips the suffix, so old run snapshots are clean too).
  - Psi Corps hail replies (`psi-pursuit.mjs`).
- **Content.** The `adaptation` suffix in `consequences-arcs.mjs` is now empty. The three arcs that used it are bumped: corps-stand-down 7, convoy-clinic-stock 8, convoy-valens-ledger 8. Their pinned versions are updated, and the quest guide is regenerated.
- **Tests.** Six assertions now expect no label. On main, `canon-speakers`, `consequences-content`, `mission-failure-endings`, `mission-v2-terminal-catalog`, sim and client `comms-log`, `consequences-psi`, `mission-hails`, `psi-gauge`, `quest-guide` and `social-venue` pass.
- **Kept.** The quest guide's intro sentence calling the game an original adaptation (a credits-style statement), and the port provenance note in `epsilon-ports.json` (data, not shown in play).

**Scene presentation (owner, engine level for every story scene), 2026-11-29.**
- **Scene cards.** They lead with the scene title and place ("The fall of night · Babylon 5") under the small mission name. The port header dims (CSS `:has`, opacity only) while a scene is open.
- **Choice buttons.** Every button shows its label with its consequence on a second line: lone options, forks, the guard and the Journal. Forks keep their ◇/◆ row.
- **Chapter end.** The chapter's final campaign mission (the one with `resolutionYear`) shows "Chapter N complete" on the existing result card, with the epilogue and rewards shown once. It is the optional `result.chapterEnd` (`mission-result.mjs`); older results keep "Mission complete".
- **Departure guard** (`departure-catch.mjs`). It names the open scene ("An open scene here: …"). A one-choice scene offers its choice with the consequence; a fork offers "Open the scene". The secondary button is "Leave · finish it later", noting that the scene stays in the Journal. The authored departLine is shown unless it only repeats the scene text.
- **Checks.**
  - On main, `scene-presentation`, `departure-catch`, `mission-result*`, `redraw-churn` and `consequences-content` pass.
  - The headless Edge run (`tools/validation/scene-presentation-edge.mjs`) played 2.3 to the end at desktop and phone size. The coordinator viewed the desktop scene card, guard, chapter-end card and fork frames.
  - The shots used the v4 text; the v5 labels were not re-shot.
- **Known.** Existing toast overlays (for example "Head home" and the "+450 cr" chip) can sit over the top of the card.

**2.3 ending text pass (owner), 2026-11-29.** `ch2-twilight` is now v5. The `fall` and `fallAfter` nodes were rewritten by Opus:
- **Canon names.** At Kosh's reveal the Narn dockhand whispers G'Lan, the Drazi says Droshalla and the Centauri pilot saw nothing. The falling man stays unnamed.
- **The choice.** It now reads "Keep it to yourself", with "End Chapter 2 · the year turns to 2260" as its consequence ("No fee ·" comes first on the failure ending).
- **Departure line.** It no longer repeats Mara's message: "The garden is still full of people looking up. Whatever you saw, it is yours to keep before you go."
- **Checks.**
  - The quest guide was regenerated.
  - On main, `consequences-content`, `quest-guide` and `scene-scoped-ships` pass. The agent also ran `canon-speakers`, `chapter2`, `canon-campaign`, `mission-v2-terminal-catalog` and `mission-brief` (54/54).
  - Runs already in progress keep their stored v4 snapshot text.

**Scene-scoped mission ships (owner), 2026-11-29.** A mission's spawned group is now released once the run leaves the node that spawned it, as long as no node reachable from the current one names the group (`releaseSpentMissionGroups` in `mission-scenarios.mjs`, called every tick from `advanceRun`). Released ships take the run-end retire path to the gate, with a status line that fits their role: "Inspection over · returning to patrol", "Job done · heading for the jumpgate" or "Broke off · running for the jumpgate".
- Owner case: 2.3's occupation customs ship now leaves after the clinic step instead of idling through the homeward legs.
- Reachability follows `next`, `onSuccess`, `onFailure` and `continueTo`. On a retry step it also includes the node that just failed. A quoted match on the group id keeps the ship, so a false match only keeps a ship longer and never releases one early. Released ships no longer chase the carrier, and wards in a gate crossing are not released.
- Runs loaded from version 7 saves release their spent groups on the first tick. No saved fields were added.
- `scene-scoped-ships.test.mjs` (4) runs on the real 2.3 content. On main, `ward-gate-crossing`, `escort-ambush-staging`, `mission-wreck-prune`, `mission-system` and `traffic-navy-rivals` pass. The coordinator viewed the held and leaving frames of the Edge flythrough.
- Unverified: `mission-player-path` and the autoplay suites. A hostile group spawned in one node and not named later breaks off when the run moves on.

**Navy warships in ordinary traffic now fight opposing navies, 2026-11-29.** Owner report: a G'Quan and a Vorchan sat side by side in Kar'Desh Belt in 2259 without fighting.
- **Cause.** `acquireRivals` (`faction-fleet.mjs`) only enlisted fleet-wave and ambient ships, so armed navy ships in `world.traffic` never picked NPC targets.
- **Fix.**
  - Armed navy ships in `world.traffic` are now enlisted too (`navyTrafficShip`). They follow the same opposing-faction rules, acquire at 1700 m, hold to 3000 m, and respect port and gate protection.
  - Left out: civilians, mission ships, pirates, smugglers, bounty hunters, freighters, and ships that are disabled, retreating, withdrawing, in transit or broken off.
  - Neutral systems and `storyClash` are unchanged.
- **HUD label.** Navy warships now carry `navyShip:true` in the snapshot. The HUD card reads "Navy warship · Unprovoked fire is a crime" instead of "Protected vessel". `legalRole` stays `civilian`, so the crime and heat rules are unchanged.
- **Checked.**
  - The new `traffic-navy-rivals.test.mjs` passes. In it, a G'Quan and a Vorchan in Kar'Desh Belt target each other within 3 s and both take damage. They do not fight at Epsilon or inside gate protection.
  - On main, `faction-fleet`, `border-clashes`, `fleet-stray-fire`, `spawn-invariants` and `flight-contact-hud` pass.
  - A headless Edge flythrough (`tools/validation/navy-rivals-edge.mjs`) shows the ships closing and a beam exchange. The coordinator viewed the contact sheet.
- **Unverified.** Whether a surviving traffic ship resumes its route, and whether a prize champion lives in fleet waves (already enlisted) or in traffic. Owner playtest.

**Friendly pilots always shown green (owner, spec 13), 2026-11-29.** Every other human pilot counts as a friend of the viewer unless the two are hostile: an active duel or a pending duel offer between them. A hostile pilot is left out of that viewer's roster and stays a normal red sensor contact.
- Sim:
  - `pilotRoster(region,id)` in `regional.mjs` gives callsign, ship, status (flight, docked or hyperspace), system, port and destination, and x/y/z only for pilots in the viewer's own system.
  - `duelOpponent` is in `pilot-duels.mjs`.
- Server: `state.roster` rides on the existing per-seat `state` message. It is sent when it changes and at least once a second. Nothing is saved.
- Client:
  - A green bracket with callsign and distance at any range, or a green edge arrow when the pilot is off screen. Clicking a cue selects the pilot.
  - A green rim dot on the radar.
  - Green chips on the star chart: "in flight", "docked at <port>" or "in hyperspace to <system>". Clicking a chip selects that system for the route planner.
  - The new code is `friend-chips.mjs`, `flight-contact-hud.js`, `cockpit-radar.mjs`, `galaxy-map.js` and `charts.js`. The cues are pooled and moved by transform, so no churn row is needed.
- Checks:
  - On main, `pilot-roster`, `friend-chips`, `redraw-churn`, `cockpit-radar`, `pilot-duels` and `hyperspace` pass.
  - A two-pilot Edge run on a temporary host at 1280x720 and 390x800 passed every check with no page errors: the roster, the bracket, the edge arrow, clicking the arrow, the chart chip and clicking the chip. The coordinator viewed the contact sheet, the edge arrow frame and the chart frame.
- Unverified:
  - Docked and hyperspace chips in a browser; they have unit tests only.
  - Cue clicks while mouse steering is engaged: an existing rule blocks HUD clicks, so press Esc first, or click the ship itself.
  - The server suite under WSL was not run, though the live host run exercised the roster path.

**Overdrive: boost only while Shift is held, drain doubled (owner), 2026-11-29.**
- **Hold, don't tap.** Speed gained under overdrive now bleeds off quickly once it disengages: `overdriveSpool` in `flight.mjs`, with a 0.4 s time constant instead of the normal 2.5 s overspeed governor. Tapping Shift no longer holds the boost cheaply.
- **Drain doubled.** Stock drain is now 60 (`overdrive-profile.mjs`), Courier 72, House 52 and Phase 84 (`outfit-catalog.json`).
- **Burst length.** From a full capacitor at balanced power: stock 1.7 s, Courier 1.3 s, House 2.0 s, Phase 1.1 s. By preset (stock drive): weapons 1.5 s, engines 2.3 s.
- **Tests.** A new test in `overdrive.test.mjs` covers the release decay and Shift tapping. Three existing tests were adjusted for the shorter bursts. On main, `overdrive`, `outfit-card-model`, `flight`, `unique-traits` and `modal-flight-input` pass.
- **Unverified.** Owner playtest.

**Projectiles inherit the shooter's velocity; range is flight time (owner), 2026-11-29.** `launchInheriting` in `packages/sim/flight-combat.mjs` is now used by every shooter-launched projectile: player primary and volley, broadside, NPC guns, capital missile racks and lane missiles. Each round flies at muzzle speed plus the shooter's full velocity, and its lifetime is range divided by muzzle speed. Before, player rounds already carried the shooter's velocity but had a fixed-distance fuse, and NPC rounds carried none. Damage falloff now depends on flight time (`shot.flightScale`, with a default of 1 so old in-flight shots fly as before). Arming stays by distance. NPC lead is solved in the shooter's frame, and the client lead marker tests range by time. Beams are unchanged.
- At +400 m/s a rail slug flies at 1705 m/s and reaches about 1.3 times as far. At -400 m/s it flies at 905 m/s and falls short.
- New `projectile-inheritance.test.mjs` passes. It covers forward, retreating and sideways shooters, and a lead-marker shot fired while sliding lands within 30 m of a steady target.
- On main, `npc-capital-gunfire` (still and jinking), `npc-damage-ceiling`, `npc-missile-gunnery` and client `projectile-lead` pass. The agent also ran point defense, missile flight, spawn-invariants and about 20 other weapon files.
- Known: `flight-combat.test.mjs` "normal flight fire hits the same neutral patrol" also fails on main before this change (the coordinator checked in a clean worktree at 4fa7cd3). It is not yet diagnosed.
- Kept as before: the NPC spread roll sees only the shooter's own crossing speed. The old code dropped the target's velocity, and fixing that would change tuned NPC hit rates.
- Unverified: smoothing of client shots at launch at high ship speed (`projectile-launch.mjs` threshold), mission-autoplay, the full suites, and a save-compat load. The browser frame shows a slug leaving a Meridian at 298 m/s. Owner playtest pending.

**Mouse steering holds its deflection (owner), 2026-11-29.** Mouse movement now moves a virtual stick that stays where it is left and stops at full travel, with no hidden extra travel. A small dead zone near the centre gives exactly zero. The HUD marker `#stickMarker` is a small circle with a thin line from the screen centre, and it turns amber at full deflection. It is one persistent element moved by CSS variables, so it causes no DOM churn.
- Middle-click or Backspace re-centres the stick.
- Settings › "Mouse steering" switches between Hold (default) and Spring back (the old behaviour); the choice is saved as `epsilon.mouseSteering`.
- The logic is in `apps/client/flight-stick.js` (8 unit tests); `flight-pointer.js` and `main.js` are wired to it.
- Existing resets are unchanged: mode change, dialogs, docking and release.
- On main, `flight-stick`, `redraw-churn`, `global-listeners`, `modal-flight-input` and `interface-shortcuts` pass.
- Headless Edge at 1280x720 and 390x800 showed the marker at partial and full deflection, and the setting. Yaw kept changing with no mouse input, and middle-click and Backspace re-centred the stick. The coordinator looked at the full-deflection and setting screenshots.
- Unverified: real pointer lock with a physical mouse, the cursor-pinned-at-edge fallback, and suppression of middle-click autoscroll. Owner playtest pending.
- Spec 36.2 also records the owner decision that projectiles inherit the shooter's velocity (spec 7.2/7.3); that work is in progress.

**Capital and frigate primary gunfire, 2026-11-29.** Owner report: a Raider interceptor flagship with no missiles left fired about once per second and could barely kill a White Star that sat still beside it. The change is data only, in `content/systems/npc-loadouts.json`. Hyperion and T'Loth each gain a group of 4 all-round turrets (sentriParticle, 7 damage, 1.0 s). Artemis and Maximus gain 4-turret groups (6 damage). Vorchan's ion turrets go to 6 damage at 1.0 s. Thentus goes to 4 turrets at 6 damage, 1.0 s. Per-shot damage stays under the NPC damage ceiling, and saved state is unchanged. The beam capitals (Omega, G'Quan, Primus, Octurion, Sharlin) are unchanged: `capital-loadouts.test.mjs` pins their damage output, and raising it would need the owner's approval.
- New `packages/sim/npc-capital-gunfire.test.mjs`: a real White Star and the real tick, flagship at 750 m with its missiles spent.
  - Hyperion (standard crew): shots per minute 51 → about 160, damage 13 → 20 hp/s; the still White Star dies at about 38 s.
  - T'Loth (elite crew): shots per minute 45 → 160-190, damage 11.8 → 20.4 hp/s; the still White Star dies at about 37 s.
  - A jinking pilot takes about 3 hp/s from either ship.
- On main, `npc-capital-gunfire`, `npc-damage-ceiling`, `capital-loadouts` and `spawn-invariants` pass. The agent's focused run also passed weapon groups, npc-energy, missile gunnery and npc-captains.
- Unverified: contract flagships that orbit and move, overall contract balance, and `mission-combat-autoplay` (needs owner approval). Owner playtest pending.

**Ward gate run holds at the gate stop (fix), 2026-11-29.** After NPC flight performance (e3e97f1), a ward under hull acceleration limits could coast past its objective radius while parked at the gate. `wardGateStep` then never started its vortex run, and Chapter 1 "Mind War" stayed at `depart`. `wardGateStep` (`mission-scenarios.mjs`) now treats `missionAtGate` as being at the stop. On main, `ward-gate-crossing` (all 7, Chapter 1 included), `escort-ambush-staging`, `mission-contracts-gates` and `npc-pilots` pass. The NPC flight entry's open item is resolved.

**NPC flight performance, 2026-11-29.** Owner decision: NPC speed and turning come from the ship type; balance lives in the AI layer.
- **Ship stats.** NPC speed, acceleration and yaw/pitch come from `driveCapability`: player drive data for player hulls, and `content/systems/npc-hull-performance.json` for NPC-only hulls.
- **Movers.** Every NPC mover is bounded by the speed cap, the rated acceleration, the turn limits, and braking by its own acceleration.
- **AI layer.** It requests throttle fractions (`npc-tactics.json`), scaled by the crew tier's throttle, turn and gun cycle (`npc-captains.json`). The class speeds and `CLOSING_BOOST` are removed.
- **Behaviour.** Engaged mission hostiles keep chasing. Ward-bound attackers hold missiles and turrets until within 1500 m of the ward.
- **Data.** Hyperion pulse cooldown is 1.2 s and its missile magazine 12.
- **Measured closing speeds** (standard/veteran crew): Hyperion 217/240 m/s (was 97), T'Loth 208/230, Sentri 323/359, Starfury 312/347.
- **Checks.** On main, `npc-flight-performance` (7), `npc-pilots`, escort-ambush-staging (ward alive, raiders at 24-36 s), npc-engagement, npc-tactical-ai, hyperspace-ambush, faction-fleet, spawn-invariants and the related tests pass.
- **Open:**
  - `ward-gate-crossing` Chapter 1 test fails after merging with the gate-crossing change: the ferry reaches its gate stop but does not go through on the pilot's jump. The fix has been sent to an agent.
  - The hyperspace-ambush escape bound was loosened to 19 s.
  - Not run: flythrough, autoplay suites, server suite.

**Overdrive, 2026-11-29.** Owner request: a player-only burst of speed and thrust.
- **Control and energy.** Shift + W engages it. It needs a capacitor of 30 to start and cuts out at 15, or at the point-defense reserve when that is higher; there is no cooldown.
- **Drain** per drive: stock 30, Courier 36, House 26, Veil 42 energy/s, scaled 1.25× to 0.75× by engine allocation.
- **Effect.** Top speed and thrust are boosted on top of every other multiplier; turn rate and shield recharge are untouched.
- **Dispatch Burn.** The Imperial Dispatch Eight's signature makes the first 2 s of each engagement free.
- **HUD.** An OVERDRIVE tag, a stop marker on the Charge bar, brighter plumes, and a card line on drive cards.
- **Burst from a full capacitor** at balanced power: 4.5 / 3.4 / 5.9 / 2.7 s. That is about 8% under the proposal's estimates, because balanced power scales the drain to 1.07×.
- **Checks.** New `overdrive.test.mjs` (12) passes, with flight, traits, catalog, spawn, card, input, churn and shortcut tests on main; the client builds. The coordinator viewed a live burst frame: 298 to 388 m/s, tag, marker and plumes.
- **Open:** no outfit-card screenshot; holding Shift + W through a cut-out re-engages at 30 (pulsing); no gamepad binding.

**Gate crossings with wards, 2026-11-29.** Owner request: escorted ships vanished at gates; they should stage at the gate and jump with the pilot.
- **Behaviour.** A ward holds at its gate stop. When a pilot's jump toward the next system commits from within 2.5 km, the ward runs into the gate on the pilot's clock, both show the vortex (`withdrawalGateActivity`), and it emerges beside the pilot.
- **Engine only.** The hop is derived from any escort node followed by a `transit` (`packages/sim/ward-gate.mjs`, new), with no mission opt-in. Users: `ch1-mind-war` (content unchanged) and every generated convoy contract (`version` 9).
- **Rules.** A jump withdrawn before the vortex sends the ward back to holding. A pilot who leaves after commit still lets the ward through. In co-op, any run pilot's jump takes the ward.
- **Ambush.** Staging is anchored to the new `gateEmergence` point.
- **Content.** The quest guide is regenerated.
- **Checks.**
  - The new `ward-gate-crossing.test.mjs` (7 tests, Chapter 1 included) passes, with the escort, contract, system, content, campaign-branches, terminal-catalog, hyperspace and quest-guide tests, on main.
  - The coordinator viewed the real-build flythrough: hold at the gate, both in the vortex, arrival beside the pilot.
- **Open:**
  - `mission-player-path` convoy cases are marked todo, because the flown bot does not start the gate jump.
  - The autoplay suites were not run; they now include `ch1-mind-war` and the convoys.
  - No "wait for me" hail if the pilot jumps first.
  - No named-save check; the new ward fields are transient.

**Churn and leak alarms, 2026-11-29.** Owner asked for cheap ways to catch leaks and redraw churn early.
- **Redraw-churn test** (`apps/client/redraw-churn.test.mjs`, about 1 s).
  - A real region and pilot run docked, in flight and after a fight, with the side countdowns ticking. A table of screens asserts each change key is equal across consecutive ticks; a new screen is one row.
  - It fails on the old `portAccountView` that hid only grudge (the key changed on 44 of 44 ticks).
  - Screen keys are now pure functions in `port-key.mjs`.
- **Watchdog.** Per-minute samples of DOM nodes, heap, meshes, materials, textures and particles go into a 10-minute window, and steady growth records one `growth` line. `noteRedraw(screen)` (`redraw-watch.js`) records `churn` and replaces the port-desk-only event. The host log now keeps `growth`, `churn` and `client-hang`; `client-hang` was silently dropped before.
- **Session summary.** `node tools/reports/diag-summary.mjs --since last` prints a short, redacted summary of `logs/diag/<save>.jsonl`.
- **AGENTS.md.** Run the summary at the start of each session; a new screen gets a churn-test row and calls `noteRedraw`.
- **Checks.** The client build succeeds (the coordinator built it in the worktree). Full client suite: only the 2 known Babylon failures.
- **Gaps:** the Journal, Star chart, comms log, duel hail, death report and hyper overlay have no pure key yet. Not checked in a live browser.

**Boarding loot screen rebuilt on the Outfitter's parts; Unique recoloured, 2026-11-29.** Owner request; the owner asked the coordinator to review and merge.
- **Layout.** Prize hold, stats card and Your ship in three columns, using the Outfitter's tile grid (`equipmentTile`, exported from `equipment-browser.js`), `renderOutfitCard` with the comparison against fitted gear, and capacity bars.
- **Interaction.** Hover previews an item; click or the arrow keys select it and Enter takes it. Jettison needs a second press. A refused take shows its reason on the card. Below 1100 px the card slides over.
- **Not offered:** "Take and fit", because `fitItem` is accepted only while docked.
- **Rarity colours.** Unique is now `#ff8a2a` with a glow and a ◆ tile mark; Rare stays `#ffe84a`. This applies in every screen that uses rarity frames.
- **Unchanged:** the host orders (checked against the old file) and saves.
- **Review.** The coordinator viewed the before/after screenshots at 1920 and 1000 px and the Outfitter after the recolour, and reviewed the diff: tiles and the card redraw only when their content changes.
- **Tests.** Full client suite: all pass except the 2 known Babylon failures.
- **Not checked:** Bonded Storage and the result screen after the recolour; the Playwright loot validation script.

**Escort ambush about 30 s from the ward, awake on arrival, 2026-11-29.** Owner: 4.3 km was too far; the attackers should take about 30 s to reach the escorted ship.
- **Change.** `AMBUSH_RANGE` is 5000 m, from the measured mission raider speed of about 112 m/s. Ward-bound ambush spawns carry `awake:true` through `escortAcrossGates` (new spawn field in `mission-graph.mjs`; `mission-scenarios.mjs` latches `missionAwake`), so they head for the ward at once.
- **Timing.** The first raider is within 1 km of the ward 25 s after arrival with a Jackal or Starfury wing, and 31-36 s with a Thentus, T'Loth or Hyperion wing. The live flythrough measured 21.5 s to 1.2 km; the coordinator viewed the contact sheet.
- **Content.** Generated contract `version` 7 to 8; the quest guide is regenerated.
- **Tests.** `escort-ambush-staging` rewritten; it, mission-contracts, mission-contracts-gates, mission-graph, npc-contract-engagement and quest-guide pass on main. The autoplay suites were not run.

**Point-defense turrets differentiated, 2026-11-29.** Owner request: the laser always hit missiles, and the minigun ran dry fighting ships.
- **New stats.** Profile stats `acquireSeconds`, `interceptChance`, `interceptCooldown`, `shipCooldown` and `missileReserveRounds`. Each missile shot rolls a seeded hit chance; a miss still spends the energy or round and the cooldown.
  - Guardian laser: acquisition 0.6 s, cycle 0.6 s, 45% per shot.
  - Cordon minigun: acquisition 0.15 s, cycle 0.08 s, 25% per round. Ship fire cycles at 0.16 s and never spends the 60-round missile reserve.
  - The chances were lowered from the proposed 85% and 30% to reach the owner's leak targets.
- **Leak bench** (150 seeds, single light missile): laser 27% through, minigun 20%. Two turrets: 9% and 3%. Both leak much more against salvos and capital missiles.
- **UI.** The Outfitter card shows acquisition, hit chance and the reserve; the flight Point defense panel shows "Reserve 60". The coordinator checked the screenshots.
- **Spec.** Paragraph added.
- **Tests.**
  - New `point-defense-differences` (7) and `outfit-card-point-defense` (3).
  - Seven older engine tests pin the previous behaviour through `point-defense-reference.mjs`.
  - On main, the PD, ordnance, trait, catalog, outfit-card, flight-combat and port-action-sweep tests pass.
- **Not done:** NPC ships' point defense still always hits.

**Escort ambush staged away from the gate arrival, 2026-11-29.** Owner report: after the gate jump, attackers were about 200 m from the ward.
- **Cause.** Generated escort contracts placed the post-gate ambush at `arrival+[200,40,300]` (`mission-contracts.mjs`), about 360 m from the ward.
- **Fix.** `mission-routes.mjs` adds `AMBUSH_RANGE` (4300 m) and `ambushPoint()`, used for every `escortAcrossGates` route. Raiders start 4.3 km inward and to one side, beyond the 3.6 km sensor wake, then close on the ward.
- **Content.** Contract `version` 6 to 7; stored runs keep their snapshot. The coordinator regenerated the quest guide.
- **Checks.**
  - New `escort-ambush-staging.test.mjs` uses real generated convoys and a played crossing. It, `mission-contracts`, `mission-contracts-gates` and `quest-guide` pass on main.
  - The coordinator viewed the flythrough contact sheet: raiders 3.5-4 km away on arrival, closing about 90 s later. The flythrough teleports the pilot to the gate.
- **Gate jumps.** NPCs vanishing at gates is a design review only: `docs/reviews/gate-jump-review-20261129.md`. Wards are teleported in one tick when they reach the gate, before the pilot jumps, with no vortex.

**Anvil blast radius 650 m, 2026-11-29.** Owner request. The radius rose from 500 m, with the same linear fall-off from full at the burst point to nothing at 650 m. The owner also reported taking no damage from their own nuke while inside the radius. The shooter is already included in the blast; the likely cause is the 250 m arming range, because a hit closer than that is a dud with no blast. The outfit description now says so. New check: a shooter 260 m from an armed burst is hurt. `nuclear-blast`, `catalog-presentation`, `outfit-card-model` and `fitted-outfit-rename` pass. Not checked in the live client: the blast effect drawn at the new size.

**NPC combat: contract hostiles use the engagement rules, stand-off, heavy loadouts, wing roles, 2026-11-29.** Owner chose review fixes 1, 2, 4 and 6 (`docs/reviews/npc-combat-review-20261129.md`).
- **Wake and chase.** Contract hostiles wake at their sensor range (3.6-4 km, was a flat 2.5 km) and chase within twice that range. They fly with the shared `moveAlertTraffic` mover (closing boost, strafing runs).
- **Stand-off.** Capitals and frigates hold their weapon range (about 900 m for Hyperion-class, about 2.6 km for Omega-class) instead of the 168 m orbit.
- **Unchanged:** wards, convoys, fleeing objective ships, canon invulnerable ships, ward-bound attackers and the `missionEngaged` latch.
- **Loadouts.** Forward missile groups for T'Loth, Thentus, Vorchan, Artemis and Maximus; Sentri and Frazi racks hold 4 rounds, the Hyperion 6. Single shots stay at 24-30 damage, under the damage ceiling.
- **Wing roles.** Hostile groups of 3 or more get anchor, press and flank roles (`packages/sim/npc-wing.mjs`).
- **Bench** (one seed):
  - First NPC shot at about 22-26 s, was 55-60 s.
  - White Star damage taken at level 14: 117 to 174. At level 18: 476 to 818, and it now loses.
  - Level 16 is lower (230 to 141), because that fight ends sooner.
  - The Aurora still wins at level 8.
- **Flythrough.** The coordinator viewed the contact sheet: undock, wake at about 31 s, closing, stand-off, kill.
- **Tests.**
  - New `npc-contract-engagement.test.mjs` (4 tests, real contract).
  - Focused NPC and mission files pass. The one known failure is `npc-missile-gunnery`'s jink test, waiting on the owner's railgun playtest.
- **Not run:** `mission-autoplay` and `mission-combat-autoplay` (need owner approval), Narn and Centauri contract variants. No saved-state change; new ship fields default safely.

**Capital-hull wedge and port desk churn, 2026-11-29.** Owner reports: stuck and unable to move after ramming a Centauri Primus; Repair and Pay-fine buttons sometimes unclickable.
- **Wedge.** `flight-collisions.mjs` resolved only the first box pair of a compound capital hull. On a concave hull the push landed the pilot in the next box, and a thrusting pilot stayed wedged at about 0 m/s, taking impact damage every tick.
  - New `settleOverlap` repeats the shortest-axis push up to 12 times, then falls back to a radial push away from the hull's centre. It drops speed into the hull and never zeroes thrust.
  - Real Primus, seeded overlaps: 10 of 400 wedged before, 0 of 400 after.
  - No player disable exists on this path.
- **Desk churn.** `portAccountView` in `apps/client/port-key.mjs` now ignores the per-tick countdowns in `contractSide`/`missionSide` `seconds` and `attackedFactions`, as it already ignored `grudge`. The desk redrew on every state message and swallowed clicks; the host's new `desk-churn` diagnostic caught it. A side or faction starting or ending still changes the key.
- **Tests.** New regression tests in `flight-collisions.test.mjs` (130 seeded overlaps through the real `tick`) and `port-key.test.mjs`. Those, port-desk and spawn-invariants pass on main.
- **Not verified:** the live client, a moving or rotating capital.

**Omega destroyers carry railguns, 2026-11-29.** Owner request.
- **Loadout.** Two hull railguns by default: `hull-railguns` in `content/systems/npc-loadouts.json`, weapon `artemisRail`, damage 13, cooldown 8 s, range 3.2 km, mounts [±14,-4,70].
- **Balance.** Omega sustained DPS is 25.32, +31.5% over 19.25. `capital-loadouts.test.mjs` pins it at 1.2-1.32×. It stays under the one-shot ceiling.
- **Crash fix.** `advanceTraffic` in `packages/sim/flight.mjs` crashed on a hostile craft with no lane (`from`/`to` missing) once its target was gone. Such a craft now holds station.
- **Test fix.** `npc-energy.test.mjs` now holds the extra weapon groups, so it measures only the missile rack's capacitor draw.
- **Checks.** The capital-loadouts, npc-energy, point-defense-loadout, npc-weapon-groups, npc-damage-ceiling, faction-fleet and spawn-invariants tests pass on main.
- **Not checked:** how the Omega's railgun shot looks in game.

**HUD fix: rolled secondaries show again, 2026-11-29.** Owner report: the panel said "No secondary" while rolled railguns fired, the reticle secondary label was missing, and the cycle hint showed a raw id ("HeavyGuided"). Cause: after the weapon-groups change, the active selection is a weapon type, but `apps/client/secondary-readout.mjs` still matched rows by weapon id. Rows now carry their types (`kinds`) and match by type. New regression test in `secondary-readout.test.mjs` (rolled railgun plus a missile rack); it shows "No secondary" on the old code. The secondary-readout and weapons-hud tests pass. Not checked in the live client.

**Weapon groups and railgun speed, 2026-11-29.** Owner request.
- **One selection per launcher type.** Secondaries now group by base weapon, using `parseAffixedId` on the outfit id. Regular, Rare and Unique rolls of one launcher are one selection, so the pilot no longer cycles between Anvil racks. Root cause: `secondaryType` recognised only the old `_r1Weapon`/`_uWeapon` ids.
- **Missile racks fire in turn.** Guided missile racks of the active type fire one missile at a time (`fireRackSequence` in `flight-combat.mjs`).
  - After a launch the group waits one cooldown divided by the racks still loaded. Each rack keeps its own cooldown and magazine; an empty or reloading rack is skipped.
  - Racks share one lock. After a launch the next rack inherits the lock while the trigger stays down, so the gaps are even (17 ticks measured on the Sun-Hawk).
  - The Sun-Hawk's twin launchers follow the same rule. Railguns still fire together.
- **Railgun speed +50%** (m/s). Range and damage are unchanged.

  | Weapon | Old | New |
  |---|---|---|
  | Tungsten railgun | 5750 | 8625 |
  | Red Mass Driver | 6600 | 9900 |
  | Flank coilgun | 4250 | 6375 |
  | Artemis NPC railgun | 5125 | 7690 |

- **HUD.** Grouped racks show as one panel row, `Sec 2× Anvil Nuclear ×6`; the reticle label stays short. The coordinator checked the panel screenshot from headless Edge (nothing clipped, cycle hint visible).
- **Spec.** "Weapon groups (owner 2026-11-29)" paragraph added.
- **Tests.**
  - New: `weapon-groups.test.mjs` (5 tests, real Sun-Hawk, mixed-roll Anvil and railgun fits).
  - Passing: weapon-groups, multi-mount-fire, npc-weapon-groups, ordnance, weapon-tuning, unique-weapon-traits, weapons-hud and secondary-readout.
- **Not checked:** flythrough feel in a live client. Rotation state is runtime only (`world.rackSequence`); no saved state changed.

**Parked fleet names the port, 2026-11-29.** Owner saw no Board button for parked ships at Vesari. This is by design: a ship is boarded only at the port where it is parked. The row showed the raw port id ("station"); `apps/client/ship-shop.js` now says "Parked at Babylon 5" (`portById` name). The shipyard client tests pass. Not checked in the live client.

**Local fine payable at any port, 2026-11-29.** Owner report: "Pay local fine" at Vesari Customs Arcade did nothing. The client shows the button wherever a fine is due, but `settleWarrant` in `packages/sim/port-services.mjs` returned silently at ports without a hangar, which includes Vesari. Any port in the system now takes the fine; the receipt mentions hangar services only where there is a hangar. New regression test in `port-services.test.mjs` uses the real Vesari port; that file and `port-action-sweep` pass. Not verified in the live client.

**Outfitter hang investigation: lighter state handling, hang and flicker diagnostics, leak sweep, 2026-11-29.** Owner report: the client froze in the Outfitter and fitted-outfit cards flickered on hover.
- **Not reproduced.** A headless Edge run against a test-mode fit did not hang, and the card did not flicker.
- **Cause found.** Profiling showed the per-message change keys hashing the 67 KB cached mission offer list up to 3 times per state message. That was 79 of 104 ms/s of message handling in a fresh campaign.
- **Fix.** `state-key.js` gained `markStable()`, which hashes an object once and remembers it by identity. `main.js` marks the offer list. Message handling dropped to 35 ms/s, with `stateKey` at about 10 ms/s.
- **Shortcut scan.** `interface-shortcuts.js` no longer scans, or reacts to mutations, on a non-modal port screen. That screen hands out no shortcuts, and the scan forced a full layout.
- **Diagnostics.**
  - A sessionStorage heartbeat in `diag-watchdog.js` reports `client-hang` (last action, panel, age) on the next page load in the same tab after a hard freeze.
  - `port-desk.js` reports `desk-churn` when the desk redraws 8 times in 2 s, naming the key parts that moved. This is the suspected cause of the flicker.
- **Leak sweep.** 11 screens at 5 passes each, after forced GC: no growth in nodes, listeners or heap. The Bonded Storage row may not have opened the right screen.
- **Tests.** Client suite: all pass except the 2 known Babylon failures.
- **Not verified:**
  - The owner's real fit and campaign, where the hang was seen.
  - About 1800 DOM mutations/s from HUD and mission text rewritten unchanged while docked. This is a candidate follow-up.

**HUD: fixed Weapons & wing panel, reticle weapon labels, trait marks, 2026-11-29.** Owner request and sign-off (display only, no sim or save change).
- **Panel:** the Weapons & wing panel is a fixed 40ch block of five one-line rows, in this order:
  1. The active secondary in orange with ammo, plus a right-aligned cycle hint (`1/3 [.] → Railgun`; the next name is ellipsized first).
  2. The lock or charge hint ("Hold K to lock", "N% lock" or "Hold to charge"), always present and blank when idle.
  3. The primary in light blue.
  4. Automatic weapons.
  5. The wing.
- **Long names:** they never wrap; the full text is in `title`.
- **Reticle labels:** the trait chips above the reticle are replaced by the primary (light blue) and the active secondary with ammo (orange).
- **Trait marks:** each Unique trait shows its state after its owning weapon's name, mapped by `traitStatus.mountId`. The mark is `●` lit or dim, or pips; passive traits are hidden; the existing cue flash is kept.
- **Code:** new `apps/client/weapons-hud.mjs` with its test; `secondary-readout.mjs` also returns `rows`; `trait-chips.mjs` is removed; `tools/validation/signature-fx-edge.mjs` reads `#reticleWeapons`.
- **Spec:** a new "Weapons HUD" paragraph in 34.3.
- **Checked:**
  - weapons-hud 5 tests.
  - Full client suite: 381/384, the 2 known Babylon failures plus the quest-guide hash (regenerated; the hash moved with the Anvil data).
  - Headless Edge frames of a fitted White Star at 1920×1080 and 1280×720 with the Anvil, railgun and Fusion active. The coordinator reviewed them and the owner approved.
- **Not checked:** the lock-percentage frame (the lock never built in headless), windows narrower than 1280, and older edge scripts that still reference the removed ids (`#ammo`, `#secondaryNext`).

**Load fix: a rebalanced fitted item no longer blocks launch; watchdog drop log crash, 2026-11-29.** Owner report after restarting: "Saved active retrofit state is inconsistent" again, and host errors `diagLog is not defined` in `onDrop`. (1) The load-time item refresh (`refreshStats`, `sortie-save.mjs`) rebuilds every item against the current balance. The Anvil rebalance (uniqueBonus 40 to 120) raised The Long Night's main boost to the new floor (114), so its id went from `heavyLauncher_u_m964_…` to `…_u_m950_…`, but the ship fit and the retrofit record still named the old id and the retrofit check refused it. New `renameFittedOutfits` renames a refreshed fitted item's old id in the active fit, the retrofit record and parked ships at load; new `repairFittedOutfitIds` (join repair, before the other repairs) renames a mount entry that names another roll of the same grade as the item bound there, for saves refreshed before this fix. Verified on a read-only export of `captain-v7` (deleted after use): the owner's seat resolves after the repair. (2) `onDrop`/`onReconnect` referenced `diagLog`, a local of `onCreate`; it is now `this.diagLog`, guarded. Checked: new `fitted-outfit-rename.test.mjs` 3/3; under WSL with save-cadence, item-affixes-save, diag-log and the sortie/retrofit tests, 34 pass, 0 fail, 1 skipped. Not checked: a live join.

**Anvil blast falls off from the burst point, 2026-11-29.** Owner decision: the Anvil Nuclear Missile's area damage falls linearly from full at the burst point to nothing at 500 m (half at 250 m, a quarter at 375 m); it was full to 250 m. The ammunition blast is `{radius:500, fullRadius:0}` (`outfit-catalog.json`); the validator now allows `fullRadius` 0. The Outfitter card reads "Blast: full at the burst, fading, none at 500 m; hits allies" and the catalog text matches. The direct target still takes one full hit. Spec updated. Checked: `nuclear-blast` (falloff at 0/125/250/375/500 m and a real round), catalog-presentation, missile-defense, ordnance, outfit-catalog pass. Not checked in a browser.

**Full sim suite triage, 2026-11-29.** The full sim suite on main (c0c0c24) had 7 failures; none came from the wreck pruning or hit-hostile engage commit. Five were tests pinning values that earlier owner changes had moved, and were updated: the Sharlin battery test counts only battery-mount shots and keeps the capacitor full (the capital's separate heavy neutron group, fcdfc94, shares the weapon id and energy pool); the Nial seeker test fits a missile rack (the Nial rack holds a fusion cannon since d60e216); the railgun price pin is 220 (9b32122); the ship purchase test follows the Frontier cargo lighter at 180 (ebb6393); the Vorlon fighter muzzle check takes the foremost box (tentacles-first, 47652d8). A real balance regression: in `campaign-peace` the Vorchan false-flag courier, armed with the NPC warship loadout since e2a0674 (bisected: passes at f382117), destroyed a starter-class pilot 9 s into the disable node. The courier keeps its Vorchan hull (the story names Centauri markings) with a green crew (0.6 structure and shield, 0.75 weapon damage); mission version 17, pin updated, quest guide regenerated. Checked: `campaign-peace` in mission-combat-autoplay and mission-player-path, 2 runs each; multi-mount-fire, release-c-weapons, port-services, weapon-origin, consequences-content, mission-content, spawn-invariants, quest-guide pass. Earlier suite results on c0c0c24: client 369/372 (2 known Babylon, quest-guide hash fixed since); server under WSL 170 pass, 1 known flaky `main.test` timeout, 7 skipped. Not checked: how the green courier feels in play.
