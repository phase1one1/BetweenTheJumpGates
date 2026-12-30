// Owner report 2026-12-03: in 1.2 Mind War the ferry Quiet Ash reached the New Harbor gate and bounced off it for ever. Its authored
// destination sits inside the gate throat, and the gate lane (gate-lane.mjs) cleared it out to the holding ring while its route pulled it back.
// Real content (ch1-mind-war), real entry points (missionOrder, advanceMissionSystem, tickRegion): the ferry must settle at its stop without
// the lane ever moving it, and then cross the gate with the pilot.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion,locate,requestJump,tickRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {routePace} from './route-pace.mjs';
import {gatePoint} from './mission-routes.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';

const DT=1/30;
function fixture(mutate){
  const defs=mutate?missionDefinitions.map(def=>def.id==='ch1-mind-war'?mutate(structuredClone(def)):def):missionDefinitions;
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const harbor=region.get('new_harbor');
  addPilot(harbor,'p','Pilot');const pilot=harbor.pilots.get('p');pilot.legalId='seat-p';region.missionOnline.add('seat-p');pilot.account.credits=1000;
  {const site=harbor.sites.find(row=>row.id==='harbor');Object.assign(pilot,{docked:true,portId:'harbor',x:site.x,y:site.y,z:site.z,speed:0});}
  const state=initializeMissionSystem(region,defs);state.year=2258;state.resolved=['ch1-firing-line'];state.completed=['ch1-firing-line'];
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:'ch1-mind-war',offerRevision:state.worldRevision},defs),state.notice);
  const run=()=>state.runs.at(-1);
  for(let i=0;i<10&&run().node!=='depart';i++){
    const pick=missionSystemView(region,pilot,defs).active.actions.find(a=>a.action==='choose'&&a.enabled);
    assert.ok(pick,'a choice before depart '+run().node);
    assert.ok(missionOrder(region,pilot,{action:'choose',runId:run().id,runRevision:run().revision,choiceId:pick.choiceId},defs),state.notice);
  }
  assert.equal(run().node,'depart');
  const world=region.get('new_harbor'),ferry=()=>findMissionEntities(region,run(),'quiet-ash')[0];
  // Only the ferry's own flight is under test: the raiders are removed.
  const clearRaiders=()=>{for(const ship of world.traffic)if(ship.missionHostile){ship.destroyed=true;ship.hull=0;}world.traffic=world.traffic.filter(ship=>!ship.missionHostile);};
  const step=(seconds=DT)=>{for(let t=0;t<seconds-1e-9;t+=DT){advanceMissionSystem(region,DT,defs);clearRaiders();tickRegion(region,DT);}};
  return {region,state,run,world,pilot,ferry,step,defs};
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('Mind War: the ferry flies its route to the New Harbor gate without the gate lane ever pushing it, then crosses with the pilot',()=>{
  const c=fixture(),gate=gatePoint('new_harbor'),g={x:gate[0],y:gate[1],z:gate[2]};
  c.step(0.1);
  assert.ok(c.ferry(),'the ferry spawned');
  const start={x:c.ferry().x,y:c.ferry().y,z:c.ferry().z};
  assert.ok(dist(start,g)>1500,'it starts well short of the gate');
  // The pilot flies beside the ferry, as an escort does.
  const wing=()=>Object.assign(c.pilot,{docked:false,portId:null,x:c.ferry().x+120,y:c.ferry().y,z:c.ferry().z-250,speed:0,vx:0,vy:0,vz:0});
  let yielded=0,settled=null;
  for(let n=0;n<30*300&&settled===null;n++){
    wing();c.step();
    yielded=Math.max(yielded,c.ferry().gateYielded??0);
    if(c.ferry().missionArrived&&c.ferry().speed<2)settled=n;
  }
  assert.notEqual(settled,null,'the ferry reaches the end of its route');
  c.step(20);
  assert.equal(yielded,0,'the gate lane never had to clear the ferry');
  assert.equal(c.ferry().gateYielded??0,0);
  assert.ok(dist(c.ferry(),g)>c.world.gate.radius,'the ferry did not reach the gate structure');
  assert.ok(c.ferry().missionAtGate,'it holds at the gate');
  assert.equal(c.run().node,'depart');
  // The pilot jumps; the ferry runs into the gate with the pilot and the leg completes within the mission timeout.
  Object.assign(c.pilot,{docked:false,x:gate[0]+40,y:gate[1],z:gate[2]-700,speed:0,vx:0,vy:0,vz:0});
  requestJump(locate(c.region,'p'),'p',{destination:'wayfarer'});
  for(let n=0;n<30*90&&c.run().node==='depart';n++)c.step();
  assert.equal(c.run().node,'crossing','the ferry went through the gate');
  assert.equal(c.run().groups['quiet-ash'].systemId,'wayfarer');
});

