# 1.3 · Chrysalis (`ch1-chrysalis`)

| | |
|---|---|
| Canon event | Morden asks his question (*Signs and Portents*); on the night President Santiago dies, station comms are jammed by devices that came in through cargo, Earthforce One is lost at the Io transfer point, Garibaldi is shot in the back (by his aide, which nobody knows until *Revelations*, 2259), Delenn enters the chrysalis, and Kosh speaks to Sinclair (*Chrysalis*, S1 finale) |
| Year, place | 2258 → 2259 at resolution; Babylon 5 (Epsilon), Tau Ceti and Io, Jupiter’s moon (Sol) |
| Contact | Michael Garibaldi, security office (`epsilon/station`, zone red, approach `person`) |
| Directors | Morden (bar), Garibaldi (until he is shot), Ivanova; Kosh and Sinclair witnessed |
| Kind, version | campaign, authored `version: 31`, `resolutionYear: 2259`; gate: 1.2 resolved |

## Player fantasy
You are the only ship that can carry a warning, and nobody can hear you. You see the President's ship die from closer than anyone who will ever be asked about it, and you come home with a piece of why. The moment to remember: the news stops in the middle of a word, and Earthforce One burns from the inside with Jupiter behind her.

Nothing the pilot does can save her, and nobody blames them. What they scanned is never proof, only a piece.

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `opening` | (already docked) | — | — | none | — | instant |
| `question` | **Fork A**: answer Morden | A man in a dark suit at the Zócalo bar: "What do you want?" | unease; the first Shadow hook | none | — | 30-90 s |
| `wish` (after `want`) | Say which: money, a ship nobody dares to shoot at, or to be somebody | Morden: "Go on." A reply to each, and a card with no name on it. Not a fork: only `ch1.mordenWant` differs | being listened to a little too well | none | — | 20-60 s |
| `jammed` | Continue | Static on every screen; Garibaldi wants the original record from Tomas Rusk. If you sold the 1.1 log to Londo, he says so | urgency | none | — | 30-60 s |
| `fetch` | Fly two jumps to Tau Ceti and dock | At undock, flight control: the relay to Earthforce One is lost. About 15 s later, if you are within 4.5 km of it: an unknown ship crossing far off the outbound lane (a 5 s shot of it, without a name), and flight control calls it a ghost in the interference. Nobody names it (the first glimpse of the Shadows) | the station going dark behind you; unease | none intended (the unknown contact is invulnerable and unarmed) | death to ambient traffic (historic run) | 2-4 min |
| `rusk` | **Fork B**: Rusk to the Earthforce post, or hidden aboard | Rusk remembers ten crates of "medical supplies" with an Earthforce waiver: four to Babylon 5, six to Io, where the President speaks tonight. He opens the customs lane | moral weight: you can't know who reads his statement | none | — | 1-2 min |
| `io` | One jump to Io, then fly to the crates | The step says what Io is: a moon of Jupiter in Earth's own system, where the jump gate is. As you leave Tau Ceti you hear what Fork B did. At Io: Jupiter, Earthforce One lit in front of it, four Starfuries. ISN: the President is about to speak, a little late. Escort One sees you transmitting, hears only static, and turns you away | awe, then helplessness | none | — | 1-3 min |
| `crates` | Fly to three pairs of crates and scan each for 6 s, within 300 m at up to 80 m/s, while Escort One's warning runs out (85 s) | ISN fills the time (Clark left the ship at Mars with a virus). First pair scanned: the customs stamp. Second: the crates are the static. Third: the Earthforce code. Any order | a race for something to show | none | cannot fail: the clock is a turn | 40-85 s |
| `midnight` | Fly across to Earthforce One to put your lights on a window | Escort One has worked it out by watching you, and sends you. The panel says "Fly to Earthforce One". ISN breaks off for an emergency signal. She is lost once you are 1.1 km out (11 s in at the earliest, 16 s if you hang back). The view turns; she burns from inside; 8 s with no line and no music. Then her escort, all at once | hope, then shock | none | — | 24-28 s |
| `wreckage` | Fly past three marked pieces of her and look for escape pods | Silence. The step ends after 40 s for a pilot who does not look | dread | none | cannot fail: the clock is a turn | 10-40 s |
| `pods` | Listen | Escort Four: there aren't any pods. Station Io asks where to send the hospital ships. "There's nobody to send them to." | grief | none | — | 15 s |
| `clear` | Stop two unmarked ships, or run for the gate and jump | One goes for the crates, one for whoever scanned them. Turned in: "Same hull, same number." Escort One can hear you now, too late to help her. He cannot leave the wreck; his last word comes once both ships are stopped, and never over the voices | anger, survival | 2 green Salt Jackals, fleeing at 50% hull; **player** | ship lost: the record goes with it | 30-90 s |
| `homeHunted` (after `turnover`) | Jump home and dock with the record | Bulletin: Santiago is dead, channels are back; the cutter waves you through and does not know who put you on the list | unease at being helped | none | ship lost | 1-3 min |
| `home` (after `hide`) | Jump home, stay wide of the customs cutter's 420 m scan ring and dock | The same bulletin; Rusk names Ketra Voss; the cutter orders traffic clear; Rusk pleads from the hold; the "closing on scan range" warning | tension; the payoff of the night | the customs cutter (not hostile; pursues); **player** | a completed scan seizes the record | 1-3 min |
| `bar` | Continue | Sinclair watches Clark's oath; Kosh: "And so it begins." (allowlisted). If you hid Rusk: he leaves your ship at the docks and Ketra Voss takes him to Down Below. If you saw the unknown contact: a freighter pilot asks whether anyone else saw something black past the outbound lane | awe; the chapter's peak | none | — | 30-60 s |
| `record` | **Fork C**: give Ivanova everything, or keep quiet about your copy | Ivanova at Garibaldi's desk: he was shot in the back. She reads the ship's log (shown under the scene, and kept in the Journal), says what the scan is worth, and asks about Rusk | grief, resolve | none | — | 30-90 s |
| `seized` | Continue | No record for Command. Ivanova: Garibaldi was shot. ISN: Clark has taken the oath. A hidden Rusk says he is going to Ketra Voss | failure, but the night goes on | none | — | 30 s |

