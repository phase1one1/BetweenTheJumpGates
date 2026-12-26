import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {inventoryDisplayName} from '../../packages/sim/catalog-presentation.mjs';
import {rarityLabel} from './rarity-label.mjs';

const number=new Intl.NumberFormat('en-US');

function holdings(account) {
  const amounts=new Map([
    ['credits',account.credits ?? 0],['ore',account.ore ?? 0],['pressure-seals',account.crates ?? 0],
    ['office:pressure-seals',account.recoverySeals ?? 0],
  ]);
  for(const [id,count] of Object.entries(account.commodityCargo ?? {}))if(id!=='pressure-seals')amounts.set(id,count);
  for(const [id,count] of Object.entries(account.recoveryCargo ?? {}))amounts.set('office:'+id,count);
  const items=new Map((account.items ?? []).map(item=>[item.id,item]));
  // Old saved trade offers can return their escrow on reconnect.
  const escrow=account.tradeEscrow;
  if(escrow){
    for(const [id,key] of [['credits','credits'],['ore','ore'],['pressure-seals','crates']]){
      amounts.set(id,amounts.get(id)+(escrow[key] ?? 0));
    }
    if(escrow.item)items.set(escrow.item.id,escrow.item);
  }
  const pending=new Map();
  for(const delivery of account.pendingLoot ?? []){
    const key=JSON.stringify([delivery.destination,delivery.title]);
    const entry=pending.get(key) ?? {count:0,name:delivery.portName ?? delivery.destination};
    entry.count++;
    pending.set(key,entry);
  }
  return {amounts,items,pending};
}

export function createAcquisitionTracker(){
  let last,seat;
  return {
    reset(){last=seat=undefined;},
    observe(pilot,suppressed=false,openingItemId){
      if(!pilot?.account){last=seat=undefined;return [];}
      const next=holdings(pilot.account),before=last;
      // A prize that arrives with its mission's result is opened there: naming it here would give it away.
      const result=pilot.account.missionResult;
      next.resultId=result?.runId;
      const settled=!!before&&!!next.resultId&&before.resultId!==next.resultId;// the result screen shows this pay itself
      const opening=new Set(settled?(result?.items??[]).filter(item=>item.prize).map(item=>item.id):[]);
      const baseline=!before || seat!==pilot.id;
      last=next;seat=pilot.id;
      if(baseline || suppressed || pilot.trainingRecoverySeconds)return [];
      const gains=[];
      for(const [id,amount] of next.amounts){
        const count=amount-(before.amounts.get(id) ?? 0);
        if(count<=0||settled&&id==='credits')continue;
        const office=id.startsWith('office:');
        const name=commodities.goods[office?id.slice(7):id]?.name ?? (id==='ore'?'Ore':id);
        gains.push({key:id,count,name:id==='credits'?'cr':name,detail:office?'Prize office':''});
      }
      for(const [id,item] of next.items){
        if(id!==openingItemId&&!opening.has(id)&&!before.items.has(id))gains.push({key:'item:'+id,count:1,name:inventoryDisplayName(item),detail:rarityLabel(item.rarity)});
      }
      const told=settled&&(result?.items??[]).some(item=>item.status==='waiting');// the result screen says where it waits
      if(!told)for(const [key,entry] of next.pending){
        const count=entry.count-(before.pending.get(key)?.count ?? 0);
        if(count>0)gains.push({key:'pending:'+key,count,name:'Sealed reward',detail:'Collect at '+entry.name});
      }
      return gains;
    },
  };
}

const lifetime=6000;
export function createAcquisitionFeed(panel){
  const tracker=createAcquisitionTracker(),rows=new Map();
  const home=panel.parentNode,nextSibling=panel.nextSibling;
  let timer;
  function place(){
    const modal=document.activeElement?.closest('dialog:modal') ?? [...document.querySelectorAll('dialog:modal')].at(-1);
    if(!panel.hidden&&modal){
      if(panel.parentElement!==modal){
        if(panel.matches(':popover-open'))panel.hidePopover();
        modal.append(panel);panel.popover='manual';
      }
      if(!panel.matches(':popover-open'))panel.showPopover();
    }else if(panel.hasAttribute('popover')){
      if(panel.matches(':popover-open'))panel.hidePopover();
      panel.removeAttribute('popover');
      home.insertBefore(panel,nextSibling?.parentNode===home?nextSibling:null);
    }
  }
  function redraw(){
    clearTimeout(timer);
    const now=Date.now();
    for(const [key,row] of rows)if(row.until<=now)rows.delete(key);
    panel.replaceChildren();
    for(const {count,name,detail} of rows.values()){
      const row=document.createElement('li');
      row.textContent='+'+number.format(count)+' '+name+(detail?' · '+detail:'');
      panel.append(row);
    }
    panel.hidden=!rows.size;
    place();
    if(rows.size)timer=setTimeout(redraw,Math.max(1,Math.min(...Array.from(rows.values(),row=>row.until))-now));
  }
  function clear(){
    if(timer || rows.size){clearTimeout(timer);timer=undefined;rows.clear();panel.replaceChildren();}
    panel.hidden=true;
    place();
  }
  return {
    update(pilot,outfitting,openingItemId){
      const gains=tracker.observe(pilot,outfitting,openingItemId);
      if(!pilot || outfitting || pilot.trainingRecoverySeconds){clear();return;}
      if(!gains.length){place();return;}
      const now=Date.now();
      for(const gain of gains){
        const prior=rows.get(gain.key);
        rows.set(gain.key,{...gain,count:gain.count+(prior?.until>now?prior.count:0),until:now+lifetime});
      }
      redraw();
    },
    reset(){tracker.reset();clear();},
  };
}
