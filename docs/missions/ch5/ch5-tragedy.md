# 5.1 · A Tragedy of Telepaths (`ch5-tragedy`)

Script: `docs/plans/scripts/ch5-tragedy.md`. This card describes the mission as built (version 30).

## Player fantasy

You carry a crate of onions that knocks. You are never in the room where it happens: you hear it through a crate, over the security band beside a dark lock, and from the one person who comes out without papers.

## Build notes

- Offered by **Mara Venn** at the Red Sector dock desk in the last days of 2261. Lochley, Byron and Bester are registered for 2262, so they speak only after `terms` has turned the year.
- **Who is in the crate.** Sera Tal, unless she went to the Corps in "One missing person" (`side.sera='lawful'`) or her ferry was lost. Then it is the cadet Jory Tamm. The same person stands on the ramp afterwards (`runaway` or `cadet`, one Fork B). Only the lawful Sera appears behind Bester.
- **The way in (`brown`).** Two Black Omega fighters cross the lane between the gate and the station, back and forth. They listen (`smuggle.listening`): within 500 m the meter "They can hear you" fills in 4 seconds. They never leave the straight way in, so whoever flies down it is noticed. A full meter sets `ch5.crateHeard`, and nothing fails. It costs a third fighter on the way out.
- **The night at the lock (`lockRun`, `lock`, `silence`, `lockHome`).** The lamp and windows are station lights (`content/systems/station-lights.json`). Everything runs on the clock and never asks for more than being there. Zack's and the runaway's first lines are said on the flight round the station; a ship that is at the lock before them hears the rest there. A pilot in flight who stays away hears the same night after 150 seconds (`travel.patience`). A pilot who stays docked is waited for. No music plays from the red lamp until the ramp.
- **The run (`run`).** Two veteran Lightnings, three if the crate was heard. A pilot the hidden road trusts (1 or more) gets the freighter Patient Margin across the lane: the fighters hold their fire for 15 seconds.
- **The chase (`chase`, `cutterRun`).** The marker leads round the carrier, then to the Anchorage: about 13 seconds in a White Star. Whoever flies straight at the Anchorage past her guns gets there too. The carrier Quiet Authority and four elite Lightnings, one of them Black Omega Three, Daniel Marsh. With Byron's crystal aboard, the runaway names him at once and he goes home when the pilot turns for the Anchorage, unless he is already down. A captain who helped both Iona and Sera meets a fifth.
- **Losing the runaway.** 180 seconds in `run` lead to `stopped`, 55 in `chase` or in `cutterRun` to `caught`, and being shot down in either to `shotDown`: the trip counts only in the ship the pilot set out in (`sameShip`). All three give the runaway to the Corps and keep the delivery paid.
- A run in progress from before version 21 finishes on the mission it was accepted with.

## Nodes

| Node | Objective | Where | What happens |
|---|---|---|---|
| `terms` | Continue | Babylon 5 | The year turns to 2262. Lochley wants the people in Brown Sector fed before the Corps lands |
| `food` | dock | Mokafa | Zack mentions a hatch |
| `loaded` | Continue | Mokafa | A crate marked ONIONS that weighs too much |
| `brown` | carry the crate past the listeners, dock | Mokafa to Babylon 5 | Three knocks, a voice, two fighters that listen |
| `byron` | **Fork A** | Babylon 5 | Byron, Lyta, the data crystal |
| `lockRun` | fly to the outer lock | Babylon 5 | Byron gives up the guilty so that the innocent can go |
| `lock` | be there | Outer lock | 46 to 55 seconds. Bester, the fuel, Byron's last words, and Zack shouting that Byron has a gun on the fuel |
| `silence` | none | Outer lock | The windows go out and the lamp turns red. The view turns to them. Nothing on the radio for 14 seconds, then Lochley: "Close your door." The step ends 6 seconds later. |
| `lockHome` | dock | Babylon 5 | Corwin opens the bays |
| `runaway` / `cadet` | **Fork B** | Babylon 5 | Lyta brings the one who isn't on the list; Bester has come for them |
| `run` | reach Tau Ceti in 180 s in this ship | Babylon 5 to Tau Ceti | Black Omega on the lane |
| `chase` | round the carrier in 55 s | Tau Ceti | The carrier and its fighters |
| `cutterRun` | within 500 m of Cutter Anchorage in 55 s | Tau Ceti | Daniel Marsh goes home |
| `isolation`, `ward` | dock, Continue | Tau Ceti | The quarantine flight, unchased, and the ward with its other door |
| `drop`, `ashore` | dock, Continue | Cutter Anchorage | Kessa Dorn's green lamp, and the song in the queue |
| `handover` | Continue | Babylon 5 | "That's one, at least" |
| `stopped`, `caught`, `shotDown` | Continue | Aboard | The runaway goes with the Corps |
| `hungry` | Continue | Anywhere | The crate is lost: the mission fails |

## Forks

Values follow the mission design rules: 1 standing = 30 cr, one flown help = 150, one road step = 75, a ship beside you for a moment = 75.

| Fork A: Byron's crystal | Card | Worked value |
|---|---|---|
| ◇ `dossier`: carry the crystal off the station | no pay, Civilians +4, attention +3, Lyta remembers | 120 + Daniel Marsh turns back (150) = **270** |
| ◆ `terms`: leave it, and sign Lochley's statement | +150 cr, Earth +4, Lochley remembers | 150 + 120 = **270** |

