// Staging host for movements-flythrough-edge.mjs (pinned Linux Node in WSL, started by startStagingHost). 5.5 through its real orders in the pilot's
// own room, in a chapter 5 ship. Commands: yard (at Zhabar's dock, ready to lift off), sky (over Centauri Prime), landing (docks and answers the
// steps), fly {on} (the pilot's hand of the flown tests, through setInput).
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {equipPilot} from './ch45-flythrough-stage.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-entities.mjs';
import {benchmarkFit} from '../../packages/sim/mission-combat-flight.mjs';
import {createHand} from '../../packages/sim/movements-flight-support.mjs';

const ID='ch5-movements',run=h=>h.region?.missionGraph?.runs.findLast(row=>row.definitionId===ID);
const site=(h,systemId,portId)=>h.region.get(systemId).sites.find(row=>row.id===portId);
const dock=(h,systemId,portId)=>{const {x,y,z}=site(h,systemId,portId);h.place(h.pilotOf(),systemId,[x,y,z],{portId});};
const choose=(h,choiceId)=>{const active=run(h);if(!missionOrder(h.region,h.pilotOf(),{action:'choose',runId:active.id,runRevision:active.revision,choiceId},missionDefinitions))throw Error(choiceId+' refused: '+h.region.missionGraph.notice);};
const wait=(h,node)=>new Promise((done,fail)=>{const until=Date.now()+8000,look=()=>run(h).node===node?done():Date.now()>until?fail(Error('no '+node+', at '+run(h).node)):setTimeout(look,50);look();});
let bot=null;
function accept(h,flags){
  const pilot=h.pilotOf(),state=h.region.missionGraph,definition=missionDefinitions.find(row=>row.id===ID);
  for(const old of state.runs)if(old.definitionId===ID&&old.stage==='active')old.stage='abandoned';
  delete pilot.account.missionCargo;state.year=2262;Object.assign(state.flags,flags??{});
  for(const list of [state.resolved,state.completed]){for(const id of definition.requirements.resolved)if(!list.includes(id))list.push(id);if(list.includes(ID))list.splice(list.indexOf(ID),1);}
  (((pilot.account.consequences??={}).access??={}).epsilon??=[]).push('blue');
  equipPilot(pilot,benchmarkFit(5).loadout);dock(h,'epsilon','station');
  if(!missionOrder(h.region,pilot,{action:'accept',missionId:ID,offerRevision:state.worldRevision},missionDefinitions))throw Error('accept refused: '+state.notice);
}
await serveStaging({
  view:h=>{const active=run(h),me=h.region&&h.pilotOf();if(!active)return {ready:!!h.region};
    return {node:active.node,stage:active.stage,docked:me?.docked,hull:me&&me.hull/me.maxHull,at:me&&[me.x,me.y,me.z].map(Math.round),events:Object.keys(active.eventTimes??{}).map(key=>key.split(':').at(-1)),families:h.region.missionGraph.flags['ch5.families']};},
  commands:{
    async yard(cmd,h){accept(h,cmd.flags);choose(h,'go');await wait(h,'passage');dock(h,'zhabar','zhabar-port');await wait(h,'denied');choose(h,'yard');await wait(h,'yard');return 'at the dock';},
    async sky(cmd,h){
      accept(h,cmd.flags);choose(h,'go');await wait(h,'passage');const active=run(h);
      // The steps between, without their flights: the passengers go ashore at Vega and Vir's message comes aboard.
      active.node='carry';active.elapsed=0;active.eventTimes={};active.history.push({node:'carry',at:h.region.missionGraph.clock??0});active.revision++;
      dock(h,'meridian_spur','spur');await wait(h,'pod');choose(h,'inquiry');await wait(h,'approach');
      const pilot=h.pilotOf();h.place(pilot,'centauri_prime',[1700,350,2400],{yaw:Math.atan2(-2400,-400)});return 'over the planet';
    },
    answer(cmd,h){choose(h,cmd.id);return run(h).node;},
    // Look at a place from another: for the pictures.
    stand(cmd,h){const [x,y,z]=cmd.at,[tx,ty,tz]=cmd.toward,dx=tx-x,dy=ty-y,dz=tz-z,pilot=h.pilotOf();h.place(pilot,cmd.system,[x,y,z],{yaw:Math.atan2(dx,dz)});Object.assign(pilot,{pitch:Math.atan2(dy,Math.hypot(dx,dz)),vx:0,vy:0,vz:0,speed:0});return 'standing';},
    // Turns the pilot, where he is, towards a group (or where it will arrive).
    look(cmd,h){const pilot=h.pilotOf(),[ship]=findMissionEntities(h.region,run(h),cmd.group),spawn=Object.values(run(h).definitionSnapshot.nodes).flatMap(node=>[...node.enter??[],...(node.events??[]).flatMap(event=>event.effects??[])]).find(effect=>effect.type==='spawn'&&effect.group===cmd.group);
      const [x,y,z]=ship?[ship.x,ship.y,ship.z]:spawn.position,dx=x-pilot.x,dy=y-pilot.y,dz=z-pilot.z;Object.assign(pilot,{yaw:Math.atan2(dx,dz),pitch:Math.atan2(dy,Math.hypot(dx,dz)),vx:0,vy:0,vz:0,speed:0});return 'looking';},
    where(cmd,h){return findMissionEntities(h.region,run(h),cmd.group).map(ship=>({at:[ship.x,ship.y,ship.z].map(Math.round),speed:Math.round(ship.speed??0),gone:!!(ship.destroyed||ship.missionDeparted)}));},
    fly(cmd,h){bot?.stop();bot=null;if(!cmd.on)return 'off';
      const hand=createHand({region:h.region,run:()=>run(h),now:()=>Date.now()/1000}),pad=site(h,'centauri_prime','centauri_prime-surface');let tick=0;
      bot=startServerBot(h,pilot=>{const order=hand(pilot)??{brake:true};tick++;
        if(run(h).node==='landing'&&Math.hypot(pad.x-pilot.x,pad.y-pilot.y,pad.z-pilot.z)<140&&pilot.speed<25)return {brake:true,interact:Math.floor(tick/8)%2===0};
        return order;});return 'on';},
    status(){return 'ok';},
  },
});
