// Pure layout helpers for the Outfitter ship view and the pilot loadout map.
//
// Each hull has a square top-down image (apps/client/mount-art/<hull>.webp) baked
// from its flight mesh. frames.json holds five numbers per hull:
//   [centerX, centerZ, halfExtent, beamMeters, lengthMeters]
// The image spans centerX +/- halfExtent across and centerZ +/- halfExtent down
// the page, with the bow (+z) at the top. A mount offset [x, y, z] therefore
// lands at 50 + 50 * (x - cx) / half percent from the left and
// 50 - 50 * (z - cz) / half percent from the top.

export function projectOffset(frame,offset) {
  const [cx,cz,half]=frame;
  return {x:50+50*(offset[0]-cx)/half,y:50-50*(offset[2]-cz)/half};
}

const weaponColumns=[29,50,71];
const weaponRows=[8,22,36,50,64,78,92];

// Pair port and starboard anchors at the same station, even when one
// gun sits a little farther out. Use the hull axis to classify anchors
// and the diagram centerline to align their icons.
export function weaponPairs(weapons,frame){
  const axis=projectOffset(frame,[0,0,0]).x;
  const candidates=[],starboard=weapons.filter(slot=>slot.anchorX>axis+2);
  for(const left of weapons.filter(slot=>slot.anchorX<axis-2)){
    for(const right of starboard){
      const lateral=Math.abs(left.anchorX+right.anchorX-2*axis);
      const depth=Math.abs(left.anchorY-right.anchorY);
      if(lateral<=Math.max(6,(right.anchorX-left.anchorX)*.2)&&depth<=6)
        candidates.push({left,right,distance:Math.hypot(lateral,depth)});
    }
  }
  const pairs=[],used=new Set();
  for(const {left,right} of candidates.sort((a,b)=>a.distance-b.distance)){
    if(used.has(left)||used.has(right))continue;
    pairs.push([left,right]);
    used.add(left);used.add(right);
  }
  return pairs;
}

// Minimize bow-to-stern displacement without reordering any lane. A
// port/starboard pair reserves both side lanes on one shared row.
function placeWeapons(weapons,frame){
  if(!weapons.length)return weapons;
  const axis=projectOffset(frame,[0,0,0]).x;
  const lane=slot=>slot.anchorX<axis-2?0:slot.anchorX>axis+2?2:1;
  const pairs=weaponPairs(weapons,frame),paired=new Set(pairs.flat());
  const groups=[...pairs,...weapons.filter(slot=>!paired.has(slot)).map(slot=>[slot])]
    .map(slots=>({slots,lanes:slots.map(lane),station:slots.reduce((sum,slot)=>sum+slot.anchorY,0)/slots.length}))
    .sort((a,b)=>a.station-b.station);
  const earliest=[0,0,0];
  for(const {lanes} of groups){
    const row=1+Math.max(...lanes.map(column=>earliest[column]));
    for(const column of lanes)earliest[column]=row;
  }
  const rowCount=Math.max(weaponRows.length,...earliest);
  const rows=rowCount===weaponRows.length?weaponRows:Array.from({length:rowCount},(_,i)=>8+84*i/(rowCount-1));
  const cache=new Map();
  function solve(index,last){
    if(index===groups.length)return {cost:0};
    const key=[index,...last].join('/');
    if(cache.has(key))return cache.get(key);
    const {lanes,station}=groups[index];
    let best;
    for(let row=1+Math.max(...lanes.map(column=>last[column]));row<rows.length;row++){
      const next=[...last];
      for(const column of lanes)next[column]=row;
      const rest=solve(index+1,next);
      if(!rest)continue;
      const cost=(rows[row]-station)**2*lanes.length+rest.cost;
      if(!best||cost<best.cost)best={cost,row,rest};
    }
    cache.set(key,best);
    return best;
  }
  let solved=solve(0,[-1,-1,-1]);
  for(const {slots,lanes} of groups){
    slots.forEach((slot,index)=>Object.assign(slot,{x:weaponColumns[lanes[index]],y:rows[solved.row]}));
    solved=solved.rest;
  }
  return weapons;
}

export const internalLabels={
  shield:'Shield',utility:'Shield',systems:'Shield',screen:'Shield','mage-utility':'Mage tool',marines:'Marines',plating:'Armor',hold:'Hold',
  scanner:'Scanner',drive:'Drive',reactor:'Reactor','aux-reactor':'Aux. reactor',thrusters:'Thrusters',adapter:'Bridge',auxiliary:'Auxiliary',
};
export const internalLabel=id=>internalLabels[id]??id.replaceAll('-',' ');

// Split a hull's mounts into spatial weapon slots (those with an offset) and
// internal slots (everything else). `retrofitOption` is the first retrofit
// offer for the hull, used for the dashed "+" slot while nothing is installed.
// Returns {weapons:[{id,x,y,anchorX,anchorY,mount,retrofit,offer}], internals:[mount], offer}
export function shipViewSlots(hull,frame,retrofitOption) {
  const spatial=hull.mounts.filter(mount=>mount.offset);
  const entries=spatial.map(mount=>({mount,offset:mount.offset,offer:false}));
  // The offer is the next unbought position (the caller passes none once every position is installed).
  if(retrofitOption?.offset)entries.push({mount:{id:retrofitOption.mountId,group:retrofitOption.group,socket:retrofitOption.socket,size:retrofitOption.size,retrofit:true},offset:retrofitOption.offset,offer:true});
  const weapons=entries.map(entry=>{
    const anchor=projectOffset(frame,entry.offset);
    return {id:entry.mount.id,mount:entry.mount,offer:entry.offer,anchorX:anchor.x,anchorY:anchor.y};
  });
  return {weapons:placeWeapons(weapons,frame),internals:hull.mounts.filter(mount=>!mount.offset)};
}

export function massBar(usedKg,capacityKg) {
  const ratio=capacityKg>0?usedKg/capacityKg:(usedKg>0?Infinity:0);
  return {percent:Math.max(0,Math.min(100,ratio*100)),over:usedKg>capacityKg};
}
