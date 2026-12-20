import {fleetFits} from './faction-fleet.mjs';
import {crewShip} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {prizeRunner} from './boarding.mjs';
import {beginVortexArrival,stepMissionVortex} from './jump-fx.mjs';
import {moveAlertTraffic} from './flight-traffic.mjs';
import {groupAlert} from './npc-wing.mjs';
import {unit} from './hyperspace-lane.mjs';
import {attackerSpecs,rules as ambushRules} from './hyperspace-ambush.mjs';
import {guardCountOf,hullOfSite,markSite,siteRules,sitesOf,siteStateOf} from './hyperspace-sites.mjs';

// The ships of the loot sites (hyperspace-sites.mjs) in the instance's one lane world (hyperspace-lane-world.mjs). They exist from the
// moment a pilot enters the leg before (owner 2026-12-05: "spawn them already based on random odds"), not when the pilot arrives. A guard
// waits idle at its wreck until a pilot comes within sites.wakeM (3 km) of a guard of that site or hits one; all of the site's guards then
// wake together (npc-wing.mjs groupAlert) and fight by the ordinary NPC mover. Nothing here is saved: a trip is transient (hyperspace.mjs exportMember).
const wreckCrew={ordinary:{stockBase:1},champion:{stockBase:3},capital:{stockBase:6}};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const awake=ship=>!ship.guardAsleep;

function wreckOf(instance,site,homeId,portId) {
  const hullId=hullOfSite(instance,site),fit=fleetFits[hullId],tier=wreckCrew[site.tier];
  const ship={id:'site-wreck-'+instance.id+'-'+site.id,kind:'raider',hullId,name:'Wreck of the '+site.name,faction:'outlaw',siteId:site.id,siteLeg:site.leg,siteWreck:true,
    motivation:'Drifting wreck',flightPlan:'None, dead in space',status:'Disabled',
    x:site.x,y:site.y,z:site.z,yaw:unit('site-yaw|'+instance.seed+'|'+site.id)*Math.PI*2,pitch:0,roll:0,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:0,maxShield:fit.shield,aggressor:null,alertSeconds:0};
  crewShip(ship,'outlaw');
  commissionCaptain(ship,'pirate',undefined,site.captain,homeId);
  const stock=tier.stockBase+Math.floor(site.depth*3);
  Object.assign(ship,prizeRunner({},stock,portId ?? 'station','hyper-site-'+instance.id+'-'+site.id,ship.name+' salvage'),{cargoStock:stock});
  // A disabled, boardable wreck like any in normal space: a failed boarding roll scuttles it with the ordinary blast (boarding.mjs).
  Object.assign(ship,{disabled:true,boardingState:'disabled',hull:Math.max(1,Math.round(ship.maxHull*siteRules.disabledHullFraction)),disableAttempts:1,speed:0});
  return ship;
}

function sleeper(ship,site,index) {
  Object.assign(ship,{siteId:site.id,siteLeg:site.leg,guardAsleep:true,ambush:true,aggressor:null,alertSeconds:0,home:{x:ship.x,y:ship.y,z:ship.z,yaw:ship.yaw},responseDelay:ambushRules.fireDelaySeconds+index*.5,dropAge:0});
  return ship;
}

function guardOf(instance,site,spec,index,homeId) {
  const fit=fleetFits[spec.hullId],angle=Math.PI*2*(index/3)+unit('site-ga|'+instance.seed+'|'+site.id)*2;
  const ship={id:'site-guard-'+instance.id+'-'+site.id+'-'+index,kind:'raider',hullId:spec.hullId,name:spec.name,faction:spec.faction,
    motivation:'Guard the wreck',flightPlan:'Hold the wreck',status:'Guarding a wreck',
    x:site.x+Math.sin(angle)*650,y:site.y+(index%3-1)*60,z:site.z+Math.cos(angle)*650,yaw:angle+Math.PI,pitch:0,roll:0,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield};
  crewShip(ship,spec.crew);
  // The captains of a site's guards get better with the tier too (far raiders are veterans), never below standard.
  commissionCaptain(ship,'pirate',undefined,site.band==='far'?'veteran':site.band==='mid'?'standard':'standard',homeId);
  return sleeper(ship,site,index);
}

// A wing of black-ops Starfuries (psi-starfury): Psi Corps ships with no transponder, hostile once awake.
function psiWing(instance,site,homeId) {
  return Array.from({length:siteRules.psiWing},(_,index)=>{
    const fit=fleetFits['psi-starfury'];
    const ship={id:'site-psi-'+instance.id+'-'+site.id+'-'+index,kind:'raider',hullId:'psi-starfury',name:'Corps black ops '+(index+1),
      psiCorps:true,psiTier:3,psiWing:'Corps black ops',motivation:'Silence a witness',flightPlan:'Intercept the pilot',status:'Holding dark',
      x:site.x+index*60,y:site.y+(index%2)*40,z:site.z+index*30,yaw:Math.PI,pitch:0,roll:0,vx:0,vy:0,vz:0,
      hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield};
    crewShip(ship,'earth');
    commissionCaptain(ship,'bountyHunter',undefined,'veteran',homeId);
    return sleeper(ship,site,index);
  });
}

