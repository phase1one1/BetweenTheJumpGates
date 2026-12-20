# 5.1 · A Tragedy of Telepaths (`ch5-tragedy`)

Copied from the design card when the mission was built (2026-12-03, version 1). The card below is the design; **Build notes**

- In v13, the Hyperion and four Black Omega Lightnings are already on the approach to Cutter Anchorage. The pilot has 55 seconds to get through. On capture or escape the patrol stops shooting and the Lightnings return to Quiet Authority. The carrier leaves through the gate after recovery. Surviving fighters use the gate if they lose their carrier.

## Build notes

- Offered by **Mara Venn** at the Red Sector dock desk (coordinator, 2026-12-03): the offer comes in the last days of 2261 and Lochley is registered for 2262 only, so she speaks from `terms`, after its `enter` has turned the year. Premise and brief say "the station commander".
- After ten seconds at `bay`, the cadet Jory Tamm is the runaway if Sera went to the Corps or her crossing failed. Sera appears behind Bester only on the Corps path. Both scenes carry the same Fork B (`hide`/`handover`) and remember the right person.
- Nella Orr's lines are on `brown` (the node entered on docking at Mokafa). The food is cargo `brown-food` ×2; the Brown Sector zone is narrative (a deliver objective names no zone).
- Two Lightnings intercept the pilot on undock. The 180-second deadline leads to `stopped` before the Tau Ceti encounter. The separate 55-second pursuit deadline leads to `caught`. Both give the runaway to the Corps and preserve the completed food delivery.
- Byron's and Bester's Byron lines are gated on `yearAtLeast: 2262` because the mission's window is 2261-2262.

## Design card


| Field | Value |
|---|---|
| id | `ch5-tragedy` (replaces telepath-home) |
| chapter | 5 |
| canon | event: Byron's telepaths hold Brown Sector and ask for a homeworld; Bester returns and Lochley promises him custody of the renegades; the Bloodhounds come; Byron dies in Brown Sector days later · episodes: *A Tragedy of Telepaths*, *Phoenix Rising* · year: 2262 |
| kind | campaign |
| offer | **Captain Elizabeth Lochley**, Command (`epsilon/station`, zone `command`), approach `person`. Gate: 4.3 resolved. Accepting it turns the year (below) and closes the chapter 4 side stories |
| directors | Lochley, Byron, Lyta, Bester (in person) |

**Year turn.** `terms.enter`: effect `year` 2262 and flag `canon.allianceFounded`, with the chapter card: the Interstellar Alliance is founded on Babylon 5, Sheridan its first President. The card plays the liberation recording:
> **Sheridan [allowlist, pivot]:** "For justice, for peace, for the future."

**Brief.** Job: bring food from Mokafa to the people sealed in Brown Sector, with Captain Lochley's terms. Success: the food reaches Brown Sector. Failure: the food is lost.

**Nodes**

| # | Node | Objective | Where | Spawns / notes |
|---|---|---|---|---|
| 1 | `terms` | choice (Continue) | `at epsilon/station` (zone `command`) | year turn on enter |
| 2 | `food` | dock | `copper_exchange/copper_exchange-port` | cargo `brown-food` ×2 (preserved food) |
| 3 | `brown` | deliver `brown-food` | `epsilon/station` (Brown Sector; zone `red` until a `brown` access zone exists) | — |
| 4 | `byron` | choice, **Fork A** | `at epsilon/station` | — |
| 5 | `runaway` | choice, **Fork B** (arrival scene, docking bay) | `at epsilon/station` | — |
| 6a | `handover` | choice (Continue) | `at epsilon/station` | — |
| 6b | `run` | Reach Tau Ceti in 180 seconds | `epsilon` → `wayfarer` | Two veteran Lightnings at Epsilon |
| 6c | `chase` | Reach Cutter’s 500 m approach within 55 seconds | `wayfarer` | Four elite Lightnings close from the flank while a veteran Hyperion blocks the direct course |
| 6d | `stopped` or `caught` | Surrender the passenger | Aboard | Only the flight present receives recovery orders |
| 7 | `drop` | dock | `wayfarer/wayfarer-port` | the runaway goes ashore |

