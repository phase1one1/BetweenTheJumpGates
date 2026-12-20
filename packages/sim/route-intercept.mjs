import {battleIntercept,currentBattleIntercept,releaseBattleIntercept,routeMusterActive} from './route-battle-state.mjs';
import {routeContactRange} from './route-battle-space.mjs';
import {gatePoint} from './gate-frame.mjs';
import {gateApproachDistance,gateExitDistance,gateChargeSeconds,gateStageGrace,vortexSeconds} from './jump-timing.mjs';
import {hyperRatingOfFit,inHyper,routeLengthMilli,transitSeconds} from './hyperspace.mjs';
import {lane,laneMetres} from './hyperspace-lane.mjs';
import {resolvePilotLoadoutSafe} from './flight-content.mjs';
import {latchedInput} from './flight.mjs';
import {planAvoidance} from './gate-avoidance.mjs';
import {steeringInput} from './gate-staging.mjs';
import {interceptCruise,interceptHelm} from './route-intercept-helm.mjs';

const inactivitySeconds=25,maxClaimSeconds=240;
const pendingStandOff=routeContactRange-80;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const travelTime=(range,speed)=>Math.max(0,range)/speed;
const exitPose=world=>gatePoint(world.gate,0,0,-gateExitDistance);

function laneSeconds(home,pilot,rest){
  if(!rest || rest.length<2)return 0;
  const rating=hyperRatingOfFit(resolvePilotLoadoutSafe(pilot))*(pilot.driveDamaged?lane.damagedDriveFactor:1);
  return transitSeconds(routeLengthMilli([home.systemId,...rest]),rating);
}

export function interceptSeconds(home,pilot,world,path){
  if(pilot.disabled||pilot.trainingRecoverySeconds||pilot.hyper?.fight||!world.gate)return Infinity;
  const local=home===world,airborne=!pilot.docked;
  const incoming=inHyper(pilot);
  let flight=0;
  if(pilot.jump){
    if((pilot.jump.exit??pilot.jump.destination)!==world.systemId)return Infinity;
    flight=Math.max(0,pilot.jump.remaining??0)+(pilot.jump.phase==='arriving'?0:vortexSeconds);
    if(!incoming && pilot.jump.phase!=='arriving')flight+=laneSeconds(home,pilot,pilot.jump.path);
  }else if(!local){
    if(!path || !home.gate)return Infinity;
    const target=pilot.gateStage?.destination===world.systemId?pilot.gateStage.target:gatePoint(home.gate,0,0,-gateApproachDistance);
    // Stage, align and brake at the gate, then emerge at the far end.
    const staging=pilot.gateStage?.staged&&pilot.gateStage.destination===world.systemId?1:
      19+travelTime(distance(pilot,target),interceptCruise(pilot)*.85);
    flight=staging+gateChargeSeconds+laneSeconds(home,pilot,path.slice(1))+vortexSeconds;
  }
  // Unplaced offscreen reports still need a real-space leg. Budget for an
  // inner-ring approach, then use the actual published bearing once known.
  const from=local&&!incoming&&!pilot.jump?pilot:exitPose(world);
  const range=world.clash.center?distance(from,world.clash.center):9000;
  const closing=range<3000?pendingStandOff-range:Math.max(0,range-routeContactRange);
  const approach=closing>0?8+travelTime(closing,interceptCruise(pilot)):0;
  return flight+approach+(airborne?0:12);
}

function localHelm(world,pilot,claim,dt){
  if(pilot.jump || pilot.docked || !world.clash.center)return true;
  const stage=claim.stage??={elapsed:0};
  // The chart may still be sending its modal brake while the first snapshot
  // carrying the new stage is on its way back to the pilot.
  if(stage.elapsed>=gateStageGrace && steeringInput(latchedInput(pilot.input,pilot.latch)))return false;
  const center=world.clash.center;
  const standOff=routeMusterActive(world)?1700:pendingStandOff;
  const range=distance(pilot,center),scale=standOff/(range||1);
  const target={
    x:center.x+(range?(pilot.x-center.x)*scale:standOff),
    y:center.y+(pilot.y-center.y)*scale,
    z:center.z+(pilot.z-center.z)*scale,
  };
  Object.assign(stage,{target,elapsed:stage.elapsed+dt});
  if(!planAvoidance(world,pilot,stage,dt))return false;
  pilot.gateHelm=interceptHelm(pilot,stage);
  return true;
}

function progress(home,pilot,world){
  if(inHyper(pilot))return ['hyperspace',pilot.hyper.fight?0:laneMetres(pilot.hyper),50];
  if(pilot.jump)return [pilot.jump.phase,-pilot.jump.remaining,.3];
  if(pilot.gateStage){
    const stage=pilot.gateStage;
    return ['gate:'+stage.slot+':'+(stage.gatePath?.phase??0),-distance(pilot,stage.target),35];
  }
  if(home===world&&!pilot.docked&&world.clash.center){
    const standOff=routeMusterActive(world)?1700:pendingStandOff;
    return ['approach',-Math.abs(distance(pilot,world.clash.center)-standOff),35];
  }
  return ['waiting',0,1];
}

// Before stepping a region, release invalid, disconnected and stalled pilots
// before their claim can consume any more of the encounter's time.
export function stepBattleIntercept(home,pilot,dt){
  const claim=battleIntercept(pilot);
  if(!claim)return;
  claim.home=home;
  const world=claim.world;
  const destination=pilot.jump?.exit??pilot.jump?.destination??pilot.course?.destination;
  const following=destination===world.systemId || home===world&&!destination;
  if(!currentBattleIntercept(pilot,world) || !following || pilot.disabled || pilot.fullMomentum ||
    pilot.trainingRecoverySeconds || (home!==world && !pilot.jump && pilot.course?.auto===false)){
    releaseBattleIntercept(pilot);
    return;
  }
  claim.age+=dt;
  claim.idle+=dt;
  const [leg,advance,threshold]=progress(home,pilot,world);
  if(leg!==claim.leg || advance>=claim.best+threshold){
    Object.assign(claim,{leg,best:advance,idle:0});
  }
  if(claim.age>=maxClaimSeconds || claim.idle>=inactivitySeconds || (home===world&&!localHelm(world,pilot,claim,dt))){
    releaseBattleIntercept(pilot);
    pilot.jumpMessage='Battle intercept released.';
  }
}
