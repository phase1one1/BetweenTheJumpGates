// Staging host for geometry-flight-edge.mjs (pinned Linux Node in WSL, started by startStagingHost). The real 2.1, taken through its real
// orders to the launch step, then flown by the server-side combat bot: out past the five ships at the gate, the bait on a course that keeps
// the gate in view, the chase, the way back and the farewell. The pilot starts beside the queue, not at the berth, and its shield is kept
// up: this film shows the staging, never the difficulty.
// Commands: stage, fly, dock (the berth, for the two cards after the flight), stop, report.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {baitPoint,behindPoint,queuePoint,watchPoint} from '../../content/missions/geometry.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {counterView} from '../../packages/sim/mission-counter.mjs';
import {lureStatus} from '../../packages/sim/mission-lure.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {createBot} from '../../packages/sim/combat-bot.mjs';

const ID='ch2-geometry',MAGES=['first-mages','second-mages','third-mages','last-mages'];
let run=null,mover=null;
const point=([x,y,z])=>({x,y,z}),apart=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const alive=ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0;
const hunters=h=>['trackers','late-trackers'].flatMap(group=>findMissionEntities(h.region,run,group)).filter(alive);
const view=h=>{
  const pilot=h.pilotOf();
  if(!run||!pilot)return null;
  const mages=MAGES.flatMap(group=>findMissionEntities(h.region,run,group));
  return {node:run.node,stage:run.stage,elapsed:Math.round(run.elapsed*10)/10,count:counterView(run)?.text??null,lure:lureStatus(run),hunters:hunters(h).length,met:run.groups.trackers?.ids.length??0,
    pilot:{x:Math.round(pilot.x),y:Math.round(pilot.y),z:Math.round(pilot.z),speed:Math.round(pilot.speed??0),hull:Math.round(pilot.hull),toQueue:Math.round(apart(pilot,point(queuePoint)))},
    mages:mages.map(ship=>({name:ship.name,group:ship.missionGroup,x:Math.round(ship.x),z:Math.round(ship.z),speed:Math.round(ship.speed??0),held:!!ship.missionHold,running:!!ship.missionGateRun,gone:!!ship.missionDeparted}))};
};
await serveStaging({
  view,
  commands:{
    stage(cmd,h){
      const definition=missionDefinitions.find(item=>item.id===ID),state=h.region.missionGraph,pilot=h.pilotOf();
      prepare(h.region,definition,pilot);state.flags['ch1.ruskHidden']=true;// so the box has something to say
      h.place(pilot,'epsilon',[0,0,0],{portId:'station'});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:ID,offerRevision:state.worldRevision},missionDefinitions))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);
      if(run.node==='request'&&!missionOrder(h.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'accept'},missionDefinitions))throw Error('choice refused: '+state.notice);
      const ships=MAGES.flatMap(group=>findMissionEntities(h.region,run,group)),mid=axis=>ships.reduce((sum,ship)=>sum+ship[axis],0)/ships.length;
      const from=[mid('x')-620,mid('y')-40,mid('z')-680];
      h.place(pilot,'epsilon',from,{yaw:Math.atan2(mid('x')-from[0],mid('z')-from[2]),speed:0});
      return run.node;
    },
    fly(cmd,h){
      const bot=createBot();mover?.stop();
      mover=startServerBot(h,(pilot,world,dt)=>{
        pilot.shield=pilot.maxShield;
        const step=order=>bot.step(pilot,{dt,...order});
        if(run.stage!=='active')return null;
        if(run.node==='launch')return step({goal:point(baitPoint),hold:300});
        // The bait: circles behind the planet, never parked: the hunters lose interest in a ship that stands still.
        if(run.node==='bait'){
          const centre={x:behindPoint[0]-600,z:behindPoint[2]-300},turn=Math.atan2(pilot.x-centre.x,pilot.z-centre.z)+.9;
          return step({goal:{x:centre.x+Math.sin(turn)*700,y:behindPoint[1],z:centre.z+Math.cos(turn)*700}});
        }
        if(run.node==='chase')return step({hostiles:hunters(h)});
        if(run.node==='gather')return step({goal:point(watchPoint),hold:300});
        return step({goal:point(watchPoint),hold:700});
      });
      return 'flying';
    },
    dock(cmd,h){mover?.stop();h.place(h.pilotOf(),'epsilon',[0,0,0],{portId:'station'});return run.node;},
    stop(){mover?.stop();return 'stopped';},
    report(){return 'report';},
  },
});
