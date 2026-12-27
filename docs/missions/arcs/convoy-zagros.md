# Cargo for the Front · Preserved food for Zagros

| Field | Design |
|---|---|
| Mission | `convoy-zagros`, independent arc, source version 18 |
| Setting | From 2259, after `convoy-clinic-stock` resolves. Relief traffic through Zagros during the supply crisis. |
| Contact | Renske Vahl, convoy master at Mokafa Station |
| Direction | Vahl gives the departure order. Quiet Margin calls the attack. No canon principal gives orders here. |

## Player fantasy

Stop the lead raider blocking the route and cover both food haulers. The colony can manage on one delivery. Chasing the second raider is optional.

## Beat sheet

| Node | What the pilot does and hears | Threat, failure and timing |
|---|---|---|
| `reach` | Vahl calls as the ship leaves Mokafa: Zagros is short of food, and the two haulers have no guns. On arrival she points them out. Fly to the departure marker in Zagros. Enter within 700 m to signal readiness. | Travel before the escort clock starts. |
| `launch` | Vahl says that the haulers are moving. Quiet Margin reports the incoming raiders. | Both haulers start moving during the one-second handoff. |
| `escort` | Disable or destroy the lead raider and bring at least one hauler through. Vahl says before 2261 that the embassy won't call off the patrols, and in 2261, once 4.4 is over, plays the recording of Ivanova facing the Earthforce warships. | The haulers fly 9.5 km at their own 200 m/s (47 s). Two green Frazi enter when the escort begins, ahead of them on the way. One intercepts the pilot, one pursues the haulers. Reach the 230 m destination zone with an operational hauler and stop the leader within 300 seconds. |
| `delivered` | Log arrival with Vahl at the colony depot. | Read the receipt at the pilot’s pace. No chance attack on the flight home (`quietReturn`). |
| `lost` | Record that the colony missed its delivery. | Acknowledge the loss at the pilot’s pace. |

## Forks and rewards

There is no patron decision. The two acknowledgments follow the actual outcome. Success earns 260 credits and four points of trust with Vahl. Failure costs three trust and pays no fee.

## Experience

```json experience
{
  "missionId": "convoy-zagros",
  "nodes": {
    "reach": {"playerJob": "travel", "withPlayer": "success", "threatOwner": "none"},
    "launch": {"playerJob": "other", "maxSeconds": 5},
    "escort": {"playerJob": "escort", "withPlayer": "success", "withoutPlayer": "failure", "firstContactSeconds": [0, 45], "maxDeadAirSeconds": 45, "maxSeconds": 300, "threatOwner": "player", "knownGap": "The starter Meridian gate start is an existing difficulty gap in mission-combat-autoplay.test.mjs. The revised escort won 1/2 human-model trials from staging and 0/2 from the forced gate start, with 83% hull left on the staging win. The scripted pilot completed the escort in 23.7 seconds. Retest more seeds before drawing a balance conclusion."},
    "delivered": {"playerJob": "dialogue"},
    "lost": {"playerJob": "dialogue"}
  }
}
```

## Intent and implementation

Both haulers share the same route and speed. The handoff stays inside Zagros. Hostile groups spawn in the escort node because leaving the launch node releases any attackers the next scene does not name. A single hauler is enough once the lead raider is down.

## Threads

```json threads
{
  "missionId": "convoy-zagros",
  "memorableMoment": "Quiet Margin refuses to leave Late Tide even though one survivor will satisfy the charter.",
  "plants": [],
  "payoffs": []
}
```
