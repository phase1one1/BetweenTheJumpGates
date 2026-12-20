# ch5-fall (built 2026-12-05)

Live version 10 stages the two farewell escorts above the station. They follow the President’s White Star toward its own jump point while Babylon 5’s honour wing returns to the station.

Built from the accepted plan `docs/plans/chapters/ch5-season5.md`; the card below is the plan's, and where it and `content/missions/chapter5.mjs` differ, the content wins. Built deviations:
- The crewless line is two groups: `crewless` (2 Octurion, the current hull for the retired Primus, and 1 Vorchan, on the fleet) and `raiders` (2 Vorchan, on the Narn cruisers). The drones are `drones` (on the flagship), and the event waves `drones2` (flagship) and `drones3` (fleet). `line` succeeds by `down` on crewless, raiders and drones.
- The Drazi Sun-Hawks (group `drazi`) are mortal allies in the battle measure (owner 2026-12-05). The mortal `bombardment` group is the 2 Narn heavy cruisers. Green Ninth’s escort is a Drazi Sun-Hawk.
- Earned support defends rather than attacks (its targets spawn a node later): the Ranger wingmate defends the flagship, Green Ninth’s escort defends the Narn cruisers.
- The flagship spawns held, with its route to the descent corridor ending in `jumpOut`; `descent` releases it. It flies at 150 m/s, the speed of the fleet's slowest ships (the Narn heavy cruisers).
- The coda's farewell flight is 7.5 km at 100 m/s (v12).
- The original three groups decide the battle. Defeat follows at less than 30% allied strength, full flagship strain, or the 720-second deadline. The later fighters cease fire on descent. The four honour fighters at Epsilon return to Babylon 5 when the White Star leaves.
- After `crowning` the pilot flies home (`months`, a dock); a save that already has `ch5.forward` (finished the campaign as Objects at Rest) branches to `replayEnd` there instead of the coda.
- The lost line (`broken`) writes the same canon flags: the President goes down by another road and Londo is still crowned.
- Coda: Marcus is named in the `pageDead` page text (he is registered to 2261, so not a 2262 voice); every existing ledger voice keeps its page. `pageYear` holds the woman from the spine (2) and Garibaldi told; `pageYearMore` Garibaldi kept, the palace, and Vir on the new Emperor (reads `canon.londoEmperor`); `frame2262` gains the ISN border line (reads `canon.centauriWithdrawn`).
- The White Star commission (`white-star.mjs` rangerChoices) also counts `ch5-fall` / `who`.
- Authored battle site `fallOrbit` (exported, registered in mission-pacing.test.mjs); the dark ship holds in the shadow of `centauri_prime-moon`.

## 5.4 The Fall of Centauri Prime (chapter and campaign finale)

