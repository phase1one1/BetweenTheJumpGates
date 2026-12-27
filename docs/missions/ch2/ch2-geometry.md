# 2.1 · The Geometry of Shadows (`ch2-geometry`)

| | |
|---|---|
| Canon event | Elric and the technomages leave Babylon 5 through the jumpgate to hide from the coming storm; Ivanova is promoted to Commander the same week (*The Geometry of Shadows*, S2) |
| Year, place | 2259; Babylon 5 (Epsilon), all of it |
| Contact | Elric, technomage (`epsilon/station`, zone red, approach `person`) |
| Directors | Elric (his ship goes last, invulnerable), Ivanova (C&C) |
| Kind, version | campaign, `version: 30` (2026-12-26) |
| Content file | `content/missions/geometry.mjs` |

**From the episode:** Elric, the mages' exodus through the gate, their reason for hiding, "dreamers, shapers, singers and makers", Londo asking for their blessing, and the small gremlins on the back of his coat that he does not notice, Ivanova's promotion, the Drazi sashes.
**From the season around it:** Sinclair's posting to Minbar and Sheridan's arrival (one ISN line).
**Ours:** the hired hunters, the decoy, five small ships, about twenty mages in each, instead of the episode's one, Londo asking the captain about his face, Morden's part in it, the box and what it says. No canon lead is replaced: Elric chooses to leave and nothing the captain does stops a mage from leaving.

## Player fantasy
You are the trick. A technomage asks you to be the thing everybody looks at while a hundred people disappear. The moment to remember: the illusion drops, you chase the hunters back to the gate, and then there is nothing to do but watch the last mages go.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `request` | Continue ("Let them look at me") | Elric at the noodle stall nobody sits near; a silver ship that is there and then is not | wonder, a little fear | none | — | 30-60 s |
| `launch` | Fly out past the station, away from the gate | the ship's own display reads MAGE TRANSPORT; ISN on Sinclair and Sheridan; Ivanova chooses to believe her board | in on the joke | none | — | 20-40 s |
| `bait` | **Stay where they can see you**: lead the hunters behind Epsilon III, within 3 km of them and moving. Run, fight or both | three hunters, "3 on you", "Mage ships through the gate: 2 of 5"; three ships leave, at least 14 s apart, each while the planet hides the gate from every hunter; the hunters start to doubt | the whole sky is looking at me | three green hunters; one shot down is made up 7 s later, three times in all. Beating all six ends the step at once, and whoever still waits goes through; **player** | hunters who lose sight of the pilot for 5 s turn for the gate; a mage ship burned below 60 % | about 61 s of holding, less for a pilot who beats them all |
| `chase` | Turn round and catch them before the last two ships burn | the name flickers out; the text says that two more hunters waited near the gate, and Ivanova reports them after 16 s; "It was always one ship"; Elric is in one of the two | the bill arrives | the hunters left alive and two that were waiting closer in; none fires on the mages until a pilot has been within 2 km of them (4 s for the three, 15 s for the pair), or two minutes have passed; **player** | the mages below 25 % strength; 4 min | 40-90 s |
| `gather` | Fly to within 900 m of the gate lane | Ivanova's board has seen nothing; on a long way back, Elric is in no hurry | breath | none | — | 5-60 s |
| `sight` | Watch | two ships go one after the other, Elric's last, with the camera on each; Elric's farewell | awe, a little loss | none | — | 25-35 s |
| `coat` | Continue | three small creatures hang on the back of Londo's coat, and he asks whether there is something on his face | a laugh | none | — | 15-45 s |
| `box` | Continue | a black box opens on the console; Elric, recorded, names one thing the captain did in chapter 1 and what will come of it | a chill | none | — | 30-60 s |
| `navlog` | **Fork**: close the box, or sell Morden the course | Morden at the ramp with an argument that is hard to answer; the box, open behind you | temptation with good manners | none | — | 30-90 s |
| `lost` | Continue | the bait failed: the mages leave anyway, one ship on fire; no fee | regret | none | — | 30 s |
| `late` | Continue, or try the chase again | the bait worked and the chase did not: three ships are away, the last two run for the gate under fire, nobody dies; half the fee | so close | none | — | 30 s |

