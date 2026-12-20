import {canStore,storageRequirement} from '../../packages/sim/outfit-storage.mjs';
import {randomUUID} from 'node:crypto';
import {locate} from '../../packages/sim/regional.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import {portById} from '../../packages/sim/port-services.mjs';

import {canReceiveHardware} from '../../packages/sim/hardware-inventory.mjs';
import {canTradeStoredItem} from '../../packages/sim/property-protection.mjs';
const eligible = (item,account) => canTradeStoredItem({account},item);
const quantity = n => Number.isSafeInteger(n) && n>=0 && n<=1000000;
const creditLimit = Number.MAX_SAFE_INTEGER;

export function createWingGifts(active,seats,rows,commit) {
  const handle=key=>seats.get(key)?.publicHandle;
  const live=(region,key)=>{
    for (const [id,seat] of active) if (seat===key) {
      const world=locate(region,id);
      if(world) return {world,pilot:world.pilots.get(id)};
    }
  };
  const accountFor=(region,key)=>live(region,key)?.pilot.account || seats.get(key)?.account;
  const validPort=(world,pilot)=>pilot.docked && !world.tradeRestricted && !world.dockingClosed && portById.get(pilot.portId)?.systemId===world.systemId;
  const known=key=>seats.get(key)?.known || [];
  const label=key=>seats.get(key)?.name || 'Wing pilot';
  const privates=(record,key)=>record.from===key || record.to===key;
  const location=(world,pilot,record)=>validPort(world,pilot) && pilot.portId===record.portId;

  function view(region,id) {
    const key=active.get(id);
    const self=live(region,key);
    if (!self) return null;
    const {world,pilot}=self;
    const roster=known(key).filter(other=>seats.has(other)).map(other=>({
      handle:handle(other),name:label(other),online:!!live(region,other),
    }));
    const gifts=Array.from(rows.values()).filter(record=>privates(record,key)).reverse();
    const data=record=>({
      id:record.id,name:(record.from===key?record.toName:record.fromName) || label(record.from===key?record.to:record.from),
      outbound:record.from===key,
      status:record.status,credits:record.credits,crates:record.crates,ore:record.ore,item:record.item,
      berth:record.portId && portById.get(record.portId)?.name,
      canClaim:location(world,pilot,record) && ((record.status==='pending' && record.to===key) || (record.status==='returned' && record.from===key)),
      canDecline:record.status==='pending' && record.to===key,canRecall:record.status==='pending' && record.from===key,
    });
    const pending=gifts.filter(record=>record.status==='pending' || record.status==='returned');
    return {seq:pilot.account.giftSeq || 0,notice:pilot.account.giftNotice || '',roster,
      berth:validPort(world,pilot) ? portById.get(pilot.portId).name : '',
      berthId:validPort(world,pilot) ? pilot.portId : null,
      items:(pilot.account.items || []).filter(item=>eligible(item,pilot.account)),
      claims:pending.map(data),receipts:gifts.filter(record=>!pending.includes(record)).slice(0,10).map(data)};
  }

  function order(region,id,request) {
    const key=active.get(id), self=live(region,key);
    if (!self || !Number.isSafeInteger(request?.seq) || request.seq<1) return;
    const {world,pilot}=self;
    const a=pilot.account;
    if (request.seq<=(a.giftSeq || 0)) return;
    const reject=notice=>{a.giftNotice=notice;};
    let record, next, counterpart;
    switch (request.action) {
      case 'sendCredits':
      case 'deposit': {
        const to=known(key).find(other=>handle(other)===request.to);
        if (!to || to===key || !accountFor(region,to)) return reject('Choose a known roster pilot.');
        if (Array.from(rows.values()).filter(row=>row.from===key && Date.now()-row.created<60000).length>=12) {
          return reject('Wait a minute before sending more gifts.');
        }
        const start={id:randomUUID(),from:key,to,fromName:label(key),toName:label(to),created:Date.now()};
        if (request.action==='sendCredits') {
          const credits=request.credits;
          counterpart=accountFor(region,to);
          if (!quantity(credits) || !credits || a.credits<credits || counterpart.credits>creditLimit-credits) {
            return reject('Enter a valid amount of available credits.');
          }
          record={...start,status:'credits',credits};
        } else {
          if (!validPort(world,pilot) || request.portId!==pilot.portId) return reject('Dock at the reviewed public berth to deposit this gift.');
          const crates=request.crates ?? 0, ore=request.ore ?? 0;
          const item=request.itemId && a.items?.find(item=>item.id===request.itemId && eligible(item,a));
          if ((request.itemId && !item) || !quantity(crates) || !quantity(ore) || crates>a.crates ||
              ore>(a.ore || 0) || (!crates && !ore && !item)) return reject('Choose available cargo or an eligible stored item.');
          record={...start,status:'pending',portId:pilot.portId,crates,ore,item:item || null};
        }
        next=record.status;
        break;
      }
      case 'claim':
      case 'decline':
      case 'recall': {
        record=rows.get(request.id);
        if (!record || !privates(record,key)) return;
        if (request.action==='claim') {
          if (!((record.status==='pending' && record.to===key) || (record.status==='returned' && record.from===key))) return;
          if (!location(world,pilot,record)) return reject('Dock at the named deposit berth to collect this gift.');
          if(record.status==='pending' && !canReceiveHardware(pilot,record.item))return reject('Collect patron hardware at its homeworld with the matching compact.');
          if (occupiedHold(a)+record.crates+record.ore>pilot.cargoCapacity) {
            return reject('Free enough hold space before collecting this gift.');
          }
          if(record.item && !canStore(pilot,record.item))return reject(storageRequirement(pilot,record.item));
          if (record.item && a.items?.some(item=>item.id===record.item.id)) return reject('This item is already in your inventory.');
          next='claimed';
        } else {
          if (record.status!=='pending' || (request.action==='decline' ? record.to!==key : record.from!==key)) return;
          next='returned';
        }
        break;
      }
      default: return;
    }

    const previousRow=rows.get(record.id);
    const previousSelf=structuredClone(a);
    const previousCounterpart=counterpart && structuredClone(counterpart);
    const addPhysical=sign=>{
      a.crates+=sign*record.crates;
      a.ore=(a.ore || 0)+sign*record.ore;
      if(record.item) a.items=sign===1 ? [...(a.items || []),record.item] : a.items.filter(item=>item.id!==record.item.id);
    };
    if (next==='credits') {
      a.credits-=record.credits;
      counterpart.credits+=record.credits;
      counterpart.giftNotice='Received '+record.credits+' credits from '+label(key)+'.';
      a.giftNotice='Sent '+record.credits+' credits to '+label(record.to)+'.';
    } else if (next==='pending') {
      addPhysical(-1);
      a.giftNotice='Gift deposited at '+portById.get(record.portId).name+'.';
    } else if (next==='claimed') {
      addPhysical(1);
      a.giftNotice='Gift collected from '+portById.get(record.portId).name+'.';
    } else a.giftNotice='Gift returned to the sender’s claim at '+portById.get(record.portId).name+'.';
    a.giftSeq=request.seq;
    rows.set(record.id,{...record,status:next});
    try {commit(region);} catch(error) {
      Object.keys(a).forEach(field=>delete a[field]);
      Object.assign(a,previousSelf);
      if (counterpart) {
        Object.keys(counterpart).forEach(field=>delete counterpart[field]);
        Object.assign(counterpart,previousCounterpart);
      }
      if (previousRow) rows.set(record.id,previousRow);
      else rows.delete(record.id);
      throw error;
    }
  }
  return {view,order};
}