test('a ward whose authored stop sits inside the gate throat holds there too, for a stored definition with older coordinates',()=>{
  // A running mission keeps its own definition snapshot; any destination in the lane reach must work, not only the current Mind War one.
  const c=fixture(def=>{def.nodes.depart.enter[0].route.destination=[0,80,2850];def.nodes.depart.objective.destination=[0,80,2850];return def;});
  const wing=()=>Object.assign(c.pilot,{docked:false,portId:null,x:c.ferry().x+120,y:c.ferry().y,z:c.ferry().z-250,speed:0});
  c.step(0.1);let yielded=0;
  for(let n=0;n<30*300&&!c.ferry().missionArrived;n++){wing();c.step();yielded=Math.max(yielded,c.ferry().gateYielded??0);}
  c.step(20);
  assert.ok(c.ferry().missionArrived);assert.equal(yielded,0);assert.equal(c.ferry().gateYielded??0,0);
});

test('a stop of 0 seconds is a waypoint: the ferry flies out round the lane beacon at its own speed, says so, and never waits there',()=>{
  const c=fixture();c.step(.1);
  const route=c.ferry().missionRoute,[x,y,z]=route.stop.position,beacon={x,y,z},said=new Set();
  assert.equal(route.stop.seconds,0);assert.equal(route.speed,undefined,'no authored speed: the hull flies at its own');
  let top=0,nearest=Infinity,slowest=Infinity,passed=null,seconds=0;
  for(;seconds<200&&!c.ferry().missionArrived;seconds+=DT){
    Object.assign(c.pilot,{docked:false,portId:null,x:c.ferry().x+120,y:c.ferry().y,z:c.ferry().z-250,speed:0,vx:0,vy:0,vz:0});
    c.step();for(const hail of c.run().hailEvents??[])if(hail.speaker.includes('Quiet Ash'))said.add(hail.text);
    const speed=Math.hypot(c.ferry().vx,c.ferry().vy,c.ferry().vz),gap=dist(c.ferry(),beacon);
    top=Math.max(top,speed);nearest=Math.min(nearest,gap);
    if(gap<400)slowest=Math.min(slowest,speed);
    if(passed===null&&c.ferry().missionStop?.done)passed=seconds;
  }
  assert.ok(c.ferry().missionArrived,'it reaches the gate');assert.ok(passed!==null&&passed<seconds);
  assert.ok(top>.95*routePace({},[{hullId:'cargo'}]),'it reaches its hull’s own speed, measured '+Math.round(top));
  assert.ok(nearest<200,'it goes round the beacon');assert.ok(slowest>20,'it never stands still there, slowest '+Math.round(slowest));
  const lines=[...said].join(' | ');
  assert.match(lines,/We fly out to the lane beacon first, then in to the gate/);assert.match(lines,/Beacon’s behind us/);
  assert.doesNotMatch(lines,/First we stop|That is done/);
});

test('the schema: only a waypoint may be silent, and a reroute takes a stop, in an event too',()=>{
  const real=missionDefinitions.find(def=>def.id==='ch1-mind-war');
  const check=change=>{const def=structuredClone(real);change(def.nodes.depart,def.nodes.depart.enter.find(effect=>effect.group==='quiet-ash'));validateMissionDefinitions(missionDefinitions.map(row=>row.id===def.id?def:row));};
  const stop=structuredClone(real.nodes.depart.enter.find(effect=>effect.group==='quiet-ash').route.stop),destination=stop.position;
  const reroute=more=>node=>{node.events=[...node.events??[],{id:'new-leg',after:1,trigger:{kind:'elapsed'},effects:[{type:'reroute',group:'quiet-ash',destination,stop:{...stop,...more}}]}];};
  check(()=>{});
  check(reroute({}));check(reroute({seconds:5,hail:'A short stop.'}));
  assert.throws(()=>check(reroute({seconds:5})),'a ship that waits must say why');
  assert.throws(()=>check(reroute({seconds:-1})));assert.throws(()=>check(reroute({position:[1,2]})));
  assert.throws(()=>check((node,ward)=>{ward.route.stop.seconds=10;}));
  // The gate's own run, on a route that goes on without the pilot; `pace` only with it.
  const leg=more=>node=>{reroute({})(node);Object.assign(node.events.at(-1).effects[0],more);};
  check(leg({independent:true,gateDeparture:true}));check(leg({independent:true,gateDeparture:true,pace:true}));
  for(const bad of [{gateDeparture:true},{independent:true,gateDeparture:false},{independent:true,pace:true},{independent:true,gateDeparture:true,pace:1}])assert.throws(()=>check(leg(bad)),JSON.stringify(bad));
});
