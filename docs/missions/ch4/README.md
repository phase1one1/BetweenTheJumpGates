# Chapter 4 · 2261 · No Surrender, No Retreat

Per-mission cards for the Chapter 4 story missions and their side stories, built in `content/missions/chapter4.mjs` (version 1 each, 2026-12-03). Each card is the design card from `docs/plans/chapters/ch4.md` with **Build notes** on top saying where the build differs; its `json experience` block is checked by the storyboard tool and its `json threads` block lists plants and payoffs. Arc notes, engine needs and the coordinator's answers: `docs/plans/chapters/arc-threads-ch4-ch5.md` sections 5-7.

## Arc

The year the ancients stop pretending. The Vorlons burn Ventari, a Narn cooperative world the Shadows touched, while the captain covers the last transports out (*Falling Toward Apotheosis*). Cartagia dies and Narn's occupation goes home in the night while the captain runs the clinic's medicine past the picket (*The Long Night*). At Coriana VI the captain answers the patron in front of the other one, and then Sheridan tells both of them to leave (*Into the Fire*). The Earth civil war follows as two side stories, open until the captain takes the first job of 2262.

## Mission order and how the player reaches each one

| # | Mission | Offered by | Where | Gate |
|---|---|---|---|---|
| 4.1 | [`ch4-apotheosis`](ch4-apotheosis.md) | Sheridan, in person (patron message by compact) | Babylon 5, Command | 3.3 resolved, year 2261 |
| side | [`ch4-long-night`](ch4-long-night.md) | Ha'Rin, bar | Mokafa | 4.1 resolved, Narn not yet free |
| 4.2 | [`ch4-into-the-fire`](ch4-into-the-fire.md) | Ves'Tara, bar | Mokafa | 4.1 resolved |
| 4.3 | [`side-proxima`](side-proxima.md) | Ivanova, in person | Babylon 5, Command | 4.2 resolved, year 2261 |
| side | [`side-yedor-roof`](side-yedor-roof.md) | Shaal, Blue Sector | Minbar | 4.2 resolved, 2261 |
| retired | [`side-endgame`](side-endgame.md) | Tomas Rusk, in person | Babylon 5, Zócalo | 4.3 resolved, year 2261 |

## Forks and camps

| Mission | Fork | ◇ order | ◆ ambition |
|---|---|---|---|
| 4.1 V | `decideV` | silent (Quill, Vorlon camp) | warn (Kel'Rosh) |
| 4.1 S | `decideS` | relay (Kel'Rosh) | jam (Sorel, Shadow camp, +250) |
| 4.1 N | `decideN` | list (Sheridan, Vorlon camp) | paying (Kel'Rosh, +200) |
| Long Night | `registry` | council (G'Kar's freed Narn, Vorlon camp) | fee (Refa's officials, Shadow camp, +300) |
| 4.2 V | `lastOrderV` | stand (Quill, Vorlon camp) | stay (Ves'Tara) |
| 4.2 S | `lastOrderS` | stay (Ivanova, Vorlon camp) | stand (Sorel, Shadow camp) |
| 4.2 N | `lastOrderN` | line (Ivanova, Vorlon camp) | wrecks (Ves'Tara −, +250) |
| Proxima | `surrender` | accept (Sheridan, Vorlon camp) | prize (Okafor −, gear) |
| Endgame (retired) | `testimony` | full (Sheridan, Vorlon camp) | sanitized (Clark, Shadow camp, +200) |
| 4.4 Darkness | `pod` | franklin (telepaths evading the Corps, Vorlon camp) | corps (Bester, Shadow camp, +300) |
| 4.5 Endgame | `paymaster` | hold (Garibaldi, Vorlon camp) | payroll (Nightwatch, Shadow camp, +400) |
| 4.5 Endgame | `testimony` | full (Sheridan, Vorlon camp) | sanitized (Clark, Shadow camp, +200) |

All entries are in `content/consequences/patron-camps.json`.

## Canon flags set

`canon.karDeshDestroyed` (Apotheosis side, by `bodyStrike`), `canon.narnFreed` (Long Night side, `rising` and `seized`; else 4.2, with the departure), `canon.ancientsDeparted` (4.2 Into the Fire, `quiet`), `canon.ivanovaWounded` (4.4 `cover`), `canon.marsFreed` (4.5 `paymaster`), `canon.earthLiberated` and `canon.clarkDead` (4.5 `quiet`), `canon.marcusDied` (4.5 `marcus`, on the closing choice).

## Civil-war re-orientation (2026-12-05)

The main story runs 4.1 [`ch4-apotheosis`](ch4-apotheosis.md) (Sheridan, Command; after 3.3) → 4.2 [`ch4-into-the-fire`](ch4-into-the-fire.md) (Ves'Tara, Mokafa) → 4.3 [`side-proxima`](side-proxima.md) (Ivanova, Command) → 4.4 [`ch4-darkness-light`](ch4-darkness-light.md) (Ivanova, Command) → 4.5 [`ch4-endgame`](ch4-endgame.md) (Delenn, Command; the chapter finale that 5.1 waits for). `ch4-long-night` is an optional side story between 4.1 and 4.2. It and `ch4-apotheosis` close once the ancients have gone. `side-endgame` is retired (never offered, stored runs finish); its hearing fork is 4.4 `testimony` with the same choice ids and flag. Plan: `docs/plans/chapters/ch4-civil-war.md`. The tables above keep the old numbering for the first five cards.