| Fork B: the runaway | Card | Worked value |
|---|---|---|
| ◇ `hide`: the door at Tau Ceti | no pay, a chase, attention +13, road +1, Sera or Jory remembers | road step 75 + a ship beside you in 5.4 (75) = **150** |
| ◆ `handover`: let Bester take them | +150 cr, attention −2, road −1, Bester remembers | **150** |
| ◇ `quarantine` (needs the word `sixty-days`, Bridie Cobb at Mokafa) | −40 cr, no chase, attention +13, Sera or Jory remembers | 150 − 40 = **110**, for a safe flight |

**Patron camps:** `byron/dossier` and `runaway/hide` serve `psi_resistance` (Vorlon); `runaway/handover` serves `psi_corps` (Shadow); Lochley is in neither camp.

**Rewards.** 950 cr when the food arrives, plus the fork credits.

```json experience
{
  "missionId": "ch5-tragedy",
  "nodes": {
    "terms": {"playerJob":"dialogue","maxSeconds":90},
    "food": {"playerJob":"travel","withoutPlayer":"success","withPlayer":"success","firstContactSeconds":null,"maxDeadAirSeconds":90,"maxSeconds":240,"threatOwner":"none"},
    "loaded": {"playerJob":"dialogue","maxSeconds":45},
    "brown": {"playerJob":"deliver","withoutPlayer":"success","withPlayer":"success","firstContactSeconds":null,"maxDeadAirSeconds":90,"maxSeconds":240,"threatOwner":"none"},
    "byron": {"playerJob":"choice","maxSeconds":90},
    "lockRun": {"playerJob":"travel","maxDeadAirSeconds":90,"maxSeconds":170},
    "lock": {"playerJob":"other","maxDeadAirSeconds":30,"maxSeconds":80},
    "silence": {"playerJob":"other","maxDeadAirSeconds":30,"maxSeconds":30},
    "lockHome": {"playerJob":"travel","maxDeadAirSeconds":90,"maxSeconds":180},
    "runaway": {"playerJob":"choice","maxSeconds":90},
    "cadet": {"playerJob":"choice","maxSeconds":90},
    "handover": {"playerJob":"dialogue","maxSeconds":45},
    "run": {"playerJob":"travel","withPlayer":"success","firstContactSeconds":[0,15],"maxDeadAirSeconds":25,"maxSeconds":180,"threatOwner":"none"},
    "chase": {"playerJob":"travel","withoutPlayer":"success","withPlayer":"success","firstContactSeconds":[0,15],"maxDeadAirSeconds":25,"maxSeconds":90},
    "cutterRun": {"playerJob":"travel","withoutPlayer":"success","withPlayer":"success","firstContactSeconds":[0,15],"maxDeadAirSeconds":25,"maxSeconds":90},
    "isolation": {"playerJob":"travel","maxDeadAirSeconds":90,"maxSeconds":240},
    "drop": {"playerJob":"travel","maxDeadAirSeconds":90,"maxSeconds":180},
    "stopped": {"playerJob":"dialogue","maxSeconds":45},
    "caught": {"playerJob":"dialogue","maxSeconds":45},
    "shotDown": {"playerJob":"dialogue","maxSeconds":45},
    "ashore": {"playerJob":"dialogue","maxSeconds":45},
    "ward": {"playerJob":"dialogue","maxSeconds":45},
    "hungry": {"playerJob":"dialogue","maxSeconds":45}
  }
}
```

```json threads
{
  "missionId": "ch5-tragedy",
  "memorableMoment": "You wait beside a dark lock with your door open for the people you fed, and the windows go out one after another.",
  "plants": [
    {
      "flag": "ch5.byron",
      "meaning": "carried Byron’s crystal or signed Lochley’s statement",
      "payoff": "5.1 chase (Daniel Marsh), Bester on the ramp, bar talk at Mokafa, 5.3 ledger page 3"
    },
    {
      "flag": "ch5.sera",
      "meaning": "the runaway got away with you or went to the Corps",
      "payoff": "5.3 ledger page 3, 5.4, bar talk"
    },
    {
      "flag": "ch5.crateHeard",
      "meaning": "the listeners heard the crate on the way in",
      "payoff": "a third fighter in 5.1 `run`"
    },
    {
      "flag": "canon.allianceFounded",
      "meaning": "the Interstellar Alliance is founded; the year is 2262",
      "payoff": "chapter 5 setting"
    }
  ],
  "payoffs": [
    {
      "flag": "ch1.ionaRegistered",
      "from": "ch1-mind-war",
      "how": "Iona’s message at `terms`; with Sera’s escape, Bester’s line and a fifth fighter"
    },
    {
      "flag": "side.missing",
      "from": "side-missing",
      "how": "Nella Orr beside the crate at Mokafa"
    },
    {
      "flag": "side.sera",
      "from": "side-missing",
      "how": "who is in the crate, and Sera behind Bester (lawful)"
    },
    {
      "flag": "ch3.manifest",
      "from": "ch3-ship-of-tears",
      "how": "Byron knows you kept the sleepers’ names"
    },
    {
      "flag": "ch4.darkness",
      "from": "ch4-darkness-light",
      "how": "Byron or Lyta speaks of the woman from the destroyer"
    }
  ],
  "secret": null
}
```
