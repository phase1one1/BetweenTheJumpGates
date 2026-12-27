# Between 5.2 and 5.3 · Nineteen Empty Cradles (`side-cradles`)

Built 2026-12-25, version 5, from `docs/plans/scripts/case-5.md` section 8. Content: `content/missions/empty-cradles.mjs`.

| Field | Value |
|---|---|
| canon | *Movements of Fire and Shadow* (5x17), 2262: Centauri warships with nobody aboard raid the Alliance |
| offer | **Jora Bellan**, Capella (`silaris_foundry/silaris_foundry-port`), in the bar |
| gate | the case `it-isnt-them` solved, 5.2 resolved, 5.3 not resolved, 2262. Optional |
| job | Read the yard-marks on the moored warships at Gamma Pavonis, then bring the riveters' boat home |

## Player fantasy

You worked out whose hands had touched the raiders. Now you meet them: twelve farm workers who were paid to line a bin that kept moving.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat | Can fail by | Time |
|---|---|---|---|---|---|---|
| `lamp` | takes the job | Jora in his coat, with a lamp that is still warm | shame | none | no | 1 min |
| `marks` | flies to the dark side of the planet and holds still for 12 s | six warships without a light; a polite young man who asks whether you are the crates | unease | none yet | no: after 300 s the boat leaves without the marks | 1-2 min |
| `home` | keeps two fighters, then two more, off the boat | first a warship that lights up and leaves with nobody aboard (a shot of 4 s, before any fighter stirs); then fighters that never answer and cannot be boarded | dread, hurry | four crewless fighters, the player's to stop; two Drazi hunters as well after a wrong answer that got about | the boat is destroyed | 105 s |
| `berth` | docks | the pier | relief | none | no | 30 s |
| `plates` | leaves them to their supper | twelve men with burnt fingers; *sick* beside twelve names | tenderness | none | no | 1 min |
| `taken` | heads back | the office says there were no such men | cold | none | no | 30 s |

No fork. It has one job, and 5.3 already asks the question about blame.

## Rewards

500 cr, Centauri +8 and one Unique from the tenants of Crestfall: precision emitter 30, pivot jets 35, courier screen 35. No fee on a failure.

## Canon, and what is ours

- **The series':** the crewless Centauri ships, and that something Shadow-made steers them.
- **Ours:** the yard, the nineteen cradles, the riveters, the place where the ships are fitted out. What hangs behind the sheet stays for 5.3, and nobody knows or names who gives the orders.

```json experience
{
  "missionId": "side-cradles",
  "nodes": {
    "lamp": {"playerJob": "dialogue", "maxSeconds": 90},
    "marks": {"playerJob": "scan", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "maxSeconds": 240},
    "home": {"knownGap": "Bots only (2026-12-25): the solo pilot brings the boat home with 60% of her hull, and so does the test pilot that shoots at the nearest fighter; the average player model lost her after 62 and 79 s with its own hull at 100%, because it hardly hits the small fighters and hits the moored warships instead; the skilled one won 1 of 2. Nobody shooting loses her after 63 s. Difficulty is left to a person's flight.", "playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "maxDeadAirSeconds": 30, "maxSeconds": 240, "threatOwner": "player"},
    "berth": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 180, "threatOwner": "none"},
    "plates": {"playerJob": "dialogue", "maxSeconds": 60},
    "taken": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

```json threads
{
  "missionId": "side-cradles",
  "memorableMoment": "The end ship puts her lights on and leaves, and the last man down the ladder tells you that there is nobody on her.",
  "plants": [
    {"flag": "side.cradles", "meaning": "the scanner read the yard-marks", "payoff": "`plates`: Jora names five of his cradles"}
  ],
  "payoffs": [],
  "secret": null
}
```
