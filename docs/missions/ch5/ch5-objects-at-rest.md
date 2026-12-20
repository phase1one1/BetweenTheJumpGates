# 5.3 · Objects at Rest (`ch5-objects-at-rest`)

**Retired 2026-12-05** (version 6, `retired:true`): its nodes, choice ids and flag are now the coda of [`ch5-fall`](ch5-fall.md). Never offered again; stored runs finish with their stored definition.

Copied from the design card when the mission was built (2026-12-03, version 1). The card below is the design; **Build notes** says where the build differs and why.

## Build notes

- Each ledger page is two Continue nodes (`pageX`, then `pageXMore`, the fixed line): a node holds at most three voices, and every page has more than three flag variants. A node whose voices all read unset flags shows its text alone (tested).
- Changes inside the ledger to fit the registry and the voice cap: Elric is not named after 2259 ("No word from the technomages"); Shaal appears at `farewell`, not on `pageRoad`; Byron (`ch5.byron`) is on `pageDead`; Marrow Point and Ada's ward are not on `pageDead` (no room; `side.proxima` is read by no chapter 5 line yet).
- The escort voices are timed events (contract item 1) at 2, 18, 34, 50 and 64 s; the White Star flies 7.5 km at 100 m/s from the station out past the Epsilon gate (about 75 s) and jumps (`gateDeparture`). The escort cannot fail (`onFailure` is `gate`).
- G'Kar does not speak: he is in the narration and the Declaration recording (the pivot), so his registry entry is unchanged. Lennier is registered to 2262 for his one line.
- `frameLast` does not quote "What do you want?" (Morden's signature phrase, which only Morden may speak): "Asked who you are…" / "Asked what you want…".
- Rewards: a Minbari level 4 licence (the Nial) on success for both options; "Who I am" also qualifies for the White Star commission (`rangerQualified` in `packages/sim/white-star.mjs` accepts this mission's `who`); "What I want" pays 1,500 cr.

## Design card


| Field | Value |
|---|---|
| id | `ch5-objects-at-rest` (replaces the planned `ch5-objects-in-motion`) |
| chapter | 5 |
| canon | event: the old crew leave Babylon 5 (G'Kar and Lyta, Garibaldi and Lise, Franklin); Sheridan and Delenn leave for Minbar, where the Alliance moves; Lennier fails Sheridan on the voyage and leaves the Rangers (not shown) · episodes: *Objects in Motion*, *Objects at Rest*; epilogue frames after *Sleeping in Light* · year: 2262 |
| kind | campaign |
| offer | **Delenn**, Blue Sector (`epsilon/station`, zone `blue`), approach `person`. Gate: 5.2 resolved |
| directors | Delenn, Sheridan, Lochley, Zack Allan, Garibaldi, Franklin, Lennier (fleet channel); Mara Venn (original) for the fork |

**Brief.** Job: fly in the escort when the President's White Star leaves Babylon 5, then come back for a last word. Success: you come back to the station. This mission cannot fail.

**Nodes**

| # | Node | Objective | Where | Spawns / notes |
|---|---|---|---|---|
| 1 | `departures` | choice (Continue) | `at epsilon/station` (Zócalo) | — |
| 2 | `farewell` | choice (Continue) | `at epsilon/station` (zone `blue`) | Delenn gives you the slate |
| 3 | `escort` | escort group `whitestar` to the Epsilon gate, radius 1200 m | `epsilon` | `whitestar`: 1 × `white-star` "White Star" (Sheridan and Delenn aboard), invulnerable, route `independent` at 100 m/s with `gateDeparture`. `rangers`: 2 × `white-star` friendly, invulnerable. `station`: Starfury honour wing, 4 × `starfury` friendly. No enemies; a voice about every 20 s |
| 4 | `gate` | wait 20 s | `epsilon` | the White Star jumps |
| 5 | `return` | dock | `epsilon/station` | — |
| 6 | `pageStart`, `pageWar`, `pageRoad`, `pageAsked`, `pageDead` | choice (Continue) ×5: the ledger of lives | `at epsilon/station` (zone `red`, dock desk) | each page at most three `when` voices plus one fixed line |
| 7 | `forward` | choice, **Fork** | `at epsilon/station` (zone `red`) | — |
| 8 | `frame2262`, `frameCoriana`, `frameStation`, `frameLast` | choice (Continue) ×4: epilogue frames | `at epsilon/station` | cannot fail |

Fight: none. A formation flight and a walk through the people you met.

**Scenes**

*departures* (the Zócalo, the last week)
> The station is emptying of people you know.
> G'Kar's table at the café has a book on it and nobody at it. He left on Tuesday, with Lyta. On the screen above it the Declaration recording loops, Sheridan's voice beginning it and G'Kar's finishing:
> **G'Kar [allowlist, pivot]:** "We are one. No matter the blood, no matter the skin, no matter the world, no matter the star. We are one."
> **Garibaldi,** carrying a crate with Lise's handwriting on it: "Mars. Can you believe it? Me, a businessman." He looks at the crate. "Don't answer that."
> **Franklin,** in passing: "Earth's offered me a department. Turns out I'm going to take it."
> [Continue]

*farewell* (Blue Sector)
> **Delenn:** "John and I leave for Minbar tomorrow. He asked for civilians in the escort, people who were here and weren't soldiers. I said I knew one." She gives you a slate. "And this. Read it after we have gone. Not before."
> **Sheridan,** from the doorway: "Don't make a ceremony of it. Lochley's already made one. There's bunting."
> If `side.body` = `rite`: Shaal is among Delenn's party and bows to you. If `claim`: she is there and does not look your way.
> [Continue]

*escort* (Epsilon, voices about every 20 s)
> **Babylon 5 traffic (Lochley):** "White Star, you are cleared to the gate. All traffic hold. All of it. I don't care who you are."
> **Zack Allan (security band):** "Honour wing's in position. First time I've seen this many Starfuries not shooting at anything."
> **Lennier (White Star bridge):** "Captain. The President thanks you for flying with us. We will take him the rest of the way." He hesitates. "Safely."
> **Sheridan (White Star channel):** "Five years. You know what I'll miss? The coffee. Nobody tell Garibaldi I said that."
> **Delenn (White Star channel):** "Captain, the station looks very small from here. I had not expected that."

*gate* (Epsilon)
> The gate opens. The White Star goes through, and the escort breaks away, and it is just traffic again.

**The ledger of lives** (Delenn's slate, read at the Red Sector dock desk where you started; five pages, each at most three `when` voices and one fixed line, so no new engine feature is needed)

| Page | Voices (each reads a flag; one line, alive or not, and what they think of you) | Fixed line |
|---|---|---|
| `pageStart` *Where you started* | Mara Venn and Jessa (`ch1.report`: "Jessa got her claim. Her hand works well enough to wave." / "Jessa never got her claim. She never forgot whose name was on the form."); Iona Vale (`ch1.ionaRegistered`); Tomas Rusk (`ch1.ruskHidden`, `ch4.testimony`: "Signed his own name. Sleeps at night." / "His record was cleaned. He wasn't.") | "The first page is short. It always is." |
| `pageWar` *The war years* | Kel'Rosh's people (`ch4.coopSurvivors`, `ch4.colony`); Ta'Ren and Ves'Tara (`ch2.berths`, `ch4.liners`, `ch5.restitution`); Ha'Rin and the clinic (`ch2.clinicOpen`, `ch4.longNight`) | "Some of these names you never learned. Somebody did." |
| `pageRoad` *People on the road* | Edda Pell and Elric (`ch2.navLog`, `ch2.elricGift`, `side.kindness`: "No word from Elric. There never is."); Oren Pell (`side.foundry`); Joss Harrow and Shaal (`side.pier`, `side.body`) | "You met most of these people once. Once was enough." |
| `pageAsked` *The ones who asked* | Neris Quill or Hadrik Sorel (`ch4.patronAnswer`, `ch3.blackGlassLost`: Quill "runs the Valens relief office under her own name now"; Sorel "is selling ships at Gorash. Ordinary ones."); Varo Senn (`ch5.pod`, `ch5.restitution`); Sera or the cadet (`ch5.sera`, `ch5.byron`; `ch5.remnant` adds "Someone in a hood still knows your hull.") | "Nobody's asking any more. You'll have to ask yourself." |
| `pageDead` *Your dead* | the remembrance names (`side.remembrance`, S8); Third Mercy and Last Light (`ch3.patronRoute`, `ch3.lastLightLost`); Marrow Point and Ada's ward (`side.proxima`, `ch3.lane`) | "Delenn wrote this page herself. You can tell from the hand." |

A page whose three voices all read unset flags (side stories never played) shows its fixed line alone.

*forward* (Red Sector, the dock desk)
> **Mara Venn:** "Two sets of papers came for you. This one's sealed, Minbari wax. This one's a licence and a credit chit with more zeroes than I've ever stamped." She doesn't push either one. "I've been at this desk since before your first report. Pick one. I've got a queue."

**Fork: what do you carry forward?**

| Option | Card | Consequence |
|---|---|---|
| ◇ "Who I am." Delenn's sealed commission | 0 cr · ◇ · Delenn remembers | A White Star commission: you fly for the Alliance, under the Rangers' eye |
| ◆ "What I want." The Nial licence and the purse | +1,500 cr · ◆ · Mara Venn remembers | Permission to buy a Nial, and money to start. You fly for yourself |

**Patron-camps entries:** `ch5-objects-at-rest/forward/who` serves `delenn` (vorlon); `/forward/want` none (the ◆ option remembers Mara Venn, not a Vorlon-camp contact).

**Epilogue: four frames** (Continue scenes in the same definition; original speakers and narration only; no canon character speaks after 2262 and no series line is quoted)

1. `frame2262` *That night, the dock desk.* **Mara Venn** puts your first report in her drawer (`ch1.report`: "You told the truth about that loader. I'd have done the same. Probably." / "You signed the company's version. I'd have done the same. That's what bothers me.") and turns the light off.
2. `frameCoriana` *2281, Coriana VI.* Narration: Coriana traffic logs an old White Star outbound past the planet, alone. It doesn't answer hails. A freighter crew report a light near it, and then it isn't there. By `ch4.coriana`: `stayed` or `line`: "Coriana keeps a list of the ships that held the liner lane in '61. Yours is on it." `stood`: "Coriana keeps a list of the ships that held the liner lane in '61. You were somewhere else that day, and the list says so." `wrecks`: "You were on Coriana's lane in '61. Your hold was full."
3. `frameStation` *2281, Babylon 5.* Narration and an **ISN anchor** (original): the station is decommissioned; the last crew leave; the charges go off and it comes apart quietly; the ships that came to watch turn their lights on. **ISN anchor:** "Five Babylon stations. Three blew up before they were finished, one vanished, and this one lasted. Nobody's building a sixth." (Original wording on purpose: the series' closing narration is not on the allowlist and is not paraphrased line for line.) If you took the commission, your White Star is in the watching line; if not, your own hull is.
4. `frameLast` *Your log.* One closing line by `ch5.forward` and `pullLeads`: "Who I am" and order: "You answered 'Who are you?' more often than not, and you meant it." "What I want" and ambition: "You answered 'What do you want?' more often than not, and you got some of it." Mixed: "You answered both questions. Most people never get asked." Campaign complete.

**After action.** The four frames are the after action. **Failure aftermath.** None; the mission always completes.

**Rewards.** ◇: **Licence: White Star** (purchase and service of the `white-star` hull; Ranger regard). ◆: **Licence: Nial** purchase permission and 1,500 cr. Every remembered contact is shown once more on the reward screen.

**Flags.** `ch5.forward` = `who`|`want` → `frameStation`, `frameLast`; campaign marked complete.

```json experience
{
  "missionId": "ch5-objects-at-rest",
  "nodes": {
    "departures": {"playerJob": "dialogue", "maxSeconds": 90},
    "farewell": {"playerJob": "dialogue", "maxSeconds": 90},
    "escort": {"playerJob": "escort", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 25, "maxSeconds": 240, "threatOwner": "none"},
    "gate": {"playerJob": "other", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 25, "maxSeconds": 30, "threatOwner": "none"},
    "return": {"playerJob": "travel", "maxDeadAirSeconds": 90, "maxSeconds": 180, "threatOwner": "none"},
    "pageStart": {"playerJob": "dialogue", "maxSeconds": 90},
    "pageWar": {"playerJob": "dialogue", "maxSeconds": 90},
    "pageRoad": {"playerJob": "dialogue", "maxSeconds": 90},
    "pageAsked": {"playerJob": "dialogue", "maxSeconds": 90},
    "pageDead": {"playerJob": "dialogue", "maxSeconds": 90},
    "forward": {"playerJob": "choice", "maxSeconds": 90},
    "frame2262": {"playerJob": "dialogue", "maxSeconds": 60},
    "frameCoriana": {"playerJob": "dialogue", "maxSeconds": 60},
    "frameStation": {"playerJob": "dialogue", "maxSeconds": 60},
    "frameLast": {"playerJob": "dialogue", "maxSeconds": 60},
    "pageStartMore": {"playerJob": "dialogue", "maxSeconds": 90},
    "pageWarMore": {"playerJob": "dialogue", "maxSeconds": 90},
    "pageRoadMore": {"playerJob": "dialogue", "maxSeconds": 90},
    "pageAskedMore": {"playerJob": "dialogue", "maxSeconds": 90},
    "pageDeadMore": {"playerJob": "dialogue", "maxSeconds": 90}
  }
}
```

```json threads
{
  "missionId": "ch5-objects-at-rest",
  "memorableMoment": "You fly beside the White Star taking Sheridan and Delenn to Minbar until the gate closes behind it, then read Delenn's slate of every name you touched at the dock desk where you started.",
  "plants": [
    {"flag": "ch5.forward", "meaning": "who (White Star commission) or want (Nial licence and purse)", "payoff": "ch5-objects-at-rest epilogue frames 3 and 4"}
  ],
  "payoffs": [
    {"flag": "ch1.report", "from": "ch1-firing-line", "how": "Jessa on page 1; Mara's drawer in frame 2262"},
    {"flag": "ch1.ionaRegistered", "from": "ch1-mind-war", "how": "Iona Vale on page 1"},
    {"flag": "ch4.testimony", "from": "side-endgame", "how": "Rusk on page 1"},
    {"flag": "ch4.coopSurvivors", "from": "ch4-apotheosis", "how": "Kel'Rosh's people on page 2"},
    {"flag": "ch4.longNight", "from": "ch4-long-night", "how": "Ha'Rin and the registry on page 2"},
    {"flag": "ch3.patronRoute", "from": "ch3-shadow-dancing", "how": "Quill or Sorel on page 3 by the 3.3 route; Third Mercy on page 5"},
    {"flag": "ch5.byron", "from": "ch5-tragedy", "how": "Byron on page 5"},
    {"flag": "ch5.pod", "from": "ch5-movements", "how": "Garibaldi at `departures`"},
    {"flag": "side.remembrance", "from": "side-remembrance", "how": "Leth Oran’s list on page 5"},
    {"flag": "ch5.restitution", "from": "ch5-movements", "how": "Varo and Ves'Tara on pages 2 and 3"},
    {"flag": "ch5.sera", "from": "ch5-tragedy", "how": "Sera or the cadet on page 3"},
    {"flag": "side.body", "from": "side-body", "how": "Shaal in Delenn’s party at `farewell`"},
    {"flag": "ch4.coriana", "from": "ch4-into-the-fire", "how": "frame 2281 at Coriana VI: whether your hull is on the liner list"}
  ],
  "secret": null
}
```
