# 1.2 · Mind War (`ch1-mind-war`)

| | |
|---|---|
| Canon event | Psi Cops Bester and Kelsey come aboard Babylon 5 to hunt Jason Ironheart (*Mind War*, S1) |
| Year, place | 2258; New Harbor, then Tau Ceti |
| Contact | Iona Vale, a telepath travelling to Tau Ceti (`new_harbor/harbor`, The Tide Table bar, approach `bar`) |
| Directors | Bester (Corps channel routed from Babylon 5), Talia Winters (comms) |
| Kind, version | campaign, `version: 17`; gate: 1.1 resolved |

## Player fantasy
You are the pilot who stands between a frightened telepath and the Psi Corps, or the one who sells her to it. The moment to remember: Bester's quiet "I remember most things", with Iona listening on the other channel.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `ask` | Continue ("I can escort Quiet Ash") | Iona in a teal coat with an unopened Corps packet | intrigue | none | — | 30-60 s |
| `corps` | **Fork**: file Iona with the Corps or refuse Bester | Bester's offer and threat; Talia: give her time; Iona: forty credits more if the packet stays sealed | cold pressure; the first fork with a canon villain | none | — | 1-2 min |
| `depart` | Protect Quiet Ash against two raiders, out round the lane beacon and in to the gate (10.0 km at her own 200 m/s, 50 s), and jump with the ferry. Destroying the raiders is optional | Traffic control: a ship sitting dark off the lane. At about 6 s the fork answers: Bester ("Paperwork is so much simpler that way") or Iona ("You told him no"). From 14 s, once the pilot is within 2.5 km of Quiet Ash, traffic calls a second contact off the lane beacon, going for the ferry. The ferry's "we're hit" call; Iona's dry line when the first raider goes down | protective and urgent; the chapter's biggest fight, alone | 2 Salt Jackal raiders: one off the lane (holds fire 8 s after the wing arrives), one brought in by an encounter event from the lane side, ahead of the ferry with the same eight-second grace; **player** | Quiet Ash disabled or destroyed, or 6 min pass | about 60-70 s |
| `crossing` | Jump; meet the ferry at the Tau Ceti rendezvous | ferry emerges beside you (ward gate hop); Talia, by relay: Iona is frightened, stay close until she's ashore | relief, "we went through together" | none | — | under 1 min |
| `arrive` | Dock at Cutter Anchorage. The ferry returns to its own berth | — | calm | none (ambient traffic, see below) | — | 1-2 min |
| `ashore` | Continue: collect the pay | Iona says she signed, or that the next decision is hers | consequence made personal | none | — | 30-60 s |
| `ferryLost` | Continue | Talia asks for the ferry's last position | loss | none | — | 30 s |

## Forks

