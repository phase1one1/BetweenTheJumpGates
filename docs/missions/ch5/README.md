# Chapter 5 · 2262 · The Wheel of Fire

Design cards for the three Chapter 5 story missions and one side story, copied from `docs/plans/chapters/ch5.md` and `side-stories.md` S8 when they were built (2026-12-03, version 1 each, `content/missions/chapter5.mjs`). Each card starts with **Build notes** (where the build differs from the design and why), then the card. Its `json experience` block is checked by the storyboard tool and its `json threads` block lists plants and payoffs; both blocks list the nodes the build added.

## Arc

How the series ended. The year turns when the captain takes 5.1: the Interstellar Alliance is founded on Babylon 5, Lochley commands the station, and Byron's telepaths hold Brown Sector while Bester waits in the docking bay (*A Tragedy of Telepaths*). Crewless Centauri warships raid Alliance freight; the captain runs one down, finds the thing wired into its controls, and brings Vir Cotto home through a Drazi blockade while the night side of Centauri Prime burns (*Movements of Fire and Shadow*, *The Fall of Centauri Prime*). Then the old crew leave one by one, and the captain flies beside the White Star that takes Sheridan and Delenn to Minbar, reads Delenn's slate of every name they touched at the dock desk where they started, makes the last choice, and the epilogue runs to 2281 (*Objects in Motion*, *Objects at Rest*, *Sleeping in Light*, narration only).

## Mission order and how the player reaches each one

| # | Mission | Offered by | Where | Gate |
|---|---|---|---|---|
| 5.1 | [`ch5-tragedy`](ch5-tragedy.md) | Mara Venn, in person (Lochley's lead; Lochley speaks once the year has turned) | Babylon 5 Red Sector dock desk | chapter 4's finale resolved (merge: `ch4-into-the-fire`; 3.3 in the build branch), 2261-2262 |
| side | [`side-remembrance`](side-remembrance.md) | Leth Oran, in person | the Zócalo | year 2262 |
| 5.2 | [`ch5-ragged-edge`](ch5-ragged-edge.md) (new 2026-12-05) | Garibaldi, in person | Babylon 5 Blue Sector | 5.1 resolved, 5.3 not resolved, 2262 |
| 5.3 | [`ch5-movements`](ch5-movements.md) | Garibaldi, in person | Babylon 5 Blue Sector | 5.2 resolved, 2262 |
| 5.4 | [`ch5-fall`](ch5-fall.md) (new 2026-12-05, chapter and campaign finale, with the coda) | Sheridan, in person | Babylon 5 Blue Sector | 5.3 resolved, 2262 |
| retired | [`ch5-objects-at-rest`](ch5-objects-at-rest.md) | (never offered; stored runs finish) | | its nodes are 5.4's coda |

**Re-plan on Season 5 (2026-12-05, `docs/plans/chapters/ch5-season5.md`).** The table above is current; the arc and intensity notes below describe the 2026-12-03 build. 5.2 *The Ragged Edge* adds the first crewless convoy fight and the shrouded dark ship; 5.4 *The Fall of Centauri Prime* is the finale battle over the burning planet, Londo's crowning, then the old *Objects at Rest* coda.

## Intensity curve

| Mission | Level | Why |
|---|---|---|
| 5.1 | quiet delivery, then (◇) a **pursued run** | Two crates into Brown Sector; hiding the runaway brings two Corps Starfuries after you to the gate, three minutes on the clock. |
| side | delivery, light **combat** | Two grave-goods thieves at Mokafa. |
| 5.2 | **combat**, then spectacle | A courier and its crewless escort, disable before it jumps; then a hold at the blockade while the planet is bombarded. |
| 5.3 | no combat | A formation flight with a voice every 16 s, then the ledger, the fork and the frames. |

## Engine features used

Contract items 1 (timed events: the Corps launch, the blockade and escort voices), 2 (`groupDeparted`: the courier), 5 (`bodyStrike` `bombard` at Centauri Prime), 7 (passenger cargo `vir`, `varo-family`, as plain mission cargo). Existing features otherwise. One engine line: `rangerQualified` accepts 5.3's "Who I am".
