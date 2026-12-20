// Friendly pilots on the star chart (owner 2026-11-29). The server roster (pilotRoster in packages/sim/regional.mjs) already leaves
// hostile pilots out; this only turns it into one chip per pilot, attached to the system a click on it should route to.
// A pilot in hyperspace is attached to the destination system. Pure: no DOM, so charts.js can fold the result into its redraw key.
export function friendChips(roster,systemName=id=>id) {
  const chips=[];
  for(const pilot of Array.isArray(roster) ? roster : []) {
    let systemId,text;
    if(pilot.status==='hyperspace') {
      systemId=pilot.destination;
      text='in hyperspace to '+(pilot.destinationName || systemName(systemId));
    } else if(pilot.status==='docked') {
      systemId=pilot.systemId;
      text='docked at '+(pilot.portName || 'port');
    } else {
      systemId=pilot.systemId;
      text='in flight';
    }
    if(!systemId || !pilot.name)continue;
    chips.push({systemId,callsign:pilot.name,text});
  }
  return chips.sort((a,b)=>a.systemId.localeCompare(b.systemId) || a.callsign.localeCompare(b.callsign));
}

// The ids of friendly pilots that are flying in the recipient's own system, for the flight HUD.
export const friendIdsInFlight=roster=>new Set((Array.isArray(roster) ? roster : []).filter(pilot=>pilot.sameSystem && pilot.status==='flight').map(pilot=>pilot.id));
