# Chapter 1 proposals (2026-12-02)

Sources: the five design cards in this folder, the storyboards in `.tmp/storyboards-ch1/` (run 2026-12-02 on main `2180dc8`), `content/missions/chapter1.mjs`, `docs/plans/chapters/ch1.md`, `docs/reviews/fork-pull-audit-20261128.md`, and the engine fields in `packages/sim/mission-graph.mjs`. Nothing has been changed yet. Every number quoted below comes from a storyboard; predictions are estimates from the damage rates those runs measured, and each one needs a storyboard re-run (about 40 s per mission) to confirm.

## Summary

- Chapter 1 reads well on paper. The canon beats are in place, every fork pairs order (◇) with ambition (◆), and the Kosh bar scene is a strong finale. In play, the fights do not do what the cards want.
- **1.1's first fight can't be won.** Kettle Lamp has already lost 66% of her hull when the player jumps in at 28 s. A good pilot still loses her at 54 s, in both runs.
- **1.2's fight doesn't need the player.** One raider can't hurt the ferry enough, so it reaches the gate at 50% even if the player never fires. The fight is also smaller than 1.1's, so combat shrinks across the chapter when it should grow.
- **Chrysalis still has the old fork marks.** Handing Rusk to Clark's Earthforce counts as ◇, and telling Morden "to do my job" makes him like you. The fix was approved on 2026-11-28 but never applied, and the camp test that would have caught it doesn't exist.
- **Fix these first:** (1) make 1.1's raiders hold fire until the player arrives and slow Kettle Lamp; (2) apply the approved Chrysalis fork fixes; (3) give 1.2 a second raider that arrives partway through, so the ferry needs the player.

## Proposals

Ranked by how much each one changes play. Size: **content** means editing numbers or fields in the mission file, **writing** means new or changed lines, **engine** means code.

