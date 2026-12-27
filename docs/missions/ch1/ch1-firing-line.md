# 1.1 · Midnight on the Firing Line (`ch1-firing-line`)

| | |
|---|---|
| Canon event | The Narn raid on Ragesh III; raiders with Narn-supplied weapons hit traders near Babylon 5 (*Midnight on the Firing Line*, S1) |
| Year, place | 2258; Babylon 5 (Epsilon) and New Harbor |
| Contact | Mara Venn, Red Sector dock coordinator (`epsilon/station`, zone red, approach `person`) |
| Directors | Ivanova (C&C), Garibaldi (flies with you, invulnerable), Londo Mollari in person |
| Kind, version | campaign, `version: 21` |

## Player fantasy
You are the one honest pilot in Red Sector that people start to notice. The moment to remember: you jump home and find Garibaldi's Starfury already turning in on two raiders, and he tells you which one is yours.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `charter` | Continue ("I'll carry it") | Mara and a picture of the split governor (the part itself is at New Harbor); Ragesh III burning on the news feed | small job, big world | none | — | 30-60 s |
| `governor` | Undock, jump to New Harbor, dock with the governor | Ivanova clears you, harried by Ragesh politics | easy first flight, learning to jump | none | losing the cargo (ship destroyed) | 1-3 min |
| `report` | **Fork A**: true report or the company's | Gwen in a splint: "Read it. Then sign what you read." | a quiet test of character | none | — | 30-90 s |
| `trader` | Undock at New Harbor, jump home; escort Kettle Lamp from beside the gate, out round the far traffic beacon, to the station approach (15.9 km at her own 200 m/s, 80 s). One raider stays on her. The other turns after 14 s and runs the other way: chase him, or stay | Fork A answers at undock; Ivanova; Garibaldi as you close, when the raider runs, and when he is stopped or gone; Kettle Lamp past the beacon | a choice made by flying | 1 Standard Salt Jackal on Kettle Lamp (**player**); 1 green runner who never fires | Kettle Lamp lost or late (7 min) | 2-4 min |
| `log` | **Fork B**: weapons log to Garibaldi or sell it to Londo | Garibaldi: "Narn issue"; Londo at the bar, delighted; Garibaldi on the raider you stopped, if you stopped him; Mara's voice line per Fork A (Ostrand vouched for you at once; or she asked you to look, and you signed theirs) | the first fork with canon weight | none | — | 30-90 s |
| `lost` / `traderLost` | Continue | Mara's silence / Garibaldi files his own report | regret | none | — | 30 s |

## Forks

| Fork | Option | Mark | Why | Sets | Pays off |
|---|---|---|---|---|---|
| A `report` | `truth` File the true report | ◇ | the honest record; no canon camp | `ch1.report=true`; civilian +4; Mara +, Marek Ostrand + | `log` voice; *Holding the Pier* (dockers); 3.1 (Gwen at the clinic); 5.3 ledger |
| | `company` Sign for 200 cr | ◆ | own interest | `ch1.report='company'`; +200 cr; civilian −3; Gwen − | same readers |
| | `casting` Blame the casting, not the crew (needs the word `casting-fault`, Dina Holt at Vega) | ◇ | still the honest record; the detour buys both the claim and the bonus | `ch1.report=true`, `ch1.reportCasting=true`; +60 cr; civilian +4; Mara +, Marek Ostrand + | as `truth`; Pike and Dina Holt greet the pilot with it |
| B `log` | `garibaldi` Give Garibaldi the log | ◇ | Sinclair's investigation (Vorlon camp, Garibaldi 2258-2260) | `ch1.raiderLog='garibaldi'`; Earth +8, Centauri −3 (Londo watches you do it); Garibaldi + | *Elder* (no G'Kar jab); 5.3 |
| | `londo` Sell it to Londo for 120 cr | ◆ | Centauri expansion (Londo, Shadow camp 2258-2260) | `ch1.raiderLog='londo'`; +120 cr; Centauri +8, Narn −3 (G’Kar hears); Londo + | *Elder* G'Kar voice; 5.3 |
| | `receipt` Give Garibaldi the log and the bond receipt (needs the word `sealed-crates`, Oren Pike at New Harbor) | ◇ | Sinclair’s investigation (Vorlon camp) | `ch1.raiderLog='garibaldi'`, `ch1.bondReceipt=true`; +80 cr; Earth +8, Centauri −3; Garibaldi + | as `garibaldi`; Sera Imani’s greeting |

Both forks pass the canon-camp rule and the audit's proposed camp lists. The captain does not decide Ragesh: "your log is one page in it."

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 150 + 200 (A ◆) + 120 (B ◆) | Blue Sector access; standing per fork; pull +2 per fork to the chosen side; remembers per fork |
| Failure (governor lost or trader lost) | 0 (+200 if Fork A ◆ was taken before the trader was lost) | Blue Sector access still opens; Fork A pull +1 to each side |

## Experience

