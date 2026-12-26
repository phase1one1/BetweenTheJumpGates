# 4.2 · Into the Fire

Campaign mission `ch4-into-the-fire`, version 39. The Chapter 4 catalogue imports the encounter from `content/missions/coriana.mjs`. It needs 4.1 resolved. A save already past it needs nothing. A friend made in 3.3 flies in the place of one wingman, under a name: Tavenn’s Nial after `rescue`, the Drazi Sun-Hawk *Hard Skin* after `salvage`. The two fleets hunt them like the wing they fly with; Ta’Ren’s tug escort is left alone.

The `screen` clock counts down the 150-second hold (“Hold for”), the one Ivanova calls out, and only then the time left to stop the flight leaders. The orders name both limits. If a leader is still flying at 200 seconds, or White Star 2 is disabled, Ivanova says at once that the escort is over, before the talks begin.

During the talks, Sheridan (36 s) and Delenn (44 s) say on the open channel what the younger races have against both sides. At 75 s of `screen`, Delenn says who the First Ones are and that Lorien has gone to ask for their help. They never appear as ships: the stars bend and a beam comes from there.

The end of the mission, won or lost, also sets `canon.narnFreed`, for a pilot who never flew The Long Night.

**Canon.** *Into the Fire*, 2261, Coriana VI. The Army of Light comes between the Shadow and Vorlon fleets. Sheridan springs the ambush. The other First Ones destroy the Vorlon planet-killer. Sheridan and Delenn answer the ancients, who leave with Lorien.

**Contact.** Ves’Tara offers the job in the Mokafa bar at Copper Exchange after *Shadow Dancing*. Ivanova runs the screen. Sheridan and Delenn speak from White Star 2. Lorien answers on the open channel. Neris Quill or Hadrik Sorel’s relay calls a compact holder.

## Player fantasy

Take the last slot on Sheridan’s escort roster. Watch two fleets cross your nose, hold your fire, then pick the fighters off his back while he buys enough time to speak. A ship can save the flagship without deciding the fate of the galaxy.

## Beat sheet

| Node | What the pilot does and sees | Pressure and consequence |
|---|---|---|
| `families` | Sign Ves’Tara’s list. If Ta’Ren survived the relief run, hear that he sent a Frazi. | A personal debt comes due. |
| `lift` | Fly the gate course to the rendezvous over Coriana VI. | The pilot chooses when to approach. The old node ID keeps earlier approaches loadable. |
| `lastOrderV`, `lastOrderS`, `lastOrderN` | Answer one final request on comms. | The choice changes the pilot’s actual station and settlement. |
| `join`, `joinV`, `joinS` | Fly to White Star 2’s position or 2.2 km out on the assigned flank. | The chosen formation point starts the encounter. |
| `convergence` | Advance with the Army of Light under a cease-fire. Watch both ancient fleets fire on each other. Sheridan sets off the first asteroid charge as the Shadow vanguard closes. The second rock explodes four seconds later, and both fleets turn on the Army of Light. | The vanguard takes local blast damage. A 30-second fallback starts the same two detonations if the vanguard falls short of the trigger. |
| `screen` | Defend White Star 2 for 150 seconds and stop two flight leaders, one Shadow and one Vorlon. Each leads one wingman. The leaders have green crews, so White Star 2 lasts long enough for the pilot to stop them. Allied fire cannot hurt a leader (`sectorGuard`), so the job is the wing’s. Ivanova says which leader is left when one falls. Sheridan calls for cover once his ship takes damage with a pursuer within 3 km. After 20 seconds, if at most two enemies are on him within 3 km, one surviving fighter flight breaks off to attack him, the Shadows first. | Both leaders must be destroyed. At 150 seconds with a leader still flying, Ivanova gives 50 more seconds; at 200 the escort fails. The flagship is disabled at 20% hull. |
| `challenge` | All fleets cease fire. If White Star 2 was disabled, Ivanova orders a rescue. The other First Ones strike from beyond the Vorlon line. Ivanova warns that the Death Cloud has locked onto the flagship. Two Shadow fighters ignore the cease-fire and go for the Drazi Sun-Hawk that volunteers; only the wing can stop them, and doing so (`ch4.sunhawkCleared`) or not changes what her captain says, never what she does. She flies into the first missile, and it takes any of the two that are left. They hold no clock and cannot fail the step. A Minbari Sharlin volunteers and intercepts the second. Each strike has a 12-second shot through the impact and breakup. Sheridan and Delenn answer the ancients. Lorien offers to go with them. | The war ends on every outcome. Surviving ancient groups open jump points at 85 seconds. The scene waits for departure or loss reports. |
| `quiet` | Fly back to Ves’Tara for the escort report. Vega traffic says the ancients are gone; Ivanova reports on the escort as the pilot passes Ross 128. The fleet holds station instead of queueing at the gate ahead of the pilot. | The flagship held and both leaders were stopped. |
| `relieved` | Acknowledge a failed escort. | The report distinguishes a disabled flagship from a leader left flying. No escort fee. |

