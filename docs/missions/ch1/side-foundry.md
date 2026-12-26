# A foundry with an empty bin (`side-foundry`)

| | |
|---|---|
| Canon event | Epsilon III shakes and its instruments report things they should not, during the Great Machine crisis (*A Voice in the Wilderness*, S1) |
| Year, place | 2258 (no upper year limit); Weather Station Kilo, Epsilon III surface; Vega vein |
| Contact | Oren Pell, Kilo foundry foreman (`epsilon/surface`, Kilo mess, approach `bar`) |
| Directors | none (originals: Oren Pell, Nessa Boyd) |
| Kind, version | arc (side story), `version: 13`; gate: 1.1 resolved |

## Player fantasy
You are a working spacer who can dig what a crew needs out of a rock. The moment to remember: the mess shakes, coffee walks across the table, and the ore you brought is the only thing in the room that isn't moving.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `bin` | Continue ("I'll fill it") | Oren bangs a cracked bearing on an empty bin; the ground has shaken all week | honest work | none | — | 30-60 s |
| `mine` | Mine two units of tungsten concentrate at the Spur vein (2 jumps); buying is a costly fallback, also from Kilo's own stores, whose price is more than Oren may spend; dock at Kilo | at undock, C&C to Kilo: another tremor, reading from deeper than anything down there should be | a calm, self-directed errand | none | 30 min pass, docked time included | 6-15 min |
| `price` | **Fork**: posted rate to Oren, or sell to the broker | Another quake; Nessa Boyd at the receiving bay; a broker’s 180 cr premium | small temptation | none | — | 30-90 s |
| `lapsed` | Continue | Oren found ore elsewhere and remembers that he had to | mild failure | none | — | 30 s |

## Forks

| Option | Mark | Why | Sets | Pays off |
|---|---|---|---|---|
| `posted` Supply the foundry at the posted rate | ◇ | the rules and the long plan; no canon camp | `side.foundry='posted'`; civilian +4; Oren + | Oren's repeat orders (Kilo supply contracts); 5.3 ledger |
| `shortage` Direct the ore to the broker | ◆ | own interest | `side.foundry='shortage'`; +180 cr; civilian −3; Oren − | same |

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 70 (+80 broker) | civilian +4 (◇) or −3 (◆); pull +2; Oren remembers ±; Kilo supply contracts open (plan 4a) |
| Failure (lapsed) | 0 | no fork was taken, so no pull |

## Experience

```json experience
{
  "missionId": "side-foundry",
  "nodes": {
    "bin": {"playerJob": "dialogue", "maxSeconds": 60},
    "mine": {"playerJob": "deliver", "withoutPlayer": "any", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 240, "maxSeconds": 900, "threatOwner": "none"},
    "price": {"playerJob": "choice", "maxSeconds": 90},
    "lapsed": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

`mine` is a supply objective (mine or buy, then dock), recorded as `deliver`. Long dead air is intended here, so the limit is loose.

```json threads
{
  "missionId": "side-foundry",
  "memorableMoment": "The Kilo mess shakes, coffee walks across the table, and the ore you dug out of the Spur is the only thing in the room that isn't moving.",
  "plants": [
    {"flag": "side.foundry", "meaning": "posted: the ore went to Oren at the posted rate; shortage: it went to the broker and Oren bought it back a day late", "payoff": "planned: Kilo supply contracts on the generated Contracts terminal (plan 4b); 5.3 ledger"}
  ],
  "payoffs": [],
  "secret": null
}
```

## Intent vs current build

1. **Decided (v5): mining is the intended way.** The brief, the `bin` consequence, the stakes and the `mine` text now say so, and that bought ore costs more than the fee (kept at 70 cr). Earlier note: **buying loses money.** `commodities.json` lists tungsten concentrate at roughly 63-79 cr a unit, so buying two costs about 130-160 cr against a 70 cr fee. The brief offers "mine it or buy it" as equal paths. Unless the supply objective also pays for the goods, the ◇ buyer ends the job out of pocket.
2. **Fixed (v5): the canon hint.** C&C's tremor hail at undock on `mine` (no names, nothing spoiled). Earlier note: **the canon tie is thin.** The quakes are the Great Machine waking (*A Voice in the Wilderness*), but no line ties them to anything larger. A single hail on the first quake would land the canon moment without spoiling the episode.
3. **Suspicion: discoverability.** Oren is a `bar` resident at the Kilo mess on the planet surface. Nothing in the main story sends the player there. It is unclear whether the Journal lead names Kilo.
4. **Fixed (v10): the timer text.** The 30 minutes run while the pilot is docked, and the mission now says so.
5. The fork is clean (◇ order against ◆ ambition, no camp). Fixed (v5): Nessa's line now names Oren as the one who buys it back.

## Decisions for the owner

- **D1 (recommended):** make the fee cover the bought ore (raise the fee to about 160 cr, or say plainly that mining is the way). That is a content number, no engine work.
- **D2:** should the first quake carry a canon hint, such as Epsilon flight control mentioning "readings from the planet core that nobody can explain"? Recommended, written by Opus.
- **D3:** the plan says the foundry's orders become generated work. Confirm this card stays a one-time side story that teaches mining.
