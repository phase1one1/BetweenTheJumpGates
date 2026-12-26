# Chapter 1 · 2258 · Signs and Portents

Design cards for the five Chapter 1 missions. Each card states the intended play. Its `json experience` block is checked by the storyboard tool. Sources: `content/missions/chapter1.mjs` (read 2026-12-02), `docs/plans/chapters/ch1.md`, plan sections 3-4a and `docs/reviews/fork-pull-audit-20261128.md`. Cards state intent. Gaps marked **Suspicion** come from reading the content and engine, not from measured runs.

## Arc

The captain begins as a nobody in Red Sector and ends the year in the bar where Kosh says "And so it begins." Season 1 runs through the Ragesh raid (*Midnight on the Firing Line*), the Psi Cops' hunt (*Mind War*), Morden's question (*Signs and Portents*) and the night Santiago dies (*Chrysalis*). The captain is never at the centre of these events. They carry small things at the edges: a governor, a ferry, a customs record. Each one asks who they are (◇) or what they want (◆). By the end of the chapter, people on both sides of the coming war have noticed the captain, and the year turns to 2259.

## Mission order and how the player reaches each one

| # | Mission | Offered by | Where | Gate |
|---|---|---|---|---|
| 1.1 | [`ch1-firing-line`](ch1-firing-line.md) | Mara Venn, in person | Babylon 5 Red Sector dock office | first lead of the game |
| 1.2 | [`ch1-mind-war`](ch1-mind-war.md) | Iona Vale walks up | New Harbor Exchange bar (The Tide Table) | 1.1 resolved |
| side | [`side-elder`](side-elder.md) | Kessa Dorn, in person | Cutter Anchorage, Tau Ceti | 1.1 resolved and Blue Sector access (both outcomes of 1.1 grant it) |
| side | [`side-foundry`](side-foundry.md) | Oren Pell walks up | Weather Station Kilo mess (Epsilon III surface) | 1.1 resolved |
| 1.3 | [`ch1-chrysalis`](ch1-chrysalis.md) | Garibaldi, in person | Babylon 5 security office (Red) | 1.2 resolved; Morden waits at the Zócalo bar first |

1.1 ends at Babylon 5, a jump from 1.2's offer at New Harbor. 1.2 ends at Tau Ceti, where Kessa Dorn offers *What an elder owes*, which carries the player back to Babylon 5 for 1.3. *A foundry* sits on Epsilon III and is optional filler between 1.1 and 1.3.

## Intensity curve

| Mission | Level | Why |
|---|---|---|
| 1.1 Firing Line | quiet, then **combat** | A quiet errand teaches jumping and delivery. Then the first fight: two raiders, Garibaldi alongside, a freighter to protect. |
| 1.2 Mind War | tense, then a short **combat** | Bester's call is the pressure. One raider and a short escort, then a calm arrival. |
| side Elder | quiet, with a **tense** approach | A carry with one opportunist the player can fight or outrun. |
| side Foundry | quiet | Mining or trading against a 30-minute clock. A breather. |
| 1.3 Chrysalis | **tense**; emotional peak | A long errand, then Io: nobody can hear the warning, the scan runs against a clock, and Earthforce One is lost in front of you. An unmarked ship, then a way home that Rusk's fork decides: a customs cutter to slip past (Rusk hidden) or a waived scan (Rusk turned in). Then Kosh. |

Intended shape: rising combat in 1.1-1.2, then a stealth finale whose weight comes from canon. **Suspicion:** 1.1 and 1.2 repeat one fight (an escort of a cargo hull at 52 m/s against Salt Jackal raiders, about 40 s long), so the chapter never builds combat intensity. See the 1.2 card.

## Firsts (what the player learns)

| Mission | First time |
|---|---|
| 1.1 | Choice cards and pull; deliver; jump; escort with a canon wingman (support that softens but never kills); arrival scenes; access zone reward |
| 1.2 | Comms fork in flight; psi heat; escort through a gate (ward gate hop); transit and rendezvous; reward that depends on a fork |
| 1.3 | Morden at the bar (the Shadow hook); contraband cargo; a mission lane and a mission sky (Io); a scan that keeps what it has read; the loss of a great ship; smuggle past a scanner (scan ring, pursuit); a page kept in the Journal; a canon witness scene; year turn |
| Elder | Faction licence reward (Narn level 2); a callback to an earlier fork (G'Kar hears about 1.1's log) |
| Foundry | Mining and the supply objective; timed order |

## Objective variety

choice ×21 (scenes, forks and failure close-outs), deliver ×2, escort ×2, dock ×3, travel ×2, smuggle ×1, supply ×1. There is no disable, scan, board or destroy objective in the chapter, which suits a starter Meridian. The weakness is the two near-identical escorts in a row.

## Patron pull budget

Pull per fork: success +2 to the chosen side; failure +1 to each side (`packages/sim/pull.mjs`).

| Mission | Forks | ◇ | ◆ |
|---|---|---|---|
| 1.1 | 2 (report, log) | truth, Garibaldi | company, Vir/Londo |
| 1.2 | 1 (Bester) | refuse Bester | register Iona |
| 1.3 | 3 (Morden, Rusk, record) | duty, *Rusk see card*, whole | want, *Rusk see card*, copy |
| Elder | 1 | Narn custom | sell passage |
| Foundry | 1 | posted rate | broker |

The main story gives at most +12 to one side; with both side stories, +16. The broker threshold is 12 (plan 3.2), so a consistent player qualifies in Chapter 1 alone. The broker still waits for late 2259. ◆ pays more on every paid fork (60, 120, 80 vs 40, 90 in the current marks, 60, 80), which is the intended temptation.

**Camp check.** `content/consequences/patron-camps.json` does not exist yet in this checkout, and no camp test exists. I checked against the audit's proposed lists. Two forks break the canon-camp rule: Morden "duty" (◇) gives Morden a positive remember, and Chrysalis Rusk has the old marks (◇ hands Rusk to Clark's Earthforce on the night of the oath). The owner approved both fixes on 2026-11-28; they are not in the build.

## Open questions for the owner

1. **Apply the approved Chrysalis fixes** (swap the Rusk marks; Morden "duty" remembers −) and create `patron-camps.json` with its test. The coordinator owns that contract. Plan section 4 still shows the old Rusk marks.
2. **Firing Line raiders start before the player arrives** (no `escortGraceSeconds` on the spawn). Recommend adding the existing content field so the fight begins when the wing reaches Kettle Lamp.
3. **Agency in both escorts**: should the ward be lost if the wing never fires? The cards say yes (`withoutPlayer: failure`). Today raider kills are optional and the runs last about 40 s.
4. **1.2 variety**: keep a second escort, or change 1.2's threat (see card)?
5. **Two Jessas** in the chapter (the injured docker in 1.1, Jessa Kade the dispatcher in *Elder*). Done: the dispatcher is Kessa Dorn and the docker is Gwen (contact id `jessa`).
6. **Long quiet flights in 1.3** (Babylon 5 to Tau Ceti and back, two jumps each way, no hails). Recommend one hail on each leg.
