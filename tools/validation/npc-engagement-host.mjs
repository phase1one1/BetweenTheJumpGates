// Staging host for npc-engagement-edge.mjs (Linux Node in WSL, started by startStagingHost).
// Accepts a real generated intercept contract at Babylon 5 (the real board, the real mission orders), then a server-side bot flies the pilot
// from undock by the objective marker and fights. Commands: stage, undock, fly, wound (puts the marked ships at 22% hull so they break off,
// as a real fight would), report.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {setInput} from '../../packages/sim/flight.mjs';
import {createBot,botAlive} from '../../packages/sim/combat-bot.mjs';
import {missionNavigationObjective} from '../../apps/client/mission-navigation.mjs';

let run=null,bot=null,mover=null,definitions=missionDefinitions;
const marked=h=>run?findMissionEntities(h.region,run,'toll-collectors'):[];
const view=h=>{
  if(!h.region||!run)return null;
  const p=h.pilotOf();
  return {stage:run.stage,escaped:run.escaped??0,pilot:p&&{x:Math.round(p.x),z:Math.round(p.z),docked:p.docked,speed:Math.round(p.speed)},
    ships:marked(h).map(s=>({id:s.id,x:Math.round(s.x),z:Math.round(s.z),speed:Math.round(s.speed??0),hull:Math.round(100*s.hull/s.maxHull),status:s.status,fleeing:!!s.missionFleeing,escaped:!!s.escaped,destroyed:!!s.destroyed,phase:s.strafe?.phase}))};
};
await serveStaging({
  view,
  commands:{
    stage(cmd,h){
      const graph=h.region.missionGraph,pilot=h.pilotOf(),world=h.region.get('epsilon');
      let contract;
      for(let epoch=graph.contractEpoch??0;epoch<(graph.contractEpoch??0)+60&&!contract;epoch++){
        definitions=[...missionDefinitions,...generateMissionContracts(world.incidentSeed||'epsilon',graph.year,epoch,{flags:graph.flags})];
        contract=definitions.find(d=>d.kind==='contract'&&d.contract.variant==='intercept'&&d.contact.portId==='station'&&d.contract.workSystemId==='epsilon');
      }
      if(!contract)throw Error('no local intercept contract on the board');
      h.place(pilot,'epsilon',[0,0,0],{portId:'station'});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:contract.id,offerRevision:graph.worldRevision},definitions))throw Error('accept refused: '+graph.notice);
      run=graph.runs.at(-1);return contract.id;
    },
    undock(cmd,h){
      const pilot=h.pilotOf(),world=h.worldOf(pilot);let seq=2e7;
      pilot.seq=Math.max(pilot.seq??0,seq);setInput(world,pilot.id,{seq:++seq,interact:true});
      setTimeout(()=>setInput(world,pilot.id,{seq:++seq,interact:false}),400);return 'tapped';
    },
    fly(cmd,h){
      bot=createBot();mover?.stop();
      mover=startServerBot(h,(pilot,world,dt)=>{
        const active=missionSystemView(h.region,pilot,definitions,{run,raw:true}).active,target=active&&missionNavigationObjective(active);
        const goal=target?.entityId?world.traffic.find(ship=>ship.id===target.entityId&&botAlive(ship)):null;
        const hostiles=world.traffic.filter(ship=>ship.missionHostile&&botAlive(ship)&&Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<3500);
        return bot.step(pilot,{hostiles,goal:goal?{x:goal.x,y:goal.y,z:goal.z}:null,hold:450,dt});
      });
      return 'flying';
    },
    wound(cmd,h){
      // the leader (first marked ship) is hit down to 22% hull; the others keep fighting
      const [leader]=marked(h);if(leader)Object.assign(leader,{hull:leader.maxHull*.22,shield:0,armor:0});return leader?.id??'none';
    },
    stop(){mover?.stop();return 'stopped';},
    report(){return 'report';},
  },
});
