# Side · The Folding Chair (`side-raider-yard`)

| | |
|---|---|
| Canon event | Raiders lose the carrier that let their fighters strike away from the jumpgates (*Signs and Portents*, S1) |
| Year, place | 2258-2259; Tau Ceti, Coriana and back |
| Contact | Kessa Dorn, rescue dispatcher (`wayfarer/wayfarer-port`, approach `person`) |
| Directors | none canon; Hanne Roth (Tamarind's engineer); the man in the first raider boat |
| Kind, version | arc, `version: 1` |
| Gate | the case `raider-yard` solved (script `docs/plans/scripts/case-1.md`) |

## Player fantasy
You worked out where they sleep from three small remarks, and now you are the only armed ship that can get there. The moment to remember: the engineer on a suit radio, telling you she cut the plate herself.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `desk` | Accept | Kessa's empty folding chair, five berths marked late | a debt that has been waiting | none | — | 30-60 s |
| `quiet` | Fly past the gate to the drive signal | the wreck, then a suit radio; shooting at the boats from far out starts `yard` at once | creeping up | the two boats hold (two more by the gate after a wrong answer) | — | 40-90 s |
| `yard` | Beat the two boats before Tamarind breaks up | the boatman orders her holed; Hanne from the engine room | hurry | two raiders, the player's to stop | Tamarind destroyed | 20-150 s |
| `home` | Three jumps back and dock | the cutter counts five, half a minute later or at Vega | relief | none | — | 3 jumps |
| `chair` | **Fork**: patrol or Mova Kur | Hanne in the folding chair with the raiders' book | who should be sorry | none | — | 30-90 s |
| `lost` | Continue | five names written in full | weight | none | — | 30 s |

## Forks

| Fork | Option | Mark | Why | Sets |
|---|---|---|---|---|
| `chair` | `patrol` Give the book to the patrol | ◇ | the law, in the open | `side.yardBook='patrol'`; Earth +4, civilian +4 |
| | `sold` Sell the book to Mova Kur | ◆ | money, and a quiet arrangement | `side.yardBook='sold'`; +160 cr, civilian +4 |

No patron's camp is involved, so the marks are order against ambition.

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 180 (+160 for `sold`) | one Unique from the raiders' stores: Ablative hull plates 35, light launcher 35, Needlepoint Verniers 30 |
| Failure | 0 | — |

On success Vega (`meridian_spur`) has security level 2 for the rest of the year.

## Experience

```json experience
{
  "missionId": "side-raider-yard",
  "nodes": {
    "desk": {"playerJob": "choice", "maxSeconds": 90},
    "quiet": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 150},
    "yard": {"playerJob": "destroy", "withoutPlayer": "failure", "withPlayer": "success", "maxDeadAirSeconds": 30, "maxSeconds": 180, "threatOwner": "player", "objectiveDownedBy": "player"},
    "home": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 90, "maxSeconds": 420, "threatOwner": "none"},
    "chair": {"playerJob": "choice", "maxSeconds": 90},
    "lost": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

```json threads
{
  "missionId": "side-raider-yard",
  "memorableMoment": "An engineer on a suit radio says that she cut the raiders' plate herself, and that the wall between her and their guns is thin there.",
  "plants": [
    {"flag": "side.yardBook", "meaning": "the raiders' book went to the patrol or was sold", "payoff": "word of mouth: Bridie Cobb remembers it"}
  ],
  "payoffs": [],
  "secret": null
}
```
