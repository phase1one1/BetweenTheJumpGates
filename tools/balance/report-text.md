# Balance pass 2026-11-28

Measured with `tools/balance/` (headless sim, real content, ports, missions, combat model). Nothing in `content/` or `packages/sim/` was changed. Escort rows were measured with the hold-fire fix (5ed7281) and are not provisional.

## 1. How it was measured
- **A duels:** 17 ownable ships (default loadout) against 12 ladder hulls (Starfury, Frazi, Thentus, Hyperion, Artemis, G'Quan, Sentri, Maximus, Primus, Nial, Torotha, Sharlin). One on one in an empty system, enemy 1900 m ahead and set on the pilot, full strength, 150 s limit. The pilot fires primary and secondary. 6 seeds per cell, 1224 runs.
- **B weapons:** analytic DPS (damage x damage-type factor / cycle, range falloff) for 75 weapons including Rare r1-r3 and Unique, plus measured hit rate and damage per shot over all runs.
- **C contracts:** intercept, convoy, favour, strike x rank 0-4 x typical / weakest / strongest ship. 132 rows, 384 runs.
- **D story missions:** chapter 1-3 campaign and side missions with a flown fight. 23 rows, 156 runs.
- **Pilots:** escort nodes go through the real `playFlown`/`flyPath` (undock from the real port, steer by the marker, bot fires, hold-fire included). Non-escort missions use `tools/balance/lib/play.mjs`, which does the same for every combat node with the human model (2 degree wander, 200 ms lag, sticky reticle). Duels use the human model. Secondaries are fired in duels only.
- **Metrics per run:** win and loss cause; hull, shield and total health left; minimum hull and minimum total health (near-death is under 20%); time to first contact, fight duration, per-kill time; damage dealt and taken per weapon and per enemy; shots fired and hit; ammo carried and spent; ward hull lost split into enemy and friendly; experience metrics (stalls, dead air, unmarked objectives).

Rank to ship mapping: typical is Meridian at ranks 0-1, Aurora at 2-3, Sky Serpent at 4. Weakest and strongest are the lowest and highest health x hull DPS among chapter ships up to rank+1 (rank 1 Meridian/Kestrel, rank 2 Flyer/Aurora, rank 3 Flyer/Sky Serpent, rank 4 Flyer/White Star Ranger). Chapter 2: Kestrel typical, Meridian weakest. Chapter 3: Frazi typical, Flyer weakest, Aurora strongest. Seeds per row: duels 6; typical contracts 4, weakest/strongest 2; typical missions 6, weakest/strongest 3.

<!--SHIPS-->

## 2. Findings (ranked)
1. **The seeker decides every duel.** The Sparrow training launcher is on every Aurora, Kestrel, Frazi, Sentri and Sky Serpent fit: 95% hit rate, about 50 damage a shot, one shot per 1.35 s, 0.4 s lock. Correction (coordinator, 2026-11-28): the rack does hold 6 rounds; the harness read `pilot.ammo` as a per-type map, but it is a number, so ammo use was not recorded. Six rounds (about 300 damage) are enough to kill two light fighters. Those ships win 100% against every fighter and frigate, in 4-8 s against light fighters. The Meridian (no seeker) wins 57% against the pirate ladder. Contract and mission bots never fire secondaries, so those rows understate a real player in these ships.
2. **Ship value does not follow price.** Nial retrofit (1050 cr) wins 51% of duels and 0% against Artemis and Hyperion; Aurora (390) wins 75%; Flyer retrofit (350) wins 42% and only 1 of 11 contract rows from rank 2 up; Technomage Veil (3200) wins 32%; the Caravan hauler (2400, a cargo ship) wins 97%.
3. **The enemy ladder is not monotone.** Thentus frigates are harmless (100% win in 22 s, raw DPS 10 against Frazi 36 and Hyperion 38), so rank 3 (the Thentus tier) is easier than rank 2 (the Frazi tier). Frazi is dangerous: 78% mean win, 17 pilot deaths in 78 duels. G'Quan, Primus and Sharlin beat every ownable fighter (8% win); Hyperion 68%. Capitals are beatable only with story ships (White Star, Sun Hawk, Vorlon) and the Caravan hauler.
4. **Rank 3-4 contracts are too hard in the typical ship; ranks 0-2 are easy.** Intercept rank 3: 75% win with 22% health left; rank 4: 25% with 4% left at war 0 and 0% at war 2. Strike rank 3 war 1: 25-50%. Favour rank 4: 25-75% win, 25-47% left. Rank 1 (strength .14) is trivial: 98-100% health left. Strike centauri at ranks 0-1 times out in 1 of 4 runs (first contact at 61 s median against a tight node timeout).
5. **Convoy results follow the generated route, not the war level.** Each (variant, war) pair is a different route: war 1 rank 0 is 0%, war 1 rank 3 is 0%, war 2 rank 3 is 100% with 91% left (it was 50% before hold-fire), war 0 rank 1 is 0%.
6. **Ship of Tears wins 0% in all three ships.** Typical (Frazi) and strongest (Aurora) fail the objective: the courier is a disable target (`failWhen groupDestroyed`) with a disable window of only the last 10% of hull, and the pilot kills it. Weakest (Flyer): pilot destroyed 3 of 3, hit rate 5%.
7. **Other missions.** Chapter 1 is trivial (firing-line 99% left, mind-war 100%; band .5-.9). ch2-geometry leaves 34% (Kestrel) / 38% (Meridian), under the .4 floor. Coming-of-shadows 89-90%, twilight 69-78%, side-body 45% (Kestrel) but 100% (Meridian), side-missing 98-100% (the earlier 17% came from the human-aim pilot). Chapter 2 escorts barely depend on the ship: the ward takes the fight, which matches the seven todo rows. ch3-severed-dreams: Frazi 96% left (p10 39%), Aurora 98%, Flyer wins 33%. ch3-shadow-dancing: every ship wins with 76-97% left, but ward hull lost sums to 72-101%. convoy-zagros (arc, minYear 2259): 0% in Kestrel and Meridian, pilot destroyed in 9-11 s by Hyperion + Artemis + Starfury.
8. **Experience:** 0 stalls and 0 unmarked objectives in 384 contract runs. 90 of 132 contract rows have 30 s or more of dead air: first contact for favour at 53 s, intercept 58 s, strike 61 s (max 89 s). Convoys and story fights make contact at once.
9. **Friendly fire:** 2 of 66 escort rows (convoy war 0 rank 4 typical, rank 3 strongest) show one friendly hit and a ward destroyed in the same tick. Hold-fire time is 0.2-3.0 s per run.

<!--DUELS-->

<!--WEAPONS-->

<!--CONTRACTS-->

<!--MISSIONS-->

## 3. Bot and harness artefacts (not balance)
- Hit rate: 14-35% in story missions (human model), pulse 44%, quarry 55%, rail 60%. Beams show 74-88% (counted per tick). The escort bot shows 100% because it fires only with the nose on target. Do not tune weapons from these.
- Collision plus ship-explosion damage is 10-26% of all damage taken in duels: the bot closes to under 28 m, and enemies that die at point blank explode on it.
- Escort rows are identical across seeds (the escort bot has no noise).
- Duels use the NPC AI with aggressor set; enemy fire is probably a little lighter than in a mission.
- Beam impacts are muted, so some per-weapon damage is "unattributed".

## 4. Recommendations (each needs a rerun of its matrix)
Ship and weapon stats:
- **Seeker:** (corrected: it already has 6 rounds) damage 53 to 40 and/or a longer lock (0.4 s to about 1.5 s). Reason: 95% hit and a 0.4 s lock. To be re-measured once the harness records ammo correctly.
- **Flyer retrofit:** armour 76 to 95, or price 350 to 250. It wins 1 of 11 rank 2-4 rows and 42% of duels.
- **Nial retrofit:** price 1050 to 650, or fusion cannon damage 10 to 14.
- **Thentus:** gun damage 15 to 24 (raw DPS 10 to 16) or cooldown 3.0 to 2.0, so rank 3 is harder than rank 2.
- **Caravan hauler (2400):** wins 97% with 825 health and a Lumen laser; cap health near 600 unless it is meant to be the capital-killer.
- Keep the capital multipliers (.3-.45).

Rank scaling:
- Rank 3 .35 to .30 and rank 4 .675 to .50, after the Thentus change.
- Rank 2 .25 to .30 and rank 1 .14 to .17.
- Raise the strike centauri node timeout about 25%.
- Make convoy routes identical across war levels.

Specific missions:
- **ch3-ship-of-tears:** disable window to 20% for that group, or courier strength .5 to .35 and escorts .2 to .15. Expected 50-70% win.
- **ch1-firing-line and ch1-mind-war:** enemy strength x1.6.
- **ch2-geometry:** attacker strength -15%.
- **Chapter 2 escorts:** if ship choice should matter, split raider targets between ward and pilot, or raise the raider count.
- **convoy-zagros:** confirm the intended chapter (it kills a Kestrel in 10 s).
- **ch3-shadow-dancing:** confirm that 72-101% ward loss is intended.

Recovery contracts are not in the generated pool, so the harness has no row for them. To return they need: a generator template with `rankScaled`; a defended derelict spawned through `runOpposition`, so pay follows `lethalityPay`; a navigation marker for the derelict (the tracker fails unmarked objectives); a pickup that `satisfyPlain` already handles; and a `contractPool()` entry, after which matrix C and the sweeps cover them.

## 5. What the harness cannot measure
- Human skill spread; secondaries in missions; the seeker ammo economy in contracts.
- Capacitor discipline; repairs; the credit economy.
- Hyperspace ambushes and gate staging; boarding and loot; Unique-trait effects in combat.
- War 3 contracts and strike at war 0 (not generated in the sampled pool); outfitter upgrades and coop wings.
- Perceived fairness and movement smoothness.
- Beam hit rate per trigger pull.