| Field | Value |
|---|---|
| id | `ch5-fall` (new; never used in code) |
| chapter | 5 |
| canon | event: the Narn and Drazi bombard Centauri Prime after the raids; Sheridan and Delenn go to Centauri Prime and are held there; the Regent dies; Londo Mollari becomes Emperor and takes Centauri Prime out of the Alliance; what steers the crewless ships stays hidden. Coda: G'Kar and Lyta leave; Garibaldi marries Lise and leaves for Mars; Sheridan and Delenn leave for Minbar · episodes: *The Fall of Centauri Prime*; *Objects in Motion*, *Objects at Rest*; frames after *Sleeping in Light* · year: 2262 |
| kind | campaign (chapter and campaign finale) |
| offer | **Sheridan**, Blue Sector (`epsilon/station`, zone `blue`), approach `person`. Gate: `ch5-movements` resolved, year 2262 |
| directors | Sheridan (in person, then the fleet channel); Delenn (flagship, fleet channel); Lennier (flagship bridge, fleet channel); Garibaldi (in person at `muster`, depending on `ch5.flask`); Court attaché Teodor Mavelli (original, for the Regent's court; the fork); Warleader Na'Kesh (original, Narn heavy cruiser) and Warleader Ghorvat (original, Drazi Sun-Hawk) on the open channel; Vir (message from Centauri Prime); Londo (the open channel, the crowning address); in the coda, the speakers of today's `ch5-objects-at-rest` |

**Site.** Centauri Prime orbit (`centauri_prime`). The battle marker sits above the night side, on the gate side, 6 km from the planet. With the several-bodies feature (spec "Systems: several bodies and a configured star each"), Centauri Prime gets a **moon** about 8 km off the battle marker, and the dark ship holds in its shadow. Until a second body exists, the dark ship holds 3 km behind the crewless line, as in 5.2.

**Brief.** Protect the Alliance line and escort the President through the descent corridor. A successful escort pays 1,500 cr per eligible pilot and earns Narn, Drazi and Minbari regard. If the line breaks, return for 500 cr. Both routes continue through the farewell and grant the Minbari hull licence.

**Nodes**

| # | Node | Objective | Where | Spawns / notes |
|---|---|---|---|---|
| 1 | `muster` | choice (Continue) | `at epsilon/station` (zone `blue`) | — |
| 2 | `conduct` | choice, **Fork** (the docking bay, before launch) | `at epsilon/station` | — |
| 3 | `approach` | travel to the battle marker, radius 1500 m | `centauri_prime` | `flagship`: 1 × `white-star` "White Star (the President)" friendly, **invulnerable** (canon: Sheridan, Delenn, Lennier aboard), anchored behind the line. `fleet`: 4 × `white-star` "White Star" friendly, **mortal**, crew `veteran`. `bombardment`: 2 × `gquan` "Narn heavy cruiser" + 2 × `sun-hawk` "Drazi Sun-Hawk" friendly, **mortal**, in low orbit. Effect on enter: `bodyStrike` `kind:'bombard'`, transient, `by:'bombardment'` (built in 5.3). Earned support (spawn `when`): 1 × `white-star` "Ranger escort" if `ch5.conduct` = `rangers`; 1 × `sun-hawk` "Green Ninth's escort" if `ch5.convoy` = `clean` |
| 4 | `line` | Disable or destroy `crewless`, `raiders` and `drones`. Protect the flagship and the allied line. | `centauri_prime` | Two Octurions and three Vorchans, three fighters and an optional masked controller. The controller can call three fighters at 70 and 140 seconds. Driving it off disables every deployed wave. |
| 5 | `descent` | escort `flagship` to the descent marker at the planet's limb, radius 1200 m, `minSurvivors:1` | `centauri_prime` | the flagship's route goes to the marker with `jumpOut` (it goes down out of sight). The remaining crewless ships stop firing before the flagship moves. A voice about every 15 s |
| 6 | `crowning` | Continue after the open channel | `centauri_prime` | Record the coronation and Centauri withdrawal. One surviving White Star opens a shared point for the others and the Narn and Drazi ships. Without a White Star the survivors use the gate. |
| 7 | `departures` … `frameLast` | **the coda** (moved from `ch5-objects-at-rest`, same node and choice ids): `departures`, `farewell`, `escort`, `return`, `pageStart`…`pageDeadMore` plus the new `pageYear`/`pageYearMore`, `forward` (**Fork**), `frame2262`, `frameCoriana`, `frameStation`, `frameLast` | `epsilon` | Dock at Babylon 5 in `months` after `crowning`. Continue to `departures` unless `ch5.forward` is already set, in which case `replayEnd` closes the mission. |

**Fight.** The largest scene in the game: up to 22 mission hulls above a burning planet. The fleet, the Narn and the Drazi are mortal and evenly matched with the crewless line, which keeps fresh drone wings coming while the dark ship stays. If the pilot does nothing, the fleet loses on most seeds (item 1 test).

The battle score starts as the line engages. The pilot can take these actions in any order.
1. **Designate** crewless capitals from within 2.5 km by holding them ahead for six seconds.
2. **Find and unmask** the optional controller with a nine-second forward lock. Delenn recognizes the contact on the first successful designation. An early mark suppresses the scanner hint. Drive it away to shut down its fighters.
3. **Keep fighters off the President's ship.** Its strain bar fails the node if it fills.

When the dark ship jumps, the whole crewless line dies at once. That is the battle's turn and the shot the finale is built for: a dozen Centauri hulls going dark together over a burning world.

**Why canon holds.** The President reaches the palace even if the Alliance line breaks. The visit, detention, Regent’s death, coronation and withdrawal from the Alliance still happen. The damaged controller withdraws before it can be destroyed.

**Exception to spec 3.1 rule 5 (to record when the owner accepts it).** This is the same exception as 4.3:
- The White Stars of the fleet (unnamed), the Narn and Drazi bombardment ships (unnamed), the crewless warships and the drones are **mortal and evenly matched**, and losing the battle fails the mission.
- The President's flagship stays invulnerable (a canon ship with Sheridan, Delenn and Lennier aboard). Covering it fails by strain, never by damage (item C4).
- The dark ship is an original ship, so it is not invulnerable. It is **shrouded**: unhittable until a pilot unmasks it, then mortal down to `withdrawAt`, when it leaves (items C1, C2). That keeps rule 5's "invulnerability never for original ships" intact while keeping the canon secret.

**Scenes**

*muster* (Blue Sector)
> Sheridan has his jacket off and a star chart of the Centauri border on the desk, held flat by a cold coffee cup and a Minbari paperweight.
> **Sheridan:** "The Narn and the Drazi are bombing Centauri Prime. They didn't ask the Alliance and they didn't ask me. Those raiders were Centauri ships with nobody aboard, and somebody wants us at each other's throats." He taps the chart. "Delenn and I are going down there to talk to whoever's still in charge. The fleet goes with us. You've seen these things up close. I want you there."
> If `ch5.flask` = `told`: **Sheridan:** "Michael isn't coming. He and I had a long talk. He's taking some time." If `kept`: **Garibaldi,** in the doorway, too cheerful: "I'll be on the comm. Somebody's got to mind the store."
> If `ch5.pod` = `inquiry`: **Sheridan:** "That thing you pulled out of the courier? The inquiry says it's grown, not built. Keep that in mind when you're up there."
> [Continue]

*conduct* (docking bay)
> A Centauri in court colours is waiting at your ship, with a sealed packet and a courtier's smile that doesn't move.
> **Court attaché Teodor Mavelli (original):** "Captain. The Regent's court guarantees safe passage over Centauri Prime to neutral captains. Fly under our conduct and our ships will know your hull as a friend's. The court asks only that you tell the palace what you see up there. It pays its friends." He names a sum.
> **Lennier (message, from the flagship):** "Captain. Delenn asks if you will fly under Ranger colours with us. She says it is not an order. I am to add that she would like it very much."

**Fork: whose colours** (`conduct`)

| Option | Card | Consequence |
|---|---|---|
| ◇ Fly under Ranger colours with Delenn's fleet | 0 cr · ◇ · Delenn remembers | A Ranger White Star flies as your wingmate. You fly as one of the fleet |
| ◆ Take the court's conduct and its fee | +500 cr · ◆ · the Regent's court remembers (no contact; flag only) | You fly alone, paid well, reporting to a palace that isn't what it seems |

Why ◆ even though the conduct is lawful and Centauri. By the camp rule, serving the Drakh and those who serve them is ◆ "even when it is lawful or ordered". In 2262 the Regent's court is held by the Drakh (canon: the Regent wears a Keeper). Nobody in the scene knows that. The attaché is sincere about the fee, and Delenn's request is not an order. Both options are something a decent captain might pick, so this is order against ambition, not good against evil. Neither choice changes the canon events below. The court's conduct buys no safety in the fight: the crewless ships ignore court promises, so the only gameplay difference is the Ranger wingmate.

**Patron-camps entries:** `ch5-fall/conduct/rangers` serves `rangers` (vorlon); `/conduct/court` serves `drakh` (shadow; **new actor**, see the registries); `ch5-fall/forward/who` serves `delenn` (vorlon); `/forward/want` none (as for `ch5-objects-at-rest`).

*approach* (fleet channel, then the open channel)
> Centauri Prime fills the window, night side first. The night side is full of small lights that should not be there. The Narn and Drazi ships hang above it in a ragged line, and every few seconds one of them fires down.
> **Delenn (fleet channel):** "Captain, the President has asked the Narn and the Drazi to hold their fire while we go down. They have not yet answered. That, too, is an answer."
> **Warleader Na'Kesh (original, open channel):** "Alliance fleet, Narn heavy cruiser G'Sorra. We have waited a hundred years to fire on this world. We can wait for a President. Not for long."
> **Vir (message, from Centauri Prime):** "Captain, it's Vir. I'm— I'm in the palace. Mostly under a table. Please tell the President the people in the city didn't do this. Most of them don't even know what 'this' is."
> If `ch5.conduct` = `rangers`: **Ranger escort:** "Captain, I am on your wing. Delenn's orders. She was specific."

*line* (open channel, then the fleet channel)
> Behind the planet's limb, ships rise into the light: Centauri warships, Primus and Vorchan, in battle line. Their running lights are on and their channels are dead.
> **Sheridan (fleet channel):** "All ships, this is Sheridan. Those aren't Centauri crews. There's nobody aboard. Fire at will, and protect the Narn and Drazi ships. I don't care how angry they are, they're ours."
> **Lennier (fleet channel):** "Captain, the President asks that you mark targets for the fleet. I ask that you also watch the moon. Something is there that our sensors decline to see."
> On the first designation: **Lennier:** "Marked. The fleet will attend to it."
> **Your scanner** at 24 seconds if the controller remains unidentified. “Unresolved contact in the moon’s shadow. Select it within 2.5 km and keep it ahead for nine seconds to unmask it.”
> When `wave2` comes: **Warleader Ghorvat (original, Drazi):** "More wings! From nothing! Who builds wings from nothing?"
> When the dark ship is unmasked: **Delenn (fleet channel):** "I have seen ships like that once, at the end of the war. I had hoped not to see them again. Fire on it. All of you."
> At allied strength below half: **Sheridan:** "We're bleeding. Whatever's behind that moon, find it and hurt it, and do it now."
> When a White Star is destroyed: **Lennier:** "We have lost the Anla'shok of White Star Seven." Nobody answers him.
> At ward strain past half: **Lennier:** "Captain, they are inside our guns. The President is pretending not to notice. I am not."

*fled* (event: the dark ship withdraws)
> The dark ship turns away from the moon and opens a jump point inside its own shadow. Then it is gone.
> Every crewless ship over Centauri Prime goes dark in the same second: lights, drives, guns. A dozen Centauri hulls tumble slowly, side-on to the sun.
> Hail burst (`hailBurst`, about 1.5 s apart): **Narn heavy cruiser:** "They've stopped!" · **Drazi Sun-Hawk:** "Dead! All dead! Nobody shot them!" · **White Star Three:** "Confirm, no power on any hull." · **Narn heavy cruiser:** "What did that?"
> **Sheridan (fleet channel):** "Hold your fire. Hold your fire. Let 'em drift. Captain, I'm going down. Take us to the corridor."

*descent* (fleet channel, about every 15 s)
> **Delenn (fleet channel):** "John has asked me to say that he is not nervous. I am to say it twice."
> **Lennier (fleet channel):** "Descent corridor in sight. Captain, the President thanks you for flying with us. We will take him the rest of the way."
> **Sheridan (fleet channel):** "If this goes badly, tell Lochley I left her the good coffee. She'll know where."
> At the marker: the flagship's shuttle drops into the cloud over the burning capital and the channel goes quiet.

*crowning* (the open channel, days later)
> Days later, the palace releases the President and Delenn. The Regent is dead.
> Every channel over Centauri Prime carries the same picture: Londo Mollari, in white, in the palace.
> **Londo (open channel):** "People of the Republic. The Alliance we joined has set fire to our cities. Very well. We have learned the lesson it came to teach. As of today, Centauri Prime leaves the Interstellar Alliance. We will rebuild alone." A pause that is a little too long. "We have done it before."
> The order goes out for the surviving ships to withdraw. The dead Centauri hulls are still tumbling in orbit when you leave.
> If `ch5.conduct` = `court`: a sealed court packet waits in your mail. It holds your fee and a line in a careful hand: "The palace remembers its friends."
> Fly home. Months later, Babylon 5 calls you back to the station. A pilot who already made the final choice skips the farewell on replay.

*the coda.* Today's `ch5-objects-at-rest` nodes and text, moved unchanged except for:
- **`departures`** gets one voice (cap 3; it has 2): if `ch5.flask` = `kept`: **Garibaldi:** "Lise says no more secrets. I said I'd start with the small ones. You were one." The opening line gains: "Since Centauri Prime, the station is emptying of people you know."
- **`farewell`**: Delenn's first line gains: "After Centauri Prime, John needs to leave a place quietly, for once."
- **`pageYear` and `pageYearMore`** are new. "Delenn's slate: the last year." They sit between `pageAskedMore` and `pageDead`, with at most three voices each:
  - `pageYear`: the woman from the destroyer's spine (`ch4.darkness`: `franklin`: "She chose. She chose Byron's people, then she chose to live." / `corps`: "The Corps took her home. Bester signs her reviews too."); Garibaldi (`ch5.flask`: `told`: "Sober a month at the wedding. He raised a glass of water to you." / `kept`: "Sober at the wedding. He looked at you once, and that was the thank-you.")
  - `pageYearMore`: the palace (`ch5.conduct` = `court`: "Someone in the palace still has your name."); fixed line: "The last year was short. They always are."
- **`pageDead`**: the Byron `dossier` voice moves to `pageDeadMore`, replacing `ch3.patronRoute` there. Third Mercy moves to `pageWarMore`. Marcus takes the free slot in `pageDead` (`canon.marcusDied`): "Marcus Cole. A Ranger. Delenn wrote his name and nothing else." The writer re-balances the pages under the 3-voice cap and reports where each line went.
- **`frameLast`**, `frameStation`, `forward`: unchanged, with the same choice ids (`who`, `want`) and the same flag `ch5.forward`.

**After action.** The President and Delenn returned from the palace. Londo Mollari is Emperor, and Centauri Prime has left the Alliance. If the line broke, the pilot’s log records that the President reached the palace by another route.

**Rewards.** 1500 cr, plus the fork's credits. Narn reputation +2, Drazi +2, Minbari +3. The coda's existing rewards are kept: the ◇ White Star licence or the ◆ Nial licence and 1,500 cr, and the Minbari vendor licence level 4 from `ch5-objects-at-rest`. **Flags.**
- `ch5.conduct` = `rangers`|`court` → `crowning`, `pageYearMore`.
- `ch5.presidentCovered` = `clean`|`close` → one narration line in `descent` ("The fighters came within a hundred metres of the President's ship. Lennier will never mention it.").
- Canon flags `canon.centauriWithdrawn` and `canon.londoEmperor` (in `crowning.enter`).
- `ch5.forward` (the coda, unchanged); campaign complete.

```json experience
{"missionId": "ch5-fall", "nodes": {"muster": {"playerJob": "dialogue", "maxSeconds": 90}, "conduct": {"playerJob": "choice", "maxSeconds": 60}, "approach": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 45, "maxSeconds": 600, "threatOwner": "none"}, "line": {"knownGap": "The legacy aimer lost 2/2 focused runs. The skilled pilot marked twice per run and survived 1/2. Allies resolved the other fight after pilot loss. Track pilot survival separately from fleet success.", "playerJob": "destroy", "withoutPlayer": "failure", "withPlayer": "success", "firstContactSeconds": [ 5, 30 ], "maxDeadAirSeconds": 15, "maxSeconds": 600, "threatOwner": "shared"}, "descent": {"playerJob": "escort", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 20, "maxSeconds": 180, "threatOwner": "none"}, "crowning": {"playerJob": "dialogue", "maxSeconds": 90}, "months": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 420, "threatOwner": "none"}, "replayEnd": {"playerJob": "dialogue", "maxSeconds": 90}, "broken": {"playerJob": "dialogue", "maxSeconds": 90}, "departures": {"playerJob": "dialogue", "maxSeconds": 90}, "farewell": {"playerJob": "dialogue", "maxSeconds": 90}, "escort": {"playerJob": "escort", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 25, "maxSeconds": 240, "threatOwner": "none"}, "return": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 180, "threatOwner": "none"}, "pageStart": {"playerJob": "dialogue", "maxSeconds": 90}, "pageStartMore": {"playerJob": "dialogue", "maxSeconds": 90}, "pageWar": {"playerJob": "dialogue", "maxSeconds": 90}, "pageWarMore": {"playerJob": "dialogue", "maxSeconds": 90}, "pageRoad": {"playerJob": "dialogue", "maxSeconds": 90}, "pageRoadMore": {"playerJob": "dialogue", "maxSeconds": 90}, "pageAsked": {"playerJob": "dialogue", "maxSeconds": 90}, "pageAskedMore": {"playerJob": "dialogue", "maxSeconds": 90}, "pageYear": {"playerJob": "dialogue", "maxSeconds": 90}, "pageYearMore": {"playerJob": "dialogue", "maxSeconds": 90}, "pageDead": {"playerJob": "dialogue", "maxSeconds": 90}, "pageDeadMore": {"playerJob": "dialogue", "maxSeconds": 90}, "forward": {"playerJob": "choice", "maxSeconds": 90}, "frame2262": {"playerJob": "dialogue", "maxSeconds": 60}, "frameCoriana": {"playerJob": "dialogue", "maxSeconds": 60}, "frameStation": {"playerJob": "dialogue", "maxSeconds": 60}, "frameLast": {"playerJob": "dialogue", "maxSeconds": 60}}}
```

(The writer lists every ledger node, the `More` nodes included, in the built card's block, as in `ch5.md`.)

```json threads
{
  "missionId": "ch5-fall",
  "memorableMoment": "Over a burning Centauri Prime you hold a scan lock on a shadow behind the moon until it becomes a ship; it runs, and a dozen crewless Centauri warships go dark in the same second while the President's White Star turns for the clouds.",
  "plants": [
    {"flag": "ch5.conduct", "meaning": "flew under Ranger colours or under the Regent's court conduct", "payoff": "crowning (the court packet), pageYearMore"},
    {"flag": "ch5.presidentCovered", "meaning": "how close the fighters came to the President's ship", "payoff": "one narration line at descent"},
    {"flag": "canon.londoEmperor", "meaning": "Londo is Emperor; Centauri Prime has left the Alliance", "payoff": "campaign close"},
    {"flag": "ch5.forward", "meaning": "who (White Star commission) or want (Nial licence and purse)", "payoff": "frameStation, frameLast"}
  ],
  "payoffs": [
    {"flag": "ch5.flask", "from": "ch5-ragged-edge", "how": "Garibaldi at muster, departures and pageYear"},
    {"flag": "ch5.convoy", "from": "ch5-ragged-edge", "how": "Green Ninth's escort as earned support (clean)"},
    {"flag": "ch5.pod", "from": "ch5-movements", "how": "Sheridan at muster: the pod is grown, not built"},
    {"flag": "ch4.darkness", "from": "ch4-darkness-light", "how": "the woman from the spine on pageYear"},
    {"flag": "canon.marcusDied", "from": "ch4-endgame", "how": "Marcus on pageDead"},
    {"flag": "ch1.report", "from": "ch1-firing-line", "how": "coda, unchanged (pageStart, frame2262)"},
    {"flag": "ch4.coriana", "from": "ch4-into-the-fire", "how": "coda, unchanged (frameCoriana)"}
  ],
  "secret": null
}
```
