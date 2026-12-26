# 4.1 Falling Toward Apotheosis (patron route)

Built in `content/missions/chapter4.mjs` (version 25, 2026-12-25) from the design card in `docs/plans/chapters/ch4.md`. The card below is the design; **Build notes** say where the build differs and why.

## Build notes

- It is episode 4.1 of the campaign again and 4.2 needs it resolved, won or lost. It closes once the ancient powers have left.
- `gate` and `burn` show one clock, “Time to get clear”, which runs 140 seconds across both.

- One offer per definition: 4.1 is offered by Sheridan in Command (approach `person`). The start node `call` (dock at Babylon 5, already docked) branches by compact, as 3.3 does: `orderV` is Neris Quill's message and `orderS` Hadrik Sorel's recording (or the Gorash relay), both played at the Babylon 5 berth; `order` is Sheridan. The Valens Passage and Gorash venues therefore do not offer it.
- Morden's 2261 lines are hails on `leg` (Tau Ceti), not scene voices: his speaker entry ends in 2260 and his Zócalo presence keys on it, so extending the years would seat him in the Zócalo in 2261. The +100 cr for `secret.ch3.blackShipStopped` rides on the `call` branch into `orderS`.
- The three transports are three single-ship groups (`coop-long-tare`, `coop-second-shift`, `coop-night-scale`) so their departures stagger (their own 200 m/s, 10.1, 13.9 and 15.5 km from the gate stop; measured with the looters beaten, the first two are gone at 74 and 93 s, the gate lane and the jump included) and each loss is its own event. `gate` fails when all three are destroyed or disabled. The looters hand off to the next transport when theirs jumps, dies or loses power (`departed` and `down` events with `retarget`; until 2026-12-19 they kept shooting a disabled ship, so an idle pilot still saved two). Any lost transport sets `ch4.coopSurvivors` to `half`.
- `looters2` is a hostile spawn, which may not carry `when`; it rides on a timed event 15 s into `burn` (45 s into the climb) whose `when` is the noisy options (warned, relayed, listed).
- A node takes at most 8 encounter events, so the card's `gate` is two nodes: `gate` (0-30 s: contacts, the hand-offs and losses) and `burn` (30-120 s: the planet-killer, the second looters, the strike); waits stay within 10-90 s. Each has a timeout past its wait (60 s, 120 s), so a node whose transports are all lost resolves. Group triggers read state, so `burn` repeats the hand-off and loss events without their hails. “Long Tare’s through.” is a hail of its own, because the hand-off event never fires once the looters are down. `burn` carries the card's `gate` expectations, with first contact from 0 s (the looters are already on the lane).
- **The count.** The answer at the dock decides who is aboard. Warned, relayed, listed or drilled: Long Tare 311, Second Shift 283, Night Scale 206 (800). Silent, jammed or paying: 155, 142 and 103 (400). Kel’Rosh’s numbers follow it, and the manifest at the end gives one line for each ship: how many were aboard and whether she landed.
- **Kel’Rosh gets out.** 12 seconds into the flight home he says that he left on the last cutter, with the list.
- **Night Scale’s tow.** Her drive dies 24 s into `burn` (54 s into the climb). She lies still until a pilot flies within 350 m, then follows at 150 m/s while the pilot stays there (`ward-tow.mjs`, the tow of 1.2 and the rescues). The marker and the step’s line point at her. Measured through the real tick: a line taken 5 s after the drive dies has her through at 81 s, one taken at 20 s has her through at 96 s, after Ventari burns off her bow (38° to 84° to the side as she climbs, never astern). Her lane starts 1,800 m above the others, because a transport left dead at the gate’s outer mark blocked the next ship on the same line. With no line she is lost at 110 s with the count halved, and the mission goes on. Flown with the ordinary controls from up to 2.5 km off on each axis, ten starts out of ten bring her home with the looters out of the way, and nine out of ten when the pilot first shoots down all four in the chapter 4 Sky Serpent refit (`sky_serpent-retrofit`); in the tenth the fight lasted until 60 s. No idle pilot does. While she is on the line Kel’Rosh calls Second Shift through and says he will wait for her, and at 79 s, once Ventari has broken, *Night Scale* says she can’t find it on the plot. Both lines are true on the line or off it.
- The planet-killer arrives by `arrival:'vortex'` as `burn` begins (30 s into the climb) and crosses slowly (32 m/s) to its firing station. `bodyStrike` (shatter, `by:'pk'`, charge 14 s, flag `canon.karDeshDestroyed`) fires 50 s into `burn` (80 s); the planet-killer leaves through the general `jumpOut` effect when `strike` begins. Kel'Rosh's count line comes 6 s into `strike`, so his line as *Night Scale* jumps is read first.
- Geometry: the sim systems are small (gate about 3.1 km from the port, planet body of radius 3.8 km at the same place in every system), so the lift-lane marker is 7.5 km from the gate, not 9 km above the planet, and the probe sits 8 km out in the belt. The first looters wait 5.0 km down the lane from Long Tare; the second pair appears on the lane ahead of Night Scale. The card’s 10-45 s first-contact window is corrected to 0-45 s: the looters are on the scope as the climb starts, and a pilot who goes out to meet them makes contact within seconds.
- Rewards: 720 cr; Narn standing +8 on the options that fill every bunk, −3 on the others. Final landing scene `count` at Babylon 5 carries the after-action text; `lost` is a comms scene.
- The flight home stops at Tau Ceti (`relief`, a travel node where Kessa Dorn's cutters meet the transports), so no leg is more than two jumps.


| Field | Value |
|---|---|
| id | `ch4-apotheosis` (replaces a-necessary-silence, the-debt-comes-due) |
| chapter | 4 |
| canon | event: the Vorlons destroy worlds touched by the Shadows and the Shadows strike back; the Vorlon ambassador is destroyed on Babylon 5 · episodes: *Falling Toward Apotheosis*, *The Long Night* · year: 2261 |
| kind | campaign |
| offer | Vorlon-sworn: **Neris Quill**, Valen's Passage (`valens_passage/valens_passage-port`), `broker`. Shadow-sworn: **Hadrik Sorel**, Gorash (`gorash/gorash-port`), `broker`, with **Morden** by message from Centauri Prime; if `ch3.blackGlassLost`, Morden's message alone, the codes read out by the Gorash relay. No compact: **Sheridan**, Command (`epsilon/station`, zone `command`), `person`. Gate: 3.3 resolved, year 2261 |
| directors | Vorlon: Neris Quill. Shadow: Hadrik Sorel, Morden (message). None: Sheridan, passing on Lorien's warning. All: Kel'Rosh (weighmaster, original) |

**The world.** The `kar_desh_belt` system's planet is **Ventari**, a Narn-run colony world registered with the League. Its cooperative mines the outer belt from Ventari Cooperative station (`kar_desh_belt-port`), which survives. The cooperative took in a relief office paid for by Neris Quill's people, and a Shadow probe was seeded in its outer belt. The Vorlons come for the world because of the probe. The strike is the canon planet-killing campaign; the world is original; the captain decides only who gets out.

**Brief (shared).** Job: reach the Ventari cooperative and cover its transports out of the system. Success: at least one transport clears the jump gate. Failure: all three transports are lost.

**Nodes**

| # | Node | Objective | Where | Spawns / notes |
|---|---|---|---|---|
| 1 | `order` | choice (Continue), one scene per route | offer berth | — |
| 2 | `leg` | travel | `wayfarer` | one hail (Tau Ceti traffic) |
| 3 | `belt` | dock | `kar_desh_belt/kar_desh_belt-port` | `probe`: 1 × `cargo` "Unregistered probe", invulnerable, neutral, in the outer belt 9 km off the lane (secret) |
| 4 | `decideV`, `decideS`, `decideN` | choice, **Fork** (one node per route, `compact` branch) | `at kar_desh_belt/kar_desh_belt-port` | — |
| 5 | `cover` | travel to the lift-lane marker, radius 1500 m, 9 km above Ventari on the gate side | `kar_desh_belt` | `coop`: 3 × `cargo` "Cooperative transport Long Tare", "Second Shift", "Night Scale" at the orbital lift; route `independent` to the gate with `gateDeparture`, `departs` staggered so they leave about 0, 45 and 90 s into `gate` |
| 6 | `gate` | wait 150 s; `failWhen` all of `coop` destroyed | `kar_desh_belt` | `looters`: 2 × `salt-jackal` "Belt looter" hostile, `attackGroup:'coop'`, `escortGraceSeconds:15`, from the belt flank. `looters2` (event at 70 s, `when` on the noisy options): 2 × `salt-jackal`. Planet-killer timeline below |
| 7 | `strike` | wait 20 s | `kar_desh_belt` | the planet-killer turns and leaves through its own jump point |
| 8 | `home` | dock | offer berth | The messages that used to play over Kar-Desh in `strike` arrive on this flight, as the pilot passes Tau Ceti and Ross 128. |
| F | `lost` | choice (Continue) | `at` offer berth | failure path from `gate` |

Fight: a hold. Two looters, two more when the captain made noise, against three transports that fly their own route to the gate; the transports never wait for the player. The fork changes how many people are aboard and how big the fight is.

**What the player sees: the planet-killer timeline** (the first design; v14 runs it in about 120 s, as the notes at the top say; seconds into `gate`; the player is at the lift-lane marker, so Ventari fills the forward view and the transports climb toward and past the player to the gate behind).

| t | Sim | On screen | Voice |
|---|---|---|---|
| 0 | `coop` climbs from the lift; `looters` spawn on the belt flank | Ventari ahead, three hulls rising out of the cloud tops | **Kel'Rosh:** "Long Tare's up. Three hundred and eleven aboard. Second Shift, stop arguing and close your hatch." |
| 15 | looters engage | tracer fire on the lane | **Ventari traffic:** "Escort, traffic. Two contacts off the belt, low, not squawking." |
| about 45 | Long Tare jumps (`gateDeparture`) | the gate flares behind the player | **Kel'Rosh:** "Long Tare's through." |
| 55 | event `pkArrive` (timed trigger, section 5 need 1): spawn `pk`, 1 × `vorlon-planet-killer`, invulnerable, untargetable, neutral, arriving through **its own jump point** (need 2) 14 km beyond the planet's limb | a jump point opens where there is no gate; the hull slides out, long and curved, lit along its length against the stars | **Ventari traffic:** "Unknown contact. No gate. It opened its own." **Kel'Rosh:** "Keep climbing. Don't look at it. Climb." |
| 55-105 | `pk` flies its route (90 m/s) to a firing station 6 km above the surface, facing the planet | it crosses the limb; the terminator lights its spine | — |
| 70 | `looters2` (noisy options only) | two more contacts off the belt | **Ventari traffic:** "Two more. They heard the beacon too." |
| about 90 | Second Shift jumps | gate flare | — |
| 105 | `bodyStrike` charge begins (need 3) | the emitter glows; light spills on the cloud tops for 8 s | — |
| 113 | `bodyStrike` fires, `kind:'shatter'`, `by:'pk'` | a beam strikes the surface for 4 s; bright fracture lines spread across the lit hemisphere | **Kel'Rosh:** "…two hundred and six. Two hundred and six on Night Scale." |
| 117-127 | the world's body state becomes `shattered` | the planet breaks into a glowing, expanding debris shell around a burning core; one long flash (with reduced motion: a fade, no flash); a low roar, then silence. Cosmetic only: no damage to ships | silence on the band for about five seconds |
| about 135 | Night Scale jumps with Kel'Rosh aboard | gate flare | **Kel'Rosh:** "Night Scale's through. That's the last of them." |
| 150 | `gate` succeeds if at least one transport jumped | the debris glows red; the belt is lit from the wrong side | — |

From then on `kar_desh_belt` renders the debris field instead of the planet (persistent, per world; flag `canon.karDeshDestroyed`). The cooperative station stays open; in 4.2 the captain flies through what is left.

**Scenes**

*order*, Vorlon route (Valen's Passage, Quill's table)
> Neris Quill has poured two cups and is drinking neither.
> **Neris Quill:** "Ventari has been touched. It will be cleansed. A few of the people there work for us, and they'll be told in time." She turns her cup a quarter turn. "You won't tell the others sooner. That's the job."
> If `ch3.patronRoute` = `formation`: "You held a line once when it cost a ship. They noticed."
> [Continue]

*order*, Shadow route (Gorash, the anchorage bar)
> **Hadrik Sorel:** "There's a probe in the Ventari belt. Ours, as it happens. The Vorlons found it, so now they're going to burn the place down to the rock." He slides a code chit across. "The co-op's beacon calls every looter in the sector. Jam it and you'll have a quiet lane."
> **Morden (message):** "Captain. You told me once what you wanted." If `ch1.mordenAnswer` = `want`: "I hope you still want it." If `duty`: "You said duty. Let's see whose."
> If `secret.ch3.blackShipStopped`: **Sorel:** "Our friends noticed what you did to one of their ships. They aren't angry. They're interested." (+100 cr)
> If `ch3.blackGlassLost`: Sorel's stool is empty. The Morden message carries the whole order, and the **Gorash relay** reads the codes in a flat synthetic voice.
> [Continue]

*order*, no compact (Command)
> **Sheridan:** "Lorien says they've stopped pretending. The Vorlons are killing worlds now, anywhere the Shadows have touched. Ventari is next and I can't stop it." He hands you a slate. "I can get people off. Children first, then the sick, then everyone else. That's the list."
> [Continue]

*leg* (Tau Ceti, hail)
> **Tau Ceti traffic:** "Ventari lane's open. Busy, though. Everybody's going the other way."

*decideV / decideS / decideN* (cooperative dock)
> Kel'Rosh is weighing ore on a scale older than he is. He doesn't stop.
> **Kel'Rosh:** "You've got a face like a pilot with news. Say it or buy something."
> Shadow route adds: the cooperative's distress beacon blinks on your board, broadcasting on every band.
> No compact adds: families on the dock; a man waving a credit chit for berths for his whole crew.

**Fork (one node per route)**

| Route | Option | Card | Consequence |
|---|---|---|---|
| Vorlon | ◇ Keep silent as ordered | +240 cr · Narn −3 · ◇ · Neris Quill remembers | The relief office staff board; the shift goes on. Half the bunks fill. One looter wave |
| Vorlon | ◆ Warn the colony | 0 cr · Narn +8 · ◆ · Kel'Rosh remembers | Every bunk fills. The noise brings a second looter wave. Quill knows before you leave the dock |
| Shadow | ◆ Jam the beacon as ordered | +250 cr · Narn −3 · ◆ · Hadrik Sorel remembers | A quiet lane, one looter wave, and the transports go out half full |
| Shadow | ◇ Relay it, as the lanes' rule says | 0 cr · Narn +8 · ◇ · Kel'Rosh remembers | Two League freighters answer and take the overflow. So do two more looters |
| None | ◇ Board by Sheridan's list | 0 cr · Narn +8 · ◇ · Sheridan remembers | The list boards in order, slowly; every bunk fills. The noise brings a second wave |
| None | ◆ Paying passengers first | +300 cr · Narn −3 · ◆ · Kel'Rosh remembers | Paying crews board fast and quietly. Half the bunks fill; one wave |
| Every route | Ask Kel'Rosh to call a leak drill (needs the word `leak-drill`, Va'Leth at G'Thar). ◆ for the Vorlon route, ◇ for the others | 0 cr · Narn +8 · Kel'Rosh remembers | Every bunk fills and only one looter wave comes. Sets `ch4.colony='drill'`, `ch4.coopSurvivors='full'`, `ch4.leakDrill=true` |

**Patron-camps entries (builder adds):** `ch4-apotheosis/decideV/silent` serves `valens_relief` (vorlon); `/decideV/warn` none; `/decideS/jam` serves `gorash_broker` (shadow); `/decideS/relay` none; `/decideN/list` serves `sheridan` (vorlon); `/decideN/paying` none. Every Vorlon-camp option is ◇, every Shadow-camp option ◆, and no fork has the same camp on both options. Systematic rule: every option that makes noise (warn, relay, list) fills the bunks and adds `looters2`.

*strike* (open band)
> The thing that killed Ventari turns, slowly, and opens a hole in space, and goes.
> Vorlon route: **Neris Quill (message):** "It's done. You did as you were asked." If you warned them: "You did as you liked. I'll remember which."
> Shadow route: **Hadrik Sorel (message):** "Now everybody's seen what the Vorlons are. Funny how that works."
> No compact: **Sheridan (message):** "Get them home. I'll find out what it cost."

*home* (offer berth)
> If `side.elder` was played: **Kessa Dorn (hail):** "My cutters met your transports at Tau Ceti. We've got blankets. We've got not enough blankets."

**After action.** "Ventari is gone. Long Tare, Second Shift and Night Scale reached Tau Ceti with eight hundred aboard." The count follows `ch4.coopSurvivors` (full: about eight hundred; half: about four hundred; one transport fewer per loss).

**Failure aftermath** (`lost`). "None of the transports cleared the belt. The cooperative's beacon kept calling after there was nobody left to answer it."

**Rewards.** 720 cr (plus fork credits). Narn standing +8 (full evacuation) or −3. Remembers as on the cards.

**Flags.** `ch4.colony` = `silent`|`warned`|`jammed`|`relayed`|`listed`|`paying` → 4.3 (Kel'Rosh on Bright Door), 5.3 ledger. `ch4.coopSurvivors` = `full`|`half`|`none` (from the fork and one `destroyed` event per transport) → 4.2, 4.3, 5.3. `canon.karDeshDestroyed` (set by the `bodyStrike` effect) → 4.2 `wreck`, the system's rendering. `secret.ch4.probeScanned` → 5.2.

```json experience
{
  "missionId": "ch4-apotheosis",
  "nodes": {
    "order": {
      "playerJob": "dialogue",
      "maxSeconds": 60
    },
    "leg": {
      "playerJob": "travel",
      "withoutPlayer": "success",
      "withPlayer": "success",
      "firstContactSeconds": null,
      "maxDeadAirSeconds": 90,
      "maxSeconds": 240,
      "threatOwner": "none"
    },
    "belt": {
      "playerJob": "travel",
      "withoutPlayer": "success",
      "withPlayer": "success",
      "firstContactSeconds": null,
      "maxDeadAirSeconds": 90,
      "maxSeconds": 240,
      "threatOwner": "none"
    },
    "decideV": {
      "playerJob": "choice",
      "maxSeconds": 60
    },
    "decideS": {
      "playerJob": "choice",
      "maxSeconds": 60
    },
    "decideN": {
      "playerJob": "choice",
      "maxSeconds": 60
    },
    "cover": {
      "playerJob": "travel",
      "withoutPlayer": "success",
      "withPlayer": "success",
      "firstContactSeconds": null,
      "maxDeadAirSeconds": 45,
      "maxSeconds": 120,
      "threatOwner": "none"
    },
    "gate": {
      "playerJob": "escort",
      "withoutPlayer": "success",
      "withPlayer": "success",
      "firstContactSeconds": [
        0,
        45
      ],
      "maxDeadAirSeconds": 25,
      "maxSeconds": 75,
      "threatOwner": "shared"
    },
    "strike": {
      "playerJob": "other",
      "withoutPlayer": "success",
      "withPlayer": "success",
      "maxDeadAirSeconds": 25,
      "maxSeconds": 30,
      "threatOwner": "npc"
    },
    "home": {
      "playerJob": "travel",
      "maxDeadAirSeconds": 90,
      "maxSeconds": 300
    },
    "lost": {
      "playerJob": "dialogue",
      "maxSeconds": 60
    },
    "burn": {
      "playerJob": "escort",
      "withoutPlayer": "failure",
      "withPlayer": "success",
      "maxDeadAirSeconds": 25,
      "maxSeconds": 120,
      "threatOwner": "player"
    },
    "relief": {
      "playerJob": "travel",
      "withoutPlayer": "success",
      "withPlayer": "success",
      "firstContactSeconds": null,
      "maxDeadAirSeconds": 90,
      "maxSeconds": 300,
      "threatOwner": "none"
    }
  }
}
```

```json threads
{
  "missionId": "ch4-apotheosis",
  "memorableMoment": "While the last transport climbs toward the gate, a Vorlon planet-killer opens its own jump point beyond Ventari and the world breaks apart behind the people you are covering, with Kel'Rosh still reading the count.",
  "plants": [
    {"flag": "ch4.colony", "meaning": "silent, warned, jammed, relayed, listed or paying (route and choice)", "payoff": "planned ch4: 4.3 families scene | planned ch5: 5.3 ledger page 2"},
    {"flag": "ch4.coopSurvivors", "meaning": "full, half or none of the cooperative got out", "payoff": "planned ch4: 4.2 wreck voice, 4.3 Kel'Rosh's people on Bright Door | planned ch5: 5.3 ledger page 2"},
    {"flag": "canon.karDeshDestroyed", "meaning": "the Vorlons destroyed Ventari; the system shows the debris from now on", "payoff": "planned ch4: 4.2 wreck leg flies through the debris"},
    {"flag": "secret.ch4.probeScanned", "meaning": "the captain logged the Shadow probe before the strike", "payoff": "planned ch5: 5.2 pod, Lyta knows the work"}
  ],
  "payoffs": [
    {"flag": "ch3.patronRoute", "from": "ch3-shadow-dancing", "how": "one when-gated line in each route's `order` scene"},
    {"flag": "ch1.mordenAnswer", "from": "ch1-chrysalis", "how": "Morden's message on the Shadow route names the old answer"},
    {"flag": "secret.ch3.blackShipStopped", "from": "ch3-shadow-dancing", "how": "Sorel or Morden: they are interested, +100 cr"},
    {"flag": "ch3.blackGlassLost", "from": "ch3-shadow-dancing", "how": "Sorel's stool is empty; Morden's message and the Gorash relay give the order"},
    {"flag": "side.elder", "from": "side-elder", "how": "Kessa Dorn's hail at `home`"}
  ],
  "secret": {"flag": "secret.ch4.probeScanned", "how": "Before the strike, fly within 600 m of the invulnerable probe in the outer belt, off the gate lane (encounter event, proximity trigger on `probe`, sets the flag and plays a short sensor voice)."}
}
```
