# 3.1 · Severed Dreams (`ch3-severed-dreams`)

| | |
|---|---|
| Canon event | Clark declares martial law. Nightwatch attempts to seize Babylon 5. The station secedes, Earthforce attacks, and Delenn leads the White Star and Minbari war cruisers to its defense (*Point of No Return*, *Severed Dreams*, S3). |
| Year, place | 2260, Epsilon |
| Contact | Dr. Stephen Franklin (`epsilon/station`, Red Sector, approached in person) |
| Directors | Franklin, Ivanova (leading the Starfuries), Sheridan, Lt. Corwin (in C&C), Delenn and Ada, the ward nurse |
| Kind, version | Campaign, version 46 (*Open Hand* reaches the shelter at her own 160 m/s in about 15 s, before weapons free. There she counts as departed, so the battle cannot lose her) |

## Player fantasy

Franklin needs a civilian ship to cover his last clinic shuttle. When Sheridan calls for help, that same ship has a place on Babylon 5’s defense line. Even a fighter can hurt a destroyer. Delenn decides the standoff, and the wing earns its fee by keeping the station’s defense grid online until she arrives.

## Beat sheet

| Node | Player action | Sight and sound | Stakes and timing |
|---|---|---|---|
| `transfer` | Accept the launch | Franklin counts beds with Ada. Gwen remembers the earlier report. | Leave before Nightwatch seals the docks. |
| `cutter` | Choose how to stop Vigil | The cutter hails the clinic shuttle. Ivanova speaks off the books. | A green Salt Jackal threatens the transfer lane. |
| `disable` / `destroy` | Disable Vigil or destroy it | ISN goes off the air. | If the pilot held the pier, Vigil holds fire for the first ten seconds of flight after the choice. Destroying it on the disable route costs the archive. A pilot Nightwatch has no sheet on (case `who-writes`, solved with no wrong answer) and who did not hold the pier gets six seconds instead. |
| `burned` | Acknowledge the lost archive | The strongbox survives the ship. The crew does not. | Continue to the defense. |
| `secede` | Hold fire through the ultimatum, then stop the siege destroyers. Shoot out a siege destroyer’s turrets and the station’s grid turns on that ship. Optionally scan the abandoned Starfury. | Smith hails from the gate. Sheridan refuses surrender, has Corwin bring the grid online, and Ivanova turns the Starfuries loose. The EAS *Churchill* jumps in and fights beside the pilots. At 56 s her guns are gone, at 63 s she refuses to leave, and from 66 s the view turns to her as she rams the EAS *Roanoke*. Corwin asks the ships to close the gap, then counts three more. Then Ivanova is hit, and ejects on Sheridan’s order. Reinforcement commanders hail on each gate wave. The White Star and six Sharlins form up around the bow of Babylon 5. | The lead is protected and holds its fighters for the 22 s exchange. Skipping the shots leaves the shared clock intact. Keep the grid above zero for 110 s from weapons free. The combat bonus counts within 2,450 m of the marker. The optional scan closes at relief. The exchange and withdrawals continue after the grid locks. |
| `defenseFailed` | Acknowledge C&C’s report | Delenn secured the station. | Loss of the defense grid costs the fee. |
| `after` | Return to Babylon 5 and dock | Ivanova, picked up and in Medlab, reports that security holds the docks. | Nothing new. `wardLost` stays for runs in which Open Hand was lost before she reached the shelter. |
| `copyAsked` | Hand over the record kept in 1.3 (only with `ch1.ruskRecord='copy'`) | Garibaldi asks for the copy, now that Clark's people are gone from the station. | 150 credits and Garibaldi’s recognition. |
| `deported` | Report to Franklin | Ada confirms the patient count. The crew hears about its earlier choices. | Collect the defense fee. |
| `wardLost` | Report the loss | Franklin asks for the last known position. | No defense fee. |

## Forks

| Cutter decision | Pull | Consequence |
|---|---|---|
| Disable Vigil and hand the crew to security | ◇ | Garibaldi gets the archive if the cutter survives. `ch3.cutter` records `disabled`, or `destroyed` if the hull breaks up. Civilian +4. |
| Destroy Vigil and take its strongbox | ◆ | Receive 150 credits immediately. `ch3.cutter` records `destroyed`. Earth −3. |

The derelict scan is optional during the defense. Stay within 300 m for eight seconds. `ch3.lane` retains the existing values `boarded` for a successful scan and `held` otherwise.

## Rewards

The defense pays 600 credits on success, plus 150 per eligible pilot if the wing earns 60 points in the marked area before relief. Damage to attackers earns points. Drawing fire contributes up to 30 points across the wing. A successful scan adds 100 credits of salvage. Every eligible pilot draws one prize from Dr. Franklin’s list on success. Closing the report grants Minbari reputation +3, Earth reputation −2 and Franklin’s recognition. A failed defense or loss of Open Hand pays no defense fee. Both outcomes preserve Babylon 5’s secession.

## Experience

