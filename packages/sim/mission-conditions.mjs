// Additional authoring checks for mission exits, conditional loss paths and local recovery.
import {neighbors} from './galaxy-sortie.mjs';

// The HUD has to offer one destination before a pilot can take the convoy
// through. Route choices therefore belong before staging at this gate.
export function validateConvoyHop(definition,node,escorts,fail){
  const next=[node.onSuccess,...(node.branches??[]).map(branch=>branch.next)].filter(Boolean);
  const destinations=new Set();
  for(const item of escorts){
    const hops=next.map(id=>definition.nodes[id]?.enter?.find(e=>e.type==='transit'&&e.group===item.group));
    if(!hops.some(Boolean))continue;
    for(const hop of hops){
      if(!hop)fail('escort branches disagree on whether to transit');
      if(!neighbors[item.systemId]?.includes(hop.systemId))fail('escort transit needs an adjacent system');
      destinations.add(hop.systemId);
    }
  }
  if(destinations.size>1)fail('escort transit needs one destination per gate crossing');
}
const port=(sites,system,id)=>sites.get(system)?.get(id)?.kind==='port';

export function validateDefense(node,groups,protectedIds,used,fail){
  const item=node.objective,targets=item.groups??[item.group],extra=item.creditGroups??[];
  if(item.grid&&!node.events?.some(event=>event.id===item.grid.until))fail('station defense grid needs a local cutoff event');
  if(!Array.isArray(extra)||item.creditGroups!==undefined&&(!extra.length||extra.length>12||
    new Set(extra).size!==extra.length||extra.some(id=>targets.includes(id))))fail('invalid defense creditGroups');
  if(item.drawFireCredit!==undefined&&(!Number.isFinite(item.drawFireCredit)||item.drawFireCredit<=0||item.drawFireCredit>item.minDamage))
    fail('invalid drawFireCredit');
  if(item.protectGroup!==undefined){
    const ward=groups.get(item.protectGroup);
    if(!ward||ward.systemId!==item.systemId||ward.hostile||ward.hostileOnRelease)fail('protectGroup needs a local friendly group');
  }
  if(!node.onFailure||!Number.isFinite(node.timeout)||node.timeout<=item.seconds||[...targets,...extra].some(group=>{
    const spawn=groups.get(group);
    return spawn?.hostile!==true||spawn.systemId!==item.systemId||protectedIds.has(group);
  }))fail('defend needs a deadline, a failure edge and a local hostile group');
  for(const group of targets){
    if(used.has(group))fail('group may be used in one defense objective '+group);
    used.add(group);
  }
}

// Bind one ordered wing to one finite deck. A later sortie reuses those slots.
export function validateCarrierOrders(effects,definition,fits,fail){
  const spawns=effects.filter(e=>e.type==='spawn'),wings=new Map(),parents=new Set();
  for(const wing of spawns){
    if(wing.carrierGroup===undefined)continue;
    const parentsHere=spawns.filter(p=>p.group===wing.carrierGroup);
    const parent=parentsHere[0],ship=parent?.ships[0],fit=fits[ship?.hullId]?.fighterComplement;
    if(parentsHere.length!==1||!fit||parent.ships.length!==1||(ship.count??1)!==1||ship.disabled||
       parent.systemId!==wing.systemId||!!parent.hostile!==!!wing.hostile||parent.when||parent.chance!==undefined||
       parent.hostileOnRelease===true||parent.group===wing.group||parents.has(parent.group)||spawns.filter(e=>e.group===wing.group).length!==1)
      fail('carrierGroup needs a distinct, guaranteed single carrier on the same side and in the same system');
    const count=wing.ships.reduce((n,s)=>n+(s.count??1),0);
    if(wing.arrival||wing.route||wing.hold||wing.hostileOnRelease||wing.when||wing.chance!==undefined||
       definition.contract?.rankScaled||count>Math.min(fit.maxLaunches,fit.launchMounts.length)||
       wing.ships.some(s=>s.hullId!==fit.hullId||s.disabled||s.withdrawAt||s.jumpOutAt))
      fail('carrier wing must match the fixed complement and use the carrier for transit');
    parents.add(parent.group);
    wings.set(wing.group,parent.group);
  }
  for(const effect of effects){
    if(effect.type==='launchWing'&&!wings.has(effect.group))fail('launchWing needs an embarked wing');
    if(effect.type==='release'&&effect.recoverGroup&&effect.groups.some(id=>wings.has(id)&&wings.get(id)!==effect.recoverGroup))
      fail('a carrier wing must return to its own ship');
    if(['transit','jumpOut'].includes(effect.type)&&wings.has(effect.group))fail('recall the carrier wing before transit');
  }
}

export function validateDestinations(effects,groups,sites,fail){
  for(const effect of effects){
    if(effect.type==='transit'&&effect.returnPortId!==undefined){
      const source=groups.get(effect.group);
      if(!source||source.hostile||source.hostileOnRelease||!port(sites,effect.systemId,effect.returnPortId))
        fail('transit returnPortId needs a friendly ship and destination berth');
    }
    if(effect.type!=='release'||effect.recoverGroup===undefined)continue;
    const parent=groups.get(effect.recoverGroup);
    if(!parent||!effect.depart||!Array.isArray(effect.groups)||effect.groups.includes(parent.group))
      fail('recoverGroup needs a departing wing and a distinct carrier');
    for(const id of effect.groups){
      const wing=groups.get(id);
      if(!wing||wing.systemId!==parent.systemId||!!wing.hostile!==!!parent.hostile)
        fail('recoverGroup needs a carrier on the same side and in the same system');
    }
  }
}

export function validateFailureBranches(node,predicate,keys,fail){
  const entries=node.failureBranches;
  if(entries===undefined)return;
  if(!node.onFailure||!Array.isArray(entries)||entries.length<1||entries.length>8)
    fail('failureBranches needs one to eight entries and a fallback');
  for(const entry of entries){
    // `turn`: the step did not fail, the story took a turn (an offer over the radio, extra time that ran out). It is recorded as done.
    keys(entry,['cause','when','next','turn'],'failure branch');
    if(entry.turn!==undefined&&entry.turn!==true)fail('failure branch turn must be true');
    if(typeof entry.next!=='string'||!entry.next||entry.cause===undefined&&entry.when===undefined)
      fail('failure branch needs a condition and an outcome');
    if(entry.cause!==undefined&&(!['timeout','objective','condition'].includes(entry.cause)
      ||entry.cause==='timeout'&&!node.timeout||entry.cause==='condition'&&!node.failWhen))
      fail('invalid failure branch cause');
    if(entry.when!==undefined)predicate(entry.when);
  }
}

export function validateExitReference(x,present,groups,sites,effects,fail){
  const source=groups.get(x.group);
  if(!source||!present.has(x.group))fail('groupExited group unavailable '+x.group);
  if(x.kind==='carrier'&&(!present.has(x.target)||x.group===x.target))fail('groupExited carrier unavailable');
  if(x.kind==='dock'&&!port(sites,source.systemId,x.target)&&!effects.some(e=>
    e.type==='transit'&&e.group===x.group&&port(sites,e.systemId,x.target)))fail('groupExited berth unavailable');
}
