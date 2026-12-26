# 4.3 · No Surrender, No Retreat

Built in `content/missions/chapter4.mjs` (version 29, 2026-12-25) from the design card in `docs/plans/chapters/ch4.md`.

## Build notes

The first-contact clock starts at undock. Allow 50 seconds including the trip from Babylon 5. The measured pilot entered Proxima at 43.8 seconds and made contact at 46.2 seconds. The separate 25-second dead-air limit remains in force.

- The rear screen starts on arrival at Proxima. Heracles and Pollux each launch a pair of Starfurys from their own bays. Alpha switches to the second wave when the first is down. Juno leaves via the local gate.
- The pilot earns credit inside the screen by hitting either fighter wave, hitting a hostile attacking Alpha or drawing actual enemy fire. Each incoming shot earns half a point toward the 12 required. Drawing fire earns at most 9 of the 12 (`drawFireCap`), so a pilot who never hits anything loses the screen. Simply being present while Alpha clears the fighters earns nothing. The fleet handles the destroyers. Once Pollux is lost the flank turns on Nemesis, then Heracles.
- Pollux’s wing leaves when she blows up. From 24 seconds after that, once the first wing is down, a last pair (`loyal-last`) comes from astern of Heracles. Only pilots can hurt it, so somebody is left to fight until the deadline. The first step to pay the share ends `blockade`, and only then does `recall` play: Sheridan’s last order, and Heracles surrenders with her surviving fighters called home. No surrender is shown to a pilot who has not done their part.
- The blockade lasts up to 220 seconds. The step’s text says so (Mercy Bell can wait 3 minutes 40 seconds), the clock is labelled “Cutter can wait”, and she calls at 160 seconds. Patrol fire cannot decide Marrow Point’s fate for the pilot. A failed attempt to disable Marrow Point leads to `wrecked` and on to Proxima without the fork. Losing her after claiming the prize also leads to `wrecked`. The rescue fee stands, but the boarding must succeed to earn the hardware.
- Ends in the landing scene `welcome` at Proxima, which carries the Tamsin Roke (`side.missing` = `liaison`) and Marrow Point lines. Frigate hardware is one prize from the mission’s list on `side.proxima` = `prize`.


| Field | Value |
|---|---|
| id | `side-proxima` |
| chapter | 4 |
| canon | event: Proxima III is liberated; Earthforce ships choose between surrender and Sheridan; Ivanova's Voice of the Resistance · episodes: *No Surrender, No Retreat*, *Conflicts of Interest* · year: 2261 |
| kind | campaign |
| offer | **Ivanova**, Command (`epsilon/station`, zone `command`), in person after Into the Fire in 2261 |
| directors | Ivanova (station channel), Sheridan (fleet channel at Proxima); Lt. Cmdr. Dana Okafor, Marrow Point's executive officer (original) |

**Brief.** Hold the rear screen against loyalist fighters, then escort Mercy Bell through at least one pickup and dock at Proxima.

**Nodes**

| # | Node | Objective | Where | Spawns / notes |
|---|---|---|---|---|
| 1 | `call` | choice (Continue) | `at epsilon/station` (zone `command`) | — |
| 2 | `blockade` | fly to Proxima, defend the screen | `proxima` | Four White Stars and six destroyers, with one damaged White Star on a collision course. The two fighters in `loyal` must be stopped; hits on any wing count toward the share. |
| 2b | `recall` | wait 13 s | `proxima` | Sheridan’s last order; Heracles surrenders at 6 s. |
| 3 | `rescue` | escort Mercy Bell (her own 160 m/s between pods, a stop of about 5 s beside each) and stop two attackers (Proxima’s patrols hold back, so an idle pilot loses her; her hull is 1.4 times as tough, which gives the pilot about a minute) | `proxima` | Recover Alpha and Earthforce pilots. The cutter must survive with at least one pickup. |
| 4 | `frigate` | disable group `stray` | `proxima` | `stray`: 1 × `artemis` "Earthforce frigate Marrow Point" (original) hostile |
| 5 | `surrender` | choice, **Fork** (comms) | `proxima` | `stray` boardable |
| 6a | `standDown` | wait 20 s (her crew choose) | `proxima` | Okafor reports the vote. |
| 6b | `prize` | board group `stray` | `proxima` | successful boarding sets `side.proxima` to `prize` |
| 7 | `colony` | dock | `proxima/proxima-port` | — |

**Silencing a destroyer.** Heracles, Pollux, Nemesis and Vesta stay untouchable, but their parts can be shot out for 45 seconds (`partsRecover`). Shooting out Heracles’ launchers before Sheridan’s recall is an optional job: the White Stars close in, Sheridan says who did it, and each pilot earns 100 cr on winning the screen. It decides nothing: Heracles surrenders in `recall` either way.