| # | Mission and node | Problem (what the player sees) | Evidence | Change | Predicted effect | Size | Owner decision? |
|---|---|---|---|---|---|---|---|
| 1 | 1.1 Firing Line, `trader` | The player jumps in to find Kettle Lamp already badly damaged, and loses her within half a minute however well they fly. The first fight of the game is unwinnable. | Kettle Lamp is at 34% when the player enters Epsilon at 28 s. The raiders spawn 1,424 m from her, inside their 1,440 m guns, and fire from second 0 with no hold. Solo: she is disabled at 54 s (lowest 14%). No-fire: disabled at 41 s. FAIL `withPlayer`, 2 of 2 runs. | Make the raiders hold fire until the player reaches Kettle Lamp, then wait 4 more seconds. Slow her down so that a player who doesn't fight still loses her. Set `escortGraceSeconds: 4` on the `lane-jackals` spawn, and `route.speed` 52 → 34 on the `kettle` spawn. Holding fire alone isn't enough: unopposed, the two raiders do about 5 hull a second, so at 52 m/s she would arrive at about 35% even if the player never fires. | No-fire: Kettle Lamp is at 100% when the player arrives, and is disabled about 45-55 s after the raiders open up. Solo: she arrives above 50%, with the node about 90 s long. First contact stays at about 30 s. | content | no (card D1 and D2 already recommend it; the speed is tuning) |
| 2 | 1.3 Chrysalis, `question` and `rusk` | A player who keeps choosing ◇ hands Rusk to Clark's Earthforce on the night of the oath, and wins Morden's favour by refusing him. Both pull the wrong patron. | Read in the content: `turnover` is `pull:'order'`, `hide` is `pull:'ambition'`, and `duty` uses `remember('canon_morden')`, which defaults to +. The fork audit's rows for 1.3 say to swap them. Approved by the owner on 2026-11-28. | Apply the approved fix: `turnover` becomes `pull:'ambition'`, `hide` becomes `pull:'order'`, and `duty` becomes `remember('canon_morden','-')`. Rewrite `hide`'s consequence around Garibaldi's witness (lines below). **Also move the 90 cr from `hide` to `turnover`** (the Earthforce post pays a witness bounty), so the ◆ option still pays more, as every other fork in the chapter does. Bump `version` and update the plan's section 4 row. | The ◇ player gets the Vorlon-side outcome they chose, and the Shadow broker's count is honest. ◆ still pays more. | content + writing | yes (moving the money) |
| 3 | 1.2 Mind War, `depart` | The raider is driven off in 15 s, and the ferry then cruises to the gate. A player who never fires still gets the ferry through. The fight is smaller than 1.1's, so the chapter's combat shrinks. | No-fire: success, ferry lowest 50% (2 of 2 runs, FAIL `withoutPlayer` and `threatOwner`). Solo: raider disabled at 15-20 s, ferry never hit (100%). One raider does about 2-3 hull a second against a 215-hull ferry on a 34 s run. | Add a second raider partway through, coming in ahead of the ferry from the lane side. The player then has to choose which one to stop, with no wingman. Add an entry to `events` on `depart`: `after: 12`, trigger `{kind:'proximity', group:'quiet-ash', distance:2500}`, with a `spawn` effect for group `beacon-raider` (1 `salt-jackal`, `hostile:true`, `attackGroup:'quiet-ash'`, no hold). Place it 1,500-3,000 m from the gate (the pacing test enforces this) and about 1,200 m ahead of the ferry. Add a `hail` (line below). Also set the `quiet-ash` `route.speed` 52 → 40. | No-fire: the ferry is disabled at about 45-55 s, or reaches the gate below 15% and is lost while held there. Solo: two disables, ferry above 50%, node about 60-70 s. 1.2 becomes the chapter's biggest fight. | content + writing | yes (card D2: second raider, or another shape) |
| 4 | 1.1 Firing Line, `trader` | The briefing and hails describe a chase that isn't there, and an order the player can't follow. Three hails arrive in the same 5 seconds. | The raiders spawn ahead of Kettle Lamp, on her route to the station (z 1100 against her start at z 2450), not on her tail. Kettle Lamp's, Ivanova's and Garibaldi's hails all fire at 30-35 s, because Garibaldi's 2,200 m trigger is already met at the gate (raiders 1,540 m from the player's start). Garibaldi made no kills or disables in any run. | Change the words, not the geometry: the pacing test keeps hostiles 1,500-3,000 m from the gate, so they can't spawn behind her. Rewrite `trader.text` and the `ivanova` and `garibaldi` hails (lines below). Set the `garibaldi` hail's `trigger.distance` from 2200 to 1200, so he speaks as the player closes on the raiders. | Ivanova speaks on arrival; Garibaldi speaks about 5-10 s later, as the fight starts. The words match what the player sees: raiders waiting on the approach, Garibaldi softening them, the kills left to the player. | writing (one number) | no (card D3) |
| 5 | 1.3 Chrysalis, `fetch` and `blackout` | Leaving Tau Ceti with the record feels like any errand. The blackout, the chapter's best mood, is first heard only back in Epsilon after the jump. | `blackout`: the first hail comes at 50-55 s, when the player enters Epsilon; 54 s of dead air before it, of which 52 s is the jump itself. The flight control and Lantern hails fire in the same 5-second bucket. `fetch` was completed by teleport, so it wasn't measured; it has no hails at all. | Add one presence hail at each departure. On `fetch`, an Epsilon hail as the player undocks (systemId `epsilon`). On `blackout`, a Tau Ceti hail as the player undocks (systemId `wayfarer`), so the night goes dark before the jump. Lines below. Set the `waiting-freighter` hail's `trigger.distance` from 1800 to 700, so Lantern speaks as the player passes her at the beacon rather than over flight control. | `blackout`: a hail in the first 5 s. Lantern speaks about 10-15 s after flight control. The jump is the only quiet stretch. | writing | no (card D2) |
| 6 | 1.2 Mind War, `corps` and `depart` | Talia, the station's commercial telepath, reads out sensor bearings in New Harbor. Three hails arrive together at undock, then nothing for 25 s. A solo player is called both "Lead" and "Wing". The choice made a minute earlier is never felt in flight. | At 0-5 s, the ferry, Talia and Iona hails all fire (Iona's 1,600 m trigger is met almost at once). The `ferry-hit` line says "Lead, drive that raider off. Wing, stay with us". The fork label "Refuse Bester and take Iona's charter" implies the other option drops the charter, but both fly Iona. | Rewrite the `talia` hail as New Harbor traffic control, and give Talia a line about Iona. Move Iona's quip into a new `events` entry with trigger `{kind:'disabled', group:'lane-raiders'}`, so it rewards stopping the raider. Make the `ferry-hit` line work for one pilot. Add one flag-gated presence hail per fork option (`when: {flag:'ch1.ionaRegistered', equals:true}` for Bester, `false` for Iona). Relabel `unregistered` "Refuse Bester; fly her unregistered". Lines below. | One hail at undock, the fork's voice at about 5-10 s, Iona's quip when the raider goes down, and the gate call. The fork is heard in flight. | writing | no (card D3) |
| 7 | All forks | Nothing stops a wrong fork mark from coming back: the camp check in AGENTS.md points to a file that doesn't exist. | `content/consequences/patron-camps.json` is missing, and so is its content test (checked by the coordinator and by the card author). | The coordinator creates `patron-camps.json` (Shadow-camp and Vorlon-camp actors by year, from the audit's lists) and the content test that checks every fork's ◇/◆ against the canon actor it serves. | Proposal 2's mistake can't come back, in Chapter 1 or later. | content + test (coordinator contract) | yes (confirm the 2026-11-28 approval) |
| 8 | side Elder, `home` | The ◆ passengers and the ◇ custom are never felt in flight. Undocking at Tau Ceti is silent. | A single hail, at 50-55 s on entering Epsilon. Dead air is 54 s, 52 of it the jump. Contact comes at 54.4 s, in the same second as the warning hail. | Add a presence hail at Tau Ceti for each choice (`when` on `side.elder`). Add a proximity hail when the `opportunist` is within 1,200 m, for the passage choice only: a worker asks whether the ship is after them. Lines below. | Fork ◆ has a voice in the cockpit. A hail at undock and another as the opportunist closes. | writing | no (card D2) |
| 9 | side Foundry, `mine` | A player who buys the ore, which the brief offers as an equal choice, ends the job out of pocket. | Card: tungsten concentrate costs about 63-79 cr a unit, so two cost 130-160 cr against a 70 cr fee. Not flown by the tool (no fight). | Say plainly that mining is the way: rewrite `brief.job` and `mine.text` so buying is a costly fallback ("a market will sell it, at a market's price"). Alternative: raise `rewards.credits` 70 → 160. | Players learn mining as the intended path and aren't surprised by a loss. | writing (or one number) | yes |
| 10 | side Elder, all | Two women named Jessa a few missions apart: the injured docker in 1.1 and the cutter dispatcher here. Players will assume they are the same person. | `chapter1.mjs`: 1.1 `charter` and `report` (Jessa, contact `jessa`); Elder `contact.name` and `offer.by` "Jessa Kade", and the premise says "Jessa". | Rename the dispatcher, for example "Kessa Dorn": `contact.name`, `offer.by`, `premise` and `passage.text`. The coordinator checks whether any save stores the name. | No confusion. | writing (coordinator checks saves) | yes (card D1) |
| 11 | 1.3 Chrysalis, `bar` and `record` | The result screen gives the player civilian +2 for sitting in a bar. The `copy` option gives Rusk a positive memory of the player who keeps a copy that can be used to find him. | `bar.enter` has `reputation('civilian',2)`. `copy` has `remember('tomas_rusk')` (+), but its own consequence says the copy endangers him. | Move civilian +2 from `bar.enter` to the `whole` choice's effects. Make `copy` `remember('tomas_rusk','-')`. | The reputation is earned by a choice, and the memory matches the text. | content | yes (card D3, the Rusk mark) |
| 12 | side Foundry, `mine` and `price` | The quakes, the side story's only link to canon, are mentioned but never land. Nessa's "make him buy it back" is ambiguous about who "him" is. | Read in the content. `mine` has no hails, and wasn't flown. | Add one presence hail in `epsilon` on `mine`, a canon hint that spoils nothing (line below). Make Nessa's line say Oren. | The mission has its memorable moment of the ground shaking, and the fork reads clearly. | writing | yes (card D2, the canon hint) |
| 13 | Cards: Mind War and Elder | Two card expectations were set wrong; the content is fine. | Mind War `depart` first contact at 0.2 s against an expected 5-45 s. The raider is on the scope at undock by design ("a raider sitting off your lane"), and the hold keeps it from firing. Elder `home` first contact at 54.4 s against an expected 60-300 s, because the jump takes about 52 s, not 60 or more. Elder `threatOwner: player` fails on no-fire success, yet its own `withoutPlayer: any` says outrunning is fine. | Correct the cards: Mind War `depart.firstContactSeconds: [0, 45]`; Elder `home.firstContactSeconds: [40, 150]` and `threatOwner: "shared"`. | These FAILs disappear without any content change. | card edit | no |
| 14 | Storyboard tool | Four tool artefacts hide or invent problems. | (a) Morden's `question` is never reached, because the tool doesn't set `ch1.mordenPending` from 1.2. (b) The jump is counted as dead air (1.1: 30.2 s, Chrysalis: 54.2 s, Elder: 54 s). (c) The "Garibaldi inside sensor range: the player may not be needed" flag fires for support that never kills (0 kills, 0 disables). (d) The `closing` hail prints "within undefined m". | Tool changes: seed the flags a mission reads from earlier missions; don't count time in hyperspace as dead air; skip the sensor flag for `invulnerable` support; print the scan-warning range. Flying `home` unseen is a larger job (see the last section). | Storyboards report only real problems. | engine (tool only) | no |

