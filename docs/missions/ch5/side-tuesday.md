# In 5.4's farewells · He Left on Tuesday (`side-tuesday`)

Built 2026-12-24, version 1, from `docs/reviews/season5-plan-draft.md` section 3, no. 4. Content: `content/missions/left-on-tuesday.mjs`.

| Field | Value |
|---|---|
| canon | *Objects in Motion* (5x21), 2262; Lyta's arrest is *The Wheel of Fire* (5x19) |
| offer | **G'Kar**, the Zócalo (`epsilon/station`, zone `red`), in person |
| gate | 5.3 resolved, `canon.londoEmperor` set (5.4's battle is over), 5.4 not resolved, 2262. Optional. It is a `side-` mission, so it is flown while 5.4 is still open |
| job | Fly beside G'Kar's ship from the station to the jumpgate |

## What the pilot does

G'Kar asks at his café table. Lyta arrives in handcuffs. Then one flight, which starts when the captain launches: a Psi Corps ship beside the gate reads the survey ship's engines unless the pilot keeps between them (`standoff`, `guard: target`). The Corps ship carries a name tag, and a shot of 4 s shows it, with its name, when it first speaks.

- **Trusted by the telepaths** (`besideFriends`): four small ships drift in one after another and say nothing, until the Corps ship moves aside.
- **Not trusted** (`besideAlone`): the captain flies alone, the whole way. Lyta knows why.
- Then back to the station, where Zack has been sitting behind the crates.

**Trusted** means: the runaway of 5.1 was hidden, or any earlier telepath was helped, and the runaway wasn't handed to the Corps. **Served the Corps**: the runaway was handed over, or only the Corps was ever helped. Otherwise neither.

No fork, no fight, no way to lose. What the flying decides is whether the Corps can find her again (`side.tuesday` = `clear` or `read`).

Pay: 300 cr and Narn +8, the same on every path.

## Canon, and what is ours

- **The episode's:** the Narn admirer who tries to shoot G'Kar and hits Lise; the survey ship; Lyta under guard, opening the handcuffs herself because they made everyone feel safe; nobody to see her off; Zack behind the crates.
- **Ours:** the captain in the bay; the ship's name, Open Question; the Corps ship Fair Hearing and its reading of engines; the four small ships; Zack talking about it afterwards.
- Lise isn't named, since a newcomer may not know her. Garibaldi's hidden account for the telepaths stays hidden. G'Kar's farewell to Sheridan isn't repeated or quoted.

```json experience
{
  "missionId": "side-tuesday",
  "nodes": {
    "chair": {"playerJob": "dialogue", "maxSeconds": 90},
    "bay": {"playerJob": "dialogue", "maxSeconds": 60},
    "besideFriends": {"playerJob": "other", "withPlayer": "success", "maxDeadAirSeconds": 40, "minSeconds": 60, "maxSeconds": 200},
    "besideAlone": {"playerJob": "other", "withPlayer": "success", "maxDeadAirSeconds": 40, "minSeconds": 60, "maxSeconds": 200},
    "clear": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "maxSeconds": 180, "threatOwner": "none"},
    "back": {"playerJob": "travel", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 60, "maxSeconds": 180, "threatOwner": "none"},
    "crates": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

```json threads
{
  "missionId": "side-tuesday",
  "memorableMoment": "One after another, ships with no names take their places beside her and say nothing, and the Psi Corps moves out of the way of the silence.",
  "plants": [
    {"flag": "side.tuesday", "meaning": "the Corps never read the survey ship's engines, or it did", "payoff": "planned ch5: 5.4 the last week, Delenn's slate"}
  ],
  "payoffs": [
    {"flag": "ch5.sera", "from": "ch5-tragedy", "how": "hidden: the small ships come; corps: you fly alone and Lyta knows why"},
    {"flag": "ch1.ionaRegistered", "from": "ch1-mind-war", "how": "counts towards who trusts you"},
    {"flag": "side.sera", "from": "side-missing", "how": "counts towards who trusts you"},
    {"flag": "side.missing", "from": "side-missing", "how": "counts towards who trusts you"},
    {"flag": "ch3.manifest", "from": "ch3-ship-of-tears", "how": "counts towards who trusts you"},
    {"flag": "ch4.darkness", "from": "ch4-darkness-light", "how": "counts towards who trusts you"}
  ],
  "secret": null
}
```
