// Staging host for playtest-log-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Stages the real ch1-mind-war mission to its 'depart' node for the joined pilot through the real mission orders; commands:
// stage, undock, fly (a server-side pilot follows the objective marker), abandon (the real abandon order), report.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {sceneOf} from '../../packages/sim/mission-offers.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {setInput} from '../../packages/sim/flight.mjs';
import {createBot,botAlive} from '../../packages/sim/combat-bot.mjs';
import {missionNavigationObjective} from '../../apps/client/mission-navigation.mjs';

const ID='ch1-mind-war';
let run=null,bot=null,mover=null;
await serveStaging({
  view:h=>h.region&&run?{node:run.node,stage:run.stage}:null,
  commands:{
    stage(cmd,h){
      const definition=missionDefinitions.find(item=>item.id===ID),state=h.region.missionGraph,pilot=h.pilotOf();
      prepare(h.region,definition,pilot);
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
      return run.node;
    },
    undock(cmd,h){
      const pilot=h.pilotOf(),world=h.worldOf(pilot);let seq=2e7;
      pilot.seq=Math.max(pilot.seq??0,seq);setInput(world,pilot.id,{seq:++seq,interact:true});
      setTimeout(()=>setInput(world,pilot.id,{seq:++seq,interact:false}),400);return 'tapped';
    },
    fly(cmd,h){
      bot=createBot();mover?.stop();
      mover=startServerBot(h,(pilot,world,dt)=>{
        const active=missionSystemView(h.region,pilot,missionDefinitions,{run,raw:true}).active,target=active&&missionNavigationObjective(active);
        const ward=target?.entityId&&world.traffic.find(ship=>ship.id===target.entityId&&botAlive(ship));
        const goal=ward?{x:ward.x,y:ward.y+80,z:ward.z-300}:null;
        const hostiles=world.traffic.filter(ship=>ship.missionHostile&&botAlive(ship)&&Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<2500);
        return bot.step(pilot,{hostiles,goal,hold:450,dt});
      });
      return 'flying';
    },
    abandon(cmd,h){
      mover?.stop();
      if(!missionOrder(h.region,h.pilotOf(),{action:'abandon',runId:run.id,runRevision:run.revision},missionDefinitions))throw Error('abandon refused: '+h.region.missionGraph.notice);
      return run.stage;
    },
    report(){return 'report';},
  },
});
