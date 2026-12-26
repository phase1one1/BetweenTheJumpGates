# 3.3 · Shadow Dancing (`ch3-shadow-dancing`)

| | |
|---|---|
| Canon event | The Army of Light's first open battle with the Shadows; then Sheridan goes to Z'ha'dum and a White Star dives into the planet (*Shadow Dancing*, *Z'ha'dum*, S3) |
| Year, place | late 2260; Babylon 5, then Sector 83 (stand-in for the sector 83 battle site; routes V and N) or Gorash VII (route S) |
| Contact | John Sheridan (`epsilon/station`, zone blue, approach `person`) |
| Directors | V: Neris Quill (original, by message), Ivanova, Delenn. S: Sheridan, Morden, Hadrik Sorel (original), Resolute. N: Sheridan, Ivanova, Delenn (by message and on the fleet channel), and Captain Veshal and Lirenn of the *Neshara* (original) |
| Kind, version | campaign, `version: 54`, `resolutionYear: 2261`; one definition, three routes by the `compact` predicate. The battle of route N is in `content/missions/shadow-dancing.mjs` |

Route S (Gorash) was reworked and tuned on 2026-12-01/02 (version 22: both threat sets in both branches, outer lane, `departs`). Its tuning is **not** re-proposed here; the ideas below add only lines, flags and one optional secret.

## Player fantasy
The war comes into the open and you are where your promises put you. V: the ◇ captain holds a place in the Army of Light's line while a hospital ship burns. S: the ◆ captain carries Morden's case into a Shadow attack and decides which ship to save. N: the unaligned captain flies into the battle itself, buys a dying cruiser time to launch her boats, and then stays with the boats or goes for a piece of a Shadow ship. The moment to remember, on every route: the relay that Sheridan went to Z'ha'dum and did not come back.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `call` | Dock at Babylon 5 | — | — | none | — | — |
| **V** `quill` | Continue | Neris Quill: the ones she speaks for will watch; keep the place you are given | duty | none | — | 30 s |
| V `vleg` → `vmuster` | 2 + 2 jumps, join the muster point | 3 White Stars, 2 Sharlins; 2 Shadow vessels (`hostile:false`, invulnerable) | awe | none | — | about 4 min |
| V, on arrival | — | The *Neshara* burns with one lifeboat away under a White Star; Ivanova and Delenn on what a held Shadow ship means | the size of it | none | — | — |
| V `line` | **Fork V**: hold formation or break for Third Mercy | Ivanova: "hold the line"; Delenn: Third Mercy needs an escort | the hardest order | none | — | 30-60 s |
| V `formation` | Wait 60 s | Third Mercy disabled off the flank | holding | none | — | 60 s |
| V `breakout` | Escort Third Mercy to the watch platform (3.6 km at 60 m/s: damaged, on thrusters only) | Third Mercy says so herself | rescue | Two green Shadow scouts close to 500 m of Third Mercy with four seconds of grace on approach; two more come from ahead at 14 s | Third Mercy lost; 6 min | about 60 s |
| V `quiet` | Hold for 42 s | The Shadows leave all at once; the fleet calls in | it stops | none | cannot fail | 42 s |
| V `vafter` / `mercyLost` | Continue (year turns) | Quill or Delenn by message; the keeper reads what the choice cost (held: 83 of *Third Mercy*’s wounded; broke: 31 of the *Alavar*’s people); Ivanova’s relay | grief | none | — | 60 s |
| **S** `shadowBrief` → `morden` | Hear Sheridan, then Morden: **Fork**, take his case (`mordenTake`) or say no (`mordenRefusal`) | Sheridan on Kosh's empty chair; the evacuation chart; Morden's case; his voice per 1.3 | complicity, or a polite no that is honoured and that Garibaldi pays 50 cr for | none | — | 1-2 min |
| S `gorashDock` → `otherCourier` (after a no) | Fly to Gorash without the case and dock | Another courier brought it: Sorel has the codes anyway | you kept out of it, and it happened | none | — | 3-5 min |
| S `sorel` → `sorelScene` | Fly to Gorash, deliver the case, see the codes | Sorel: "evacuation rendezvous codes" | dread | none | case lost | 3-5 min |
| S `choose` | **Fork S** at the dock: cover Sorel or Last Light | Gorash Control's alarm | the real choice | none | — | 30 s |
| S `screen` → `launchConvoy` | Undock | Resolute: unknown contact, split up | — | battlecrab on Resolute | — | 10-30 s |
| S `coverSorel` / `coverCivilians` | Escort the chosen ship; the other flies alone | Resolute's calls; the switch | the biggest fight | S: 2 Standard raider interceptors on Black Glass, after the case (Sorel says so in `choose`; the black ship is on his side); C: battlecrab (with Resolute, 2 Starfuries); **player** | ward lost; 6 min | 45-120 s |
| S `recoverSorelCase` → `deliverSorelCase` | Board the disabled Black Glass, carry the case home | Resolute: get alongside | salvage a failure | — | case lost | 3-5 min |
| S debriefs | Dock at Babylon 5, report | Morden, with his coat on and "a guest" expected at home, or Garibaldi, who changes the codes; the uncovered ship's fate; then Sheridan's flight to Z'ha'dum | — | none | — | 3-4 min |
| **N** `sheridan` → `nleg` → `field` | 2 + 2 jumps behind the fleet, through the gate and to the *Neshara* | One voice a system on the way: Delenn, Corwin, a Drazi captain, Ivanova. Then the battle: a held battlecrab and a free one, three cruisers, two White Stars | late, and small | none on the pilot | 60 s after arrival the battle goes on without the pilot | about 4 min |
| N `hold` | Keep Shadow fighters off the *Neshara* | Veshal asks for time; Lirenn counts four boats out at 16, 40, 70 and 96 s; a second pair at 45 s | every second is sixty people | two green Shadow fighters, then two more; **player** | cannot fail: she breaks up at 30 % and the count stands (`ch3.neshara`) | 35-100 s |
| N `breaks` | Get clear | The line for the count, then the battlecrab cuts her in two | loss | none | cannot fail | 10 s |
| N `drift` | **Fork N**: the boats or the wreck | boats with no engines one way, a black piece as big as a freighter the other | people or knowledge | none | — | 30 s |
| N `rescue` | Escort 1 to 4 lifeboats to the platform | A battlecrab turns toward the boats at 50 s and the *Alavar* takes its beam | small under something huge | two green Shadow fighters at 10 s, two more at 30 s or when the first are down; **player** | every boat lost; 6 min | about 90 s |
| N `salvage` | Scan the wreck 8 s within 300 m and drive off the 2 fighters on it (`all`) | The boats: "We cannot see you any more." A White Star goes for them at 45 s | knowing what it costs | 2 green Shadow fighters, on the pilot; 2 more on the boats | the wreck closes over at 150 s | 30-90 s |
| N `quiet` | Hold for 42 s | The Shadows leave all at once; every ship answers; Sheridan: two for each of theirs | it stops | none | cannot fail | 42 s |
| N `nafter` / `podsLost` | Land at the platform (year turns) | The keeper, then Lirenn, a boat or Ivanova by what was saved. After a lost rescue the step can be tried again while the battle lasts (240 s) | — | none | — | 60 s |

