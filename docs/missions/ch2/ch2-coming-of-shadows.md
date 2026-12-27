# 2.2 · The Coming of Shadows (`ch2-coming-of-shadows`)

| | |
|---|---|
| Canon event | The Centauri strike on the Narn colony in Quadrant 14 during the Emperor's visit (he collapses before the reception and never gives his speech; Sheridan gets the colony's survivors released; Londo has Refa send the ships, through Morden); Narn declares war; Sheridan talks G'Kar out of revenge (*The Coming of Shadows*, S2) |
| Year, place | 2259; Babylon 5, Tau Ceti, Quadrant 14, Narn |
| Contact | Ta'Ren, Narn community elder (`epsilon/station`, zone blue, approach `person`) |
| Directors | G'Kar (in person), Sheridan (hail), Ves'Tara (on the anchorage platform, by relay once you leave) and Ta'Ren (at Babylon 5, by relay). Neither flies with Ka'Dar |
| Kind, version | campaign, `version: 33` |

## Player fantasy
You fly into a war that started an hour ago to bring out four hundred people on a list. The moment to remember: on the platform at Narn you decide who gets the two hundred bunks, and then you fly them out through raiders who think a war is a sale.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `war` | Continue | The Narn declaration of war on every screen (sets `canon.narnWarDeclared`); Ta'Ren's list; G'Kar: "It is a family matter. Bring them out."; (`ch1.raiderLog`) G'Kar knows you sold Kettle Lamp's flight recorder (Narn guns in its sensor log) to Mollari, or trusts you because you gave it to Garibaldi; Vir's message (`londo`) | weight; last year's choice comes due | none | — | 30-60 s |
| `platform` | Plot the gate course to Narn and dock | At undock: ISN (war declared, the Emperor in Medlab) and Sheridan's neutrality hail. At Narn: Ves'Tara, the list is longer; Relief Anchorage control: dock, do not loiter | duty, then arrival in a war | none | ship lost | about 70 s |
| `berths` | **Fork A**: Ta'Ren's list, two to a bunk, or bunks sold to Varo's clients | Ves'Tara states the problem (four hundred people, two hundred bunks) and asks for the word to start; then Varo Senn walks up and offers to sell the bunks | the hardest arithmetic | none | — | 30-90 s |
| `escort` | Fly Ka'Dar from the anchorage, out round the lane buoy, to the gate lane (14.4 km at her own 160 m/s, 90 s) | Ka'Dar's pilot: three raiders, one for you and two for her; Ta'Ren, who hears it from Ka'Dar, asks you to bring the deserter down alive; he thanks you if you do, and "I will be the one to tell her" if you don't; Ka'Dar: two more off the gate lane, "they are yours"; (if *Elder*) Ves'Tara's tug flies with you. **Fork A shows here.** `list`/`shared`: patrol pilot Na'Reth leaves his post to fly with you, because his sister has a bunk. `varo`: she is still on the platform and so is he; Varo pays the first pair to leave, but not the deserter, and his paying passengers bring a ransom raider to the gate | protecting families; a mercy nobody orders | wave 1: 2 Salt Jackals split (green blocker on you, Standard raider on Ka'Dar) and the Standard Narn deserter on Ka'Dar, 8 s grace; wave 2 after 26 s once close to Ka'Dar brings 2 veteran gate-lane raiders, and then one more: a green raider through the gap Na'Reth left (`list`, `shared`; 6 s later), or a Standard ransom raider (`varo`; 2 s later); up to 2 Narn patrol ships help (mission side); **shared** with patrols and the earned tug, which screens Ka'Dar against both waves and the deserter | Ka'Dar lost; 7 min | about 70 s |
| `reception` | Plot the course to Babylon 5 and dock. **Optional, on the way to the Narn gate:** scan the burned freighter for 8 s within 300 m, 1.2 km from where Ka'Dar cleared the lane, while two scavengers come for you | Ves'Tara: go and see them land. Relief Anchorage control: the freighter ran from Quadrant 14, 150 credits for her log, and the Centauri will report you. After the scan: one shot went straight through her, and the Centauri have no gun that can do that. ISN in Quadrant 14; Ta'Ren at Babylon 5 | home stretch; the first sight of what the Shadows did | optional: 2 green Salt Jackal scavengers on the pilot, at 900 m from the wreck | — | about 2 min, 30 to 60 s more with the scan |
| `thanks` | Continue | Ta'Ren finds the families beds; G'Kar tells how Sheridan stopped him from killing Londo, and thanks you; Ves'Tara, by relay from the anchorage, reports on those left behind per Fork A; the deserter's mother, or Ta'Ren about her | earned thanks, and what it cost | none | — | 30-60 s |
| `transportLost` | Continue | Ta'Ren reads the names he knew; Ves'Tara reads the whole list that night on the anchorage platform | grief | none | — | 30 s |
| `wentAhead` | Continue | Ka'Dar reached the lane without you and went on; the escort was not flown, so there is no fee | a job not done, told truthfully | none | reached when time runs out in `escort` with Ka'Dar already in | 30 s |

## Forks

| Fork | Option | Mark | Why | Sets | Pays off |
|---|---|---|---|---|---|
| A `berths` | `list` Board by Ta'Ren's list | ◇ | serves G'Kar (Vorlon camp) | `ch2.berths='list'`; Narn +8; G'Kar + | **`escort`: Na'Reth's patrol fighter flies with Ka'Dar, and one raider comes through the gap he left**; `thanks` voice; planned ch4 *The house and its dependents*; 5.2, 5.3 |
| | `varo` Sell bunks to Varo's clients, +90 cr | ◆ | own interest; Varo is no canon camp | `ch2.berths='varo'`; +90; Centauri +8, Narn −3; Varo + | **`escort`: the first pair is paid to leave, Na'Reth stays behind, and a ransom raider comes for the paying passengers**; `thanks` voice; planned ch4; 5.2, 5.3 |
| | `shared` Two to a bunk, and leave the luggage (needs the word `two-to-a-bunk`, Rath Geln at D'Grn) | ◇ | G'Kar's list, kept whole | `ch2.berths='list'`, `ch2.berthsShared=true`; Narn +8; no bonus | same as `list` |

The way home is decided by flying, not by a card, so it carries no order or ambition mark:

| Way home | Sets | Pays off |
|---|---|---|
| Fly past the burned freighter | `ch2.lane='posted'`; Earth +4; Sheridan + | 5.3 |
| Scan her, +150 cr | `ch2.lane='warLane'`; Centauri −3; Ta'Ren + | 2.3 `surrender` voice (the occupation has your ship on file); 4.x *The Long Night* picket; 5.3 |

The fork passes the canon-camp rule and the audit (marked correct).

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 420 + 90 (A ◆) + 150 (the scan) | standing per choice; pull +2 for the fork |
| Failure (Ka'Dar lost) | 0 (+90 if Fork A ◆ was taken) | `ch2.reliefSurvived=false`; Fork A pull +1 each side |
| Failure (Ka'Dar went ahead) | 0 (+90 if Fork A ◆ was taken) | `ch2.reliefSurvived=true` |

## Experience

```json experience
{
  "missionId": "ch2-coming-of-shadows",
  "nodes": {
    "war": {"playerJob": "dialogue", "maxSeconds": 60},
    "platform": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 100, "threatOwner": "none"},
    "berths": {"playerJob": "choice", "maxSeconds": 90},
    "escort": {"knownGap": "The integrated scripted escort won 8/8. In the refitted Meridian the primary-only human aimer won 5/10 from staging and 10/10 from the gate, and the player model at average skill 6/10 and 7/10. Check the difference between approaches before tuning the wave. No-fire Ka’Dar is lost on both Fork A roads (v22: 62 to 83 s after contact on list, 62 s on varo).", "playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 45], "maxDeadAirSeconds": 30, "maxSeconds": 240, "threatOwner": "shared"},
    "reception": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "thanks": {"playerJob": "dialogue", "maxSeconds": 60},
    "transportLost": {"playerJob": "dialogue", "maxSeconds": 60},
    "wentAhead": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

`escort` starts docked at the Narn anchorage, beside Ka'Dar. The storyboard does not carry `side-elder` completion, so the tug never spawns in its runs; Narn patrols can still help. The earned tug returns to the Narn anchorage. The escort promises arrival at the departure lane and ends there.

## Intent vs current build

**Build 2026-12-25 (v32): no more form in space.** The owner found the card about two roads home annoying and not worth stopping for. `lane` and `wreck` are gone. After the escort the mission goes straight to `reception`, and the burned freighter is an optional scan there. She was moved from Quadrant 14 to the Narn gate, because the flight home passes Quadrant 14 inside hyperspace: Relief Anchorage control says she was towed in. She spawns with the escort, so she is in place before the marker opens. Runs saved on v31 finish on their stored definition.

**Build 2026-12-22 (v22): Fork A changes the escort.** `list` and `shared` bring Na'Reth's green patrol fighter; `varo` pays the first pair to leave. With only the helper and the pay-off, a pilot who never fires kept Ka'Dar on both roads (20 to 65 % left), so each road also draws one more raider at the gate, for a reason of its own. Human-model wins, 4 seeds: `list` 1 of 4 from staging and 4 of 4 from the gate, `varo` 4 of 4 from both (v21, 6 seeds: 6 of 6 and 2 of 6). The `list` road may be the harder fight: that needs a playtest. **Known wait:** after the escort, the pilot's own jump waits up to 60 s behind Ka'Dar at the Narn gate, because a leaving ship yields to a pilot on approach while the pilot's gate slot is blocked by that ship.

**Storyboard round 3 (2026-12-02, no content change, version unchanged).** The `posted` FAIL (contact at 0 s; Ka'Dar "killed by the deserter") had two causes outside the mission. (1) Released groups were retired one tick after the node change, so the first sample of `posted` still saw the `escort` raiders marked hostile; groups are now released at the node change (`mission-system.mjs`, general), and a disabled hostile (the spared deserter, left where he is and not killed) no longer counts as contact (`mission-experience.mjs`). (2) Ka'Dar, released after the escort, reached the gate and left the world; the storyboard printed that despawn as a kill by the last ship that hit it, and now prints it as `LEAVES`. `secret.ch2.deserterSpared` is unchanged.

**Build 2026-12-02 (v10), measured by storyboard** (`.tmp/storyboards/ch2-coming-of-shadows.md` in worktree `ch2-batch`):

- **Fixed: the player matters, and 2.2 is now the chapter's biggest fight.** Ka'Dar flies at 26 m/s (card asked about 35). The deserter is his own group, a Standard Salt Jackal on Ka'Dar; the split pair is a Standard raider on Ka'Dar and a green blocker on the pilot; at 8 s a second, green pair comes off the gate lane for Ka'Dar. Solo: success, Ka'Dar lowest 64 %, 3 disables by the pilot. No-fire: Ka'Dar lost at 29.5 s (8 %). Before (v9): no-fire succeeded at 69 %. The first v10 tuning had a Standard gate-lane pair, and solo bottomed out at 47 %; the coordinator asked for about 60 % or more, so the pair is green in v11.
- **Changed 2026-12-19 (v21, escort speed review):** Ka'Dar has no authored speed. The first pair and the deserter wait near the buoy, 7.5 to 7.8 km down her way. **The escort needs the pilot (owner 2026-12-19).** The Narn patrols often stop the first pair by themselves, so the route is longer still and the two raiders of wave 2 are veterans at 26 s (they were green at 18 s) (`packages/sim/escort-needs-pilot.test.mjs`). The two notes around this one describe the old 26 m/s.
- **Why the extra wave and the lower speed.** 2.2 is a Narn-side mission (its reputation effects favour Narn), so up to two Narn patrol ships near the fight engage the raiders (`assistMissionSide`, `MISSION_SIDE_HELPERS = 2`, tested in `mission-side.test.mjs`). In these runs the patrols disabled the deserter within 15 s and killed raiders. With Ka'Dar at 35 m/s and only the first wave, no-fire succeeded at 65-92 %. The second wave starts outside the patrols' reach, so the escort needs the pilot whether or not the patrols are close. `threatOwner` is now `shared` (the navy helps by design). Owner decision D5 below.
- **The deserter secret** (`secret.ch2.deserterSpared`): his own group; Ta'Ren asks for him 8 s after launch. Only a pilot can hurt him, a disabling hit cannot kill him, and he holds his fire for the first 30 s (less if a pilot hits him). An encounter event on `disabled` sets the flag and plays Ta'Ren's line; a `destroyed` event sets it false.
- **The ◆ war lane costs a fight** (idea 3): two green scavengers spawn when the pilot comes within 900 m of the wrecks, with a Quadrant 14 traffic hail.
- **Fixed 2026-12-03: the war-lane scavengers never came.** A proximity trigger skipped disabled ships, and the wrecks spawn disabled, so `scavengers` never fired for anyone (storyboard: first contact none on every round). The engine now lets a ship the mission spawned disabled (`missionDerelict`) anchor a proximity event or hail (`proximityAnchor` in `mission-scenarios.mjs`; test in `chapter2.test.mjs`). Storyboard after: first contact at 18 s, the scan still succeeds. `threatOwner` is dropped for `wreck`: the scavengers are a toll on the ◆ road, not a gate, and a pilot may scan under fire (`withoutPlayer: any`).
- Hails in every transit system that had none: ISN at undock (leg1), Ves'Tara at Quadrant 14 (leg2), anchorage control at Narn (platform), Ta'Ren at Quadrant 14 (posted), ISN at Tau Ceti (reception).
- `ch1.raiderLog` paid off in `war` (idea 1): G'Kar for `londo` (he knows the flight recorder with Narn guns in it went to Mollari's aide) and `garibaldi` (a pilot who will not sell a Narn secret to a Centauri can be trusted with Narn lives), and Vir by message for `londo`.

History, before the 2026-12-02 build:

1. **Measured: the player does not matter.** Storyboard run 2026-12-02 (`.tmp/storyboards-ch23/ch2-coming-of-shadows.md`, 4 paths, no tug because `side-elder` completion is not carried): no-fire **succeeds** in 25 s with Ka'Dar at 69 % lowest (FAIL `withoutPlayer` and `threatOwner`, 4 of 4 runs). Solo succeeds in 25 s at 100 %, the player disabling all three raiders. Ka'Dar (485 hull, armour and shield) needs about 1,600 m at 50 m/s; three green raiders (105 total) cannot finish it. The fix is a slower Ka'Dar (`route.speed` 50 → 30-35) or a Standard deserter in his own group (idea 2), not more raiders. First contact is at 0.2 s (the raiders start 1.5 km from the pad), which is fine; the card's window is now [0, 45].
1a. **Measured: the ◆ wreck scan did not complete.** On the war-lane paths the solo pilot failed `wreck` after 260 s with no hostile present (FAIL `withPlayer`, 4 of 4 runs; 260 s dead air in 2 runs). Whether this is the bot (it may not slow inside 300 m) or the content (two disabled `cargo` hulls) needs a look before tuning anything; the timeline also logs both wrecks "DISABLED" at 20-25 s and Ka'Dar "destroyed by no recorded hit" (likely its despawn after the escort).
2. **Suspicion: eight jumps for one fight.** Out: 2 + 2 + 1. Back: 1 + 2. About 400 s in hyperspace and transit with one hail (Sheridan at Tau Ceti). `leg2`, `platform`, `posted` and `reception` have no hail at all.
3. **The deserter is invisible.** Ta'Ren's best line ("He was a soldier last month") points at one ship, but the three raiders are one group with the same hull; a player cannot find "the Narn" or treat him differently.
4. The plan's deserter was a stolen Frazi; content uses a third Salt Jackal. Fine for balance, but a Frazi in raider colours would make the deserter visible (idea 2).
5. The plan's Ka'Dar route ends at the gate lane, then the player is told to collect pay at Tau Ceti. The reason (Ves'Tara has to confirm arrival) is clear in `lane`, but `reception` is 2 jumps of nothing to close it.
6. `ch1.raiderLog` is never read in this mission, though Quadrant 14 is the canon payoff of Londo's bargain with Morden, and Londo was the buyer of the ◆ log.

## Threads

```json threads
{
  "missionId": "ch2-coming-of-shadows",
  "memorableMoment": "On the Narn platform, with the war an hour old, you decide who gets the two hundred bunks on Ka'Dar.",
  "plants": [
    {"flag": "ch2.berths", "meaning": "list or Varo's bond", "payoff": "ch2-coming-of-shadows escort: who flies with Ka'Dar and who hunts it | ch2-coming-of-shadows thanks voice | planned ch4: The house and its dependents (Varo's bond) | planned ch5: 5.2 Varo's stance, 5.3"},
    {"flag": "ch2.lane", "meaning": "flew past the burned freighter (posted) or scanned her (warLane)", "payoff": "ch2-twilight surrender voice (the occupation has your ship on file) | ch4-long-night picket range | planned ch5: 5.3"},
    {"flag": "ch2.reliefSurvived", "meaning": "Ka'Dar cleared the lane", "payoff": "planned ch4: 4.2 Ta'Ren's tug as earned support"},
    {"flag": "secret.ch2.deserterSpared", "meaning": "the Narn deserter was disabled, not killed (true on disabled, false on destroyed)", "payoff": "`thanks`: his mother in the corridor, or Ta'Ren, who lied to her | planned ch4: he flies in the Narn resistance and owes you a pass (4.2 or a Narn contract)"}
  ],
  "payoffs": [
    {"flag": "ch1.raiderLog", "from": "ch1-firing-line", "how": "when-gated voices in `war`: if 'londo', G'Kar knows you sold Kettle Lamp's flight recorder (Narn guns in its sensor log) to Mollari's aide and asks anyway; Vir by message, hoping it had nothing to do with Quadrant 14. If 'garibaldi', G'Kar trusts you with Narn lives because you gave the recorder to Garibaldi instead of selling it to a Centauri"}
  ],
  "secret": {"flag": "secret.ch2.deserterSpared", "how": "Disable the Narn deserter instead of destroying him. An encounter event on his own group's `disabled` trigger (when not destroyed) sets the flag and plays Ta'Ren: leave him; his mother is on the list. Nothing tells the player to do it except Ta'Ren's earlier line."}
}
```

## Excitement opportunities

| # | Idea | Lever | Size | Serves |
|---|---|---|---|---|
| 1 | **Londo's bargain comes due.** `war` voices on `ch1.raiderLog`: G'Kar (`londo`): he knows who bought the log last year, and asks anyway; (`garibaldi`): Garibaldi showed him, so he trusts you. Plus Vir by message (`londo` only), in his own words, sorry. | voices with `when` | writing | `ch1.raiderLog` payoff |
| 2 | **Mercy for the deserter (secret).** Move the Deserter into his own group `deserter` (1 `frazi`, `attackGroup:'relief'`), keep the other two as `raiders` with `attackPattern:'split'`. Event: trigger `{kind:'disabled', group:'deserter'}`, `when` not destroyed, effects `flag secret.ch2.deserterSpared`, hail Ta'Ren. | spawn split; event with `flag` effect and hail | content + writing | secret; planned ch4 |
| 3 | **Raiders at the war lane.** On `wreck` (◆ only), add an event: trigger `{kind:'proximity', group:'wrecks', distance:600}`, spawn 2 green Salt Jackals 1.5 km out (hostile, no ward, so they come for the pilot), hail "Scavengers. Somebody else wants the same wreck." The ◆ road home costs a fight; the ◇ road is quiet. | event spawn on proximity | content | makes Fork B a real trade |
| 4 | **Voices on the long road.** Presence hails on transit systems: ISN at Epsilon on `leg1` (the Emperor's visit, then the strike); Ves'Tara at Quadrant 14 on `leg2` (Ka'Dar is loading, the list is longer); Ta'Ren at Quadrant 14 on `posted` (the first families are aboard the Babylon 5 shuttle). | presence hails | writing | dead air; ISN at undock |
| 5 | **Slow Ka'Dar so the fight matters.** `route.speed` 50 → 35 on `relief`, so two raiders on Ka'Dar finish it if nobody intervenes. | spawn route speed | content (tuning) | `withoutPlayer: failure` |

## Decisions for the owner

- **D1 (recommended):** add the `ch1.raiderLog` voices (idea 1). Writing for Opus; the most canon-weighted payoff in the chapter.
- **D2:** approve the deserter secret (idea 2) and reserve its Chapter 4 payoff.
- **D3:** make the ◆ war lane cost a fight (idea 3), or keep it a quiet scan.
- **D4 (recommended):** one presence hail per transit system (idea 4). Done.
- **D5 (new):** the Narn navy helps on this escort by design (mission side). Keep the second wave that makes the escort need the pilot anyway (current build), or let an authored mission set its side (the runtime already reads `definition.side`; the validator does not allow the field yet), so 2.2 could opt out of navy help.
