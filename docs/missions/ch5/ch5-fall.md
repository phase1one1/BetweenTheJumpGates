# ch5-fall

Script: `docs/plans/scripts/ch5-fall.md` (approved). The content is `content/missions/ch5-fall.mjs` (the battle), `ch5-standoff.mjs` (Nobody fires) and `ch5-farewell.mjs` (the last week). Where this card and the content differ, the content wins.

## 5.6 The Fall of Centauri Prime (chapter and campaign finale)

| Field | Value |
|---|---|
| canon | The Narn and Drazi bombard Centauri Prime; Sheridan goes to stop them while Delenn and Lennier are missing near the border; the Centauri fleet comes home and Londo surrenders; Centauri ships have found Delenn; the Regent dies; Londo becomes Emperor and shuts Centauri Prime’s door on the Alliance. Episodes: *The Fall of Centauri Prime*, *Objects in Motion*, *Objects at Rest*. 2262 |
| offer | Sheridan, Blue Sector, in person, after `ch5-movements` |
| pays | 1,500 cr, or 500 after a broken line; a Minbari hull licence; what the forks give |

**Site.** Centauri Prime orbit. The battle marker is above the night side, 6 km from the planet. The dark ship holds in the moon’s shadow.

| Step | What the pilot does |
|---|---|
| `muster`, `conduct` | Hears that Delenn is missing. **Fork A:** whose colours |
| `approach` | Flies to the fleet. The Narn cruisers and Drazi Sun-Hawks beside it are firing on the city with their own guns until the crewless line rises. Friends from earlier answers are there |
| `line` | Marks the crewless warships for the fleet, finds what hides by the moon and drives it off |
| `sender` | Only when the line fell before the ship by the moon was driven off: it comes out of hiding, Sheridan says what it is, and it runs. About 15 s |
| `standoff` | Flies in front of each warship about to fire, until nobody wants to |
| `silence` or `exchange` | 17 s each. White Star Seven crosses to the Centauri line, or one exchange of fire and the White Stars fly past the pilot to the burning ship. Either way Londo surrenders, Captain Vorro orders his crews to stand down with their own hands, and the lights go out one ship at a time |
| `descent`, `landing`, `crowning`, `months` | Takes the President to the corridor; follows her down to the palace court; sees the crowning there, docked, the next day; flies home |
| `departures`, `farewell` | Says goodbye to G’Kar, Lyta, Franklin and Garibaldi. Is asked to fly in the same direction |
| `escort`, `crossing` | Flies 5 km beside the White Star. Each friend falls in as she passes. Places stay empty for the dead. On Sheridan’s “Look at all those ships” a shot of 7 s shows the whole company from ahead, the pilot among them |
| `return`, `slate` | Docks; reads Delenn’s slate, one page, kept in the Journal |
| `forward` or `forwardFlown` | **Fork B:** two sets of papers |
| `frame2262` | That night: Mara Venn puts the first report away and turns the light off. The campaign ends here |

**Fight.** The largest scene in the game: up to 22 mission hulls above a burning planet. The fleet, the Narn and the Drazi are mortal and evenly matched with the crewless line, which keeps fresh drone wings coming while the dark ship stays. If the pilot does nothing, the fleet loses on most seeds (item 1 test).

The battle score starts as the line engages. The crewless warships hold their places about 3 km beyond the marker, so the fight stays in sight. The pilot has two jobs the fleet can't do, one after the other, and one that helps it.
1. **Stop the first wing.** Three fighters go for the President's ship. Only pilots can hurt them (`sectorGuard`). The ship's strain bar fails the node if it fills.
2. **Find and unmask** the controller. A second wing appears when the first is stopped, or after 70 seconds, and seven seconds later the scanner finds an unresolved contact in the moon's shadow. A nine-second forward lock unmasks it. Sheridan recognizes it from Delenn's old report. Drive it away and every crewless hull dies.
3. **Designate** crewless warships from within 2.5 km by holding them ahead for six seconds.

