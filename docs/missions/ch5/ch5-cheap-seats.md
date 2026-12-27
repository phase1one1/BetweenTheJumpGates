# 5.0 · The Cheap Seats (`ch5-cheap-seats`)

Built 2026-12-25, version 4, from `docs/plans/scripts/ch5-cheap-seats.md` (accepted 2026-12-25). Content: `content/missions/ch5-cheap-seats.mjs`. Tests: `packages/sim/cheap-seats.test.mjs`.

| Field | Value |
|---|---|
| canon | *A View from the Gallery* (5x04), 2262 |
| offer | **Mara Venn**, Red Sector dock office, Babylon 5 (`epsilon/station`, zone `red`), in person |
| gate | 4.5 resolved, 2261 only. The year turns when it is taken. 5.1 follows it; a world already in 2262 goes straight to 5.1 |
| job | Fly against Babylon 5's hull while a fleet nobody can name tests it |

## What the pilot does

| Node | Flying | What it decides |
|---|---|---|
| `berth` | — | Two maintenance men, a lunch pail and an open handset stay on your ramp |
| `scouts` | Leave the two that shoot; stop the third, which is beside the hull and reads it | Whether it is still in front of the guns when Mack has mended them. Lost at about 127 s |
| `rearm`, `lull` | Dock; eleven hours | — |
| `hull` | Shoot or scrape four boarding craft off the nose, the tail, the docking arm and the underside. The second and third land at opposite ends almost together | Which end you go to first, and which holes get cut: 35 s on the hull puts 20 soldiers inside, and 80 inside loses the step |
| `wreck` | Keep hitting a warship that is coming down on thirty lit windows. The checklist counts the windows out of her path | Where it lands. Three stages push it to Red One. Each swing, and the windows going dark, is shown from the side for 3 to 4 s. The mission goes on either way |
| `runners` | A scout and a boarding craft run for the gate | The order. The slow one can wait |
| `adrift` | The fork, by radio | Destroy the last craft, or board it |
| `burn`, or `board` → `clear` or `outOfTime` | About 10 s, or five minutes at most | — |
| `home`, `mess` | Dock; the pail | What it looked like from out there |

Failure endings: `gotaway`, `overrun`, `reported`. Each is Lochley's, each pays nothing, and Babylon 5 holds without you.

## The fork

| Option | Pays | Costs |
|---|---|---|
| ◇ Destroy it now | Earth +8 | Nobody will know who they were |
| ◆ Board it first | 250 cr (150 by class, 100 in the purse) and one boarding equipment roll | Earth −3 |

At 30 cr for one point of standing: ◇ 240; ◆ 150 and the roll, which averages about 100 cr. No patron's camp is involved.

Pay: 900 cr, 150 cr more if the windows are unbroken.

## Canon, and what is ours

The script's section 2 has the table. **Ours:** the captain, the pail and the handset, the runners, the fork, seven dead pilots, and that the wreck was falling on the windows first. The invaders are never named, by anybody.

## Later

`ch5.gallery` (`called`, `burned`, `boarded`) and `ch5.liftNine` are read by 5.1's first scene. `ch5.windows` (`lit`, `dark`) is read here only.

```json experience
{
  "missionId": "ch5-cheap-seats",
  "nodes": {
    "berth": {"playerJob": "dialogue", "maxSeconds": 90},
    "scouts": {"playerJob": "intercept", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 45], "maxDeadAirSeconds": 40, "maxSeconds": 140, "threatOwner": "shared"},
    "rearm": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 120, "threatOwner": "none"},
    "lull": {"playerJob": "dialogue", "maxSeconds": 90},
    "hull": {"playerJob": "destroy", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 45], "maxDeadAirSeconds": 40, "maxSeconds": 180, "threatOwner": "player"},
    "wreck": {"playerJob": "destroy", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 40, "maxSeconds": 90},
    "runners": {"playerJob": "intercept", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 40], "maxDeadAirSeconds": 40, "maxSeconds": 140, "threatOwner": "player"},
    "adrift": {"playerJob": "choice", "maxSeconds": 60},
    "burn": {"playerJob": "destroy", "withPlayer": "success", "maxDeadAirSeconds": 40, "maxSeconds": 90},
    "board": {"playerJob": "board", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 300},
    "clear": {"playerJob": "other", "withPlayer": "success", "maxSeconds": 30},
    "outOfTime": {"playerJob": "other", "withPlayer": "success", "maxSeconds": 30},
    "home": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "maxSeconds": 150, "threatOwner": "none"},
    "mess": {"playerJob": "dialogue", "maxSeconds": 90}
  }
}
```

```json threads
{
  "missionId": "ch5-cheap-seats",
  "memorableMoment": "Two men in a stuck lift call their own desk, and the only person on the line is you.",
  "plants": [
    {"flag": "ch5.gallery", "meaning": "the last alien craft was destroyed as ordered, or boarded first; `called` when the mission was lost", "payoff": "5.1 terms: Lochley's first words"},
    {"flag": "ch5.liftNine", "meaning": "the captain heard Mack and Bo led to Byron's people", "payoff": "5.1 terms: Bo's message"},
    {"flag": "ch5.windows", "meaning": "the thirty windows held, or went dark", "payoff": "the bonus, Bo in `runners`, Mack in `mess`"}
  ],
  "payoffs": [],
  "secret": null
}
```
