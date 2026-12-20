import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {compoundSweep} from './compound-sweep.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';

function rig(choice='refuse',seed=1){
  const region=createRegion();seedSimRandom(region,seed);attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const home=region.get('epsilon');addPilot(home,'p0','Pilot');const p=home.pilots.get('p0');p.legalId='seat-0';Object.assign(p,{docked:true,portId:'station'});region.missionOnline.add(p.legalId);
  const state=initializeMissionSystem(region,missionDefinitions);state.year=2259;state.resolved=['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows'];
  assert.ok(missionOrder(region,p,{action:'accept',missionId:'ch2-twilight',offerRevision:state.worldRevision},missionDefinitions));
  const run=state.runs.at(-1);
  while(run.node!=='sanctuaryDock'){
    const node=run.definitionSnapshot.nodes[run.node],o=node.objective;
    if(o.type==='choice'){
      if(node.at){for(const w of region.values())w.pilots.delete(p.id);region.get(node.at.systemId).pilots.set(p.id,p);Object.assign(p,{docked:true,portId:node.at.portId});}
      const option=missionSystemView(region,p,missionDefinitions).active.actions.find(a=>a.action==='choose'&&a.enabled);
      assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:option.choiceId},missionDefinitions));
    }else{
      for(const w of region.values())w.pilots.delete(p.id);const w=region.get(o.systemId);w.pilots.set(p.id,p);
      const s=o.portId&&w.sites.find(x=>x.id===o.portId);Object.assign(p,s?{docked:true,portId:o.portId,x:s.x,y:s.y,z:s.z}:{docked:false,x:o.position[0],y:o.position[1],z:o.position[2]});
      advanceMissionSystem(region,.05,missionDefinitions);
    }
  }
  assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:choice},missionDefinitions));
  Object.assign(p,{docked:false,x:0,y:0,z:-60,yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0});
  return {region,state,run,p,home,driver:createFlightDriver(region,missionDefinitions,[p],{dt:1/30})};
}

// Owner playtest 2026-12-06 (2.3 sanctuary): a friendly Starfury wedged on the Narn cruiser and the paced ward crawled until it died.
// A small ship in contact with a far larger one must yield: the big hull keeps its authored speed and the small one ends clear.
const free=(a,b)=>!compoundSweep(a,a,shipBoxes(a),b,b,shipBoxes(b));
test('a Starfury overlapping the paced Narn cruiser never slows it, and ends clear of its hull',()=>{
  const {region,run,p,driver}=rig();
  const cruiser=findMissionEntities(region,run,'narn-cruiser')[0];cruiser.missionHold=false;
  const near=()=>Object.assign(p,{x:cruiser.x+300,y:cruiser.y,z:cruiser.z-600,vx:0,vy:0,vz:0});
  near();
  for(let i=0;i<30*6;i++){driver.step([[p,{}]]);near();}
  const authored=cruiser.speed;
  assert.ok(authored>20,'the ward is under way: '+authored);
  const lead=findMissionEntities(region,run,'alpha-lead')[1];
  assert.ok(lead,'the Alpha Wing Starfury is in the world');
  for(const offset of [[0,0,0],[0,0,150],[40,10,-60]]){
    Object.assign(lead,{x:cruiser.x+offset[0],y:cruiser.y+offset[1],z:cruiser.z+offset[2],vx:0,vy:0,vz:0});
    let slowest=Infinity;
    for(let i=0;i<30*8;i++){driver.step([[p,{}]]);near();slowest=Math.min(slowest,cruiser.speed);}
    assert.ok(slowest>=authored*.9,'the ward keeps its pace with a Starfury on its hull: '+slowest.toFixed(1)+' of '+authored.toFixed(1)+' (offset '+offset+')');
    assert.ok(free(lead,cruiser),'the Starfury ends clear of the hull (offset '+offset+')');
  }
});
