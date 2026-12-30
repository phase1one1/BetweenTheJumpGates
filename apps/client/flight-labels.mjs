// What the marks in flight say, and when they are quiet. In a fight a distance stands only where the pilot needs it: on the selected ship, on ships
// the mission names (its marker, an open optional objective, a name tag), on the ship the pilot keeps safe while it is alone or under attack, and on
// those who attack it. Every other mark stays, without a number. The guarded ships and their attackers come from the server (missionSystem.active.guard,
// packages/sim/mission-guard.mjs).
import {personalThreatCount} from './combat-warning.mjs';
import {roleTag,roleVerbs} from './mission-roles.mjs';

export const FIGHT_RANGE=5000;// metres: an armed enemy closer than this makes it a fight
// Practice targets stand among the ordinary targets of a system: no enemy, and never what "closest hostile" looks for.
export const trainingDrone=entity=>!entity.escortRaider&&entity.hullId!=='salt-jackal';
/** Whether a traffic ship is an enemy to shoot at. A protected ship never is, whatever its flags say. */
export const hostileTraffic=(entity,role,pilot)=>role!=='protect'&&!entity.stoodDown&&!entity.withdrawal&&!entity.disabled&&(entity.kind==='raider'||entity.aggressor===pilot.id&&!!entity.armed);

const flying=pilot=>!!pilot&&!pilot.docked&&!pilot.jump&&!pilot.trainingRecoverySeconds;
const alive=ship=>!ship.disabled&&!ship.withdrawal&&!ship.destroyed&&ship.hull!==0&&ship.hp!==0;
/** The guarded ships of the pilot's running steps: `wards`, those under attack (`hit`), their attackers (`by`) and the ships with a name tag. */
export function guardSets(system){
  const sets={wards:new Set(),hit:new Set(),by:new Set(),tags:new Set()};
  for(const row of new Set([system?.active,...(system?.activeRuns??[])])){
    if(!row||row.joined===false||!row.guard)continue;
    for(const [set,list] of [['wards',row.guard.ids],['hit',row.guard.hit],['by',row.guard.by],['tags',row.guard.tags]])for(const id of list??[])sets[set].add(id);
  }
  return sets;
}
/** A fight: somebody is after the pilot or a guarded ship, or an armed enemy is near. */
export function inFight(state,pilot,guard){
  if(!flying(pilot)||!state)return false;
  if(guard.hit.size||personalThreatCount(state,pilot)>0)return true;
  const near=ship=>alive(ship)&&Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<=FIGHT_RANGE;
  return (state.traffic??[]).some(ship=>ship.kind==='raider'&&ship.armed!==false&&!ship.stoodDown&&!ship.shrouded&&ship.missionRole!=='protect'&&near(ship))||
    (state.targets??[]).some(ship=>!trainingDrone(ship)&&near(ship));
}
/** Which side of an attack on a guarded ship this one is on: 'ward', 'attacker' or ''. */
export const attackOf=(ship,guard)=>ship&&guard.hit.has(ship.id)?'ward':ship&&guard.by.has(ship.id)?'attacker':'';
/** The word for a mission ship: the attack going on comes first; only a ship the pilot is asked to keep safe is "Protect", one that came to help is an ally, and one without power is adrift. */
export const markTag=(ship,role,guard)=>({ward:'Under attack'+hullText(ship),attacker:'Attacker'})[attackOf(ship,guard)]??(role==='protect'&&!guard.wards.has(ship.id)&&roleTag(ship,role)===roleVerbs.protect?(ship.disabled?'Adrift':'Ally'):roleTag(ship,role));

// The same figure as the target card: a crippled ship of the story shows what is left of it, not what it can still take.
const hullShare=ship=>ship.crippled&&!ship.disabled&&ship.shownHull<1?ship.shownHull:ship.maxHull>0?ship.hull/ship.maxHull:NaN;
const hullText=ship=>Number.isFinite(hullShare(ship))?' · '+Math.max(0,Math.min(100,Math.ceil(100*hullShare(ship))))+'% hull':'';
/**
 * One mark's words. `named`: the mission or the pilot has singled this ship out; `quiet`: a fight is on; `state`: its ward state (" · At gate").
 * Returns {text, short, attack}: `short` replaces the text where it would cover another label, null leaves the mark without words.
 */
export function markLabel(ship,role,{guard,named=false,secondary=false,quiet=false,distance,state=''}){
  const attack=attackOf(ship,guard),tagged=guard.tags.has(ship.id);
  if(attack==='ward')return {text:'Under attack · '+ship.name+hullText(ship)+' · '+distance,attack:'ward'};
  if(attack)return {text:'Attacker · '+ship.name+' · '+distance,short:distance,attack:'attacker'};
  if(!role)return {text:ship.name+' · '+distance};
  const word=markTag(ship,role,guard),full=word+' · '+ship.name+state;
  if(named||tagged)return {text:full+' · '+distance};
  if(!quiet)return {text:(secondary?word:full)+' · '+distance,short:distance};
  if(guard.wards.size===1&&guard.wards.has(ship.id))return {text:full+' · '+distance,short:distance};
  return {text:secondary?null:full,short:null};
}

export const OFFER_RANGE=500,OFFER_LEAVE=800,OFFER_CLEAR=4000;// metres: opens within the first, goes again past the second
/**
 * Whether the boarding panel may open by itself: the stopped ship is close, nobody is after the pilot or a guarded ship, and no armed enemy is
 * within 4 km. The pilot can always open it by hand. `open`: it stands open already, so it takes a little more to close it.
 */
export function offersBoarding(state,pilot,target,open=false){
  if(!flying(pilot)||!target)return false;
  const away=ship=>Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z);
  if(!(away(target)<=(open?OFFER_LEAVE:OFFER_RANGE))||guardSets(state.missionSystem).hit.size||personalThreatCount(state,pilot)>0)return false;
  const enemy=ship=>ship.id!==target.id&&alive(ship)&&ship.armed!==false&&away(ship)<=OFFER_CLEAR;
  return !(state.traffic??[]).some(ship=>ship.kind==='raider'&&!ship.stoodDown&&ship.missionRole!=='protect'&&enemy(ship))&&!(state.targets??[]).some(ship=>!trainingDrone(ship)&&enemy(ship));
}