### Proposed lines

Canon characters are written in their series voice. No series line is quoted, apart from Kosh's existing line, which is in `canon-phrases.json`.

**1.1 `trader`**
- `text`: "Jump back to Epsilon. The free trader Kettle Lamp is waiting by the gate, and two armed ships are sitting on her approach to the station. Garibaldi's Starfury will soften them up; stopping them is your job.\n\nStay with Kettle Lamp until she reaches the station approach. The escort succeeds even if the raiders are still flying."
- `ivanova`: "Kettle Lamp's through the gate, and two raiders are sitting on her approach. Bring her in. Garibaldi's already out there, because of course he is."
- `garibaldi`: "I see you, civilian. I'll rough 'em up and keep 'em honest. Putting 'em down is on you. Stay on the freighter. She's what they want."

**1.2 `depart`**
- `talia` hail, now New Harbor traffic control: "Escort, a ship is sitting dark off your lane, high and to starboard. It won't answer a hail. The ferry captain's nervous."
- New Talia hail, presence in `new_harbor`, about 5 s after the first (use `when: {flag:'ch1.ionaRegistered', equals:false}` if she should speak only on the ◇ path): "Captain, Talia Winters. Iona is frightened, and she isn't hiding it very well. Stay close to her."
- New `beacon-raider` event hail (New Harbor traffic control): "Second contact, running dark off the lane beacon. It's going for the ferry, not you."
- `ferry-hit`: "Quiet Ash to escort, we're hit! Get that raider off us. We'll hold at the gate for you. Nobody jumps alone."
- Iona's quip (existing text, moved to the `disabled` event): "If this is what the Corps calls a complication, I'd hate to be a problem."
- ◆ path, Bester (presence, `when` registered): "Captain. The Corps office at Tau Ceti is expecting her. Do see that she arrives in one piece. Paperwork is so much simpler that way."
- ◇ path, Iona (presence, `when` unregistered): "You told him no. People don't, you know. I'll remember that longer than he will."
- `unregistered` label: "Refuse Bester; fly her unregistered". The `register` consequence already says when the 80 cr is paid ("on top of the charter pay if Iona registers at Tau Ceti"); add "paid on arrival".

