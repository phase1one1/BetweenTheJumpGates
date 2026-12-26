# Side · One missing person (`side-missing`)

| | |
|---|---|
| Canon event | The Psi Corps tightens its hold under President Clark, and Talia Winters leaves Babylon 5 (*Divided Loyalties*, S2) |
| Year, place | 2259+; Mokafa, Vega, Proxima or Babylon 5 (Down Below), Tau Ceti |
| Contact | Nella Orr, freeport shift worker (`copper_exchange`, approach `bar`) |
| Directors | Tamsin Roke (Corps liaison, original), Ketra Voss (Down Below fixer, original), Sera Tal (unregistered telepath, original) |
| Kind, version | arc, `version: 25` |

## Player fantasy
You find a missing friend and let her choose her own door. The moment to remember: Sera, alive in a bunk room with a packed bag, asks what you are telling Nella before she will say what she wants.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `missing` | **Fork A**: the Corps liaison or the Down Below fixer | Nella's folded file; Iona Vale's word (per 1.2) | worry; a door that can't be shut again | none | — | 30-90 s |
| `toProxima` → `liaison` → `roke` → `fromProxima` | 2 + 2 jumps to Proxima, dock, 2 jumps back | Roke copies the file: "'yet' is doing a lot of work" | the slow lawful road | none | — | about 6-7 min |
| `fixer` → `voss` | 1 jump to Babylon 5, dock in Down Below | Voss takes the file unread | the quick dirty road | none | — | about 1-2 min |
| `wayfarer` | Fly to Tau Ceti and dock | nothing | — | none | — | 2-4 min |
| `sera` | **Fork B**: tell Nella, or take Sera aboard tonight | Sera's packed bag; she says who wants her back: the freight boss at Mokafa she and Nella work for; her jab if the file was sold | respect | none | — | 30-90 s |
| `ferry` | Carry Sera three jumps to Procyon, slip past a Psi Corps cutter inside the gate (420 m scan rings) and dock beside Open Choice | Iona or Roke at Tau Ceti; Sera aboard: "They're bored. Let's keep them bored"; "One of them just looked up"; "They've gone back to being bored" | holding your breath | the cutter; it scans, it never fires | the cutter finishes a scan | 1-3 min in Procyon |
| `away` / `ferryLost` | Continue | Sera on the Open Choice: "Tell Nella I chose." / the Corps takes her off your ship, very politely | — | none | — | 30 s |

## Forks

| Fork | Option | Mark | Why | Sets |
|---|---|---|---|---|
| A `missing` | `liaison` Report her through the Corps liaison | ◆ | serves the Psi Corps (Shadow camp); psi heat −2 | `side.missing='liaison'`; Roke + |
| | `fixer` Keep the Corps out of it: trade their file for her address | ◇ | keeps the Corps out | `side.missing='fixer'`; Nella +; psi heat +3 |
| | `board` Pin a card where Sera will look for work (needs the word `hiring-board`, Joss Harrow at New Harbor) | ◇ | keeps the Corps out, and Voss gets nothing | `side.missing='fixer'`, `side.missingBoard=true` |
| B `sera` | `lawful` Let the Corps process her (+40 cr) | ◆ | Sera goes to the Corps liaison | `side.sera='lawful'`; Roke + |
| | `fled` Fly her out tonight, as she asks | ◇ | the captain agrees to take Sera out | `side.sera='fled'`; Sera +; psi heat +4 |

**Applied 2026-12-02 (v9):** both swaps approved on 2026-11-28 (audit rewordings 3 and 4), with the audit's labels. The remembers already follow the act (Roke on the Corps options, Nella and Sera on the others), and the psi heat signals already match the new marks: serving the Corps cools heat, defying it raises heat. They are unchanged.

**Fork-shape note.** The ◇ road (fixer, then fled) is short to Tau Ceti and ends in three more jumps and a cutter; the ◆ road (liaison, then lawful) is 8 extra jumps and ends at a desk. ◆ pays +40 and ◇ pays nothing, which matches the chapter's "◆ pays more".

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 200 (+40 on `lawful`) | psi heat −2 or +3 (A), +4 (`fled`); remembers per fork; pull +2 per fork |
| Failure (Sera scanned) | 0 | Fork A pull +1 each side |

## Experience

