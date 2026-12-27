# 5.5 · Movements of Fire and Shadow (`ch5-movements`)

- **Canon event:** *Movements of Fire and Shadow* (2262). The Drazi will not send home a single Centauri body. Vir Cotto asks Dr. Franklin and Lyta Alexander to find out why. On the Drazi homeworld they learn that the Centauri warships had no crews: something Shadow-made was steering them. Before anyone can say so, the Regent sends the guard fleet away and switches the defence grid off, and Narn and Drazi fleets open fire on Centauri Prime.
- **What is shown, changed and invented:** section 6 of `docs/plans/scripts/ch5-movements.md`.
- **Why canon holds:** nothing the pilot does changes the war. The palace doors are locked, and the bombardment comes either way. The pilot never fights the Narn cruisers and cannot slow them.
- **Contact:** Vir Cotto, in person, Babylon 5 Blue Sector. He stays on the station.
- **Kind and version:** campaign, chapter 5. Offered when *No Answer* is resolved, in 2262. *No Answer* stays on offer until this mission is resolved, so every save has a way here.
- **Source:** `content/missions/ch5-movements.mjs`, with the yard in `ch5-yard.mjs` and the bombardment in `ch5-burning-sky.mjs`.

## Player fantasy

You find out that three peoples have gone to war with a lot of empty chairs, and you fly as fast as you can to say so. When you get there two fleets are about to burn the city. You can’t stop them, so you get the family ships out, and then you land anyway.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat | Can fail by | Time |
|---|---|---|---|---|---|---|
| `raids` | agrees to fly them | Vir under guard with a list of forty-one ships | pity, a little comedy | none | no | 1 min |
| `passage` | five jumps to Zhabar | Franklin and Lyta in the passenger couch, a line at each system | company | none | no | 2–3 min |
| `denied` | hears a doctor lie | wet hands; Lyta reading him | unease | none | no | 1 min |
| `yard` | flies the length of the yard and stops beside Writ of Ash for 3 s | ten dead warships blowing up one after another, left and right | rush | the row of charges | she goes up with the rest after 75 s | 15–35 s |
| `service` | flies the same row in quiet, instead of `yard`, if the case `it-isnt-them` is solved | the doctor, who is looking for a key | pity | none: the charges wait | no | 30 s |
| `aboard` | shoots down two Drazi demolition cutters (one after `service`) while Franklin and Lyta are inside | the rest of the row going up; “it’s breathing”, then “It felt me” | dread, under fire | a cutter left on her hull for 20 s blows her up | she is destroyed | 30–45 s |
| `hunt` | disables her before the gate | her lights coming on; Drazi guns trying to destroy her | rush | the gate and the Drazi | she leaves, or she breaks up | 40 s in a strong ship |
| `desk`, `deskTold` | runs for the gate | the priority line ringing out, or Zack Allan answering and a White Star at the gate | dread, or relief | the Drazi picket (only if nobody answers) | losing the ship | 1 min |
| `carry` | flies to Vega | what the thing is | chill | none | no | 1–2 min |
| `pod` | decides who gets the proof | Vir on the screen; Varo Senn in a good coat | weight | none | no | 1 min |
| `approach` | flies in past the leaving fleet | seven warships going the other way, and two that stay | wrongness | none | no | 2–3 min |
| `lift` | shoots the Drazi fighters off six family ships | the grid going off; four Narn cruisers and four Sun-Hawks flying in, ending the two who stayed, stopping over the palace and firing straight down | a job, in the middle of something nobody can stop | two flights of three fighters | four family ships are lost (`taken`) | 90–100 s |
| `landing` | lands at the palace, down beside the beams | Na’Kesh calling his fighters back; voices from the city on every channel | grief, and nerve | none: every shot is aimed at the palace quarter, never within 85 m of the pad | losing the ship | 25–60 s |
| `fall`, “The doors are locked” | gives the message to Lieutenant Drusil; decides who gets nineteen seats | two hundred people on the steps | the pit of the mission | none | no | 1 min |
| `liftoff` | flies out under the cruisers with passengers | two Drazi who look and let them go; the approach controller, still at her desk | tenderness | none | no | 1–2 min |
| `settled`, `registry` | sees them off | a liner, and the list or the fee | quiet | none | no | 30 s |

## The chase

