# Chapter 5 · 2262 · The Wheel of Fire

Design cards for the three Chapter 5 story missions and one side story, copied from `docs/plans/chapters/ch5.md` and `side-stories.md` S8 when they were built (2026-12-03, version 1 each, `content/missions/chapter5.mjs`). Each card starts with **Build notes** (where the build differs from the design and why), then the card. Its `json experience` block is checked by the storyboard tool and its `json threads` block lists plants and payoffs; both blocks list the nodes the build added.

## Arc

How the series ended. The year turns when the captain takes 5.1: the Interstellar Alliance is founded on Babylon 5, Lochley commands the station, and Byron's telepaths hold Brown Sector while Bester waits in the docking bay (*A Tragedy of Telepaths*). Crewless Centauri warships raid Alliance freight; the captain runs one down, finds the thing wired into its controls, and brings Vir Cotto home through a Drazi blockade while the night side of Centauri Prime burns (*Movements of Fire and Shadow*, *The Fall of Centauri Prime*). Then the old crew leave one by one, and the captain flies beside the White Star that takes Sheridan and Delenn to Minbar, reads Delenn's slate of every name they touched at the dock desk where they started, makes the last choice, and the epilogue runs to 2281 (*Objects in Motion*, *Objects at Rest*, *Sleeping in Light*, narration only).

## Mission order and how the player reaches each one

| # | Mission | Offered by | Where | Gate |
|---|---|---|---|---|
| 5.0 | [`ch5-cheap-seats`](ch5-cheap-seats.md) (new 2026-12-25) | Mara Venn, in person | Babylon 5 Red Sector dock desk | chapter 4's finale resolved, 2261 only; it turns the year |
| 5.1 | [`ch5-tragedy`](ch5-tragedy.md) | Mara Venn, in person (Lochley's lead; Lochley speaks once the year has turned) | Babylon 5 Red Sector dock desk | chapter 4's finale resolved (merge: `ch4-into-the-fire`; 3.3 in the build branch), and 5.0 resolved or the year already 2262 |
| side | [`side-remembrance`](side-remembrance.md) | Leth Oran, in person | the Zócalo | year 2262 |
| 5.2 | [`ch5-veil`](ch5-veil.md) | Vir Cotto, in person | Babylon 5 Blue Sector | 5.1 resolved, neither 5.3 nor 5.5 resolved, 2262 |
| 5.3 | [`ch5-ragged-edge`](ch5-ragged-edge.md) | Garibaldi, in person | Babylon 5 Blue Sector | 5.2 resolved, 5.5 not resolved, 2262 |
| 5.4 | [`ch5-no-answer`](ch5-no-answer.md) | Zack Allan, in person | Babylon 5 Blue Sector | 5.3 resolved, 5.5 not resolved, 2262 |
| between | [`side-cradles`](side-cradles.md) | Jora Bellan, in the bar | Capella | the case `it-isnt-them` solved, 5.3 resolved, 5.5 not resolved, 2262; nothing requires it |
| 5.5 | [`ch5-movements`](ch5-movements.md) | Garibaldi, in person | Babylon 5 Blue Sector | 5.4 resolved, 2262 |
| 5.6 | [`ch5-fall`](ch5-fall.md) (new 2026-12-05, chapter and campaign finale, with the coda) | Sheridan, in person | Babylon 5 Blue Sector | 5.5 resolved, 2262 |
| in 5.6's coda | [`side-tuesday`](side-tuesday.md) | G'Kar, in person | the Zócalo | Londo is Emperor (5.6's battle is over), 5.6 not resolved, 2262; nothing requires it |
| retired | [`ch5-objects-at-rest`](ch5-objects-at-rest.md) | (never offered; stored runs finish) | | its nodes are 5.6's coda |

Resolved means ended, also by failure or by giving up. Each main mission gives one new fact and opens on what the last one left open: 5.1 closes Brown Sector; 5.2 asks who flies the dark warships; 5.3 shows that nobody does; 5.4 is the Alliance blaming the Centauri, and the war; 5.5 finds the proof; 5.6 ends it.

**Saves from before this order.** A save that resolved 5.3 without 5.2 goes on to 5.4 and is not sent back. A run of 5.5 that is already under way carries on, and a save that has resolved 5.5 goes on to 5.6.

**Re-plan on Season 5 (2026-12-05, `docs/plans/chapters/ch5-season5.md`).** The table above is current; the arc note above it describes the 2026-12-03 build. 5.3 *The Ragged Edge* adds the first crewless convoy fight and the shrouded dark ship; 5.6 *The Fall of Centauri Prime* is the finale battle over the burning planet, Londo's crowning, then the old *Objects at Rest* coda.

## Intensity curve

| Mission | Level | Why |
|---|---|---|
| 5.1 | quiet delivery, then (◇) a **pursued run** | Two crates into Brown Sector; hiding the runaway brings two Corps Starfuries after you to the gate, three minutes on the clock. |
| side | delivery, light **combat** | Two grave-goods thieves at Mokafa. |
| 5.2 | **stealth**, then a run | A night landing at the palace, then 25 seconds beneath a silent battleship while search lights pass along her, and a run for the gate; about a minute in all, and no shot is fired. |
| 5.3 | a still watch, then **combat** | A lamp on a pier that nobody answers; then crewless warships and a masked dark ship on a Drazi freighter. |
| 5.4 | **standoff**, then combat | Stand between two sets of guns at a gate until the shooting starts anyway, then save White Star Five. |
| 5.5, 5.6 | see their own cards | |

## Engine features used

Contract items 1 (timed events: the Corps launch, the blockade and escort voices), 2 (`groupDeparted`: the courier), 5 (`bodyStrike` `bombard` at Centauri Prime), 7 (passenger cargo `vir`, `varo-family`, as plain mission cargo). Existing features otherwise. One engine line: `rangerQualified` accepts 5.3's "Who I am".
