// Staging host for cutter-flythrough-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Stages the real ch1-chrysalis mission to its 'home' node (the customs cutter at Babylon 5) for the joined pilot, through the real
// mission orders. Commands: stage (flying at the Epsilon gate, nose toward the station), fly {offset} (a server-side pilot flies the
// objective marker toward the station, aiming `offset` metres to the side of the straight lane), stop, report.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {sceneOf} from '../../packages/sim/mission-offers.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {createBot,trackNose} from '../../packages/sim/combat-bot.mjs';

const ID='ch1-chrysalis';
let run=null,bot=null,mover=null;
const view=h=>{
  if(!h.region||!run)return null;
  const p=h.pilotOf(),cutter=findMissionEntities(h.region,run,'customs-cutter')[0];
  return {node:run.node,stage:run.stage,detected:!!p?.account.missionCargo?.detected,pilot:p&&{x:Math.round(p.x),z:Math.round(p.z),speed:Math.round(p.speed)},
    cutter:cutter&&{x:Math.round(cutter.x),z:Math.round(cutter.z),speed:Math.round(cutter.speed),pursuing:!!cutter.missionPursuit?.active,status:cutter.status}};
};
await serveStaging({
  view,
  commands:{
    stage(cmd,h){
      const definition=missionDefinitions.find(item=>item.id===ID),state=h.region.missionGraph,pilot=h.pilotOf();
      prepare(h.region,definition,pilot);
      h.place(pilot,definition.contact.systemId,[0,0,0],{portId:definition.contact.portId});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:ID,offerRevision:state.worldRevision},missionDefinitions))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);
      for(let guard=0;guard<8&&run.node!=='home';guard++){
        const node=run.definitionSnapshot.nodes[run.node],scene=sceneOf(run.definitionSnapshot,run.node);
        if(node.objective.type==='dock'){h.place(pilot,node.objective.systemId,[0,0,0],{portId:node.objective.portId});advanceMissionSystem(h.region,.5,missionDefinitions);continue;}
        if(node.objective.type==='travel'){h.place(pilot,node.objective.systemId,node.objective.position);advanceMissionSystem(h.region,.5,missionDefinitions);continue;}
        if(scene?.kind==='landing')h.place(pilot,scene.systemId,[0,0,0],{portId:scene.portId});
        const choice=node.choices?.[0];
        if(!choice||!missionOrder(h.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:choice.id},missionDefinitions))throw Error('choose refused at '+run.node+': '+state.notice);
      }
      if(run.node!=='home')throw Error('did not reach home: '+run.node);
      h.place(pilot,'epsilon',[0,40,3300],{yaw:Math.PI,speed:0});
      return run.node;
    },
    fly(cmd,h){
      bot=createBot();mover?.stop();
      const station=h.region.get('epsilon').sites.find(site=>site.id==='station');
      mover=startServerBot(h,(pilot,world,dt)=>{
        const wide=cmd.offset&&pilot.z>1000;// a wide route runs past the cutter's lane at speed, then turns in for the berth
        const goal=wide?{x:cmd.offset,y:40,z:900}:{x:station.x,y:station.y,z:station.z};
        trackNose(pilot,goal,dt);// the sim test pilot's steering (orientation is set directly), full thrust
        return {thrust:1,brake:false};
      });
      return 'flying';
    },
    stop(){mover?.stop();return 'stopped';},
    report(){return 'report';},
  },
});
