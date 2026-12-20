# 2.1 · The Geometry of Shadows (`ch2-geometry`)

| | |
|---|---|
| Canon event | Elric and the technomages leave Babylon 5 through the jumpgate to hide from the coming storm; Ivanova is promoted to Commander the same week (*The Geometry of Shadows*, S2) |
| Year, place | 2259; Babylon 5 (Epsilon) and New Harbor |
| Contact | Elric, technomage (`epsilon/station`, zone red, approach `person`) |
| Directors | Elric (his ship flies alongside, invulnerable), Ivanova (C&C) |
| Kind, version | campaign, `version: 21` (2026-12-20) |

## Player fantasy
You are the pilot a technomage trusts with a secret road. The moment to remember: the transport slips into the gate's light, and Elric asks you to burn the only record of where it went.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `request` | Continue ("I'll fly it") | Elric at the noodle stall nobody stands near | wonder, a little fear | none | — | 30-60 s |
| `edda` | Jump to New Harbor and dock | ISN at undock: Ivanova's promotion, technomages seen packing | errand, the season's news | none | ship lost | 1-2 min |
| `letter` | Take the letter | Edda Pell: "I'm a little angry" | warmth | none | — | 30 s |
| `convoy` | Jump home and rendezvous within 2.5 km, 12.5 km from the gate and beyond the station. They fly in at 200 m/s (63 s). Protect the transport until it and Elric cross the gate. **Disable** the scout before or after the crossings | Ivanova's scarf joke; Elric reads Edda's letter; at the transport Elric explains the rule (kill the scout and its recorder bursts the road home); Ivanova spots the dark ship on your lane; the disabled scout talks on the open band | an escort with a rule you can see | Rendezvous releases both sides. Two Standard Salt Jackals take on the reinforced transport after 8 s of grace. One green scout harries the player and yields once its combined shield, armour and hull strength falls to 70 %, and drifts with 70 % of its hull left. It must survive; **player** | transport lost; scout destroyed; 7 min | allow time for two gate runs |
| `navlog` | **Fork A**: burn or keep the route | the gate light; Elric on the open channel | a promise to someone leaving forever | none | — | 30-60 s |
| `gift` | **Fork B**: an answer (haven) or a tool (reactor) | a box no one could have left | temptation | none | — | 30-60 s |
| `lost` | Continue | "Pity." | regret | none | — | 30 s |

## Forks

| Fork | Option | Mark | Why | Sets | Pays off |
|---|---|---|---|---|---|
| A `navlog` | `burn` Erase the route | ◇ | a promise kept; Elric is neither camp | `ch2.navLog='burned'`; Elric + | *Kindness* letter; 5.3 |
| | `keep` Keep the route | ◆ | a hidden road is worth something | `ch2.navLog='kept'`; Elric + | *Kindness* ("for the pilot who kept the road"); 5.3 |
| B `gift` | `answer` Haven authorization | ◇ | the slow, honest gift | `ch2.elricGift='answer'`; permit `haven`; Elric + | *Kindness* voice; 5.3 |
| | `tool` The reactor | ◆ | power for your own ship | `ch2.elricGift='tool'`; reactor gear; Elric + | *Kindness*; 5.3 |

Both forks pass the canon-camp rule (no camp is involved; the audit marks them correct). **Note:** `keep` gives Elric a positive remember, but the plan says "Elric knows exactly what you kept". Recommend `remember('canon_elric','-')` on `keep` (content, one field; neither camp, so no pull change).

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 320 | ◇ B: haven permit; ◆ B: a Unique reactor (`rewardFamily:'reactor'`); Elric and Edda remember; pull +2 per fork |
| Failure | 0 | the haven stays closed; Fork A's pull is not reached (the fork comes after the escort) |

## Experience

