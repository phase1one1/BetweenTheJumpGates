// Shared fixture: the plan 4.3 `line` node shape built from real content (real Sol, real hulls), used by fleet-battle.test.mjs and apps/server/offer-wire.test.mjs.
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion,regionalState} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder} from './mission-system.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {findMissionEntities,missionPilotKey} from './mission-scenarios.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {fleetFits,member} from './fleet-roster.mjs';
import {fleetWeight,battleFraction,battleRow,battleBelow} from './fleet-battle.mjs';
import {capitalScale,isCapitalHull} from './capital-hulls.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {testBrief} from './test-brief.mjs';

export const AT=[9000,400,-7000];
export const at=(dx,dy,dz)=>[AT[0]+dx,AT[1]+dy,AT[2]+dz];
export const spawn=(group,position,ships,extra={})=>({type:'spawn',group,systemId:'sol',position,ships,formation:'loose',...extra});
// The shapes of plan 4.3 `line`: five mortal White Stars against four hybrid destroyers and three fighters.
export const fleetSpawn=()=>spawn('fleet',at(0,0,0),[{hullId:'white-star',name:'White Star',count:5,tier:'veteran',toughness:2}],{hostile:false,attackGroup:'hybrids'});
export const hybridSpawn=()=>spawn('hybrids',at(0,0,3300),[{hullId:'omega-hybrid',name:'Earthforce destroyer',count:4}],{hostile:true,attackGroup:'fleet',awake:true});
export const wingSpawn=()=>spawn('wing',at(900,200,3000),[{hullId:'starfury',name:'Clark-loyal Thunderbolt',count:3}],{hostile:true,attackGroup:'fleet',awake:true});
export const lineNode=(extra={})=>({title:'The line',text:'Hold the line.',enter:[fleetSpawn(),hybridSpawn(),wingSpawn()],
  battle:{allies:['fleet'],enemies:['hybrids','wing']},designation:{groups:['hybrids'],lockSeconds:6,holdSeconds:25,multiplier:1.6},
  failWhen:{battleBelow:{side:'allies',fraction:.3}},objective:{type:'destroy',group:'hybrids'},timeout:500,onSuccess:'success',onFailure:'failure',...extra});
export const definition=(node=lineNode())=>({id:'battle-test',version:1,brief:testBrief,kind:'campaign',title:'Battle test',
  contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A fleet battle.',stakes:'The line holds or breaks.',requirements:{},start:'line',rewards:{credits:80},
  nodes:{line:node}});

export function rig(seed,def=definition(),{pilots=1}={}){
  const region=createRegion();seedSimRandom(region,seed);region.missionOnline=new Set();
  const home=region.get('epsilon'),all=[];
  for(let n=0;n<pilots;n++){
    addPilot(home,'p'+n,'Pilot '+n);const p=home.pilots.get('p'+n);p.legalId='seat-'+n;Object.assign(p,{docked:true,portId:'station'});region.missionOnline.add(p.legalId);all.push(p);
  }
  const state=initializeMissionSystem(region,[def]);
  assert.ok(missionOrder(region,all[0],{action:'accept',missionId:def.id},[def]),region.missionGraph.notice);
  const run=state.runs.at(-1);
  if(pilots>1)run.members.push({id:all[1].legalId,name:'Wing'});
  const sol=region.get('sol');
  all.forEach((p,n)=>{
    home.pilots.delete(p.id);sol.pilots.set(p.id,p);
    Object.assign(p,{hull:9000,maxHull:9000,shield:3000,maxShield:3000,docked:false,portId:undefined,x:AT[0]+n*60,y:AT[1],z:AT[2]-300,yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0});
  });
  return {region,state,run,sol,all,p:all[0],def,driver:createFlightDriver(region,[def],all,{dt:1/30})};
}
export const ships=(region,run,group)=>findMissionEntities(region,run,group);
export const healthOf=ship=>ship.hull+ship.armor+ship.shield;
// A designating pilot: hovers 1.1 km off the chosen destroyer, nose on it, with it selected (what a flown lock needs).
export function hover(p,target,side=1){
  Object.assign(p,{x:target.x+side*900,y:target.y+30,z:target.z-700,vx:0,vy:0,vz:0,speed:0});
  const dx=target.x-p.x,dy=target.y-p.y,dz=target.z-p.z;
  p.yaw=Math.atan2(dx,dz);p.pitch=Math.atan2(dy,Math.hypot(dx,dz));
}