The escape route pits the pilot against two successive patrols. Outrunning them is enough. Handing the passenger over at Babylon 5 avoids the pursuit.

**Scenes**

*terms* (Command)
> **Lochley:** "I've got sixty telepaths sealed in Brown Sector and a man named Byron who thinks starving them makes a point. I won't let them starve. I won't let them run my station either." She pushes a slate across. "Food, and my terms. Both. Don't lose either."
> If `ch1.ionaRegistered` = `false`: **Iona Vale (message):** "Heard you're going into Brown Sector. Tell them some of us got out the hard way and lived." If `true`: "I teach for the Corps now. Some days I'm not sure for whom."
> [Continue]

*food* (Mokafa)
> If `side.missing` = `fixer`: **Nella Orr** loads an extra crate and doesn't put it on the manifest. If `liaison`: she loads exactly what's on the slate and doesn't look at you.

*byron* (Brown Sector)
> The corridor is quiet in a way that feels listened to. A man in a long coat takes the crates without counting them.
> **Byron:** "Thank you for the food. Tell your Captain her terms are generous, and we decline." He holds out a data crystal. "What the Corps did to us, in their own records. It needs to be somewhere they can't reach."
> **Lyta,** behind him: "If you carry it, they'll know who carried it."
> If `ch3.manifest` = `kept`: **Byron:** "You've got something like it already, I'm told. You know what these are worth."

**Fork A: Byron's crystal**

| Option | Card | Consequence |
|---|---|---|
| ◇ Carry the dossier off-station, out of the Corps' reach | 0 cr · ◇ · Lyta Alexander remembers | The crystal rides in your hold. Psi heat rises |
| ◆ Deliver Lochley's terms only, and take her courier fee | +150 cr · ◆ · Elizabeth Lochley remembers | The terms stand on the record. The crystal stays in Brown Sector |

*runaway* (docking bay, arrival scene)
> A young woman is crouched behind your landing strut in shift-worker overalls, one sleeve torn.
> If `side.sera` = `fled` and the escort succeeded, or *One missing person* was not played: it is **Sera**. "The ones with weapons aren't us. The Corps won't care. Please."
> If `side.sera` = `lawful`: it is a Corps cadet, **Jory Tamm**, and Sera stands behind Bester in a Corps uniform. **Sera:** "Hello, Captain. It's better than it sounds. Mostly."
> If the escort failed, **Jory Tamm** needs a way out. Sera’s whereabouts are unknown.
> Across the bay a black-gloved man is chatting to security, in no hurry.
> **Bester:** "Captain. You've a passenger you weren't expecting. I'll take her from here. Captain Lochley and I have an arrangement."
> If Fork A was ◇: **Bester:** "And you've been carrying things for Mr. Byron. People do talk."

**Fork B: the runaway**

| Option | Card | Consequence |
|---|---|---|
| ◇ Hide them aboard and run for the gate | 0 cr · ◇ · Sera (or Jory Tamm) remembers | Two Corps Starfuries come after you. Psi heat rises |
| ◆ Hand them to Bester; the Corps pays its finder's fee | +120 cr · ◆ · Bester remembers | Bester is gentle about it. That's the worst part |
| ◇ Ask Lochley to sign them into quarantine (needs the word `sixty-days`, Mina Vale at Mokafa) | 0 cr · ◇ · Sera (or Jory Tamm) remembers | Lochley signs the runaway into quarantine today, so the Corps must wait sixty days; an unchased flight to Tau Ceti (node `isolation`), then `ashore`. Sets `ch5.sera='hidden'`, `ch5.quarantine=true`. Psi heat rises a little |