```json experience
{
  "missionId": "ch2-geometry",
  "nodes": {
    "request": {"playerJob": "dialogue", "maxSeconds": 60},
    "edda": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "letter": {"playerJob": "dialogue", "maxSeconds": 60},
    "convoy": {"playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [20, 90], "maxDeadAirSeconds": 45, "maxSeconds": 300, "threatOwner": "player"},
    "navlog": {"playerJob": "choice", "maxSeconds": 90},
    "gift": {"playerJob": "choice", "maxSeconds": 90},
    "lost": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

Both vessels hold until the rendezvous. Disabling the scout early does not end the escort. If the ships get away first, the scout remains the final objective.

`convoy` time starts at the New Harbor berth (the node is entered from the `letter` scene), so first contact includes the undock and the jump home.

## Intent vs current build

**Build 2026-12-02 (v9), measured by storyboard** (`.tmp/storyboards/ch2-geometry.md` in worktree `ch2-batch`, 4 paths):

- **Fixed: winnable, and the player is needed.** The guns hold fire until the escort reaches the transport, then 4 s more (`escortGraceSeconds: 4`, the 1.1 fix). The transport is now a light `cargo` hull at 34 m/s, so two Standard guns can kill it. Solo: success in 68.5 s from the New Harbor berth, transport lowest 72 %, 2 disables (the scout and one gun). No-fire: failure at 71.6 s, transport at 11 %. Before: lost at 28.4 s, at 19 % when the player arrived, in both runs.
- **Fixed: the rule is a target.** The objective is `all` of the escort and `disable` on the one scout (its own group, a green Salt Jackal with no ward order, so it harries the escort). Destroying it fails the node; the two hired guns may be destroyed. Elric states the rule, and why, as the escort reaches the transport, before the guns open. When the scout is disabled, its pilot talks on the open band (event). `ch2.scoutSpared` was dropped: a required disable makes it always true on success (KISS).
- D3 decided: the guns stay Standard. 2.1 is a hard fight, and 2.2 is now bigger (five ships).
- ISN at undock on `edda` (idea 4).
- **Changed 2026-12-19 (v20, escort speed review):** the transport starts 12.5 km from the gate stop and flies at her hull’s own 200 m/s. Elric’s ship matches her (authored 160, 200 m/s) from 0.5 km behind. The guns wait 7.3 km down the way; the scout waits ahead too, 0.9 km nearer the gate than the guns and 2.6 km to the side. It first stood 1.1 km behind the transport: a pilot who turned on it was drawn away, and the transport met the guns alone, 7 km ahead. **The escort needs the pilot (owner 2026-12-19).** At 10 km an idle pilot still saved her with a quarter of her strength left (`packages/sim/escort-needs-pilot.test.mjs`).
- Remaining WARN (tool limits): the jump home counts as 30 s of dead air; the tool flags the guns as "under fire before the player arrives" and Elric's ship "in sensor range", though the guns hold fire and Elric's ship never fires.
- Not done: idea 3 (Elric's ship departs), D4 (`keep` remembers Elric `-`, an owner choice).

History, before the 2026-12-02 build:

1. **Measured: the escort is lost before the player arrives (unwinnable).** `convoy.enter` spawns the transport, Elric's ship and the scouts in Epsilon the moment the letter is taken at New Harbor, and the scouts have no `escortGraceSeconds`. Storyboard run 2026-12-02 (`.tmp/storyboards-ch23/ch2-geometry.md` in this worktree, one path): the scouts start 962 m from the transport, inside their 1,440 m guns, and hit it from second 0; the player enters Epsilon at 28.1 s to find it at 19 %, and the node fails at 28.4 s in both the solo and no-fire runs, with no contact. Elric's ship (lance range 4,250 m) made no kills. This is the 1.1 fault again, worse: FAIL `withPlayer`, "unwinnable".
2. **Suspicion: the rule is a trap.** `failWhen:{groupDestroyed:'scout'}` is true only when **every** scout is destroyed (`testMissionPredicate`). A player who fights the three scouts normally destroys the last one and fails, with Elric's explanation arriving at 1,100 m, in the middle of the fight. The brief says only "someone tracks where it goes".
3. **Suspicion: the hardest fight in the chapter.** Three **Standard** Salt Jackals is more than 2.2 (three green) or 2.3 (two green Sentris). The plan asked for one Sentri scout, disabled.
4. The plan's separate `scout` disable node was folded into `convoy`. That is fine if the rule is legible (see idea 1).
5. `edda` is one jump with no hail; acceptable as a breather if the storyboard shows under 90 s of dead air (it is teleported, so it will SKIP).
6. Elric's ship is `role:'support'` with no `attackGroup`, so it never helps. That suits a technomage who will not fight in front of witnesses; one line could say so.

## Threads

```json threads
{
  "missionId": "ch2-geometry",
  "memorableMoment": "The mage transport vanishes into the gate's light and Elric, on the open channel, asks you to burn the only record of the road.",
  "plants": [
    {"flag": "ch2.navLog", "meaning": "burned or kept the technomages' route", "payoff": "side-kindness letter voice and farpoint hails (the broker's hireling knows whether you kept the road) | planned ch5: 5.3 ledger"},
    {"flag": "ch2.elricGift", "meaning": "answer (haven permit) or tool (reactor)", "payoff": "side-kindness letter voice | planned ch5: 5.3 ledger"}
  ],
  "payoffs": [
  ],
  "secret": null
}
```

## Excitement opportunities

| # | Idea | Lever | Size | Serves |
|---|---|---|---|---|
| 1 | **The scout you must not kill.** Split `scout` into `broker-guns` (2 Salt Jackals, may be destroyed, `attackGroup:'mages'`) and `scout` (1 Sentri, no `attackGroup`, shadows the transport). Objective `all` of the escort and `disable` `scout`; keep `failWhen:{groupDestroyed:'scout'}`. Move Elric's "close them gently" hail to presence, before contact. The rule becomes a target. | spawn split; `all` objective; hail trigger | content + writing | `ch2.scoutSpared` (proposed) |
| 2 | **Meet them at the station.** Insert a `board` node after `letter`: dock at Babylon 5 ("Elric's transport is loading"), then `convoy` starts with the player beside the transport. Add `escortGraceSeconds: 6` to the hired guns. | new dock node; spawn field | content | fixes gap 1 |
| 3 | **Elric's ship vanishes.** When the transport reaches the gate, Elric's ship flies on with `route.departs:true` to the gate stop and simply disappears from the sensor plot, a beat before the transport. | `departs` route on `elric-ship` | content | memorable moment |
| 4 | **ISN at undock.** A presence hail in Epsilon on `convoy`: ISN on Ivanova's promotion ("...the youngest commander on the station's roster...") over the scarf dispute, so the first sound of 2259 is the news. | presence hail, `speaker:'ISN'` | writing | canon season marker |
| 5 | **The scout talks.** An encounter event on `scout` disabled (`when` not destroyed): the scout pilot on the open band, "Tell the mage my employer pays by the vector. I didn't get one." Sets `ch2.scoutSpared`. | event (disabled trigger, `flag` effect, hail) | writing | mercy on comms; plant |

## Decisions for the owner

- **D1 (recommended):** add the Babylon 5 dock node before `convoy` (idea 2), so the escort starts with the player present. Content only.
- **D2 (recommended):** split the scouts and make the disable an explicit objective (idea 1). The current rule fails players who fight well.
- **D3:** keep the fight Standard (the chapter's hardest), or lower it to green so 2.2 and 2.3 can grow. The storyboard should decide after D1 and D2.
- **D4:** `keep` remembers Elric `-` (neither camp; no pull change).