1. Writ of Ash runs for the gate at a crew-less ship's steady pace, with two crewless fighters.
2. The pilot must disable her. She stops at 20% of her hull if the pilot's side did most of the damage.
3. Two Drazi Sun-Hawks shoot to destroy (`noQuarter`). If they did most of the damage, she breaks up and the mission fails. The alert says so.
4. A pilot who never fires loses her, one way or the other.
5. She has nine times a Vorchan’s armour and hull (`toughness`), so a strong late ship needs about 40 s.

## The night over the palace

1. The guard fleet leaves. Two battleships stay behind.
2. The fleets jump in behind the pilot 10 s after the marker, fly 3 km past on both sides and end the two (`killableBy: story`, `cripple … fatal`).
3. The cruisers stop about two kilometres above the court, turn their bows down and fire their own guns at the palace and the city round it (`bombard` with `aims`, `nose`, `burn`). “Up” is away from the planet’s centre. With `ch5.columnLog` = `nakesh` they come 4 s sooner and fire on the shipyards for the first 20 s.
4. Six family ships climb out in pairs at 25, 39 and 53 s. The cruisers open fire on the palace at 36 s, in a framed shot, and two flights of three Drazi fighters go after the family ships at 40 and 67 s.
5. The number that gets away is kept in `ch5.families` (3 to 6). Fewer than three is a loss, and an idle pilot saves two.

## Forks

One point of standing is worth 30 cr, a flown help 150 cr and a ship beside you for a short time 75 cr.

| Node | Option | Mark | What the answer does | Worth | Sets |
|---|---|---|---|---|---|
| `pod` | Let Franklin take it to the Alliance inquiry | ◇ | Centauri +8. In 5.6 Lyta shuts a wing of the crewless ships off. | 240 + 150 = **390** | `ch5.pod` = `inquiry` |
| `pod` | Sell it to Varo, to settle in private | ◆ | 330 cr, Centauri −3. In 5.6 a crewed House Senn warship flies beside you. | 330 − 90 + 150 = **390** | `ch5.pod` = `varo` |
| `pod` | Have Varo sign for it himself, as a witness (word `first-to-declare`) | ◇ | As the inquiry, and Varo keeps his name. | **390**, and he remembers | `ch5.pod` = `inquiry`, `ch5.varoWitness` |
| `fall` | Fill your nineteen seats from the steps | ◇ | Civilians +8, Narn +8. Ves'Tara's crew are paid in public. Nineteen strangers fly out with you. | 480 + 75 = **555** | `ch5.restitution` = `public` |
| `fall` | Take Varo's family, for his fee | ◆ | 360 cr, Centauri +4. The crew are paid quietly, and the register is never opened. | 360 + 120 + 75 = **555** | `ch5.restitution` = `family` |

No camp is involved in either fork, so both are marked by order against ambition. The 75 cr on each side of `fall` is a ship beside the pilot at the farewell in 5.6.

Not a card: `ch5.flask` from 5.2 decides the way out of Zhabar. With `told`, Zack Allan answers and a White Star holds the gate, so no picket fights the pilot (one flown help, 150 cr). An unanswered call to Garibaldi's desk (`ch5.flask` = `kept`) costs 3 Ranger standing, and the result screen says why. With neither value the call goes unanswered, there is no White Star and nobody blames the pilot.

A pilot who picked up survivors in *No Answer* (`ch5.gatePods` = `medlab` or `home`) meets Garibaldi in the corridor at `raids`; his line follows `ch5.flask`.

## Rewards

1,000 cr for each eligible pilot and one entry from the prize list (Vir, from the House stores). No fee on a failure.

## Experience

