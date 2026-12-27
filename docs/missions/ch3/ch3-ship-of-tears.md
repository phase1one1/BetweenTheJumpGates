# 3.2 · Ship of Tears (`ch3-ship-of-tears`)

| | |
|---|---|
| Canon event | Bester asks Babylon 5 to stop a transport bound for the Shadows; the White Star seizes it in hyperspace and finds telepaths in cryogenic sleep, kept on Babylon 5; G'Kar asks to join the fight (*Ship of Tears*, S3) |
| Year, place | 2260; Babylon 5, Tau Ceti, Sector 14 |
| Contact | Michael Garibaldi (`epsilon/station`, zone red, approach `person`); Bester in his chair |
| Directors | Bester (in person, 2260 per registry), Garibaldi, G'Kar (offers his wing); Tamsin Roke and Nella Orr (originals) |
| Kind, version | campaign, `version: 44` |

## Player fantasy
Two men who hate each other both want the same list, and you are the one who gets to read it first. The moment to remember: aboard the courier, Garibaldi's message tells you what was in the transport's hold: people, frozen, and that one of them is a woman Bester loves.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `bester` | Continue | Bester in Garibaldi's chair; Garibaldi standing; G'Kar at the door; Bester on Iona Vale (per 1.2) | menace, two masters | none | — | 30-90 s |
| `intercept` | Follow the Sector 14 marker. Disable and board Ledger Nine before pickup. Optionally record its transponder (800 m, 4 s, under 320 m/s). | The Narn wing calls ahead, then prompts the scan when the courier is disabled. | the hunt | Ledger Nine runs. The Narn Frazi draws one escort while the second hunts the pilot. How Vigil ended in 3.1 decides the second one: a Babylon 5 security Starfury takes it on, or it runs. **Shared** | courier destroyed or escaped within the seven-minute intercept | 1-4 min |
| `seized` | Continue | Garibaldi: "People. Telepaths, frozen." One of the sleepers is a woman Bester loves, and Garibaldi stood in the hall to watch him learn it | horror | none | — | 30-60 s |
| `return` | Follow the Epsilon marker and dock at Babylon 5 | Garibaldi says who bought the sleepers and why (the Shadows wire telepaths into their ships), then that he has read the copy and the sealed original is the pilot’s to give. B5 control warns of a Psi Cop at your berth. | carrying something heavy | none | — | about 3 min |
| `manifest` | **Fork A**: give it to Bester (◆), or keep it (◇) | Tamsin Roke with a clipboard, who says that one of the names is dearer to Bester than the rest (he never says it himself); Garibaldi keeps a copy on every route. The sealed original goes to Bester (◆) or to Nella, who hides it (◇ and the cut copy); Nella by message (she says who she is if *One missing person* was never played); Sera's hello (per *Missing*) | whose list is it | none | — | 30-90 s |
| `wreckHome` → `wreckReport` | Dock at Tau Ceti, report the loss (325 cr) | Garibaldi records it | — | none | — | 2 min |

## Forks

| Fork | Option | Mark | Why | Sets |
|---|---|---|---|---|
| A `manifest` | `bester` Give it to Bester; keep it in the family, +150 | ◆ | serves Bester and the Corps (Shadow camp); Bester +, psi heat −3 (both Shadow signals) | `ch3.manifest='bester'` |
| | `kept` Keep it out of the Corps' hands | ◇ | defies the Corps; Nella + (no camp), psi heat +13 (not a signal) | `ch3.manifest='kept'` |
| | `cut` Give Roke a legal copy, with the sleepers’ names cut out (needs the word `seal-count-sender`, Colm Ridley at Procyon) | ◇ | keeps the names from the Corps, lawfully | `ch3.manifest='kept'`, `ch3.manifestCut=true` |

**Applied 2026-12-02 (version 13)**, audit rewording 5. ◆ pays 150 and ◇ nothing, the campaign's pattern. Camp check: no ◇ option carries a Shadow signal and no ◆ option a Vorlon signal.

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success (manifest home) | 650 (+150 on `bester`) | Narn +2 on reaching `manifest`; G'Kar +; psi heat −3 or +13; pull +2 |
| Courier destroyed | 325 (reported at Tau Ceti) | no manifest; the fork is not reached |

## Experience

```json experience
{
  "missionId": "ch3-ship-of-tears",
  "nodes": {
    "bester": {"playerJob": "dialogue", "maxSeconds": 90},
    "intercept": {"playerJob": "board", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [5, 60], "maxDeadAirSeconds": 60, "maxSeconds": 300, "threatOwner": "shared"},
    "wreckHome": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "wreckReport": {"playerJob": "dialogue", "maxSeconds": 60},
    "seized": {"playerJob": "dialogue", "maxSeconds": 60},
    "return": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "manifest": {"playerJob": "choice", "maxSeconds": 90}
  }
}
```

