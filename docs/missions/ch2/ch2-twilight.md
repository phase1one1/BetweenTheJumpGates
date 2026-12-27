# 2.3 · The Long, Twilight Struggle (`ch2-twilight`)

| | |
|---|---|
| Canon event | The Narn fleet destroyed at Gorash 7 by Shadow ships; Narn bombarded and surrenders; G'Kar's address as he is removed from the council; Sheridan grants him sanctuary (*The Long, Twilight Struggle*, S2). Ends on the day Kosh leaves his encounter suit to catch Sheridan (*The Fall of Night*, S2 finale), with a Narn cruiser asking for sanctuary |
| Year, place | late 2259; Babylon 5 and Narn (5 jumps each way) |
| Contact | Mara Venn, Red Sector dock coordinator (`epsilon/station`, zone red, approach `person`) |
| Directors | Franklin (message chip; Medlab hail and voices), Sheridan (council feed, message), Londo (council feed; overheard in the Zócalo), G'Kar (council feed, pivot lines), Ha'Rin (clinic), Captain Na'Kal (Narn lane, finale) |
| Kind, version | campaign, `version: 66` (2026-12-26), `resolutionYear: 2260` |

## Player fantasy
You come after they won, which is when it counts. The moment to remember: on the way to Narn, with the refugees going the other way, you hear Londo read the terms and G'Kar speak as he is taken from the council chamber. Then the occupation tells you every crate will be inspected.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `crates` | Load two contraband-flagged crates | on the way there, Kosh goes by in his sealed suit without a word; Mara: "under rocks"; Franklin's chip; Mara says why she asks you again (`ch1.report`) | urgency | none | — | 30-60 s |
| `narnApproach` | 5 jumps to the Narn gate | the step's text tells of Gorash 7 and four days of mass drivers; at undock ISN: the Narn fleet was destroyed at Gorash 7, and after four days Narn has surrendered. Four ships from Narn pass on their way to the station: the refugee transport Ni’Vash (hails at 600 m), two refugee ships and, near the gate, the relief tug Ka’Lar (hails at 300 m). On the lane, one line of the council feed per system: Londo’s terms (Ross 128); Londo orders G'Kar out over Sheridan’s sanctuary (Tau Ceti); G'Kar's two pivot lines, carried by ISN from the chamber (Ventari, Quadrant 14) | a long dark road, grief | none | ship lost | about 1-2.5 min |
| `surrender` | **Fork A**: declare (◆) or run (◇) | the occupation notice; Sheridan: "Neutral is all I've got"; (`ch1.shadowGlimpse`) the Gorash 7 survivors describe black ships of the wrong shape, and your log flags the 2258 contact. The council speech was heard in flight and is not repeated | a mystery answered, then defiance | none | — | 1-2 min |
| `declared` | Dock at the anchorage past the duty post | Ha'Rin: Na'Kal's cruiser keeps a Centauri patrol off the right of the lane, a Narn strike wing holds the left (fleet clash); with it Na'Kal's G'Quan (`jador-cruiser`, invulnerable) arrives right of the lane beside the anchorage, ahead of the pilot, takes fire from a 3-Sentri patrol (`occupation-patrol`, ordered onto the cruiser only) and returns it after 45 s; Na'Kal hails at 4 s: "my ship has not" | swallowing it | background clash and skirmish (never on the pilot) | crates lost | 1-2 min |
| `run` | Fly the charted left flank, stay outside the 420 m scan ring, dock | customs: "Stand by to be scanned"; the same clash, cruiser and hail | held breath | customs scan, pursuit | scan completes (crates seized) | 1-2 min |
| `clinic` | **Take the wounded home** | Ha'Rin counts twice; the patient with the crushed leg; Ha'Rin: Na'Kal's ship has nowhere left to go, here are its worst wounded, "One hold unit. I counted." Loads `narn-wounded` | "That is when it counts" | none | — | 30-60 s |
| `seized` → `seizedWounded` | Dock at the anchorage anyway, then take the wounded home | Ha'Rin by relay: "The crate is gone. The wounded are not."; Na'Kal hails at the gate and says he holds the lane; at the hatch, the same stretchers. Loads `narn-wounded` (the seized lot no longer blocks the hold) | loss, then purpose | customs fight if it is still on you | — | 1-2 min |
| `homeward` | 5 jumps home, deliver the wounded to Babylon 5 | one call at each place: as you leave Narn Ko’Mar, a gunner in your hold, asks when Narn is gone; at Quadrant 14 Sha’Tel, an engine hand, tells what he asked her (both only while `ch2.narnWounded` is `aboard`); at Kar Desh Sheridan to the relief pilots: G'Kar stays; at Tau Ceti Ves'Tara; at New Harbor Ha'Rin's relay (per outcome); at Babylon 5 Franklin, with his team and Ivanova at bay four (wounded aboard), or else C&C clears you in | quiet purpose | none | ship lost: no new failure, the run goes on to `sanctuaryDock` without the wounded | about 1.5-2.5 min |
| `sanctuaryDock` | **Fork B**: sell Refa the hiding place (◆, 700 cr; Centauri +12, Narn −5), refuse and fly with Ivanova (◇; Narn +8, Centauri −3), or sell him a wreck instead (`decoy`, ◇; Narn +8, Centauri −3; needs the word `warm-wreck`, Ka'Teth at Gorash; sets `ch2.sanctuaryBounty='refused'`, `ch2.sanctuaryDecoy=true`) | Ivanova at the hatch: the cruiser is Na'Kal's, "you were the relief ship on his lane"; (wounded delivered) "Franklin has your passengers... Let's go get the rest of them"; she leaves the bay, and only then does Refa's attaché step out; refused, he answers by radio on the way | the clock running, a debt | none | — | 30-60 s |
| `sanctuaryBattle` | Fly with Alpha Wing to the cruiser behind Epsilon III; keep the fighters off it until it jumps | Alpha Wing chatter on the way, on the flight clock (22 s and 46 s) unless the cruiser is already spotted; three scouts round the limb within 3 km of the escort rendezvous or after 90 s (70 s on the bounty path), mark it, then stay on it holding fire until an Alpha pilot is with the cruiser (8 s grace), and engage: one takes that pilot, the other two strafe the cruiser; 35 s after the spotting they engage anyway (`scouts-engage`, Ivanova); the cruiser holds short until the Octurion is destroyed, then crosses the gate while surviving Centauri fighters break off for the gate. A single critical cue starts at gate opening. Vettari speaks after emergence and Sheridan answers before the attack | the set piece | 3 scouts, 4 fighters on the cruiser and 4 on Alpha Wing, plus 5 bounty reserves initially attacking Alpha. From 20 s after arrival until the Octurion falls, the reserves switch to the cruiser if all four strike fighters are still targeting it within 3 km. **Shared** with Alpha Wing, the cruiser and B5’s grid. Both Alpha elements return to B5 on rescue or loss | cruiser crippled (`cruiserLost`) | 5-7 min |
| `cruiserEscaped` / `cruiserLost` / `cruiserStranded` | Continue | She is the series' ship and always gets away. Under cover she jumps at once; crippled, she limps through hours later with a hundred dead; late, she goes through alone. The text never says that the warship came: a ship lost or late may never have met it. Only a crippled ship triggers the rescue report. With the wounded delivered: Franklin (escaped) told a ward of Narn their ship made the jump; (lost) they ask who else is alive. In the battle, Na'Kal's hail and jump-out name the pilot who carried his crew. **The seller is never thanked:** with `ch2.sanctuaryBounty` = `taken` Na'Kal leaves saying that someone told the Centauri, and Ivanova is making a list of the humans who knew. | — | none | — | 20 s |
| `night` | Dock at Babylon 5 | nothing | — | none | — | 30-60 s |
| `fall` / `fallAfter` / `fallLost` | Continue (year turns; `fall` is the success ending: clinic open and the cruiser escaped) | the garden; a man falling; light with wings; the Narn and the Drazi each name their own; Mara: "Keep it."; Na'Kal's thanks, or for the seller his question to the whole station (who told the Centauri?); last, overheard later in the Zócalo, a Drazi asks Londo what he saw: "I saw... nothing."; (anyone Morden asked) something seems to ask a question that is not about what you want | awe | none | — | 1-2 min |

## Forks

| Fork | Option | Mark | Why | Sets | Pays off |
|---|---|---|---|---|---|
| A `surrender` | `declare` Declare the cargo at the occupation post | ◆ | pays Refa's occupation a third as duty (Shadow camp), even though Sheridan asked for it | `ch2.clinicCargo='declared'`; Centauri +4 | Morden's compact voice ("Sensible"); 3.1; 5.3 |
| | `run` Run the blockade for G'Kar's people | ◇ | serves G'Kar against the occupation (Vorlon camp) | `ch2.clinicCargo='smuggled'`; Narn +8, Centauri −3; G'Kar + | `clinic` voice; Kosh's compact voice ("You carried what was needed past those who forbade it. Good."); 5.3 |

**Applied 2026-12-02 (v10):** option A, approved by the owner on 2026-11-28 (`docs/reviews/fork-pull-audit-20261128.md`, rewording 6). `declare` is `pull:'ambition'` with no Sheridan remember; `run` is `pull:'order'`. Kosh's compact voice moved to `smuggled`, and Morden gained a `declared` voice ([compact-scenes](compact-scenes.md)). Sheridan's message stays as an order the ◆ player obeys: the canon-camp rule marks by whom the act serves, not who asked.

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success (crates delivered, cruiser escaped) | 450 | one part from Dr. Franklin’s medical stores (Rare: 35 defense laser, 30 Pike launcher, 35 crystal-lattice shield); standing per fork; Ha'Rin remembers; `ch2.sanctuaryCruiser` escaped (old saves: `ch2.sanctuaryTender` carried over by the `2026-12-04-sanctuary-cruiser-flag` migration); year 2260; pull +2 to the chosen side |
| Failure (crates seized or lost) | 0 | `ch2.clinicOpen=false`; the garden still plays (`fallAfter`), and its last page says which of the wounded and the cruiser were saved; year 2260 |
| Failure (cruiser crippled at the hull floor) | 0 | `ch2.sanctuaryCruiser=lost`; the clinic stays open; the garden still plays (`fallLost`); year 2260 |
| Failure (cruiser misses the crossing with clinic open) | 0 | `ch2.sanctuaryCruiser=stranded`. The garden still plays (`fallLost`) with word that she went through alone. No rescue report. The year turns to 2260. |

The 700 cr bounty for selling the cruiser’s location is paid immediately to the pilot who takes it. The table shows the separate mission fee.

## Experience

Alpha Wing covers the cruiser and intercepts fighters. The G’Quan and the station grid engage the Octurion alongside the pilot. Judge the pilot’s contribution by whether the cruiser jumps with help and is crippled without it. Both checks remain required.

```json experience
{
  "missionId": "ch2-twilight",
  "nodes": {
    "crates": {"playerJob": "dialogue", "maxSeconds": 60},
    "narnApproach": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 120, "maxSeconds": 330, "threatOwner": "none"},
    "surrender": {"playerJob": "choice", "maxSeconds": 120},
    "declared": {"playerJob": "deliver", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 180, "threatOwner": "npc"},
    "run": {"playerJob": "deliver", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 180, "threatOwner": "npc"},
    "clinic": {"playerJob": "dialogue", "maxSeconds": 60},
    "seized": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 120},
    "seizedWounded": {"playerJob": "dialogue", "maxSeconds": 60},
    "homeward": {"playerJob": "deliver", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 120, "maxSeconds": 330, "threatOwner": "none"},
    "sanctuaryDock": {"playerJob": "choice", "maxSeconds": 120},
    "sanctuaryBattle": {"knownGap": "The plain bot loses the cruiser in 4 of 14 runs. The player model wins about half its flights in the refitted Meridian with 99% of its hull left (2026-12-25). The battle stays as the owner approved it.", "playerJob": "escort", "withoutPlayer": "any", "withPlayer": "success", "maxDeadAirSeconds": 75, "maxSeconds": 480, "threatOwner": "shared"},
    "cruiserEscaped": {"playerJob": "dialogue", "maxSeconds": 45},
    "cruiserLost": {"playerJob": "dialogue", "maxSeconds": 45},
    "cruiserStranded": {"playerJob": "dialogue", "maxSeconds": 45},
    "night": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 90},
    "fall": {"playerJob": "dialogue", "maxSeconds": 120},
    "fallAfter": {"playerJob": "dialogue", "maxSeconds": 120},
    "fallLost": {"playerJob": "dialogue", "maxSeconds": 120}
  }
}
```

`declared` and `run` have a background Narn-Centauri clash (`fleetEncounter`); whether the tool counts its ships as hostiles within 3,000 m is unknown, so `firstContactSeconds` is left out there. `run` is a smuggle; the flank is still the first waypoint, but not a goal on the checklist (`quiet`), so it should also succeed. The `night` dock has a fight before it only on the sanctuary path; its dead air is the station approach.

## Intent vs current build

**Build 2026-12-25 (v58), after the owner's playtest:** the two quiet flights, the seller, Londo and the prize list; the battle is unchanged. The owner's run had 136 s of nothing on the way out and 96 s on the way home. The feed is tied to the systems the ship passes (presence hails on the lane), not to a clock, so it keeps pace with any drive. The radio shows only the newest line, so each place carries one short line. Flown on autopilot in the sim, a stock ship passes a line about every 9 to 11 s on the lane and reaches Narn after about 65 s; the owner's ship passes one every 5 to 6 s and arrives after about 42 s, with the last line on the air for about 7 s before the scene at Narn opens. The four ships spawn with the first second of flight, so a pilot who waits in the dock still meets them; they dock at the station once the pilot has left. How they read on screen is not yet confirmed on film in their present places.
**Build 2026-12-22 (v53): lines moved, no fight changed.** Ves'Tara, the turned-back tug and Sheridan spoke in systems the pilot only passes in hyperspace, so nobody heard them; they now speak at the start of each ride. In `sanctuaryBattle` the Alpha Two exchange runs on the flight clock and C&C's jump signature comes 65 s after the spotting (it was 30 s), which cuts the longest quiet stretches.

**Build 2026-12-18 (v51), the debt (owner's ideas 1 and 2):** the two halves now touch. At Narn, Na'Kal's cruiser covers the relief lane on both fork paths: an invulnerable G'Quan and three green Sentris on ordered fleet targets (`retarget` with `otherTargets:[]`), due on the same tick as the shared raid (both 1 s in; the raid was at 3 s) and after it, so the clash is still admitted, but on its own trigger: a crowded Narn can hold the raid for 20 s, and a straight run to the dock takes 10. If the raid is held, the cruiser comes and the raid is dropped with Ha'Rin's relay line; Na'Kal's own hail always plays. The cruiser stands 2.7 km from the clash, on the other side of the lane (nearer, the raid’s Anvil missile killed the patrol in 6 s), 1.1 km from the anchorage (the patrol starts under 3 km from the gate, inside the pacing envelope), and holds its own fire for 45 s; the patrol outlasts a 10 to 18 s flight to the dock; flown at full and half throttle, the cruiser is in front of the pilot for 4 to 10 s of it. The patrol is hostile on radar but bound to the cruiser; it never turns on the pilot, and the cruiser cannot be lost there. Ha'Rin then loads the cruiser's worst wounded (`narn-wounded`, ordinary cargo, not contraband) at the clinic, or on the seized path after the pilot docks at the anchorage anyway (`seizedWounded`). `homeward` is a `deliver` to Babylon 5: on success `ch2.narnWounded` goes from `aboard` to `medlab`; a lost ship still continues to `sanctuaryDock` (`onFailure`), without the wounded. Engine: a lot whose delivery leg already failed no longer blocks the next pickup of the same run (`cargoPickupPilot`, `mission-entities.mjs`). Node voices are capped at three, so `fallAfter` carries only the "ship from Narn" line and `fallLost` is unchanged; the wounded pay off in `cruiserEscaped` / `cruiserLost` (Franklin) and `fall`.

**Build 2026-12-04 (v23), owner playtest fixes:**

- **Hull: the Octurion (owner's choice, 2026-12-04).** The Centauri warship is the 280 m Octurion battleship, not the Primus. It holds about 1.6 km short of the gate and of the cruiser's gate stop, so it overlaps neither.
- **The warship is destroyed, not disabled (engine).** A `killableBy` ship is never disabled or made a prize (`resolvePrizeDamage`), and a station fire order outlives its node while its group still lives (the grid finishes it after the cruiser jumps). `cruiserEscaped` and `cruiserLost` open the grid on a warship that still stands, so both texts' wreckage is true. The grid opens at 4.8 km (was 3.2 km) and fires 3 s later (was 5 s), so the tougher hull still dies before the cruiser reaches the gate.
- **The scouts fight (owner).** They no longer jump out: they hold fire on the cruiser until an Alpha pilot is with it, then one engages that pilot (`attackPattern:'split'`) and the others strafe the cruiser (three again since 2026-12-04 at the owner’s request); `scouts-engage` turns them loose 35 s after the spotting, so an idle pilot cannot stall them. Alpha Wing stays on the gate waves; the scouts are the pilot's kills.

**Build 2026-12-02 (v11), measured by storyboard** (`.tmp/sb-retune/ch2-twilight.md` in worktree `ch2-batch`, 2 paths; WARN, 9 pass, 0 fail):

- **Fork marks: option A applied** (above), with the compact voices re-keyed.
- **The long road has voices** (idea 3): on `narnApproach`, ISN at undock, Ves'Tara at Tau Ceti and an empty relief tug turned back at Quadrant 14; on `homeward`, Sheridan at Tau Ceti (G'Kar is a guest of Babylon 5) before Ha'Rin's relay in Epsilon. The legs are teleported by the storyboard, so these hails were not timed.
- **The glimpse pays off** (idea 1): a `surrender` voice on `ch1.shadowGlimpse` (black ships of the wrong shape at Gorash 7; your log flags the 2258 contact). The tool does not carry Chapter 1 flags, so it is unmeasured.
- **Mara's question** (idea 5): `crates` voices on `ch1.report`. **The Vorlon question** (idea 2): a `fall` / `fallAfter` voice for anyone Morden asked.
- **Sanctuary fight unchanged, measured again:** solo saves the tender in 18.4 s (lowest 49 % and 66 % in the two runs); no-fire loses it at 12.7 s (6 %). A second flight of two green Sentris (D4) was tried and reverted: launched off the warship at 10 s it lost the tender with the player in 2 of 2 runs; from the attackers' spawn at 12 s, solo lost 1 of 2 runs and the other ended at 19 %. D4 stays open; the garden carries the finale for now.
- Remaining WARN (tool): the Narn cruiser and the Hyperion start inside sensor range of the pursuit fighters (invulnerable set pieces that do not take the fight from the player); 34 s of dead air on `declared` (the approach to the duty post).

History, before the 2026-12-02 build:

1. **Fork marks: option A approved, not applied** (above).
2. **Suspicion: ten jumps with almost nothing in them.** `narnApproach` and `homeward` are 5 jumps each (about 250 s each at 50 s per leg) with no hail on the way out and one on arrival home. The chapter finale spends about 9 minutes in hyperspace and transit.
3. **Suspicion: the finale fight is 15-20 s long.** Measured 2026-12-01 (status): no-fire lost the tender in 12.7 s, a solo Meridian saved it in 18.4 s. The agency is right; the duration is not a finale. The Primus and the Hyperion are invulnerable and the Centauri cruiser's destruction happens in the next node's text, not on screen.
4. **The glimpse never pays off.** `surrender` sets `canon.gorashShadowStrike`, but nothing tells the player that the ships at Gorash 7 were the kind they may have seen in 2258 (`ch1.shadowGlimpse`, being added by the Chapter 1 agent).
5. `fall` and `fallAfter` are identical except the ending; fine. The garden scene plays for everyone, which is right for a canon reveal.
6. The tender's fate is acknowledged but never paid forward (`ch2.sanctuaryTender` is read only in `fall`). Superseded 2026-12-04: the set piece sets `ch2.sanctuaryCruiser`, which ch3-severed-dreams reads.

## Threads

```json threads
{
  "missionId": "ch2-twilight",
  "memorableMoment": "On the way to Narn, past the refugees coming out, the council feed carries Londo's terms and G'Kar being taken from the chamber, still speaking; then the occupation announces that every crate will be inspected.",
  "plants": [
    {"flag": "ch2.clinicCargo", "meaning": "declared or smuggled", "payoff": "compact-vorlon / compact-shadow voices | ch3-severed-dreams (proposed) Franklin's trust | planned ch5: 5.3"},
    {"flag": "ch2.clinicOpen", "meaning": "the clinic on Narn stayed open", "payoff": "ch2-twilight homeward and fall | planned ch4: Ha'Rin in the Narn resistance supply line"},
    {"flag": "ch2.sanctuaryCruiser", "meaning": "the Narn cruiser jumped out under cover (escaped), was crippled first (lost) or went through alone (stranded)", "payoff": "ch3-severed-dreams deported: a Narn guard at the ramp knew people aboard"},
    {"flag": "ch2.narnWounded", "meaning": "Na'Kal's wounded are aboard (aboard) or delivered to Medlab (medlab); absent before v51", "payoff": "ch2-twilight homeward, sanctuaryDock, sanctuaryBattle, cruiserEscaped, cruiserLost and fall"},
    {"flag": "ch2.sanctuaryBounty", "meaning": "you sold Refa the cruiser's hiding place (taken) or refused", "payoff": "in-mission: earlier scouts, a reserve wing, the paid scout's gloat, Ivanova's lines in cruiserEscaped and cruiserLost, Na'Kal's last hail (jump-out-sold) and his question in fall and fallAfter"},
    {"flag": "canon.gorashShadowStrike", "meaning": "Shadow ships destroyed the Narn fleet at Gorash 7", "payoff": "ch3-shadow-dancing Route S at Gorash (proposed 'same shape' voice)"},
    {"flag": "canon.vorlonsRevealed", "meaning": "Kosh left his encounter suit in front of the station", "payoff": "compact-vorlon offer"}
  ],
  "payoffs": [
    {"flag": "ch2.lane", "from": "ch2-coming-of-shadows", "how": "Quadrant 14 platform voice in `surrender`: the Centauri saw you scan the burned freighter at Narn"},
    {"flag": "ch1.shadowGlimpse", "from": "ch1-chrysalis", "how": "(proposed; flag being added by the Chapter 1 agent, late 2258, so the source mission is to be confirmed) `surrender` voice: the relays say nobody could lock on to the ships at Gorash 7, black and the wrong shape, and you have seen that shape cross a lane before"},
    {"flag": "ch1.report", "from": "ch1-firing-line", "how": "(proposed) Mara in `crates`: she asks you because you told the truth for Gwen (true), or because you are the pilot who signs what is put in front of you (company)"},
    {"flag": "ch1.mordenAnswer", "from": "ch1-chrysalis", "how": "(proposed) `fall` narration voice: last year a man asked what you wanted; tonight, in the garden, something seems to ask who you are"}
  ],
  "secret": {"flag": "secret.ch1.*", "how": "Slot reserved for the Chapter 1 agent's secret: one when-gated `fall` voice (a witness in the garden who recognises you from it)."}
}
```

## Excitement opportunities

| # | Idea | Lever | Size | Serves |
|---|---|---|---|---|
| 1 | **Same shape.** A `surrender` voice `when:{flag:'ch1.shadowGlimpse', equals:true}`: the relay's description of the Gorash 7 ships, and the captain's sensor log flagging the 2258 contact. The mystery planted in Chapter 1 gets its first answer: it was real, and it killed a fleet. | voice with `when` | writing | `ch1.shadowGlimpse` payoff; plant for 3.3 |
| 2 | **The Vorlon question.** A `fall` narration voice for anyone who met Morden (`when:{any:[{flag:'ch1.mordenAnswer',equals:'want'},{flag:'ch1.mordenAnswer',equals:'duty'}]}`): a year ago a pleasant man asked what you wanted; standing in the garden, it seems to you that the light is asking something else: who you are. Own words, no quotation. | voice with `when` | writing | the Vorlon counterpart to Morden's question; sets up the compact |
| 3 | **ISN on the long road.** Presence hails on `narnApproach`: ISN at Epsilon at undock (mass drivers over Narn, the council in session); Ves'Tara at Quadrant 14 (Ka'Dar's families are asking about home); a Quadrant 14 relief pilot coming the other way (empty, turned back by the occupation). On `homeward`: Sheridan at Quadrant 14 about sanctuary. | presence hails, `speaker:'ISN'` | writing | dead air (gap 2) |
| 4 | **The Centauri cruiser dies on screen.** In `sanctuary`, an event on `sanctuary-tender` proximity to its exit (or on `sanctuary-attackers` destroyed) plays Babylon 5 control: "Defence grid, fire." Then `tenderSafe` is earned on screen. A cheaper alternative is moving the line from `tenderSafe.text` into an event hail. | event hail (destroyed trigger) | writing | finale weight (gap 3) |
| 5 | **Mara's question.** `crates` voices on `ch1.report`, so the coordinator who hired you in 2258 says why she is asking you again. | voices with `when` | writing | recurring Chapter 1 person |

## Decisions for the owner

- **D1 (approved 2026-11-28, not applied):** apply option A, and re-key the Kosh compact voice to `smuggled`.
- **D2 (recommended):** the glimpse payoff (idea 1) and the Vorlon question in the garden (idea 2). Writing for Opus.
- **D3 (recommended):** presence hails on the ten jumps (idea 3).
- **D4:** a longer sanctuary fight (a second pair of Sentris on an event when the first pair is disabled), or keep it short and let the garden carry the finale. The storyboard measures it at under 20 s today.