**1.3 `rusk`, after the swap**
- `hide` (◇) consequence: "Rusk rides in your hold with the record. When Garibaldi can ask questions again, he'll want the man who stamped those crates. Until then Ketra Voss keeps him out of sight in Down Below, and opens that door to you. Earthforce takes a dim view."
- `turnover` (◆) consequence: "The Earthforce post logs Rusk as a material witness and pays you a 90 cr bounty. His statement goes up the Earthforce chain, wherever that leads tonight. You still carry the record." Santiago is not yet dead at this point, so nothing is spoiled.

**1.3 departures**
- `fetch`, Epsilon flight control (presence, `epsilon`): "All outbound traffic, we have lost the relay to Earthforce One. Hold anything bound for Earth channels until further notice."
- `blackout`, Tau Ceti traffic control (presence, `wayfarer`): "Courier, we've had nothing from Babylon 5 for an hour. Every Earth band is static. Whatever you're carrying, carry it carefully."

**Elder `home`**
- ◇ (`when` custom), Kessa Dorn at Tau Ceti: "Hold's cleared and sealed. When Ta'Ren asks if anyone rode with the G'Quan Eth, you can tell him no."
- ◆ (`when` passage), one of the workers: "We've never flown with a G'Quan Eth before. We'll keep our voices down for it."
- ◆, a worker on `opportunist` proximity at 1,200 m: "Captain, that ship has been behind us since the gate. Is it the plant it wants, or us?"

