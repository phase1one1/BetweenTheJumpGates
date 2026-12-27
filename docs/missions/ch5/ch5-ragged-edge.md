# ch5-ragged-edge

The script is `docs/plans/scripts/ch5-ragged-edge.md`; the content is `content/missions/ch5-ragged-edge.mjs`, and where they differ the content wins.

## 5.3 The Ragged Edge

| Field | Value |
|---|---|
| id, version | `ch5-ragged-edge`, 19 |
| chapter, kind | 5, campaign |
| canon | *The Ragged Edge*, 2262: raiders in Centauri warships hit Alliance shipping; Garibaldi goes into Drazi space for the one pilot who saw them, sleeps through the signal, and comes back with a button from a Centauri uniform; he has started drinking again |
| offer | Garibaldi, Blue Sector (`epsilon/station`), in person. Needs `ch5-veil` resolved, year 2262, and `ch5-movements` not resolved |
| directors | Garibaldi and G’Kar (aboard, one passenger lot); Tafiq Azir (dock screen); Anla’shok Teral (original, Ranger, fleet channel); Green Ninth’s master (original, Drazi); Zagros traffic; Sheridan (message) |

**What it adds to the story.** 5.2 left a question: who is flying the dark warships? The answer is here, on a dead raider’s bridge: nobody. It is the first time that anybody sees it.

**Player fantasy.** You are the ride home. You sit outside in the dark, watching a lamp call a friend who has fallen asleep, and there is nothing you can do about it but turn around. Then you find out what the dead man was going to say.

**Site.** Zagros, the Drazi colony system. The long pier, its lamp and the hotel windows are fixtures of the Shuttle Head (`content/systems/station-lights.json`). The convoy fight is `zagrosRaid`, 2–9 km past the gate.

## Beat sheet

| Node | The player | Sees and hears | Threat | Can fail by |
|---|---|---|---|---|
| `raids` | Continue | Garibaldi’s office; who flies the dark warships; what became of your log (`ch5.columnLog`, or the caught run by `ch5.veil`); G’Kar with a bag; the Mars line by `ch4.mars` | none | — |
| `zagros` | flies to Zagros and docks | cards, G’Kar’s fruit; lit hotel windows | none | — |
| `witness` | Continue | sixty books; Tafiq explains the lamp; the bottle | none | — |
| `signal` | launches; may wait at a marker beside the port, with the pier ahead | 28 s lamp on; 32 s three flashes (the camera looks at the lamp); 56 s nine uneven ones and 68 s dark (the camera stays until then); G’Kar throughout; 74 s “Take us back” | none | — (runs by itself once a ship is out of the dock) |
| `back` | docks | no music; “There are dead here. Come in.” | none | — |
| `button` | Continue | Garibaldi beaten; the button; the log’s line by `ch5.veil` | none | — |
| `convoy` | flies to Green Ninth | Teral; the master | none | — |
| `raid` | marks raiders, unmasks and hurts the dark ship | three silent Vorchans that arrive one at a time from ahead, one side and the other, their Sentris, an unresolved contact; at 50 % it leaves and every hull goes dark | raiders, shared with two White Stars | freighter lost, allies under 30 %, 420 s |
| `look` | flies within 200 m of a dead raider | lit panels, wrapped seats, nobody. A pilot who does not look hears it from Teral after 60 s | none | — |
| `home` | flies home | G’Kar at Coriana, Garibaldi at Ross 128 | none | — |
| `flask` | the fork | G’Kar at the hatch; the credit chit | none | — |
| `thanks` | Continue | the button named; Sheridan or Garibaldi by the fork | none | — |

`look` is played after every win that leaves at least one raider in one piece; a dark ship nobody drove off leaves as it begins. With no hull left the raid leads straight `home` and Teral reports the empty wrecks there.

The fight teaches the finale: mark a warship for the Rangers, hold a longer lock on the masked contact to unmask it, hurt it until it withdraws, and the crewless hulls die with it. An idle pilot loses the freighter.

## Forks

| Node | Option | Mark | Sets | Worth |
|---|---|---|---|---|
| `flask` | Tell President Sheridan, as G’Kar asks | ◇ | `ch5.flask` = `told`; Rangers +8; Sheridan remembers | 240 + a White Star that holds the door in 5.5 (150) = 390 cr |
| `flask` | Take Garibaldi’s 500 cr and keep his secret | ◆ | `ch5.flask` = `kept`; +500 cr | 500 − Rangers −3 in 5.5 (90) = 410 cr |

