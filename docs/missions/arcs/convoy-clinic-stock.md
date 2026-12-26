# Cargo for the Front · Medicine for the Narn lanes

| Field | Design |
|---|---|
| Mission | `convoy-clinic-stock`, independent arc, source version 14 |
| Setting | From 2258, relief traffic between Mokafa and Narn. The cost of shipping medicine rises as the war spreads. |
| Contact | Renske Vahl, convoy master at Mokafa Station |
| Direction | Vahl places the order. Before 2260, if Narn has yet to surrender, Ambassador G’Kar sends a message by relay when the pilot reaches Narn. The quartermaster counts the supplies in. |

## Player fantasy

The clinic needs bandages now. Buy 4 units of Medical supplies and keep as much of the 260-credit fee as you can. Four cost about 180 credits at Mokafa’s Trading post. Narn’s Trading post sells them too, and a purchase there counts, but four cost more there than the fee. The order takes four hold units on one ship. A new pilot’s ship has room for it.

## Beat sheet

| Node | What the pilot does and hears | Threat, failure and timing |
|---|---|---|
| `load` | Buy 4 Medical supplies, then dock at Narn Relief Anchorage with all of them in one hold. The Operations card counts how many are aboard. Listen for G’Kar’s relay on approach. | The 30-minute clock starts on acceptance and includes shopping and time docked. The player manages cost and delay. No mission attackers spawn. A partial hold leaves the order open. |
| `receipt` | The supplies leave the hold on docking. Return to Vahl at Mokafa Station and hand her the receipt. She pays the 260 credits there. | Delivery stops the clock. Acknowledge at the pilot’s pace. |
| `late` | Return to Vahl and report the delay. Clinics that can afford the war rate have bought elsewhere. The text says that the supplies are the pilot’s to sell. | At 1,800 seconds the order expires. The pilot keeps any undelivered supplies. |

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

The carrier can use existing stock. Delivery takes exactly 4 Medical supplies from a single present pilot. Two pilots with two each cannot pool their holds. An absent pilot’s cargo stays untouched. The mission pauses when no enrolled pilot is online.

The storyboard stages a supply objective, so it cannot establish shopping prices or travel time. `mission-supply-carrier.test.mjs` walks the whole job through the real market and checks what the screens say at each step. Check the inventory rules with `mission-cargo-clear.test.mjs`, the deadline with `mission-failure-endings.test.mjs`, and the new pilot’s hold and the quoted price with `consequences-content.test.mjs`.

## Threads

```json threads
{
  "missionId": "convoy-clinic-stock",
  "memorableMoment": "A clinic runner has the first lid off before the quartermaster finishes signing.",
  "plants": [],
  "payoffs": [
    {"flag": "canon.narnSurrender", "from": "ch2-twilight", "how": "G’Kar’s embassy relay falls silent after the surrender."}
  ],
  "secret": null
}
```
