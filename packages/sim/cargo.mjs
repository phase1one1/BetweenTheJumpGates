import config from '../../content/systems/commodities.json' with {type:'json'};

function commodityHold(account) {
  return Object.entries(account.commodityCargo ?? {}).reduce((used,[id,quantity]) =>
    used+(id!=='pressure-seals' && Object.hasOwn(config.goods,id) ? quantity*config.goods[id].hold : 0),0);
}

// Prize-office cargo stays in its original commodity and consumes space only on collection.
export function awardPrizeCargo(account,capacity,requestedId,quantity){
  const id=Object.hasOwn(config.goods,requestedId)?requestedId:'pressure-seals';
  const good=config.goods[id];
  const loaded=Math.min(quantity,Math.floor(Math.max(0,capacity-occupiedHold(account))/good.hold));
  const held=quantity-loaded;
  if(id==='pressure-seals'){
    account.crates+=loaded;account.recoverySeals=(account.recoverySeals || 0)+held;
  }else{
    if(loaded){
      const cargo=account.commodityCargo ??= {};
      cargo[id]=(cargo[id] || 0)+loaded;
    }
    if(held){
      const office=account.recoveryCargo ??= {};
      office[id]=(office[id] || 0)+held;
    }
  }
  return {id,name:good.name,loaded,held};
}
export function collectPrizeCargo(account,capacity,id='pressure-seals'){
  if(!Object.hasOwn(config.goods,id))return false;
  const seals=id==='pressure-seals';
  const held=seals?account.recoverySeals:account.recoveryCargo?.[id];
  if(!(held>0) || capacity-occupiedHold(account)<config.goods[id].hold)return false;
  if(seals)account.recoverySeals--;else account.recoveryCargo[id]--;
  awardPrizeCargo(account,capacity,id,1);
  account.receipt='One prize-office unit of '+config.goods[id].name.toLowerCase()+' transferred to your hold.';
  return true;
}

export function reservedHold(account) {
  return (account.tradeEscrow?.crates || 0)+(account.tradeEscrow?.ore || 0);
}
export function occupiedHold(account) {
  return (account.missionCargo?.quantity || 0)+(account.encounterTransit?.quantity || 0)+
    account.crates+(account.ore || 0)+commodityHold(account)+reservedHold(account);
}


export function transferTradeCargo(from,to,capacity){
  let free=Math.max(0,capacity-occupiedHold(to)),units=0;
  for(const [id,quantity] of Object.entries(from.commodityCargo ?? {})){
    if(id==='pressure-seals' || !Object.hasOwn(config.goods,id))continue;
    const hold=config.goods[id].hold,count=Math.min(quantity,Math.floor(free/hold));
    if(!count)continue;
    const cargo=to.commodityCargo ??= {};
    cargo[id]=(cargo[id] || 0)+count;
    from.commodityCargo[id]-=count;free-=count*hold;units+=count;
  }
  const ore=Math.min(from.ore || 0,free);
  if(ore){from.ore-=ore;to.ore=(to.ore || 0)+ore;}
  return units+ore;
}
