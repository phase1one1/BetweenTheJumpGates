# Side · A place at the remembrance (`side-remembrance`)

Copied from the design card when the mission was built (2026-12-03, version 1). The card below is the design; **Build notes** says where the build differs and why.

## Build notes

- Built new as `side-remembrance` (kind `arc`, chapter 5) in `content/missions/chapter5.mjs`. The pre-plan `culture-remembrance` (Brakir, no fork) is still in `cultures.mjs`; retiring it is the coordinator's call (several tests and the equipment guide pin it).
- `handover` is a docked scene at Mokafa: the shift engineer gives out the case. In `thieves` one thief has taken it off the dock and runs for the jumpgate from lift-off, for about 85 seconds; the other attacks. Stopping the runner gives the case back; if he gets through, the case is lost.
- Offered by Leth Oran (original venue resident at the edge of the Zócalo) in 2262. Both fork options lead to one last docked scene, `night`, where her father comes and opens the case; its voice says whose name is missing if one was sold. The "lost names" on the list are three voices (Last Light, Third Mercy, Ventari).
- Rewards as carded: 260 cr, Drazi (Zhabar) licence level 2, one entry from Leth Oran’s prize list; ◇ civilian +4; ◆ +180 cr and civilian −3.

## Design card


| Field | Value |
|---|---|
| id | `side-remembrance` (replaces culture-remembrance) |
| chapter | 5 (2262) |
| canon | event: the Brakiri Day of the Dead on Babylon 5 · episode: *Day of the Dead* · year: 2262 |
| offer | **Leth Oran**, Zócalo (`epsilon/station`, zone `red`), approach `person`. Gate: year 2262 |

**Brief.** Job: bring Leth Oran's late father's tool case from Mokafa for the remembrance. Success: the case arrives before the night begins. Failure: the case is lost.

| # | Node | Objective | Where | Spawns / notes |
|---|---|---|---|---|
| 1 | `case` | choice (Continue) | `at epsilon/station` | — |
| 2 | `fetch` | dock | `copper_exchange/copper_exchange-port` | cargo `tool-case` ×1 |
| 3 | `return` | deliver `tool-case` | `epsilon/station` | `thieves`: 2 × `sentri` "Grave-goods thief" hostile at Mokafa |
| 4 | `list` | choice, **Fork** | `at epsilon/station` | — |
| 5 | `night` | choice (Continue) | `at epsilon/station` | The dead man lays out his tools and shows her how to hold one. Its own picture, `scene-night.webp`, which is also the result picture of the full list |

> *case* **Leth Oran:** "The Brakiri have bought a piece of your station for one night. On that night, the dead come back to visit. My father's case is at Mokafa. I want it on the table when he comes."
> *list* The remembrance list is short and full. A mourner in a good coat offers money for a place on it, for someone who isn't dead yet and wants to be remembered early.
> **Leth:** "The rite says the list is for the dead you knew. Your dead too, if you want."
> The list shows the names from your own story that the 5.3 ledger marks as lost (for example Gwen if her claim failed and she left; Third Mercy's crew; Ventari).

| Option | Card | Consequence |
|---|---|---|
| ◇ Keep the list as the rite asks | 0 cr · ◇ · Leth Oran remembers | Your dead go on the list, by name |
| ◆ Sell a name's place to the mourner | +180 cr · Civilian −3 · ◆ · Leth Oran remembers | One of your names comes off. The mourner's goes on |

**After action.** "The case is on the table. The night is long, and some of it is kind." **Failure.** "The case was taken. Leth sets an empty space where it should have been."

**Rewards.** 260 cr (+ fork). **Licence: Drazi level 2** (`zhabar`; plan section 4a, kept for the alien-ship route). Gear: one entry from Leth Oran’s prize list.

**Flags.** `side.remembrance` = `rite`|`sold`. Callback in: the 5.3 ledger's lost names. Callback out: on ◇ the remembrance names appear at the top of the 5.3 ledger; on ◆ one is missing and Delenn notes it.

```json experience
{
  "missionId": "side-remembrance",
  "nodes": {
    "case": {"playerJob": "dialogue", "maxSeconds": 90},
    "fetch": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 240, "threatOwner": "none"},
    "handover": {"playerJob": "dialogue", "maxSeconds": 60},
    "thieves": {"playerJob": "fight", "withPlayer": "success", "firstContactSeconds": [0, 60], "maxDeadAirSeconds": 60, "maxSeconds": 240, "threatOwner": "player"},
    "return": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 300, "threatOwner": "none"},
    "list": {"playerJob": "choice", "maxSeconds": 90},
    "night": {"playerJob": "dialogue", "maxSeconds": 90},
    "lost": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

```json threads
{
  "missionId": "side-remembrance",
  "memorableMoment": "A remembrance list that is short and full, and a mourner in a good coat who wants to buy a place on it.",
  "plants": [
    {"flag": "side.remembrance", "meaning": "the list kept as the rite asks, or a name's place sold", "payoff": "ch5-objects-at-rest pageDead"}
  ],
  "payoffs": [
    {"flag": "ch3.lastLightLost", "from": "ch3-shadow-dancing", "how": "Last Light on the list"},
    {"flag": "ch3.patronRoute", "from": "ch3-shadow-dancing", "how": "Third Mercy's crew on the list (held the line)"},
    {"flag": "canon.karDeshDestroyed", "from": "ch4-apotheosis", "how": "Ventari on the list"}
  ],
  "secret": null
}
```