```json experience
{
  "missionId": "ch3-severed-dreams",
  "nodes": {
    "transfer": {"playerJob": "dialogue", "maxSeconds": 60},
    "cutter": {"playerJob": "choice", "maxSeconds": 60},
    "disable": {"playerJob": "disable", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 20], "maxDeadAirSeconds": 20, "maxSeconds": 120, "threatOwner": "player"},
    "secession": {"playerJob": "other", "withoutPlayer": "success", "withPlayer": "success", "maxSeconds": 26},
    "destroy": {"playerJob": "destroy", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 20], "maxDeadAirSeconds": 20, "maxSeconds": 120, "threatOwner": "player"},
    "burned": {"playerJob": "dialogue", "maxSeconds": 45},
    "secede": {"playerJob": "intercept", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 60], "maxDeadAirSeconds": 30, "maxSeconds": 240, "threatOwner": "shared", "knownGap": "In the December 13 v28 balance trial the skilled Frazi pilot won 1 of 4 node runs, with two pilot deaths and one grid loss. With the extended ranges, the pilot survived both additional runs but lost the grid twice, dealing zero damage to siege ships. The model concentrated on interceptors. In two staged checks with a shield-boosted pilot, destroying the first siege ship at 84 s left 40% grid integrity at relief. These checks isolate targeting. They do not demonstrate a flown win."},
    "defenseFailed": {"playerJob": "dialogue", "maxSeconds": 45},
    "after": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "maxDeadAirSeconds": 60, "maxSeconds": 150},
    "copyAsked": {"playerJob": "dialogue", "maxSeconds": 60},
    "deported": {"playerJob": "dialogue", "maxSeconds": 60},
    "wardLost": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

## Intent vs current build

**The *Churchill* (v39).** Times are after weapons free. An Omega that sides with the station opens her own jump point beside the pilots’ line, holds there and, once she has hailed the pilot, fires on the *Agrippa*. She is mortal, but the battle alone cannot sink her (`scriptedHullFloor`).

| Time | What happens |
|---|---|
| 4 s | Ada, on *Open Hand*, says they are safe behind the planet and sends the escort to help the station |
| 12 s | The *Churchill* calls the pilot in close |
| 56 s | A beam from the *Roanoke* rakes her. She burns, and her guns stop |
| 60 s, 63 s | Sheridan orders her out. She refuses, turns and makes for the *Roanoke* |
| 66 s | The view turns to her for 6 s |
| About 68 s | She rams the *Roanoke*. Both are gone, and the *Roanoke*’s two Starfurys leave |
| 73 s | Corwin asks the ships to close the gap |
| 75 s to 86 s | Three more destroyers arrive, and Corwin counts them |
| 87 s, 90 s | Ivanova is hit, and ejects. No shot holds the camera then |

If the *Roanoke* is already gone, or the *Churchill* has lost her engines, she is lost where she stands at 66 s and Corwin doesn’t name the *Roanoke*.

Ivanova names the grid’s targets in the second wave until she is hit. Corwin names them after that, and in the last wave.

When the grid falls before relief comes, Ivanova says so, or Corwin once she has been hit. After that nobody orders the grid onto a destroyer whose turrets are out.

Three Babylon 5 fighters and the defense grid share the battle. Their hits do not count toward the wing’s contribution. A pilot who sits out the fight sees the rescue and fails the defense assignment. Losing a ship costs time while the battle continues.

Earthforce sends one, two and then three destroyers. Gate admission starts each wave’s camera shot. The lead holds fire with its fighters aboard until Sheridan refuses surrender and Ivanova clears the squadrons. Each Omega launches fighters from its bays after clearing the gate, for two, four and three fighters respectively. The lead destroyer bombards Babylon 5 when it has no pilot to engage. All six are standard crews. One of their ships and two in the last wave are labeled Earthforce siege destroyer. The other second-wave ship is the *Roanoke*. They keep firing at the station while the other ships intercept pilots. The grid has 844 integrity.

**What the pilot does shows (v32).** Omegas have parts that can be shot out (spec 7.1). When the turrets of any of the three siege destroyers go out before relief, an event orders Babylon 5’s batteries onto that ship and Ivanova or Corwin says so. Without it, the grid fires on the lead ship, then on the *Roanoke* from 53 s until the *Churchill* takes her, and never on the last wave. Delenn still arrives at 110 s and ends the battle either way. The node text and Ivanova’s second-wave call state the task; the text names the part key once.

At 110 s, seven blue points open around the station. The White Star moves out in front of three pairs of Sharlin cruisers. Corwin announces them and the same White Star shot carries the entire exchange. The Earthforce withdrawal follows the last line. Surviving carriers recover their fighters and withdraw through the gate. Fighters that lost their carrier can withdraw independently. The Minbari open their own gold points as Sheridan thanks Delenn. The defense waits for the White Star to clear, with the node timeout at 170 s after weapons free.

## Threads

```json threads
{
  "missionId": "ch3-severed-dreams",
  "memorableMoment": "The White Star emerges from a blue vortex. Delenn names Sheridan, then tells Earthforce to be somewhere else.",
  "plants": [
    {"flag": "ch3.cutter", "meaning": "The archive reaches Garibaldi or is destroyed with Vigil.", "payoff": "ch3-severed-dreams deported; ch3-ship-of-tears intercept (who deals with the second escort)"},
    {"flag": "ch3.lane", "meaning": "The wing scanned the abandoned Starfury or held the line.", "payoff": "100 cr of salvage and the lines in ch3-severed-dreams deported"},
    {"flag": "canon.b5Secession", "meaning": "Babylon 5 has seceded.", "payoff": "Chapter 4 setting"}
  ],
  "payoffs": [
    {"flag": "ch1.report", "from": "ch1-firing-line", "how": "Gwen remembers at transfer."},
    {"flag": "ch1.ruskHidden", "from": "ch1-chrysalis", "how": "Rusk’s message about the archive at cutter."},
    {"flag": "side.pier", "from": "side-pier", "how": "Vigil recognizes the pier pilot and holds fire for ten flight seconds on either cutter order."},
    {"flag": "ch2.sanctuaryCruiser", "from": "ch2-twilight", "how": "A Narn guard remembers the escape at the docks."}
  ],
  "secret": null
}
```
