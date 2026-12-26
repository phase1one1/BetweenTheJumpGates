# 4.5 · Endgame

Built in `content/missions/chapter4.mjs` (version 26, 2026-12-25) from the design card in `docs/plans/chapters/ch4-civil-war.md`. The card below is the design. The **Build notes** say where the build differs and why.

## Build notes

- **The closing fight.** Three loyalist Starfurys go for the Agamemnon’s engines as she starts her run. They hold no clock: stopped or not, she keeps going and Apollo destroys the last platform 31 s in. Only the pilot can stop them. She runs at 42 m/s, because 2,050 m at 70 m/s would put her into the platform before Apollo’s shot and the reactor’s three seconds.
- **The Late Shift.** A pilot who kept the 3.3 manifest (`ch3.manifest` = `kept`) has a freeport cutter beside the transports at Mars.
- **The crane drivers (2026-12-25).** A pilot who flew Air for Mars (`side-mars-air`) has the Second Bell beside the transports, and the Long Handle too if `side.marsAir` = `told`. One of the two drivers speaks at 27 s of `chorus`, and Number One speaks at `paymaster`. With every friend along, a run in which nobody fires still loses both transports (`escort-needs-pilot.test.mjs`). For a pilot who never flew it, nothing changes.
- **Platform countdown.** After Crosby’s warning the upper-left mission panel shows the shared firing deadline and groups the remaining threats by sector. The North America inner platform retains its stored charge when disabled. The closing phase has its own deadline.

- **Intervention.** Apollo arrives 3.5 seconds into the ramming run. Its shot follows 3.5 seconds later. Agamemnon starts 2,050 m from the platform and aims through it at full speed. The platform stays visible for three seconds after Apollo hits. Its reactor must explode before the bow reaches it.

- **Failed defence (2026-12-13).** The remaining platforms fire before the fleet silences the grid. The failed sector stays visible on retry. The debrief records civilian deaths, destroyed homes and the rescue effort. Earth is liberated and Clark dies on both routes. A Mars loss never reports a strike on Earth. This is a narrative consequence, with no permanent change to the shared planet.

- **Final approach (2026-12-13).** Contact begins immediately on entry into the grid. Once all assigned sectors are clear the fleet takes responsibility. Apollo fires 3.5 seconds after arriving even if it drifts off its planned approach. Both endings withdraw Apollo if present. The normal approach test checks the 3.5 km range independently.

- **Mars** is placed with the new body landmark `landmarkPoint('sol','mars',…)` (`mission-routes.mjs`):
  - the approach marker about 10 km off the surface, 0.4 km from where the transports wait;
  - the jam point 3 km from the destroyers.

  The two Mars destroyers are an invulnerable, friendly-flagged set piece. `paymaster.enter` cripples them with no beam.
- **The transports** are ordinary wards (no `pace`, which needs a gate departure). They wait for the pilot. The pilot must escort at least one and disable or destroy the lead interceptor. The four Nightwatch fighters break formation six seconds into the escort. The lead has a sector guard so an ambient patrol cannot complete the task. Losing both transports or missing the four-minute window leads to `chorusLost`.
- **Earth and the grid.** Missiles are already in flight as the pilot joins the fleet. After Crosby’s warning at 18 seconds, the fleet has 142 seconds left to clear the centre, west and north outer sectors. Hit a centre platform or hold a four-second scan lock to call in three White Stars. A mark focuses their fire. The other two wings take their own sectors independently. Command reports each sector as it goes dark.
- **North America.** After destroying the outer platform the north wing helps disable the inner one. The pilot can also strip its shields, armour and hull to 10%. At that point the disabled platform stops attacking, drops its target tag and retains a dangerous stored charge. The fleet must deliver the last blow.
- **Closing shot.** A timely clear gives the Agamemnon and Apollo a separate 40-second window for their approach and shot. Apollo arrives from local space. The clock expiring in a sector identifies the remaining threat. On timeout the fleet destroys the remaining active platforms and surviving wings disengage. The failure scene offers a retry or a return home.
- **Failure does not decide canon (review 2026-12-05).** Head home from `glassed` or `chorusLost` sets `canon.earthLiberated`, `canon.clarkDead` and `canon.marcusDied` (`chorusLost` also sets `canon.marsFreed`). The grid loss records civilian casualties. The separate transport loss leaves the captain at Mars. Chapter 5 reads the same history after a failure as after a success. The card's "You will see it again until you stop it" is dropped.
- **The hearing.** Rusk's line for a pilot who handed him over keys on `ch1.ruskHidden` = false. A pilot who never met him gets a neutral line. The "kept a copy" line is a hail on `weeks`.
- **The hearing** is reached by a dock node, `weeks`. Its `branches` skip `testimony` when `ch4.testimony` is already set. The cutter archive and the Clean Ledger list are hails on that leg, because a node holds at most 3 voices. Sheridan's request is in the `testimony` text.

