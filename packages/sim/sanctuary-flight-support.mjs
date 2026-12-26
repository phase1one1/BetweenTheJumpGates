// Test helper: the Sanctuary battle of 2.3, set up and flown through the real mission (sanctuary-set-piece, sanctuary-battle-flown).
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {createBot,steerToward} from './combat-bot.mjs';
import {planetDetour} from './planet-flight.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';

export function rig(choice='refuse',seed=1){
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
  assert.equal(run.node,'sanctuaryBattle');
  Object.assign(p,{docked:false,x:0,y:0,z:-60,yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0});
  return {region,state,run,p,home,driver:createFlightDriver(region,missionDefinitions,[p],{dt:1/30})};
}

export const alive=(region,run,group)=>findMissionEntities(region,run,group).filter(ship=>!ship.destroyed&&ship.hull>0&&!ship.disabled);
// The whole battle node, flown idle or by the fighting bot (it fights the nearest Centauri fighter to the cruiser, else flies to the cruiser).
export function flyBattle(choice,seed,mode,each=()=>{}){
  const rigged=rig(choice,seed),{region,run,p,driver}=rigged,bot=createBot({tracking:false});
  for(let i=0;i<30*600&&run.node==='sanctuaryBattle';i++){
    let cmd={};
    if(mode!=='idle'){
      const cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
      const foes=['centauri-scouts','centauri-wave-b'].flatMap(g=>alive(region,run,g)).filter(ship=>ship.missionHostile);
      if(cruiser)foes.sort((a,b)=>Math.hypot(a.x-cruiser.x,a.y-cruiser.y,a.z-cruiser.z)-Math.hypot(b.x-cruiser.x,b.y-cruiser.y,b.z-cruiser.z));
      if(mode==='fight'&&foes.length&&Math.hypot(p.x-foes[0].x,p.y-foes[0].y,p.z-foes[0].z)<9000)cmd=bot.step(p,{hostiles:[foes[0]],dt:1/30});
      else if(cruiser){const aim=planetDetour(p,cruiser)??cruiser,a=steerToward(p,aim),d=Math.hypot(p.x-cruiser.x,p.y-cruiser.y,p.z-cruiser.z);cmd={turn:a.turn,look:a.look,thrust:d>800&&a.angle<.5?1:0,brake:d<600||a.angle>1};}
    }
    driver.step([[p,cmd]]);each(rigged);
  }
  return rigged;
}
