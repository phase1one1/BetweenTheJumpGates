# Side · A body is not a banner (`side-body`)

| | |
|---|---|
| Canon event | Delenn emerges from her chrysalis changed, and Minbari caste tension runs through the station (*Revelations*, S2) |
| Year, place | 2259+; Babylon 5 (Epsilon) only |
| Contact | Shaal, Minbari maintenance worker (`epsilon/station`, zone blue, approach `person`) |
| Directors | Neroon (Star Riders clan, warrior caste) |
| Kind, version | arc, `version: 20`; reward Minbari licence level 2 |

## Player fantasy
You carry a dead man home so he is mourned for the life he lived, not used for either caste's cause. The moment to remember: you hold still under a warship's open gun ports while a maintenance worker tells Neroon that her brother mended pipes.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `custody` | **Fork A**: take him home yourself, or hand him to Neroon | Shaal's quiet request; Neroon's fee; (per 1.3) people noticed how you carried the customs record | reverence vs a fee | none | — | 30-90 s |
| `tender` (◇) | Fly the bier to a ring 900 m in front of the warship that lies across the lane | Neroon claims the body at 2.5 km | a gate that is a person | Neroon's warship, guns out, never fires | firing on the warship | 20-40 s |
| `bow` | Hold the ring for 50 s; the clock stops outside it | Shaal and Neroon argue over your radio; after 31 s nobody speaks | nerve | the same guns | firing on the warship | 50 s |
| `pass` | Fly on to the gate lane, where Quiet Return waits | "…He mended pipes. So." The warship turns aside | relief | none | — | 20-40 s |
| `warrior` (◆) | Fly to the marked point by Neroon's ship | Neroon: "You have sense, human." Six hundred warriors will hear the name | handing over | none | — | 30-60 s |
| `settle` / `claimed` | Dock and say goodbye | Shaal; (◆) the warrior caste never said a word about the man she knew | grief, done | none | — | 30-60 s |
| `tenderLost` | Continue | Neroon: "You are not fit to carry him." His marines take the bier, and Shaal goes with it | shame | none | — | 30 s |

## Forks

| Fork | Option | Mark | Why | Sets |
|---|---|---|---|---|
| A `custody` | `rite` Take him home yourself | ◇ | Delenn's religious caste (Vorlon camp) | `side.body='rite'`; Minbari +8; Shaal + |
| | `claim` Hand him to Neroon (+110) | ◆ | own interest; the warrior caste's political claim | `side.body='claim'`; +110; Minbari +4; Shaal + |

Passes the canon-camp rule and the audit (correct).

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 220 (+110 on `claim`) | Minbari licence level 2; Minbari +8 or +4; pull +2 |
| Failure (fired on Neroon) | 0 | Fork pull +1 each side |

## Experience

```json experience
{
  "missionId": "side-body",
  "nodes": {
    "custody": {"playerJob": "choice", "maxSeconds": 90},
    "tender": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "maxSeconds": 90, "threatOwner": "none"},
    "bow": {"playerJob": "other", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "minSeconds": 45, "maxSeconds": 120, "threatOwner": "none"},
    "pass": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "maxSeconds": 90, "threatOwner": "none"},
    "warrior": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "maxSeconds": 90, "threatOwner": "none"},
    "settle": {"playerJob": "dialogue", "maxSeconds": 60},
    "claimed": {"playerJob": "dialogue", "maxSeconds": 60},
    "tenderLost": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

## Intent vs current build

**Since v17 there is no escort and no fight.** The canon parallel is *Legacies* (2258), where a war leader's body is fought over in the same way. Tests: `packages/sim/early-missions.test.mjs`. The notes below describe older versions.

**Build 2026-12-02 (v9), measured by storyboard** (`.tmp/sb-retune/side-body.md` in worktree `ch2-batch`, 2 paths):

- **Quiet Return under revised NPC movement.** Two green retrievers attack the tender after the original four-second grace period. In focused Kestrel trials, active pilots saved the tender 6/6 times with 23–27% health left. No-fire pilots lost it 3/3 times. A split attack with two ships also let the passive pilot win, so both pursue the tender.
- **The retrievers say who they are** (idea 1): a custody contractor hails at 2,500 m. He is contracted to recover evidence from the inspection, and the evidence is the body.
- Not done: idea 2 (the Minbari honour guard, which needs an owner standing threshold) and idea 3 (the warrior-caste hail on `warrior`), so gap 2 below still stands.

History, before the 2026-12-02 build:

1. **Suspicion: who are the attackers, and why?** Three "private custody retrievers" attack a funeral tender in Babylon 5's own space with no explanation, no hail, and no `escortGraceSeconds`. The scene sets up a caste quarrel; the fight is generic raiders.
2. **Suspicion: the ◆ road has no beat at all.** `warrior` is a short flight to a point near a Tinashi; nothing is seen or said there. The ◆ player never meets the warrior caste whose claim they served.
3. The plan's callback out ("Minbari regard in 3.2") is only reputation; the plan's 5.3 Shaal is planned.
4. 3 green retrievers on a 2,130 m route at 52 m/s (about 41 s) is the same shape as the other four escorts in the chapter.

## Threads

```json threads
{
  "missionId": "side-body",
  "memorableMoment": "Neroon's gun ports are open on you, and a maintenance worker tells him that her brother mended pipes.",
  "plants": [
    {"flag": "side.body", "meaning": "rite (religious caste) or claim (warrior caste)", "payoff": "(proposed) ch3-severed-dreams minbari: a war cruiser's hail recognises the pilot who carried a worker home (rite) | planned ch5: Shaal at Minbar, 5.3"}
  ],
  "payoffs": [
    {"flag": "ch1.ruskRecord", "from": "ch1-chrysalis", "how": "Shaal's opening voice: people noticed you carried the customs record openly (whole) or kept a copy (copy)"}
  ],
  "secret": null
}
```

## Excitement opportunities

| # | Idea | Lever | Size | Serves |
|---|---|---|---|---|
| 1 | **Name the retrievers.** A presence hail on `tender` from the retrievers: a human contractor hired to "recover evidence" of the inspection, which is why someone wants the body. One line turns generic raiders into the reason the brother died. | presence hail | writing | gap 1 |
| 2 | **Minbari honour guard, earned.** A friendly `tinashi` spawn with `when:{standing:{faction:'minbari', min:N}}` that holds station at the gate lane and engages when the tender arrives; it softens, never kills (support). Rewards Minbari regard from 1.3 and the culture route. | spawn with `when` (standing predicate) | content | regard paid back |
| 3 | **The warrior caste speaks.** On `warrior`, a proximity hail from the frigate at 800 m: the envoy promises the death will be "spoken of in the right halls". The ◆ player hears what they sold. | proximity hail | writing | gap 2 |
| 4 | **Grace for the tender.** `escortGraceSeconds: 4` on `custody-retriever`. | spawn field | content | fairness |

## Decisions for the owner

- **D1:** add the two hails (ideas 1 and 3). Writing only.
- **D2:** the earned honour guard (idea 2): which Minbari standing should earn it?