- **Fleet reports in flight.** Garibaldi’s report comes 20 seconds into `weeks` and Delenn’s as the pilot passes Proxima. They tell only what the pilot could not see: Mars has a government, and who Lefcourt is to Sheridan. Franklin’s message about Marcus waits at the dock. After a win the fleet stays over Earth instead of queueing at the gate ahead of the pilot.
- **The close.** The `marcus` text names Marcus and says why Clark turned the platforms on Earth. Franklin's two voices then say "he": a voice that names Marcus must be gated on `canon.marcusDied`. They say what the alien machine does, that it moves life from one person to another. Both failed endings say it too. `canon.marcusDied` is set on the closing choice, not on entry.
- **Not built:** the "Endgame commendation". No such permit or decoration exists yet, so the chapter reward is credits and reputation only (KISS).

## Card: 4.5 Endgame

| Field | Value |
|---|---|
| id | `ch4-endgame` (new; never used in code before: the old plan name was split into the two sides and not built) |
| chapter | 4 |
| canon | event: the liberation of Mars by the resistance with Lyta's telepaths against the hybrid destroyers; Sheridan's fleet at Earth; Clark turns the planetary defence grid on Earth and the fleet destroys the platforms; Clark dies; Marcus gives his life to save Ivanova; the inquiry that follows · episodes: *Endgame*, *Rising Star* · year: 2261 |
| kind | campaign (chapter finale) |
| offer | **Delenn**, Command (`epsilon/station`, zone `command`), approach `person`, before the fleet leaves. Gate: `ch4-darkness-light` resolved, year 2261 |
| directors | Delenn; Sheridan (fleet channel, pivot); Garibaldi (Mars resistance channel); Lyta (message, then the open channel at Mars); an Earthforce emergency band (original); Franklin (message, the close); Tomas Rusk and Varo Senn's counsel (original, epilogue fork) |

**Brief.** Job: fly with Sheridan's fleet to Mars and then Earth. Success: the fleet reaches Earth and Earth is safe. Failure: Earth is hit.

**Nodes**