The pilot can lose the screen by missing the deadline. After Pollux falls the failure scene explains the screening requirements. Losing Mercy Bell or both pods leads to the separate rescue loss.

**Scenes**

- In Command, Ivanova briefs the blockade and orders the pilot to protect the rescue run.
- `call` opens on the first Voice of the Resistance broadcast, on a screen outside Command. As the pilot passes Vega, Narn announces on every band that it is free and that the Emperor is dead.
- Every ending, won or lost, closes on the news that Clark’s people have taken Sheridan on Mars, and that the man who lured him there was Garibaldi.
- Over the fleet channel, Sheridan gives the blockading ships a chance to leave. Heracles fires first. Alpha identifies the two fighter launches and calls the loss of Pollux.
- Mercy Bell calls out the two pickups. Okafor relieves her captain aboard Marrow Point and offers to surrender.

**Fork: Marrow Point**

| Option | Card | Consequence |
|---|---|---|
| ◇ Accept the surrender, as Sheridan orders | 0 cr · Earth +8 · ◇ · Sheridan remembers | Her crew choose to fly home. Sheridan logs your hull |
| ◆ Claim her as a prize | prize · +200 cr · Earth −3 · ◆ · Dana Okafor remembers (−) | Board her to earn the hardware. Losing her costs the hardware only. |

**Patron-camps entries:** `side-proxima/surrender/accept` serves `sheridan` (vorlon); `/surrender/prize` none.

**After action.** Docking opens `welcome` at Proxima. The clerk logs all rescued pilots together. The broadcast confirms the liberation and the report reflects Marrow Point’s fate.

**Rewards.** 600 cr. Earth reputation +8 (◇) or −3 (◆). Gear: frigate hardware on successful boarding (◆). **Flags.** `side.proxima` = `surrendered`|`prize` → 5.3 ledger page 4 (Marrow Point).

```json experience
{
  "missionId": "side-proxima",
  "nodes": {
    "call": {
      "playerJob": "dialogue",
      "maxSeconds": 60
    },
    "blockade": {
      "playerJob": "intercept",
      "withoutPlayer": "failure",
      "withPlayer": "success",
      "firstContactSeconds": [
        0,
        50
      ],
      "maxDeadAirSeconds": 25,
      "maxSeconds": 220,
      "threatOwner": "shared"
    },
    "recall": {
      "playerJob": "other",
      "maxSeconds": 20,
      "threatOwner": "none"
    },
    "rescue": {
      "knownGap": "A limit of the legacy human aimer in a White Star: it circles at full turn and cannot bring the slow nose onto two Starfurys (3 hits in 72 s, own hull 100 %), so it won 0/2 from staging and 0/2 from the gate. The scripted bot won 6/6 in the same ship. The calibrated player model (pilot-model.mjs) won 7/8 in a White Star at average skill and 7/8 at skilled, inside the chapter 4 band. Band rows: packages/sim/mission-combat-autoplay.test.mjs.",
      "playerJob": "escort",
      "withoutPlayer": "failure",
      "withPlayer": "success",
      "maxSeconds": 150,
      "threatOwner": "shared"
    },
    "frigate": {
      "playerJob": "disable",
      "withoutPlayer": "failure",
      "withPlayer": "success",
      "firstContactSeconds": [
        0,
        30
      ],
      "maxDeadAirSeconds": 25,
      "maxSeconds": 180,
      "threatOwner": "player"
    },
    "surrender": {
      "playerJob": "choice",
      "maxSeconds": 60
    },
    "standDown": {
      "playerJob": "other",
      "maxSeconds": 30,
      "threatOwner": "none"
    },
    "prize": {
      "playerJob": "board",
      "withPlayer": "success",
      "maxDeadAirSeconds": 30,
      "maxSeconds": 90
    },
    "colony": {
      "playerJob": "travel",
      "maxDeadAirSeconds": 90,
      "maxSeconds": 180
    },
    "welcome": {
      "playerJob": "dialogue",
      "maxSeconds": 60
    }
  }
}
```

```json threads
{
  "missionId": "side-proxima",
  "memorableMoment": "Your guns are on a crippled frigate whose executive officer has just relieved her captain and asks you, quietly, not to.",
  "plants": [
    {"flag": "side.proxima", "meaning": "Marrow Point surrendered or taken as a prize", "payoff": "planned ch5: 5.3 ledger page 4"}
  ],
  "payoffs": [
    {"flag": "side.missing", "from": "side-missing", "how": "Tamsin Roke's empty liaison office at Proxima (liaison only)"}
  ],
  "secret": null
}
```
