import goods from '../../content/systems/commodities.json' with {type:'json'};
import {boardingTargets,boardingDistance,BOARDING_RADIUS,BOARDING_SPEED} from './boarding.mjs';
import {salvageCache,limitSalvageCaches} from './salvage-caches.mjs';
import {occupiedHold} from './cargo.mjs';
import {canJettisonStoredItem} from './property-protection.mjs';
import {canStore} from './outfit-storage.mjs';
import {interactionPoint,interactionRadius} from './flight.mjs';
import {ammunition} from './flight-content.mjs';
import {ammoReserveLimit} from './boarding-ammo.mjs';

const validPilot=(world,pilot,order)=>pilot && world.pilots.get(pilot.id)===pilot && (!pilot.docked || order?.action==='jettison') && !pilot.jump && !pilot.disabled && !pilot.trainingRecoverySeconds;
function dockedDrop(world,pilot){
  const site=world.sites.find(s=>s.id===pilot.portId&&s.kind==='port'&&!s.destroyed);
  if(!site)return;
  const center=interactionPoint(site),radius=interactionRadius(site),direction=site.departure??[0,0,1];
  if(!Array.isArray(direction)||direction.length!==3||![center.x,center.y,center.z,radius,...direction].every(Number.isFinite))return;
  const length=Math.hypot(...direction);if(length<=0||radius<=0)return;
  const [x,y,z]=direction.map(v=>v/length),horizontal=Math.hypot(x,z),side=horizontal?{x:z/horizontal,z:-x/horizontal}:{x:1,z:0};
  const point={x:center.x+x*(radius+65)+side.x*200,y:center.y+y*(radius+65),z:center.z+z*(radius+65)+side.z*200};
  return Object.values(point).every(Number.isFinite)?{...point,port:site.name}:undefined;
}
export function lootAvailable(pilot,target){
  return target?.lootManifest && target.boardingState==='plundered' && target.hull>0 && !target.destroyed && !target.exploding &&
    pilot.speed<=BOARDING_SPEED && boardingDistance(pilot,target)<=BOARDING_RADIUS;
}
export function lootOrder(world,pilot,order,commit){
  if(!validPilot(world,pilot,order) || !order || !['takeLoot','jettison'].includes(order.action))return false;
  if(order.allThatFits!==undefined && (order.action!=='takeLoot' || order.allThatFits!==true ||
    order.itemId!==undefined || order.commodityId!==undefined || order.ammoId!==undefined || order.quantity!==undefined))return false;
  if(order.action==='takeLoot' && [order.itemId,order.commodityId,order.ammoId].filter(value=>value!==undefined).length>1)return false;
  const berthDrop=pilot.docked?dockedDrop(world,pilot):undefined;
  if(pilot.docked&&!berthDrop)return false;
  const before=structuredClone(pilot.account);
  const target=order.action==='takeLoot' && boardingTargets(world).find(ship=>ship.id===order.targetId);
  const prior=target && structuredClone(target.lootManifest);
  const wasDestroyed=target?.destroyed;
  let cache;
  try{
    if(order.action==='takeLoot'){
      if(!lootAvailable(pilot,target) || order.revision!==target.lootManifest.revision)return false;
      const manifest=target.lootManifest;
      if(order.allThatFits){
        const ids=manifest.items.map(item=>item.id);
        if(ids.some(id=>typeof id!=='string'||!id) || new Set(ids).size!==ids.length)return false;
        const held=new Set((pilot.account.items??[]).map(item=>item.id));
        let outfits=0,cargoUnits=0,rounds=0;
        for(const item of [...manifest.items]){
          const owner=target.lootOwners?.[item.id];
          if(held.has(item.id) || owner && owner!==(pilot.legalId || pilot.id) || !canStore(pilot,item))continue;
          const {eligibleName,...stored}=item;
          (pilot.account.items??=[]).push(stored);held.add(item.id);
          manifest.items.splice(manifest.items.findIndex(entry=>entry.id===item.id),1);outfits++;
        }
        for(const entry of manifest.cargo){
          const good=entry.commodityId==='ore'?{hold:1}:goods.goods[entry.commodityId];
          if(!good || !Number.isSafeInteger(entry.quantity) || entry.quantity<1)continue;
          const free=Math.max(0,pilot.cargoCapacity-occupiedHold(pilot.account));
          const quantity=Math.min(entry.quantity,Math.floor(free/good.hold));
          if(!Number.isSafeInteger(quantity)||quantity<1)continue;
          entry.quantity-=quantity;cargoUnits+=quantity*good.hold;
          if(entry.commodityId==='ore')pilot.account.ore=(pilot.account.ore??0)+quantity;
          else if(entry.commodityId==='pressure-seals')pilot.account.crates=(pilot.account.crates??0)+quantity;
          else{const cargo=pilot.account.commodityCargo??={};cargo[entry.commodityId]=(cargo[entry.commodityId]??0)+quantity;}
        }
        for(const entry of manifest.ammo??[]){
          const held=pilot.account.ammoReserve?.[entry.ammoId]??0;
          const limit=ammoReserveLimit(entry.ammoId);
          if(!Object.hasOwn(ammunition,entry.ammoId)||!Number.isSafeInteger(entry.quantity)||entry.quantity<1||!Number.isSafeInteger(held)||held<0||held>limit)continue;
          const quantity=Math.min(entry.quantity,limit-held);if(!quantity)continue;
          (pilot.account.ammoReserve??={})[entry.ammoId]=held+quantity;entry.quantity-=quantity;rounds+=quantity;
        }
        if(!outfits&&!cargoUnits&&!rounds)return false;
        pilot.account.receipt='Recovered '+outfits+' outfit'+(outfits===1?'':'s')+', '+cargoUnits+' hold unit'+(cargoUnits===1?'':'s')+' of cargo and '+rounds+' rounds.';
      }else if(order.itemId){
        const index=manifest.items.findIndex(item=>item.id===order.itemId);
        const item=manifest.items[index],owner=target.lootOwners?.[order.itemId];
        if(index<0 || owner && owner!==(pilot.legalId || pilot.id) || !canStore(pilot,item))return false;
        const {eligibleName,...stored}=item;
        (pilot.account.items??=[]).push(stored);manifest.items.splice(index,1);
        pilot.account.receipt='Recovered '+item.name+'.';
      }else if(order.ammoId!==undefined){
        const entry=manifest.ammo?.find(item=>item.ammoId===order.ammoId),quantity=order.quantity;
        const held=pilot.account.ammoReserve?.[order.ammoId]??0;
        if(!Object.hasOwn(ammunition,order.ammoId)||!entry||!Number.isSafeInteger(entry.quantity)||!Number.isSafeInteger(quantity)||quantity<1||quantity>entry.quantity||!Number.isSafeInteger(held)||held<0||quantity>ammoReserveLimit(order.ammoId)-held)return false;
        (pilot.account.ammoReserve??={})[order.ammoId]=held+quantity;entry.quantity-=quantity;
        pilot.account.receipt='Recovered '+quantity+' '+ammunition[order.ammoId].name+' rounds to reserve.';
      }else{
        const entry=manifest.cargo.find(item=>item.commodityId===order.commodityId);
        const good=order.commodityId==='ore'?{name:'Ore',hold:1}:goods.goods[order.commodityId],quantity=order.quantity;
        if(!entry || !good || !Number.isSafeInteger(quantity) || quantity<1 || quantity>entry.quantity ||
          occupiedHold(pilot.account)+quantity*good.hold>pilot.cargoCapacity)return false;
        entry.quantity-=quantity;
        if(order.commodityId==='ore')pilot.account.ore=(pilot.account.ore || 0)+quantity;
        else if(order.commodityId==='pressure-seals')pilot.account.crates=(pilot.account.crates??0)+quantity;
        else{const cargo=pilot.account.commodityCargo??={};cargo[order.commodityId]=(cargo[order.commodityId] || 0)+quantity;}
        pilot.account.receipt='Recovered '+quantity+' '+good.name.toLowerCase()+'.';
      }
      manifest.revision++;
      if(target.kind==='salvage' && !manifest.items.length && !manifest.cargo.some(entry=>entry.quantity>0) && !(manifest.ammo??[]).some(entry=>entry.quantity>0))target.destroyed=true;
    }else{
      let cargo=[],items=[];
      if(order.itemId){
        const a=pilot.account,index=a.items?.findIndex(item=>item.id===order.itemId),item=a.items?.[index];
        if(!canJettisonStoredItem(pilot,item))return false;
        a.items.splice(index,1);items=[item];
      }else{
        const id=order.commodityId,quantity=order.quantity;
        if(id!=='ore'&&!Object.hasOwn(goods.goods,id))return false;
        const available=id==='ore'?pilot.account.ore:id==='pressure-seals'?pilot.account.crates:pilot.account.commodityCargo?.[id];
        if(!Number.isSafeInteger(quantity) || quantity<1 || quantity>(available || 0))return false;
        if(id==='ore')pilot.account.ore-=quantity;
        else if(id==='pressure-seals')pilot.account.crates-=quantity;
        else pilot.account.commodityCargo[id]-=quantity;
        cargo=[{commodityId:id,quantity}];
      }
      const seq=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
      const yaw=pilot.yaw || 0;
      const position=berthDrop??{x:pilot.x+Math.cos(yaw)*24,y:pilot.y,z:pilot.z-Math.sin(yaw)*24};
      cache=salvageCache({id:'salvage-'+world.systemId+'-'+seq,name:'Jettisoned supplies',position,yaw,cargo,items,ownerId:pilot.id});
      limitSalvageCaches(world,pilot.id);world.traffic.push(cache);pilot.account.receipt=berthDrop?'Jettisoned supplies in a recoverable cache outside '+berthDrop.port+'.':'Jettisoned supplies beside your ship. Nearby pilots can collect them.';
    }
    commit?.();return true;
  }catch(error){
    pilot.account=before;
    if(target){target.lootManifest=prior;target.destroyed=wasDestroyed;}
    if(cache)world.traffic=world.traffic.filter(ship=>ship!==cache);
    throw error;
  }
}
