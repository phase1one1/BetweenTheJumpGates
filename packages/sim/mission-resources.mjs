import {personalConsequenceEffects} from './consequences.mjs';
/**
 * Whether a flag of the world is settled as far as this mission goes: every step of it that writes the flag writes the value the flag already
 * has. A run that reads such a flag cannot be disturbed by this one, however far back a retry takes it.
 */
export function settledFlag(definition,key,flags){
 const values=[];
 (function walk(value){
  if(!value||typeof value!=='object')return;
  if(value.type==='flag'&&value.key===key)values.push(value.value);
  else if(value.type==='bodyStrike'&&value.flag===key)values.push(undefined);
  for(const child of Object.values(value))walk(child);
 })(definition.nodes);
 return values.length>0&&flags?.[key]!==undefined&&values.every(value=>value===flags[key]);
}
export function globalResourceFootprint(definition){
 const reads=new Set(),writes=new Set();
 function predicates(value){if(!value||typeof value!=='object')return;if(typeof value.flag==='string')reads.add('flag:'+value.flag);for(const child of Object.values(value))predicates(child);}
 function effects(list){for(const e of list??[]){
  if(e.type==='flag')writes.add('flag:'+e.key);
  else if(e.type==='bodyStrike'){if(e.flag)writes.add('flag:'+e.flag);}// cosmetic strike; a shatter flag is a campaign flag write
  else if(e.type==='district')writes.add('district:'+e.portId+':'+e.districtId);
  else if(e.type==='price')writes.add('price:'+e.systemId+':'+e.commodityId);
  else if(!['spawn','launchWing','transit','retarget','maneuver','reroute','cargo','unload','credits','reputation','year','breakCompact','withdrawCompact','permit','grant','security','road','jumpOut','ceaseFire','stationFire','bombard','release','count','cripple','chargeBeam','standoff','hailBurst','scriptedCollision','scriptedStrike','asteroidBlast','stationBreakup','runningLights','stationLights','collect','unmask',...personalConsequenceEffects].includes(e.type))throw Error('Unreviewed mission effect '+e.type);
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
