# 4.4 · Between the Darkness and the Light

Built in `content/missions/chapter4.mjs` (version 21, 2026-12-25) from the design card in `docs/plans/chapters/ch4-civil-war.md`. The card below is the design. The **Build notes** say where the build differs and why.

## Build notes

- **Staging.** Reach the marker 6.9 km beyond Sol’s gate. Both sides deploy on entering `line`. The reveal lasts eight seconds. The hybrids destroy White Star Six as the ambush opens.
- **Fight from first contact.** Ivanova engages the two hybrids. Five White Stars intercept the Thunderbolts, then attack the hybrids when the screen is clear. Their fire does nothing to a hybrid until a pilot marks it (`markGuard`): hold it ahead within 2.5 km for six seconds, and for 25 seconds the fleet can hurt it and all damage is multiplied by 2.5. Marcus asks for a mark at 45 seconds if there has been none. A pilot’s own fire always counts. Disable or destroy both to advance. Nobody fires in the first eight seconds, so contact may be immediate.
- **Cover.** Two fresh destroyers and three Thunderbolts arrive and hold for six seconds while the hit on Ivanova plays. The leader of the Thunderbolts can only be hurt by pilots (`sectorGuard`), and the step needs him down, so a pilot who never fires can’t hold it. Both destroyers need a mark, like the first pair. The fleet goes for the one that crippled Ivanova’s White Star, or for whichever is marked. At 35% hull the ship carrying the telepath becomes a disabled derelict. A big ship turns on a pilot who hits it from inside 1.5 km; the text says to mark from farther out.
- **Withdrawal.** The surviving White Stars help the pilot clear the final pair of Thunderbolts (`wing4`), which arrives with this step. What is left of the pair before it breaks off. Ivanova’s confirmed jump opens the pod decision.
- **Earned support.** After surrender at Proxima, Marrow Point joins via Sol’s gate, screens Ivanova against fighters and returns to the gate at withdrawal.
- **Franklin is on Mars** (canon). He speaks by message from Mars in `pod` ("Get her to Medlab. I'll be on the next transport."). A medlab orderly takes the bay hail in `franklin` and the wake-up line in `home`.

- **The flight home.** Marcus’s message about Ivanova comes 35 seconds into the flight and Sheridan’s own message as the ship passes Proxima, on both forks: who got him out, and that Bester had been controlling Garibaldi. They are no longer dock voices. Both failed endings tell the same news in their epilogue.
- **Sheridan’s capture.** Every ending of 4.3 closes on it (his father, the bar on Mars, Garibaldi). Ivanova opens `muster` with it, and says why the White Stars are not the ones going for him.
- **The fork flies in 4.5.** `franklin`: a Mars Resistance Starfury joins the transports. `corps`: one of the four Nightwatch hunters is recalled by Bester.
- The pilot can take the pod aboard to Babylon 5 or hand it to Ninth Hour. The transport must emerge from the gate before the handoff. The return order completes only on a confirmed outbound crossing.
- **`ch3.lane`'s stored value is `held`** (the card said `hold`).
- **Failure.** Below 30% fleet strength in `line` or `cover`, or on timeout, the operation ends in `broken`. Full flagship strain in `cover` or `withdraw` leads to `overrun`. Retry re-enters the failed step.
- **Balance target.** The staged check in `packages/sim/chapter4-battle.test.mjs` compares an idle pilot with a pilot who marks and fires. The latter should break the line and cover the withdrawal well inside the clock.
- **Ivanova's registry window is not closed.** Her `untilFlag` would require every mention of her in the chapter 3 missions and the arcs to sit in a gated hail (`canon-speakers.test.mjs`). `canon.ivanovaWounded` is still set in `cover.enter`, and her 4.3 lines are gated on it.

## Card: 4.4 Between the Darkness and the Light

