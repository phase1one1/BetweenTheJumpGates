# Sample design card (test fixture, not a real mission card)

Some prose before the block.

```json experience
{
  "missionId": "ch1-firing-line",
  "nodes": {
    "trader": {
      "playerJob": "escort",
      "withoutPlayer": "failure",
      "withPlayer": "success",
      "firstContactSeconds": [0, 60],
      "maxDeadAirSeconds": 30,
      "maxSeconds": 420,
      "threatOwner": "player"
    },
    "elsewhere": {
      "withPlayer": "success"
    }
  }
}
```

Prose after the block.
