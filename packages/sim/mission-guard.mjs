// Which ships the running step asks the pilots to keep safe, how they are doing, and who is attacking them. One rule for every mission, read
// from the step itself, so runs stored before it say the same. A friendly group is guarded while the step
//   - escorts it, defends it (`protectGroup`) or covers it (`ward`),
//   - can be lost through it (`failWhen`: destroyed, down, disabled, damaged or strained, also through an event of the step that says so),
//   - counts it as it gets away (`counter.departures`), or waits for it to leave (`until`) when it is a ship under protection anyway (its mission
//     role): a stranger the pilot only sees off is not guarded, or
//   - names it in `guard:[groups]`, for a ship that matters without a rule of its own.
// Every other friendly ship of a mission is an ally: it helps, and nobody asks the pilot to keep it alive.
// `nameTags:[groups]` gives ships a name tag and nothing else: somebody the story points at.
import {findMissionEntities} from './mission-entities.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {departureGroups} from './mission-counter.mjs';

export const MAX_GUARDED=12;
export const MAX_ATTACKERS=3;       // only the nearest attackers are pointed out
export const ATTACK_RANGE=5000;     // metres: a ship that has chosen its target from farther off is not attacking yet
const LOSSES=['groupDestroyed','groupDown','groupDisabled','groupDamaged'],LOST_EVENTS=['destroyed','down','disabled'];
const parts=test=>[...test.any??[],...test.all??[]];
function lossGroups(test,node,out){
  if(!test)return;
  for(const part of parts(test))lossGroups(part,node,out);
  for(const key of LOSSES)if(typeof test[key]==='string')out.add(test[key]);
  if(test.wardStrained)out.add(test.wardStrained.group??test.wardStrained);
  const event=test.eventFired&&node.events?.find(row=>row.id===test.eventFired);
  if(LOST_EVENTS.includes(event?.trigger?.kind)&&event.trigger.group)out.add(event.trigger.group);
}
function leavers(test,out){
  if(!test)return;
  for(const part of parts(test))leavers(part,out);
  if(test.groupDeparted)out.add(test.groupDeparted);
  if(test.groupExited)out.add(test.groupExited.group);
}
/** The groups a step guards. Hostile ones are left out where the ships are known (guardView): "destroy it" is a loss test too. */
export function guardedGroups(node){
  const out=new Set(node?.guard);
  if(!node)return out;
  for(const item of leafObjectives(node.objective)){
    if(item.type==='escort')out.add(item.group);
    if(item.protectGroup)out.add(item.protectGroup);
  }
  if(node.ward)out.add(node.ward.group);
  lossGroups(node.failWhen,node,out);
  if(node.counter?.departures?.each>0)for(const group of departureGroups(node.counter.departures))out.add(group);
  return out;
}
/** The groups a step waits to see off. */
export function leavingGroups(node){
  const out=new Set();
  for(const item of leafObjectives(node?.objective))leavers(item.until,out);
  return out;
}
export function guardProblem(node,groups){
  for(const field of ['guard','nameTags']){
    const list=node[field];
    if(list!==undefined&&(!Array.isArray(list)||!list.length||list.length>MAX_GUARDED||new Set(list).size!==list.length||list.some(group=>!groups.has(group))))return field+' needs a list of groups this mission spawns';
  }
  return null;
}

const flying=ship=>!ship.destroyed&&!ship.missionDeparted&&!ship.departed&&!ship.inTransit&&ship.hull>0;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const share=ship=>ship.maxHull>0?ship.hull/ship.maxHull:1;
const attacking=ship=>flying(ship)&&!ship.disabled&&!ship.missionHoldFire&&!ship.missionHold&&(ship.missionHostile||ship.kind==='raider');

/**
 * What a pilot in `world` sees of it, or null: `guard {ids,hit?,by?,tags?}` (the guarded ships there, those under attack now, their nearest
 * attackers and the ships with a name tag) and `wardHull {name,hull,critical?,hit?}`, the guarded ship that needs the pilot most: one under
 * attack first, then the one with the least hull. A ship nothing can hurt has no bar, and a step with a strain bar (`ward`) shows that instead.
 */
export function guardView(region,run,node,world){
  if(!node||!world||run.stage!=='active')return null;
  const here=group=>run.groups?.[group]?.systemId===world.systemId?findMissionEntities(region,run,group).filter(flying):[];
  const guarded=guardedGroups(node),leaving=[...leavingGroups(node)].filter(group=>!guarded.has(group));
  const wards=[...[...guarded].flatMap(here),...leaving.flatMap(here).filter(ship=>ship.missionRole==='protect')].filter(ship=>!ship.missionHostile&&!ship.disabled).slice(0,MAX_GUARDED);
  const tags=(node.nameTags??[]).flatMap(here).map(ship=>ship.id).slice(0,MAX_GUARDED);
  if(!wards.length&&!tags.length)return null;
  const byId=new Map(wards.map(ship=>[ship.id,ship])),hit=new Set(),by=[];
  for(const ship of wards.length?world.traffic:[]){
    const ward=byId.get(ship.npcTarget);
    if(!ward||!attacking(ship))continue;
    const away=gap(ship,ward);
    if(!(away<=ATTACK_RANGE))continue;
    hit.add(ward.id);by.push({id:ship.id,away});
  }
  by.sort((a,b)=>a.away-b.away||(a.id<b.id?-1:1));
  const guard={ids:wards.map(ship=>ship.id),...(hit.size&&{hit:[...hit]}),...(by.length&&{by:by.slice(0,MAX_ATTACKERS).map(row=>row.id)}),...(tags.length&&{tags})};
  const shown=node.ward?undefined:wards.filter(ship=>!ship.invulnerable&&ship.maxHull>0).sort((a,b)=>hit.has(b.id)-hit.has(a.id)||share(a)-share(b)||(a.id<b.id?-1:1))[0];
  // A ship the story may only cripple: it is lost at that floor, not at zero.
  const critical=shown?.scriptedHullFloor&&JSON.stringify(node.failWhen??null).includes('"groupDown":"'+shown.missionGroup+'"');
  return {guard,...(shown&&{wardHull:{name:shown.name,hull:Math.min(100,Math.ceil(100*share(shown))),...(critical&&{critical:Math.round(100*shown.scriptedHullFloor)}),...(hit.has(shown.id)&&{hit:true})}})};
}
