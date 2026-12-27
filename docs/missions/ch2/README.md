# Chapter 2 · 2259 · The Coming of Shadows

Design cards for the three Chapter 2 story missions and three side stories, with notes on the compact scenes. Each card states the intended play. Its `json experience` block records what was intended (only `repeats` is read, see `docs/missions/README.md`), and its `json threads` block lists what the mission plants and pays off. Sources: `content/missions/chapter2.mjs` (read 2026-12-02 in worktree `cards-ch23`), `docs/plans/chapters/ch2.md`, `side-stories.md` S3-S5, `compact-scenes.md`, `decisions.md`, `canon-check.md` rows 11-20, plan section 4 and `docs/reviews/fork-pull-audit-20261128.md`. Gaps marked **Suspicion** come from reading the content and engine, not from measured runs. Gaps marked **Measured** come from one storyboard run on 2026-12-02 of `ch2-geometry` (1 path) and `ch2-coming-of-shadows` (4 paths), saved in this worktree's `.tmp/storyboards-ch23/` (not committed): 2.1 is unwinnable (the transport is at 19 % when the player enters Epsilon at 28 s, and lost at 28.4 s), and in 2.2 the player does not matter (no-fire succeeds, Ka'Dar 69 %). The other Chapter 2 missions were not run.

## Arc

The year the war starts. The captain who was noticed in 2258 now gets asked for help by people who expect them to say yes. The technomages leave before the storm (*The Geometry of Shadows*). The Centauri burn Quadrant 14 while their Emperor dines on Babylon 5, and the captain brings Narn families out of a war lane (*The Coming of Shadows*). Then the Narn fleet dies at Gorash 7 to ships nobody can name, Narn surrenders, G'Kar speaks as the guards take his arms, and the captain carries medicine past the occupation (*The Long, Twilight Struggle*). The chapter ends in the garden on the night Kosh leaves his encounter suit (*The Fall of Night*), and the brokers of both sides are now waiting to speak to the captain. Morden asked "what do you want" last year; this year something older starts asking who the captain is.

## Mission order and how the player reaches each one

| # | Mission | Offered by | Where | Gate |
|---|---|---|---|---|
| 2.1 | [`ch2-geometry`](ch2-geometry.md) | Elric, in person | Babylon 5 Red Sector (noodle stall) | 1.3 resolved, year 2259 |
| side | [`side-missing`](side-missing.md) | Nella Orr, bar | Mokafa | 1.3 resolved, 2259+ |
| side | [`side-body`](side-body.md) | Shaal, in person | Babylon 5 Blue Sector | 1.3 resolved, Blue access, 2259+ |
| 2.2 | [`ch2-coming-of-shadows`](ch2-coming-of-shadows.md) | Ta'Ren (G'Kar stops by) | Babylon 5 Blue Sector | 2.1 resolved, Blue access |
| side | [`side-kindness`](side-kindness.md) | Edda Pell, bar | New Harbor Exchange | 2.1 resolved |
| 2.3 | [`ch2-twilight`](ch2-twilight.md) | Mara Venn, in person | Babylon 5 Red Sector dock office | 2.2 resolved; year turns to 2260 on close |
| compact | [compact scenes](compact-scenes.md) | Kosh / Morden, broker approach | Babylon 5 Blue Sector / Zócalo bar | 2.3 resolved and pull 12, or pull lead from 2260 |

2.1 is played whole at Babylon 5 and ends there (Morden at the ramp), next to 2.2's offer in the Blue Sector. 2.2 ends at Tau Ceti, two jumps from home; 2.3 starts back at Babylon 5. *A kindness* is offered at New Harbor. *One missing person* and *A body* open as soon as the chapter does.

## Intensity curve

