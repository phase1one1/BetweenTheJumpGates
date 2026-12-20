// Staging host for ambush-staging-edge.mjs (pinned Linux Node in WSL). Stages a real generated one-jump escort contract into epsilon through the real
// mission orders. Commands: stage, undock, atGate (ward at the gate mouth, pilot beside it: the live loop then runs the real transit),
// arrive (pilot placed 300 m inside the epsilon gate, as after a jump), fly (server bot flies the objective marker), report.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {gateStop,gatePoint} from '../../packages/sim/mission-routes.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {setInput} from '../../packages/sim/flight.mjs';
import {createBot,botAlive} from '../../packages/sim/combat-bot.mjs';
import {missionNavigationObjective} from '../../apps/client/mission-navigation.mjs';

let run=null,def=null,mover=null,bot=null;
const view=h=>{
  if(!h.region||!run)return null;
  const p=h.pilotOf(),ward=findMissionEntities(h.region,run,'relief')[0],raiders=findMissionEntities(h.region,run,'ambush1');
  const d=(a,b)=>Math.round(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
  return {node:run.node,stage:run.stage,system:ward&&run.groups.relief.systemId,
    ward:ward&&{x:Math.round(ward.x),z:Math.round(ward.z),speed:Math.round(ward.speed)},
    raiders:raiders.map(r=>({awake:!!r.missionAwake,hp:Math.round(r.hull),toWard:ward&&d(r,ward),toPilot:p&&d(r,p)}))};
};
await serveStaging({
  view,
  commands:{
    stage(cmd,h){
      for(const year of [2258,2260,2262])for(let epoch=0;epoch<6&&!def;epoch++)
        def=generateMissionContracts('contracts-test',year,epoch,{flags:{}}).find(d=>d.contract.variant==='convoy'&&d.contract.route.length===2&&d.contract.route[1]==='epsilon')??null;
      if(!def)throw Error('no convoy to epsilon found');
      const pilot=h.pilotOf();
      prepare(h.region,def,pilot);
      h.place(pilot,def.contact.systemId,[0,0,0],{portId:def.contact.portId});
      const state=h.region.missionGraph;
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:def.id,offerRevision:state.worldRevision},[...missionDefinitions,def]))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);
      return def.id+' from '+def.contact.systemId;
    },
    undock(cmd,h){
      const pilot=h.pilotOf(),world=h.worldOf(pilot);let seq=2e7;
      pilot.seq=Math.max(pilot.seq??0,seq);setInput(world,pilot.id,{seq:++seq,interact:true});
      setTimeout(()=>setInput(world,pilot.id,{seq:++seq,interact:false}),400);return 'tapped';
    },
    atGate(cmd,h){
      const from=def.contract.route[0],stop=gateStop(from),ward=findMissionEntities(h.region,run,'relief')[0];
      Object.assign(ward,{x:stop[0],y:stop[1],z:stop[2]});
      h.place(h.pilotOf(),from,[stop[0]-150,stop[1],stop[2]-100],{yaw:0});
      return 'at the gate of '+from;
    },
    arrive(cmd,h){
      const gate=gatePoint('epsilon');
      h.place(h.pilotOf(),'epsilon',[gate[0],gate[1],gate[2]-300],{yaw:Math.PI,speed:60});// nose inward, as after a jump
      return 'arrived';
    },
    fly(cmd,h){
      bot=createBot();mover?.stop();
      mover=startServerBot(h,(pilot,world,dt)=>{
        const active=missionSystemView(h.region,pilot,[...missionDefinitions,def],{run,raw:true}).active,target=active&&missionNavigationObjective(active);
        const ward=target?.entityId&&world.traffic.find(ship=>ship.id===target.entityId&&botAlive(ship));
        const goal=ward?{x:ward.x,y:ward.y+80,z:ward.z-300}:null;
        const hostiles=world.traffic.filter(ship=>ship.missionHostile&&botAlive(ship)&&Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<2500);
        return bot.step(pilot,{hostiles,goal,hold:450,dt});
      });
      return 'flying';
    },
    stop(){mover?.stop();return 'stopped';},
    report(){return 'report';},
  },
});
