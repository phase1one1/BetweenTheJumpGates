# Cargo for the Front · Medicine for the Narn lanes

| Field | Design |
|---|---|
| Mission | `convoy-clinic-stock`, independent arc, source version 13 |
| Setting | From 2258, relief traffic between Copper Exchange and Narn. The cost of shipping medicine rises as the war spreads. |
| Contact | Renske Vahl, convoy master at Mokafa Station in Copper Exchange |
| Direction | Vahl places the order. Before 2260, if Narn has yet to surrender, Ambassador G’Kar sends a message by relay when the pilot reaches Narn. The quartermaster counts the crates. |

## Player fantasy

The clinic needs bandages now. Decide where to buy four crates and how much of the 260-credit fee to spend. Leave four hold units free on one ship. A starter shuttle can carry the whole order.

## Beat sheet

| Node | What the pilot does and hears | Threat, failure and timing |
|---|---|---|
| `load` | Bring four crates of Medical supplies together to Narn’s Relief Anchorage. One enrolled pilot must dock there with the full order. Listen for G’Kar’s relay on approach. | The 30-minute clock starts on acceptance and includes shopping and time docked. The player manages cost and delay. No mission attackers spawn. A partial hold leaves the order open. |
| `receipt` | The quartermaster signs while a runner opens the first crate. Return to Vahl at Mokafa and send the receipt. | Delivery stops the clock. Acknowledge at the pilot’s pace. |
| `late` | Return to Vahl and report the delay. Clinics that can afford the war rate have bought elsewhere. | At 1,800 seconds the order expires. The pilot keeps any undelivered supplies. |

## Forks and rewards

There is no patron fork. A timely delivery pays 260 credits and earns four trust with Vahl. Reporting a late order pays nothing and costs one trust. Either resolution allows `convoy-zagros` from 2259.

## Experience

```json experience
{
  "missionId": "convoy-clinic-stock",
  "nodes": {
    "load": {"playerJob": "deliver", "withPlayer": "success", "maxSeconds": 1800, "threatOwner": "none"},
    "receipt": {"playerJob": "dialogue"},
    "late": {"playerJob": "dialogue"}
  }
}
```

## Intent and implementation

The carrier can use existing stock. Delivery consumes exactly four crates from a single present pilot. Two pilots with two crates each cannot pool their holds. An absent pilot’s cargo stays untouched. The mission pauses when no enrolled pilot is online.

The storyboard stages a supply objective, so it cannot establish shopping prices or travel time. Check the inventory and carrier rules with `mission-cargo-clear.test.mjs` and `mission-supply-carrier.test.mjs`, the deadline with `mission-failure-endings.test.mjs`, and the starter hold and prices with `consequences-content.test.mjs`.

## Threads

```json threads
{
  "missionId": "convoy-clinic-stock",
  "memorableMoment": "A clinic runner has the lid off the first crate before the quartermaster finishes signing.",
  "plants": [],
  "payoffs": [
    {"flag": "canon.narnSurrender", "from": "ch2-twilight", "how": "G’Kar’s embassy relay falls silent after the surrender."}
  ],
  "secret": null
}
```
