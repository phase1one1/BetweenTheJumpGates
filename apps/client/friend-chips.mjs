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

// The friend who has just jumped from this gate and can be followed (hyperspace-wing.mjs tripToFollow), or undefined.
export const friendToFollow=roster=>(Array.isArray(roster) ? roster : []).find(pilot=>pilot.canFollow);

// Where the wingmates of a hyperspace trip are, in lane metres, for the marks on the screen and the radar. One in an ambush is on the lane as well.
export const laneMates=hyper=>(hyper?.wing ?? []).filter(mate=>mate.name && Number.isFinite(mate.lu)).map(mate=>({id:mate.id,name:mate.name,kind:'pilot',laneContact:true,
  x:mate.x,y:mate.y,z:mate.lu*hyper.metresPerLu}));

// The ids of friendly pilots that are flying in the recipient's own system, for the flight HUD.
export const friendIdsInFlight=roster=>new Set((Array.isArray(roster) ? roster : []).filter(pilot=>pilot.sameSystem && pilot.status==='flight').map(pilot=>pilot.id));
