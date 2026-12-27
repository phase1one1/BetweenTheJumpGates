# Ranger arc 1 · Quiet Cargo (`ranger-quiet-cargo`)

| | |
|---|---|
| Canon event | Marcus Cole comes to Babylon 5 as a Ranger; the Rangers train recruits on Minbar as the Shadow war opens (*Matters of Honor*, S3) |
| Year, place | 2260-2261; Babylon 5, Sigma Draconis, Minbar |
| Contact | Marcus Cole (`epsilon/station`, Sera Imani's counter, approach `bar`), once 3.1 is resolved, for an order-leaning or Vorlon-compact pilot; never for a Shadow-compact pilot |
| Directors | Marcus Cole (in person, then by message); Sarenn (original, transport pilot); Adrian Kell (original Shadow agent, private channel) |
| Kind, version | arc, `version: 9`, `sideHelp: 'holds'`, chapter 3 side arc; first of two Ranger escorts (then `ranger-long-watch`) |

## Player fantasy
A quiet favour for a Ranger turns into the first time someone tries to buy you. You fly a transport full of trainees down a route that officially does not exist, a pleasant voice offers you credits to look away, and either you look away or you are the only gun between two corsairs, one after the other, and twelve children in cloaks.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `marcus` | Accept | Marcus, tea, the route crystal | curiosity | none | — | 30 s |
| `rendezvous` | Fly to Sigma Draconis, dock | — | — | none | — | about 80 s |
| `berth` | Undock with the transport | Sarenn counts trainees aboard | warmth | none | — | 30 s |
| `outbound` | Escort Tirrhan Ve out along the Ranger route to a point far from the lane (8.5 km at her own 160 m/s) | Sarenn: the trainees are waving | calm before | none | transport lost; 4 min | about 50 s |
| `whisper` | **Fork**: take Kell's 400 cr or refuse | Kell on a private channel | temptation | none | — | 30-60 s |
| `drift` → `hour` → `late` | Fly to the marked point 2.5 km from the transport, hold 45 s, jump to Minbar | The gate makes Tirrhan Ve wait; at 6 s a black ship opens beside her and the view turns; Sarenn: "Something is beside us"; Kell: "It's only reading"; at 34 s it is gone | guilt: you see what you were paid for | the black ship, which harms nobody | — | about 2 min |
| `raid` | Escort Tirrhan Ve 15.0 km back in to the gate, round a second point, through two hired corsairs: one on the way in (4 s grace once the escort is with the ward), one waiting near the second point, which attacks when the transport is within 2.2 km; jump with it | Kell: "I did ask nicely"; Sarenn under fire | protective | 2 Salt Jackals (standard, green) on the transport (they need the longer way back to stop her, `packages/sim/escort-needs-pilot.test.mjs`); **player** | transport lost; 5 min | about 95 s |
| `crossing` | Bring Tirrhan Ve in to the Minbar approach | Sarenn: the trainees want your name | relief | none | transport lost; 5 min | about 15 s |
| `land` → `trainees` → `arrived`, or `lateArrival` | Dock at Minbar; tell Marcus about Kell or leave the call out of it (words only) | "Someone is watching the Rangers" | — | none | — | 1 min |
| `lost` | Tell Marcus | — | — | none | — | 30 s |

## Forks

| Node | Option | Mark | Why | Sets | Status |
|---|---|---|---|---|---|
| `whisper` | `deal` Take Kell's credits and drift off the lane | ◆ | serving Kell, a Shadow agent (Shadow camp) | `rangers.quietCargo='sold'`; +400 cr; Rangers −3; no rare part | correct |
| | `refuse` Refuse and stay with the transport | ◇ | the Rangers and the Minbari (Vorlon camp) | `rangers.quietCargo='held'`; a rare part on success | correct |

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success (`refuse`) | 800 | a rare part from the pool; Rangers +8 and Minbari +2 (close) |
| Success (`deal`) | 800 + 400 from Kell | no rare part |
| Failure | 0 | — |

## Experience

```json experience
{
  "missionId": "ranger-quiet-cargo",
  "nodes": {
    "marcus": {"playerJob": "dialogue", "maxSeconds": 60},
    "rendezvous": {"playerJob": "travel", "maxDeadAirSeconds": 30, "maxSeconds": 150},
    "berth": {"playerJob": "dialogue", "maxSeconds": 60},
    "outbound": {"playerJob": "escort", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 30, "maxSeconds": 150, "threatOwner": "none"},
    "whisper": {"playerJob": "choice", "maxSeconds": 60},
    "drift": {"playerJob": "travel", "maxDeadAirSeconds": 30, "maxSeconds": 90},
    "hour": {"playerJob": "other", "maxSeconds": 75},
    "late": {"playerJob": "travel", "maxDeadAirSeconds": 30, "maxSeconds": 120},
    "lateArrival": {"playerJob": "dialogue", "maxSeconds": 60},
    "raid": {"playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 30], "maxDeadAirSeconds": 30, "maxSeconds": 240, "threatOwner": "player", "knownGap": "the combat autoplay's human model wins the raid 0-33% in every chapter 3 ship (rangerTodo rows of packages/sim/mission-combat-autoplay.test.mjs): it cannot kill the Salt Jackals diving on the ward without navy help; owner playtest pending"},
    "crossing": {"playerJob": "escort", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 30, "maxSeconds": 150, "threatOwner": "none"},
    "land": {"playerJob": "travel", "maxDeadAirSeconds": 30, "maxSeconds": 60},
    "trainees": {"playerJob": "dialogue", "maxSeconds": 60},
    "arrived": {"playerJob": "dialogue", "maxSeconds": 60},
    "lost": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

`raid` is the fight that decides the mission: a pilot who never fires loses the transport, a competent solo escort brings it to the gate. `outbound` and `crossing` are deliberately quiet legs (the set-up and the release).

## Intent vs current build

**Build 2026-12-11, version 2** (storyboard and autoplay fixes):
- **The route that does not exist.** Tirrhan Ve no longer runs 1.3 km down the public lane: `outbound` takes it 8.5 km out, away from the lane (the whisper comes there), and `raid` sends it back 15 km to the gate, round a second point, at its hull’s own 160 m/s (v3, 2026-12-19), with the new general `reroute` effect (a ward's next leg; `packages/sim/mission-effects.mjs`). The drift point moved to the lane shoulder so it no longer sits on the transport's path.
- **The player decides the raid.** Before: no-fire succeeded with the transport at 60%, because the Sigma Draconis Minbari patrol disabled both corsairs. The mission opts out of side help with the new general option `sideHelp: 'holds'` (`mission-graph.mjs`, `mission-scenarios.mjs`): the Minbari navy stays friendly and forgiving but does not join the fight, because the route officially doesn't exist and the fight must be the pilot's. Every other mission keeps the default (the side's navy helps). After: no-fire loses the transport (12%), solo saves it (97%).
- The raiders hold fire 4 s after the escort reaches the ward (`escortGraceSeconds`), so an escort arriving from the gate is not met by a damaged transport.

## Threads

```json threads
{
  "missionId": "ranger-quiet-cargo",
  "memorableMoment": "A polite stranger offers you four hundred credits to look at the view while a transport full of trainees flies on alone.",
  "plants": [
    {"flag": "rangers.quietCargo", "meaning": "sold (took Kell's credits and drifted off) or held (refused and fought the raid)", "payoff": "ranger-long-watch watch: Marcus's opening voice (not mentioning it, or Kell has a name now); Kell's greeting at screen"}
  ],
  "payoffs": [],
  "secret": null
}
```
