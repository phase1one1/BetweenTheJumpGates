import {fleetFits,fleetGateBusy} from './faction-fleet.mjs';
import {shipSpeedScale} from './ship-speed.mjs';
import {withdrawalGateActivity} from './gate-withdrawal.mjs';
import {gateChargeSweep,gateExitDistance,vortexSeconds} from './jump-timing.mjs';
import {gateLocal,gatePoint,gateYaw} from './gate-frame.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {crewShip} from './npc-pilots.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {systemBodies} from './system-bodies.mjs';
import {warrantFine} from './port-services.mjs';
import {safeSpace} from './space-law.mjs';
import {highestHeatPilot,psiTierOf,psiPrincipal,psiCopName} from './psi-heat.mjs';
import {simRandom} from './sim-random.mjs';
import {publicEnemy,standingOf} from './faction-standing.mjs';
import {worldRegions} from './world-region.mjs';
import {worldGraph} from './consequences.mjs';
import {isGeneratedMission} from './pull.mjs';
import {transitContract} from './transit-interception.mjs';

const warrantCheckSeconds=45;
const respiteSeconds=180;
const keyFor=pilot=>pilot.legalId || pilot.id;
const inFlight=(world,p)=>!p.disabled && !p.destroyed && !safeSpace(world,p);
const standingFactions=['earth','narn','centauri','minbari','drazi','ranger','civilian'];
const standingNames={earth:'Earth Alliance',narn:'Narn',centauri:'Centauri',minbari:'Minbari',drazi:'Drazi',ranger:'Rangers',civilian:'Civilian'};
// Story participants are left alone throughout their active story run. This also
// protects required berths and scripted scenes before their approach begins.
function standingHuntAllowed(world,pilot,faction){
  if(world.systemId==='epsilon'||worldRegions.get(world)?.trainingReplay||!inFlight(world,pilot)||pilot.account.missionSide?.faction===faction)return false;
  return !worldGraph(world)?.runs?.some(run=>run.stage==='active'&&run.definitionSnapshot&&!isGeneratedMission(run.definitionSnapshot)&&run.members?.some(m=>m.id===keyFor(pilot)));
}
const standingHuntContinues=(world,pilot,faction)=>publicEnemy(standingOf(pilot.account,faction))&&standingHuntAllowed(world,pilot,faction);

export function huntChance(account,systemId){
  if(!warrantFine(account,systemId))return 0;
  const heat=account.localHeat[systemId],civilianKills=account.combatRecord?.civilianKills ?? 0;
  return Math.min(.78,.16+.075*(heat-2)+.025*Math.min(10,civilianKills));
}

// A ship of a group lands beside its origin; at the gate the offsets run across the gate's own mouth.
const spawnSpot=(world,origin,offGate,i)=>offGate?{x:origin.x+i*45,y:origin.y+(i%2)*30,z:origin.z}:gatePoint(world.gate,i*45,(i%2)*30,0);

function edgeHuntArrival(world,pilot,angle){
  const radius=SYSTEM_RADIUS*.96,clearance=220;
  for(const turn of [0,.16,-.16,.32,-.32,.64,-.64]){
    const bearing=angle+turn;
    const origin={x:Math.sin(bearing)*radius,y:pilot.y*.15,z:Math.cos(bearing)*radius};
    const clear=world.gate?encounterPositionClear(world,origin,clearance):
      systemBodies(world.systemId).every(body=>Math.hypot(origin.x-body.x,origin.y-body.y,origin.z-body.z)>=body.radius+body.clearance+clearance);
    if(clear)return {...origin,yaw:bearing+Math.PI};
  }
}