**Foundry**
- `mine`, Epsilon flight control (presence, `epsilon`): "Kilo, C&C. Another tremor on the planet. Survey says it's reading from deeper than anything down there should be."
- `price`, Nessa: "I can give it to Oren now, or sell it to the broker, and Oren buys it back from him tomorrow. Your call, Captain."

## Per-mission notes

**1.1 Firing Line.**
- The 30.2 s of dead air is the jump home (28 s from the New Harbor berth to Epsilon). It is not a problem.
- The "Garibaldi inside sensor range" flag is a tool artefact: Garibaldi hits each raider once, for 16 hp, and then mostly waits for the player (his next hit is at 40-45 s).
- With proposal 1, Kettle Lamp already waits at the gate ("Kettle Lamp is waiting for you" at 0-5 s), so the whole fight now starts when the player arrives. That brings back the card's memorable moment of Garibaldi turning in as you jump home.
- `governor` and the `log` debrief weren't flown. Both debrief claims ("Kettle Lamp is in dock") are guaranteed by the escort's success.
- Minor: `log` says "Across the bar" in what reads like the dock office. Check where the scene is set.

**1.2 Mind War.**
- Card correction: `firstContactSeconds` becomes `[0, 45]` (proposal 13).
- The gate hop (`crossing`) and the calm arrival were teleported, so no tool measured whether the player notices the ferry coming through beside them.
- The card's suggestion of "the raider strikes while the ferry holds at the gate" won't work alone. The hold lasts only until the player jumps, and the player can jump at once, so proposal 3 brings the threat in before the gate instead.

**1.3 Chrysalis.**
- No path reached `question`, because the tool doesn't carry `ch1.mordenPending` over from 1.2. The Morden scene is in the content (`opening.branches`), but it is untested by these runs.
- `home` (the smuggle past the customs cutter) was teleported, so the finale's only flown beat has no timeline.
- The `news` hail repeats the node text ("Earthforce One is gone"). That is fine as a radio echo.
- The bar scene and the debriefs claim only what the flow guarantees.

**Elder.**
- Card corrections in proposal 13.
- The opportunist only ever hits shields: no-fire took the Meridian down to 73% shields, with no hull damage, while it flew straight in to dock. So `lost` is effectively unreachable in a starter ship. That is acceptable for a breather, but the alert "If the plant is lost" promises more danger than there is. Leave the threat alone. Proposal 8 gives it a voice instead.

**Foundry.** Nothing was flown (no fight), so the storyboard says nothing about play. The money (proposal 9), the canon hail and the wording (proposal 12) come from reading the content and the card.

## Chapter as a whole

- **Combat build-up (today: down, not up).** In the solo runs, 1.1 has two raiders and the ward is lost. 1.2 has one raider, disabled in 15-20 s, and the ward is untouched. Elder's single opportunist is disabled in about 15 s and does no hull damage. 1.3 has no fight. The biggest fight comes first and is unwinnable.
  - Chapter change A: proposals 1 and 3 together give 1.1 a winnable first fight with Garibaldi's help, and 1.2 a bigger fight alone with two threats from two directions. Then comes 1.3's stealth finale.
- **Variety.** The verbs are already distinct: deliver and escort with a wingman (1.1); a fork under pressure, a solo escort and a gate hop (1.2); a carry with an optional fight (Elder); mining (Foundry); smuggling and witnessing (1.3).
  - The weakness is that 1.1 and 1.2 are the same fight. Proposal 3 fixes this without engine work: no wingman, staggered threats, and a choice of whom to stop.
- **One memorable moment per mission.**
  - 1.1's moment (Garibaldi turning in as you arrive) is lost today because the fight has already happened. Proposal 1 brings it back.
  - 1.2's moment (Bester's "I remember most things") is a text scene that is never echoed in flight. Chapter change B: proposal 6's fork hails make every main fork answer back in the cockpit within a minute; proposal 8 does the same for Elder.
  - 1.3's moment (Kosh in the bar) is intact.
  - Foundry's moment (the quake) gets its canon hint from proposal 12.
