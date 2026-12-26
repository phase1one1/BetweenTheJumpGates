// Staging host for ch5-fall-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Plays 5.4 (content/missions/ch5-fall.mjs) through its real orders in the pilot's own room, entering at a chosen step: the accepted run's own
// copy of the definition leads there from the first scene. Commands: stage {flags, path, account}, choose {id}, stand {at, toward}, wing {on}, report.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-entities.mjs';
import {park} from '../../packages/sim/chapter5-fixture.mjs';

const run=h=>h.region?.missionGraph?.runs.findLast(row=>row.definitionId==='ch5-fall'),PLACE=[-200,-10,-110];
let bot=null;
await serveStaging({
  view:h=>{
    const active=run(h),me=h.region&&h.pilotOf();if(!active)return {ready:!!h.region};
    return {node:active.node,stage:active.stage,at:me&&[me.x,me.y,me.z].map(Math.round),docked:me?.docked,events:Object.keys(active.eventTimes??{}).map(key=>key.split(':').at(-1)),
      ships:Object.fromEntries(Object.keys(active.groups).map(group=>[group,findMissionEntities(h.region,active,group).map(ship=>[ship.x,ship.y,ship.z].map(Math.round))]))};
  },
  commands:{
    stage(cmd,h){
      const pilot=h.pilotOf(),state=h.region.missionGraph,definition=missionDefinitions.find(row=>row.id==='ch5-fall');
      for(const old of state.runs)if(old.definitionId==='ch5-fall'&&old.stage==='active')old.stage='abandoned';
      state.year=2262;Object.assign(state.flags,cmd.flags??{});Object.assign(pilot.account,cmd.account??{});
      for(const id of definition.requirements.resolved)for(const list of [state.resolved,state.completed])if(!list.includes(id))list.push(id);
      (((pilot.account.consequences??={}).access??={}).epsilon??=[]).push('blue');
      h.place(pilot,'epsilon',[0,0,-110],{portId:'station'});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:'ch5-fall',offerRevision:state.worldRevision},missionDefinitions))throw Error('accept refused: '+state.notice);
      const {nodes}=run(h).definitionSnapshot;
      nodes.muster.choices[0].next=cmd.path[0];
      cmd.path.slice(1).forEach((next,index)=>{const node=nodes[cmd.path[index]];if(node.choices)node.choices[0].next=next;else node.onSuccess=next;});
      return this.choose({id:nodes.muster.choices[0].id},h);
    },
    choose(cmd,h){
      const active=run(h);
      if(!missionOrder(h.region,h.pilotOf(),{action:'choose',runId:active.id,runRevision:active.revision,choiceId:cmd.id},missionDefinitions))throw Error('choice refused: '+h.region.missionGraph.notice);
      return 'chose '+cmd.id;
    },
    stand(cmd,h){
      const [x,y,z]=cmd.at,[tx,ty,tz]=cmd.toward,dx=tx-x,dy=ty-y,dz=tz-z;
      h.place(h.pilotOf(),cmd.system,[x,y,z],{yaw:Math.atan2(dx,dz)});Object.assign(h.pilotOf(),{pitch:Math.atan2(dy,Math.hypot(dx,dz)),vx:0,vy:0,vz:0,speed:0});
      return 'standing';
    },
    dock(cmd,h){h.place(h.pilotOf(),'epsilon',[0,0,-110],{portId:'station'});return 'docked';},
    // The farewell, flown with the real controls: a place beside and a little behind the White Star.
    wing(cmd,h){
      bot?.stop();bot=null;if(!cmd.on)return 'off';
      bot=startServerBot(h,pilot=>{
        // The standoff: whatever marker the step shows.
        if(cmd.follow==='marker'){const goal=missionSystemView(h.region,pilot,missionDefinitions).active?.position;return goal?park(pilot,{x:goal[0],y:goal[1],z:goal[2]}):{brake:true};}
        const [ship]=findMissionEntities(h.region,run(h),'whitestar');if(!ship||ship.missionDeparted)return {brake:true};
        return park(pilot,{x:ship.x+PLACE[0],y:ship.y+PLACE[1],z:ship.z+PLACE[2]},ship.speed||0);
      });
      return 'on';
    },
    report(){return 'report';},
  },
});