export function launchBountyHunters(world,pilot,random=simRandom(world),standingFaction=null,transfer=null){
  const roll=random();
  const hulls=transfer?[transfer.hull]:standingFaction?['starfury','sentri']:roll<.78?['starfury']:roll<.96?['frazi','sentri']:['artemis','starfury','sentri'];
  const edge=random()<.35 || !world.gate || world.fleetGateBlocked || fleetGateBusy(world) || !!withdrawalGateActivity(world);
  const angle=Math.atan2(pilot.x,pilot.z)+(random()-.5)*.6;
  const origin=edge?edgeHuntArrival(world,pilot,angle):world.gate;
  if(!origin)return [];
  world.bountySequence=(world.bountySequence ?? 0)+1;
  const id='warrant-'+world.systemId+'-'+world.bountySequence;
  const ships=hulls.map((hullId,i)=>{
    const fit=fleetFits[hullId];
    const tier=standingFaction?'veteran':i===0 && hulls.length===3?'champion':i===0 && hulls.length===2?'veteran':'standard';
    const name=(tier==='champion'?'Black Ribbon':i===0?'Writ Runner':'Writ Wing '+i)+' · '+fit.name;
    const ship={id:id+'-'+i,bountyContract:id,bountyTargetKey:keyFor(pilot),bountyTargetId:pilot.id,
      bountyPrice:transfer?60:standingFaction?75:30+Math.min(100,5*pilot.account.localHeat[world.systemId])+15*(hulls.length-1),
      ...(standingFaction&&{standingHunterFaction:standingFaction,standingHuntSeconds:120}),
      name,kind:'escort',hullId,...spawnSpot(world,origin,edge,i),
      yaw:edge?origin.yaw:gateYaw(world.gate,Math.PI),pitch:0,shield:fit.shield,maxShield:fit.shield,armor:fit.armor,maxArmor:fit.armor,
      hull:fit.hull,maxHull:fit.hull,aggressor:pilot.id,alertSeconds:10,responseDelay:2,
      motivation:standingFaction?'Pursue '+pilot.name+' for '+standingNames[standingFaction]:'Collect a local warrant on '+pilot.name,flightPlan:'Intercept '+pilot.name+' in open space, then depart by gate',
      status:'Intercepting '+pilot.name, ...(!edge && {bountyArrival:0,inTransit:true})};
    crewShip(ship,'civilian');
    commissionCaptain(ship,'bountyHunter',undefined,tier);
    return ship;
  });
  const hail=standingFaction?pilot.name+', this is Captain '+ships[0].flightCrew.captain+'. We have a contract on you from '+standingNames[standingFaction]+'. Pay us to break off, or escape to protected space. Babylon 5 relief work can repair your standing.':pilot.name+', this is Captain '+ships[0].flightCrew.captain+' aboard '+ships[0].name+'. I hold your warrant. You can pay me over this channel, or I collect the hard way.';
  if(transfer){
    const {employer,eventId,subject}=transfer;
    pilot.account.encounterTransit.intercepted=true;
    Object.assign(ships[0],{transitEventId:eventId,standingHuntSeconds:90,responseDelay:8,
      name:employer+' · '+fleetFits[transfer.hull].name,motivation:'Recover the '+subject+' from '+pilot.name});
  }
  for(const ship of ships)ship.bountyHail=transfer?
    'Hand over your '+transfer.subject+' or pay 60 cr. Hail us for terms. Reach protected space to escape.':hail;
  (world.raiders??=[]).push(...ships);
  pilot.account.lawNotice=ships[0].bountyHail;
  return ships;
}

