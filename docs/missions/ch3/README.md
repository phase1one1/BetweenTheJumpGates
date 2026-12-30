# Chapter 3 · 2260 · Point of No Return

Design cards for the three Chapter 3 story missions and one side story. Each card states the intended play; its `json experience` block is checked by the storyboard tool and its `json threads` block lists plants and payoffs. Sources: `content/missions/chapter3.mjs` (read 2026-12-02 in worktree `cards-ch23`), `docs/plans/chapters/ch3.md`, `side-stories.md` S6, `decisions.md`, `canon-check.md` rows 19-25, plan section 4, `docs/reviews/fork-pull-audit-20261128.md` and the `docs/status.md` entries on Gorash (3.3 Route S, version 22). Gaps marked **Suspicion** come from reading, not measured runs. One storyboard run on 2026-12-02 covered `ch3-severed-dreams` (4 paths) and `ch3-ship-of-tears` (1 path), saved in this worktree's `.tmp/storyboards-ch23/` (not committed). 3.1's escort works as intended (no-fire loses Open Hand at 14 %, solo saves it at 37 %, the player makes every disable; the Babylon 5 wing makes none). In 3.2 the bot disabled the courier and both escorts by 50 s and then never boarded in 260 s, most likely a bot limit with boarding rather than a content fault. 3.3 and the pier were not run.

## Arc

The year the captain has to stand somewhere. Clark declares martial law, Nightwatch reaches for the station, and Babylon 5 secedes while the captain carries Franklin's patients out from under the guns until Delenn's cruisers arrive (*Severed Dreams*). Bester sits in Garibaldi's chair and asks for a courier's manifest, and the hold of the transport it served turns out to be full of frozen people (*Ship of Tears*). Kosh is killed off screen (*Interludes and Examinations*). Then the war comes out into the open, and the call the captain gets depends on whom they have promised themselves to: the Army of Light's line at the Shadow Dancing battle, Morden's favour at Gorash, or, with no promise made, the battle itself and the boats of a dying Minbari cruiser. Every route ends on the same relay: Sheridan went to Z'ha'dum and did not come back. The year turns to 2261.

## Mission order and how the player reaches each one

| # | Mission | Offered by | Where | Gate |
|---|---|---|---|---|
| side | [`side-pier`](side-pier.md) | Joss Harrow, bar | New Harbor Exchange | 2.3 resolved, 2260-2261 (best before 3.1) |
| side | [`side-quiet-road`](side-quiet-road.md) | Colm Ridley, bar | Procyon | the case `quiet-road` solved (open once 3.1 is resolved), 2260-2261 |
| side | [`side-kiln-street`](side-kiln-street.md) | Ta'Ren, Blue Sector | Narn | `ch2-twilight` resolved, 2260 |
| 3.1 | [`ch3-severed-dreams`](ch3-severed-dreams.md) | Dr. Franklin, in person | Babylon 5 Red Sector clinic | 2.3 resolved, year 2260 |
| 3.2 | [`ch3-ship-of-tears`](ch3-ship-of-tears.md) | Garibaldi (Bester in his chair) | Babylon 5 security office | 3.1 resolved |
| 3.3 | [`ch3-shadow-dancing`](ch3-shadow-dancing.md) | Sheridan, in person | Babylon 5 Blue Sector | 3.2 resolved; branches by compact (V, S, none) |

3.1 is fought entirely in Epsilon. 3.2 runs to Sector 14 (3 jumps) and back. 3.3's V and N routes end at the Sector 83 watch platform (4 jumps out, no flown return); Route S flies to Gorash and back to Babylon 5. The compact scenes stay open through 2260 (see the Chapter 2 compact note).

## Intensity curve

| Mission | Level | Why |
|---|---|---|
| side Pier | quiet, **tense** standoff | A list of names to carry past a cutter’s scan, or a minute of nerves at the pier mouth with a cutter's guns cold. |
| 3.1 Severed Dreams | **combat**, then spectacle | A cutter to disable or destroy at the dock, then three Earthforce Starfuries on a hospital ship with two Babylon 5 Starfuries alongside, then the Minbari arrive. |
| 3.2 Ship of Tears | long haul, **combat** with a disable-and-board | Three Sentris (one the courier), a Narn wing on the escorts, the boarding, the frozen-telepath reveal. |
| 3.3 Shadow Dancing | finale; **combat** on every route | S: a battlecrab and two Standard interceptors (tuned, version 22). N: green Shadow fighters on the *Neshara*, then on her boats or on the pilot at the Shadow wreck. V (v23+): the Shadow line firing on the Army while you join it, then two Shadow scouts after Third Mercy, or a minute holding the line while Third Mercy calls for anyone. |

Intended shape: the chapter's biggest fight is the first open battle with the Shadows. **Suspicion:** that is true only on Route S. On Route V, the route of the most loyal ◇ players, the finale has no hostile ship at all: the Shadow line spawns `hostile:false` and invulnerable, `formation` is a wait beside a disabled hulk, and `breakout` escorts Third Mercy with nothing chasing it. Route N's rescue may be the hardest fight in the game (four veteran Salt Jackals on three slow pods).

## Firsts (what the player learns)