## Forks

| Fork | Option | Mark | Why | Sets | Pays off |
|---|---|---|---|---|---|
| `navlog` | `burn` Close the box, the ship forgets | ◇ | a promise to people leaving forever; refuses Morden | `ch2.navLog='burned'`, `ch2.elricGift='answer'`; permit `haven`; Elric + | *Kindness*; Joss's word; 5.3 |
| | `keep` Sell Morden the course | ◆ | serves the Shadows' camp (Morden), for a reactor | `ch2.navLog='kept'`, `ch2.elricGift='tool'`; reactor gear; Elric − | *Kindness*; Joss's word; 5.3 |

`patron-camps.json`: `keep` serves Morden, camp shadow.

## What Elric hears

One line, the first that fits: registered Iona → hid Rusk → told Morden what he wanted → sold the raider log to Londo → let Iona go → gave the log to Garibaldi → left Rusk to customs → gave Morden nothing → no choice remembered. He names the person or the thing, says what the captain did, and foretells only what a later scene shows:

| Reading | What it foretells | Shown in |
|---|---|---|
| Iona registered | the Corps thanks the captain by her name | 3.2, Bester (`chapter3.mjs`, node `bester`) |
| Rusk hidden | he testifies at a hearing | 5.3, the last pages (`ch5-objects-at-rest.mjs`, Tomas Rusk) |
| Morden told what the captain wants, or given nothing | he comes with a question tonight | the next scene, `navlog` |
| Log sold to Londo, or given to Garibaldi | what G'Kar says about it | 2.2 (`chapter2.mjs`, first voices) |
| Iona let go | she sends a message for others who are running | 5.1 (`ch5-tragedy.mjs`) |
| Rusk handed over | a cutter flies on an order with his stamp, and he asks who signed | 3.1 (`chapter3.mjs`, node `cutter`) |

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 320, and 160 more if no mage ship was badly hurt | ◇ haven permit; ◆ a reactor (`rewardFamily:'reactor'`); Elric remembers; pull for the one fork |
| Only the chase lost (`late`) | 160 | the haven stays closed; no pull |
| The bait lost (`lost`) | 0 | the haven stays closed; no pull (the fork comes after the flight) |

**Measured, flown from the berth (2026-12-25, three seeds each, seconds):**

| Pilot | `launch` | `bait` | `chase` | `gather` | `sight` | Hunters met |
|---|---|---|---|---|---|---|
| Runs and never fires at the bait, then fights | 10 | 61 | 57 | 3 | 33 | 3 |
| Fights everything | 10 | 50-57 | 35-36 | 3-4 | 26 | 6 |
| The owner, on version 25 | 20 | 238 | 28 | 95 | 66 | 26 |

A runner who flies straight away at full speed leaves the 3 km circle, and the bait fails after 75-82 s; the marker text and the order both say to stay within 3 km. All five ships carry the green Protect mark, because a shown count waits for them to leave.

**The chase, for a pilot who turns at once and flies straight there:** within 2 km of the waiting pair after 1, 18, 38 and 66 s from 5, 8.6, 15.5 and 25 km out, and always there before the first mage ship is hit. Shooting at the three hunters first does not set any of them on the mages. The player model still loses the chase, and why is a finding about the model: it stays on one hunter that has turned on it for most of the fight, with its capacitor nearly empty 40% of the time, while the others burn the mages. Whether five hunters are too many is for a human to say.

## Experience