```json experience
{
  "missionId": "ch1-firing-line",
  "nodes": {
    "charter": {"playerJob": "dialogue", "maxSeconds": 60},
    "governor": {"playerJob": "deliver", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 180, "threatOwner": "none"},
    "report": {"playerJob": "choice", "maxSeconds": 90},
    "trader": {"playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [20, 120], "maxDeadAirSeconds": 90, "maxSeconds": 300, "threatOwner": "shared"},
    "log": {"playerJob": "choice", "maxSeconds": 90},
    "lost": {"playerJob": "dialogue", "maxSeconds": 60},
    "traderLost": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

The player must reach the station approach alongside Kettle Lamp. Both raiders may survive. Kettle Lamp and Garibaldi return to Babylon 5.

`trader` node time starts at the New Harbor berth, so first contact includes the undock and the jump home.

## Intent vs current build

Storyboard of v6 (2026-12-02, 4 paths): no-fire loses Kettle Lamp (disabled at about 64 s, lowest 16%); the solo pilot brings her in at 94% after about 69 s, with first contact at 30.6 s, 2 s after entering Epsilon. Before (v5): no-fire lost her at 41 s and the solo pilot lost her at 54 s (14%), because the raiders opened fire before the player arrived.

1. **Fixed (v6): the fight starts with the player.** `escortGraceSeconds: 4` on `lane-jackals` (they hold until the wing reaches Kettle Lamp, then 4 s), and Kettle Lamp's `route.speed` 52 → 34, and later 32. Whether she gets home when the player never fires is left to the owner’s playtest (2026-12-19): the card expects either result, and her speed stays 32. **Changed 2026-12-19 (v12, escort speed review):** she flies at her hull’s own 200 m/s over 15.9 km, round a waypoint at the far traffic beacon, and the two raiders wait 4.6 km down her way, 0.9 km off it. One is standard and one green (they were veteran and standard): at 200 m/s she leaves a pilot who stops to dogfight behind, and with the old pair a fighting pilot nearly always lost her. **The escort needs the pilot (owner 2026-12-19).** The long way round gives two raiders time to stop her, so she is lost if the pilot never fires (`packages/sim/escort-needs-pilot.test.mjs`).
2. **Fixed (v6): the words match the geometry.** The raiders wait on her approach, ahead of her, and the node text, Ivanova and Garibaldi now say so. Garibaldi's trigger is 1,200 m, so he speaks as you close, not at the gate.
3. **Fixed (v6): Fork A answers back in flight** at undock in New Harbor (Gwen, or the shift supervisor). Fork B ends the mission; it answers back in *What an elder owes* (G'Kar) and later chapters.
4. **New (v6): the secret.** A dark freighter, the *Low Ember*, sits invulnerable 1.5 km off the New Harbor lane. Flying within 600 m fires a sensor hail and sets `secret.ch1.lowEmber`; Garibaldi mentions it in `log`. It has no objective, and the bot never goes near it.
5. The storyboard's "Garibaldi inside sensor range" flag is a tool artefact (he only softens: 0 kills, 0 disables; proposal 14c). The 30 s of dead air is the jump home (proposal 14b).
6. `governor` and `log` are not flown (no fight). The debrief claims are guaranteed by the escort's success.

```json threads
{
  "missionId": "ch1-firing-line",
  "memorableMoment": "You jump home to find Kettle Lamp waiting, two raiders on her approach, and Garibaldi's Starfury turning in: he'll rough them up, putting them down is on you.",
  "plants": [
    {
      "flag": "ch1.report",
      "meaning": "true: you filed the honest report on the loader governor; company: you signed the company version for 200 cr",
      "payoff": "in-mission trader undock hail and log voice (Mara); ch3-severed-dreams and side-pier voices"
    },
    {
      "flag": "ch1.raiderLog",
      "meaning": "garibaldi: the Narn weapons log went to Sinclair's file; londo: you sold it to Londo",
      "payoff": "side-elder rite (G'Kar voice); planned 5.3 ledger"
    },
    {
      "flag": "secret.ch1.lowEmber",
      "meaning": "you found the missing freighter Low Ember drifting off the New Harbor lane, scored by the raiders' guns",
      "payoff": "in-mission log voice (Garibaldi); planned ch2-3: who emptied her and where her recorder went"
    }
  ],
  "payoffs": [],
  "secret": {
    "flag": "secret.ch1.lowEmber",
    "how": "in trader, fly within 600 m of the dark freighter Low Ember, 1.5 km off the New Harbor lane at (1500, -150, 1900), before jumping home"
  }
}
```

## Decisions for the owner

- **D1 (recommended):** add `escortGraceSeconds` to the `lane-jackals` spawn, so the raiders hold until the wing reaches Kettle Lamp. This is an existing content field, so no engine work.
- **D2 (recommended):** decided 2026-12-19: the owner judges this fight in play, and `threatOwner` is `shared`. The same day the owner asked that every escort need the pilot, so `withoutPlayer` is now `failure` (it was `any`). Do not change her speed to pass a check. (v12 raised it to her hull’s own by the owner’s speed rule, not for a check.)
- **D3:** rewrite Garibaldi's two lines to match what support does (he softens; the kills are yours), and let Ivanova place the raiders between Kettle Lamp and the station. This is a writing task for Opus.
