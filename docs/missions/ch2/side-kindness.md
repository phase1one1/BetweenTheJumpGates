# Side · A kindness without an audience (`side-kindness`)

| | |
|---|---|
| Canon event | The technomages have withdrawn from known space, leaving promises behind them (*The Geometry of Shadows*, S2) |
| Year, place | 2259+; New Harbor, Vega, Procyon |
| Contact | Edda Pell, pump mechanic (`new_harbor/harbor`, approach `bar`) |
| Directors | Elric (by letter only) |
| Kind, version | arc, `version: 15` |

## Player fantasy
A technomage's last letter asks whether you will keep a promise nobody will ever see you keep. The moment to remember: the old technician hands you a drive part in a sealed case and says it is your decision.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `letter` | Take the heating loop | Edda; the second page (if you sold the road) or "I suppose this is one" (if you took the answer) | a callback to 2.1 | none | — | 30-60 s |
| `farpoint` | 2 jumps via Vega; fly to the marked point inside Procyon's gate | Procyon: a ship with no lights and no name has sat there for four days | wary | none fires | firing moves the story on (`berthShot`) | 2-4 min |
| `dark` | Hold within 500 m of the dark ship for 45 s, or fire | "I have a great many weapons." "I have one weapon." At 41 s he is Idris, an apprentice who came back for the family | fear, then tenderness | the dark ship aims and never fires | firing moves the story on | 45 s |
| `berth` / `berthShot` | Dock with the loop | Idris follows you in / "Please don't. Please, I'll go." He jumps away | warmth / regret | none | loop lost | 30-60 s |
| `gift` / `giftShot` | **Fork A**: leave the drive part with the family, or claim it | Idris with the youngest in his arms, or the technician asking about the boy outside; Elric's note, with a last line for the pilot who sold the mages' road (`ch2.navLog` = `kept`) | the real test | none | — | 30-90 s |
| `lost` | Continue | Edda stops reading the letter | — | none | — | 30 s |

## Forks

| Fork | Option | Mark | Why | Sets |
|---|---|---|---|---|
| A `gift` | `family` Leave the drive part with the family | ◇ | the promise kept; no camp | `side.kindness='family'`; haven permit (200 cr if already held); civilian +8; Edda + |
| | `kept` Claim the drive part for your ship | ◆ | own interest | `side.kindness='kept'`; one prize from the workshop’s list; Edda + |

Passes the canon-camp rule and the audit. A pilot who already holds the haven permit is paid 200 cr on the ◇ road, and the ◆ part is a drive, so it never repeats the reactor from 2.1.

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 210 | ◇ haven permit or 200 cr, civilian +8; ◆ one prize from the workshop’s list (a Unique drive;drive or a drive trim governor); pull +2 |
| Failure | 0 | — |

## Experience

```json experience
{
  "missionId": "side-kindness",
  "nodes": {
    "letter": {"playerJob": "dialogue", "maxSeconds": 60},
    "farpoint": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 300, "threatOwner": "none"},
    "dark": {"playerJob": "other", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "minSeconds": 40, "maxSeconds": 120, "threatOwner": "none"},
    "berth": {"playerJob": "deliver", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "maxSeconds": 120, "threatOwner": "none"},
    "gift": {"playerJob": "choice", "maxSeconds": 90},
    "lost": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

`farpoint` time starts at the New Harbor berth and includes two jumps.

## Intent vs current build

**Since v12 nobody attacks at Procyon.** Idris's dark ship replaces the broker's hirelings. Tests: `packages/sim/early-missions.test.mjs`. The notes below describe older versions.

**Build 2026-12-02 (v5, storyboard round 3, C3).** A green second hireling flies with the first, and the station hail now says to get past them before docking (docking is still all that counts, idea 2). Before, a pilot who never fired docked at 35 % hull (no-fire succeeded 6 of 12); now the no-fire run is destroyed short of the berth and the solo run still disables them and docks (storyboard: `withoutPlayer` failure, `withPlayer` success, `threatOwner` PASS). **Card change:** `firstContactSeconds` was [60, 200] and is now [40, 200]. The node clock includes two jumps, which take about 48 s in the sim, and any hostile inside the 1.5-3 km gate envelope (`mission-pacing.test.mjs`) is within the 3 km contact range (`CONTACT_RANGE`) of the arrival point, so contact always comes about 2 s after arrival (measured 50.2 s). The old lower bound could only be met by breaking the placement envelope.

**Build 2026-12-02 (v4).** Ideas 1 and 2 are in: the Procyon hail says the hireling works for a route broker and that docking is all that counts, and the hireling hails at 1,500 m with a line keyed on `ch2.navLog` (kept: "Sell it to me and I'm gone"; burned: his employer is disappointed). The storyboard's `farpoint` FAIL ("unwinnable", 260 s, no entry into Procyon) is a tool limit: the bot never leaves New Harbor on this two-jump deliver node, so nothing in Procyon was measured. Not changed: the stalker's hull and position.

History, before the 2026-12-02 build:

1. **Suspicion: the stalker has no purpose.** "A collector's hire" is never explained; whose collector, and what do they want? Without a ward it simply attacks the pilot. Nothing tells the player whether to fight or run.
2. The haven permit duplicates 2.1 for an `answer` player (above).
3. `ch2.navLog` and `ch2.elricGift` are read here as voices only; good, cheap payoffs.

## Threads

```json threads
{
  "missionId": "side-kindness",
  "memorableMoment": "The old technician holds out Elric's sealed case and tells you somebody has to decide what it is for.",
  "plants": [
    {"flag": "side.kindness", "meaning": "family or kept", "payoff": "planned ch4: the technomage haven greets you by name | planned ch5: Edda in 5.3"},
    {"flag": "side.kindnessShot", "meaning": "you fired on the dark ship; Idris ran and never met the family", "payoff": "in-mission: the gift scene without him | planned ch5: Edda in 5.3"}
  ],
  "payoffs": [
    {"flag": "ch2.navLog", "from": "ch2-geometry", "how": "Edda reads on: 'for the pilot who had our road to sell' (the course was sold to Morden)"},
    {"flag": "ch2.elricGift", "from": "ch2-geometry", "how": "Edda: 'He said you'd want an answer. I suppose this is one.'"}
  ],
  "secret": null
}
```

## Excitement opportunities

| # | Idea | Lever | Size | Serves |
|---|---|---|---|---|
| 1 | **The collector is the broker from 2.1.** Rewrite the Procyon hail so the hireling works for the broker whose scouts chased the mages; if `ch2.navLog='kept'`, his hail says he wants your nav log, and he hails again on damage: "Sell me the route and I'm gone." | presence hail with `when`; event hail (damaged) | writing | `ch2.navLog` payoff; gives the stalker a purpose |
| 2 | **Run or fight, stated.** Packet Station's hail says plainly that docking with the loop is all that counts, so the player knows the fight is optional. (Making the stalker break off near the station would need engine work; not proposed.) | hail text | writing | gap 1 |

## Decisions for the owner

- **D1:** a different ◇ reward for players who already hold the haven permit.
- **D2:** tie the stalker to 2.1's broker (idea 1).