// ---------- Psi Corps crew family (faction consequences P6, contract Section 7) ----------
// The same launch, hail, hunt and withdrawal machinery as the warrant hunters, with a `psiTier` crew family of starfury and
// escort hulls. Every draw comes from the injected `random` (the caller passes a seeded stream); nothing here reads Math.random.
//   kind 'wing'  tier 3: Ember Wing, two starfighters, sometimes an Artemis escort.
//   kind 'elite' tier 4: Black Vigil Wing, an original principal (invulnerable, departs by script) with killable escorts that carry loot.
//   kind 'cop'   tier 2: one unarmed courier craft that holds station and offers a compliance deal by hail. It never attacks.
export const psiPrincipalSeconds=90;
export const psiCopSeconds=240;
const psiWingNames={wing:'Ember Wing',elite:psiPrincipal.wing,cop:'Corps courier'};
export function launchPsiWing(world,pilot,random,{kind='wing',principal:withPrincipal=true}={}){
  const roll=random();
  const hulls=kind==='cop'?['starfury']:kind==='elite'?['starfury','starfury','starfury','artemis']:roll<.7?['starfury','starfury']:['starfury','starfury','artemis'];
  const near=kind==='cop';
  const edge=random()<.35 || !world.gate || world.fleetGateBlocked || fleetGateBusy(world) || !!withdrawalGateActivity(world);
  const angle=Math.atan2(pilot.x,pilot.z)+(random()-.5)*.6;
  const origin=near?{x:pilot.x+420*Math.sin(angle),y:pilot.y,z:pilot.z+420*Math.cos(angle)}:edge?edgeHuntArrival(world,pilot,angle):world.gate;
  if(!origin)return [];
  world.bountySequence=(world.bountySequence ?? 0)+1;
  const id='psi-'+kind+'-'+world.systemId+'-'+world.bountySequence,tier=kind==='elite'?4:kind==='cop'?2:3;
  const wing=psiWingNames[kind];
  const ships=hulls.map((hullId,i)=>{
    const fit=fleetFits[hullId],principal=kind==='elite'&&i===0&&withPrincipal,lead=i===0;
    const name=kind==='cop'?psiCopName+' · '+fit.name:principal?psiPrincipal.name+' · '+fit.name:wing+' '+(kind==='elite'?i:i+1)+' · '+fit.name;
    const ship={id:id+'-'+i,bountyContract:id,bountyTargetKey:keyFor(pilot),bountyTargetId:pilot.id,bountyPrice:0,
      psiCorps:true,psiTier:tier,psiWing:wing,
      name,kind:'escort',hullId,...spawnSpot(world,origin,edge||near,i),
      yaw:near?Math.PI:edge?origin.yaw:gateYaw(world.gate,Math.PI),pitch:0,shield:fit.shield,maxShield:fit.shield,armor:fit.armor,maxArmor:fit.armor,
      hull:fit.hull,maxHull:fit.hull,
      ...(!near&&{aggressor:pilot.id,alertSeconds:10,responseDelay:2}),
      motivation:near?'Offer a compliance conference to '+pilot.name:'Pursue '+pilot.name+' for the Corps',
      flightPlan:near?'Hold alongside '+pilot.name+' and offer terms':'Intercept '+pilot.name+' in open space, then depart by gate',
      status:near?'Holding for a compliance hail':'Intercepting '+pilot.name,...(!edge&&!near&&{bountyArrival:0,inTransit:true})};
    if(near){ship.psiCop=true;ship.psiCopSeconds=psiCopSeconds;}
    crewShip(ship,'earth');
    commissionCaptain(ship,'bountyHunter',undefined,near?'standard':principal?'champion':kind==='elite'||lead?'veteran':'standard');
    if(principal){
      // The flight `invulnerable` flag (the same one mission spawns use): applyHit refuses all damage. Departs by script.
      ship.invulnerable=true;ship.boardable=false;ship.psiPrincipal=true;ship.principalSeconds=psiPrincipalSeconds;
      ship.flightCrew={...ship.flightCrew,captain:psiPrincipal.captain};
    }else if(kind==='elite')ship.creditStock=(ship.creditStock??0)+120;
    return ship;
  });
  const captain=ships[0].flightCrew.captain;
  const hail=near
    ?pilot.name+', this is '+psiCopName+', Corps liaison office. Your file has been open far too long. I’d like to close it today, quietly. Hail me.'
    :kind==='elite'
    ?pilot.name+', this is '+psiPrincipal.name+'. The '+psiPrincipal.wing+' holds a pursuit order on you. Stop now and my escorts needn’t prove anything. I’d prefer that. Wouldn’t you?'
    :pilot.name+', this is '+captain+' of '+wing+', Psi Corps. There’s a pursuit order on you. Accept a scan, or pay the fine and keep clear of Earth ports.';
  for(const ship of ships)ship.bountyHail=hail;
  (world.raiders??=[]).push(...ships);
  pilot.account.lawNotice=hail;
  return ships;
}
// A pilot is still pursued while at tier 3 or more.
export const psiHuntContinues=(world,pilot)=>psiTierOf(pilot.account)>=3;
function holdCop(world,ship,pilot,dt){
  ship.psiCopSeconds-=dt;
  if(!pilot||!inFlight(world,pilot)||ship.psiCopSeconds<=0||psiTierOf(pilot.account)>=3){
    Object.assign(ship,{withdrawal:'approach',gateOffset:0,aggressor:null,alertSeconds:0,status:'Corps courier departing'});return;
  }
  const dx=pilot.x-ship.x,dy=pilot.y-ship.y,dz=pilot.z-ship.z,range=Math.hypot(dx,dy,dz);
  ship.yaw=Math.atan2(dx,dz);ship.pitch=Math.atan2(dy,Math.hypot(dx,dz));
  if(range>700){const step=Math.min((range-600)/range,160*shipSpeedScale*dt/range);ship.x+=dx*step;ship.y+=dy*step;ship.z+=dz*step;}
}
export function advanceBountyHunters(world,dt,move,random=simRandom(world)){
  if(dt<=0)return;
  const standingActive=world.raiders?.some(s=>s.standingHunterFaction&&!s.destroyed&&!s.disabled&&!s.withdrawal);
  // P6: hunters of the psi family pursue the highest-heat pilot present (decision 4), not necessarily the one they spawned for.
  const psiTarget=world.raiders?.some(s=>s.psiCorps&&!s.psiCop)?highestHeatPilot([...world.pilots.values()].filter(p=>inFlight(world,p)),keyFor):null;
  for(const ship of world.raiders ?? []){
    if(!ship.bountyContract || ship.disabled || ship.destroyed || ship.withdrawal)continue;
    if(ship.standingHunterFaction||ship.transitEventId){
      ship.standingHuntSeconds=(Number.isFinite(ship.standingHuntSeconds)?ship.standingHuntSeconds:0)-dt;
      if(ship.standingHuntSeconds<=0){Object.assign(ship,{withdrawal:'approach',gateOffset:0,aggressor:null,alertSeconds:0,status:'Pursuit ended · returning to gate'});continue;}
    }
    if(ship.psiPrincipal){
      ship.principalSeconds-=dt;
      if(ship.principalSeconds<=0){Object.assign(ship,{withdrawal:'approach',gateOffset:0,aggressor:null,alertSeconds:0,status:'Principal departing by order'});continue;}
    }
    if(ship.psiCop){holdCop(world,ship,[...world.pilots.values()].find(p=>keyFor(p)===ship.bountyTargetKey),dt);continue;}
    if(ship.psiCorps&&psiTarget&&keyFor(psiTarget)!==ship.bountyTargetKey){ship.bountyTargetKey=keyFor(psiTarget);ship.bountyTargetId=psiTarget.id;}
    if(ship.inTransit){
      ship.bountyArrival+=dt;
      const progress=Math.min(1,Math.max(0,(ship.bountyArrival-gateChargeSweep)/vortexSeconds));
      const lane=gateLocal(world.gate,ship);// the lane keeps the ship's own offset from the axis
      Object.assign(ship,gatePoint(world.gate,lane.x,lane.y,-gateExitDistance*progress));
      if(progress<1)continue;
      ship.inTransit=false;
    }
    const pilot=[...world.pilots.values()].find(p=>keyFor(p)===ship.bountyTargetKey);
    if(!pilot){
      // Rejoining a saved sortie assigns a new public seat to the same captain.
      ship.aggressor=null;
      ship.alertSeconds=0;
      if(world.pilots.size===0)continue;
      ship.bountyLostSeconds=(ship.bountyLostSeconds ?? 0)+dt;
      if(ship.bountyLostSeconds<15)continue;
    }
    const pursuing=pilot&&inFlight(world,pilot)&&(ship.transitEventId?
      pilot.account.encounterTransit?.eventId===ship.transitEventId&&standingHuntAllowed(world,pilot,'transit'):
      ship.psiCorps?psiHuntContinues(world,pilot):ship.standingHunterFaction?standingHuntContinues(world,pilot,ship.standingHunterFaction):warrantFine(pilot.account,world.systemId));
    if(!pursuing){
      Object.assign(ship,{withdrawal:'approach',gateOffset:0,aggressor:null,alertSeconds:0,status:'Warrant pursuit ended · returning to gate'});
      continue;
    }
    ship.bountyLostSeconds=0;
    ship.aggressor=ship.bountyTargetId=pilot.id;
    ship.alertSeconds=10;
    const dx=pilot.x-ship.x,dy=pilot.y-ship.y,dz=pilot.z-ship.z;
    const range=Math.hypot(dx,dy,dz);
    if(range<=800){move(world,ship,dt);continue;}
    const step=Math.min((range-790)/range,340*shipSpeedScale*dt/range);
    ship.x+=dx*step;ship.y+=dy*step;ship.z+=dz*step;
    ship.yaw=Math.atan2(dx,dz);ship.pitch=Math.atan2(dy,Math.hypot(dx,dz));
  }
  if(world.tradeRestricted || world.dockingClosed || world.raiders?.some(s=>s.bountyContract && !s.destroyed && !s.disabled && !s.withdrawal))return;
  for(const pilot of world.pilots.values()){
    if(pilot.account.encounterTransit&&!pilot.account.encounterTransit.intercepted&&standingHuntAllowed(world,pilot,'transit')){
      const contract=transitContract(world,pilot);
      if(contract){launchBountyHunters(world,pilot,random,null,contract);break;}
    }
    const faction=standingFactions.find(id=>standingHuntContinues(world,pilot,id));
    if(faction&&!standingActive){
      const clocks=pilot.account.bountyChecks ??= {};
      clocks.standing=(Number.isFinite(clocks.standing)?clocks.standing:warrantCheckSeconds)-dt;
      if(clocks.standing<=0){
        clocks.standing=respiteSeconds;
        launchBountyHunters(world,pilot,random,faction);
        break;
      }
    }
    const chance=huntChance(pilot.account,world.systemId);
    if(!chance || !inFlight(world,pilot))continue;
    const clocks=pilot.account.bountyChecks ??= {};
    clocks[world.systemId]=(clocks[world.systemId] ?? warrantCheckSeconds)-dt;
    if(clocks[world.systemId]>0)continue;
    clocks[world.systemId]=warrantCheckSeconds;
    if(random()>=chance)continue;
    launchBountyHunters(world,pilot,random);
    clocks[world.systemId]=respiteSeconds;
    break;
  }
}
