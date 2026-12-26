// SRV-8: the per-seat snapshot carries a generated favour contract only for the berth the pilot is docked at. The client reads an offer
// row only where `here` is true (venue-offers.mjs), and docking changes the offer key, so the other ports' favours stay off the wire.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {attachMissionEngine} from './mission-engine.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';

test('snapshot offers hold favour contracts only for the docked berth and stay under the full-snapshot budget',()=>{
  const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);
  addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');pilot.legalId='seat-p';Object.assign(pilot,{docked:false,portId:null});
  const engine=attachMissionEngine({region,onMessage(){}},[]);
  initializeMissionSystem(region,[]);
  const project=()=>{const snapshot={systemId:'epsilon'};engine.project(pilot,snapshot);return snapshot;};
  const flying=project();
  const favours=flying.missionSystem.offers.filter(row=>row.contract);
  assert.deepEqual(favours,[],'no favour row while undocked');
  assert.ok(Buffer.byteLength(JSON.stringify(flying))<65536,'full snapshot with real content under 64 KB');
  Object.assign(pilot,{docked:true,portId:'station'});
  const docked=project();
  const here=docked.missionSystem.offers.filter(row=>row.contract);
  assert.ok(here.length>0&&here.every(row=>row.here&&row.siteId==='station'&&row.systemId==='epsilon'),'docking re-sends the offer list with that berth\'s favour');
});

// The cost of the three fields on the wire is the delta on the full snapshot.
// A standalone JSON object would count two outer braces instead of a comma.
function checkBattleBytes(state,limit){
  const {battle,designated,designationLock,...rest}=state;
  assert.ok(battle && designated?.length && designationLock,'battle, marks and lock all present');
  const total=Buffer.byteLength(JSON.stringify(state));
  const added=total-Buffer.byteLength(JSON.stringify(rest));
  assert.ok(total<65536,'full snapshot at peak under 64 KB ('+total+' bytes)');
  assert.ok(added<limit,'battle rows under '+limit+' bytes ('+added+' bytes)');
}

// Chapter 4.3 (plan engine items 1 and 2): a fleet battle at peak keeps the full per-seat snapshot under the budget, and the battle rows are small.
test('a fleet battle at peak (about 12 hulls, marks and a lock) keeps the full snapshot under 64 KB',async()=>{
  const {rig,ships,hover}=await import('../../packages/sim/fleet-battle-fixture.mjs');
  const {MAX_SNAPSHOT_DESIGNATIONS}=await import('../../packages/sim/fleet-battle.mjs');
  const {regionalState}=await import('../../packages/sim/regional.mjs');
  const {region,p,run,driver}=rig(3);
  attachMissionRewardAdapter(region);
  const engine=attachMissionEngine({region,onMessage(){}},[]);
  for(let i=0;i<30*10;i++){const mark=ships(region,run,'hybrids')[0];hover(p,mark);driver.step([[p,{pdTarget:'traffic:'+mark.id,fire:true}]]);}
  const state=regionalState(region,p.id);
  engine.project(p,state);
  checkBattleBytes(state,200);

  // Stress the same fixture with all four marks, maximum hold times and
  // unrounded allied strength just below the failure boundary.
  engine.admit(p); // clear per-seat deltas to measure another full snapshot
  run.designations=ships(region,run,'hybrids').map(ship=>{
    ship.designatedSeconds=120;
    return {id:ship.id,systemId:'sol'};
  });
  for(const outcome of Object.values(run.groups.fleet.outcomes)){
    Object.assign(outcome,{shield:0,maxShield:0,hull:299.1234567890123,maxHull:1000});
  }
  const crowded=regionalState(region,p.id);
  engine.project(p,crowded);
  assert.equal(crowded.designated.length,MAX_SNAPSHOT_DESIGNATIONS);
  assert.ok(crowded.battle.allies<.3 && crowded.battle.allies>.299);
  checkBattleBytes(crowded,384);
});

