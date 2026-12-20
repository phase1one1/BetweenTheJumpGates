# 1.3 · Chrysalis (`ch1-chrysalis`)

| | |
|---|---|
| Canon event | Morden asks his question (*Signs and Portents*); on the night President Santiago dies, station comms are jammed by devices that came in through cargo, Garibaldi is shot in the back (by his aide, which nobody knows until *Revelations*, 2259), Delenn enters the chrysalis, and Kosh speaks to Sinclair (*Chrysalis*, S1 finale) |
| Year, place | 2258 → 2259 at resolution; Babylon 5 (Epsilon) and Tau Ceti |
| Contact | Michael Garibaldi, security office (`epsilon/station`, zone red, approach `person`) |
| Directors | Morden (bar), Garibaldi (until he is shot), Ivanova; Kosh and Sinclair witnessed |
| Kind, version | campaign, `version: 16`, `resolutionYear: 2259`; gate: 1.2 resolved |

## Player fantasy
You are a courier on the night history turns, carrying one piece of evidence that matters to no one but Garibaldi. The moment to remember: you sit in the bar as Clark takes the oath, and Kosh says "And so it begins."

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `opening` | (already docked) | — | — | none | — | instant |
| `question` | **Fork A**: answer Morden | A man in a dark suit at the Zócalo bar: "What do you want?" | unease; the first Shadow hook | none | — | 30-90 s |
| `jammed` | Continue | Static on every screen; Garibaldi wants the original record from Tomas Rusk | urgency | none | — | 30-60 s |
| `fetch` | Fly two jumps to Tau Ceti and dock | At undock, flight control: the relay to Earthforce One is lost. About 15 s later, if you are within 4.5 km of it: an unknown ship crossing far off the outbound lane, and flight control calls it a ghost in the interference. Nobody names it (the first glimpse of the Shadows) | the station going dark behind you; unease | none intended (the unknown contact is invulnerable and unarmed) | death to ambient traffic (historic run) | 2-4 min |
| `rusk` | **Fork B**: Rusk to Earthforce, or hidden aboard | Rusk turning his ring; the record is sealed | moral weight | none | — | 1-2 min |
| `blackout` | Two jumps home, then fly to the backup lane beacon | At undock, Tau Ceti traffic: nothing from Babylon 5 for an hour, every Earth band static. The tension cue starts in Epsilon as flight control calls Earthforce One without an answer; freighter Lantern (at 900 m) drifting without berth calls | dread | none | — | 2-4 min |
| `home` | Stay wide of the customs cutter's 420 m scan ring and dock with the record | Bulletin: Santiago is dead; the cutter orders traffic clear; Rusk pleads (if aboard); the "closing on scan range" warning | tension; the payoff of the night | the customs cutter (not hostile; pursues); **player** | a completed scan seizes the record | 1-2 min |
| `bar` | Continue | Sinclair watches Clark's oath; Kosh: "And so it begins." (allowlisted). If you saw the unknown contact: a freighter pilot asks whether anyone else saw something black past the outbound lane | awe; the chapter's peak | none | — | 30-60 s |
| `record` | **Fork C**: hand the record over whole, or keep a copy | Garibaldi shot, nobody saw by whom; Ivanova blocks the lift | grief, resolve | none | — | 30-90 s |
| `seized` | Continue | No record for Command | failure, but the night goes on | none | — | 30 s |

## Forks

