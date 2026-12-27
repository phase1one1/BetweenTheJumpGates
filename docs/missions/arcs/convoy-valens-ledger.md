# Cargo for the Front · A ledger for the Valen's Passage office

| Field | Design |
|---|---|
| Mission | `convoy-valens-ledger`, independent arc, source version 19 |
| Setting | From 2259, after `convoy-zagros` resolves. Relief accounts between Mokafa and Valen's Passage. |
| Contact | Renske Vahl, convoy master at Mokafa Station |
| Direction | Vahl hands over the ledger and asks why the books there are so clean. Before 2261 Michael Garibaldi calls on the way, as the ship passes Tau Ceti, with what his own check of the office found. Oswin Teague receives the ledger. |

## Player fantasy

A quiet errand that turns into a question. The books at the other end balance too well, and someone unnamed is paying.

## Beat sheet

| Node | What the pilot does and hears | Threat, failure and timing |
|---|---|---|
| `brief` | At Mokafa, take the sealed ledger from Vahl or leave it for the packet. | Read at the pilot's pace. Leaving it ends the mission. |
| `run` | Fly one jump to Valen's Passage and dock with the ledger aboard. It takes no hold space. | No attackers and no clock. About 105 seconds, 95 of them in the jump. Losing the ledger leads to `lost`. |
| `office` | Teague checks the ledger against a second book. Take the receipt. | Read at the pilot's pace. |
| `home` | Fly back to Mokafa Station and dock. | No attackers and no clock. |
| `answer` | Vahl asks why his books are clean. Tell her about the patron with no name, or keep it. | Read at the pilot's pace. |
| `lost` | Tell Vahl at Mokafa that the ledger is gone. | Acknowledge at the pilot's pace. |

## Forks and rewards

At the office Teague turns the second book round unasked. Vahl's question at Mokafa is the fork: ◇ tells her that a patron with no name pays a third of it and earns two trust; ◆ keeps it from her and earns none. Neither serves a patron's camp. Both pay 180 credits. Losing the ledger pays nothing and costs one trust.

## Experience

```json experience
{
  "missionId": "convoy-valens-ledger",
  "nodes": {
    "brief": {"playerJob": "dialogue"},
    "run": {"playerJob": "deliver", "withPlayer": "success", "maxSeconds": 240, "threatOwner": "none"},
    "office": {"playerJob": "dialogue"},
    "home": {"playerJob": "travel", "withPlayer": "success", "maxSeconds": 240, "threatOwner": "none"},
    "answer": {"playerJob": "choice"},
    "lost": {"playerJob": "dialogue"}
  }
}
```

## Threads

```json threads
{
  "missionId": "convoy-valens-ledger",
  "memorableMoment": "Teague's office is as still as the corridor outside the one embassy door on Babylon 5 that never opens.",
  "plants": [],
  "payoffs": [],
  "secret": null
}
```