// Chapter 5.4 (real `line` node, all groups spawned, the later drone wings in, a mark and a lock): the full per-seat snapshot stays under 64 KB.
test('the real 5.4 line at its peak (every group spawned, marks and a lock) keeps the full snapshot under 64 KB',async()=>{
  const {fallDefinition,rig5}=await import('../../packages/sim/chapter5-fixture.mjs');
  const {fallOrbit}=await import('../../content/missions/chapter5.mjs');
  const {ships,hover}=await import('../../packages/sim/fleet-battle-fixture.mjs');
  const {regionalState}=await import('../../packages/sim/regional.mjs');
  const m=fallOrbit.points.marker;
  const {region,p,run,driver}=rig5(3,fallDefinition(),{systemId:'centauri_prime',at:[m[0],m[1],m[2]-600],flags:{'ch5.conduct':'rangers','ch5.convoy':'clean'}});
  attachMissionRewardAdapter(region);
  const engine=attachMissionEngine({region,onMessage(){}},[]);
  for(let i=0;i<30*150;i++){
    const mark=['crewless','raiders','drones'].flatMap(group=>ships(region,run,group)).find(ship=>!ship.destroyed&&ship.hull>0);
    if(mark&&i>30*3){hover(p,mark);driver.step([[p,{pdTarget:'traffic:'+mark.id}]]);}else driver.step([[p,{}]]);
    if(run.stage!=='active'||run.node!=='line')break;
  }
  const state=regionalState(region,p.id);
  assert.ok(state.battle,'battle rows present');
  engine.project(p,state);
  const bytes=Buffer.byteLength(JSON.stringify(state));
  assert.ok(bytes<65536,'full snapshot at the 5.4 peak under 64 KB ('+bytes+' bytes, '+(region.get('centauri_prime').traffic.length)+' ships)');
});

test('5.5 over Centauri Prime (fleet, fighters, family ships, beams and ground hits) keeps the full snapshot under 64 KB',async()=>{
  const {overThePlanet}=await import('../../packages/sim/movements-flight-support.mjs');
  const {regionalState}=await import('../../packages/sim/regional.mjs');
  const s=overThePlanet();attachMissionRewardAdapter(s.region);
  const engine=attachMissionEngine({region:s.region,onMessage(){}},[]);let peak=0,steps=0;
  s.until(()=>!['approach','lift','landing'].includes(s.run().node),110,()=>{s.fly();if(++steps%30)return;const state=regionalState(s.region,s.pilot.id);engine.project(s.pilot,state);peak=Math.max(peak,Buffer.byteLength(JSON.stringify(state)));});
  assert.ok(s.region.missionGraph.runs.at(-1).history.some(row=>row.node==='lift'),'got to the fight');
  assert.ok(peak>20000&&peak<65536,'peak '+peak+' bytes');console.log('# 5.5 snapshot peak '+peak);
});