When the dark ship jumps, the whole crewless line dies at once. That is the battle's turn and the shot the finale is built for: a dozen Centauri hulls going dark together over a burning world.

**Why canon holds.** Sheridan gives the orders, Londo surrenders, and the Regent dies and Londo is crowned whatever the pilot does. If the line breaks, the Narn and Drazi stop when the Centauri surrender, and Sheridan brings Delenn home without the pilot. The pilot decides only whether one more shot is fired.

**Exception to spec 3.1 rule 5 (to record when the owner accepts it).** This is the same exception as 4.3:
- The White Stars of the fleet (unnamed), the Narn and Drazi bombardment ships (unnamed), the crewless warships and the drones are **mortal and evenly matched**, and losing the battle fails the mission.
- The President's flagship stays invulnerable (a canon ship with Sheridan aboard). Covering it fails by strain, never by damage (item C4).
- The dark ship is an original ship, so it is not invulnerable. It is **shrouded**: unhittable until a pilot unmasks it, then mortal down to `withdrawAt`, when it leaves (items C1, C2). That keeps rule 5's "invulnerability never for original ships" intact while keeping the canon secret.

**What the forks are worth**

| Fork | ◇ | ◆ |
|---|---|---|
| A, `conduct` | Rangers. +8 Ranger (240 cr), a White Star beside the pilot (75), and it stands in front of one ship in the standoff (75): **390 cr** | The court. +150 cr, +8 Centauri (240), −3 Ranger (−90), and Vorro’s fleet knows the hull (75): **375 cr** |
| B, `forward` | “Who I am.” A White Star. A pilot who has one gets three Uniques from the Rangers’ stores and 6,100 cr instead, another in place of any the pilot already owns. Closed after a Shadow compact | “What I want.” An order for one of four cruisers, up to 7,200 cr, with the difference paid out |

Values: 1 standing is 30 cr, a ship beside the pilot for a while 75, one friend’s help in a scene 75.

```json experience
{"missionId":"ch5-fall","nodes":{"muster":{"playerJob":"dialogue","maxSeconds":90},"conduct":{"playerJob":"choice","maxSeconds":60},"approach":{"playerJob":"travel","withoutPlayer":"success","withPlayer":"success","firstContactSeconds":null,"maxDeadAirSeconds":45,"maxSeconds":600,"threatOwner":"none"},"line":{"knownGap":"The legacy aimer lost 2/2 focused runs. The skilled pilot marked twice per run and survived 1/2. Allies resolved the other fight after pilot loss. Track pilot survival separately from fleet success.","playerJob":"destroy","withoutPlayer":"failure","withPlayer":"success","firstContactSeconds":[0,30],"maxDeadAirSeconds":15,"maxSeconds":600,"threatOwner":"shared"},"sender":{"playerJob":"dialogue","maxSeconds":45},"descent":{"playerJob":"escort","withoutPlayer":"success","withPlayer":"success","firstContactSeconds":null,"maxDeadAirSeconds":20,"maxSeconds":180,"threatOwner":"none"},"landing":{"playerJob":"travel","maxDeadAirSeconds":90,"maxSeconds":240,"threatOwner":"none"},"crowning":{"playerJob":"dialogue","maxSeconds":90},"standoff":{"playerJob":"defend","withoutPlayer":"failure","withPlayer":"success","firstContactSeconds":null,"maxDeadAirSeconds":20,"maxSeconds":180,"threatOwner":"player"},"silence":{"playerJob":"dialogue","maxSeconds":40},"exchange":{"playerJob":"dialogue","maxSeconds":40},"months":{"playerJob":"travel","maxDeadAirSeconds":90,"maxSeconds":420,"threatOwner":"none"},"replayEnd":{"playerJob":"dialogue","maxSeconds":90},"broken":{"playerJob":"dialogue","maxSeconds":90},"departures":{"playerJob":"dialogue","maxSeconds":90},"farewell":{"playerJob":"dialogue","maxSeconds":90},"escort":{"playerJob":"escort","withoutPlayer":"success","withPlayer":"success","firstContactSeconds":null,"maxDeadAirSeconds":25,"maxSeconds":180,"threatOwner":"none"},"crossing":{"playerJob":"dialogue","maxSeconds":30},"return":{"playerJob":"travel","maxDeadAirSeconds":90,"maxSeconds":180,"threatOwner":"none"},"slate":{"playerJob":"dialogue","maxSeconds":180},"forward":{"playerJob":"choice","maxSeconds":90},"forwardFlown":{"playerJob":"choice","maxSeconds":90},"frame2262":{"playerJob":"dialogue","maxSeconds":60}}}
```

