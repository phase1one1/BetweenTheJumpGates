// Staging host for cover-flythrough-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Accepts a real mission through the real orders, puts the pilot in the air at the gate of its first flight, and flies it from the server by
// the objective marker: to a berth, under a ship that gives cover (cover-pilot.mjs), through a gate. Scenes are answered by the browser.
// It holds still beside a ship it has to look into, and shoots at one it has to disable.
// Commands: stage {missionId, flags?, choices? {missionId:[choiceId]} (what the pilot answered before), loadout?}, via {point} or {points} (pass there first, in turn), fly, idle (engines off, to be seen), launch, pose {systemId, position, yaw, portId?}, choose {choiceId}, report.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {refit} from './lib/refit.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {arrival,navigationPoint} from '../../packages/sim/mission-combat-flight.mjs';
import {leafObjectives} from '../../packages/sim/mission-detection.mjs';
import {flyUnderCover,shelterShip} from '../../packages/sim/cover-pilot.mjs';
import {createBot} from '../../packages/sim/combat-bot.mjs';
import {requestJump} from '../../packages/sim/regional.mjs';
import {setInput,withinSiteRange} from '../../packages/sim/flight.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';

let id=null,mover=null,idle=false,via=[];
const r=Math.round,runOf=h=>h.region?.missionGraph?.runs?.find(run=>run.id===id);
const orders=(h,order)=>{if(!missionOrder(h.region,h.pilotOf(),order,missionDefinitions))throw Error(order.action+' refused: '+h.region.missionGraph.notice);};
const view=h=>{
  const run=runOf(h),pilot=h.region&&h.pilotOf();if(!run||!pilot)return null;
  const world=h.worldOf(pilot),row=missionSystemView(h.region,pilot,missionDefinitions).active,detection=row?.detection;
  return {node:run.node,lights:run.stationLights?.map(row=>row.key.split('/').at(-1)+':'+(row.lit?row.color:'off')),flags:h.region.missionGraph.flags['ch5.crateHeard'],stage:run.stage,systemId:world.systemId,docked:!!pilot.docked,portId:pilot.portId,jump:!!pilot.jump,
    pilot:{x:r(pilot.x),y:r(pilot.y),z:r(pilot.z),speed:r(pilot.speed),hull:r(pilot.hull),maxHull:r(pilot.maxHull)},
    cover:detection?.cover&&{covered:detection.cover.covered,reason:detection.cover.reason,distance:detection.cover.distance,speed:detection.cover.speed,sweep:detection.cover.sweep},
    scan:detection&&{progress:detection.progress,distance:r(detection.distance),pursuing:!!detection.pursuing},
    groups:Object.fromEntries(Object.keys(run.groups??{}).map(group=>[group,findMissionEntities(h.region,run,group).map(s=>({x:r(s.x),y:r(s.y),z:r(s.z),speed:r(s.speed??0),yaw:+(s.yaw??0).toFixed(2),status:s.status}))]))};
};
await serveStaging({view,commands:{
  stage(cmd,h){
    const definition=missionDefinitions.find(item=>item.id===cmd.missionId),pilot=h.pilotOf();
    prepare(h.region,definition,pilot);Object.assign(h.region.missionGraph.flags,cmd.flags??{});
    for(const [missionId,choices] of Object.entries(cmd.choices??{})){
      h.region.missionGraph.resolved.push(missionId);h.region.missionGraph.completed.push(missionId);
      (pilot.account.missionReceipts??=[]).push({runId:'staged-'+missionId,missionId,title:missionId,outcome:'success',credits:0,choices});
    }
    if(cmd.loadout)refit(h,pilot,cmd.loadout);
    h.place(pilot,definition.contact.systemId,[0,0,0],{portId:definition.contact.portId});
    orders(h,{action:'accept',missionId:definition.id,offerRevision:h.region.missionGraph.worldRevision});
    id=h.region.missionGraph.runs.at(-1).id;return 'accepted';
  },
  // The first node's flight begins at the gate of the system it leads to; the trip there is the ordinary jump.
  arrive(cmd,h){const pilot=h.pilotOf(),gate=arrival(h.region,cmd.systemId,null);h.place(pilot,cmd.systemId,[gate.x,gate.y,gate.z],{yaw:Math.atan2(-gate.x,-gate.z),speed:gate.speed});return 'placed';},
  // For a close look: the ship is set down at `position`, facing `yaw`, and stays there while `idle` is on.
  pose(cmd,h){h.place(h.pilotOf(),cmd.systemId,cmd.position,{yaw:cmd.yaw??0,portId:cmd.portId??null});return 'posed';},
  choose(cmd,h){const run=runOf(h);orders(h,{action:'choose',runId:id,runRevision:run.revision,choiceId:cmd.choiceId});return runOf(h).node;},
  launch(cmd,h){const pilot=h.pilotOf();setInput(h.worldOf(pilot),pilot.id,{seq:(pilot.seq??0)+1,interact:true});return 'launch';},
  via(cmd){via=(cmd.points??[cmd.point]).map(([x,y,z])=>({x,y,z}));return 'via';},
  idle(cmd){idle=!!cmd.on;return idle?'idle':'flying';},
  fly(cmd,h){
    const bot=createBot();mover?.stop();
    mover=startServerBot(h,(pilot,world,dt)=>{
      const run=runOf(h);if(!run||run.stage!=='active')return {brake:true};
      if(idle)return {brake:pilot.speed>5};
      if(pilot.gateStage)return null;
      const node=run.definitionSnapshot.nodes[run.node],leaf=leafObjectives(node.objective)[0];if(!leaf||leaf.type==='choice')return {brake:true};
      if(leaf.systemId&&leaf.systemId!==world.systemId){requestJump(world,pilot.id,{destination:leaf.systemId});if(pilot.gateStage)return null;}
      const shelter=shelterShip(h.region,run,leaf,pilot,world);if(shelter)return flyUnderCover(pilot,shelter,leaf.cover,dt);
      if(via.length&&Math.hypot(pilot.x-via[0].x,pilot.y-via[0].y,pilot.z-via[0].z)<350)via.shift();
      if(via.length)return bot.step(pilot,{hostiles:[],goal:{systemId:world.systemId,...via[0]},hold:0,dt});
      if(leaf.type==='scan')return flyUnderCover(pilot,findMissionEntities(h.region,run,leaf.group)[0],{below:true,within:200},dt);// beneath it, and still
      const targets=leaf.type==='disable'?findMissionEntities(h.region,run,leaf.group).filter(ship=>!ship.disabled&&!ship.destroyed):[];
      const site=leaf.portId&&world.sites.find(item=>item.id===leaf.portId);
      if(site&&withinSiteRange(pilot,site))return {brake:true,interact:pilot.speed<40&&Math.floor(Date.now()/400)%2===0};
      const goal=site??navigationPoint(h.region,pilot,()=>run,missionDefinitions);
      // A place to be, not a gate to pass: come in slowly and stop there, as a player would.
      if(goal&&!site&&(leaf.type==='wait'||node.objective.patience)){
        const away=Math.hypot(goal.x-pilot.x,goal.y-pilot.y,goal.z-pilot.z);
        if(away<90||pilot.speed>Math.max(40,away/4))return {...bot.step(pilot,{hostiles:[],goal,hold:0,dt}),throttle:0,boost:false,brake:true};
      }
      if(!goal&&!targets.length)return {brake:true};
      const cmd=bot.step(pilot,{hostiles:targets,goal,hold:site?150:leaf.type==='wait'||node.objective.patience?40:0,dt});
      return {...cmd,fire:!!cmd.fire&&!pilot.beamSpent};// a beam that ran dry fires again only after the trigger is let go
    });
    return 'flying';
  },
  report(){return 'report';}
}});
