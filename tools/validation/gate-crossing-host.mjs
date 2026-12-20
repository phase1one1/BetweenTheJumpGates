// Staging host for gate-crossing-edge.mjs (pinned Linux Node in WSL). Stages a real generated one-jump escort contract through the real mission
// orders. Commands: stage, undock, fly (server bot flies the objective marker: no teleport), jump (requestJump toward the next system, as the
// jump button does), report. Nothing is placed after the pilot undocks.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {setInput} from '../../packages/sim/flight.mjs';
import {requestJump} from '../../packages/sim/regional.mjs';
import {createBot,botAlive} from '../../packages/sim/combat-bot.mjs';
import {missionNavigationObjective} from '../../apps/client/mission-navigation.mjs';

let run=null,def=null,mover=null,bot=null;
const view=h=>{
  if(!h.region||!run)return null;
  const p=h.pilotOf(),ward=findMissionEntities(h.region,run,'relief')[0];
  const d=(a,b)=>Math.round(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
  return {node:run.node,stage:run.stage,system:ward&&run.groups.relief.systemId,pilotSystem:p&&h.worldOf(p)?.systemId,
    ward:ward&&{x:Math.round(ward.x),z:Math.round(ward.z),speed:Math.round(ward.speed),state:ward.missionWardState,run:ward.missionGateRun&&Math.round(ward.missionGateRun.elapsed*100)/100,arrive:!!ward.missionGateArrive},
    pilot:p&&{docked:!!p.docked,phase:p.jump?.phase??null,elapsed:p.jump?Math.round(p.jump.elapsed*100)/100:null,staged:!!p.gateStage},
    gap:ward&&p?d(ward,p):null};
};
await serveStaging({
  view,
  commands:{
    stage(cmd,h){
      for(const year of [2258,2260,2262])for(let epoch=0;epoch<6&&!def;epoch++)
        def=generateMissionContracts('contracts-test',year,epoch,{flags:{}}).find(d=>d.contract.variant==='convoy'&&d.contract.route.length===2)??null;
      if(!def)throw Error('no one-jump convoy found');
      const pilot=h.pilotOf();
      prepare(h.region,def,pilot);
      h.place(pilot,def.contact.systemId,[0,0,0],{portId:def.contact.portId});
      const state=h.region.missionGraph;
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:def.id,offerRevision:state.worldRevision},[...missionDefinitions,def]))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);
      return def.id+' '+def.contract.route.join('>');
    },
    undock(cmd,h){
      const pilot=h.pilotOf(),world=h.worldOf(pilot);let seq=2e7;
      pilot.seq=Math.max(pilot.seq??0,seq);setInput(world,pilot.id,{seq:++seq,interact:true});
      setTimeout(()=>setInput(world,pilot.id,{seq:++seq,interact:false}),400);return 'tapped';
    },
    fly(cmd,h){
      bot=createBot();mover?.stop();
      mover=startServerBot(h,(pilot,world,dt)=>{
        if(pilot.jump||pilot.gateStage)return {};
        const active=missionSystemView(h.region,pilot,[...missionDefinitions,def],{run,raw:true}).active,target=active&&missionNavigationObjective(active);
        const ward=target?.entityId&&world.traffic.find(ship=>ship.id===target.entityId&&botAlive(ship));
        const goal=ward?{x:ward.x,y:ward.y+80,z:ward.z-300}:null;
        const hostiles=world.traffic.filter(ship=>ship.missionHostile&&botAlive(ship)&&Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<2500);
        return bot.step(pilot,{hostiles,goal,hold:450,dt});
      });
      return 'flying';
    },
    jump(cmd,h){
      mover?.stop();
      const pilot=h.pilotOf();requestJump(h.worldOf(pilot),pilot.id,{destination:def.contract.route[1]});
      return 'jump requested';
    },
    stop(){mover?.stop();return 'stopped';},
    report(){return 'report';},
  },
});