| Option | Mark | Why | Sets | Pays off |
|---|---|---|---|---|
| `register` Agree to file Iona with the Corps | ◆ | serves the Psi Corps and Bester (Shadow camp); psi heat −2 is also a Shadow signal | `ch1.ionaRegistered=true`; Bester +; psiHeat −2; +80 cr on arrival | `ashore` voice; `ch1.ionaFate` read by *One missing person* (Nella) and Bester in 3.2 |
| `unregistered` Refuse Bester; fly her unregistered | ◇ | refuses the Corps (the audit's swap, applied); Talia is in neither camp | `ch1.ionaRegistered=false`; Iona +; psiHeat +2; +40 cr on arrival | same readers |

This matches the plan's canon-camp example exactly. Every outcome sets `ch1.mordenPending`, which opens Morden at the start of 1.3.

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 220 + 80 (◆) or 40 (◇) | civilian +1; pull +2 to the chosen side; Bester or Iona remembers; psi heat ±2 |
| Failure (ferry lost) | 0 | pull +1 to each side; `ch1.ionaFate='ferry-failed'` |

## Experience

```json experience
{
  "missionId": "ch1-mind-war",
  "nodes": {
    "ask": {"playerJob": "dialogue", "maxSeconds": 60},
    "corps": {"playerJob": "choice", "maxSeconds": 120},
    "depart": {"playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 45], "maxDeadAirSeconds": 30, "maxSeconds": 150, "threatOwner": "player"},
    "crossing": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 45, "maxSeconds": 90, "threatOwner": "none"},
    "arrive": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "ashore": {"playerJob": "dialogue", "maxSeconds": 60},
    "ferryLost": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

## Intent vs current build

Storyboard of v9 (2026-12-02, 2 paths): no-fire loses Quiet Ash (disabled at about 46 s, lowest 19%); the solo pilot disables both raiders and jumps with the ferry at 88% after about 63 s. Before (v8): no-fire got the ferry through at 50%, and the solo pilot never let it be hit (100%).

1. **Fixed (v9): the ferry needs the player.** A second raider (`beacon-raider`) arrives by an encounter event 4 s in (once the wing is within 2.5 km of the ferry), from the lane side at (-1000, 60, 1300), 2.1 km from the gate (the pacing test now checks encounter-event spawns too). Quiet Ash's `route.speed` 52 → 26.
   - Tuning note: at 40 and 32 the fight reached the gate stop. There a disabled raider near the gate staging point kept the pilot's gate autopilot circling ("flying to the gate staging point") until the timeout. At 26 the fight ends mid-lane. This looks like an engine issue (a hulk can block the gate staging point) and is reported separately.
2. **Fixed (v9): no longer a repeat of 1.1.** No wingman, two threats from two directions, and a choice of which to stop first.
3. **Fixed (v9): the fork label and the payment.** The ◇ label is "Refuse Bester; fly her unregistered", and the ◆ consequence says the 80 cr is paid on arrival.
4. **Fixed (v9): solo-safe lines.** The ferry's "we're hit" call works for one pilot. Talia's sensor report is now New Harbor traffic control; Talia speaks about Iona on arrival at Tau Ceti instead.
- **Changed 2026-12-19 (v17, escort speed review):** Quiet Ash has no authored speed. Her route has a waypoint (`route.stop` with 0 seconds) at the lane beacon, 4.5 km from New Harbor; the two raiders wait near it. The second one still comes at 14 s.
5. **Fixed (v9): the fork answers back in flight** about 6 s after undock (an encounter event gated on `ch1.ionaRegistered`), and Iona's quip now rewards disabling the first raider.
6. **Card corrected (proposal 13):** first contact at 0.2 s is by design (the raider sits off the lane at undock), so `firstContactSeconds` is `[0, 45]`.
7. Unverified: `crossing` and `arrive` are teleported by the tool, so the Tau Ceti arrival (Talia's hail, ambient traffic) has no timeline. Co-op is not played.

```json threads
{
  "missionId": "ch1-mind-war",
  "memorableMoment": "Bester's quiet \"I remember most things\", then, a few seconds after undock, his voice (or Iona's) in your cockpit as two raiders close on the ferry from two sides.",
  "plants": [
    {
      "flag": "ch1.ionaRegistered",
      "meaning": "true: you agreed to file Iona with the Corps for Bester; false: you refused Bester",
      "payoff": "in-mission flight hails and arrive payment; side-missing (ch2) and ch3-ship-of-tears"
    },
    {
      "flag": "ch1.ionaFate",
      "meaning": "registered, free, or ferry-failed: where Iona ended up",
      "payoff": "side-missing (ch2) and ch3-ship-of-tears (Bester)"
    },
    {
      "flag": "ch1.mordenPending",
      "meaning": "1.2 is done (either outcome); Morden is waiting",
      "payoff": "ch1-chrysalis opening opens Morden's question"
    }
  ],
  "payoffs": [],
  "secret": null
}
```

## Decisions for the owner

- **D1 (recommended):** intended agency is "the ferry is lost if nobody engages the raider" (`withoutPlayer: failure`).
- **D2: make 1.2's fight different from 1.1's.** Recommended, with no engine work: keep the escort (it teaches the gate hop) but make the danger the gate hold itself. Place the raider so it strikes while Quiet Ash holds at the gate stop, and make the hails say "she can't jump until you clear it." Alternative: drop the raider when Iona registers ("the Corps called off the dogs"), which makes the fork felt in flight but halves the combat for ◆ players. Owner's call.
- **D3:** reword the ◇ label to "Refuse Bester; fly her unregistered" (the audit's suggested wording) and say "Wing" only in co-op. This is a writing task.
