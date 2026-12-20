// Public facts drawn from an active incident. The market quotes the actual bid separately.
export function supplyDispatch(effect){
  if(effect.type!=='price'||!effect.incident||!effect.commodityName)return;
  const {commodityId:id,commodityName:name,relief,multiplier}=effect;
  if(Number.isSafeInteger(relief?.remaining)&&relief.remaining>=0){
    return {id,name,status:relief.remaining?'shortage':'restored',remaining:relief.remaining};
  }
  if(multiplier>1)return {id,name,status:'shortage'};
  if(multiplier<1)return {id,name,status:'eased'};
}

export function supplyDispatchText({name,status,remaining}){
  if(status==='restored')return name+' shortage cleared';
  if(status==='eased')return name+' prices eased';
  return name+' shortage'+(remaining===undefined?'':' · '+remaining+' '+(remaining===1?'lot':'lots')+' needed');
}