```json experience
{
  "missionId": "side-missing",
  "nodes": {
    "missing": {"playerJob": "choice", "maxSeconds": 90},
    "toProxima": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "liaison": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "roke": {"playerJob": "dialogue", "maxSeconds": 60},
    "fromProxima": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "fixer": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 100, "threatOwner": "none"},
    "voss": {"playerJob": "dialogue", "maxSeconds": 60},
    "wayfarer": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 200, "threatOwner": "none"},
    "sera": {"playerJob": "choice", "maxSeconds": 90},
    "ferry": {"playerJob": "deliver", "withoutPlayer": "any", "withPlayer": "success", "maxDeadAirSeconds": 90, "maxSeconds": 400, "threatOwner": "none"},
    "away": {"playerJob": "dialogue", "maxSeconds": 45},
    "ferryLost": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

## Intent vs current build

**Build 2026-12-02 (v10), measured by storyboard** (`.tmp/sb-retune/side-missing.md` in worktree `ch2-batch`, 4 paths):

- **Fork marks applied** (above).
- **Since v22 there is no escort.** Sera rides with the pilot and the last leg is the scan run from The Long Night (`packages/sim/early-missions.test.mjs`). The notes below on the ferry and its retrievers describe older versions.
- Changed 2026-12-19 (v20, escort speed review): a waypoint at the lane beacon, and the first two retrievers near it.
- **Original tuning of `ferry`.** Open Choice is now a light `cargo` hull at 36 m/s, and the two green retrievers hold fire until the escort reaches the ferry, plus 4 s (`escortGraceSeconds: 4`, idea 4). Solo: success in 37 s, ferry lowest 91 %. No-fire: ferry lost at 36.5 s (13 %). Before: no-fire succeeded at 62 %, solo 90 %.
- **Current escort.** The earlier encounter allowed no-fire escorts to arrive with 36% health. The lead retriever now blocks the route and must be stopped. The other retriever remains a threat to Open Choice. No additional ships or time have been added.
- **The getaway has a voice** (idea 1): a presence hail on `ferry`, from Iona Vale if `ch1.ionaFate` is `free` (where the retrievers wait), or from Tamsin Roke if `registered` (the Corps notes the ferry). Not measured (the tool does not carry Chapter 1 flags).
- Not done: idea 2 (the retriever's bounty offer) and idea 3 (the Psi Cop jump-in), to keep at most two ideas.

History, before the 2026-12-02 build:

1. **Fork marks: approved swaps not applied.**
2. **Suspicion: the retrievers start ahead of the ferry with no grace.** They spawn at [-900,120,1900], near the end of Open Choice's 1,900 m route, and attack at once; the player starts docked beside the ferry. That is fine for first contact, but no `escortGraceSeconds` means the fight may be decided before the player leaves the pad. Add `escortGraceSeconds: 4`.
3. **Suspicion: `ferry` has no hail.** The only fight in the story starts in silence. Sera or her employer's people should speak.
4. The liaison road is about 8 extra jumps with one scene; long for a side story, but it is the price of the lawful road and the player chose it.
5. Sera sends her greeting through Nella in 3.2 only after the fixer route succeeds. In 5.1 a failed crossing leaves her whereabouts unknown. Jory is the runaway, and Sera does not appear.

## Threads

```json threads
{
  "missionId": "side-missing",
  "memorableMoment": "Sera, alive in a Tau Ceti bunk room with a packed bag, asks what you are telling Nella before she says what she wants.",
  "plants": [
    {"flag": "side.missing", "meaning": "liaison or fixer", "payoff": "ch3-ship-of-tears manifest (Nella's voice when 'fixer') | planned ch5: 5.1"},
    {"flag": "side.sera", "meaning": "lawful (Sera goes to the liaison) or fled (the captain attempts the escort)", "payoff": "ch5-tragedy bay (Jory after liaison or failed crossing, Sera after successful escape)"}
  ],
  "payoffs": [
    {"flag": "ch1.ionaFate", "from": "ch1-mind-war", "how": "Nella's opening voice: Iona says the liaison was decent, or never to give the Corps a file, or Quiet Ash never made it in"},
    {"flag": "ch1.ionaRegistered", "from": "ch1-mind-war", "how": "same voices, older saves"}
  ],
  "secret": null
}
```

## Excitement opportunities

| # | Idea | Lever | Size | Serves |
|---|---|---|---|---|
| 1 | **Iona on the comm.** On `ferry`, a presence hail from Iona Vale when `ch1.ionaFate` is `free`: she flew this lane unregistered a year ago and knows where the retrievers wait. If `registered`, Roke instead, coolly noting the ferry's departure. | presence hails with `when` | writing | recurring Chapter 1 person |
| 2 | **The retriever offers a deal.** Encounter event on `retriever` damaged: the retriever lead on the open band offers you Sera's bounty to stand aside. No choice node (KISS); the offer is just pressure while you fight. | event hail (damaged trigger) | writing | mercy on comms, in reverse |
| 3 | **A Psi Cop's eye.** On the `fled` path only, an event on `open-choice` proximity to the gate spawns one Corps Starfury 2 km out (`attackGroup:'open-choice'`), with a hail: "Unregistered telepath aboard. Heave to." The getaway gets a last obstacle. | event spawn on proximity | content + writing | Psi heat made visible |
| 4 | **Grace for the ferry.** `escortGraceSeconds: 4` on `retriever`. | spawn field | content | gap 2 |

## Decisions for the owner

- **D1 (approved 2026-11-28, not applied):** apply both swaps and relabel.
- **D2:** the Psi Cop jump-in (idea 3), or keep the escort as a plain two-raider fight.
