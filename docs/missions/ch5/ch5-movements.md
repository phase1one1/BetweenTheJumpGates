# 5.3 · Movements of Fire and Shadow (`ch5-movements`)

Copied from the design card when the mission was built (2026-12-03, version 1). The card below is the design; **Build notes** says where the build differs and why.

## Build notes

- The courier spawns at Mokafa on arrival. Its independent gate route retains the authored pace. The pilot must disable the courier before it physically crosses. Its destruction or a completed gate crossing leads to `escaped`.
- After the approach, a 35-second radio wait carries hails at 8, 18 and 25 seconds. The landing hail grants clearance when the landing objective actually starts. The tension cue plays in the Centauri Prime system for the blockade wait.
- Vir is mission cargo `vir`, delivered at `landing` (a deliver instead of a dock, so the passenger leaves the hold); `grounded` is its failure branch. `landing` sets `ch5.remnant` by branch for former Shadow-sworn pilots. The pod is not cargo (no objective uses it).
- Failure (`escaped`) ends the mission there; its after action says Vir took a liner home, since the flight to Centauri Prime does not happen.
- Centauri reputation: inquiry +2, Varo −1, registry +1, family −1 (both ◇ +3, both ◆ −2, as carded; mixed +1 or 0). `liftoff` ends in `settled` at Delta Pavonis, which carries Varo's line and the after action. Hadrik Sorel's message is a voice on the last node.

## Design card


| Field | Value |
|---|---|
| id | `ch5-movements` (replaces campaign-peace; absorbs the planned side *The house and its dependents*) |
| chapter | 5 |
| canon | event: Centauri warships with no crews raid Alliance shipping; Garibaldi traces them; Narn and Drazi fleets bombard Centauri Prime, and Centauri Prime leaves the Alliance · episodes: *Movements of Fire and Shadow*, *The Fall of Centauri Prime* · year: 2262 |
| kind | campaign |
| offer | **Garibaldi** (Alliance intelligence), Blue Sector (`epsilon/station`, zone `blue`), approach `person`. Gate: 5.1 resolved |
| directors | Garibaldi, Vir Cotto (aboard as a passenger), Lyta (message), Varo Senn, Ves'Tara; a Drazi blockade captain (original) |

**Brief.** Job: run down the Centauri courier that shot up a Narn relief carrier off Mokafa, then take Ambassador Cotto home. Success: the courier is disabled and the Ambassador reaches Centauri Prime. Failure: the courier gets away.

**Nodes**

| # | Node | Objective | Where | Spawns / notes |
|---|---|---|---|---|
| 1 | `raids` | choice (Continue) | `at epsilon/station` (zone `blue`) | cargo `vir` ×1 (passenger) |
| 2 | `hunt` | Disable Writ of Ash. A gate exit receipt or destruction ends the pursuit in failure. | `copper_exchange` | One hostile Vorchan courier and one crewless Vorchan escort |
| 3 | `pod` | choice, **Fork A** (dock first) | `at copper_exchange/copper_exchange-port` | cargo `black-pod` ×1 |
| 4 | `blockade` | wait 35 s for radio clearance | `centauri_prime` (gate course) | `alliance`: 2 × `gquan` "Narn heavy cruiser" + 2 × `sun-hawk` "Drazi Sun-Hawk", invulnerable, neutral, in orbit. Effect on enter: `bodyStrike` `kind:'bombard'`, transient, `by:'alliance'` (need 3) |
| 5 | `landing` | dock | `centauri_prime/centauri_prime-port` | — |
| 6 | `fall` | choice, **Fork B** | `at centauri_prime/centauri_prime-port` | — |
| 7a | `registry` | choice (Continue, the relay sends) | `at centauri_prime/centauri_prime-port` | settles here |
| 7b | `liftoff` | travel to `selari_crossing` | `centauri_prime` → `selari_crossing` | cargo `varo-family` ×1 (passengers); settles in the field |
| E | `escaped` | choice (Continue) | `copper_exchange` | failure path |

Fight: a courier that never waits for you, flying for the gate with one crewless escort; then no fight, only a hold at the blockade line while the planet burns below.

**Scenes**

