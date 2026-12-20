import {worldRegions} from './world-region.mjs';
import {standingDown} from './mission-stance.mjs';
import {shroudMasked} from './mission-shroud.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {pilotHeld} from './scene-hold.mjs';

// A physical ship exists only while its paying pilot flies in this space.
// Persist the contract once on the account, never in traffic or a fleet wave.
const flights=new WeakMap();
const empty=Object.freeze([]);
export function setHiredContacts(world,ships){
  if(ships.length)flights.set(world,ships);
  else flights.delete(world);
}
export const deployedHires=world=>flights.get(world)??empty;
export function flyingHires(world,pilot){
  const hires=pilot?.account?.hires;
  if(!Array.isArray(hires)||!hires.length||pilot.docked||pilot.trainingRecoverySeconds||pilot.jump?.phase==='hyperspace')return empty;
  const online=worldRegions.get(world)?.missionOnline;
  if(online&&!online.has(pilot.legalId||pilot.id))return empty;
  return hires.some(hire=>hire.remaining===0)?hires.filter(hire=>hire.remaining!==0):hires;
}
export function hiredContacts(world){
  return flights.get(world)?.filter(ship=>{
    const pilot=world.pilots.get(ship.hireOwnerId);
    return flyingHires(world,pilot).includes(ship.contract);
  })??empty;
}

const member=(run,pilot)=>run.stage==='active'&&run.members?.some(m=>m.id===(pilot.legalId||pilot.id));
export function silentRunning(world,pilot){
  return pilotHeld(world,pilot)||worldRegions.get(world)?.missionGraph?.runs?.some(run=>
    member(run,pilot)&&leafObjectives(run.definitionSnapshot?.nodes?.[run.node]?.objective)
      .some(item=>item.type==='smuggle'&&item.mustAvoidDetection));
}

// Evaluate at launch and again at impact. A surrender, crew departure or
// changed objective during missile flight can revoke the order to engage.
export function hireThreat(world,pilot,target){
  if(!pilot||pilot.jump||pilot.gateStage||!target||target.hireOwnerId!=null||target.account||
    target.destroyed||target.disabled||target.crippled||target.hull<=0||target.darkContact||
    target.withdrawal||target.retreating||target.invulnerable||target.killableBy||target.missionHoldFire||
    target.missionFleeing||target.missionDerelict||target.surrendered||standingDown(target)||shroudMasked(target))return false;
  const threatened=target.aggressor===pilot.id||!!(target.npcTarget&&
    hiredContacts(world).some(ship=>ship.id===target.npcTarget&&ship.hireOwnerId===pilot.id));
  if(!target.missionEntity)return threatened;
  if(!target.missionHostile||['protect','avoid'].includes(target.missionRole)||
    ['Disable','Board','Scan'].includes(target.missionAction))return false;
  const run=worldRegions.get(world)?.missionGraph?.runs?.find(entry=>entry.id===target.missionRun);
  if(!run||!member(run,pilot))return false;
  const objectives=leafObjectives(run.definitionSnapshot?.nodes?.[run.node]?.objective);
  if(objectives.some(item=>item.group===target.missionGroup&&['disable','board','scan'].includes(item.type)))return false;
  return threatened||target.missionRole==='target';
}

// Keep the attacker's original pursuit orders. A raider can fire at the
// nearer escort without forgetting which pilot the encounter belongs to.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export function nearerEscort(world,attacker,pilot){
  if(!flights.has(world)||!pilot?.account||attacker.missionEntity||attacker.kind!=='raider'||pilot.jump||pilot.docked)return pilot;
  let nearest=pilot;
  for(const ship of hiredContacts(world)){
    if(ship.hireOwnerId===pilot.id&&!ship.inTransit&&!ship.destroyed&&ship.hull>0&&distance(ship,attacker)<distance(nearest,attacker))nearest=ship;
  }
  return nearest;
}
