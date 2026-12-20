// Bounded ordinary JSON hull, already schema-validated and unchanged since
// validation. This captures local identity only, not occupancy or fit.
export function createG1HullLocalIdentity(hull) {
  const locations = {slot:new Map(), mount:new Map()};
  for (const [kind, entries] of [['slot',hull.slots],['mount',hull.mounts]]) {
    for (let index=0; index<entries.length; index++) {
      const id=entries[index].id;
      if (locations[kind].has(id)) return {ok:false,code:'DUPLICATE_LOCATION',kind,id,firstIndex:locations[kind].get(id),index};
      locations[kind].set(id,index);
    }
  }
  return Object.freeze({ok:true,resolve(kind,id) {
    if (kind!=='slot' && kind!=='mount') return {ok:false,code:'INVALID_NAMESPACE'};
    if (!locations[kind].has(id)) return {ok:false,code:'MISSING_LOCATION'};
    return {ok:true,index:locations[kind].get(id)};
  }});
}