| Field | Value |
|---|---|
| id | `ch4-darkness-light` (new) |
| chapter | 4 |
| canon | event: Ivanova leads the White Star fleet against Earthforce destroyers built with Shadow technology; her White Star is crippled and she is gravely wounded; Sheridan is freed from Clark's people the same day · episode: *Between the Darkness and the Light* · year: 2261 |
| kind | campaign |
| offer | **Ivanova**, Command (`epsilon/station`, zone `command`), approach `person`. Gate: `side-proxima` resolved, year 2261 |
| directors | Ivanova (in person, then the fleet channel and open channel); Marcus Cole (her bridge, fleet channel; **register `marcus` first**); Bester (Corps relay, the fork); Franklin (message, the fork) |

**Site.** Sol's outer system, an Earthforce staging point beyond the gate (canon location uncertain; see the list at the end). Until a separate marker exists, the battle runs at a marker 25 km from Sol's gate.

**Brief.** Job: fly with Ivanova's White Stars against Clark's new destroyers and mark their weak points for the fleet. Success: the destroyers are broken and the fleet comes home. Failure: the White Star line is broken.

**Nodes**

| # | Node | Objective | Where | Spawns / notes |
|---|---|---|---|---|
| 1 | `muster` | choice (Continue) | `at epsilon/station` (zone `command`) | — |
| 2 | `leg` | travel to the staging marker, radius 1500 m | `sol` | `fleet`: 5 × `white-star` "White Star" friendly, **mortal**, crew `veteran`; `flagship`: 1 × `white-star` "White Star (Ivanova)" friendly, invulnerable (canon ship). Earned support: 1 × `artemis` "Marrow Point" if `side.proxima` = `surrendered` (her XO comes back, mortal) |
| 3 | `line` | **fleet battle** (engine item 1): destroy group `hybrids`; `battle:{allies:['fleet','flagship','support'],enemies:['hybrids','wing']}`; `failWhen: {battleBelow:{side:'allies',fraction:0.3}}`; timeout 600 | `sol` | `hybrids`: 4 × `omega-hybrid` "Earthforce destroyer" hostile, mortal, `attackGroup:'fleet'`. `wing`: 3 × `starfury` "Clark-loyal Thunderbolt" hostile, `attackGroup:'fleet'`, then event `second-wing` (elapsed 90 s) 3 more. **Designation** (engine item 2) on: the pilot's scan lock on a destroyer for 6 s at ≤ 2500 m marks its weak point for 25 s: the White Stars focus it and it takes ×1.6 damage. Event `cripple` (trigger `hull` of `hybrids` at fraction 0.45, or elapsed 300 s, whichever first): **cripple** effect (engine item 3) on `flagship` by the nearest living `hybrids` ship; then `retarget` group `wing` onto `flagship` |
| 4 | `cover` | **cover ward** `flagship` (engine item 3) until group `hybrids` is destroyed; `failWhen: {any:[{battleBelow:{side:'allies',fraction:0.3}},{wardStrained:'flagship'}]}` | `sol` | the battle goes on; Marcus on the channel; fighters go for the drifting flagship |
| 5 | `pod` | choice, **Fork** (comms) | `sol` | the last destroyer is disabled, not destroyed (engine item 3 cripple on it, no ward); its spine holds a telepath wired into the ship |
| 6a | `franklin` | dock (cargo `telepath-pod` aboard) | `epsilon/station` | — |
| 6b | `corps` | wait 20 s (a Corps transport jumps in and takes the pod) | `sol` | `corpsShip`: 1 × `hyperion` "Psi Corps transport Ninth Hour" friendly, invulnerable, route `jumpOut` |
| 7 | `home` | choice (Continue) | `at epsilon/station` | Sheridan is free (news) |

Fight: the biggest battle in the game so far, and it can be lost. Six White Stars against four destroyers and six fighters, every hull mortal except Ivanova's. Left alone, the fleet loses on most seeds (engine item 1 test). The pilot turns it by marking weak points under fire and pulling fighters off the line; then the scripted hit on Ivanova changes the job to covering her ship until the last destroyer falls.

**Scenes**

