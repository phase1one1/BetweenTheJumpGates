# Side · The Roof in Yedor (`side-yedor-roof`)

| | |
|---|---|
| Canon event | The Minbari castes fight a civil war and the capital burns (*Rumors, Bargains and Lies*; *Moments of Transition*, S4) |
| Year, place | 2261; Minbar, over the house of healing |
| Contact | Shaal, maintenance worker (`epsilon/station`, Blue Sector, approach `person`) |
| Directors | none canon; Shaal works the lift, Relenn (healer), Tavann (door keeper), Kovann (warrior caste flight leader) |
| Kind, version | arc |
| Gate | 4.2 resolved, until 4.5 is resolved, 2261 only |

## Player fantasy
You hold a ship still over a burning roof while strangers climb into it. The moment to remember: a healer names each patient as he comes up, and the count beside your hold clock goes up by one.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `desk` | Accept | Shaal with her tool bag | asked for once, politely | none | — | 30-60 s |
| `down` | Jump to Minbar, fly down | the healers' quarter burning, thirty people on the roof | hurry | none | — | 1-3 min |
| `roof` | **Fork**: the list, or whoever can climb | stretchers, the stair door smoking | no good answer | none | — | 30-60 s |
| `holdList` | Hold 80 s | nine stretchers one by one; three flyers warn, then fire at the ship | keep still under fire | three Nials, the player's | leaving the roof (230 s) | 80-150 s |
| `holdQuick` | Hold 50 s | four at a time; the roof falls where Dhalen lay | speed with a price | none | leaving the roof (170 s) | 50-100 s |
| `home` | Climb to the anchorage and dock | the flyers turn back clear of the city | relief | the flyers, for 18 s | the ship lost with the people aboard | 1-2 min |
| `closeList`, `closeQuick` | Continue | twenty-two beds, or twenty-nine and an empty one | the count | none | — | 30-60 s |

## Forks

| Fork | Option | Mark | Why | Sets |
|---|---|---|---|---|
| `roof` | `list` Follow the healer's list | ◇ | the healers' order: the weakest first. 22 saved, 3 die on the stairs | `side.yedorRoof='list'`; Minbari +4 |
| | `quick` Take whoever can climb first | ◆ | the most people in the least time. 29 saved, one man left | `side.yedorRoof='quick'`; +120 cr |

No patron's camp is involved, so the marks are order against ambition.

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 420 (+120 for `quick`) | one Rare from the healers' stores: lattice shield 50, courier drive 50 |
| Failure | 0 | — |

The house of healing stays a ruin for every pilot in the world until somebody brings what it takes to rebuild it.

## Experience

```json experience
{
  "missionId": "side-yedor-roof",
  "nodes": {
    "desk": {"playerJob": "choice", "maxSeconds": 90},
    "down": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 300},
    "roof": {"playerJob": "choice", "maxSeconds": 90},
    "holdList": {"playerJob": "wait", "withPlayer": "success", "maxDeadAirSeconds": 30, "maxSeconds": 230, "threatOwner": "player"},
    "holdQuick": {"playerJob": "wait", "withPlayer": "success", "maxDeadAirSeconds": 30, "maxSeconds": 170, "threatOwner": "none"},
    "home": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 300, "threatOwner": "player"},
    "closeList": {"playerJob": "choice", "maxSeconds": 90},
    "closeQuick": {"playerJob": "choice", "maxSeconds": 90},
    "lostRoof": {"playerJob": "dialogue", "maxSeconds": 45},
    "lostClimb": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

```json threads
{
  "missionId": "side-yedor-roof",
  "memorableMoment": "Dhalen, a stonecutter with a broken back, comes up first or is left until last.",
  "plants": [
    {"flag": "side.yedorRoof", "meaning": "who was taken off the roof first", "payoff": "the two closing scenes, and the house of healing that players rebuild"}
  ],
  "payoffs": [
    {"flag": "side.body", "from": "side-body", "use": "Shaal's greeting"}
  ],
  "secret": null
}
```
