// Bounded, ordinary JSON assignments from one unchanged schema-validated
// loadout. The caller has verified exactly one valid slotId or mountId.
// Checks location occupancy only; it cannot establish item-instance custody.
export function checkG1LocationOccupancy(assignments) {
  const used={slot:new Map(),mount:new Map()};
  for(let index=0;index<assignments.length;index++){
    const entry=assignments[index];
    const kind=Object.hasOwn(entry,'slotId')?'slot':'mount';
    const id=kind==='slot'?entry.slotId:entry.mountId;
    if(used[kind].has(id)) return {ok:false,code:'LOCATION_OCCUPIED',kind,id,firstIndex:used[kind].get(id),index};
    used[kind].set(id,index);
  }
  return {ok:true};
}
