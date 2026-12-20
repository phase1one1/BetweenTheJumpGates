// Pure formatting for the pilot screen "Station access" list (faction consequences P3). No DOM.
// Packet shape (state.pilotAccess, this pilot only):
//   {stations:[{stationId,label,zones:[{id,label,status:'granted'|'available'|'locked'|'closed',held,default?,reason?,needs?:[label]}]}]}
// Status is always written as words; nothing here depends on colour.
export const statusLabels=Object.freeze({granted:'Granted',available:'Not yet granted',locked:'Locked',closed:'Closed'});
export const emptyAccessText='No station zones known yet. Dock at a station to see its access zones.';
const text=value=>typeof value==='string'?value.replace(/\p{Cc}/gu,' ').trim().slice(0,80):'';

// A packet without the field means "unchanged": keep the last good value. A malformed packet is ignored too.
export function mergeAccess(previous,packet){
  return packet&&typeof packet==='object'&&Array.isArray(packet.stations)?packet:previous;
}
// The port desk and the pilot screen read the same retained value. It is updated on every state packet by the pilot screen
// (main.js calls it each frame, docked or not), so a grant that arrives in flight is not missed by the port desk.
let latest;
export function rememberAccess(packet){latest=mergeAccess(latest,packet);return latest;}
export const currentAccess=()=>latest;
export function forgetAccess(){latest=undefined;}
function zoneRow(zone){
  const status=Object.hasOwn(statusLabels,zone.status)?zone.status:'available';
  return {id:text(zone.id),label:text(zone.label),status,statusLabel:statusLabels[status],home:zone.default===true,reason:text(zone.reason),needs:(Array.isArray(zone.needs)?zone.needs:[]).map(text).filter(Boolean)};
}
export function accessStations(view){
  if(!view||!Array.isArray(view.stations))return [];
  return view.stations.filter(s=>s&&typeof s.stationId==='string'&&text(s.label)&&Array.isArray(s.zones)).map(s=>({
    stationId:s.stationId,label:text(s.label),zones:s.zones.filter(z=>z&&typeof z.id==='string'&&text(z.label)).map(zoneRow)}));
}
// One line per zone, e.g. "Granted", "Closed: local warrant", "Locked: needs Red Sector first", "Open to every pilot".
export function zoneDetail(row){
  const parts=[row.home?'Open to every pilot':row.statusLabel];
  if(row.status==='closed'&&row.reason)parts[0]='Closed: '+row.reason;
  else if(row.status==='locked'&&row.reason)parts[0]='Locked: '+row.reason;
  else if(row.status==='locked'&&row.needs.length)parts[0]='Locked: needs '+row.needs.join(' and ')+' first';
  return parts.join(' · ');
}
// Names of the granted, non-default zones at one station (what the port services read), or null when none.
export function usableZoneIds(view,stationId){
  const station=accessStations(view).find(s=>s.stationId===stationId);
  const ids=(station?.zones??[]).filter(z=>z.status==='granted'&&!z.home).map(z=>z.id);
  return ids.length?ids:null;
}
// [{title, rows:[[zone label, detail]]}] for the pilot screen, plus the empty text.
export function accessSection(view){
  const stations=accessStations(view);
  return {stations:stations.map(s=>({title:s.label,rows:s.zones.map(z=>[z.label,zoneDetail(z)])})),empty:stations.length?'':emptyAccessText};
}