```json threads
{
 "missionId": "ch5-fall",
 "memorableMoment": "Two war fleets face each other over a burning city, and the pilot holds one small ship in front of whichever is about to fire. In the last week, everyone the pilot helped falls in beside the President’s ship, and the places of the dead stay empty.",
 "plants": [
  {
   "flag": "ch5.conduct",
   "meaning": "flew with the Rangers or under the Regent’s court conduct",
   "payoff": "standoff (who speaks for the pilot), crowning, slate"
  },
  {
   "flag": "ch5.standoff",
   "meaning": "nobody fired, or somebody did",
   "payoff": "standing at crowning, Na’Kesh on the way home, White Star Seven in the farewell, the last line of the log"
  },
  {
   "flag": "ch5.presidentCovered",
   "meaning": "how close the fighters came to the President’s ship",
   "payoff": "one line at descent"
  },
  {
   "flag": "canon.londoEmperor",
   "meaning": "Londo is Emperor; Centauri Prime wants nothing more from the Alliance",
   "payoff": "campaign close"
  },
  {
   "flag": "ch5.forward",
   "meaning": "who (Delenn’s commission or three Uniques and 6,100 cr from the Rangers) or want (an order for a warship)",
   "payoff": "the campaign record's 2281 pages"
  }
 ],
 "payoffs": [
  {
   "flag": "ch5.veil",
   "from": "ch5-veil",
   "how": "Vir at muster and on the road, Na’Kesh’s greeting, the slate"
  },
  {
   "flag": "ch5.columnLog",
   "from": "ch5-veil",
   "how": "Na’Kesh’s greeting; White Star Nine in the fleet"
  },
  {
   "flag": "ch5.flask",
   "from": "ch5-ragged-edge",
   "how": "Garibaldi at muster and departures; the slate"
  },
  {
   "flag": "ch5.convoy",
   "from": "ch5-ragged-edge",
   "how": "Green Ninth’s escort in the line and the standoff; Green Ninth, or its empty place, in the farewell"
  },
  {
   "flag": "ch5.pod",
   "from": "ch5-movements",
   "how": "Lyta shuts off a wing, or the Settled Account flies and is the first to lower its guns"
  },
  {
   "flag": "ch5.restitution",
   "from": "ch5-movements",
   "how": "Ves’Tara or Varo Senn in the farewell; the slate"
  },
  {
   "flag": "ch5.sera",
   "from": "ch5-tragedy",
   "how": "the ship with no name, or the Corps courier, in the farewell; the slate"
  },
  {
   "flag": "ch5.byron",
   "from": "ch5-tragedy",
   "how": "Daniel Marsh in the farewell; the slate"
  },
  {
   "flag": "ch4.coopSurvivors",
   "from": "ch4-darkness-light",
   "how": "Kel’Rosh’s barge, or a lamp where it would wait; the slate"
  },
  {
   "flag": "ch4.longNight",
   "from": "ch4-darkness-light",
   "how": "Ha’Rin’s clinic ship; the slate"
  },
  {
   "flag": "ch4.darkness",
   "from": "ch4-darkness-light",
   "how": "the slate"
  },
  {
   "flag": "ch1.report",
   "from": "ch1-firing-line",
   "how": "the slate, frame2262"
  },
  {
   "flag": "ch4.coriana",
   "from": "ch4-into-the-fire",
   "how": "the campaign record's 2281 pages"
  }
 ],
 "secret": null
}
```
