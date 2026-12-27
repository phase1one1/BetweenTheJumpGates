# Ranger arc 2 · The Long Watch (`ranger-long-watch`)

| | |
|---|---|
| Canon event | A White Star meets a Shadow vessel it cannot fight, and has to run (*Messages from Earth*, S3) |
| Year, place | 2260-2261; Babylon 5, Psi Draconis, Sigma Draconis |
| Contact | Marcus Cole (`epsilon/station`, Sera Imani's counter, approach `bar`) after `ranger-quiet-cargo` is completed; same gate as Quiet Cargo |
| Directors | Marcus Cole (in person); Ranger Tiriel (original, White Star Arashan); Adrian Kell (original Shadow agent, private channel); Psi Draconis Control (original); Delenn (closing scene at Babylon 5) |
| Kind, version | arc, `version: 13`, `sideHelp: 'holds'`, chapter 3 side arc. Success on either fork qualifies for the Ranger commission (`packages/sim/white-star.mjs` `rangerChoices`, keyed on the choice ids `hold` and `hunt`) |

## Player fantasy
You are the second road. A new White Star and your ship each carry a copy of the Rangers' records, and when something black comes out of hyperspace that nobody can fight, she opens her own jump point and you have to make the gate alone, with the man who tried to buy you offering a price on his own head.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `watch` | Accept | Marcus, two cups of tea; his voice about Sigma Draconis (`rangers.quietCargo`; a pilot who took Kell’s money hears why he asks anyway); between 3.3 and 4.1 he says that Sheridan is missing | trust | none | — | 30 s |
| `muster` | Fly to Psi Draconis, dock | — | — | none | — | about 70 s |
| `arashan` | Launch | Tiriel gives you the second copy; her jump engine is slow and she will open her point past the lane | weight | none | — | 30 s |
| `screen` | Fly out to the rendezvous past the lane (3.3 km) | Arashan waiting, charging. Tiriel says "It is not quick, and it is not quiet." | quiet before | none | — | about 30 s |
| `beside` | Hold within 1,000 m of Arashan for 28 s; the marker is 250 m short of her on the way from the port, so that she lies ahead | Tiriel counts the time, and says what a watch is | quiet before | none | — | 28 s |
| `opens` | Hold beside Arashan | The view turns to the black ship for 5 s as it tears out of hyperspace between you and the gate. Then Tiriel speaks ("One of us must get through") and jumps out | dread | the unknown contact (invulnerable set piece, never fires) | — | 21 s |
| `kell` | **Fork**: run for the gate, or run Kell down first | Kell's call and his offer, with Arashan gone | the real choice | the same | — | 30-60 s |
| `hold` | Get past Kell's two corsairs waiting on the gate approach (2.3 km short of the gate) and jump through the Psi Draconis jumpgate to Sigma Draconis (6.7 km from the rendezvous) | Psi Draconis Control's beat on the corsairs, Kell's goodbye, the black ship drifting toward the gate; as you pass, the view turns to it and Control says it is level with you and not shooting | flight | 2 green Salt Jackals on the pilot, **player** | 6 min (the black ship reaches the gate) | 1-3 min |
| `hunt` → `rejoin` / `gotAway` | Down Kell's yacht (green Salt Jackal), which runs for the outer marker and does not shoot, then the same run for the gate (without the price if he got away) | Kell: "I am flattered, Captain. Truly."; the beat at `rejoin` | greed, then flight | none on the chase, then 2 corsairs on the pilot; **player** | 3 min, then 5 min 15 s | 2-4 min |
| `jump` | Return six jumps to Babylon 5 and land to accept the commission (`requirePresence`) | Sigma Draconis, then Babylon 5. Delenn and Marcus meet you by the Blue Sector window. Delenn recalls your choice, and the trainees if you took Kell's money for them (`rangers.quietCargo='sold'`). | earned | none | — | untimed return, then 60 s |
| `lost` | Tell Marcus | The black ship sat across the gate; the copy went stale | — | none | — | 30 s |

A pilot destroyed during a run recovers at the Psi Draconis port (the engine's rule for every mission) with the clock still running: in practice, losing the ship loses the race to the gate.

## Forks

| Node | Option | Mark | Why | Sets | Status |
|---|---|---|---|---|---|
| `kell` | `hold` Do as Tiriel said: run for the gate | ◇ | the Ranger's order (Rangers and Minbari, Vorlon camp) | `rangers.longWatch='held'`; Rangers +8 | correct |
| | `hunt` Run Kell down first | ◆ | the price on a Shadow agent: own gain over the Ranger's order, at the cost of time and hull | `rangers.longWatch='hunted'`; +500 cr at `rejoin` | correct |

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 1200 (+500 on `hunt`) | Rangers +8 (`hold`), Minbari +3 (commission); Delenn remembers; the White Star commission at Minbar |
| Failure | 0 | — |

## Experience

```json experience
{
  "missionId": "ranger-long-watch",
  "nodes": {
    "watch": {"playerJob": "dialogue", "maxSeconds": 60},
    "muster": {"playerJob": "travel", "maxDeadAirSeconds": 30, "maxSeconds": 150},
    "arashan": {"playerJob": "dialogue", "maxSeconds": 60},
    "screen": {"playerJob": "travel", "firstContactSeconds": null, "maxSeconds": 90, "threatOwner": "none"},
    "beside": {"playerJob": "other", "maxSeconds": 60, "threatOwner": "none"},
    "opens": {"playerJob": "other", "maxSeconds": 40, "threatOwner": "none"},
    "kell": {"playerJob": "choice", "maxSeconds": 60},
    "hold": {"playerJob": "travel", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 30], "maxDeadAirSeconds": 30, "maxSeconds": 360, "threatOwner": "player"},
    "hunt": {"playerJob": "destroy", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 30, "maxSeconds": 180, "threatOwner": "player"},
    "rejoin": {"playerJob": "travel", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 30], "maxDeadAirSeconds": 30, "maxSeconds": 315, "threatOwner": "player"},
    "gotAway": {"playerJob": "travel", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 30], "maxDeadAirSeconds": 30, "maxSeconds": 315, "threatOwner": "player"},
    "jump": {"playerJob": "dialogue", "maxSeconds": 300},
    "lost": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

## Intent vs current build

**Build 2026-12-11, version 3** (owner: survive the battle and escape to the gate, no ward):
- Arashan is no longer a ward. She waits at the rendezvous, jumps out on her own point when the black ship arrives (`jumpOut` at `opens`), and her fate never decides the mission.
- The black ship is a set piece (`role: 'set-piece'`, invulnerable, not hostile) that drifts toward the gate at 10 m/s: the time limit made visible.
- The opposition is Kell's corsairs, not Shadow fighters: one green Shadow fighter killed the combat autoplay's human-model pilot in about 60 s in the Aurora and the Flyer, two in about 30 s.
- The corsairs wait on the gate approach, not behind the pilot: with two green corsairs launched from behind, the storyboard's pilot pressed jump at once and the gate autopilot outran them (24 s, untouched), so the run was no fight. Kell's yacht is green: a standard one destroyed the storyboard's precise-aim pilot in the Frazi in 5 of 5 seeds.
- The run's objective is the general `travel` objective in another system (as in 5.2 `run`): only a jump through the gate reaches it. The combat harness flies such a node as a fight (`escapeLeg` in `packages/sim/mission-combat-flight.mjs`).
- No-fire and difficulty numbers: see the status entry of 2026-12-11 "The Long Watch: a run for the gate".

## Threads

```json threads
{
  "missionId": "ranger-long-watch",
  "memorableMoment": "Tiriel's jump point opening early and ragged as the black ship comes out between you and the gate: one of us must get through.",
  "plants": [
    {"flag": "rangers.longWatch", "meaning": "held (ran for the gate as Tiriel ordered) or hunted (ran Kell down first)", "payoff": "ranger-long-watch jump: Delenn's voice; the Ranger commission (white-star.mjs rangerChoices)"}
  ],
  "payoffs": [
    {"flag": "rangers.quietCargo", "from": "ranger-quiet-cargo", "how": "Marcus's voice at `watch`: not mentioning Sigma Draconis (sold), or Kell has a name now (held); Kell himself returns at `kell`"}
  ],
  "secret": null
}
```
