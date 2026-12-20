import {personalConsequenceEffects} from './consequences.mjs';
export function globalResourceFootprint(definition){
 const reads=new Set(),writes=new Set();
 function predicates(value){if(!value||typeof value!=='object')return;if(typeof value.flag==='string')reads.add('flag:'+value.flag);for(const child of Object.values(value))predicates(child);}
 function effects(list){for(const e of list??[]){
  if(e.type==='flag')writes.add('flag:'+e.key);
  else if(e.type==='bodyStrike'){if(e.flag)writes.add('flag:'+e.flag);}// cosmetic strike; a shatter flag is a campaign flag write
  else if(e.type==='price')writes.add('price:'+e.systemId+':'+e.commodityId);
  else if(!['spawn','launchWing','transit','retarget','maneuver','reroute','cargo','credits','reputation','year','breakCompact','permit','jumpOut','ceaseFire','stationFire','bombard','release','cripple','chargeBeam','hailBurst','scriptedCollision','scriptedStrike','asteroidBlast','collect',...personalConsequenceEffects].includes(e.type))throw Error('Unreviewed mission effect '+e.type);
  if(e.type==='spawn')predicates(e.when);
 }}
 predicates(definition.requirements?.when);predicates(definition.rewards?.gearWhen);
 function objectives(o){if(o.objectives){o.objectives.forEach(objectives);return;}predicates(o.until);if(o.systemId&&o.portId)reads.add('site:'+o.systemId+':'+o.portId);}
 reads.add('site:'+definition.contact.systemId+':'+definition.contact.portId);
 for(const node of Object.values(definition.nodes)){
  objectives(node.objective);if(node.optional)objectives(node.optional.objective);predicates(node.failWhen);effects(node.enter);
  for(const event of node.events??[]){predicates(event.when);effects(event.effects);}
  for(const hail of node.hails??[])predicates(hail.when);
  for(const choice of node.choices??[]){predicates(choice.when);effects(choice.effects);}
  for(const branch of node.branches??[]){predicates(branch.when);effects(branch.effects);}
 }
 return {reads:[...reads].sort(),writes:[...writes].sort()};
}
