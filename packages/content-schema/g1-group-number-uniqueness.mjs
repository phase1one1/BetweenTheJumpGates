// One bounded, ordinary, unchanged, schema-validated effective G1 loadout's
// weaponGroups array. This does not validate values, mounts or gameplay policy.
export function checkG1GroupNumberUniqueness(groups){
  const seen=new Map();
  for(let index=0;index<groups.length;index++){
    const number=groups[index].group;
    if(seen.has(number))return {ok:false,code:'DUPLICATE_GROUP_NUMBER',number,firstIndex:seen.get(number),index};
    seen.set(number,index);
  }
  return {ok:true};
}