| Mission | Level | Why |
|---|---|---|
| 2.1 Geometry | **the bait**, a chase, then quiet | The captain flies as the mages' transport and keeps the hunters looking for a minute (or beats all six), runs them down at the gate when the trick ends, and then watches the last mages leave. Sitting still or running off loses it. |
| side Missing | quiet search, optional **combat** | Long travel either way; the ◇ answer (fly her out) ends in a short escort against two green retrievers. Solo 37 s, ferry lowest 91 %; no-fire loses it. |
| side Body | **combat** or quiet | ◇ is an escort against three green retrievers who say what they want; ◆ is a short flight to a frigate. Solo 43 s, tender lowest 73 %; no-fire loses it. |
| 2.2 Coming of Shadows | long haul with a voice in every system, the chapter's biggest **combat** | Eight jumps in legs; an escort against three raiders (one a Narn deserter you may spare) and a second wave off the gate lane, with up to two Narn patrol ships helping. Who boarded changes it: the list brings one more Narn fighter, and Varo's bond pays the first pair of raiders to leave and each road draws one more raider at the gate. No-fire loses it on both roads. ◆ adds a fight with two scavengers at the wreck. |
| side Kindness | quiet, one stalker | A carry with one hostile Sentri, a broker's hireling who knows whether you kept the mages' road; docking is all that counts. |
| 2.3 Twilight | long haul, **tense**, short **combat**, emotional peak | Five jumps out with three voices, G'Kar's surrender lines and the Gorash 7 survivors, a blockade, five jumps home, an 18 s escort in a capital-ship stand-off (solo tender lowest 49-66 %; no-fire loses it at 12.7 s), then the garden. |

