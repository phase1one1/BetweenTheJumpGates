# ch5-ragged-edge (built 2026-12-05)

Version 5 sends fighters at the Ranger screen and a nearby pilot. The raiders close on Green Ninth during the initial twelve-second marking window, then fire on the freighter. The player can draw their fire immediately.

Built from the accepted plan `docs/plans/chapters/ch5-season5.md`; the card below is the plan's, and where it and `content/missions/chapter5.mjs` differ, the content wins. Built deviations:
- Garibaldi and G’Kar ride as one passenger cargo item (one hold unit), like Vir in 5.3.
- G’Kar’s lines sit in scene text and hails, not scene voices: his registry entry keeps the surrender gate on voices (canon-speakers.json).
- `raid` succeeds by `down` on both `raiders` and `drones` (so no drone is left over the fork); the `flask` node sends a dark ship that is still masked away by `jumpOut`.
- The tell/keep follow-up lines are hails on the way home; the last scene `thanks` at Babylon 5 carries G’Kar’s line, the fork echo and the after-action epilogue.
- Authored battle site `zagrosRaid` (exported, registered in mission-pacing.test.mjs).
- The raid starts the battle score. At 2.5 km or closer a forward lock marks a raider in five seconds. A masked contact takes 7.5 seconds. Teral reports identification on the first successful mark even if the target has taken no damage. An early mark suppresses G’Kar’s later warning.
- v3 (storyboard loop 2026-12-05): the raiders drop in 4 km beyond Green Ninth (they spawned 1.6 km off her and fired on arrival), and a `retarget` sends the Rangers at the warships (they chased one fighter kilometres out). `raid` first contact is now 2-4 s in a White Star closing at 420 m/s, so the card's lower bound is 2 s, not 5.

## 5.2 The Ragged Edge

| Field | Value |
|---|---|
| id | `ch5-ragged-edge` (new; never used in code) |
| chapter | 5 |
| canon | event: raiders flying Centauri colours hit Alliance shipping; Garibaldi goes into Drazi space with G'Kar after a witness and comes back with a Centauri insignia; he has started drinking again · episode: *The Ragged Edge* · year: 2262 |
| kind | campaign |
| offer | **Garibaldi**, Blue Sector (`epsilon/station`, zone `blue`), approach `person`. Gate: `ch5-tragedy` resolved, year 2262, and **not** `ch5-movements` resolved (engine item C3), so saves already past 5.3 never get it out of order |
| directors | Garibaldi (in person, then aboard as a passenger); G'Kar (aboard as a passenger; **register for 2262**); Anla'shok Teral (original, Ranger White Star captain, fleet channel); Drazi freighter master of *Green Ninth* (original); Sheridan (message, the fork) |

**Site.** Zagros (`zagros`), the Drazi colony system, stands in for Drazi space until a Drazi homeworld system exists (see the canon uncertainties).

**Brief.** Fly Garibaldi and G’Kar to Zagros and back. Stop the raid within seven minutes while Green Ninth survives and allied strength stays at 30% or higher.

**Nodes**

| # | Node | Objective | Where | Spawns / notes |
|---|---|---|---|---|
| 1 | `raids` | choice (Continue) | `at epsilon/station` (zone `blue`) | cargo `garibaldi` and `gkar` (passengers) |
| 2 | `zagros` | dock | `zagros` port | — |
| 3 | `witness` | choice (Continue) | `at zagros` port | Garibaldi comes back from the dock bar |
| 4 | `convoy` | travel to the convoy marker 2 km from the Zagros gate, radius 1200 m | `zagros` | `freighter`: 1 × `cargo` "Drazi freighter Green Ninth" friendly, mortal, heavy hull, holding. `rangers`: 2 × `white-star` "Ranger White Star" friendly, **mortal**, crew `veteran`, `defendGroup:'freighter'` |
| 5 | `raid` | **down** groups `raiders` and `drones`; `battle:{allies:['rangers','freighter'],enemies:['raiders','drones','dark']}`; `failWhen: {any:[{groupDestroyed:'freighter'},{battleBelow:{side:'allies',fraction:0.3}}]}`; timeout 420 | `zagros` | `raiders`: 3 × `vorchan` "Centauri raider" hostile, `attackGroup:'freighter'`. `drones`: 3 × `sentri` "Raider wing" hostile. `dark`: 1 × `dark-ship` "Unresolved contact" hostile, **shrouded** (engine item C1), `withdrawAt:0.5` (item C2), stand-off 3 km behind the raiders. Designation on groups `raiders`, `dark` (ch4 item 2). Event `fled` (trigger `departed` group `dark`, item C3): **cripple** `raiders` and `drones` (ch4 item 3, mortal ships: they drift dead and count as disabled). Event `close` (trigger `hull` of `freighter` at 0.5): flag `ch5.convoy` = `close` (set to `clean` in `raid.enter`) |
| 6 | `flask` | choice, **Fork** (aboard, comms) | `zagros` | — |
| 7 | `home` | dock | `epsilon/station` | — |

