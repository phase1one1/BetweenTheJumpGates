// Staging host for fx-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Accepts a real one-off mission (built in this file from the engine's own effects) through the real mission order; the pilot hovers in
// Ventari. Scenarios: vortex (two ships arrive through their own jump point), jumpout (a ship flies a route and leaves through its own),
// shatter (a Vorlon planet-killer arrives through its own jump point and shatters Ventari). Each starts 7 s after `stage` returns.
// Commands: stage {scenario}, look {at,toward}, pin {ship,at,yaw,pitch,roll} (holds a ship in place), age {seconds} (holds a strike at that age;
// without `seconds` it runs on), end (closes the strike, so that only the lasting debris field is left), report.
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

let run=null,kind=null,held=null;
const pins=new Map();
const alive=(h,group)=>run?.groups[group]?findMissionEntities(h.region,run,group):[];
const SYSTEM='kar_desh_belt';
const ship=(group,position,hullId,name,extra={})=>({type:'spawn',group,systemId:SYSTEM,position,ships:[{hullId,name,role:'set-piece',...extra}],hostile:false});
const scenarios={
  vortex:()=>[{...ship('pair',[0,10,300],'starfury','Arriving courier'),ships:[{hullId:'starfury',name:'Courier A',role:'ward'},{hullId:'starfury',name:'Courier B',role:'ward'}],arrival:'vortex'}],
  jumpout:()=>[{...ship('leaver',[-200,10,300],'starfury','Departing courier'),ships:[{hullId:'starfury',name:'Departing courier',role:'ward'}],route:{destination:[150,20,420],speed:60,independent:true,jumpOut:true}}],
  // `at`, `faces` (the point its bow is on) and `charge` place it as 4.1 does; without them it comes by its own jump point.
  shatter:({at,faces,charge=6})=>[{...ship('pk',at??[1500,300,3300],'vorlon-planet-killer','Vorlon planet-killer',{invulnerable:true}),...(faces?{faces}:{arrival:'vortex'})},
    {type:'bodyStrike',systemId:SYSTEM,kind:'shatter',by:'pk',chargeSeconds:charge,flag:'canon.karDeshDestroyed'}],
  // The ship that will destroy the planet beside a transport, with nothing fired yet: for its passage across the sun.
  eclipse:()=>[{...ship('pk',[1723,872,-3049],'vorlon-planet-killer','Vorlon planet-killer',{invulnerable:true})},ship('escorted',[7520,723,5743],'cargo','Night Scale',{invulnerable:true})],
  // The same ship through its own jump point, in and out again (body-strike-edge.mjs, group jump).
  jump:()=>[{...ship('pk',[1723,872,-3049],'vorlon-planet-killer','Vorlon planet-killer',{invulnerable:true}),faces:[-1852,2182,-1456],roll:1.56,arrival:'vortex'}],
  bombard:()=>[{...ship('pk',[1500,300,3300],'vorlon-planet-killer','Vorlon planet-killer',{invulnerable:true}),arrival:'vortex'},
    {type:'bodyStrike',systemId:SYSTEM,kind:'bombard',by:'pk',chargeSeconds:4}],
};
const events={jump:[{id:'leave',after:26,trigger:{kind:'elapsed'},effects:[{type:'jumpOut',group:'pk'}]}]}; // by scenario
const mission=(id,enter,timed)=>({id,version:1,brief:testBrief,kind:'campaign',title:'Fx check '+id,contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A staged check.',stakes:'None.',requirements:{},start:'hold',rewards:{credits:1},
  nodes:{hold:{title:'Hold',text:'Wait.',objective:{type:'wait',seconds:7},enter:[],onSuccess:'show',onFailure:'failure',timeout:60},
    show:{title:'Show',text:'Watch.',objective:{type:'wait',seconds:600},enter,...(timed&&{events:timed}),onSuccess:'success',onFailure:'failure',timeout:900}}});
const hold=h=>{
  if(!h.region||!run)return;
  for(const [group,pose] of pins)for(const item of alive(h,group)){delete item.missionVortex;delete item.inTransit;Object.assign(item,pose,{vx:0,vy:0,vz:0,speed:0});}
  if(held!==null)for(const strike of run.bodyStrikes??[])strike.at=(h.region.missionGraph.clock??0)-held;
};
await serveStaging({
  view:h=>{
    if(!h.region||!run)return null;
    const groups=Object.keys(run.groups),ships=groups.flatMap(g=>findMissionEntities(h.region,run,g));
    return {node:run.node,stage:run.stage,strikes:run.bodyStrikes?.length??0,flag:h.region.missionGraph.flags['canon.karDeshDestroyed']??null,
      ships:ships.map(s=>({id:s.id,hull:s.hullId,x:Math.round(s.x),z:Math.round(s.z),vortex:s.missionVortex?.kind??null,age:s.missionVortex?Math.round(s.missionVortex.age*10)/10:null,gone:!!s.destroyed,departed:!!s.missionDeparted}))};
  },
  commands:{
    stage(cmd,h){
      kind=cmd.scenario;const pilot=h.pilotOf(),definition=mission('fx-'+kind,scenarios[kind](cmd),events[kind]),definitions=[...missionDefinitions,definition],state=h.region.missionGraph;
      // A second scenario on one host: the first run and its ships go, and the planet is whole again.
      if(run){
        const ids=new Set(Object.values(run.groups).flatMap(group=>group.ids));
        for(const world of h.region.values())world.traffic=world.traffic.filter(item=>!ids.has(item.id));
        state.runs=state.runs.filter(item=>item!==run);delete state.flags['canon.karDeshDestroyed'];run=null;
      }
      h.place(pilot,'epsilon',[0,0,0],{portId:'station'});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:definition.id,offerRevision:state.worldRevision},definitions))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);
      const planetView=kind==='shatter'||kind==='bombard';pins.clear();held=null;clearInterval(globalThis.fxHold);globalThis.fxHold=setInterval(()=>hold(h),8);h.place(pilot,SYSTEM,[0,0,0],{yaw:planetView?-0.3:0});Object.assign(pilot,{pitch:planetView?-.12:0,hull:99999,maxHull:99999});
      return 'staged '+kind;
    },
    // look {at:[x,y,z], toward:[x,y,z]}: hover the pilot at `at`, nose on `toward` (body-strike-edge.mjs views of the debris field).
    look(cmd,h){
      const pilot=h.pilotOf(),[x,y,z]=cmd.at,[tx,ty,tz]=cmd.toward,dx=tx-x,dy=ty-y,dz=tz-z;
      h.place(pilot,SYSTEM,[x,y,z],{yaw:Math.atan2(dx,dz)});Object.assign(pilot,{pitch:Math.atan2(dy,Math.hypot(dx,dz)),hull:99999,maxHull:99999});
      return 'look';
    },
    pin(cmd,h){
      const [x,y,z]=cmd.at;pins.set(cmd.ship??'pk',{x,y,z,yaw:cmd.yaw??0,pitch:cmd.pitch??0,roll:cmd.roll??0});hold(h);return 'pinned';
    },
    age(cmd){held=cmd.seconds??null;return 'age '+held;},
    end(){held=null;for(const strike of run.bodyStrikes??[])strike.at=-1e4;return 'ended';},
    report(){return 'report';},
  },
});