- **Chapter change C: the departure-hail rule.** Every leg of two jumps or more gets one hail at undock that carries the mood (proposals 5 and 8). The silence of the jump then reads as travel, not as nothing happening.

## Decisions for the owner

The open questions from the README and the five cards are folded in below, with duplicates merged.

1. **1.1 agency (README Q2 and Q3; Firing Line D1 and D2).** Recommended: the raiders hold fire until you reach Kettle Lamp, and she flies slower, so she is lost if nobody fights. Alternative: keep her speed and add a third raider (`count: 3`). That is more fight, but heavier for a first mission.
2. **1.2's shape (README Q4; Mind War D1 and D2).** Recommended: a second raider ahead of the ferry about 12 s in, with no wingman, so the ferry is lost if nobody fights. Alternative: drop the raider when Iona registers ("the Corps called off the dogs"). The fork is felt in flight, but ◆ players get half the combat.
3. **Chrysalis fork fixes (README Q1; Chrysalis D1).** Recommended: confirm the 2026-11-28 approval: swap Rusk's marks, Morden `duty` remembers −, reword `hide`, and move the 90 cr to `turnover` so ◆ still pays more. Alternative: swap the marks but leave the 90 cr on `hide`. That is simpler, but here alone ◇ pays more than ◆.
4. **`patron-camps.json` and its test.** Recommended: the coordinator creates it now, before any new fork is written. Alternative: check forks by hand against the audit until Chapter 2's forks are written.
5. **Rusk's memory after `copy` (Chrysalis D3).** Recommended: Rusk remembers −, because the copy can expose him. Alternative: no Rusk memory at all, with Ivanova as the person who remembers.
6. **Civilian +2 at the bar.** Recommended: move it to handing the record over whole. Alternative: keep it as a quiet "you were there" reward.
7. **Two Jessas (README Q5; Elder D1).** Recommended: rename the dispatcher Kessa Dorn and keep any internal id. Alternative: keep the name and make her the docker's sister, with one line saying so.
8. **Foundry money (Foundry D1).** Recommended: the text says mining is the way and buying is a costly fallback. That is KISS, and it teaches mining. Alternative: raise the fee to about 160 cr so both paths break even.
9. **Foundry canon hint (Foundry D2).** Recommended: yes, one flight-control hail about readings from deep in the planet. Alternative: leave the quakes unexplained.
10. **Foundry's future (Foundry D3).** Recommended: it stays a one-time side story that teaches mining, and Kilo's later orders come from the generated Contracts terminal. Alternative: make it repeatable.
11. **Safe quiet legs (Chrysalis D4).** Recommended: the owner's playtest first checks whether Tau Ceti's ambient traffic can kill a starter ship. If it can, add an engine-list item so that campaign legs with no intended threat get no hostile ambient traffic near the player. Alternative: accept the risk as "space is dangerous".

## What the tools could not tell us

These need the owner's playtest, or a friend's.

- **Chrysalis `home`: flying unseen past the customs cutter.** It was teleported in every run. Things to check:
  - whether the 420 m scan ring reads clearly on screen;
  - whether "Keep moving" and the closing warning give enough time;
  - whether Rusk's plea lands;
  - how long the finale's only flight takes.
- **Every node without a fight.** These have no timing or hail evidence:
  - 1.1 `governor`, the first jump;
  - 1.2 `crossing` and `arrive`: does the ferry's gate hop register as a beat, and is the Tau Ceti arrival really quiet?
  - 1.3 `fetch`;
  - all of Foundry's mining.
- **Co-op.** Never played. Things to check:
  - with two pilots, do the 1.1 and 1.2 escorts become trivial?
  - does a co-op wing still hear the solo-safe lines as meant?
  - does the 1.2 hold at the gate work when one pilot jumps early?
- **Morden's question.** It was never reached (tool artefact). Check that it appears at the Zócalo before Garibaldi, and that both answers read well.
- **Real aim and real hulls.** The bot aims at its upper bound in the starter Meridian. A newer player will need longer per raider, so proposals 1 and 3 should leave margin. Check that the ward survives for an average pilot, not just for the bot.
- **Stacked hails.** Proposals 4 to 6 spread hails out. Watch how the client shows several hails that arrive within a few seconds of each other.
- **Ambient danger.** The historic chapter run lost a pilot near Tau Ceti. Neither storyboard flew a quiet leg, so this is untested.