// The owner's host, 2026-12-25: about 145 KB a message for a pilot with a long history, most of it receipts, results and gear that had not changed.
test('two pilots with a long history: steady snapshots stay far under 64 KB, and each client still has everything',async()=>{
  const {createFlightRoom}=await import('./main.mjs');
  const {createArrivalPasses}=await import('./arrival-passes.mjs');
  const {locate}=await import('../../packages/sim/regional.mjs');
  const {accountParts,missionParts,withKept}=await import('../../packages/sim/sent-on-change.mjs');
  const {publicStorageAccount}=await import('../../packages/sim/bonded-storage-state.mjs');
  const Room=createFlightRoom(null,null,undefined,undefined,createArrivalPasses(),'long-history',undefined,undefined,{B5_PLAYTEST_LOG:'0',B5_DIAG_LOG:'0'});
  const room=Object.create(Room.prototype);let step,frame=0;
  for(const name of ['patchRate','roomId','clients','clock'])Object.defineProperty(room,name,{value:undefined,writable:true,configurable:true});
  Object.assign(room,{clients:[],onMessage(){},setFixedTimestep:run=>{step=run;},broadcast(){}});
  room.setup();
  // A client as main.js keeps its state: the last message, with the parts it left out put back.
  const join=name=>{
    const seat={sessionId:name,auth:{name,loadoutId:'meridian-courier'},kept:new Map(),send(type,state){
      if(type!=='state')return;
      this.wire=JSON.stringify(state);this.state=JSON.parse(this.wire);
      withKept(this.state.missionSystem,missionParts,this.kept);withKept(this.own=this.state.pilots.find(row=>row.id===name).account,accountParts,this.kept);
    }};
    room.clients.push(seat);room.onJoin(seat);return seat;
  };
  const live=seat=>locate(room.region,seat.sessionId).pilots.get(seat.sessionId).account;
  const long=(seat,rows=400)=>Object.assign(live(seat),{
    missionReceipts:Array.from({length:rows},(_,n)=>({runId:seat.sessionId+'-run-'+n,missionId:'contract-old-'+n,title:'Old work '+n,outcome:'success',credits:900,choices:['a','b'],policyVersion:2,worker:true})),
    missionResults:Array.from({length:20},(_,n)=>({runId:seat.sessionId+'-run-'+n,title:'Old work '+n,epilogue:'It is done. '.repeat(60)})),
    items:Array.from({length:40},(_,n)=>({id:seat.sessionId+'-item-'+n,name:'Old gear',category:'outfit',massKg:1,note:'x'.repeat(200)}))});
  const run=steps=>{for(let n=0;n<steps;n++)step({dt:1/30,tick:++frame});};
  const whole=seat=>{const shown=JSON.parse(JSON.stringify(publicStorageAccount(live(seat))));for(const part of accountParts)assert.deepEqual(seat.own[part],shown[part],seat.sessionId+' '+part);};
  const a=join('ada');long(a);run(2);
  const first=a.wire.length,offers=a.state.missionSystem.offers;
  assert.ok(first>65536,'the first snapshot carries it all: '+first);
  const b=join('bea');long(b);run(2);whole(a);whole(b);
  assert.ok(b.state.missionSystem.offers.length>0,'a second pilot gets the offers too');
  run(30);
  for(const seat of [a,b]){
    const bytes=Buffer.byteLength(seat.wire);
    assert.ok(bytes<65536/2,seat.sessionId+' steady snapshot is '+bytes+' bytes');
    for(const row of ['-run-','-item-'])assert.ok(!seat.wire.includes((seat===a?'bea':'ada')+row),'nothing of the other pilot’s history');
    whole(seat);
  }
  assert.deepEqual(a.state.missionSystem.offers.map(row=>row.id),offers.map(row=>row.id));
  live(a).missionReceipts.push({runId:'new',missionId:'contract-new',title:'New work',outcome:'success',credits:1,choices:[]});live(a).missionReceipts[0].credits=901;
  run(2);assert.ok(a.wire.includes('contract-new')&&!b.wire.includes('contract-new'));whole(a);
  // A send that fails is made good by the next snapshot.
  const send=b.send;let failed=0;b.send=function(type,state){if(type==='state'&&!failed++)throw new Error('link');return send.call(this,type,state);};
  live(b).missionReceipts.push({runId:'late',missionId:'contract-late',title:'Late work',outcome:'success',credits:1,choices:[]});
  run(6);b.send=send;assert.ok(failed>1);whole(b);assert.equal(b.own.missionReceipts.at(-1).missionId,'contract-late');
  // Gear lost while the link was down: the client that comes back must not go on showing it.
  room.onDrop(a,4000);delete live(a).items;run(2);room.onReconnect(a);run(2);
  whole(a);assert.equal(a.own.items,undefined);assert.ok(a.wire.includes('contract-old-399'),'a returning client gets the whole history');
});
