// Staging host for contract-fight-flythrough-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Accepts a real generated Raider intercept contract at a capital level through the real mission order, docked at its port, then flies the pilot
// with the server-side combat bot from undock to the contract fight. Staging only sets the contract level and a durable hull for the pilot.
// Commands: stage {level, scene?}, undock, fly, stop, report. `scene` picks a contract of that scene in its own system (shakedown: freighters to save).
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {setInput} from '../../packages/sim/flight.mjs';
import {createBot,botAlive} from '../../packages/sim/combat-bot.mjs';

const GROUP='toll-collectors';
let run=null,bot=null,mover=null,definition=null,clock=0;
const contracts=[2258,2259,2260,2261,2262].flatMap(year=>[0,1].flatMap(epoch=>generateMissionContracts('rank-test',year,epoch)));
const view=h=>{
  if(!h.region||!run)return null;
  const p=h.pilotOf(),ships=findMissionEntities(h.region,run,GROUP);
  return {node:run.node,stage:run.stage,saved:run.survivorBonus??null,freighters:findMissionEntities(h.region,run,'haulers').map(s=>({name:s.name,hull:Math.round(s.hull+s.armor+s.shield),speed:Math.round(s.speed??0),destroyed:!!s.destroyed,range:p?Math.round(Math.hypot(s.x-p.x,s.y-p.y,s.z-p.z)):null})),pilot:p&&{x:Math.round(p.x),y:Math.round(p.y),z:Math.round(p.z),docked:p.docked,hull:Math.round(p.hull)},
    hostiles:ships.map(s=>({id:s.id,hull:s.hullId,role:s.wingRole??null,x:Math.round(s.x),z:Math.round(s.z),speed:Math.round(s.speed??0),status:s.status,
      range:p?Math.round(Math.hypot(s.x-p.x,s.y-p.y,s.z-p.z)):null,destroyed:!!s.destroyed,aggressor:!!s.aggressor}))};
};
await serveStaging({
  view,
  commands:{
    stage(cmd,h){
      definition=contracts.find(entry=>cmd.scene?entry.contract.scene===cmd.scene&&entry.contract.jumps===0&&(entry.rewards.perSurvivor?entry.nodes.intercept.enter[0].ships.length>1:true):entry.id==='contract-intercept-station-0');
      const state=h.region.missionGraph,pilot=h.pilotOf(),definitions=[...missionDefinitions,definition];
      pilot.account.contractLevel=cmd.level??16;
      prepare(h.region,definition,pilot);
      h.place(pilot,definition.contact.systemId,[0,0,0],{portId:definition.contact.portId});
      Object.assign(pilot,{hull:99999,maxHull:99999});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:definition.id,offerRevision:state.worldRevision},definitions))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);
      return 'accepted '+run.id+' with '+findMissionEntities(h.region,run,GROUP).map(s=>s.hullId).join('+');
    },
    undock(cmd,h){
      const pilot=h.pilotOf(),world=h.worldOf(pilot);let seq=2e7;
      pilot.seq=Math.max(pilot.seq??0,seq);setInput(world,pilot.id,{seq:++seq,interact:true});
      setTimeout(()=>setInput(world,pilot.id,{seq:++seq,interact:false}),400);return 'tapped';
    },
    fly(cmd,h){
      bot=createBot();mover?.stop();
      mover=startServerBot(h,(pilot,world,dt)=>{
        const ships=findMissionEntities(h.region,run,GROUP).filter(botAlive),lead=ships[0];
        const hostiles=ships.filter(ship=>Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<3000);
        return bot.step(pilot,{hostiles,goal:lead&&{x:lead.x,y:lead.y+80,z:lead.z-600},hold:450,dt});
      });
      return 'flying';
    },
    stop(){mover?.stop();return 'stopped';},
    report(){return 'report';},
  },
});
