// Who was in a fight and where each group stood when it came in, for the combat lines of the playtest log. Only reads.
//   came:[[seconds,ships,range,right,up],…]  seconds into the fight (0: there when it opened), ships that came in together, the range in metres
//   and the degrees right of and above the pilot's nose (roll left out) to the first of them; at most MAX_WAVES entries, later ships are counted in `cameLater`.
export const SIGHT=12000,MAX_SHIPS=96,MAX_WAVES=4,MAX_GROUPS=12;
const DEGREE=180/Math.PI,finite=value=>Number.isFinite(value)?value:0;

/** Where `ship` is as the pilot sees it: [range in metres, degrees right of the nose, degrees above it]. */
export function whereFrom(pilot,ship){
  const d=[ship.x-pilot.x,ship.y-pilot.y,(ship.z??0)-(pilot.z??0)].map(finite),range=Math.hypot(...d),yaw=finite(pilot.yaw),pitch=finite(pilot.pitch);
  if(range<1)return [0,0,0];
  const flat=Math.sin(yaw)*d[0]+Math.cos(yaw)*d[2],ahead=flat*Math.cos(pitch)+d[1]*Math.sin(pitch),up=d[1]*Math.cos(pitch)-flat*Math.sin(pitch),right=Math.cos(yaw)*d[0]-Math.sin(yaw)*d[2];
  const side=Math.round(Math.atan2(right,ahead)*DEGREE)||0;
  return [Math.round(range),side===-180?180:side,Math.round(Math.asin(Math.max(-1,Math.min(1,up/range)))*DEGREE)||0];
}
/** Notes the ships that are in reach for the first time. `book`: Map of ship id to {ref,friend,at,where}. */
export function noteCompany(book,pilot,ships,seconds,isFriend){
  for(const ship of ships){
    if(book.size>=MAX_SHIPS)return;
    if(ship===pilot||book.has(ship.id)||ship.destroyed||!(ship.hull>0))continue;
    const where=whereFrom(pilot,ship);if(where[0]<=SIGHT)book.set(ship.id,{ref:ship,friend:isFriend(ship),at:Math.round(seconds),where});
  }
}
/** The arrivals of these ships as {came,cameLater}; {} when none was noted. */
export function arrivals(book,ids){
  const waves=new Map();for(const id of ids){const row=book.get(id);if(row){const wave=waves.get(row.at)??[row.at,0,...row.where];wave[1]++;waves.set(row.at,wave);}}
  const came=[...waves.values()].sort((a,b)=>a[0]-b[0]),later=came.slice(MAX_WAVES).reduce((sum,wave)=>sum+wave[1],0);
  return came.length?{came:came.slice(0,MAX_WAVES),...(later&&{cameLater:later})}:{};
}
/** The pilot's own side as groups like the enemies: [{hull,faction,count,lost,came}]. */
export function friends(book){
  const groups=new Map();
  for(const [id,{ref,friend}] of book)if(friend){const hull=String(ref.hullId??'unknown').slice(0,48),faction=ref.fleetFaction??ref.faction??null,key=hull+'|'+faction,row=groups.get(key)??{hull,faction,count:0,lost:0,ids:[]};
    row.count++;if(ref.destroyed||ref.hull<=0)row.lost++;row.ids.push(id);groups.set(key,row);}
  return [...groups.values()].sort((a,b)=>b.count-a.count).slice(0,MAX_GROUPS).map(({ids,...row})=>({...row,...arrivals(book,ids)}));
}
