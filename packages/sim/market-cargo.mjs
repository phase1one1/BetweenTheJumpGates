import {occupiedHold} from './cargo.mjs';
import {trainedHoldCapacity} from './pilot-training.mjs';

const seals='pressure-seals';
export const commodityAboard=(hold,id)=>id===seals ? (hold.crates??0) : (hold.commodityCargo?.[id]??0);
export function roomIn(hold,ranks){
  // The owner snapshot already shows the trained capacity. On the server
  // the persistent contract carries only the untrained hold.
  const capacity=hold.baseCapacity===undefined?trainedHoldCapacity(hold.capacity??0,ranks):hold.capacity;
  return Math.max(0,capacity-occupiedHold(hold));
}

export function marketHolds(pilot,buying=true){
  const holds=[{owner:pilot.account,free:Math.max(0,pilot.cargoCapacity-occupiedHold(pilot.account))}];
  for(const hire of (pilot.account.hires??[]).slice(0,4)){
    // A continuing crew can load for its next departure while awaiting renewal.
    if(buying && !(hire.remaining>0 || (pilot.docked && hire.remaining===0 && !hire.release)))continue;
    holds.push({owner:hire,free:roomIn(hire,pilot.account.training?.ranks??pilot.training?.ranks)});
  }
  return holds;
}

// The snapshot hides marketOrigin. It carries this summary instead (bonded-storage-state.mjs): where a verified lot was bought,
// which is all the planner and the Trading post need to tell goods bought here from goods brought in.
export const originOf=(owner,id)=>owner.marketOrigin?.[id]??owner.marketHere?.[id];
export function publicOrigins(owner){
  const out={};
  for(const [id,origin] of Object.entries(owner.marketOrigin??{})){
    const aboard=commodityAboard(owner,id);
    if(origin?.portId&&aboard>0&&origin.quantity===aboard)out[id]={portId:origin.portId,quantity:aboard};
  }
  return Object.keys(out).length?out:undefined;
}

export function aboardWing(pilot,id){
  return marketHolds(pilot,false).reduce((n,h)=>n+commodityAboard(h.owner,id),0);
}

// Place two-unit lots before single lots. A single lot cannot span two holds.
// Simulate the entire order before touching any credits, cargo or stock.
export function allocateCargo(pilot,lines,buying,planned=false){
  // An auto-loaded itinerary relies on its holds surviving the first hop.
  const holds=marketHolds(pilot,buying).filter(h=>!planned || !h.owner.release);
  const transfers=[];
  for(const line of [...lines].sort((a,b)=>b.row.hold-a.row.hold)){
    const {row}=line;
    let left=line.quantity;
    for(const hold of holds){
      const {owner}=hold;
      const count=Math.min(left,buying?Math.floor(hold.free/row.hold):commodityAboard(owner,row.id));
      if(!count)continue;
      transfers.push({owner,line,count});
      hold.free-=count*row.hold;
      left-=count;
      if(!left)break;
    }
    if(left)return null;
  }
  return transfers;
}

export function changeCargo(owner,id,delta){
  const count=commodityAboard(owner,id)+delta;
  if(id===seals)owner.crates=count;
  else (owner.commodityCargo??={})[id]=count;
}

// Only verifiable purchases qualify as relief. Treat mixed provenance or
// externally changed holds conservatively. A buyback here cannot earn credit.
export function applyTransfer({owner,line,count},buying,portId){
  const {id}=line.row;
  const aboard=commodityAboard(owner,id);
  const origin=owner.marketOrigin?.[id];
  const verified=origin?.quantity===aboard;
  let imported=0;
  if(buying){
    const same=!aboard || (verified && origin.portId===portId);
    const cost=Math.floor(line.total/line.quantity);
    (owner.marketOrigin??={})[id]={portId:same?portId:null,quantity:aboard+count,
      unitCost:aboard?Math.min(origin?.unitCost??1,cost):cost};
  }else{
    if(verified && origin.portId && origin.portId!==portId)imported=count;
    if(verified && count<aboard)origin.quantity-=count;
    else if(owner.marketOrigin)delete owner.marketOrigin[id];
  }
  changeCargo(owner,id,buying?count:-count);
  return imported;
}