| # | Node | Objective | Where | Spawns / notes |
|---|---|---|---|---|
| 1 | `fleet` | choice (Continue) | `at epsilon/station` (zone `command`) | — |
| 2 | `mars` | travel to the marker on the Mars approach, radius 1500 m | `sol` | `mars-hybrids`: 2 × `omega-hybrid` hostile presentation, invulnerable for now, holding orbit, never an objective |
| 3 | `chorus` | escort `chorus` to the jam point 3 km from `mars-hybrids`, `minSurvivors:1`, and disable or destroy `mars-lead` | `sol` | `chorus`: 2 × `cargo` "Telepath transport Long Quiet", "Telepath transport Open Hand" (original, mortal), 9.1 km at their own 200 m/s (46 s). `mars-lead` and `mars-wing` (2) and `mars-third` (1) field one lead interceptor and three other Nightwatch Starfurys, `attackGroup:'chorus'`, `escortGraceSeconds:12`. On success: **cripple** effect (engine item 3) on `mars-hybrids` (scripted, no beam: the telepaths' scream) |
| 4 | `paymaster` | choice, **Fork** (comms) | `sol` | `shuttle`: 1 × `starfury` "Nightwatch shuttle Clean Ledger" disabled, boardable |
| 5 | `earth` | travel to the Earth approach marker, radius 2000 m | `sol` | `alliance`: 4 × `white-star` friendly, mortal, + `flagship`: 1 × `white-star` "White Star (Sheridan)" invulnerable (canon); `defectors`: 2 × `omega` "Earthforce destroyer" friendly, mortal (Earthforce ships coming over) |
| 6 | `grid` | **countdown destroy** (engine item 5): destroy group `grid`, timeout 240, `onFailure:'glassed'` | `sol` | `grid`: 6 × `grid-satellite` "Defence platform" hostile, mortal, anchored in a ring above Earth (engine item 4); `chargeBeam` on `grid` over 240 s (the countdown made visible). `grid-wing`: 3 × `starfury` hostile. The fleet attacks the platforms too, slowly; designation (engine item 2) is on: a marked platform is focused by the White Stars |
| 6x | `glassed` | wait 18 s, `noRetry` false (the retry step re-enters `grid`) | `sol` | **failure cinematic** (engine item 6): `bodyStrike` kind `glass` on Earth by `grid`; distress-hail flood; then failure |
| 7 | `quiet` | choice (Continue, comms) | `sol` | the platforms are dark; Clark is dead (news) |
| 8 | `testimony` | choice, **Fork** (inquiry room, Command) | `at epsilon/station` (zone `command`) | skipped by `branches` when `ch4.testimony` is already set (the player filed it in `side-endgame`) |
| 9 | `marcus` | choice (Continue) | `at epsilon/station` | the close |

Fight: an escort at Mars (four fighters on two transports), then the chapter's hardest beat: six platforms on a ring, each with missiles that answer whoever hurts it, a laser charging at Earth and a clock on screen. The fleet alone kills about four of six in time; the pilot's marks and kills make the difference.

**Scenes**

*fleet* (Command)
> The fleet is leaving. Delenn stands at the window with her hands folded, watching the White Stars go out one at a time.
> **Delenn:** "John is taking us to Earth. First Mars, where Mr. Garibaldi's people have waited a long time for help. Then home, for him." She turns. "Captain, I would like you there. Not because we need one more ship. Because you have been with us since before we knew we would need you."
> If `ch4.darkness` = `franklin`: "Doctor Franklin's patient has asked about you. She wishes to know if you are coming back."
> [Continue]

*mars* (Mars resistance channel)
> **Garibaldi (resistance channel):** "Captain, Garibaldi. You're late, everybody's late, Mars is used to it. Two destroyers over the domes. Don't shoot at 'em. Can't hurt 'em. Lyta's got a better idea."
> **Lyta (message):** "Get my people close. We'll do the rest. Don't ask what it sounds like."

*chorus* (open channel)
> **Garibaldi:** "Nightwatch fighters, coming for the transports. Somebody tell 'em they're not invited."
> At the jam point: every telepath on the transports reaches out at once. Your comm screams in a voice that isn't sound. The destroyers' running lights stutter; their guns go cold; they drift.
> **Lyta (open channel):** "They're not flying anymore. They're listening."

*paymaster* (comms; a disabled Nightwatch shuttle on the edge of the fight)
> **Nightwatch paymaster (original, Clean Ledger):** "Pilot. I've got the Mars payroll in this hull and a jump drive that works if you look away for ninety seconds. Half the payroll is yours. Nobody ever has to know."
> **Garibaldi:** "That guy signed the list of every family on Mars that got a knock on the door. I want him in a room with a lawyer. Your call. I know which one I'd make."

**Fork: Clean Ledger**

| Option | Card | Consequence |
|---|---|---|
| ◇ Hold the shuttle for Garibaldi's people | 0 cr · ◇ · Michael Garibaldi remembers | Resistance marines take him. His list goes to the Mars provisional council |
| ◆ Take half the payroll and look away | +400 cr · ◆ · Nightwatch remembers (no contact, flag only) | The paymaster erases the list aboard the disabled shuttle |

**Patron-camps entries:** `ch4-endgame/paymaster/hold` serves `garibaldi` (vorlon; **needs the actor's years extended to 2262**, see the compatibility section); `/paymaster/payroll` serves `nightwatch` (shadow).

*earth* (fleet channel; the whole fleet hears it)
> Earth fills the window. The fleet comes in on a wide front, and Earthforce ships on the far side of it turn their guns away.
> **Sheridan (fleet channel):** "This is Sheridan. We're not here to take anything. We're here to give it back. Earthforce ships, you know who I am. Stand aside or stand with us."
> **Sheridan [allowlist, pivot]:** "For justice, for peace, for the future."
> Two Earthforce destroyers come about and fall in beside the White Stars.

*grid* (the emergency band, then the fleet channel)
> Every channel goes to an emergency tone. Then a flat recorded voice:
> **Earthforce emergency band (original):** "Planetary defence grid, retarget authorised by the President. Target: surface. Charge sequence begun."
> **Sheridan (fleet channel):** "He's turned the grid on Earth. All ships, all ships: take out those platforms. Every one. Nothing else matters."
> **Garibaldi (resistance channel, from Mars):** "Captain, you heard him. Pick one and kill it."
> At 60 s left: **Sheridan:** "Sixty seconds. Whatever you've got left, spend it."
> On the last platform: **Sheridan:** "That's the last one. Grid's dark. Grid's dark."

*glassed* (failure cinematic, 18 s)
> One platform finishes its charge. A white line drops from orbit to the surface, then another as the grid follows it. Where they touch, cloud boils away and the ground glows.
> The channels fill faster than the screen can show: "Mayday, Geneva, we have — " · "This is Mars Colony relay, we are seeing — " · "Any ship, any ship, we have wounded in — " · "EarthDome, respond. EarthDome, respond." · voices, then fewer voices.
> [Retry the grid] (the existing retry step) · or [Head home] (the mission fails; canon holds because only success continues the story)

*quiet* (fleet channel, then the news)
> The platforms are dark rings of junk. Nobody on the fleet channel says anything for a while.
> **ISN (original):** "EarthDome confirms: President Clark is dead. Earthforce command has ordered all ships to stand down."
> **Sheridan (fleet channel):** "We're home. Let's go find out what that means."
> [Continue]

*testimony* (inquiry room, Command; weeks later)
> Weeks pass in a line of text. Earth is free. There is an inquiry, and there is Tomas Rusk, in a charcoal suit with no badge, setting a case on the table.
> If `ch1.ruskHidden`: **Rusk:** "You hid me once. I'm going to stand up in there and say what I signed. I'd like you to file the orders with me." If not: "You handed me over once. I'm asking anyway."
> Varo Senn's counsel has a cleaner version: officials absent, nobody in the room to blame, a fee for whoever files it.
> **Sheridan (message):** "I want the whole thing. The parts that make him look small and the parts that make us look worse."
> If `ch3.cutter` = `disabled`: the Nightwatch cutter's archive is in the case too. If `ch4.mars` = `held`: the Clean Ledger list is in it as well.
> If `ch1.ruskRecord` = `copy`: **Rusk:** "You kept a copy, that night. Well. Now's when it counts."

**Fork: the record** (same choice ids as `side-endgame`, so ch5 reads one flag)

| Option | Card | Consequence |
|---|---|---|
| ◇ File Rusk's full record, as Sheridan asks | 0 cr · ◇ · Tomas Rusk remembers | He signs beside the names of the officials who gave the orders, and beside his own |
| ◆ File the sanitised record Varo's counsel pays for | +200 cr · ◆ · Varo Senn remembers | The inquiry closes neatly. Clark's officials are not in it |

**Patron-camps entries:** `ch4-endgame/testimony/full` serves `sheridan` (vorlon); `/testimony/sanitized` serves `clark` (shadow), as for `side-endgame`.

*marcus* (Babylon 5, the close)
> **Franklin (message):** "Captain. Ivanova's going to live. Marcus used the alien machine we kept in storage, the one that moves life from one person to another. He gave her all of it. He knew what it would do. I'd have stopped him if I'd got there first."
> If `ch4.flagshipCovered` = `close`: one narration line. "The fighters came within a hundred metres of her ship at Sol. You remember every one of them."
> **Delenn (message):** "He was a Ranger. He believed one life could be worth the giving, and he chose whose. We are starstuff, Captain. Some of us burn brighter at the end."
> [Continue]

**After action.** "Mars is free. Earth is free. Clark is dead, and the grid is dark." Plus: "The Mars paymaster is in a room with a lawyer." / "Clean Ledger got away." Plus the testimony epilogue as in `side-endgame`. "Marcus Cole is dead. Ivanova lives." **Failure aftermath** (from `chorus`): "The window over Mars closed. The fleet went on to Earth without you." (from `glassed`, after Head home): "You saw it happen. You will see it again until you stop it."

**Rewards.** 1200 cr (plus fork credits). Earth reputation +4, Minbari +2. The paymaster fork: civilian +4 (hold) or −3 (payroll). Chapter reward: the **Endgame commendation** permit or decoration as already planned for chapter close (no new gear; KISS). **Flags.** `ch4.mars` = `held`|`payroll` → 5.2 (Garibaldi's intelligence work: he trusts you or he watches you), 5.3 ledger page 1. `ch4.testimony` = `full`|`sanitized` (kept, same values) → 5.2, 5.3 ledger page 1. Canon flags `canon.marsFreed` (in `paymaster.enter`), `canon.earthLiberated` and `canon.clarkDead` (in `quiet.enter`), `canon.marcusDied` (in `marcus.enter`).

```json experience
{
  "missionId": "ch4-endgame",
  "nodes": {
    "fleet": {"playerJob": "dialogue", "maxSeconds": 60},
    "mars": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 420, "threatOwner": "none"},
    "chorus": {"knownGap": "Legacy route pilot won 2/2 from staging and 0/2 from the gate. The skilled model won 2/3 isolated runs with charged travel. A fresh run from the gate still needs human confirmation.", "playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [ 5, 30 ], "maxDeadAirSeconds": 25, "maxSeconds": 200, "threatOwner": "player"},
    "paymaster": {"playerJob": "choice", "maxSeconds": 60},
    "earth": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 45, "maxSeconds": 180, "threatOwner": "none"},
    "grid": {"knownGap": "Legacy route pilot won 0/2 from staging and never reached the grid from the gate. Skilled pilot won 3/3 isolated runs with charged travel. Isolated results do not establish full-route balance.", "playerJob": "destroy", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [ 0, 5 ], "maxDeadAirSeconds": 15, "maxSeconds": 250, "threatOwner": "shared"},
    "closing": {"playerJob": "other", "maxSeconds": 50, "threatOwner": "shared"},
    "glassed": {"playerJob": "other", "maxSeconds": 25, "threatOwner": "none"},
    "quiet": {"playerJob": "dialogue", "maxSeconds": 60},
    "testimony": {"playerJob": "choice", "maxSeconds": 60},
    "marcus": {"playerJob": "dialogue", "maxSeconds": 60},
    "weeks": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 420},
    "chorusLost": {"playerJob": "choice", "maxSeconds": 60}
  }
}
```

```json threads
{
  "missionId": "ch4-endgame",
  "memorableMoment": "Six platforms on a ring above Earth, a laser charging on every one of them and a clock on your screen, while Sheridan tells every ship in the fleet that nothing else matters.",
  "plants": [
    {"flag": "ch4.mars", "meaning": "the Nightwatch paymaster held for Garibaldi or let go for his payroll", "payoff": "planned ch5: 5.2 Garibaldi, 5.3 ledger page 1"},
    {"flag": "ch4.testimony", "meaning": "Rusk's full record or the sanitised one (also set by the retired side-endgame)", "payoff": "planned ch5: 5.2 Garibaldi trusts your evidence, 5.3 ledger page 1"},
    {"flag": "canon.earthLiberated", "meaning": "Earth is free and Clark is dead", "payoff": "chapter close; 5.1 opens"},
    {"flag": "canon.marcusDied", "meaning": "Marcus gave his life for Ivanova", "payoff": "planned ch5: 5.3 page Your dead (one line)"}
  ],
  "payoffs": [
    {"flag": "side.marsAir", "from": "side-mars-air", "how": "told: both crane drivers beside the transports; dropped: Reyes alone. Their line in `chorus`, Number One's at `paymaster`"},
    {"flag": "ch4.darkness", "from": "ch4-darkness-light", "how": "Delenn: Franklin's patient asks after you (`fleet`). In `chorus`, franklin adds a Mars Resistance Starfury (Franklin says why); corps has Bester recall one hunter 6 s after they attack"},
    {"flag": "ch4.flagshipCovered", "from": "ch4-darkness-light", "how": "one narration line at `marcus`"},
    {"flag": "ch1.ruskHidden", "from": "ch1-chrysalis", "how": "Rusk's opening line (`testimony`)"},
    {"flag": "ch1.ruskRecord", "from": "ch1-chrysalis", "how": "Rusk on `copy` (`testimony`)"},
    {"flag": "ch3.cutter", "from": "ch3-severed-dreams", "how": "the cutter archive in Rusk's case (disabled only)"}
  ],
  "secret": null
}
```
