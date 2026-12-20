// Staging host for ward-flythrough-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Stages the real ch1-mind-war mission to its 'depart' node (escort of the ferry Quiet Ash) for the pilot that joins, through the real
// mission orders. Commands: stage {far:boolean} (docked at the berth, or flying far from the ward), undock (taps the interact input),
// fly (a server-side pilot follows the objective marker through the real controls), report.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {sceneOf} from '../../packages/sim/mission-offers.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {setInput} from '../../packages/sim/flight.mjs';
import {createBot,botAlive} from '../../packages/sim/combat-bot.mjs';
import {missionNavigationObjective} from '../../apps/client/mission-navigation.mjs';

const ID='ch1-mind-war';
let run=null,bot=null,mover=null;
const view=h=>{
  if(!h.region||!run)return null;
  const p=h.pilotOf(),ward=findMissionEntities(h.region,run,'quiet-ash')[0];
  return {node:run.node,stage:run.stage,pilot:p&&{x:Math.round(p.x),z:Math.round(p.z),docked:p.docked,speed:Math.round(p.speed)},
    ward:ward&&{x:Math.round(ward.x),z:Math.round(ward.z),speed:Math.round(ward.speed),joined:!!ward.missionJoined,status:ward.status,arrived:!!ward.missionArrived}};
};
await serveStaging({
  view,
  commands:{
    stage(cmd,h){
      const definition=missionDefinitions.find(item=>item.id===ID),state=h.region.missionGraph,pilot=h.pilotOf();
      prepare(h.region,definition,pilot);// meets the mission's requirements exactly (year, earlier missions, gates)
      h.place(pilot,definition.contact.systemId,[0,0,0],{portId:definition.contact.portId});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:ID,offerRevision:state.worldRevision},missionDefinitions))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);
      for(let guard=0;guard<6&&run.node!=='depart';guard++){
        const node=run.definitionSnapshot.nodes[run.node],scene=sceneOf(run.definitionSnapshot,run.node);
        if(scene?.kind==='landing')h.place(pilot,scene.systemId,[0,0,0],{portId:scene.portId});
        const choice=node.choices?.[0];
        if(!choice||!missionOrder(h.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:choice.id},missionDefinitions))throw Error('choose refused at '+run.node+': '+state.notice);
      }
      if(run.node!=='depart')throw Error('did not reach depart: '+run.node);
      const ward=findMissionEntities(h.region,run,'quiet-ash')[0];
      if(cmd.far){// flying, 4 km from the ward, nose toward it
        const yaw=Math.atan2(ward.x-(ward.x-3000),ward.z-(ward.z-3000));
        h.place(pilot,'new_harbor',[ward.x-3000,ward.y,ward.z-3000],{yaw,speed:0});
      }
      return run.node;
    },
    undock(cmd,h){
      const pilot=h.pilotOf(),world=h.worldOf(pilot);let seq=2e7;
      pilot.seq=Math.max(pilot.seq??0,seq);setInput(world,pilot.id,{seq:++seq,interact:true});
      setTimeout(()=>setInput(world,pilot.id,{seq:++seq,interact:false}),400);return 'tapped';
    },
    fly(cmd,h){
      bot=createBot();
      mover?.stop();
      mover=startServerBot(h,(pilot,world,dt)=>{
        const active=missionSystemView(h.region,pilot,missionDefinitions,{run,raw:true}).active,target=active&&missionNavigationObjective(active);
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