| Fork | Option | Mark | Why | Sets | Pays off |
|---|---|---|---|---|---|
| A `question` | `want` Tell him what you want | ◆ | Morden, Shadow camp | `ch1.mordenAnswer='want'`; Morden + | side-kindness (ch2); ch3-shadow-dancing; the Shadow broker approach |
| | `duty` "To do my job." | ◇ | the Vorlon question | `ch1.mordenAnswer='duty'`; Morden − (fixed in v7) | same |
| | `lastPilot` Ask about the last pilot (needs the word `missing-pilot`, Kessa Dorn at Tau Ceti) | ◇ | still the Vorlon question; shows the player that Morden knows more than he was told | `ch1.mordenAnswer='duty'`, `ch1.mordenAsked=true`; Morden − | as `duty`; Sera Imani’s greeting |
| B `rusk` | `turnover` Turn him over to Earthforce | ◆ (was ◇) | hands a witness to Clark's Earthforce on the night of the oath (Shadow camp); the post pays a 90 cr witness bounty | `ch1.ruskHidden=false`; +90 cr; Rusk + | ch3-severed-dreams; 3.1 (Rusk under Nightwatch); 5.3 |
| | `hide` Hide him aboard | ◇ (was ◆) | a witness kept for Garibaldi (Sinclair's investigation, Vorlon camp) | `ch1.ruskHidden=true`; earth −1; Down Below access; Ketra Voss +; Rusk + | ch3-severed-dreams; 3.1 (Rusk owes you); 5.3; the `rusk-aboard` hail |
| C `record` | `whole` Hand it over whole | ◇ | Ivanova, Sinclair's office (Vorlon camp) | `ch1.ruskRecord='whole'`; civilian +2 (moved from `bar` in v7); Ivanova + | side-body (ch2); 4.3 hearing; 5.3 |
| | `copy` Keep a confidential copy | ◆ | leverage for yourself | `ch1.ruskRecord='copy'`; Rusk − (fixed in v6: the copy can expose him) | same |
| | `shift` Keep a copy with the shift number, not the name (needs the word `customs-shift-number`, Kessa Dorn) | ◆ | leverage for yourself, without exposing Rusk | `ch1.ruskRecord='copy'`, `ch1.ruskShift=true`; Rusk + | as `copy`; Kessa Dorn’s greeting |

The intended marks are the owner-approved audit (2026-11-28, "apply all as recommended"). Three forks is the limit. The captain changes no canon outcome: the record goes "on file", and Ivanova takes it.

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 260 (+90 if Rusk is turned over) | civilian +2 (`whole`); earth −1 and Down Below access (hide); pull +2 per fork; year → 2259 |
| Failure (record seized) | 0 (+90 if Rusk was turned over) | pull +1 to each side for Forks A and B; year → 2259 |

## Experience

```json experience
{
  "missionId": "ch1-chrysalis",
  "nodes": {
    "opening": {"playerJob": "other", "maxSeconds": 10},
    "question": {"playerJob": "choice", "maxSeconds": 90},
    "jammed": {"playerJob": "dialogue", "maxSeconds": 60},
    "fetch": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 300, "threatOwner": "none"},
    "rusk": {"playerJob": "choice", "maxSeconds": 120},
    "blackout": {"playerJob": "travel", "withoutPlayer": "success", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 90, "maxSeconds": 300, "threatOwner": "none"},
    "home": {"playerJob": "deliver", "withoutPlayer": "any", "withPlayer": "success", "firstContactSeconds": null, "maxDeadAirSeconds": 30, "maxSeconds": 120, "threatOwner": "player"},
    "bar": {"playerJob": "dialogue", "maxSeconds": 60},
    "record": {"playerJob": "choice", "maxSeconds": 90},
    "seized": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

`home` is a smuggle objective (avoid the scan), recorded as `deliver`. The customs cutter is not hostile, so it doesn't count as contact.

## Intent vs current build

The v15 storyboard on 2026-12-12 flew `fetch` in 42.8 s and `blackout` in 40.2 s. The old transit stall did not recur. The optional glimpse missed the flown route. Eight paths played, eight were skipped and 15 expectations went unmeasured. The harness bypasses the stealth approach at `home`, so customs evasion, seizure, ambient traffic risk and the separation of the three return hails still need a live check.

1. **Fixed (v7): Fork B marks by canon camp** (owner-approved audit, 2026-11-28): `turnover` ◆ with the 90 cr witness bounty, so ◆ still pays more; `hide` ◇, reworded around Garibaldi's witness; `duty` makes Morden remember −. The new `patron-camps.json` test (built in parallel by another agent) should now pass for these rows.
2. **Fixed (v7): presence hails on both two-jump legs.** `fetch`: Epsilon flight control at undock. `blackout`: Tau Ceti traffic control at undock, so the night goes dark before the jump; Lantern's trigger is 900 m, so she speaks as you pass her, not over flight control.
3. **New (v7): the first glimpse of the Shadows.** On `fetch`, a single `shadow-vessel` named "Unknown contact" (role `set-piece`, invulnerable, no attack or defend group, unarmed as a non-bound friendly) crosses 3.5-4 km off the outbound lane on an independent `departs` route and despawns at its end (v8: raised 1.2 km so its route clears the planet orbit shell). An encounter event (15 s, within 4.5 km) fires flight control's "ghost in the interference" hail and sets `ch1.shadowGlimpse`. The brief doesn't mention it. A player who lingers docked for more than about 45 s misses it, which is fine for a glimpse.
4. **Fixed (v7): `copy` makes Rusk remember −**, and civilian +2 moved from sitting in the bar to handing the record over whole.
5. Still open: the ambient-traffic risk near Tau Ceti (D4) needs more than one unique flight to evaluate.
6. `home` looks sound but is teleported (a smuggle node), so the finale's only flown beat has no timeline.

```json threads
{
  "missionId": "ch1-chrysalis",
  "memorableMoment": "You sit in the bar as Clark takes the oath on the screen, and Kosh says \"And so it begins.\"",
  "plants": [
    {
      "flag": "ch1.mordenAnswer",
      "meaning": "want: you told Morden what you want; duty: \"To do my job.\"",
      "payoff": "side-kindness (ch2) and ch3-shadow-dancing; the Shadow broker approach"
    },
    {
      "flag": "ch1.ruskHidden",
      "meaning": "true: you hid Rusk aboard for Garibaldi; false: you handed him to the Earthforce post for a bounty",
      "payoff": "ch3-severed-dreams voice lines; planned 3.1 Rusk scene"
    },
    {
      "flag": "ch1.ruskRecord",
      "meaning": "whole: the record went to Command sealed; copy: you kept a private copy with Rusk's name",
      "payoff": "side-body (ch2); planned 4.3 hearing"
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
