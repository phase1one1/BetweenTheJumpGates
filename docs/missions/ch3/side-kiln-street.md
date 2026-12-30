# Side · The Mast on Kiln Street (`side-kiln-street`)

| | |
|---|---|
| Canon event | The Centauri occupy Narn after its surrender (*The Long, Twilight Struggle*, S2) |
| Year, place | 2260; Narn, the lower town of the capital |
| Contact | Ta'Ren, Narn elder (`epsilon/station`, Blue Sector, approach `person`) |
| Directors | none canon; Dra'Nel, warden of Kiln Street; G'Kar is named once and does not speak |
| Kind, version | arc |
| Gate | `ch2-twilight` resolved, until `ch3-shadow-dancing` is resolved, 2260 only |

## Player fantasy
One clean shot into a street full of homes, and then a silent city begins to talk. The moment to remember: a girl reads out the names of everybody on her road who is alive.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `desk` | Accept | a list of families with old dates | why a stranger is asked | none | — | 30-60 s |
| `down` | Jump to Narn, fly down | broken words through noise | creeping in | none | a house hit | 1-3 min |
| `street` | **Fork**: wait for the lamp, or fire now | the warden runs from house to house | she needs a minute you may not have | none | — | 30-60 s |
| `lamp` | Hold 40 s | silence; two fighters rise on the scanner at 26 s | patience under pressure | the patrol, not yet firing | a house hit; 200 s | 40-90 s |
| `mast` | Destroy the mast, hit no house | the lit lamp on the bakery | care | none | a house hit; 300 s | 10-90 s |
| `voices` | Beat two fighters or outrun them, dock at Babylon 5 | the clinic, a baker who wants his ladder, a girl's list | joy | two Sentris, the player's | — | 3-6 min |
| `closeWait`, `closeFire` | Continue | thirty Narns round one radio | what it was for | none | — | 30-60 s |

## Forks

| Fork | Option | Mark | Why | Sets |
|---|---|---|---|---|
| `street` | `wait` Wait for Dra'Nel's lamp | ◇ | the warden's order; the patrol is in the air by then | `side.kilnStreet='wait'`; Narn +4 |
| | `fire` Fire now | ◆ | surprise, and fourteen prisoners get away; a potter is badly cut | `side.kilnStreet='fire'`; +120 cr |

No patron's camp is involved, so the marks are order against ambition. Nobody is at the mast at night, and the pilot is no Narn, so the Centauri rule of five hundred lives for one does not apply. Beaten fighters are disabled, not destroyed.

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 300 (+120 for `fire`) | one Rare from the resistance: precision emitter 50, gimbal jets 50 |
| Failure | 0 | — |

## Experience

```json experience
{
  "missionId": "side-kiln-street",
  "nodes": {
    "desk": {"playerJob": "choice", "maxSeconds": 90},
    "down": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 300},
    "street": {"playerJob": "choice", "maxSeconds": 90},
    "lamp": {"playerJob": "wait", "withPlayer": "success", "maxDeadAirSeconds": 45, "maxSeconds": 200, "threatOwner": "none"},
    "mast": {"playerJob": "destroy", "withoutPlayer": "failure", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 300, "threatOwner": "none", "objectiveDownedBy": "player"},
    "voices": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 90, "maxSeconds": 600, "threatOwner": "player"},
    "closeWait": {"playerJob": "choice", "maxSeconds": 90},
    "closeFire": {"playerJob": "choice", "maxSeconds": 90},
    "lostHouse": {"playerJob": "dialogue", "maxSeconds": 45},
    "lostShip": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

```json threads
{
  "missionId": "side-kiln-street",
  "memorableMoment": "A girl on Quarry Road reads out who is alive, for families far away.",
  "plants": [
    {"flag": "side.kilnStreet", "meaning": "whether the street was warned before the shot", "payoff": "the two closing scenes"}
  ],
  "payoffs": [
    {"flag": "ch2.berths", "from": "ch2-coming-of-shadows", "use": "Ta'Ren's greeting"}
  ],
  "secret": null
}
```
