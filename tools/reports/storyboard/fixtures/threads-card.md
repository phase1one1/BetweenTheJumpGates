# Fixture card for the story-threads test

Design text the parser must ignore.

```json experience
{"missionId": "fx-one", "nodes": {}}
```

```json threads
{
  "missionId": "fx-one",
  "memorableMoment": "The beacon answers in a voice you know.",
  "plants": [
    {"flag": "fx.paid", "meaning": "the pilot paid the fixer", "payoff": "fx-two voice line"},
    {"flag": "fx.later", "meaning": "a debt for later", "payoff": "planned ch4: the fixer calls it in"},
    {"flag": "fx.orphan", "meaning": "nobody reads this yet", "payoff": "none"}
  ],
  "payoffs": [{"flag": "fx.before", "from": "fx-zero", "how": "the clerk remembers"}],
  "secret": {"flag": "secret.fx.wreck", "how": "fly within 600 m of the old wreck"}
}
```
