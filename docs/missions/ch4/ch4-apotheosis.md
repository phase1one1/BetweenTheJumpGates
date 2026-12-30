# 4.1 Falling Toward Apotheosis (patron route)

Built in `content/missions/ch4-apotheosis.mjs` (version 35, 2026-12-30) from the approved script `docs/plans/ch4-apotheosis-script.md`, which has every line and says how the flown part goes. **Build notes** say how the build does it. The card below them is the first design, kept for its reasons; where they differ, the notes and the script hold.

## Build notes

- It is episode 4.1 of the campaign and 4.2 needs it resolved, won or lost. It closes once the ancient powers have left.
- One offer per definition: 4.1 is offered by Sheridan in Command (approach `person`). `order` branches by compact, as 3.3 does: `orderV` is Neris Quill's message and `orderS` Hadrik Sorel's recording (or the Gorash relay), both played at the Babylon 5 berth. Morden's 2261 lines are hails on `belt`, not scene voices.
- **Steps.** `order` (`orderV`, `orderS`), `belt`, `decideV` / `decideS` / `decideN`, `cover`, `calling` (6 s), `warn` (75 s, or until all three ships are told) or `warnSilent` (60 s; the three ships are marked by name and distance), `eclipse` (44 s), `shot` (until the radio is back), `run` (until all transports are away or lost), `tally`, `home`, `count`, `report`; `lost` if all three transports are lost.
- **One timetable**, in seconds after the lift: Vorlon jump points from 1, the planet-killer at 6, the Shadows at 22, Night Scale's drive dies at 44, the strike begins once the planet-killer has been at rest for a second (about 64), Ventari breaks 17 s later, the radio is back 10 s after that (91), and the debris is where Night Scale's drive died 92 s after that. Two shots take the camera: 12 to 18, the planet-killer brakes across the sun, seen by a camera that stands still; and 5 s from just before the break, Ventari, weapon and beam in one picture.
- **The two sides.** Four fighters come for the transports whoever flies (`raid-a` for Long Tare, `raid-b` for Second Shift; they move down the line as their transport goes) and two fight those four. The pilot's compact decides which side is hostile; in a shared flight the acting pilot's does, because a fighter is hostile to a whole crew or to nobody.
- **The compact.** A Vorlon captain's warning, at the dock (`warn`) or by flying up to a ship (`warnSilent`), uses `withdrawCompact`: the fighters turn on him at once and the compact ends when he docks after the mission. A pilot who leaves the mission keeps it.
- **Night Scale's tow.** She lies still until a pilot flies within 350 m, then follows at 150 m/s. The debris (`debrisFront`) races her to the gate and takes her when it reaches her; the timed event `left-behind` loses her at 117 s if every pilot has left the system. It takes a disabled Long Tare or Second Shift too.
- **The three ships.** Each that nobody tells is lost: the barge with the lift head as the planet breaks, the others in the debris. Then `ch4.coopSurvivors` is `half`, so that the later chapters don't say that everybody got away.
- **The count.** The answer at the dock decides who is aboard. Warned, relayed, listed or drilled: Long Tare 311, Second Shift 283, Night Scale 206 (800). Silent, jammed or paying: 155, 142 and 103 (400). The manifest gives one line for each ship.
- **The film** (`ch4.filmed`) can be begun until Ventari breaks (37 s into `shot`). It changes Sheridan's last words here, after what he says of the manifest (a transport lost, or half the bunks empty), and shows the charge sooner in 4.2.
- Rewards: 720 cr; Narn standing +8 on the options that fill every bunk, −3 on the others.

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