Fight: the first crewless fight and a tutorial for the finale. Three raiders go for a freighter while two Ranger White Stars defend it. Behind them a contact the scanner can't resolve sends drone wings in, and it takes no damage. If the pilot does nothing, the Rangers grind the raiders down slowly while the drones whittle the freighter, so the freighter is often lost. If the pilot designates the raiders, then holds a long lock on the dark ship to unmask it and hits it hard, the dark ship jumps away and every crewless hull goes dark at once.

**Scenes**

*raids* (Blue Sector)
> Garibaldi's office has one window, three screens of shipping reports and a coffee he isn't drinking. He talks with his back to the door.
> **Garibaldi:** "Alliance freighters are getting jumped in Drazi space. The survivors all say the same thing: Centauri colours. Funny thing about colours. Anybody can paint 'em." He turns. "I've got a witness at Zagros who saw one up close. I need a ride that doesn't look official. You don't look official."
> **G'Kar,** in the doorway with a travel bag: "I am coming as well. The Drazi have been reading my book. Mr. Garibaldi believes this will open doors. I believe it will open a great many mouths."
> If `ch4.mars` = `held`: **Garibaldi:** "You held that paymaster for me at Mars. Lawyers are still chewing on him. I owe you a ride, at least."
> If `ch4.mars` = `payroll`: **Garibaldi:** "Mars says a paymaster walked with your help. I'm not asking. I'm just saying I know."
> [Continue]

*zagros* (on arrival)
> **Zagros traffic (Drazi):** "Alliance civilian. Dock. Do not loiter. Loiterers are suspicious. Suspicious ships are shot."

*witness* (Zagros port)
> The dock's waiting room fills with Drazi as soon as G'Kar walks into it. They hold up copies of his book and argue about who saw him first.
> **G'Kar [signature]:** "Oh, why does the universe hate me?" He signs one anyway.
> Garibaldi comes back from the dock bar an hour later. He has a Centauri brooch in an evidence bag and drink on his breath. He talks a little too carefully.
> **Garibaldi:** "Witness says the raider had Centauri lines, Centauri paint, and nobody on the bridge. Not dead. Nobody." He pockets the bag. "Drazi convoy's leaving with us. Ranger escort. Let's be somewhere else."
> [Continue]

*convoy* (fleet channel)
> **Anla'shok Teral (fleet channel):** "Captain. Garibaldi said you would come. The freighter is Green Ninth; she carries grain and forty crew. We keep her whole. Fly where you are useful."
> **Green Ninth master (original, Drazi):** "Green Ninth carries grain. Grain is not worth shooting. Tell the raiders. Raiders do not listen."

*raid* (fleet channel)
> Three Centauri warships cut across the convoy’s path. Their running lights are on. Their comm channels are empty.
> **Anla'shok Teral:** "Raiders. No answer to hails. Rangers, on the freighter. Captain, mark them for us."
> The contact behind the raiders is optional. Select it within 2.5 km and keep it ahead for 7.5 seconds to see through its mask.
> **G'Kar (passenger):** "Captain, there is something behind them. My people have a word for a shadow that stays when the light moves. I would prefer not to need it today."
> When the dark ship is unmasked: **Teral:** "Contact resolved. That is not a Centauri hull. All ships, fire on the marked contact."
> When it jumps (`fled`): the raiders' running lights go out together, like a single switch. They drift.
> **Garibaldi (passenger):** "Did you see that? Every one of 'em, same second. Somebody just hung up the phone."

**Fork: the flask** (`flask`, aboard, after the fight)
> G'Kar finds you at the hatch while Garibaldi sleeps in the passenger couch.
> **G'Kar:** "Mr. Garibaldi has a friend in his coat, Captain. It has been talking to him since we left Babylon 5. I know that voice. It is not a friend." A pause. "He would never forgive me for telling Sheridan. You, he might."
> Garibaldi, not quite asleep, holds out a credit chit without opening his eyes. **Garibaldi:** "Three hundred extra. Call it a fuel surcharge. And whatever the Narn's selling, don't buy it."

