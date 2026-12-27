# The house and its dependents

| Field | Design |
|---|---|
| Mission | `culture-house`, independent arc, source version 20 |
| Setting | From 2261, after `side-body` resolves. Mokafa Station and the receiving office on Babylon 5. |
| Contact | Varo Senn, Centauri house broker at Mokafa |
| Direction | The house's cook asks whether a creditor gets her children's contracts too. Varo wants to keep the title. Vir Cotto offers by message to witness each person's copy, if the pilot gave Garibaldi the raider log in 1.1. |

## Player fantasy

You decide whose terms the papers carry. A minor house wants its title saved, and the people who work for it want their own names back.

## Beat sheet

| Node | What the pilot does and hears | Threat, failure and timing |
|---|---|---|
| `deeds` | Nothing: this step picks the version of the scene with or without Vir. | Passes at once. |
| `deedsDefault`, `deedsWitness` | At Mokafa, free the workers or set an end date for the debt. | Read at the pilot's pace. |
| `filing` | Carry the deeds to Babylon 5 and dock. | No attackers and no clock. Losing the deeds leads to `lost`. |
| `filed` | In the receiving office at Babylon 5 the clerk stamps the deeds, and the cook's eldest boy asks whether he can tell his mother. | Read at the pilot's pace. |
| `acknowledge` | Back at Mokafa, Varo reads the receipt twice. | Read at the pilot's pace. |
| `lost` | Tell the dependents and the offices that nothing was filed. | Acknowledge at the pilot's pace. |

The flight is a plain delivery on purpose. The mission is the choice at the start and Varo's face at the end.

## Forks and rewards

| Option | Pays | What it leaves behind |
|---|---|---|
| `release` | 280 credits, a favour with civilians | `centauri-dependents` = `released` |
| `bounded` | 280 credits, a favour with the Centauri | `centauri-dependents` = `bounded` |

Both also earn the basic Centauri Prime purchase licence. The options carry no pull mark, because no camp is involved. Losing the deeds pays nothing.

## Experience

```json experience
{
  "missionId": "culture-house",
  "nodes": {
    "deedsDefault": {"playerJob": "choice"},
    "deedsWitness": {"playerJob": "choice"},
    "filing": {"playerJob": "deliver", "withPlayer": "success", "maxSeconds": 360, "threatOwner": "none"},
    "filed": {"playerJob": "dialogue"},
    "acknowledge": {"playerJob": "dialogue"},
    "lost": {"playerJob": "dialogue"}
  }
}
```

## Threads

```json threads
{
  "missionId": "culture-house",
  "memorableMoment": "Varo reads the filing receipt twice, as if it might say something kinder the second time.",
  "plants": [
    {"flag": "centauri-dependents", "meaning": "released: the workers choose their own employer; bounded: their debt has an end date", "payoff": "Varo Senn's line in chapter 5"},
    {"flag": "centauri-deeds-filed", "meaning": "whether the deeds reached the receiving office", "payoff": "Varo Senn's line in chapter 5"}
  ],
  "payoffs": [
    {"flag": "ch1.raiderLog", "from": "ch1-firing-line", "how": "Vir offers to witness the copies when the log went to Garibaldi"}
  ],
  "secret": null
}
```