*muster* (Command)
> Ivanova is in C&C with the White Star roster on every screen and a cold cup of something at her elbow.
> **Ivanova:** "Clark's built new destroyers. Earthforce hulls, Shadow skin. They eat White Stars. I'm taking the fleet to meet them before they get the chance." She looks at your file. "You've got good eyes and a ship nobody bothers to shoot first. I want both."
> If `ch3.lane` = `hold` (check the stored value when building): "You held a line for me once. Same job. Bigger line."
> **Ivanova (signature):** "There's always a boom tomorrow." A beat. "Today, actually."
> [Continue]

*leg* (fleet channel)
> **Marcus (fleet channel):** "Captain, welcome aboard, in the loose sense. Commander Ivanova asks that you fly where she can see you. I ask that you fly where I can't, so I have one less thing to worry about."
> If `side.proxima` = `surrendered`: **Lt. Cmdr. Okafor:** "Marrow Point. You let us go home. We came back. Don't make a speech about it."

*line* (open channel, then fleet channel)
> Four shapes come round the staging buoy. Earthforce lines, but the plating is black and it moves.
> **Ivanova [allowlist, pivot]:** "I am Death Incarnate, and the last living thing that you are ever going to see."
> **Ivanova (fleet channel):** "White Stars, pairs. Civilian, get a lock on their weak spots and feed it to us. We hit what you mark. Don't make me guess."
> On the first designation: **Marcus:** "Marked. Lovely. Everybody, the one with the target on its forehead."
> At allied strength below half: **Ivanova:** "We're losing hulls. Mark faster or I start taking it personally."
> When a White Star is destroyed: **Marcus:** "White Star Four's gone." Nobody answers him.

*cripple* (event, the scripted hit)
> A destroyer turns its whole spine on the flagship. The beam goes clean through her. Ivanova's White Star rolls, lights out, and drifts.
> **Marcus (fleet channel):** "Commander's down. Commander's down. Bridge is — " The channel holds static, then: "I've got the conn. She's alive. Somebody keep those fighters off us, and I mean now."

*cover* (fleet channel, about every 20 s)
> **Marcus:** "We're a lovely target. Big, slow, and sentimental."
> At ward strain over half: **Marcus:** "Captain, they're inside our guns. I'd be grateful. Eternally, possibly briefly."
> When `hybrids` falls: **Marcus:** "That's the last of them. Fleet, form on us. We're taking her home."

*pod* (comms; the last destroyer drifts, disabled)
> Your scanner opens the destroyer's spine. There's a person in it. A woman, wired in, still breathing.
> **Bester (Corps relay):** "That is a Corps telepath, Captain, and Clark put her in that coffin without asking us. I want her back. All of them. You'll find the Corps knows how to say thank you."
> **Franklin (message):** "Bring her to me. I don't care whose badge she wore. I'll get her out of that thing, and then she can decide who she belongs to."

**Fork: the woman in the spine**

| Option | Card | Consequence |
|---|---|---|
| ◇ Bring her to Franklin on Babylon 5 | 0 cr · Civilian +8 · ◇ · Franklin remembers | `franklin`: dock with the pod aboard. She chooses for herself when she wakes |
| ◆ Hand her to Bester's transport | +300 cr · ◆ · Alfred Bester remembers | `corps`: Ninth Hour takes the pod. The Corps says thank you |

Why ◆ for Bester, although Bester helped Sheridan here. In canon Bester helps free Sheridan and wants the wired telepaths out of Clark's ships (among them Carolyn, whom he loves). Rescuing her is not the ambition; **custody** is: giving a telepath to the Corps serves the Corps' own agenda (camp rule: Psi Corps and Bester are ◆ "even when it is lawful or ordered", the same as `ch3-ship-of-tears/manifest/bester`). Handing her to a doctor who will let her choose serves the telepaths evading the Corps (◇, `psi_resistance`). Nobody in the scene is wrong; Bester's line is sincere.

**Patron-camps entries:** `ch4-darkness-light/pod/franklin` serves `psi_resistance` (vorlon); `/pod/corps` serves `psi_corps` (shadow).

*franklin* (Babylon 5 medlab, on docking)
> **Franklin (message):** "She's out. She asked what year it is and then she asked who won. I told her we're still finding out."

