# Side · Holding the Pier (`side-pier`)

| | |
|---|---|
| Canon event | Clark's martial law, and Nightwatch taking over station and port security (*Point of No Return*, S3) |
| Year, place | 2260-2261; New Harbor and Tau Ceti |
| Contact | Joss Harrow, pier warden (`new_harbor/harbor`, approach `bar`) |
| Directors | none canon; Teodora Marsh (Tau Ceti steward, original); Nightwatch cutter Plain Count |
| Kind, version | arc, `version: 15` |

## Player fantasy
You stand with the dockers who remember you, and Nightwatch has to decide whether to fire. The moment to remember: a long minute at the pier mouth, tugs on either side of you, a cutter across the lane with its guns cold.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `annex` | **Fork A**: petition through the council, or hold the pier | Harrow's buzzing lamp; the dockers remember the 1.1 report | solidarity | none | — | 30-90 s |
| `petition` (◇) | 1 jump to Tau Ceti. Go round the cutter inside the gate and dock | Plain Count wants the list. Harrow, by relay, says to go round them. Marsh gives you a berth once you are clear | the slow lawful road, with somebody on it | Plain Count's scan (420 m rings, 2 s; it follows from 840 m) | the scan finishes: Nightwatch has every name | 1-2 min |
| `cosign` | Back to New Harbor | Marsh reads every name | quiet dignity | none | — | 30 s |
| `mouth` (◆) | Undock and take station in the marked ring | nothing | resolve | none | — | 20-40 s |
| `standoff` | Hold the marked 300 m ring for 60 cumulative seconds | Plain Count orders the tugs clear and Harrow answers. At 46 s of the hold she moves in with a last warning. At 55 s she turns and leaves by the gate. | nerves | none (an inspector, not hostile) | — | 60 s |
| `vote` | Continue | the leaseholders’ vote on Nightwatch’s paper, promised by Harrow in `annex`: nobody voted to sign; Harrow per fork | the pier is still the pier's | none | — | 30-60 s |
| `lost` | Continue | leases signed over | — | none | — | 30 s |

## Forks

| Fork | Option | Mark | Why | Sets |
|---|---|---|---|---|
| A `annex` | `petition` File the annex petition through the council | ◇ | the lawful objection; no camp served | `side.pier='petition'`; machine spares 0.95 at New Harbor (on the card, v12); civilian +4; Harrow + |
| | `hold` Hold the pier with the dockers | ◆ | direct action; defies Nightwatch | `side.pier='held'`; preserved food 0.95 at New Harbor (on the card, v12); civilian +8, Earth −3 (filmed); Harrow + |
| | `names` File every name the pier has ever had (needs the word `every-towman`, Vesk Nor at Krindar) | ◇ | the lawful objection, made safe by numbers | `side.pier='petition'`, `side.pierList=true`; civilian +8; Harrow + |

The audit marks it "borderline; keep": both options defy Nightwatch (Shadow camp), so neither carries a camp signal, and the two questions decide. **Note:** `hold` is the one option in the campaign that defies the Shadow camp and is still marked ◆. If the owner wants the camp rule applied strictly, the petition (working inside Clark's system) is the more Shadow-leaning act; recommend keeping the current marks, since nothing in the petition serves Nightwatch.

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 260 | civilian +2, and the fork’s standing; a New Harbor price change; pull +2 |
| Failure (petition scanned) | 0 | leases signed over |

## Experience

```json experience
{
  "missionId": "side-pier",
  "nodes": {
    "annex": {"playerJob": "choice", "maxSeconds": 90},
    "petition": {"playerJob": "deliver", "withoutPlayer": "any", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 180, "threatOwner": "player"},
    "cosign": {"playerJob": "dialogue", "maxSeconds": 45},
    "mouth": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 45, "maxSeconds": 60, "threatOwner": "none"},
    "standoff": {"playerJob": "other", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 25, "maxSeconds": 75, "threatOwner": "none"},
    "vote": {"playerJob": "dialogue", "maxSeconds": 60},
    "lost": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

`standoff` asks for at most 25 s of dead air inside a 60 s wait: the minute should be tense, not silent (idea 1). Plain Count is `hostile:false`, so `threatOwner: none` and no contact is expected.

## Intent vs current build

1. **Implemented in version 8.** Plain Count challenges the tugs at 17 seconds and Harrow replies at 39. Leaving the marked area pauses the hold.
2. **Suspicion: the dockers' tugs are only in the text.** "with the dockers' tugs" but nothing spawns them; the player holds the pier alone.
3. **Implemented in Severed Dreams version 27.** When the pilot held the pier, Vigil recognizes them and holds fire for ten flight seconds after either cutter order. Filing the petition earns no pause.
4. Kept open into 2261 so it is never missed; the 3.1 callback only works if it is played before 3.1. Fine as designed.

## The case `who-writes`

A pilot who solved it without a wrong answer is Quiet: Barge Nine draws Plain Count 780 m off the lane at Tau Ceti, the standoff adds its "not on our sheet" hail (unless the pilot stopped Vigil in 3.1: then Plain Count knows the ship), and Joss and Pia speak. A pilot who ever answered wrong is Known: Plain Count names them. A pilot who never answered plays the mission unchanged.

## Threads

```json threads
{
  "missionId": "side-pier",
  "memorableMoment": "A long minute at the pier mouth with the dockers' tugs either side of you and a Nightwatch cutter across the lane, guns cold.",
  "plants": [
    {"flag": "side.pier", "meaning": "petition or held", "payoff": "ch3-severed-dreams cutter (Vigil hesitates when 'held') | planned ch5: Joss in 5.3"}
  ],
  "payoffs": [
    {"flag": "ch1.report", "from": "ch1-firing-line", "how": "Harrow's opening voice: the dockers stand with you (true) or stand, not next to you (company)"}
  ],
  "secret": null
}
```

## Excitement opportunities

| # | Idea | Lever | Size | Serves |
|---|---|---|---|---|
| 1 | **A minute that talks.** Three encounter events on `plain-count` (proximity 10,000 m) with `after` 5, 25 and 45: Plain Count orders the tugs to disperse; a docker's voice (Gwen, if `ch1.report` true, via a `when` on the event) says nobody is moving; Plain Count's captain asks for your name. Nothing fires; the tension is spoken. | events with `after`, `when` and hails | writing | gap 1 |
| 2 | **The tugs are there.** Spawn 3 friendly `cargo` tugs (`role:'support'`, `faction:'civilian'`, no `attackGroup`) in the ring on `standoff`, and 1-2 more with `when:{flag:'ch1.report', equals:true}`: the dockers who remember you turn out in greater numbers. | spawns with `when` | content | gap 2; `ch1.report` payoff |
| 3 | **Plain Count blinks.** Built in version 15 with the existing `maneuver` and `release` (`depart`) effects, on the hold’s own clock. | existing effects | writing (engine, small, optional) | memorable moment |

## Decisions for the owner

- **D1 (recommended):** ideas 1-3 together; all content and writing, no engine.
- **D2:** keep the ◇/◆ marks as the audit recommends (both options defy Nightwatch).
