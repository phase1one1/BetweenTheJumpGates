# 4.1 · Into the Fire

Campaign mission `ch4-into-the-fire`, version 25. The Chapter 4 catalogue imports the encounter from `content/missions/coriana.mjs`.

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
| `screen` | Defend White Star 2 for 150 seconds. Break up two three-fighter attack flights. Wingmen pursue nearby escorts while their leaders close on the flagship. Sheridan calls for cover once his ship takes damage with a pursuer targeting him within 3 km. After the first 20 seconds, if at most two enemies are targeting him within 3 km, one surviving fighter flight breaks off to attack him. The Shadows take priority, with the Vorlons as backup. | The wing needs 45 combat points within 6 km. Hits count and drawing a shot earns 15 points, capped at 30 for the wing. At least 15 points must come from damage to enemy ships. The flagship is disabled at 20% hull. Failure also follows if the wing falls short of the combat requirement. |
| `challenge` | All fleets cease fire. If White Star 2 was disabled, Ivanova orders a rescue. The other First Ones strike from beyond the Vorlon line. Ivanova warns that the Death Cloud has locked onto the flagship. A Drazi Sun-Hawk volunteers on comms, then flies into the first missile. A Minbari Sharlin volunteers and intercepts the second. Each strike has a 12-second shot through the impact and breakup. Sheridan and Delenn answer the ancients. Lorien offers to go with them. | The war ends on every outcome. Surviving ancient groups open jump points at 85 seconds. The scene waits for departure or loss reports. |
| `quiet` | Return to Ves’Tara for the successful escort report. | The flagship held and the wing contributed. |
| `relieved` | Acknowledge a failed escort. | The report distinguishes a disabled flagship from a wing that contributed too little. No escort fee. |

**Forces.** White Star 2 leads four other White Stars, three Sharlins, two G’Quans, four Sun-Hawks, three Nials and two Frazi. Ta’Ren’s earned Frazi is additional. One of the Sun-Hawks and one of the Sharlins wait at the rear as interceptors. A surviving ship of the same class backs up either loss. The Vorlon planet-killer’s bearing brings eight transports and six fighters. The Death Cloud’s bearing brings eight battlecrabs and six fighters. The two planet-killers alone are invulnerable to combat damage. White Star 2 takes real damage until the rescue threshold.

## Forks

Each pilot sees one two-option fork. The recorded answer drives the compact’s history. Old runs keep the older liner choices and callbacks.

| Node and choice | Mark and purpose | Consequence |
|---|---|---|
| `lastOrderV/stand` | ◇ Cover Quill’s flank. | `vorlonFlank`, `obeyed`, Harmonic crystal core on success. |
| `lastOrderV/stay` | ◆ Take the close escort contract on your own terms. | `close`, `defied`, Minbari standing +3. |
| `lastOrderS/stand` | ◆ Cover Sorel’s flank. | `shadowFlank`, `obeyed`, Veil phase drive on success. |
| `lastOrderS/stay` | ◇ Accept Ivanova’s close escort assignment. | `close`, `defied`, Minbari standing +3. |
| `lastOrderN/line` | ◇ Fill Ivanova’s open slot. | `center`, `unsworn`, Minbari standing +3. |
| `lastOrderN/wrecks` | ◆ Sell gun-camera footage to the Drazi. | `bounty`, `unsworn`, 250 cr on success from the exposed flank. |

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
    "screen": {"playerJob":"intercept","withPlayer":"success","withoutPlayer":"failure","firstContactSeconds":[0,35],"maxDeadAirSeconds":35,"maxSeconds":155,"threatOwner":"shared"},
    "challenge": {"playerJob":"other","maxSeconds":100,"maxDeadAirSeconds":20,"threatOwner":"npc"},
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
    {"flag":"ch4.screenOutcome","meaning":"Held the screen, relieved at 20% hull or failed to contribute","payoff":"Ves’Tara’s report or Ivanova’s rescue order"},
    {"flag":"canon.ancientsDeparted","meaning":"The ancients left with Lorien","payoff":"Both homeworld routes close"}
  ],
  "payoffs":[
    {"flag":"ch2.reliefSurvived","from":"ch2-coming-of-shadows","how":"Ta’Ren sends another Frazi to defend White Star 2"}
  ],
  "secret":null
}
```