Both men are in the Vorlons’ camp, so no camp marks the ◆ side: it is order against ambition, and it remembers no canon contact. Neither answer decides anything canonical: Garibaldi’s drinking comes out in 5.5 either way.

## Rewards

1,000 cr on success, Drazi +3, Minbari +1, and the fork. No gear. `scattered`, `late` and `lost` pay nothing; only `lost` reports the deaths of Green Ninth’s crew.

Flags: `ch5.flask` (`told` or `kept`) is read by 5.5, 5.6 and the coda; `ch5.convoy` (`clean`, `close`, `scattered`, `late`, `lost`) by 5.6.

## Experience

```json experience
{"missionId":"ch5-ragged-edge","nodes":{"raids":{"playerJob":"dialogue","maxSeconds":90},"zagros":{"playerJob":"travel","withoutPlayer":"success","withPlayer":"success","firstContactSeconds":null,"maxDeadAirSeconds":90,"maxSeconds":420,"threatOwner":"none"},"witness":{"playerJob":"dialogue","maxSeconds":90},"signal":{"playerJob":"other","withoutPlayer":"success","withPlayer":"success","firstContactSeconds":null,"maxDeadAirSeconds":20,"minSeconds":80,"maxSeconds":110,"threatOwner":"none"},"back":{"playerJob":"travel","withoutPlayer":"success","withPlayer":"success","firstContactSeconds":null,"maxDeadAirSeconds":60,"maxSeconds":150,"threatOwner":"none"},"button":{"playerJob":"dialogue","maxSeconds":90},"convoy":{"playerJob":"travel","withoutPlayer":"success","withPlayer":"success","firstContactSeconds":null,"maxDeadAirSeconds":60,"maxSeconds":240,"threatOwner":"none"},"raid":{"knownGap":"The legacy aimer lost 2/2 focused runs. The skilled pilot designated three contacts and won 2/2 in a Ranger White Star. Recheck full routes when the legacy pilot can prioritize designations.","playerJob":"destroy","withoutPlayer":"failure","withPlayer":"success","firstContactSeconds":[2,30],"maxDeadAirSeconds":20,"maxSeconds":360,"threatOwner":"shared"},"look":{"playerJob":"scan","withPlayer":"success","maxDeadAirSeconds":60,"maxSeconds":90,"threatOwner":"none"},"home":{"playerJob":"travel","maxDeadAirSeconds":90,"maxSeconds":420,"threatOwner":"none"},"flask":{"playerJob":"choice","maxSeconds":60},"thanks":{"playerJob":"dialogue","maxSeconds":90},"late":{"playerJob":"dialogue","maxSeconds":90},"scattered":{"playerJob":"dialogue","maxSeconds":90},"lost":{"playerJob":"dialogue","maxSeconds":90}}}
```

## Intent vs current build

- The empty bridge is told by Garibaldi’s line as the ship comes close; the hull has no modelled interior.
- G’Kar’s lines sit in scene text and hails: his registry entry keeps the surrender gate on scene voices.
- The storyboard’s solo bot does not hold the look at the drifting raider, so it hears Teral after 60 s (57 s of dead air). `mission-ragged-edge.test.mjs` covers the look itself.
- A quick win ends the raid before the lines at 26, 45, 80 and 115 s.
- The 5.5 half of the fork (the White Star, the Rangers’ −3) is built with 5.5.

## Threads

```json threads
{
  "missionId": "ch5-ragged-edge",
  "memorableMoment": "A lamp on a pier signals three times, and then goes on and on until it goes out, and nobody comes down the stairs. An hour later three warships go dark in the same second, and there is wrapping on the seats.",
  "plants": [
    {
      "flag": "ch5.flask",
      "meaning": "told Sheridan about Garibaldi’s drinking, or took his 500 cr and kept it",
      "payoff": "5.5 (the White Star that holds the door, or the Rangers’ −3), 5.6 muster, coda departures and pageYear"
    },
    {
      "flag": "ch5.convoy",
      "meaning": "how Green Ninth came through: clean, close, scattered, late or lost",
      "payoff": "5.6 earned support: Green Ninth’s Drazi escort"
    }
  ],
  "payoffs": [
    {
      "flag": "ch4.mars",
      "from": "ch4-endgame",
      "how": "Garibaldi at raids: the Mars paymaster"
    },
    {
      "flag": "ch5.veil",
      "from": "ch5-veil",
      "how": "the log knows the palace guard’s button"
    },
    {
      "flag": "ch5.columnLog",
      "from": "ch5-veil",
      "how": "Garibaldi’s office at raids: the log Delenn showed him, or the log that was sold"
    }
  ],
  "secret": null
}
```