`intercept` starts at Babylon 5. The clock starts when the first enrolled pilot reaches Sector 14. The Narn wing draws fire and only a pilot can board.

## Intent vs current build

**Build 2026-12-22, version 30: the cutter fork of 3.1 changes this fight.** The two hired escorts are now two groups. `ch3.cutter='disabled'`: Garibaldi read the archive, found the second escort on a payroll and sent a Starfury, which attacks it (his message plays as you leave Babylon 5). `ch3.cutter='destroyed'`: the second escort recognises the ship that destroyed Vigil and leaves for the gate when you come within 3 km. Neither value (older saves): both escorts fight, as before. Both answers remove one gun, so neither is a trap. The Starfury then guards the Narn wing and leaves the courier alone (`defendRadius` 600 m), so disabling it stays the pilot’s job. Once its escort is disabled or destroyed, it says so and flies slow circles round him (`afterTargets`); the Narn wing does the same with the escort it was sent for. When the courier is disabled, the goal reads “Board the Courier Ledger Nine to finish this step”, and the scan prompt is marked optional. The Narn wing is ordered onto both escorts and holds position once they are down, so it does not trail the courier and block the shot. The flag belongs to the campaign, so the whole crew sees the same result.

**Build 2026-12-22, version 29:** the pickup moved from 4.1 to 15 km down the same heading. The briefing and the timer give seven minutes; at 28 m/s (35 with the speed scale) the courier reached the old pickup after 114 s and the node failed with five minutes on the clock.

**Build 2026-12-02, version 14** (storyboard round 3, C4 and C7):
- **A failed boarding roll is not final (engine, general).** A spawn ship may carry `boardingRetry: true` (optional; absent on every older ship and run): a failed roll leaves it `repelled`, and the pilot may send another team after 6 s (`BOARDING_REPEL_MS`, `boarding.mjs`). Ledger Nine carries it, so a starter-rank pilot who disables and closes on the courier gets more than one 33 % roll inside the timeout. Ships without the field still scuttle.
- **`wreckHome` withPlayer (round 3, 8 of 8 FAIL, root cause: world traffic, not content).** The storyboard reaches `wreckHome` only after the no-fire `intercept`; the pilot then flew to Tau Ceti and was killed at the berth by the wandering Ventari smuggling wave (`fleet-kar_desh_belt`, registered `outlaw`, Frazi guards that engage pilots). Fixed by the general traffic rule in `faction-fleet.mjs`: outlaw waves never pick an allied hub as a stop while a frontier lane is open, and no wave is born an outlaw inside a hub.
- **The escorts withdraw on the failure path.** `wreckHome` has `noRetry: true` (Ledger Nine is gone, so there is nothing to retry): `hired-guns` is released at the node change and flies for the gate instead of staying beside the pilot. Groups are now also released at the node change itself, not one tick later (`mission-system.mjs`, general).
- **Card change:** `intercept` `firstContactSeconds` was [30, 120] and is now [5, 60]. The node starts at the Tau Ceti beacon, and the one jump takes about 7 s in the sim; the courier (itself a hostile runner) and its escorts sit at the registered off-lane site 4.4 km from the arrival gate, inside 3 km contact range within a few seconds of arrival (measured 11.6-12.6 s). Moving the escorts 2.5-3 km from the gate, as first proposed, would bring contact earlier, not later; reaching 30 s would need the whole encounter about 10 km out, beyond any registered site.

**Build 2026-12-02, version 13** (Chapter 3 design loop):
- Fork marks swapped (audit 5). Kosh is alive in *Ship of Tears*, so this mission no longer mentions his death; `canon.koshDead` moved to the start of 3.3 (decision D4: the start of 3.3).
- **The courier runs (engine, general).** Ledger Nine is a *runner*: a hostile with no attack group on an independent `departs` route flies its route and never turns to fight (`mission-scenarios.mjs`), and a board objective now fails when its target leaves the world (`mission-system.mjs`). Ledger Nine runs 4.1 km for a pickup beyond the lane at 28 m/s (authored pace; about 150 s at 4.1 km before the speed scale) while its escorts turn on the pilot. If it gets away, the node fails to `wreckHome` ("Ledger Nine is gone"). `intercept` has a 420 s timeout.
- Measured (storyboard 2026-12-02, 1 path): the pilot enters Sector 14 at 33 s, disables both escorts by 45 s and the running courier at 55-60 s, about 20 s after first contact. The node then stays active: **the storyboard bot does not board** (no guided approach and no plunder order, a tool limit). Boarding itself is covered by `mission-flown-boarding.test.mjs` (real flight, solo and co-op).
- Hails on the long haul: the Narn wing (`leg1`), Garibaldi on the 2258 raider log (`leg1`, when `ch1.raiderLog`), Garibaldi on Franklin's cold room (`home1`), Babylon 5 control on the Psi Cop at the berth (`return`).
- Still open: the optional transponder record sets nothing (gap 4).