## Forks

| Fork | Option | Mark | Why | Sets | Pays off |
|---|---|---|---|---|---|
| A `question` | `want` Tell him what you want | ◆ | Morden, Shadow camp | `ch1.mordenAnswer='want'`; Morden +; then `ch1.mordenWant` = `money`, `ship` or `name` in `wish` | side-kindness (ch2); ch3-shadow-dancing; the Shadow broker approach |
| | `duty` "To do my job." | ◇ | the Vorlon question | `ch1.mordenAnswer='duty'`; Morden − (fixed in v7) | same |
| | `lastPilot` Ask about the last pilot (needs the word `missing-pilot`, Kessa Dorn at Tau Ceti) | ◇ | still the Vorlon question; shows the player that Morden knows more than he was told | `ch1.mordenAnswer='duty'`, `ch1.mordenAsked=true`; Morden − | as `duty`; Sera Imani’s greeting |
| B `rusk` | `turnover` Walk him to the Earthforce post | ◆ (was ◇) | hands a witness to Clark's Earthforce on the night of the oath (Shadow camp); the post pays a 90 cr witness bounty | `ch1.ruskHidden=false`; the record is registered; +90 cr; Earth +8, civilian −3 (the dock crews see it); Rusk − | **`homeHunted`: no customs scan; the ships at Io know who has the record**; ch3-severed-dreams; 3.1 (Rusk under Nightwatch); 5.3 |
| | `hide` Hide him aboard | ◇ (was ◆) | a witness kept for Garibaldi (Sinclair's investigation, Vorlon camp) | `ch1.ruskHidden=true`; civilian +8, Earth −3; Rusk +; on delivery, Down Below access and Ketra Voss + | **`home`: customs scans you like anyone else**; ch3-severed-dreams; 3.1 (Rusk owes you); 5.3 |
| C `record` | `whole` Give her the record, and tell her everything | ◇ | Ivanova, Sinclair's office (Vorlon camp) | `ch1.ruskRecord='whole'`; Earth +4; Ivanova + | side-body (ch2); 4.3 hearing; 5.3; planned lines that read `ch1.ioScan` in 2259 to 2262 |
| | `copy` Don’t mention your copy | ◆ | leverage for yourself | `ch1.ruskRecord='copy'`; Rusk − (fixed in v6: the copy can expose him) | same |
| | `shift` Keep a copy with no name on it (needs the word `customs-shift-number`, Kessa Dorn) | ◆ | leverage for yourself, without exposing Rusk | `ch1.ruskRecord='copy'`, `ch1.ruskShift=true`; Rusk + | as `copy`; Kessa Dorn’s greeting |

The intended marks are the owner-approved audit (2026-11-28, "apply all as recommended"). Three forks is the limit. The captain changes no canon outcome: the record goes "on file", and Ivanova takes it.

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 260 (+90 if Rusk is turned over) | standing per fork; Down Below access (hide); pull +2 per fork; year → 2259 |
| Failure (record seized) | 0 (+90 if Rusk was turned over) | pull +1 to each side for Forks A and B; year → 2259 |

## Experience

```json experience
{
  "missionId": "ch1-chrysalis",
  "nodes": {
    "opening": {"playerJob": "other", "maxSeconds": 10},
    "question": {"playerJob": "choice", "maxSeconds": 90},
    "wish": {"playerJob": "dialogue", "maxSeconds": 60},
    "jammed": {"playerJob": "dialogue", "maxSeconds": 60},
    "fetch": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 300, "threatOwner": "none"},
    "rusk": {"playerJob": "choice", "maxSeconds": 120},
    "io": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 300, "threatOwner": "none"},
    "crates": {"playerJob": "scan", "withoutPlayer": "any", "withPlayer": "any", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 90, "threatOwner": "none"},
    "midnight": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 45, "threatOwner": "none"},
    "wreckage": {"playerJob": "scan", "withoutPlayer": "any", "withPlayer": "any", "firstContactSeconds": null, "maxDeadAirSeconds": 40, "maxSeconds": 45, "threatOwner": "none"},
    "pods": {"playerJob": "other", "maxSeconds": 15},
    "clear": {"playerJob": "destroy", "withoutPlayer": "any", "withPlayer": "success", "firstContactSeconds": [0, 25], "maxDeadAirSeconds": 30, "maxSeconds": 120, "threatOwner": "player"},
    "homeHunted": {"playerJob": "deliver", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 300, "threatOwner": "none"},
    "home": {"playerJob": "deliver", "withoutPlayer": "any", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 30, "maxSeconds": 300, "threatOwner": "player"},
    "bar": {"playerJob": "dialogue", "maxSeconds": 60},
    "record": {"playerJob": "choice", "maxSeconds": 90},
    "seized": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

`home` is a smuggle objective (avoid the scan), recorded as `deliver`. The customs cutter is not hostile, so it doesn't count as contact.

`clear` has two answers, so `withoutPlayer` is `any`: stop both ships, or reach the gate and jump home. The gate is close on purpose.

## What the series shows

Checked against the Lurker's Guide synopsis and guide page for *Chrysalis* (the script has the whole table).

| Beat | In the episode | Ours |
|---|---|---|
| Crates marked as medical supplies that broadcast static | Garibaldi opens them on a delayed ship at Babylon 5, with a unit aimed at the Io transfer point | the same trick; a second lot, from Tau Ceti, is invented |
| The speech | New Year's Day, from the jump point at Io, on humans and aliens. It is ten minutes late and never begins | the same. President Santiago has no lines |
| Who can hear what | Every channel is jammed; the ISN feed gets through | the same |
| Clark | Leaves the ship at Mars with a viral infection | ISN says so while you scan |
| The loss | An emergency signal, then fire. Station Io sends hospital ships. A senator later speaks of the fusion reactor | the same, seen from beside her |
| The escort | At least four fighters out at any time (guide page) | four Starfuries |

Invented, and fitted round it: the customs lane, the crates standing at Io, the escort's callsigns, the unmarked ships that come for the crates (nobody ever speaks of them again), and the courier. No warning reaches the ship, as in the episode.

## Intent vs current build

**Build 2026-12-24 (v23): the last hour at Io.** Four steps replace the backup beacon, the raider at Babylon 5 is gone, and the scan (`ch1.ioScan`) changes what Ivanova says. The numbered notes below that name `blackout`, Lantern or the raider describe earlier versions.

**Build 2026-12-23 (v21):** Rusk's crates came with an Earthforce waiver. Ivanova gives the news about Garibaldi and asks about Rusk. Down Below opens when a hidden Rusk reaches Babylon 5, not when you agree to hide him.

**Build 2026-12-22 (v17): Fork B decides the way home.** `blackout` branches on `ch1.ruskHidden`. Before this, both answers led to the same customs scan and differed by one hail.

The v15 storyboard on 2026-12-12 flew `fetch` in 42.8 s and `blackout` in 40.2 s. The old transit stall did not recur. The optional glimpse missed the flown route. Eight paths played, eight were skipped and 15 expectations went unmeasured. The harness bypasses the stealth approach at `home`, so customs evasion, seizure, ambient traffic risk and the separation of the three return hails still need a live check.

1. **Fixed (v7): Fork B marks by canon camp** (owner-approved audit, 2026-11-28): `turnover` ◆ with the 90 cr witness bounty, so ◆ still pays more; `hide` ◇, reworded around Garibaldi's witness; `duty` makes Morden remember −. The new `patron-camps.json` test (built in parallel by another agent) should now pass for these rows.
2. **Fixed (v7): presence hails on both two-jump legs.** `fetch`: Epsilon flight control at undock. `blackout`: Tau Ceti traffic control at undock, so the night goes dark before the jump; Lantern's trigger is 900 m, so she speaks as you pass her, not over flight control.
3. **New (v7): the first glimpse of the Shadows.** On `fetch`, a single `shadow-vessel` named "Unknown contact" (role `set-piece`, invulnerable, no attack or defend group, unarmed as a non-bound friendly) crosses 3.5-4 km off the outbound lane on an independent `departs` route and despawns at its end (v8: raised 1.2 km so its route clears the planet orbit shell). An encounter event (15 s, within 4.5 km) fires flight control's "ghost in the interference" hail and sets `ch1.shadowGlimpse`. The brief doesn't mention it. A player who lingers docked for more than about 45 s misses it, which is fine for a glimpse.
4. **Fixed (v7): `copy` makes Rusk remember −**, and civilian +2 moved from sitting in the bar to handing the record over whole.
5. Still open: the ambient-traffic risk near Tau Ceti (D4) needs more than one unique flight to evaluate.
6. `home` looks sound but is teleported (a smuggle node), so that road has no timeline; `homeHunted` is flown.

```json threads
{
  "missionId": "ch1-chrysalis",
  "memorableMoment": "The news stops in the middle of a word, and Earthforce One burns from the inside with Jupiter behind her.",
  "plants": [
    {
      "flag": "ch1.mordenAnswer",
      "meaning": "want: you told Morden what you want; duty: \"To do my job.\"",
      "payoff": "side-kindness (ch2) and ch3-shadow-dancing; the Shadow broker approach"
    },
    {
      "flag": "ch1.mordenWant",
      "meaning": "money, ship or name: which want you told Morden; absent in older saves",
      "payoff": "word of mouth: Sera Imani heard it; a later Morden scene can name it"
    },
    {
      "flag": "ch1.ruskHidden",
      "meaning": "true: you hid Rusk aboard for Garibaldi; false: you handed him to the Earthforce post for a bounty",
      "payoff": "this mission: what the unmarked ships at Io say, and the way home, homeHunted (no scan) or home (customs scan) | ch3-severed-dreams voice lines | 3.1 Rusk scene"
    },
    {
      "flag": "ch1.ruskRecord",
      "meaning": "whole: the record went to Command sealed; copy: you kept a private copy with Rusk's name",
      "payoff": "side-body (ch2); ch3-severed-dreams copyAsked (a kept copy is asked for, 150 cr); planned 4.3 hearing"
    },
    {
      "flag": "ch1.ioScan",
      "meaning": "stamp: you scanned one or two of the three pairs of crates at Io and have the customs stamp; code: all three, and have the Earthforce code; absent: nothing from Io",
      "payoff": "in-mission: what Escort One says as he sends you across, Ivanova's line and the ship's log; planned lines in chapters 2 to 5"
    },
    {
      "flag": "ch1.shadowGlimpse",
      "meaning": "you were within 4.5 km of the unknown ship (a Shadow vessel) that crossed off the Epsilon outbound lane on the fetch leg",
      "payoff": "in-mission bar voice (a freighter pilot); planned ch2: someone asks what you saw that night (Sheridan's Shadow sightings, Points of Departure era)"
    }
  ],
  "payoffs": [
    {
      "flag": "ch1.mordenPending",
      "from": "ch1-mind-war",
      "how": "opening branches to Morden's question at the Zócalo"
    }
  ],
  "secret": null
}
```

## Decisions for the owner

- **D1 (approved 2026-11-28; confirm it still stands):** swap Fork B's marks, reword `hide` around Garibaldi's witness, set `duty` to Morden −, fix the plan's row, and add `patron-camps.json` and its test (coordinator contract). Running saves keep their stored definitions.
- **D2 (recommended):** add one presence hail on each two-jump leg, for example flight control's unanswered calls to Earthforce One heard in the intermediate system. It uses existing hails, no engine work.
- **D3:** in Fork C `copy`, does Rusk remember + or −?
- **D4:** find out whether Tau Ceti's ambient traffic can kill a starter ship. If it can, quiet campaign legs need a safe lane. That is an engine or traffic rule, so it goes on the engine list, not in mission content.
