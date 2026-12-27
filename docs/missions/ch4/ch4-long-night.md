# Chapter 4 · The Long Night

Built in `content/missions/chapter4.mjs` (source version 23, 2026-12-26) from the design card in `docs/plans/chapters/ch4.md`. The card below is the design; **Build notes** say where the build differs and why.

## Build notes

- An arc between 4.1 and 4.2. Both ends of the run, `rising` and `seized`, set `canon.narnFreed`, so the occupation ends and the news comes here. A pilot who skips it gets the same from the end of 4.2.

- A picket node per variant (`picket`, `picketFiled`, `picketWatched`, `picketWatchedFiled`), chosen by branches on `crates`: a third Sentri when the deserter was killed (no night-side marker), and an 800 m scan ring instead of 600 m when `ch2.lane` = `warLane` (the flag's real value; the card says `war`). Ships of one spawn share a position, so the third Sentri joins the screen formation rather than a separate night-side post.
- The picket "goes home" by the engine's own release: once no later node names `picket`, its ships drop hostility and fly to the gate.
- Pale Coin hails at 15, 35 and 60 seconds. A repelled boarding can be retried. A successful boarding opens `registry`, as does the 150-second timeout if the shuttle is still intact: at 138 seconds the registrar says that he is coming across in a suit. Boarding is a rescue (`rescue: true`): it always works, pays no loot and is no attack. Three Frazi circle the shuttle.
- If Pale Coin is destroyed, including at the deadline, return to Ha’Rin at Mokafa for `clinicOnly`. The medicine arrived and Narn remains free. The 760-credit delivery fee stands. There is no registrar choice, registry flag, bonus or fork reputation. The result reuses the briefing plate of Ha’Rin and the crate.
- Vir Cotto asks for Vasca’s life on a borrowed channel before Dar’Keth speaks, so the lucrative side also has a decent reason.
- `council` is a landing on the planet: the pad at `narn-surface`, beside a square in the old city. `councilEnd` plays there, with its own picture. The clinic and the picket run stay at the anchorage.
- The registry fork ends in `councilEnd` on Narn or `lineEnd` after the Centauri handoff.


| Field | Value |
|---|---|
| id | `ch4-long-night` (new; absorbs the planned side *The clinic's back door*) |
| chapter | 4 |
| canon | event: Cartagia dies on Narn, where he came to see G'Kar executed, and Narn is freed; G'Kar refuses the throne; the occupation forces withdraw · episode: *The Long Night* · year: 2261 |
| kind | Narn side arc |
| offer | **Ha'Rin** (original, clinic organiser from 2.3), Mokafa bar (`copper_exchange/copper_exchange-port`), approach `bar`. Available in 2261 after `ch4-apotheosis` resolves and before Narn is freed or the ancients depart |
| directors | Ha'Rin; Dar'Keth (the 2.2 deserter, original); Registrar Tullio Vasca (original, Centauri); Narn traffic. G'Kar and Londo are on Centauri Prime and never appear |

**Brief.** Job: get the clinic's medicine down to Narn without being stopped. Success: the crates reach the clinic. Failure: the crates are seized.

**Nodes**

| # | Node | Objective | Where | Spawns / notes |
|---|---|---|---|---|
| 1 | `crates` | choice (Continue) | `at copper_exchange/copper_exchange-port` | cargo `clinic-medicine` ×1 |
| 2–4 | `picket`, `picketFiled`, `picketWatched` or `picketWatchedFiled` | smuggle the crate past the picket | `narn/narn-port` | The buoy reports Ventari by relay. Dar’Keth’s survival affects the guide and Sentri count. The war lane affects scan range. Seizure leads to `seized`. |
| 5 | `clinic` | choice (Continue) | `at narn/narn-port` | — |
| 5b | `undock` | leave the berth | `narn` | The news waits for a pilot in flight |
| 6 | `rising` | wait 40 s | `narn` | `picket` route `independent` to the gate with `gateDeparture` (they go home); `narnRising`: 3 × `frazi` "Narn Frazi" friendly, climbing from the surface. Effect on enter: flag `canon.narnFreed` |
| 7 | `stranded` | board group `shuttle` | `narn` | `shuttle`: 1 × `cargo` "Centauri shuttle Pale Coin", disabled, boardable, 4 km from the port. Timeout 150 s |
| 8 | `registry` | choice, **Fork** (comms, in flight) | `narn` | Boarded or still afloat at timeout. |
| 8c | `clinicOnly` | file the receipt | `copper_exchange/copper_exchange-port` | Shuttle lost. The medicine pays in full. |
| 9a | `council` | land | `narn/narn-surface` | — |
| 9b | `lineRun` | travel to the Narn gate, radius 800 m | `narn` | settles in the field |

Fight: none by design. The tension is the picket's scan rings (stealth), then a board with Narn Frazi circling who are not hostile but are not friendly either.

**Scenes**

*crates* (Mokafa bar)
> **Ha'Rin:** "Antibiotics, burn gel, two crates. The occupation banned all of it for the clinic last month." If `ch2.clinicOpen`: "We're still open. Just." If not: "We're in a cellar now. It's dry, mostly."
> If `ch2.clinicCargo` = `smuggled`: "You know how this is done. Don't make me explain it twice."
> [Continue]

*wreck* (Ventari, voice)
> If `ch4.coopSurvivors` ≠ `none`: **Cooperative buoy:** "Ventari Cooperative. Survivors at Tau Ceti. Do not salvage here. Some of this was people's houses."
> If `none`: the buoy reads the colony's registry number and nothing else.

*approach* (Quadrant 14)
> If `secret.ch2.deserterSpared`: **Dar'Keth (resistance band):** "Human. You shot my drive out two years ago and let me walk. My mother's on the clinic list. Follow me down the night side. They don't watch it."
> If not: **Narn resistance (band):** "Picket's doubled since the last run. Good luck. We mean it."

*picket* (Narn, scan chatter on the occupation band)
> **Occupation Sentri:** "Inbound freighter, transmit manifest. Inbound freighter, I am talking to you."

*clinic* (narn-port, a back room)
> Ha'Rin counts the crates twice. Someone runs past the door shouting in Narn. Then someone else.
> **Ha'Rin:** "What is that? What's—" She stops and listens. "Cartagia. They're saying the Emperor's dead. He came here to watch G'Kar die, and he's dead."
> [Continue]

*rising* (Narn orbit)
> The picket stops scanning. Then it turns and goes home.
> **Narn traffic:** (first in Narn, then in Interlac) "All vessels. This is Narn traffic control. Narn traffic control." A pause. "Say it again for the log. This is Narn traffic control."

*stranded* (hail)
> **Pale Coin:** "Freighter! Human freighter. My drive is gone and those Frazi are not here to help me. I have a family on Centauri Prime. I have money."

*registry* (comms, aboard your ship)
> A thin Centauri in a clerk's coat, hair half pinned up, holding a data case as if it might bite.
> **Registrar Vasca:** "Every Narn sent to the labour camps. Names, camps, dates. It's all in here." He doesn't let go of it. "If they take me, they take this too. If you fly me to the Centauri line, I'll pay you well and they'll get it someday. Probably."
> **Dar'Keth** (if spared): "That case has my brother in it somewhere."

**Fork: the registrar**

| Option | Card | Consequence |
|---|---|---|
| ◇ Hand him and his registry to the Narn council | 0 cr · Narn +12, Centauri −5 · ◇ · Ha'Rin remembers | The registry starts finding people. Vir asked for Vasca’s life, but what happens to him is Narn business |
| ◆ Take his fee and fly him to the Centauri line | +200 cr · Centauri +12, Narn −5 · ◆ · Tullio Vasca remembers | Vasca lives, as Vir asked. The registry goes to Centauri Prime with him |

**Patron-camps entries:** `ch4-long-night/registry/council` serves `gkar` (vorlon: the freed Narn, G'Kar's people); `/registry/fee` serves `refa` (shadow: the occupation's officials and their records).

**After action.** "Narn is free. The occupation went home in the night, and the clinic got its crates." ◇: "The council read the registry aloud for three days." ◆: "Vasca is on Centauri Prime. So is the list."

**Failure aftermath.** "The picket took the crates. Narn was free by morning anyway, and the clinic made do."

**Rewards.** 760 cr (plus fork credits). ◇: Narn +12, Centauri −5. ◆: Centauri +12, Narn −5. The clinic-only ending pays 760 cr with neither fork.

**Flags.** On a registry choice, `ch4.longNight` = `council`|`fee` → 5.2 (Vasca on Centauri Prime), 5.3 ledger. `canon.narnFreed` (set at `rising`; news line). Closes the planned `side.backdoor` (not built).

```json experience
{
  "missionId": "ch4-long-night",
  "nodes": {
    "crates": {
      "playerJob": "dialogue",
      "maxSeconds": 60
    },
    "seized": {"playerJob": "dialogue"},
    "clinicOnly": {"playerJob": "dialogue"},
    "councilEnd": {"playerJob": "dialogue"},
    "lineEnd": {"playerJob": "dialogue"},
    "picket": {
      "playerJob": "deliver",
      "withPlayer": "success",
      "maxDeadAirSeconds": 45,
      "maxSeconds": 300
    },
    "clinic": {
      "playerJob": "dialogue",
      "maxSeconds": 60
    },
    "undock": {"playerJob": "travel", "withPlayer": "success", "maxSeconds": 60},
    "rising": {
      "playerJob": "other",
      "withoutPlayer": "success",
      "withPlayer": "success",
      "firstContactSeconds": null,
      "maxDeadAirSeconds": 20,
      "maxSeconds": 50,
      "threatOwner": "none"
    },
    "stranded": {
      "playerJob": "board",
      "withoutPlayer": "failure",
      "withPlayer": "success",
      "firstContactSeconds": null,
      "maxDeadAirSeconds": 30,
      "maxSeconds": 150,
      "threatOwner": "none"
    },
    "registry": {
      "playerJob": "choice",
      "maxSeconds": 60
    },
    "council": {
      "playerJob": "travel",
      "maxDeadAirSeconds": 60,
      "maxSeconds": 120
    },
    "lineRun": {
      "playerJob": "travel",
      "maxDeadAirSeconds": 45,
      "maxSeconds": 150,
      "threatOwner": "none"
    },
    "picketFiled": {
      "playerJob": "deliver",
      "withPlayer": "success",
      "maxDeadAirSeconds": 45,
      "maxSeconds": 300
    },
    "picketWatched": {
      "playerJob": "deliver",
      "withPlayer": "success",
      "maxDeadAirSeconds": 45,
      "maxSeconds": 300
    },
    "picketWatchedFiled": {
      "playerJob": "deliver",
      "withPlayer": "success",
      "maxDeadAirSeconds": 45,
      "maxSeconds": 300
    }
  }
}
```

```json threads
{
  "missionId": "ch4-long-night",
  "memorableMoment": "You leave the clinic as the occupation picket stops scanning, turns and goes home, and Narn traffic control says its own name twice, for the log.",
  "plants": [
    {"flag": "ch4.longNight", "meaning": "the labour registry went to the Narn council, or to Centauri Prime with Vasca", "payoff": "planned ch5: 5.2 Vasca at the Centauri Prime port (fee) | 5.3 ledger page 2"},
    {"flag": "canon.narnFreed", "meaning": "Cartagia is dead and Narn is free (The Long Night)", "payoff": "chapter 4 setting; gates this mission's offer"}
  ],
  "payoffs": [
    {"flag": "secret.ch2.deserterSpared", "from": "ch2-coming-of-shadows", "how": "Dar'Keth meets you at Quadrant 14 and leads you down the unwatched night side; if killed, the picket has a third Sentri"},
    {"flag": "ch2.clinicOpen", "from": "ch2-twilight", "how": "Ha'Rin's opening: still open, or in a cellar"},
    {"flag": "ch2.clinicCargo", "from": "ch2-twilight", "how": "Ha'Rin: you know how this is done"},
    {"flag": "ch2.lane", "from": "ch2-coming-of-shadows", "how": "a war-lane hull is on file, so the scan ring is 800 m instead of 600 m"},
    {"flag": "ch4.coopSurvivors", "from": "ch4-apotheosis", "how": "the cooperative's buoy in the Ventari debris"},
    {"flag": "canon.karDeshDestroyed", "from": "ch4-apotheosis", "how": "the `wreck` leg crosses the debris field"}
  ],
  "secret": null
}
```
