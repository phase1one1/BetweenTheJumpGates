# 5.4 · No Answer (`ch5-no-answer`)

Built 2026-12-24, now version 3, from `docs/reviews/season5-plan-draft.md` section 3, no. 2. Content: `content/missions/no-answer.mjs`.

| Field | Value |
|---|---|
| canon | *And All My Dreams, Torn Asunder* (5x16), 2262 |
| offer | **Zack Allan**, security chief, Babylon 5 (`epsilon/station`, zone `blue`), in person |
| gate | 5.3 resolved, 5.5 not resolved, 2262. A save that has already resolved 5.5 is past it and is never sent back |
| what it adds to the story | 5.3 showed that nobody is aboard the raiders. Here the Alliance blames the Centauri for them, and the war starts |
| job | Sit at the Delta Pavonis gate where a Drazi line and a Centauri convoy can both see you |

## What the pilot does

| Node | Flying | What it decides |
|---|---|---|
| `ask` | — | Zack asks, too casually, how Garibaldi seemed (reads `ch5.flask`) |
| `post`, `holds` | Fly out, scan a waiting freighter for the Drazi | Who these frightened people are |
| `trader` | A Brakiri trader runs for the gate. Stay in front of the one warship that means to fire on her, while White Star Five calls Babylon 5 | Whether the trader lives; it teaches the rule of `between` with one ship |
| `call`, `traderLost` | Fly to where the convoy will come out while the call rings and nobody answers. After a lost trader the Drazi find wool in the wreck | — |
| `between` | **The set piece.** Fly from ship to ship and stand in front of the guns (`standoff`) | How many of three freighters reach the gate |
| `through` | Ten seconds after the third freighter is away: nobody is left to stand in front of | — |
| `crossfire`, `crossfireEarly` | It starts anyway: a shot bursts a loose container between the two lines, and nobody sees who fired. Put down the four ships attacking White Star Five | Whether she lives. If the peace broke early, the freighters still in the lane burn first |
| `pods`, `ninelost` | Pick up two lifepods that have tied on to each other, one from each side, in one stop | — |
| `whose` | The fork | Where the survivors go |
| `medlab` → `report`, or `home` → `family` | Fly them in | — |

**It always starts.** Holding the gate to the end takes about a minute and a half, six or seven calls. If White Star Five’s attackers are left alone, she is lost after about three. The war begins either way, and nobody is told who fired.

## The fork

| Option | Pays | Costs |
|---|---|---|
| ◇ Everybody to Babylon 5 | Civilians +4, Drazi +4 | Captain Vessani sits out the war as a prisoner |
| ◆ Take the Centauri home | 100 cr, Centauri +8 | Drazi −3. The Drazi wounded wait for ships without a surgeon |

At 30 cr for one point of standing they are worth 240 and 250. The plan's 350 cr would have made ◆ worth twice as much. No patron's camp is involved, so the marks follow order against ambition.

Pay: 750 cr, 150 cr more if all three freighters get through, 150 cr more if White Star Five lives.

## Canon, and what is ours

- **The episode’s:** Zack keeping Londo out of the council; the vote, the blockade and the Centauri answer to it; warships at the gates; White Stars following convoys through hyperspace; only Garibaldi knowing where the White Stars are; Zack finding him drunk and covering for him; the unanswered call; the shooting between Drazi and Centauri; the declaration of war.
- **Ours:** that the gate is Delta Pavonis; the captain; every ship and captain by name (Teral is the Ranger of 5.3); Corwin putting the call through; Zack getting the door open; the freighter and the trader; the pods; the Vessani house; White Star Twelve, who comes too late to prevent anything, and only if the captain told Sheridan about the flask.
- Zack never says that Garibaldi was drunk. He says it nearest to the captain who already told the President.
- All contact between Babylon 5 and Centauri Prime is cut when war is declared, so Zack’s message there is the last one.
- The episode doesn't say who fired first. Both captains here blame the other, and the Ranger says that she missed it.

## Later

`ch5.gate` (`held`, `broke`) and `ch5.gatePods` (`medlab`, `home`) are written for 5.5, 5.6 and the slate. The lines are proposed to the coordinator; nothing reads them yet.

```json experience
{
  "missionId": "ch5-no-answer",
  "nodes": {
    "ask": {"playerJob": "dialogue", "maxSeconds": 75},
    "post": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "maxSeconds": 240, "threatOwner": "none"},
    "holds": {"playerJob": "other", "withPlayer": "success", "maxDeadAirSeconds": 40, "maxSeconds": 180},
    "trader": {"playerJob": "other", "withPlayer": "success", "maxDeadAirSeconds": 40, "maxSeconds": 120},
    "call": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 60, "threatOwner": "none"},
    "traderLost": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 70, "threatOwner": "none"},
    "between": {"playerJob": "other", "withPlayer": "success", "knownGap": "The storyboard’s combat pilot cannot stand in front of a ship, so it loses this step in 5 of 5 tries. The test pilot that reads the screen held it in 7 of 7 flights where it tried, and lost it in the 2 where it did nothing (2026-12-25).", "maxDeadAirSeconds": 40, "minSeconds": 45, "maxSeconds": 210},
    "through": {"playerJob": "other", "withPlayer": "success", "maxDeadAirSeconds": 40, "maxSeconds": 20},
    "crossfire": {"playerJob": "fight", "withPlayer": "success", "firstContactSeconds": [0, 40], "maxDeadAirSeconds": 40, "maxSeconds": 240, "threatOwner": "shared"},
    "crossfireEarly": {"playerJob": "fight", "withPlayer": "success", "firstContactSeconds": [0, 40], "maxDeadAirSeconds": 40, "maxSeconds": 240, "threatOwner": "shared", "knownGap": "Bots only: the solo storyboard pilot won 6 of 6, the human model 0 of 2 from staging and 2 of 2 from the gate. The fight stays as written until the owner has played it."},
    "pods": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 120, "threatOwner": "none"},
    "ninelost": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 120, "threatOwner": "none"},
    "whose": {"playerJob": "choice", "maxSeconds": 90},
    "medlab": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "maxSeconds": 300, "threatOwner": "none"},
    "report": {"playerJob": "dialogue", "maxSeconds": 75},
    "home": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "maxSeconds": 240, "threatOwner": "none"},
    "family": {"playerJob": "dialogue", "maxSeconds": 75}
  }
}
```

```json threads
{
  "missionId": "ch5-no-answer",
  "memorableMoment": "You park in front of a loaded gun and its captain asks you, quite kindly, to get out of the way, while on another channel a phone rings and nobody picks it up.",
  "plants": [
    {"flag": "ch5.gate", "meaning": "all three freighters reached the gate, or the peace broke first", "payoff": "planned: 5.6 the line"},
    {"flag": "ch5.gatePods", "meaning": "both crews to Babylon 5, or the Centauri captain home", "payoff": "planned ch5: 5.5 Garibaldi's office, 5.6 the line, Delenn's slate"}
  ],
  "payoffs": [
    {"flag": "ch5.flask", "from": "ch5-ragged-edge", "how": "told: Zack is on his way to the door and a second White Star comes; kept: nobody comes, and Zack says you'd have told him"}
  ],
  "secret": null
}
```