```json experience
{
  "missionId": "ch5-movements",
  "nodes": {
    "raids": {"playerJob": "dialogue", "maxSeconds": 90},
    "passage": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 420, "threatOwner": "none"},
    "denied": {"playerJob": "dialogue", "maxSeconds": 60},
    "yard": {"playerJob": "travel", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 15, "maxSeconds": 80, "threatOwner": "none"},
    "service": {"playerJob": "travel", "withoutPlayer": "any", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 25, "maxSeconds": 120, "threatOwner": "none"},
    "aboard": {"playerJob": "kill", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 40], "maxDeadAirSeconds": 15, "maxSeconds": 120, "threatOwner": "player"},
    "hunt": {"knownGap": "Against the older, lighter Writ of Ash the player model turned on the two escort fighters first and the Drazi broke her up; a pilot who shot at her stopped her. At nine times the hull the solo bot stops her in 35 s and the flown tests in 33 to 40 s (2026-12-25). Difficulty is left to a person’s flight.", "playerJob": "disable", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 40], "maxDeadAirSeconds": 25, "maxSeconds": 200, "threatOwner": "shared"},
    "desk": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 25, "maxSeconds": 180, "threatOwner": "player"},
    "deskTold": {"playerJob": "travel", "withPlayer": "success", "maxDeadAirSeconds": 25, "maxSeconds": 180, "threatOwner": "player"},
    "carry": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 300, "threatOwner": "none"},
    "pod": {"playerJob": "choice", "maxSeconds": 90},
    "approach": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 400, "threatOwner": "none"},
    "lift": {"playerJob": "kill", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [0, 60], "maxDeadAirSeconds": 15, "maxSeconds": 180, "threatOwner": "player"},
    "taken": {"playerJob": "dialogue", "maxSeconds": 45},
    "landing": {"playerJob": "deliver", "withPlayer": "success", "firstContactSeconds": [0, 40], "maxDeadAirSeconds": 40, "maxSeconds": 180, "threatOwner": "shared"},
    "fall": {"playerJob": "choice", "maxSeconds": 90},
    "liftoff": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 300, "threatOwner": "none"},
    "settled": {"playerJob": "dialogue", "maxSeconds": 45},
    "registry": {"playerJob": "dialogue", "maxSeconds": 45},
    "escaped": {"playerJob": "dialogue", "maxSeconds": 45},
    "broken": {"playerJob": "dialogue", "maxSeconds": 45},
    "lostPod": {"playerJob": "dialogue", "maxSeconds": 45},
    "grounded": {"playerJob": "dialogue", "maxSeconds": 45}
  }
}
```

## Threads

```json threads
{
  "missionId": "ch5-movements",
  "memorableMoment": "Four cruisers hang over the palace with their bows down, firing, while you shoot fighters off six ships full of families. Then you land beside the beams with a message that could have mattered, and the doors are locked.",
  "plants": [
    {"flag": "ch5.pod", "meaning": "the proof went to the Alliance inquiry or was sold to Varo", "payoff": "5.6 `line`: the first drone wing is shut off (inquiry) or a crewed House Senn Vorchan joins (varo)"},
    {"flag": "ch5.restitution", "meaning": "the register went public, or Varo's family flew out and it stayed shut", "payoff": "5.6 farewell and ledger"},
    {"flag": "ch5.remnant", "meaning": "a former Shadow-sworn pilot was greeted by the hooded figure", "payoff": "5.6 ledger"},
    {"flag": "ch5.families", "meaning": "how many of the six family ships got away, 3 to 6", "payoff": "the palace steps, Vir’s message at Delta Pavonis, and Vir again on the way to 5.6"}
  ],
  "payoffs": [
    {"flag": "ch5.gatePods", "from": "ch5-no-answer", "how": "Garibaldi in the corridor at `raids`"},
    {"flag": "ch5.flask", "from": "ch5-ragged-edge", "how": "nobody answers the intelligence desk (kept), or Zack Allan does and a White Star holds the gate (told)"},
    {"flag": "ch5.byron", "from": "ch5-tragedy", "how": "Lyta on the way to Zhabar"},
    {"flag": "ch5.sera", "from": "ch5-tragedy", "how": "Lyta on the way to Zhabar"},
    {"flag": "ch5.columnLog", "from": "ch5-veil", "how": "Na'Kesh knows the way to the yards: the fleets come sooner and hit them first"},
    {"flag": "ch5.veil", "from": "ch5-veil", "how": "what Lieutenant Drusil says on the palace steps (safe, caught or never met)"},
    {"flag": "secret.ch1.lowEmber", "from": "ch1-firing-line", "how": "Writ of Ash sends the Low Ember's name"},
    {"flag": "ch1.raiderLog", "from": "ch1-firing-line", "how": "Vir at `raids`"},
    {"flag": "secret.ch4.probeScanned", "from": "ch4-apotheosis", "how": "Lyta: you've seen one of these before"},
    {"flag": "ch2.berths", "from": "ch2-coming-of-shadows", "how": "Varo at `pod`"},
    {"flag": "ch4.longNight", "from": "ch4-long-night", "how": "Vasca at the palace court (fee)"},
    {"flag": "ch4.patronAnswer", "from": "ch4-into-the-fire", "how": "the hooded figure and Sorel's message (former Shadow-sworn pilots)"}
  ],
  "secret": null
}
```