```json experience
{
  "missionId": "ch2-geometry",
  "nodes": {
    "request": {"playerJob": "dialogue", "maxSeconds": 60},
    "launch": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 40, "maxSeconds": 90, "threatOwner": "none"},
    "bait": {"playerJob": "other", "withoutPlayer": "any", "withPlayer": "success", "firstContactSeconds": [0, 30], "maxDeadAirSeconds": 40, "minSeconds": 25, "maxSeconds": 120, "threatOwner": "shared"},
    "chase": {"playerJob": "intercept", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 45], "maxDeadAirSeconds": 40, "maxSeconds": 240, "threatOwner": "player"},
    "gather": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 40, "maxSeconds": 90},
    "sight": {"playerJob": "other", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "minSeconds": 20, "maxSeconds": 45, "threatOwner": "none"},
    "coat": {"playerJob": "dialogue", "maxSeconds": 45},
    "box": {"playerJob": "dialogue", "maxSeconds": 90},
    "navlog": {"playerJob": "choice", "maxSeconds": 90},
    "late": {"playerJob": "dialogue", "maxSeconds": 60},
    "lost": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

## Intent vs current build

- The hunt is the engine's `lure`, the count its `counter` (spec 11.4). `packages/sim/mission-lure.test.mjs` holds the rule: in sight they follow, out of sight they turn, coming back wins them back, sitting still loses, a downed hunter is made up at most three times, beating them all ends the step, either co-op pilot holds them.
- Five ships carry the hundred mages. All five stand at the gate from the moment the pilot undocks, and the count is the ships that have really gone, whichever step they go in. A ship is only sent while every hunter has the pilot in sight and a planet stands between each hunter and the gate (`hideGate`, `gateHidden`).
- Nobody can lose a mage. The ship the hunters can hurt has a floor of 15 % strength and Elric's, beside it, is invulnerable.
- A bait that is tried again starts with whole ships; the ships that are through stay through. What the captain can lose is the trick: one ship burns, and the pay and the endings say so.
- Running is a way to play `bait`, so the storyboard's no-fire pilot, who keeps flying beside the hunters, holds them (8 of 8 runs) and `withoutPlayer` is `any`. What loses it is sitting still or flying off, which no storyboard pilot does: `mission-lure.test.mjs` holds that. The shooting that cannot be skipped is in `chase`, where the no-fire pilot loses the mages every time.
- The storyboard completes `sight` without flying it, so its timing is held by `chapter2.test.mjs`: two ships, one after the other, 20 to 40 s.
- **Replaced 2026-12-25:** eight last ships, a count of a hundred mages by the second, and hunters who came back 24 times (v25). A run stored on it finishes on it (`packages/sim/fixtures/saves/mages-old-mages-bait.json`).
- **Replaced 2026-12-24:** the errand for Edda Pell and the escort with a scout to disable (v22 and earlier). A run stored on the old version finishes on it (`packages/sim/fixtures/geometry-stored-definition.json`, `chapter2.test.mjs`).

## Threads

```json threads
{
  "missionId": "ch2-geometry",
  "memorableMoment": "The illusion drops, you chase the hunters back to the gate, and then you watch the last technomages go, one ship after another.",
  "plants": [
    {"flag": "ch2.navLog", "meaning": "burned (the ship forgot the mages' course) or kept (sold to Morden)", "payoff": "side-kindness letter voice and farpoint hails; Joss Harrow's word; 5.3 ledger"},
    {"flag": "ch2.elricGift", "meaning": "answer (haven permit) or tool (reactor)", "payoff": "side-kindness letter voice; 5.3 ledger"},
    {"flag": "ch2.lastMages", "meaning": "hurt: a mage ship was badly burned while the captain chased the hunters", "payoff": "Elric's farewell, his box and the bonus in this mission"}
  ],
  "payoffs": [
    {"flag": "ch1.ionaRegistered", "from": "1.2", "how": "Elric's reading: Iona Vale on the dock at Tau Ceti, pointed out or not"},
    {"flag": "ch1.ruskHidden", "from": "1.3", "how": "Elric's reading: Tomas Rusk, hidden or handed over"},
    {"flag": "ch1.mordenAnswer", "from": "1.3", "how": "Elric's reading: Morden's question at the bar"},
    {"flag": "ch1.raiderLog", "from": "1.1", "how": "Elric's reading: the flight recorder from Kettle Lamp"}
  ],
  "secret": null
}
```
