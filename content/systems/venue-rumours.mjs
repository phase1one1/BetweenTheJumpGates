// Rumours: what a venue's regular (bartender, proprietor) passes on, venue-agnostic. Authored text, never generated.
// A rumour is told while its terms hold (packages/sim/venue-cast.mjs rumoursFor):
//   years [from, to]   the campaign year (one chapter per year, 2258 to 2262)
//   flag / notFlag     a world flag (canon milestones the missions set) is, or is not, set
// The regular tells at most 3 at a time, the most specific (flag) first. `ask` is the pilot's question, `text` the answer.
// Rumours are hearsay from nameless travellers: no canon character speaks here and no series line is quoted.
export const venueRumours = [
  {id:'y2259-lights', years:[2259,2259], ask:'Heard anything strange?', text:'Ships going quiet out past the rim, and not the usual kind. Crews who saw something don’t describe it. They just change their routes.'},
  {id:'y2259-envoys', years:[2259,2259], ask:'Who’s moving on the station?', text:'The ambassadors have stopped speaking the same way to each other. Something is being arranged behind closed doors, and the docks are paying for it in delays.'},
  {id:'y2260-earth', years:[2260,2260], ask:'What’s the word from Earth?', text:'Earth’s orders get stranger every month, and some captains have started ignoring them. Be careful who you tell your plans to. Not everyone here is only listening.'},
  {id:'y2261-alliance', years:[2261,2261], ask:'How is the Alliance doing?', text:'Young, loud and short of ships. Worlds that never agreed on anything are signing the same page. Some of them are already regretting it, and some are not.'},
  {id:'y2261-earth', years:[2261,2261], ask:'Any word on Earth?', text:'The fighting is not over, whatever the news says. Freight to the Sol lanes is paid double, if you can find anyone willing to go.'},
  {id:'y2262-quiet', years:[2262,2262], ask:'How are things?', text:'Quieter than they should be. People are tired, and a tired galaxy does not always keep the peace. Everyone has a list of the ones they lost.'},
  {id:'y2262-minds', years:[2262,2262], ask:'Anything the stations are afraid of?', text:'Minds, mostly. The telepaths are being asked to choose, and the choosing is not always gentle. Keep your own counsel.'},
  {id:'f-narn-surrender', flag:'canon.narnSurrender', ask:'What happened to the Narn?', text:'They say the Narn homeworld has given in. Bowls are going out for the refugees at half the ports I know, and the Narn here are not asking for pity.'},
  {id:'f-kosh-dead', flag:'canon.koshDead', ask:'Is it true about the Vorlon ambassador?', text:'Gone, they say, and nobody will say how. Since then every delegation here has been counting its friends.'},
  {id:'f-ancients', flag:'canon.ancientsDeparted', ask:'What’s changed out in the dark?', text:'The old ones have gone, if you believe the dockside, and the sky is quieter for it. That does not make it safe. It only makes it ours.'},
  {id:'f-gorash', flag:'canon.gorashShadowStrike', ask:'What happened at Gorash?', text:'Something from the dark came down on it. The Narn there say it was not a raid. A raid leaves something behind to bury.'},
];