Intended shape: the war grows across the year, and 2.3 is both the largest set piece (a G'Quan, a Primus and a Hyperion in the same sky) and the emotional peak. **Build 2026-12-02 (measured by storyboard):** the combat now grows from 2.1 (three ships) to 2.2 (five ships plus the Narn patrols), and every escort needs the player: no-fire loses each one. 2.3's fight is still short (12.7 s no-fire loss to 18.4 s solo save); a second flight was tried and reverted because it made the tender unsavable, so the garden carries the finale. The two finales still spend most of their time in hyperspace (2.2: 8 jumps, 2.3: 10), but every transit system now has a hail.

## Firsts (what the player learns)

| Mission | First time |
|---|---|
| 2.1 | Holding attention (the engine's `lure`): stay in sight, running or fighting; a shown count that climbs while you do it well; a gear reward chosen in a fork (reactor) or a permit (haven) |
| 2.2 | Leg travel across a long route; earned support from a side story (Ves'Tara's tug); split attackers (one on you, two on the ward); the scan objective; a debrief at a port other than the start |
| 2.3 | An occupation customs post with a flank route; a background fleet clash (`fleetEncounter`); a capital-ship stand-off with invulnerable set pieces; the year turn with a canon reveal |
| Missing | Psi heat that moves both ways; three routes to one door |
| Body | Faction licence through a culture story (Minbari level 2) |
| Kindness | A mission offered because of a fork in another mission (Elric's letter) |
| Compacts | The patron broker approach |

## Objective variety

choice ×30, travel ×9, dock ×7, escort ×5, deliver ×2, scan ×1, smuggle ×1. (Counted before 2.1 became a decoy flight on 2026-12-24: it now adds two waits and an intercept, and no escort.) **Four escorts in one chapter** (2.2, 2.3, Missing, Body), after two in Chapter 1, and every one is a slow freighter to a gate lane against Salt Jackals or Sentris. The excitement ideas on each card try to vary the shape of the fight (a scout you must not kill, a deserter you may spare, a jump-in, a stand-off) rather than add missions.

## Patron pull budget

Pull per fork: success +2 to the chosen side; failure +1 to each side.

| Mission | Forks | ◇ | ◆ |
|---|---|---|---|
| 2.1 | 1 (the mages' course) | close the box | sell it to Morden |
| 2.2 | 1 (berths) | Ta'Ren's list | bunks sold to Varo's clients (+90) |
| 2.3 | 1 (crates) | run the blockade for G'Kar's people | declare at the occupation post |
| Missing | 2 | fixer (keep the Corps out), fled | liaison (report her), lawful (let the Corps process her, +40) |
| Body | 1 | rite | claim (+110) |
| Kindness | 1 | family | keep the reactor |

The main story gives at most +8 to one side in Chapter 2 (+20 with Chapter 1); the side stories add up to +8. The compact broker needs 12, so any consistent player meets a broker right after 2.3.

**Camp check (2026-12-02 build).** The approved swaps are applied: 2.3 option A (`declare` ◆ with no Sheridan remember, `run` ◇) and both forks of *One missing person* (the Corps options ◆, helping Sera ◇). Kosh's compact voice now praises `smuggled`, and Morden praises `declared`. Every other Chapter 2 fork was checked against the AGENTS.md canon-camp rule and the audit: 2.1 (selling the course serves Morden ◆), 2.2 (G'Kar and Sheridan ◇ against own interest), *Body* (Delenn's religious caste ◇ against pay) and *Kindness* (no camp) are correct. `patron-camps.json` and its test are not in this worktree, so the check was by hand.

## Threads in and out

| Flag | Set in | Read in Chapter 2 | Proposed here |
|---|---|---|---|
| `ch1.report` | 1.1 | — | Mara in 2.3 `crates` |
| `ch1.raiderLog` | 1.1 | — (only *Elder*) | G'Kar and Vir in 2.2 `war`: Quadrant 14 is the canon fruit of Londo's bargain |
| `ch1.ionaFate` / `ionaRegistered` | 1.2 | Missing | — |
| `ch1.ruskRecord` | 1.3 | Body | — |
| `ch1.mordenAnswer` | 1.3 | compact-shadow | the Vorlon counterpart in 2.3 `fall` |
| `ch1.shadowGlimpse` (Ch1 agent, proposed) | 1.x | — | 2.3 `surrender`: the ships at Gorash 7 were "black, and the wrong shape" |
| `secret.ch1.*` (Ch1 agent, slot) | 1.x | — | slot reserved in 2.3 `fall` voices |
| `secret.ch2.deserterSpared` (proposed) | 2.2 | — | planned ch4 payoff |

## Open questions for the owner

1. **Apply the approved audit fixes** for 2.3 (option A) and *One missing person*, and fix Kosh's compact voice to match. The coordinator owns `patron-camps.json` and its test.
2. **2.1 is unwinnable (measured).** The mages and the scouts spawn in Epsilon while the player is still docked at New Harbor, the same fault the storyboard found in 1.1; the transport is at 19 % when the player arrives and is lost 0.3 s later. Recommend a dock node at Babylon 5 before the escort, plus `escortGraceSeconds` on the attackers (content).
3. **2.1's scout rule is a trap.** The charter fails only when every scout is destroyed, so a player who fights normally kills the third and fails. Recommend splitting the group: two hired guns you may destroy, and one scout you must disable (content).
4. **Combat curve.** 2.2's escort does not need the player (measured: no-fire succeeds with Ka'Dar at 69 %). Recommend a slower Ka'Dar and the deserter as his own ship (2.2 card, ideas 2 and 5), so 2.2 grows past 2.1 instead of shrinking. Also check why the bot could not finish the ◆ wreck scan in 260 s.
5. **Long hauls.** 2.2 is 8 jumps with one hail and 2.3 is 10 with almost none. Recommend one presence hail per transit system (writing only: ISN, Ves'Tara, Ha'Rin, Sheridan).
6. **Secret.** Approve `secret.ch2.deserterSpared` (2.2: disable the Narn deserter instead of killing him) and its planned Chapter 4 payoff.
7. **Kosh after his death.** The Vorlon compact is offered by Kosh until the end of 2260, but Kosh dies mid-2260 (*Interludes and Examinations*, between 3.2 and 3.3). See the Chapter 3 README.
