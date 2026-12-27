# Side · Under the Keel (`side-quiet-road`)

| | |
|---|---|
| Canon event | The road that hides telepaths has had to leave Babylon 5, and other people keep it going (*A Race Through Dark Places*, S2) |
| Year, place | 2260-2261; Procyon |
| Contact | Colm Ridley, relay technician (`farpoint_relay/farpoint_relay-port`, approach `bar`) |
| Directors | none canon; Isa, one of the nine; the supply boat Evening Round; Captain Sherann of the Minbari ship Unasked Name; the Corps pilot |
| Kind, version | arc, `version: 1` |
| Gate | the case `quiet-road` solved (script `docs/plans/scripts/case-3.md`) |

## Player fantasy
You told a lie at one table to empty a sky at another, and now you fly out under it. The moment to remember: a schoolteacher in your hold tells you, word for word, that the man hunting her is thinking about his dinner.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `racks` | Accept | nine people in the dark with their shoes off | who else would | none | — | 30-60 s |
| `under` | Keep station beneath the supply boat for eight kilometres | Isa hears the Corps pilot; he watches the boat and not you | held breath | one Corps ship; seen in the open for 5 s, it fights | the ship lost | 105 s |
| `pair` | After a wrong answer only: beat two Corps ships | they were waiting at the meeting place | my mistake | two Corps ships, the player's to stop | the ship lost | 10-120 s |
| `watched` | If seen: beat the Corps ship | Isa: he is frightened of going home without us | caught | one Corps ship, the player's to stop | the ship lost | 10-90 s |
| `door` | Go alongside: the marker is 180 m short of her on the way in, so that she lies ahead | a Minbari ship opens a way through where there is no gate | relief | none | — | 10-40 s |
| `aboard` | Let them go | they cross by twos; Isa holds out her bare hand | parting | none | — | 30-60 s |
| `back`, `told` | Fly back and dock at Procyon | Colm asks one question | done | none | — | 40-90 s |
| `taken` | Get up | Colm, and an empty rack | weight | none | — | 30 s |

## Forks
None. The decision was made in the case: which system to name, and to whom.

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 320 | civilian +4, Minbari +4; a private road, Procyon to Sigma Draconis; one Unique: Drive-speed 55, Gate scanner 28, Courier screen 17 |
| Failure | 0 | — |

Fighting the Corps ships raises Psi Corps attention by 8 for each ship.

## Known limits
- The Corps ship never leaves its post before it has seen you, so a wide detour round it also works. It costs the time the boat needs.
- Its scan reaches 1,500 m and takes 5 s, so that a straight dash past it is seen, even in a White Star at 563 m/s. The supply boat passes about 350 m from it.

## Experience

```json experience
{
  "missionId": "side-quiet-road",
  "nodes": {
    "racks": {"playerJob": "choice", "maxSeconds": 90},
    "under": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 45, "maxSeconds": 150},
    "pair": {"playerJob": "destroy", "withoutPlayer": "failure", "withPlayer": "success", "maxDeadAirSeconds": 30, "maxSeconds": 180, "threatOwner": "player", "objectiveDownedBy": "player"},
    "watched": {"playerJob": "destroy", "withoutPlayer": "failure", "withPlayer": "success", "maxDeadAirSeconds": 30, "maxSeconds": 180, "threatOwner": "player", "objectiveDownedBy": "player"},
    "door": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 40, "maxSeconds": 90, "threatOwner": "none"},
    "aboard": {"playerJob": "choice", "maxSeconds": 90},
    "back": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "told": {"playerJob": "dialogue", "maxSeconds": 45},
    "taken": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

```json threads
{
  "missionId": "side-quiet-road",
  "memorableMoment": "A runaway schoolteacher in your hold reports what the Corps pilot is thinking about: first his coffee, then his dinner.",
  "plants": [],
  "payoffs": [],
  "secret": null
}
```
