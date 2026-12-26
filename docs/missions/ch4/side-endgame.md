# Side: Endgame

Built in `content/missions/chapter4.mjs` (version 3, 2026-12-03) from the design card in `docs/plans/chapters/ch4.md`. The card below is the design; **Build notes** say where the build differs and why.

## Build notes

- The jump to Vega is its own travel node, `lane`, which places the wreck. The White Stars, the destroyer and the two Clark-loyal Starfuries spawn when `records` begins; the fighters start 2.6 km from the gate (the pacing envelope) and hunt the pilot (attackers skip a disabled ward, so they cannot go for the wreck), so first contact comes at once. The scan holds for 40 s under fire.
- The hulk is disabled but not invulnerable (the validator forbids both). The destroyer fires on the invulnerable White Stars; they do not fire back (as in Proxima).
- Ivanova's pivot sits in the `records` node text, framed by the scan instructions and the stamps.
- `records` times out after 240 s into `noOrders` (failure).


| Field | Value |
|---|---|
| id | `side-endgame` (the hearing half of the old `ch4-endgame`; kind `arc`) |
| chapter | 4 |
| canon | event: Ivanova's White Stars against Clark's Shadow-hybrid destroyers; Earth is liberated; the Interstellar Alliance is coming · episodes: *Between the Darkness and the Light*, *Endgame* · year: 2261 |
| kind | arc (side story) |
| offer | **Tomas Rusk**, Zócalo (`epsilon/station`, zone `red`), approach `person`. Gate: 4.3 resolved and not `yearAtLeast: 2262` |
| directors | Rusk; Ivanova (open channel, pivot); Sheridan (message); an Earth Alliance inquiry clerk (original) |

**Brief.** Job: bring back the records Tomas Rusk needs for his hearing, from a wreck on the liberation fleet's staging lane. Success: the records are scanned and filed. Failure: you are driven off before the scan is done.

**Nodes**

| # | Node | Objective | Where | Spawns / notes |
|---|---|---|---|---|
| 1 | `rusk` | choice (Continue) | `at epsilon/station` (zone `red`) | — |
| 2 | `records` | scan group `hulk`, radius 500 m, `maxSpeed` 60 m/s, 20 s | `meridian_spur` | `hulk`: 1 × `starfury` "Nightwatch picket Ledger Hold", disabled, invulnerable. `loyal`: 2 × `starfury` "Clark-loyal Starfury" hostile, `escortGraceSeconds:10`. `hybrid`: 1 × `omega` "Earthforce destroyer" invulnerable, hostile presentation, `attackGroup` on `whitestars` (3 × `white-star` invulnerable) |
| 3 | `hearing` | dock | `epsilon/station` | time passes: Earth is free |
| 4 | `testimony` | choice, **Fork** | `at epsilon/station` (zone `command`) | — |

Fight: a scan under fire: hold still near the wreck while two fighters try to move you.

**Scenes**

*rusk* (Zócalo)
> Rusk is in a charcoal suit now, no badge. He looks older than one year should make anybody.
> If `ch1.ruskHidden`: **Rusk:** "You hid me once. I'm asking you to do the opposite. When Clark falls there'll be a hearing on the inspections. I signed some of them. I'm going to say so, and I need the orders that came with them. They're in a wreck on the staging lane." If not: "You handed me over once. You know what it cost. I'm asking anyway."
> [Continue]

*records* (open channel)
> The destroyer's guns are not on you. They're on the White Stars, which is worse to watch.
> **Ivanova [allowlist, pivot]:** "I am Death Incarnate, and the last living thing that you are ever going to see."
> Your scanner fills with orders, and the stamp on half of them is Rusk's.

*hearing* (in flight, every screen)
> Weeks pass in a line of text. Earth is free. Clark is gone.

*testimony* (inquiry room, Command)
> Rusk sets his case on the table. If `ch3.cutter` = `disabled`: the Nightwatch cutter's archive is in it too, with his stamp on every order.
> Varo Senn's counsel has a cleaner version: officials absent, nobody in the room to blame, a fee for whoever files it.
> **Sheridan (message):** "I want the whole thing. The parts that make him look small and the parts that make us look worse."
> If `ch1.ruskRecord` = `copy`: **Rusk:** "You kept a copy, that night. I always wondered. Well. Now's when it counts."

**Fork: the record**

| Option | Card | Consequence |
|---|---|---|
| ◇ File Rusk's full record, as Sheridan asks | 0 cr · Civilian +8, Earth −3 · ◇ · Tomas Rusk remembers | He signs beside the names of the officials who gave the orders, and beside his own |
| ◆ File the sanitised record Varo's counsel pays for | +200 cr · Earth +8, Civilian −3 · ◆ · Varo Senn remembers | The hearing closes neatly. Clark's officials are not in it |

**Patron-camps entries:** `side-endgame/testimony/full` serves `sheridan` (vorlon); `/testimony/sanitized` serves `clark` (shadow: Clark's officials kept out of the record).

**After action.** "Earth is free. The hearing has its record." (◇ with the archive: "The archive bears him out, line by line.") **Failure aftermath.** "You never got the orders. Rusk testified anyway, to an empty gallery."

**Rewards.** 650 cr (plus fork credits). Earth reputation +2. **Flags.** `ch4.testimony` = `full`|`sanitized` → 5.2 (Garibaldi), 5.3 ledger page 1.

```json experience
{
  "missionId": "side-endgame",
  "nodes": {
    "rusk": {
      "playerJob": "dialogue",
      "maxSeconds": 60
    },
    "records": {
      "playerJob": "scan",
      "withoutPlayer": "failure",
      "withPlayer": "success",
      "firstContactSeconds": [
        0,
        40
      ],
      "maxDeadAirSeconds": 25,
      "maxSeconds": 150,
      "threatOwner": "player"
    },
    "hearing": {
      "playerJob": "travel",
      "maxDeadAirSeconds": 90,
      "maxSeconds": 300
    },
    "testimony": {
      "playerJob": "choice",
      "maxSeconds": 60
    },
    "lane": {
      "playerJob": "travel",
      "withoutPlayer": "success",
      "withPlayer": "success",
      "firstContactSeconds": null,
      "maxDeadAirSeconds": 90,
      "maxSeconds": 300,
      "threatOwner": "none"
    }
  }
}
```

```json threads
{
  "missionId": "side-endgame",
  "memorableMoment": "Ivanova's challenge goes out on the open channel while your scanner fills with Nightwatch orders bearing Rusk's stamp.",
  "plants": [
    {"flag": "ch4.testimony", "meaning": "Rusk's full record or the sanitised one", "payoff": "planned ch5: 5.2 Garibaldi trusts your evidence | 5.3 ledger page 1"}
  ],
  "payoffs": [
    {"flag": "ch1.ruskHidden", "from": "ch1-chrysalis", "how": "Rusk's opening line"},
    {"flag": "ch1.ruskRecord", "from": "ch1-chrysalis", "how": "Rusk's voice on `copy` at `testimony`"},
    {"flag": "ch3.cutter", "from": "ch3-severed-dreams", "how": "the cutter archive corroborates him (disabled only)"}
  ],
  "secret": null
}
```