**Forces.** White Star 2 leads four other White Stars, three Sharlins, two G’Quans, four Sun-Hawks, three Nials and two Frazi. Ta’Ren’s earned Frazi is additional. One of the Sun-Hawks and one of the Sharlins wait at the rear as interceptors. A surviving ship of the same class backs up either loss. The Vorlon planet-killer’s bearing brings eight transports and five fighters. The Death Cloud’s bearing brings eight battlecrabs and five fighters. The two planet-killers alone are invulnerable to combat damage. White Star 2 takes real damage until the rescue threshold.

## Forks

Each pilot sees one two-option fork. The recorded answer drives the compact’s history. Old runs keep the older liner choices and callbacks.

| Node and choice | Mark and purpose | Consequence |
|---|---|---|
| `lastOrderV/stand` | ◇ Cover Quill’s flank. | `vorlonFlank`, `obeyed`, 200 cr now, Harmonic crystal core on success. |
| `lastOrderV/stay` | ◆ Take the close escort contract on your own terms. | `close`, `defied`, Minbari standing +8, one prize from Ves’Tara’s list on success. |
| `lastOrderS/stand` | ◆ Cover Sorel’s flank. | `shadowFlank`, `obeyed`, 200 cr now, Veil phase drive on success. |
| `lastOrderS/stay` | ◇ Accept Ivanova’s close escort assignment. | `close`, `defied`, Minbari standing +8, one prize from Ves’Tara’s list on success. |
| `lastOrderN/line` | ◇ Fill Ivanova’s open slot. | `center`, `unsworn`, Minbari standing +8, one prize from the list on success. |
| `lastOrderN/wrecks` | ◆ Sell gun-camera footage to the Drazi. | `bounty`, `unsworn`, 100 cr now, for the exposed flank. Drazi +8, Minbari −3, one prize from the list on success. |

## Rewards and build notes

Each eligible pilot earns 900 cr and Earth standing +2 on success. Retain at least 20% allied strength for another 200 cr. The fleet meter weights surviving combatants by hull class and remaining hull and shield, excluding the two rear guards. The bonus captures the meter when the defense ends. Named gear follows the recipient’s own compact on an obeyed order.

Both outcomes set the ancient departure, Zagros blockade and Proxima independence flags. The homeworld routes close. Previously earned equipment remains usable.

The escort job uses a marked formation approach and a timed defense. White Star 2 advances to a firing post, then holds there and shoots back so pursuit cannot drag it out of the marked area. The mission retains the existing ancient-fleet jump effects for both bearings.

## Experience

```json experience
{
  "missionId": "ch4-into-the-fire",
  "nodes": {
    "families": {"playerJob":"dialogue","maxSeconds":60},
    "lift": {"playerJob":"travel","withPlayer":"success","withoutPlayer":"success","maxSeconds":420,"maxDeadAirSeconds":90,"threatOwner":"none"},
    "lastOrderV": {"playerJob":"choice","maxSeconds":60},
    "lastOrderS": {"playerJob":"choice","maxSeconds":60},
    "lastOrderN": {"playerJob":"choice","maxSeconds":60},
    "join": {"playerJob":"travel","maxSeconds":60,"threatOwner":"none"},
    "joinV": {"playerJob":"travel","maxSeconds":60,"threatOwner":"none"},
    "joinS": {"playerJob":"travel","maxSeconds":60,"threatOwner":"none"},
    "convergence": {"playerJob":"other","minSeconds":12,"maxSeconds":36,"threatOwner":"npc"},
    "screen": {"playerJob":"intercept","withPlayer":"success","withoutPlayer":"failure","firstContactSeconds":[0,35],"maxDeadAirSeconds":35,"maxSeconds":205,"threatOwner":"shared","knownGap":"The flight-check pilot shoots the nearest ship and leaves a leader flying: it failed 8 of 14 runs and all 20 variants. A pilot that follows the objective wins 6 of 12 (skilled 5 of 6, average 1 of 6). White Star 2 survived all 12. Difficulty is left to the owner’s playtest."},
    "challenge": {"playerJob":"other","maxSeconds":125,"maxDeadAirSeconds":20,"threatOwner":"npc"},
    "quiet": {"playerJob":"dialogue","maxSeconds":60},
    "relieved": {"playerJob":"dialogue","maxSeconds":60}
  }
}
```

## Threads

```json threads
{
  "missionId":"ch4-into-the-fire",
  "memorableMoment":"A Sun-Hawk flies straight into the missile. A second missile follows. This time a Minbari cruiser turns across your bow.",
  "plants":[
    {"flag":"ch4.coriana","meaning":"The pilot took a patron flank, chose close escort or sold combat footage","payoff":"The chosen station and fee at Coriana"},
    {"flag":"ch4.patronAnswer","meaning":"Obeyed, defied or unsworn","payoff":"Named gear on success and the compact remembered in chapter 5"},
    {"flag":"ch4.screenOutcome","meaning":"Held the screen, relieved at 20% hull or left a flight leader flying","payoff":"Ves’Tara’s report or Ivanova’s rescue order"},
    {"flag":"canon.ancientsDeparted","meaning":"The ancients left with Lorien","payoff":"Both homeworld routes close"}
  ],
  "payoffs":[
    {"flag":"ch2.reliefSurvived","from":"ch2-coming-of-shadows","how":"Ta’Ren sends another Frazi to defend White Star 2"}
  ],
  "secret":null
}
```