| Option | Card | Consequence |
|---|---|---|
| ◇ Tell President Sheridan, as G'Kar asks | 0 cr · ◇ · John Sheridan remembers | Sheridan already half knows. Now he knows for certain |
| ◆ Take Garibaldi's extra 300 cr and keep his secret | +300 cr · ◆ | Garibaldi owes you a silence. He pays his debts, eventually |

The camps here are a hard case. Both men in the scene are in the Vorlons' camp (Garibaldi and Sheridan), so the camp rule can't mark the ◆ side. The ◆ option serves the pilot's purse, not Garibaldi's camp agenda, so it is marked `none` (order against ambition), and it remembers no canon contact. A positive remember for Garibaldi would be a Vorlon-camp signal on an ambition choice. Neither choice decides anything canonical: in the series, Garibaldi's drinking comes out in *Movements of Fire and Shadow* and costs him his post either way.

**Patron-camps entries:** `ch5-ragged-edge/flask/tell` serves `sheridan` (vorlon); `/flask/keep` none.

*tell* (message, on the way home)
> **Sheridan (message):** "I know, Captain. I've known for a while. I've been waiting for him to come to me himself." A pause. "Thanks for not making me wait alone."

*keep* (aboard)
> **Garibaldi:** "Thanks. I mean it." He doesn't open his eyes. "I've got it handled."

*home* (Babylon 5)
> **G'Kar:** "Thank you for the passage, Captain. I am told I am to write another book. I shall leave out the part with the Drazi."

**After action.** Green Ninth made it through. Garibaldi brings Sheridan evidence of crewless warships whether or not the pilot identified their controller. The log records who knows about the flask.

Only `lost` reports the deaths of Green Ninth’s crew. `scattered` reports the screen breaking while the freighter still transmits. `late` reports a turnback at the seven-minute deadline. None pays the success fee.

**Rewards.** 1000 cr, plus the fork's credits. Drazi reputation +3, Minbari +1. Gear: none (KISS). **Flags.**
- `ch5.flask` = `told`|`kept` → 5.3 `raids` (Garibaldi's line), 5.4 `muster` and the coda's `departures` and `pageYear`.
- `ch5.convoy` = `clean`, `close`, `lost`, `late` or `scattered` → 5.4 earned support (on `clean`, Green Ninth's Drazi escort flies with you).

```json experience
{"missionId": "ch5-ragged-edge", "nodes": {"raids": {"playerJob": "dialogue", "maxSeconds": 90}, "zagros": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 420, "threatOwner": "none"}, "witness": {"playerJob": "dialogue", "maxSeconds": 90}, "convoy": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "maxSeconds": 240, "threatOwner": "none"}, "raid": {"knownGap": "The legacy aimer lost 2/2 focused runs. The skilled pilot designated three contacts and won 2/2 in a Ranger White Star. Recheck full routes when the legacy pilot can prioritize designations.", "playerJob": "destroy", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [ 2, 30 ], "maxDeadAirSeconds": 20, "maxSeconds": 360, "threatOwner": "shared"}, "flask": {"playerJob": "choice", "maxSeconds": 60}, "home": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 420, "threatOwner": "none"}, "thanks": {"playerJob": "dialogue", "maxSeconds": 90}, "late": {"playerJob": "dialogue", "maxSeconds": 90}, "scattered": {"playerJob": "dialogue", "maxSeconds": 90}, "lost": {"playerJob": "dialogue", "maxSeconds": 90}}}
```

```json threads
{
  "missionId": "ch5-ragged-edge",
  "memorableMoment": "You hold a scan lock on a smear that bullets pass through until it resolves into a ship nobody has logged; it jumps, and three Centauri raiders go dark in the same second.",
  "plants": [
    {"flag": "ch5.flask", "meaning": "told Sheridan about Garibaldi's drinking, or took his extra 300 cr and kept it", "payoff": "5.3 raids (Garibaldi), 5.4 muster, coda departures and pageYear"},
    {"flag": "ch5.convoy", "meaning": "Green Ninth came through clean or only just", "payoff": "5.4 earned support: Green Ninth's Drazi escort"}
  ],
  "payoffs": [
    {"flag": "ch4.mars", "from": "ch4-endgame", "how": "Garibaldi at raids: the Mars paymaster"}
  ],
  "secret": null
}
```