*raids* (Blue Sector)
> Garibaldi looks like he hasn't slept. There's a coffee on his desk he hasn't touched either.
> **Garibaldi:** "Centauri warships are hitting Alliance freight. Narn and Drazi want blood. Here's the thing: one we boarded had nobody aboard. Not dead. Nobody. Another one just shot up a Narn relief carrier off Mokafa. Catch it. Don't kill it."
> **Vir:** "I'm going home after. Could I— I'd rather go with somebody I know." If `ch1.raiderLog` = `londo`: "You sold me a raider log once, in '58. I still have it. I'd like to find out how this is, not how it looks."
> If `ch4.testimony` = `full`: **Garibaldi:** "You put Rusk's whole record in. That's why I'm asking you."
> [Continue]

*hunt* (Mokafa)
> **Mokafa traffic:** "Courier's not answering. It's not even squawking. It's just going."
> If `secret.ch1.lowEmber`: **Garibaldi:** "Check the transponder. It's broadcasting the Low Ember. You found her drifting in '58. Somebody's been flying her name ever since."

*escaped* (failure)
> The courier makes the gate and is gone. **Garibaldi:** "Then we've got a flag and a registry and nothing else. Great."
> [Continue]

*pod* (Mokafa)
> The courier's bridge is empty. Wired into the controls is a black, organic thing. It's still warm.
> **Lyta (message):** "Don't touch it with your hands. That's Shadow work. Somebody's still using their toys." If `secret.ch4.probeScanned`: "You've seen this before. Ventari."
> Varo Senn is waiting at the dock with a credit chit. **Varo:** "My house bought ship identities, Captain. Not this. If that thing comes out in a hearing, my house is finished. If it comes out in a private settlement, everybody gets paid." If `ch2.berths` = `varo`: "We understand each other. We always have."

**Fork A: the pod**

| Option | Card | Consequence |
|---|---|---|
| ◇ Give it to Garibaldi's inquiry | 0 cr · ◇ · Garibaldi remembers | It goes to Babylon 5 under guard. The inquiry has something to look at besides a flag |
| ◆ Sell it to Varo to settle privately | +250 cr · ◆ · Varo Senn remembers | The evidence becomes a deal. Varo's house gets through the year |
| ◇ Have Varo hand it over himself, as a witness (needs the word `first-to-declare`, Mova Kur at Brakir) | 0 cr · ◇ · Garibaldi and Varo Senn remember · Centauri +2 | The inquiry gets the pod and Varo's house keeps its name. Sets `ch5.pod='inquiry'`, `ch5.varoWitness=true` |

*blockade* (Centauri Prime)
> The night side of Centauri Prime is full of small lights that should not be there. Narn and Drazi ships hang above it, and every few seconds one of them fires down.
> **Drazi blockade:** "Civilian! Centauri Prime is closed! Turn back or be turned!"
> **Vir:** "Tell them who's aboard. No. Don't. Just tell them we're landing."
> **Drazi blockade** (on landing clearance at 35 s): "…Fine. Land. Don't come back up this way."

*fall* (Centauri Prime port)
> The port is half empty. Smoke from somewhere in the capital.
> **Vir:** "Thank you. I'm going to go and find out what home is now."
> Varo Senn is at the gate with a woman, two children and one bag. His house is in the capital.
> **Varo:** "The registry of ship identities. You know which one. I can seal it tonight, or it goes to the Alliance and my name goes with it." He looks at the children, not at you. "And I need a ship."
> **Ves'Tara (message):** "Common Ground's crew want the house that sold those names to pay. In public. They've earned in public."
> If `ch4.longNight` = `fee`: **Registrar Vasca,** passing with a bag: "You flew me out of Narn. Now I'm flying out of here. Funny."
> If `ch4.patronAnswer` = `obeyed` and `ch3.patronRoute` is a Shadow route (`delivered` or `turned`): a hooded figure at the far end of the concourse raises a hand to you, as if you had met. Then it is gone. (Flag `ch5.remnant`; no name, no card.)

**Fork B: the registry**

| Option | Card | Consequence |
|---|---|---|
| ◇ Send the registry to the Alliance: the crew are paid in public | 0 cr · ◇ · Ves'Tara remembers | Varo's house is named. His family finds another ship, or doesn't |
| ◆ Fly Varo's family off-world for his fee, and the registry stays sealed | +300 cr · ◆ · Varo Senn remembers | The crew are paid quietly. The registry is never corrected |

