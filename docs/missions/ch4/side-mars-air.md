# After 4.3 · Air for Mars (`side-mars-air`)

Built 2026-12-25, version 5, from `docs/plans/scripts/case-4.md` section 9. Content: `content/missions/side-mars-air.mjs`. Only a pilot who solved the gossip case "The word for Mars" (`word-for-mars`) is offered it.

| Field | Value |
|---|---|
| canon | *Racing Mars* (4x10) and *Lines of Communication* (4x11), 2261: Clark's embargo on Mars, the bombed hotel, Number One's promise to Sheridan |
| offer | **Ruth Paredes**, crane shop steward, Io Transfer Point (`sol/sol-port`), in the bar |
| gate | 4.3 resolved, case `word-for-mars` solved, 4.5 not resolved, 2261. Optional |
| directors | Ruth Paredes; Dot Kowalczyk and Reyes, two crane drivers; Number One by radio; Dr. Franklin by message |
| job | Lead two ore boats from Io to the night side of Mars |

## Player fantasy

You are the ship the Nightwatch has to look at.

## Beat sheet

| Node | Player does | Threat and owner | Can fail by | Duration |
|---|---|---|---|---|
| `hall` | Listens to Ruth in the union hall, which she has cleared | none | – | – |
| `crossing` | Escorts the Long Handle and the Second Bell, 24 km at their own 200 m/s | 2 Nightwatch Starfurys at 23 s, and 2 at 46 s if a wrong answer was ever given in the case. All green. The player's | both boats lost, 240 s | about 120 s |
| `drop` | Stays with the boats while they drop their crates | 2 more green Starfurys come up behind the boats while they lie still. The player's. Once they are beaten, crates fall from the boats to the dark ground (five from the Second Bell, two from the Long Handle), and the view watches them for 8 s | both boats lost | about 40 s |
| `crate` | Decides what to do with a bomb among the filters | none | – | – |
| `homeTold`, `homeDropped` | Flies back to Io | none | – | about 2 min |
| `board` | Hears about people breathing. A driver whose boat was lost speaks of that | none | – | – |
| `towels` | Both boats lost. Both drivers are safe | – | – | – |

The boats are two groups, so that later lines know which of them was lost. A pair of attackers whose boat is gone turns on the other one.

## Forks

| Node | Option | Mark | Why | Sets |
|---|---|---|---|---|
| `crate` | Tell Number One what is in it | ◇ | serves Sheridan, who had her word that civilians would be left alone | `side.marsAir` = `told`, Civilian +8 |
| `crate` | Drop it with the others, and take his money | ◆ | serves nobody | `side.marsAir` = `dropped`, +400 cr, Civilian −3 |

The bomb never goes off on anybody, whichever is chosen.

## Rewards

450 cr, and one of three Uniques: Ember Escort 40 %, Spur Ghostshield recharge regulator 35 %, Midnight at Proxima 25 %. In 4.5 the crane drivers fly beside the transports at Mars: both of them after `told`, Reyes alone after `dropped`.

## Canon, and what is ours

- **The series':** the embargo; Franklin and Marcus on Mars under stolen cards; the bombed hotel; Number One's word to Sheridan.
- **Ours:** the air filters, the crane crew, Dot, Reyes, the man on the narrow band.
- **Nobody is hurt.** A driver whose boat is lost is out in a crane suit, and Ruth's crew fetches him.

```json experience
{
  "missionId": "side-mars-air",
  "nodes": {
    "hall": {"playerJob": "dialogue", "maxSeconds": 90},
    "crossing": {"playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [15, 60], "maxDeadAirSeconds": 30, "maxSeconds": 240, "threatOwner": "player"},
    "drop": {"playerJob": "escort", "withPlayer": "success", "maxDeadAirSeconds": 30, "maxSeconds": 60},
    "towels": {"playerJob": "choice", "maxSeconds": 60},
    "crate": {"playerJob": "choice", "maxSeconds": 90},
    "homeTold": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 120, "maxSeconds": 240, "threatOwner": "none"},
    "homeDropped": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 120, "maxSeconds": 240, "threatOwner": "none"},
    "board": {"playerJob": "dialogue", "maxSeconds": 90}
  }
}
```

```json threads
{
  "missionId": "side-mars-air",
  "memorableMoment": "A union hall full of people listens to an open radio and hears nothing but people breathing.",
  "plants": [
    {"flag": "side.marsAir", "meaning": "Number One was told about the bomb in the filters, or it was dropped with them for money", "payoff": "4.5: both crane drivers or Reyes alone beside the transports, and what Number One says about the paymaster"}
  ],
  "payoffs": [],
  "secret": null
}
```