**Patron-camps entries:** `ch5-tragedy/byron/dossier` serves `psi_resistance` (vorlon); `/byron/terms` none (Lochley is in neither camp); `/runaway/hide` serves `psi_resistance` (vorlon); `/runaway/handover` serves `psi_corps` (shadow). These re-mark the earlier plan, which had both forks backwards.

*run* (Epsilon)
> **Lochley:** "Captain, I did not authorise this, and I'll be saying so, loudly, on the record." A pause. "Get through that gate."
> **Psi Corps Starfury:** "Civilian vessel, heave to. You are carrying a Corps asset."

*handover* (docking bay)
> Bester puts a hand on the runaway's shoulder, as if steadying her. "There. Nobody's hurt."
> [Continue]

**After action.** "Brown Sector was fed." Then, by news a few days later: "Brown Sector burned. Byron was inside. Lochley's terms are on the record, and so is everything else." (◇ B: "The runaway is at Tau Ceti under a name she picked herself.")

**Failure aftermath.** "The food never arrived. Byron's people went hungry for a principle, and Lochley stopped asking civilians for help."

**Rewards.** 950 cr (plus fork credits). Psi heat +3 (◇ A), +5 (◇ B), −2 (◆ B). Remembers as on the cards.

**Flags.** `ch5.byron` = `dossier`|`terms` → 5.3 ledger page 3. `ch5.sera` = `hidden`|`corps` → 5.3 ledger page 3 (closes Sera's thread). Canon: `canon.allianceFounded`; year 2262.

```json experience
{
  "missionId": "ch5-tragedy",
  "nodes": {
    "terms": {"playerJob": "dialogue", "maxSeconds": 90},
    "food": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 240, "threatOwner": "none"},
    "brown": {"playerJob": "deliver", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 240, "threatOwner": "none"},
    "byron": {"playerJob": "choice", "maxSeconds": 60},
    "runaway": {"playerJob": "choice", "maxSeconds": 60},
    "handover": {"playerJob": "dialogue", "maxSeconds": 45},
    "run": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 25, "maxSeconds": 180, "threatOwner": "none"},
    "chase": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": [0,15], "maxDeadAirSeconds": 25, "maxSeconds": 90},
    "drop": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 180},
    "bay": {"playerJob": "other", "maxSeconds": 5},
    "cadet": {"playerJob": "choice", "maxSeconds": 60},
    "stopped": {"playerJob": "dialogue", "maxSeconds": 45},
    "caught": {"playerJob": "dialogue", "maxSeconds": 45},
    "ashore": {"playerJob": "dialogue", "maxSeconds": 45},
    "hungry": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

```json threads
{
  "missionId": "ch5-tragedy",
  "memorableMoment": "Bester waits across the docking bay, unhurried, while a frightened telepath crouches behind your landing strut.",
  "plants": [
    {"flag": "ch5.byron", "meaning": "carried Byron's dossier or only Lochley's terms", "payoff": "planned ch5: 5.3 ledger page 3"},
    {"flag": "ch5.sera", "meaning": "the runaway ran with you or went to the Corps", "payoff": "planned ch5: 5.3 ledger page 3"},
    {"flag": "canon.allianceFounded", "meaning": "the Interstellar Alliance is founded; the year is 2262", "payoff": "chapter 5 setting"}
  ],
  "payoffs": [
    {"flag": "ch1.ionaRegistered", "from": "ch1-mind-war", "how": "Iona's message at `terms`"},
    {"flag": "side.missing", "from": "side-missing", "how": "Nella Orr at Mokafa Station food dock"},
    {"flag": "side.sera", "from": "side-missing", "how": "who the runaway is, and Sera behind Bester (lawful)"},
    {"flag": "ch3.manifest", "from": "ch3-ship-of-tears", "how": "Byron knows you kept the manifest"}
  ],
  "secret": null
}
```