*corps* (comms)
> **Bester (Corps relay)** “Ninth Hour has her, Captain. I’ve made a note of your kindness. We keep very good records.”

*home* (Command)
> The news crawl on every screen says one thing: Sheridan is free. The White Stars come home fewer than they left.
> **Marcus (fleet channel, docking):** "She's in medlab. Franklin says 'stable' the way people say 'probably'."
> [Continue]

**After action.** "The destroyers are broken. Ivanova's White Star made it home with Marcus at the conn; she is in medlab." Plus by the fork: "The woman from the spine is in Franklin's care." / "The Corps has her." **Failure aftermath** (restart offered by the retry step): "The White Star line broke. The fleet ran for the gate, and Clark's destroyers own the sky."

**Rewards.** 1000 cr (plus fork credits). Minbari reputation +3 (the Rangers log the hull), Earth reputation +2. Gear: none (KISS). **Flags.** `ch4.darkness` = `franklin`|`corps` → 5.1 (the telepaths in Brown Sector: she is among Byron's people, or she is not), 5.3 ledger page 3. Canon flag `canon.ivanovaWounded` set in `cover.enter` (after the cripple): closes Ivanova's registry window (her registry entry gets `untilFlag: canon.ivanovaWounded`) so no later 2261 scene gives her a live line. `ch4.flagshipCovered` = `clean`|`close` (set to `clean` in `cover.enter`; an event whose `when` is the ward strain past half, a second `ward` threshold of engine item 3, sets `close`) → 4.4 close (one narration line).

```json experience
{
  "missionId": "ch4-darkness-light",
  "nodes": {
    "muster": {"playerJob": "dialogue", "maxSeconds": 60},
    "leg": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 420, "threatOwner": "none"},
    "line": {"playerJob": "destroy", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [ 0, 45 ], "maxDeadAirSeconds": 20, "maxSeconds": 420, "threatOwner": "shared"},
    "cover": {"playerJob": "escort", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [ 0, 20 ], "maxDeadAirSeconds": 20, "maxSeconds": 240, "threatOwner": "shared"},
    "withdraw": {"playerJob": "intercept", "maxSeconds": 240, "threatOwner": "shared"},
    "pod": {"playerJob": "choice", "maxSeconds": 60},
    "franklin": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 420},
    "corps": {"playerJob": "other", "maxSeconds": 120, "threatOwner": "none"},
    "home": {"playerJob": "dialogue", "maxSeconds": 60},
    "homeward": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 420},
    "broken": {"playerJob": "choice", "maxSeconds": 60},
    "overrun": {"playerJob": "choice", "maxSeconds": 60}
  }
}
```

```json threads
{
  "missionId": "ch4-darkness-light",
  "memorableMoment": "Ivanova's challenge goes out on the open channel, your marks turn four black destroyers into targets, and then a beam goes through her ship and Marcus takes the conn while you keep the fighters off her.",
  "plants": [
    {"flag": "ch4.darkness", "meaning": "the telepath from the destroyer's spine went to Franklin or to the Corps", "payoff": "4.5 `chorus`: a Resistance Starfury helps (franklin) or one hunter is recalled (corps); ch5: 5.1 Brown Sector (she is among Byron's people or not), 5.3 ledger page 3"},
    {"flag": "canon.ivanovaWounded", "meaning": "Ivanova's White Star crippled, Ivanova gravely wounded", "payoff": "closes Ivanova's live lines; 4.5 close (Marcus)"},
    {"flag": "ch4.flagshipCovered", "meaning": "how close the fighters came to the drifting flagship", "payoff": "4.5 close: Marcus's last line"}
  ],
  "payoffs": [
    {"flag": "side.proxima", "from": "side-proxima", "how": "Marrow Point flies as earned support and Okafor speaks (`leg`)"},
    {"flag": "ch3.lane", "from": "ch3-severed-dreams", "how": "Ivanova: you held a line for me once (`muster`)"}
  ],
  "secret": null
}
```