## Forks

| Route | Option | Mark | Why | Sets | Status |
|---|---|---|---|---|---|
| V `line` | `formation` Hold the line, as Ivanova orders | ◇ | Ivanova's order; Quill's people (Vorlon camp) | `ch3.patronRoute='formation'`; Rangers +8, civilian −3; Quill intermediary + | correct |
| | `broke` Break formation to help Third Mercy | ◆ | own judgement over the order | `ch3.patronRoute='broke'`; civilian +8, Rangers −3 | **fixed v23+** (audit 7: no canon remember) |
| S `choose` | `deliver` Cover Sorel's escape (+400 on escape, unless you refused Morden) | ◆ | Morden (Shadow camp) | `ch3.patronRoute='delivered'`; civilian −3; Morden + | correct |
| | `turn` Protect Last Light, codes to Garibaldi | ◇ | Garibaldi (Vorlon camp) | `ch3.patronRoute='turned'`; civilian +8; Garibaldi +, Morden − | correct |
| S `morden` | `listen` Take his case | ◆ | Morden (Shadow camp) | `ch3.mordenCase='carried'`; opens the +400 | |
| | `refuse` Say no | ◇ | Garibaldi (Vorlon camp) | `ch3.mordenCase='refused'`; +50 from Garibaldi | |
| N `drift` | `rescue` Bring in the boats | ◇ | Sheridan (Vorlon camp) | `ch3.patronRoute='rescue'`; Minbari +8; Sheridan + | correct |
| | `salvage` Read the Shadow wreck (+200 from the Drazi) | ◆ | own interest | `ch3.patronRoute='salvage'`; +200; Drazi +8, Minbari −3; Ivanova − | |

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 700 (+400 S `deliver` on escape or recovered case, only if Morden's favour was taken; +50 S on refusing Morden; +200 N `salvage`) | standing per fork; year 2261; pull +2 |
| Failure | 0 | year 2261; pull +1 each side |

## Experience

```json experience
{
  "missionId": "ch3-shadow-dancing",
  "nodes": {
    "call": {"playerJob": "travel", "maxSeconds": 60},
    "quill": {"playerJob": "dialogue", "maxSeconds": 60},
    "vleg": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "vmuster": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "npc"},
    "line": {"playerJob": "choice", "maxSeconds": 60},
    "formation": {"playerJob": "other", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 30, "maxSeconds": 75},
    "breakout": {"playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [5, 40], "maxDeadAirSeconds": 30, "maxSeconds": 240, "threatOwner": "player"},
    "quiet": {"playerJob": "other", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 12, "maxSeconds": 42},
    "vafter": {"playerJob": "dialogue", "maxSeconds": 90},
    "mercyLost": {"playerJob": "dialogue", "maxSeconds": 60},
    "shadowBrief": {"playerJob": "dialogue", "maxSeconds": 60},
    "morden": {"playerJob": "dialogue", "maxSeconds": 60},
    "mordenRefusal": {"playerJob": "dialogue", "maxSeconds": 45},
    "mordenTake": {"playerJob": "dialogue", "maxSeconds": 30},
    "gorashDock": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 90, "maxSeconds": 300},
    "otherCourier": {"playerJob": "dialogue", "maxSeconds": 60},
    "sorel": {"playerJob": "deliver", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 90, "maxSeconds": 300},
    "sorelScene": {"playerJob": "dialogue", "maxSeconds": 60},
    "choose": {"playerJob": "choice", "maxSeconds": 60},
    "screen": {"playerJob": "travel", "maxDeadAirSeconds": 30, "maxSeconds": 60},
    "launchConvoy": {"playerJob": "other", "maxSeconds": 5},
    "coverSorel": {"playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 60], "maxDeadAirSeconds": 30, "maxSeconds": 360, "threatOwner": "player"},
    "coverCivilians": {"playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 60], "maxDeadAirSeconds": 30, "maxSeconds": 360, "threatOwner": "shared"},
    "recoverSorelCase": {"playerJob": "board", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 120},
    "deliverSorelCase": {"playerJob": "deliver", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 90, "maxSeconds": 300},
    "sorelRecoveryDebrief": {"playerJob": "dialogue", "maxSeconds": 60},
    "sorelEscaped": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 300},
    "sorelDebrief": {"playerJob": "dialogue", "maxSeconds": 60},
    "civiliansEscaped": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 300},
    "civilianDebrief": {"playerJob": "dialogue", "maxSeconds": 60},
    "sorelLost": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 300},
    "sorelLostDebrief": {"playerJob": "dialogue", "maxSeconds": 60},
    "civiliansLost": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 300},
    "civilianLostDebrief": {"playerJob": "dialogue", "maxSeconds": 60},
    "packageLost": {"playerJob": "travel", "maxSeconds": 300},
    "packageLostDebrief": {"playerJob": "dialogue", "maxSeconds": 60},
    "sheridan": {"playerJob": "dialogue", "maxSeconds": 60},
    "nleg": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "field": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "drift": {"playerJob": "choice", "maxSeconds": 60},
    "hold": {"playerJob": "other", "withoutPlayer": "any", "withPlayer": "success", "firstContactSeconds": [0, 15], "maxDeadAirSeconds": 20, "maxSeconds": 100, "threatOwner": "shared"},
    "breaks": {"playerJob": "other", "withoutPlayer": "success", "withPlayer": "success", "maxSeconds": 10},
    "rescue": {"playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 15], "maxDeadAirSeconds": 25, "maxSeconds": 115, "threatOwner": "player", "knownGap": "the combat autoplay’s human model in the Frazi Retrofit wins 1 of 10 from the staging point and 5 of 10 from the gate, where the solo bot wins 6 of 6 (the difficulty-in-band rows for ch3-shadow-dancing in packages/sim/mission-combat-autoplay.test.mjs). Not tuned from bot results: the owner’s playtest decides."},
    "salvage": {"playerJob": "scan", "withoutPlayer": "any", "withPlayer": "success", "firstContactSeconds": [0, 40], "maxDeadAirSeconds": 30, "maxSeconds": 90, "threatOwner": "player"},
    "nafter": {"playerJob": "dialogue", "maxSeconds": 90},
    "podsLost": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

`breakout` states the intent (a threat the player must beat); today it has no hostile, so expect `withoutPlayer` and `firstContactSeconds` to FAIL until idea 1 lands. `vmuster` has no `threatOwner` because idea 2 would make the Shadow line hostile against the Army. The S expectations follow the measured Gorash results (no-fire loses either ward; solo and co-op save it) and the version 22 design; the Last Light branch is `shared` because Resolute and two Starfuries engage the battlecrab. The storyboard plays routes by compact only if its accept step sets one; unaligned is the default path.

## Intent vs current build

The route N measurements below are from the version with lifepods and Salt Jackals, before the battle.

**Build 2026-12-02, version 28** (storyboard round 3, C5 and C6):
- **Changed 2026-12-19 (v44, escort speed review):** Black Glass runs 9.5 km at her own 200 m/s, with the interceptors 4.6 km down her way; they hold fire for 4 s once the pilot is with her. Third Mercy (60 m/s) and the pods (50 m/s) stay slow because they are damaged or have no engine, and a line says so. **The escort needs the pilot (owner 2026-12-19).** The interceptors stand on Black Glass’s way instead of 2.6 km to one side, from where they could not catch her in time. Third Mercy starts 1.5 km further out, the scouts close to 500 m (left alone they stood off at 2 to 2.8 km and hardly hit her), and a second pair of scouts comes. The pods start 0.9 km further out (`packages/sim/escort-needs-pilot.test.mjs`). The numbers below are older.
- **`rescue`: previous escort tuning.** The pods started 1 km from the platform at 30 m/s and made it in about 17 s, before the scavengers could finish them (no-fire succeeded; the invulnerable Army ships are unarmed and did no work). They now start beyond the muster point, 1.7 km out, at 20 m/s: the no-fire run loses the pods, and the solo run brings them in (46-53 s, inside the card's 40-120 s). The canon ships are unchanged and stay invulnerable.
- **Current rescue.** Two clusters were disabled and the third arrived at 25% health even without pilot fire. One of the original four scavengers now guards the approach. Stop that leader while getting one cluster through. Clearing all four is optional.
- **`salvage`: the scavengers hold the wreck field.** The objective is `all`: the 8 s scan and `destroy` on `wreck-scavengers`, and the text says to drive them off. A pilot who never fires cannot finish the node. Storyboard: solo success in 48 s; no-fire does not finish.
- The ambient Sector 83 service that killed a starter ship at `salvage` no longer rolls piracy (general rule, `faction-fleet.mjs`: a scheduled port service never rolls a pirate contract).

**Build 2026-12-02, version 27** (Chapter 3 design loop; Route S tuning untouched):
- **Kosh's death** (*Interludes and Examinations*, between *Ship of Tears* and *Shadow Dancing*): `call.enter` sets `canon.koshDead` on every route, and Garibaldi says it by message, off the record, as the call opens. The Kosh broker gate and Quill's broker scene are the coordinator's (chapter2.mjs, social-venues.mjs).
- Forks: V `broke` gives civilian +2 and no canon remember (audit 7); N `salvage` gives Ivanova − (audit 8); V `formation` relabelled "Hold the line, as Ivanova orders".
- **Route V has a fight.** `vmuster`: the Shadow line is hostile and fires on the two Minbari cruisers (`army`), three White Stars (`army-wing`) answer; every ship there is invulnerable, so it is spectacle the pilot flies through. `formation`: Third Mercy's captain calls for anyone at 12 s. `breakout`: Third Mercy starts 2.1 km from the platform at 25 m/s, and two green Shadow scouts (`mercy-hunters`, 4 s grace) come in ahead of it, between it and the platform, with Third Mercy's urgent hail at 3 km. Flythrough 2026-12-02 (`.tmp/ch3-flythrough-v/`, staged at `breakout` without `field`): first version (scouts 3.5 km behind, 35 m/s) the scouts never came within 2.8 km and Third Mercy arrived in 25 s; with the scouts ahead (standard tier) one went for the pilot and one for Third Mercy, both were destroyed, Third Mercy arrived at 97% after 43 s and the pilot fell from 80 to 13 hull, so the scouts are now green (not re-flown).
- **Quill needs no introduction**: she introduces herself, names Kosh's death and asks the Vorlon question in her own words.
- Payoffs: the 2258 black ship (`ch1.shadowGlimpse`) as "Your sensor log" hails at `vmuster`, `field`, `coverSorel` and `coverCivilians` ("Same shape"); Gorash Control remembers the 2259 Narn fleet (`canon.gorashShadowStrike`) at `choose`; the salvage scavengers say why.
- **Secret `secret.ch3.blackShipStopped`**: an encounter event on `screen-shadow` disabled (not destroyed), in both Gorash escorts; Resolute's disbelief; Morden or Garibaldi adds one line in every Route S debrief. Events and hails only; `mission-engagement.test.mjs` re-run (see status).
- Measured: see the storyboard notes below. The standard tool plays only Route N (no compact); Route V was measured with `.tmp/sb-compact.mjs` (the same runner with the compact set on accept).

Earlier findings (before version 23):

1. **Fork fixes for V `broke` and N `salvage`: approved, not applied.** With the fixes, both V options still involve Vorlon-camp people (Ivanova's order against Delenn's ask); the audit's fix moves `broke`'s signals off the camp.
2. **Suspicion: Route V has no enemy.** `shadow-line` is two invulnerable Shadow vessels with `hostile:false`; `formation` waits 60 s beside a disabled hulk; `breakout` escorts Third Mercy about 1,070 m (about 21 s at 50 m/s) with no hostile spawn. The plan had two Shadow scouts as hazards. The ◇ finale is the quietest node of the chapter.
3. **Suspicion: Route V assumes the player knows Quill.** `quill` says "a voice you know from Valens Passage", but no built scene introduces Neris Quill (the compact broker is still Kosh). Kosh's canon death between 3.2 and 3.3 is never mentioned on the route that serves the Vorlons.
4. **Suspicion: Route N's rescue may be unwinnable in a starter ship.** Four **veteran** Salt Jackals on three cargo pods at 30 m/s (`minSurvivors:1`). The chapter's expected ship is a Frazi or Aurora; a Meridian floor of 40 % is the plan's rule. The storyboard's solo run decides it.
5. **Suspicion: Route N's salvage scavengers have no reason.** Two Salt Jackals with no ward attack the pilot; that is fine as "someone else wants the wreck", but no line says so.
6. **The glimpse is not paid.** `canon.shadowsRevealed` is set on all routes; nothing connects the battlecrab or the Sector 83 line to the black ship of 2258 (`ch1.shadowGlimpse`) or to Gorash 7 in 2.3.
7. Route S: the case contents (evacuation codes) and the uncovered ship's fate are well paid in the debriefs. `ch3.lastLightLost` and `ch3.blackGlassLost` have no reader after this mission.

## Threads

```json threads
{
  "missionId": "ch3-shadow-dancing",
  "memorableMoment": "Whatever you saved, Ivanova's relay at the end says that Sheridan went to Z'ha'dum and Garibaldi flew out to meet the Shadow ships, and neither has come back.",
  "plants": [
    {"flag": "ch3.patronRoute", "meaning": "formation, broke, delivered, turned, rescue or salvage", "payoff": "4.1 opening line, 4.2 who comes for you (with ch3.neshara), 5.3"},
    {"flag": "ch3.neshara", "meaning": "how many of the Neshara's four boats got away, 1 to 4", "payoff": "ch3-shadow-dancing breaks, rescue, nafter, podsLost | 4.2: Tavenn's Nial after `rescue`, the Drazi ship Hard Skin after `salvage`"},
    {"flag": "ch3.lirenn", "meaning": "home or lost; set only when the fourth boat got away", "payoff": "ch3-shadow-dancing nafter and podsLost"},
    {"flag": "ch3.mordenCase", "meaning": "carried or refused", "payoff": "4.1 Sorel's greeting on the Shadow route"},
    {"flag": "ch3.lastLightLost", "meaning": "the uncovered Last Light was destroyed (Cover Sorel branch)", "payoff": "ch3-shadow-dancing debrief | (proposed) planned ch4: Last Light's survivors or their absence in the 4.2 convoy"},
    {"flag": "ch3.blackGlassLost", "meaning": "the uncovered Black Glass broke up with Sorel aboard", "payoff": "ch3-shadow-dancing debrief | planned ch4: Hadrik Sorel is the Shadow broker after Morden (decision 8); if lost, someone else takes his stool"},
    {"flag": "canon.shadowsRevealed", "meaning": "the Shadows have been fought in the open", "payoff": "chapter 4 setting"},
    {"flag": "canon.koshDead", "meaning": "Kosh was killed (Interludes and Examinations); set in `call.enter` on every route, with Garibaldi's line", "payoff": "ch3-shadow-dancing quill (Quill names his death) | coordinator: Kosh broker gate in compact-vorlon and compact-vorlon-break, Quill broker scene"},
    {"flag": "secret.ch3.blackShipStopped", "meaning": "(proposed) the pilot disabled the Gorash battlecrab", "payoff": "planned ch4: Sheridan's people (or Morden's) ask how; a small reputation or permit reward"}
  ],
  "payoffs": [
    {"flag": "ch1.mordenAnswer", "from": "ch1-chrysalis", "how": "Morden's voice at `morden` (want or duty)"},
    {"flag": "ch1.shadowGlimpse", "from": "ch1-chrysalis", "how": "(proposed; Chapter 1 agent's flag, source mission to be confirmed) a voice on `launchConvoy` (S) and on `vmuster` / `field` (V, N): the captain's sensor log matches the contact to the black ship that crossed the lane in 2258. Same shape."},
    {"flag": "canon.gorashShadowStrike", "from": "ch2-twilight", "how": "(proposed) Gorash Control or Resolute: this is where the Narn fleet died last year"}
  ],
  "secret": {"flag": "secret.ch3.blackShipStopped", "how": "On either Route S branch, disable the battlecrab (the existing `gorashEvents` already test `groupDisabled:'screen-shadow'`). A new encounter event on `screen-shadow` with trigger `disabled` sets the flag and plays Resolute's disbelief. The debrief speaker (Morden or Garibaldi) adds one when-gated voice. No tuning change: it rewards a rare, earned outcome the build already allows."}
}
```

## Excitement opportunities

| # | Idea | Lever | Size | Serves |
|---|---|---|---|---|
| 1 | **Run from a Shadow (V `breakout`).** Spawn 2 `shadow-scout` hostiles with `attackGroup:'third-mercy'`, `escortGraceSeconds: 4`, 2-3 km off Third Mercy's flank; slow Third Mercy to 35 m/s. A scout that can be hurt but not easily killed makes the escort a race to the platform. | spawn with grace; route speed | content (storyboard to tune) | gap 2 |
| 2 | **Hold the line under fire (V `vmuster`/`formation`).** Make `shadow-line` `hostile:true, attackGroup:'army'` (both sides invulnerable) so the beams cross the line while the player holds; add a proximity event on `third-mercy-burning` that plays Third Mercy's captain asking for anyone. Holding formation now costs something to watch. Verify that stray Shadow fire on the player is survivable. | spawn fields; event hail | content (verify) + writing | gap 2; Fork V weight |
| 3 | **Same shape.** Glimpse voices on `launchConvoy`, `vmuster` and `field` (Threads). On Route S add Resolute or Gorash Control naming Gorash 7. | voices with `when` | writing | `ch1.shadowGlimpse`, `canon.gorashShadowStrike` |
| 4 | **Quill names Kosh's death.** Rewrite `quill` so the message opens on Kosh's death (own words: the one who spoke for them on Babylon 5 is gone, and they are watching who keeps their place now), and drop "a voice you know". Gate the line on `canon.koshDead` if that flag is added. Also ask the Vorlon question here in Quill's words: one day they will ask who you are. | node text; voice with `when` | writing | Vorlon question; canon |
| 5 | **Stopped a black ship (secret).** The S-route secret above: event on `screen-shadow` disabled, `flag` effect, Resolute's line, one debrief voice. | event with `flag` effect | content + writing | secret; planned ch4 |

## Decisions for the owner

- **D1 (approved 2026-11-28, not applied):** apply the V `broke` and N `salvage` effect fixes.
- **D2 (recommended):** give Route V a fight (ideas 1 and 2). The storyboard measures it afterwards.
- **D3:** introduce Neris Quill before 3.3 (a compact scene after `canon.koshDead`) or rewrite `quill` to need no introduction (idea 4).
- **D4:** check Route N's four veteran scavengers with the storyboard before any change.
- **D5:** approve the secret `secret.ch3.blackShipStopped` and reserve its Chapter 4 payoff.
