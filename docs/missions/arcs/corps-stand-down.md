# Two Forms

| Field | Design |
|---|---|
| Mission | `corps-stand-down`, independent arc, source version 14 |
| Setting | From 2258, once 1.2 Mind War has ended (it introduces Bester and the Corps), for a pilot the Psi Corps is pursuing at heat 80 or more. Tamsin Roke comes to Mokafa, because no Earth port lets a hunted pilot dock. |
| Contact | Tamsin Roke, Psi Corps liaison |
| Direction | Roke offers two forms. Psi Cop Halden Veyre speaks from the wing that is hunting the pilot. Alfred Bester adds a word by Corps relay. |

## Player fantasy

Getting out from under a hunt by paperwork. Everybody is polite, and every way out leaves your name on a Corps form.

## Beat sheet

| Node | What the pilot does and hears | Threat, failure and timing |
|---|---|---|
| `terms` | At Roke's desk, take the supervised audit, sign the statement of conduct, or refuse both. | One conversation, read at the pilot's pace. No flying and no hostile. Refusing ends the mission as a failure, and the pursuit goes on; Roke keeps the forms and offers them again. |

There is no fight here on purpose. The danger is the pursuit wing the pilot has been meeting in flight, and this scene is how it ends.

## Forks and rewards

| Option | Pays or costs | What it leaves behind |
|---|---|---|
| `audit` | -150 credits, Corps heat -30 and at least down to 59, Roke's trust +4 | Contact flag `standDownAudit` |
| `statement` | Corps heat -30 and at least down to 59, Roke's trust +2, Civilian standing -3, named on the choice | Contact flag `standDownStatement` |
| `decline` | Nothing | The pursuit order stays in force |

The options carry no pull mark: the pilot buys off a hunt and serves nobody's cause.

## Experience

```json experience
{
  "missionId": "corps-stand-down",
  "nodes": {
    "terms": {"playerJob": "choice"}
  }
}
```

## Threads

```json threads
{
  "missionId": "corps-stand-down",
  "memorableMoment": "Roke turns two forms to face you: nobody wants a confession, they want something they can show.",
  "plants": [
    {"flag": "standDownAudit", "meaning": "the pilot paid for a supervised audit (kept on Roke's contact record)", "payoff": "a later message from Roke in 4.3"},
    {"flag": "standDownStatement", "meaning": "the pilot signed the public statement (kept on Roke's contact record)", "payoff": "a later message from Roke in 4.3"}
  ],
  "payoffs": [],
  "secret": null
}
```