// A Shadow vessel waits at its own jump point and, once a pilot is close, comes through (a blue portal) and hunts. It cannot be hurt: run.
function shadowVessel(instance,site,homeId) {
  const hullId=siteRules.shadow.hullId,fit=fleetFits[hullId];
  const ship={id:'site-shadow-'+instance.id+'-'+site.id,kind:'raider',hullId,name:'Shadow vessel',faction:'shadow',invulnerable:true,boardable:false,
    motivation:'Hunt in the dark',flightPlan:'Hunt the pilot',status:'Holding dark',
    x:site.x,y:site.y,z:site.z,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield};
  crewShip(ship,'shadow');
  return sleeper(ship,site,0);
}

// Guards of an 'ambush' capital wait off the map (world.siteReserve, siteId -> ships) until the boarding starts. They count against maxShips.
const reservedOf=world=>world.siteReserve?[...world.siteReserve.values()].reduce((sum,list)=>sum+list.length,0):0;
const siteShips=world=>[...world.traffic,...world.raiders].filter(ship=>ship.siteId);
const wingOf=world=>Math.max(1,world.pilots.size);

// Spawn the ships of one site into the lane world, within the caps (maxSites live sites, maxShips ships). Returns the ships.
export function spawnSite(world,instance,site,homeId,portId,wing=1) {
  const live=sitesOf(instance).filter(item=>siteStateOf(instance,item.id)==='live').length;
  if(live>=siteRules.maxSites)return [];
  const ships=[];
  if(site.kind==='loot') {
    ships.push(wreckOf(instance,site,homeId,portId));
    if(site.guarded) {
      const specs=attackerSpecs(ambushRules.shadowYears.includes(instance.siteYear)?'shadow':'raiders',Math.max(1,guardCountOf(site,wing)),instance,site.leg,wing);
      specs.forEach((spec,index)=>ships.push(guardOf(instance,site,spec,index,homeId)));
    }
  } else if(site.kind==='psi')ships.push(...psiWing(instance,site,homeId));
  else ships.push(shadowVessel(instance,site,homeId));
  if(siteShips(world).length+reservedOf(world)+ships.length>siteRules.maxShips)return [];
  // An 'ambush' site keeps its guards in reserve; the same ships (specs, counts, captains) come in through a vortex when the boarding starts.
  const held=site.guardMode==='ambush'?ships.filter(ship=>!ship.siteWreck):[];
  if(held.length)(world.siteReserve ??= new Map()).set(site.id,held);
  for(const ship of ships)if(!held.includes(ship))(ship.siteWreck?world.traffic:world.raiders).push(ship);
  markSite(instance,site.id,'live');
  return ships;
}

// Spawn every site of `leg` that is not spawned yet. A site is spawned once; a finished or expired site is never respawned.
export function spawnLegSites(world,instance,leg,homeId,portId) {
  if(instance.siteYear===undefined)return [];
  const made=[];
  for(const site of sitesOf(instance))if(site.leg===leg && siteStateOf(instance,site.id)==='new')made.push(...spawnSite(world,instance,site,homeId,portId,wingOf(world)));
  return made;
}

// Wake a sleeping guard: the ordinary NPC mover takes over (hyperspace-ambush.mjs tickFight does the same for an ambush).
function wake(ship,target) {
  ship.guardAsleep=false;ship.ambush=true;ship.aggressor=target.id;ship.alertSeconds=3600;ship.missionEngaged=true;
  ship.status=ship.faction==='shadow'?'Hunting the pilot':'Engaging '+target.name;
  if(ship.faction==='shadow')beginVortexArrival(ship);
}
const hurt=ship=>ship.hull<ship.maxHull-1e-6 || ship.armor<ship.maxArmor-1e-6 || ship.shield<ship.maxShield-1e-6;
const nearestTo=(ship,pilots)=>pilots.reduce((best,pilot)=>!best || dist(ship,pilot)<dist(ship,best)?pilot:best,null);
// The guards of one site are one group: a pilot close to one of them, or a hit on one, wakes every guard that is still asleep.
function wakeSites(world,pilots,wakeM) {
  if(!pilots.length)return;
  const sites=new Map();
  for(const ship of world.raiders)if(ship.siteId)(sites.get(ship.siteId) ?? sites.set(ship.siteId,[]).get(ship.siteId)).push(ship);
  for(const guards of sites.values()) {
    if(!guards.some(ship=>ship.guardAsleep))continue;
    const {contacts}=groupAlert(guards,{hitBy:ship=>hurt(ship)?[nearestTo(ship,pilots)]:[],sees:ship=>pilots.filter(pilot=>dist(ship,pilot)<=wakeM)});
    if(contacts.length)for(const ship of guards)if(ship.guardAsleep && !ship.destroyed && !ship.disabled)wake(ship,nearestTo(ship,contacts));
  }
}

