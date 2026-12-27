# After the campaign · Sleeping in Light (`sleeping-in-light`)

| Field | Design |
|---|---|
| Mission | `sleeping-in-light`, kind `arc`, chapter 5, in its own file `content/missions/last-light.mjs` |
| Canon | event: the closing of Babylon 5 · episode: *Sleeping in Light* · year: 2281 |
| Opens | Once 5.4 (`ch5-fall`) is resolved, however long ago. From the Journal only |
| Contact | Zack Allan, on the station until it closes |
| Apart | Flown in a private copy of the world. The campaign year, credits and flags do not move |

**What the series shows that day, and we keep:** Rangers carry messages by hand. Sheridan stops at the nearly empty station on his own, while it is already being shut down, and can't stay. He flies a small, personal version of a White Star; it is found at Coriana, sealed, with nobody aboard. Zack is in uniform and limps. The station costs too much, trade goes around it, and it is called a hazard to navigation. Ivanova, Vir, Zack, Garibaldi, Delenn and Franklin leave by shuttle between two rows of ships. A maintenance worker turns the lights out. The station comes apart section by section.

**Invented here:** the second round of cards, sent by Ivanova after Sheridan is gone; the captain's place in the row; Zack asking for running lights, and the row answering; every spoken line; the captain's own guests and what each did in nineteen years. The way the station is taken down is also ours: the series shows it going level by level and section by section, and no source we found says how the charges run. In the series the ships leave first; here the rows stay until the last section has parted, so the player sees it from their place, and then turn for home.

**The captain changes nothing canon.** They are never on the shuttle, were not at the dinner on Minbar, and are told only what Zack knows.

## Player fantasy

Somebody kept a place for you. You go, you take it, and you do one small thing at the right moment.

## Beat sheet

| Node | What the pilot does and hears | Threat, failure and timing |
|---|---|---|
| `summons` | A Ranger hands over a card from Ivanova | None |
| `dock` | Zack meets them in an empty bay, and asks one favour | None |
| `row` | Undocks and flies between two rows of ships to the open place. Each guest speaks once, as the pilot passes | None |
| `shuttle` | Holds position while the last shuttle goes by. Zack explains the spaces; Ivanova gives one order, and a shot of 7 s shows her shuttle between the rows with the station behind it | None. 32 s. From here to the end a marker stands on the pilot’s place, and the panel says when they drift off it; nothing depends on it |
| `lamp` | Presses one button: running lights on. It waits for the pilot | None |
| `answer` | The row answers, ship by ship, nearest first | None. 14 s |
| `dark` | The windows go out along the station and it stops turning. After a moment of silence, charges run round each cut and along the hull, and the sections part one by one; one heavy charge ends it. In the quiet Delenn says thank you, and the rows turn for home, a few at a time. The pilot has nothing to do: the HUD is gone and the view holds the station | None. 77 s |

## Who is in the rows

| Ship | There when | Otherwise |
|---|---|---|
| Quiet Ash, Iona Vale | `ch1.ionaFate` is `free` | an empty place |
| Tomas Rusk's tug | `ch1.ruskHidden` is true | an empty place |
| Clinic ship | `ch2.clinicOpen` is true | an empty place |
| Kel'Rosh's ore barge | `ch4.colony` is `warned`, `relayed`, `drill` or `listed` (then he speaks of the bunks, not of a warning) | an empty place |
| Green Ninth | `ch5.convoy` is `clean` or `close` | an empty place |
| Survey boat Second Reading, the Ranger's White Star, an Earth destroyer, a Narn cruiser, a Drazi Sun-hawk, a Centauri warship | always | |

## Music

The dock is silent but for the room. The row is `calm`. On the lamp the Babylon 5 call plays once, slowly, and its last note thins out with the windows (`signal`). The stillness is silent. `farewell` begins on the first charge and peaks on the last one. The record closes with `coda`.

## Forks and rewards

No fork and no pay. The campaign record (spec 11.17) opens at the berth afterwards, with three pages about 2281: Coriana VI (reads `ch4.coriana`), Babylon 5 (`ch5.forward`) and the pilot's own log (`ch5.forward` and pull). A pilot who has not flown it can read them there instead.

## Experience

```json experience
{
  "missionId": "sleeping-in-light",
  "nodes": {
    "summons": {"playerJob": "dialogue"},
    "dock": {"playerJob": "dialogue"},
    "row": {"playerJob": "travel", "withoutPlayer": "any", "withPlayer": "success", "firstContactSeconds": null, "threatOwner": "none", "maxSeconds": 180},
    "shuttle": {"playerJob": "other", "withPlayer": "success", "firstContactSeconds": null, "threatOwner": "none", "maxSeconds": 90},
    "lamp": {"playerJob": "dialogue"},
    "answer": {"playerJob": "other", "withPlayer": "success", "threatOwner": "none", "maxSeconds": 30},
    "dark": {"playerJob": "other", "withPlayer": "success", "threatOwner": "none", "maxSeconds": 90}
  }
}
```

## Threads

```json threads
{
  "missionId": "sleeping-in-light",
  "memorableMoment": "You switch on your running lights, and the line answers, ship by ship.",
  "plants": [],
  "payoffs": [
    {"flag": "ch1.ionaFate", "from": "ch1-mind-war", "how": "Iona Vale is in the row, or her place is empty"},
    {"flag": "ch1.ruskHidden", "from": "ch1-chrysalis", "how": "Tomas Rusk is in the row, or his place is empty"},
    {"flag": "ch2.clinicOpen", "from": "ch2-twilight", "how": "the clinic ship is in the row, or its place is empty"},
    {"flag": "ch4.colony", "from": "ch4-apotheosis", "how": "Kel'Rosh's barge is in the row, or its place is empty"},
    {"flag": "ch5.convoy", "from": "ch5-ragged-edge", "how": "Green Ninth is in the row, or her place is empty"}
  ],
  "secret": null
}
```