**Patron-camps entries:** `ch5-movements/pod/inquiry` none (Garibaldi's camp years end in 2260); `/pod/varo` none; `/fall/registry` none; `/fall/family` none. All four are marked by order against ambition.

*liftoff* (◆ B, hail at Delta Pavonis)
> **Varo:** "My house has owed people things for three generations. Now it owes you. I'm not sure that's an improvement."

**After action.** "Whatever was steering those ships wasn't Centauri. Centauri Prime is paying anyway." News a few days later: "Centauri Prime has left the Alliance, and has a new Emperor." If Sorel lived and `ch4.patronAnswer` = `obeyed` on a Shadow route: **Hadrik Sorel (message):** "Saw the courier report. Somebody's still using the old toys. Not me. I wanted you to know that."

**Failure aftermath.** "The courier got away with whatever was flying it. The accusation stands on a flag and a registry. You took Vir home anyway."

**Rewards.** 1,000 cr (plus fork credits). Centauri reputation +3 (◇ A or ◇ B) or −2 (◆ both). Gear: a Unique from the `auxiliary` family. Remembers as on the cards.

**Flags.** `ch5.pod` = `inquiry`|`varo`, `ch5.restitution` = `public`|`family` → 5.3 ledger pages 2 and 3. `ch5.remnant` → 5.3 ledger page 3.

```json experience
{
  "missionId": "ch5-movements",
  "nodes": {
    "raids": {"playerJob": "dialogue", "maxSeconds": 90},
    "hunt": {"playerJob": "disable", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0,40], "maxDeadAirSeconds": 25, "maxSeconds": 200, "threatOwner": "player"},
    "pod": {"playerJob": "choice", "maxSeconds": 90},
    "blockade": {"playerJob": "other", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 20, "maxSeconds": 60, "threatOwner": "none"},
    "landing": {"playerJob": "travel", "maxDeadAirSeconds": 60, "maxSeconds": 120},
    "fall": {"playerJob": "choice", "maxSeconds": 90},
    "registry": {"playerJob": "dialogue", "maxSeconds": 45},
    "liftoff": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 300, "threatOwner": "none"},
    "escaped": {"playerJob": "dialogue", "maxSeconds": 45},
    "track": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 150, "threatOwner": "none"},
    "approach": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 540, "threatOwner": "none"},
    "grounded": {"playerJob": "dialogue", "maxSeconds": 45},
    "settled": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

```json threads
{
  "missionId": "ch5-movements",
  "memorableMoment": "You bring Vir Cotto down through a Drazi blockade while the night side of Centauri Prime burns, and at the port Varo Senn waits with his family and one bag.",
  "plants": [
    {"flag": "ch5.pod", "meaning": "the pod went to Garibaldi's inquiry or was sold to Varo", "payoff": "planned ch5: 5.3 ledger page 3"},
    {"flag": "ch5.restitution", "meaning": "the registry went public, or Varo's family flew out and it stayed sealed", "payoff": "planned ch5: 5.3 ledger pages 2 and 3"},
    {"flag": "ch5.remnant", "meaning": "a former Shadow-sworn pilot was greeted by the hooded figure", "payoff": "planned ch5: 5.3 ledger page 3"}
  ],
  "payoffs": [
    {"flag": "secret.ch1.lowEmber", "from": "ch1-firing-line", "how": "the courier broadcasts the Low Ember's identity; Garibaldi names it"},
    {"flag": "ch1.raiderLog", "from": "ch1-firing-line", "how": "Vir at `raids`"},
    {"flag": "secret.ch4.probeScanned", "from": "ch4-apotheosis", "how": "Lyta: you've seen this before"},
    {"flag": "ch2.berths", "from": "ch2-coming-of-shadows", "how": "Varo at `pod`"},
    {"flag": "ch4.testimony", "from": "side-endgame", "how": "Garibaldi trusts your evidence"},
    {"flag": "ch4.longNight", "from": "ch4-long-night", "how": "Vasca at the Centauri Prime port (fee)"},
    {"flag": "ch4.patronAnswer", "from": "ch4-into-the-fire", "how": "the hooded figure and Sorel's message (former Shadow-sworn pilots)"}
  ],
  "secret": null
}
```
