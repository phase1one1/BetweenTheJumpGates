// What the client calls a flight in a private copy of the world: a replay of a mission, or a flight that stands apart from the campaign
// (packages/sim/apart-flight.mjs) and is being flown for real. Only the second shows a year of its own.
const replay={leave:'Leave replay',now:'Replay in progress',following:(leader,title)=>'Following '+leader+' into a replay of '+title+'. Leave any time.'};
const apart={leave:'Leave flight',now:'This flight is apart from your campaign',following:(leader,title)=>'Following '+leader+' into '+title+'. Leave any time.'};
export const privateFlightWords=state=>state?.missionSystem?.shownYear?apart:replay;
