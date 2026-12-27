# 5.2 · The Lady in the Veil (`ch5-veil`)

- **Canon event:** *A Tragedy of Telepaths* (2262). G'Kar, in the palace as Londo's bodyguard, finds his old aide Na'Toth in a cell beneath it, two years forgotten. Cartagia had her chained up, and nobody ever cancelled the order. Londo dresses her as a Centauri lady, plays the drunk and walks her, hand in hand, to a cruiser bound for Babylon 5; he and G'Kar travel on it, and she changes to a Narn transport on the way.
- **The one bend:** here the court only believes that she boarded the cruiser. The Guard counts heads aboard, so she goes to the same Narn transport on the pilot's ship.
- **Why canon holds:** she gets out whatever the pilot does. The pilot's flying decides only whether anybody noticed.
- **Contact:** Vir Cotto, in person, Babylon 5 Blue Sector.
- **Kind and version:** campaign, chapter 5, version 6. Offered when 5.1 is resolved, in 2262, and 5.3 follows it. A save that has already resolved 5.3 or 5.5 is never sent back for it.
- **What it adds to the story:** dark Centauri warships sail at night and turn in the same breath. Who is flying them? Nobody answers here, and no line says that they look empty: 5.3 shows that.
- **Source:** `content/missions/veil.mjs`.

## Player fantasy

You were asked to carry a case of medicine. An hour later you are lying in the dark a hundred metres beneath a battleship, with a woman who has been dead for two years, while search lights go along the hull on both sides of you. The battleship answers nobody.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat | Can fail by | Time |
|---|---|---|---|---|---|---|
| `errand` | takes a small case | Vir, checking his own door twice | fond, harmless | none | no | 30 s |
| `approach` | jumps to Centauri Prime, passes the station, lands on the night side | the palace, lit from inside; dark hulls in the yards beyond | arrival | none | no | 1–2 min |
| `ramp`, `stair` | meets the lady | Londo singing, sober eyes; G'Kar not looking | comedy with a knife in it | none | no | 1 min |
| `column` | gets beneath a battleship | a dark column passing the court as you lift off; two cutters coming; Na'Toth beside you | haste | the cutters, player's own | a finished scan (8 s in the open), or 3 min after lifting off | 5–15 s |
| `beneath` | stays beneath her at 100 m/s | the cutters pass along her hull twice with search lights lit; the Guard hails the battleship and gets no answer | held breath | the cutters; a scan takes 4 s in their light | a finished scan | 25 s |
| `run` | runs for the gate when the column turns, and reaches the transport | seven ships turning in the same breath | cover ripped away | the cutters | a finished scan (20 s on a ship that is running), or 3 min | 15–35 s to the jump |
| `veil` | flies home behind the transport | she takes it off; G'Kar's recording; Vir asking if it was quiet | relief | none | no | 1–2 min |
| `log` | decides who sees the sensor log, at the berth on Babylon 5 | Na'Toth standing very straight; Na'Kesh reading over your shoulder | weight | none | no | 30 s |
| `caught`, `caughtVeil` | flies on, unhunted, then home | Londo on the open channel, roaring; Na'Toth's verdict | shame and laughter | none | no | 2–3 min |
| `gossip` | takes 250 cr from Vir | Vir's link, which won't stop chiming | sheepish | none | no | 30 s |

## How being seen works

1. A cutter within 500 m, with the ship in the open, starts a scan that takes 8 seconds. The other flies at you.
2. At a fifth of the scan the lieutenant asks the lady's name. Later he says that he will have to come aboard.
3. Within 120 m of a battleship and below her, the scan drops to nothing and the cutters go searching. Near her the view drops back and looks up, so her belly fills the top of the picture. The belly has a faint light of its own: green while the pilot is hidden, blue while not.
4. At 4 and at 11 seconds beneath her, the cutters fly the length of her hull, one on each side just below her wing tips, with their search lights lit, 5 seconds each time. The lights travel along her belly, and the nearest one slides past about 14 m from the pilot. A ship outside the cover is scanned twice as fast in the light, and the beams turn on it.
5. After 25 seconds the column turns away wherever the pilot is. A 5-second shot from above and behind shows all seven ships, from a second before the turn. The cutters are then far astern, and need eight seconds to make out which ship to chase. On a ship that is running a scan takes 20 seconds, so traffic at the gate does not decide the mission.
6. A finished scan fails the step, and Londo comes on the channel. She still gets home. The fee and the log don't.

## Forks

| Node | Option | Mark | Why | Sets |
|---|---|---|---|---|
| `log` | Send it to Delenn and tell nobody else | ◇ | the Vorlons' camp, and quiet | `ch5.columnLog` = `delenn`; Ranger standing +8 |
| `log` | Sell it to Na'Kesh | ◆ | money and a grudge; no patron's camp | `ch5.columnLog` = `nakesh`; 300 cr; Narn +8, Centauri −3 |

Both sides are standing with one people; the ◆ side adds 300 cr now and costs a little Centauri standing, the ◇ side has the stronger echo in 5.6 (a White Star in the line).

## Rewards

1,000 cr for each eligible pilot if nobody noticed. 250 cr if the Guard finished a scan. `ch5.veil` = `safe` or `caught`.

## Experience

```json experience
{
  "missionId": "ch5-veil",
  "nodes": {
    "errand": {"playerJob": "dialogue", "maxSeconds": 60},
    "approach": {"playerJob": "deliver", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 240, "threatOwner": "none"},
    "ramp": {"playerJob": "dialogue", "maxSeconds": 60},
    "stair": {"playerJob": "dialogue", "maxSeconds": 60},
    "column": {"playerJob": "other", "withPlayer": "success", "maxDeadAirSeconds": 40, "maxSeconds": 60},
    "beneath": {"playerJob": "other", "withPlayer": "success", "maxDeadAirSeconds": 15, "minSeconds": 20, "maxSeconds": 30},
    "run": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 40, "maxSeconds": 90},
    "across": {"playerJob": "other", "withPlayer": "success", "maxDeadAirSeconds": 15, "maxSeconds": 40},
    "veil": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 240, "threatOwner": "none"},
    "log": {"playerJob": "choice", "maxSeconds": 60},
    "caught": {"playerJob": "travel", "maxDeadAirSeconds": 40, "maxSeconds": 240},
    "caughtAcross": {"playerJob": "other", "maxDeadAirSeconds": 15, "maxSeconds": 40},
    "caughtVeil": {"playerJob": "travel", "maxDeadAirSeconds": 40, "maxSeconds": 240},
    "gossip": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

## Threads

```json threads
{
  "missionId": "ch5-veil",
  "memorableMoment": "You hold station beneath a battleship with its lights out, search lights pass on both sides of you, and the Guard asks the battleship a question that nobody aboard her answers.",
  "plants": [
    {"flag": "ch5.columnLog", "meaning": "who has the sensor log: Delenn, or the Narn captain Na'Kesh", "payoff": "5.3 Garibaldi's office, 5.6 the line"},
    {"flag": "ch5.veil", "meaning": "nobody noticed, or the Guard finished a scan", "payoff": "5.3 Garibaldi's office, 5.6 Londo's thanks, Delenn's slate"}
  ],
  "payoffs": [
    {"flag": "ch1.raiderLog", "from": "ch1-firing-line", "how": "Londo at `ramp` remembers whether you sold Vir the flight recorder"}
  ],
  "secret": null
}
```