Earlier findings (before version 13):

1. **Fork marks: approved swap not applied.**
2. **Suspicion, confirmed in one run: the courier does not run.** Ledger Nine is a hostile Sentri with no route and no ward, so it turns and fights the pilot. "Run down Ledger Nine" and "a courier broke away" describe a chase that never happens. Storyboard run 2026-12-02 (`.tmp/storyboards-ch23/ch3-ship-of-tears.md`, 1 path): the player entered Sector 14 at 33 s, all three Sentris targeted the player at 35-40 s, and the player disabled both escorts and the courier by 50 s; the Narn wing hit the escorts before the player arrived but made no disables. The node then stayed active for 260 s without a boarding (reported "unwinnable"). That is most likely the bot not performing the slow approach and hold that boarding needs, not the content; it needs a check before anyone tunes 3.2.
3. **Suspicion: `intercept` has no timeout and no escape.** If the pilot cannot disable the courier, the node never ends except by destroying it.
4. **Suspicion: the optional transponder record does nothing.** The optional scan sets no flag and nothing reads it; the text says Garibaldi "can use it to corroborate the manifest", but no scene does.
5. Five jumps of travel (2 out, 1, then 1 + 2 home) carry no hail; the return carries the biggest secret of the year in silence.
6. `ch1.raiderLog` is never read, though Garibaldi is the man who got (or did not get) your 2258 log.

## Threads

```json threads
{
  "missionId": "ch3-ship-of-tears",
  "memorableMoment": "Aboard the disabled courier, Garibaldi's message tells you the transport's hold was full of frozen telepaths, and that he has never seen Bester's face do that.",
  "plants": [
    {"flag": "ch3.manifest", "meaning": "given to Bester or kept", "payoff": "planned ch5: 5.1 Byron knows if you kept it; Bester's opening line; 5.3 | side-missing epilogue (plan)"}
  ],
  "payoffs": [
    {"flag": "ch3.cutter", "from": "ch3-severed-dreams", "how": "Flown: at `intercept` a security Starfury takes the second escort (disabled), or that escort runs from you (destroyed)."},
    {"flag": "ch1.ionaFate", "from": "ch1-mind-war", "how": "Bester's opening voice (registered, free or ferry failed)"},
    {"flag": "side.missing", "from": "side-missing", "how": "Nella's voice at `manifest` ('fixer' and completed)"},
    {"flag": "ch1.raiderLog", "from": "ch1-firing-line", "how": "Garibaldi’s message on `intercept` asks for a copy or recalls who took the original log."}
  ],
  "secret": null
}
```

## Excitement opportunities

| # | Idea | Lever | Size | Serves |
|---|---|---|---|---|
| 1 | **A real chase.** Give `ledger-nine` a route to the Sector 14 gate (`independent:true, departs:true`, speed above the starter Meridian's cruise but below its afterburn), add `timeout` and `onFailure:'wreckHome'` (or a new "escaped" ending). The courier runs; the escorts turn on you; the Narn wing peels them off. Needs a check that a hostile with an independent `departs` route still counts as disabled when its drive goes. | spawn route; node timeout | content (verify engine) | gap 2 and 3 |
| 2 | **Help is called.** Encounter event on `ledger-nine` disabled: two more hired Sentris jump in 2 km out (`attackGroup` none, they hunt the pilot) with a hail ("Ledger Nine called for friends"). Boarding (slow, holding position) now happens under fire, while the Narn wing races back. | event spawn (disabled trigger) | content + writing | combat variety: board under fire |
| 3 | **The manifest is opened on the way home.** A presence hail on `home1` at Tau Ceti from Garibaldi: Franklin has found something done to the sleepers that he will not describe on an open channel (own words; it plants the Shadow use of telepaths without naming it). | presence hail | writing | dead air; mystery |
| 4 | **The log you gave him.** `bester` voices on `ch1.raiderLog` for Garibaldi (Threads). | voices with `when` | writing | recurring Chapter 1 person |
| 5 | **Kosh is gone.** A `manifest` scene voice (always): station gossip that the Vorlon ambassador has not been seen, and Sheridan has not slept. Sets `canon.koshDead` on both endings. The Vorlon route of 3.3 can then open on Kosh's absence. | voice; `flag` effect on the closing choices | writing + content | canon; Quill hand-off |

## Decisions for the owner

- **D1 (approved 2026-11-28, not applied):** apply the swap and relabel.
- **D2 (recommended):** the chase (idea 1), after a quick engine check of `departs` on a hostile.
- **D3:** board under fire (idea 2), or keep the boarding calm after the escorts die.
- **D4:** where Kosh's death is marked: here (idea 5) or at the start of 3.3.