// The ambush: once a pilot's boarding team is aboard an 'ambush' wreck (the ordinary boarding channel, boarding.mjs), its reserved guards jump
// in 2 to 3 km away through the ordinary vortex arrival, awake and hunting the boarding pilot. A wreck that is gone or finished frees its reserve.
function dropAmbush(world,pilots) {
  if(!world.siteReserve?.size)return;
  for(const [siteId,guards] of [...world.siteReserve]) {
    const wreck=world.traffic.find(ship=>ship.siteId===siteId && ship.siteWreck);
    if(!wreck || wreck.destroyed || wreck.hull<=0 || ['plundered','scuttled','destroyed'].includes(wreck.boardingState)){world.siteReserve.delete(siteId);continue;}
    if(wreck.boardingState!=='boarding')continue;
    world.siteReserve.delete(siteId);
    const target=pilots.find(pilot=>pilot.id===wreck.boardingPilotId) ?? pilots.reduce((best,pilot)=>!best || dist(wreck,pilot)<dist(wreck,best)?pilot:best,null);
    const [near,far]=siteRules.ambushArrivalM,side=Math.atan2(wreck.x-(target?.x ?? wreck.x-1),wreck.z-(target?.z ?? wreck.z));
    guards.forEach((ship,index)=>{
      const angle=side+(index-(guards.length-1)/2)*.5,range=near+(far-near)*unit('site-ar|'+ship.id);
      Object.assign(ship,{x:wreck.x+Math.sin(angle)*range,y:wreck.y+(index%3-1)*60,z:wreck.z+Math.cos(angle)*range,yaw:angle+Math.PI});
      ship.home={x:ship.x,y:ship.y,z:ship.z,yaw:ship.yaw};
      if(target)wake(ship,target);else ship.guardAsleep=false;
      beginVortexArrival(ship);
      world.raiders.push(ship);
    });
    if(target?.hyper)target.hyper.hail={from:'Sensors',text:'Jump points opening off the wreck. '+guards.length+' ships are coming through. They are after your boarding team.',left:10};
  }
}

// Before the world ticks: wake the guards a pilot is close to, and steer the awake ones at their nearest pilot.
export function steerGuards(world,pilots,dt) {
  dropAmbush(world,pilots);
  const targets=pilots.filter(pilot=>!pilot.disabled && !pilot.trainingRecoverySeconds && pilot.hull>0);
  const asleep=new Set(world.raiders.filter(ship=>ship.guardAsleep));
  wakeSites(world,targets,siteRules.wakeM);
  for(const ship of world.raiders) {
    if(!ship.siteId || ship.destroyed || ship.disabled)continue;
    if(asleep.has(ship))continue;// asleep, or woken just now: it moves from the next tick
    const nearest=nearestTo(ship,targets);
    ship.dropAge=(ship.dropAge ?? 0)+dt;
    if(ship.missionVortex && stepMissionVortex(ship,dt))continue;
    if(!nearest){ship.aggressor=null;continue;}
    ship.npcTarget=null;ship.aggressor=nearest.id;ship.alertSeconds=Math.max(ship.alertSeconds,15);ship.missionEngaged=true;
    moveAlertTraffic(world,ship,dt);
  }
}

// After the world ticked: a sleeping guard that was hit is awake (it fights next tick); one that was not stays where it was put.
export function holdSleepers(world,pilots) {
  wakeSites(world,pilots,-1);// hits only
  for(const ship of world.raiders) {
    if(!ship.guardAsleep || ship.destroyed)continue;
    Object.assign(ship,{...ship.home,vx:0,vy:0,vz:0,speed:0,aggressor:null,alertSeconds:0});
  }
}

// A site is done when its wreck is gone or plundered (a Shadow or Psi site, when its ships are). Marks it so the marker moves on.
export function updateSiteStates(world,instance) {
  const ships=siteShips(world);
  for(const site of sitesOf(instance)) {
    if(siteStateOf(instance,site.id)!=='live')continue;
    const mine=ships.filter(ship=>ship.siteId===site.id);
    const wreck=mine.find(ship=>ship.siteWreck);
    const over=wreck?(wreck.destroyed || wreck.hull<=0 || ['plundered','scuttled','destroyed'].includes(wreck.boardingState)):!mine.some(ship=>!ship.destroyed && ship.hull>0);
    if(over)markSite(instance,site.id,'done');
  }
}

// Drop the ships of sites in legs no member is near any more (more than one leg behind every member), unless a guard is engaged.
export function expireLegs(world,instance,liveLegs) {
  const keep=ship=>liveLegs.has(ship.siteLeg) || (ship.siteId && !ship.siteWreck && awake(ship) && !ship.destroyed && ship.hull>0);
  const drop=ship=>ship.siteId && !keep(ship);
  if(![...world.traffic,...world.raiders].some(drop))return;
  const gone=new Set([...world.traffic,...world.raiders].filter(drop).map(ship=>ship.siteId));
  world.traffic=world.traffic.filter(ship=>!drop(ship));
  world.raiders=world.raiders.filter(ship=>!drop(ship));
  for(const id of gone){world.siteReserve?.delete(id);if(siteStateOf(instance,id)==='live')markSite(instance,id,'done');}
}

export const siteShipCount=world=>siteShips(world).length;