| Mission | First time |
|---|---|
| 3.1 | Disable objective and destroy objective as fork outcomes; a fight under capital ships that never fire; the wait objective; secession canon flag |
| 3.2 | Board objective; an optional scan with a speed limit (transponder recording); a partial-pay failure ending |
| 3.3 | Routes chosen by the compact; a Shadow battlecrab that can be fought; departure choice at the dock; recover objective and carrying a recovered case; the uncovered ship flying its own route (`departs`) |
| Pier | A wait objective as a standoff |

## Objective variety

choice ×34, dock ×9, travel ×8, escort ×5, wait ×4, deliver ×3, scan ×2, disable ×1, destroy ×1, board ×1, recover ×1. The best variety in the campaign so far. The weak spot is Route V (travel, wait or a threatless escort).

## Patron pull budget

| Mission | Forks | ◇ | ◆ |
|---|---|---|---|
| 3.1 | 2 (cutter, lane) | disable (archive kept), hold | destroy (+150), board (gear) |
| 3.2 | 1 (manifest) | *today* Bester; *approved* keep it | *today* keep it; *approved* Bester (+150) |
| 3.3 V | 1 | hold formation | break for Third Mercy |
| 3.3 S | 1 | protect Last Light, codes to Garibaldi | cover Sorel (+400) |
| 3.3 N | 1 | lifepods | salvage (+200) |
| Pier | 1 | petition | hold the pier |

At most +8 from the main story, +2 from the pier. From 2260 the leading side's broker approaches regardless of the threshold.

**Camp check (applied 2026-12-02: 3.2 v13, 3.3 v27).** *Ship of Tears*: "Give it to Bester; keep it in the family" ◆ (Bester +, psi heat −3), "Keep it out of the Corps' hands" ◇ (Nella +, psi heat +4). Route V `broke`: civilian +2, no canon remember. Route N `salvage`: Ivanova −. Checked by hand against the audit's signal rules (the camp test is in another worktree): no ◇ option carries a Shadow signal, no ◆ option a Vorlon signal, and no fork has the same camp signal on every option. 3.1, Route S and the pier pass unchanged.

## Threads in and out

| Flag | Set in | Read in Chapter 3 | Proposed here |
|---|---|---|---|
| `ch1.report` | 1.1 | 3.1 Gwen; Pier | — |
| `ch1.ruskHidden` | 1.3 | 3.1 Rusk | — |
| `ch1.ionaFate` | 1.2 | 3.2 Bester | — |
| `ch1.mordenAnswer` | 1.3 | 3.3 Morden | — |
| `ch1.raiderLog` | 1.1 | — | Garibaldi in 3.2 |
| `ch1.shadowGlimpse` (Ch1 agent) | late 2258 | — | "Same shape" at Gorash (S), Sector 83 (V, N) |
| `ch2.clinicCargo` | 2.3 | — | Franklin in 3.1 |
| `ch2.sanctuaryTender` | 2.3 | — | a tender passenger among G'Kar's people in 3.1 |
| `side.pier` | Pier | 3.1 Vigil voice | make the cutter actually hesitate |
| `side.missing` | 2 side | 3.2 Nella | — |
| `ch3.*` | 3.x | 3.x | ch4/ch5 payoffs (cards) |
| `secret.ch3.blackShipStopped` (proposed) | 3.3 S | — | planned ch4 |

## Build 2026-12-02 (design loop)

Answered by the coordinator's recommended options: items 1, 2, 3, 6 (as a *runner*: an engine feature) and 7 are built; item 4 is built in Chapter 3 (`canon.koshDead` set as 3.3 opens, with Garibaldi's line; Quill introduces herself) but Kosh's broker scenes still need the gate in `chapter2.mjs` (another agent's file); item 5 is still open, because the storyboard bot is killed at `field` by an ambient Shadow scout patrol (`faction-fleet.mjs` `shadow-recon`) before it reaches the rescue.

## Open questions for the owner (as written before the build)

1. **Apply the three approved fork fixes** (*Ship of Tears*, Route V `broke`, Route N `salvage`).
2. **Route V needs a fight.** Recommend: the Shadow line hostile against the Army (`attackGroup:'army'`, both invulnerable: spectacle with stray fire), and two Shadow scouts after Third Mercy on `breakout` (content; storyboard to tune).
3. **Delenn's arrival as "hold until help arrives"** in 3.1: furies keep attacking Open Hand during `minbari`, and the fleet arrives on an encounter event with Delenn's pivot line as its hail (content + writing).
4. **Kosh's death and Neris Quill.** Route V's opening assumes the player knows Quill; Kosh still brokers after his canon death. Recommend `canon.koshDead` on 3.2's close and a Quill compact scene.
5. **Route N's rescue difficulty** (four veteran scavengers) should be checked by the storyboard before anything changes.
6. **Ledger Nine should run.** Today the courier fights the pilot; recommend a route to the Sector 14 gate with `departs`, a timeout and a failure branch, so "run down the courier" is a chase (needs a check that `departs` works on a hostile).
7. **Secret:** approve `secret.ch3.blackShipStopped` (disable the Gorash battlecrab on either Route S branch) and its Chapter 4 payoff.
