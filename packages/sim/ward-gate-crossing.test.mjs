// Gate crossings with wards (owner 2026-11-29: "when I jump we go through together"), on a real generated convoy contract and the real tick
// (advanceMissionSystem + tickRegion, the server's own order): the ward holds at the gate until a pilot's jump commits, both run into the
// vortex together, and the ward comes out beside the pilot.
import {repinPoint} from './gate-repin.mjs';
import {gatePoint as frameOf} from './gate-frame.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {locate,requestJump,regionalState,tickRegion} from './regional.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {findMissionEntities,wardGateHop} from './mission-scenarios.mjs';
import {landWard,place,newRegion,prepare} from './mission-autoplay-support.mjs';
import {gateStop,gateArrival,gatePoint} from './mission-routes.mjs';
import {gateChargeSweep} from './jump-timing.mjs';
import {wardGateActivity,startWardGateRun} from './ward-gate.mjs';

test('a disabled or crippled outbound ship releases the aperture for the next escort',()=>{
  const ship={hull:30,x:0,y:0,z:0},world={traffic:[ship]};
  startWardGateRun(ship);
  assert.ok(wardGateActivity(world));
  ship.disabled=true;
  assert.equal(wardGateActivity(world),undefined);
  ship.disabled=false;ship.crippled=true;
  assert.equal(wardGateActivity(world),undefined);
  world.traffic.push({...ship,crippled:false});
  assert.ok(wardGateActivity(world));
});

const DT=1/30;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const board=generateMissionContracts('contracts-test',2260,0,{flags:{}});
const all=[...missionDefinitions,...board];

function fixture({jumps=1,coop=false}={}){
  const def=board.find(entry=>entry.contract.variant==='convoy'&&entry.contract.jumps===jumps&&!entry.contract.navalQualification&&entry.nodes.leg0.enter[0].ships.length===1);
  const region=newRegion(),home=region.get(def.contact.systemId);
  for(const id of coop?['ace','bob']:['ace']){
    addPilot(home,id,id);const pilot=home.pilots.get(id);pilot.legalId='seat:'+id;pilot.account.credits=1000;
  }
  const ace=home.pilots.get('ace'),bob=home.pilots.get('bob');
  advanceMissionSystem(region,0,all);
  place(region,ace,def.contact.systemId,{portId:def.contact.portId});
  assert.ok(missionOrder(region,ace,{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},all),region.missionGraph.notice);
  const run=()=>region.missionGraph.runs.at(-1);
  // Contracts take no 'join' order (help-and-track instead): a wingmate is a member row, as the server writes it.
  if(coop)run().members.push({id:'seat:bob',name:'bob',paid:false,rank:0,level:0,consents:[]});
  const [from,to]=def.contract.route,ward=()=>findMissionEntities(region,run(),'relief')[0];
  const stop=gateStop(from),gate=gatePoint(from);
  findMissionEntities(region,run(),'relief').forEach((ship,i)=>Object.assign(ship,{x:stop[0]+i*90,y:stop[1],z:stop[2]}));
  const step=(seconds=DT)=>{for(let t=0;t<seconds-1e-9;t+=DT){advanceMissionSystem(region,DT,all);tickRegion(region,DT);}};
  const nearGate=pilot=>place(region,pilot,from,{position:[gate[0]+40,gate[1],gate[2]-700]});
  return {def,region,run,from,to,ward,step,stop,gate,ace,bob,nearGate};
}

test('the engine derives the hop: every convoy leg before a transit is a gate hop, the last leg is not, with no marker in the definition',()=>{
  for(const def of board.filter(entry=>entry.contract.variant==='convoy')){
    const route=def.contract.route;
    route.forEach((_,i)=>{
      const item=def.nodes['leg'+i].objective;
      assert.equal(JSON.stringify(item).includes('awaitJump'),false);
      assert.equal(wardGateHop(def,'leg'+i,item),i<route.length-1?route[i+1]:null,def.id+' leg'+i);
    });
  }
});

test('the survival minimum cannot pull a second operational ship through the gate',()=>{
  const c=fixture(),first=c.ward(),group=c.run().groups.relief;
  const second={...structuredClone(first),id:first.id+'-second',x:first.x+90};
  c.region.get(c.from).traffic.push(second);
  group.ids.push(second.id);
  first.missionGateDone=true;
  c.step();
  assert.equal(c.run().node,'leg0');
  assert.ok(c.region.get(c.from).traffic.includes(second));
  second.missionGateDone=true;
  c.step();
  assert.equal(c.run().node,'leg1');
  for(const ship of [first,second])assert.ok(c.region.get(c.to).traffic.includes(ship));
});

test('the ward holds at the gate, takes the vortex when the pilot jump commits, and comes out beside the pilot',()=>{
  const c=fixture();
  c.nearGate(c.ace);
  c.step(20);
  assert.equal(c.run().node,'leg0','a pilot near the gate who has not jumped does not take the ward through');
  assert.equal(c.ward().missionGateRun??null,null);
  assert.ok(dist(c.ward(),{x:c.stop[0],y:c.stop[1],z:c.stop[2]})<60,'the ward holds at the gate stop');
  assert.ok(locate(c.region,'ace')===c.region.get(c.from));
  requestJump(locate(c.region,'ace'),'ace',{destination:c.to});
  let commit=null,wardStart=null,activity=null;
  for(let n=0;n<30*60&&c.run().node==='leg0';n++){
    c.step();
    const pilot=locate(c.region,'ace').pilots.get('ace');
    if(commit===null&&pilot?.jump){commit=n;assert.equal(c.run().node,'leg0');}
    if(wardStart===null&&c.ward().missionGateRun){wardStart=n;assert.ok(commit!==null&&n-commit<=2,'the ward starts with the pilot jump');}
    if(c.ward().missionGateRun&&c.ward().missionGateRun.elapsed>gateChargeSweep+.5&&!activity)activity=regionalState(c.region,'ace').gateActivity;
  }
  assert.ok(commit!==null&&wardStart!==null,'the jump committed and the ward started its run');
  assert.equal(activity?.direction,'departing','the vortex is published while the ward runs');
  assert.equal(c.run().node,'leg1');
  assert.equal(c.run().stage,'active');
  assert.equal(c.run().groups.relief.systemId,c.to,'the ward went through');
  const pilotWorld=locate(c.region,'ace'),pilot=pilotWorld.pilots.get('ace');
  assert.equal(pilotWorld,c.region.get(c.to),'the pilot went through too');
  assert.ok(dist(c.ward(),pilot)<350,'the ward comes out beside the pilot, measured '+dist(c.ward(),pilot).toFixed(0)+' m');
  assert.ok(c.ward().missionGateArrive||dist(c.ward(),{x:gatePoint(c.to)[0],y:gatePoint(c.to)[1],z:gatePoint(c.to)[2]})<1200,'it emerges at the gate mouth');
  c.step(10);
  assert.equal(c.run().node,'leg1','the second leg carries on');
  assert.ok(c.ward().missionJoined,'the ward flies on with the pilot');
});

test('a jump that is withdrawn before the vortex sends the ward back to holding',()=>{
  const c=fixture();
  c.nearGate(c.ace);
  requestJump(locate(c.region,'ace'),'ace',{destination:c.to});
  for(let n=0;n<30*60&&!c.ward().missionGateRun;n++)c.step();
  assert.ok(c.ward().missionGateRun,'the ward started');
  locate(c.region,'ace').pilots.get('ace').jump=null;// clearance withdrawn: the pilot stays
  c.step(.2);
  assert.equal(c.ward().missionGateRun??null,null);
  c.step(10);
  assert.equal(c.run().node,'leg0');
  assert.equal(c.run().groups.relief.systemId,c.from);
  assert.ok(dist(c.ward(),{x:c.stop[0],y:c.stop[1],z:c.stop[2]})<250,'holding at the gate again');
});

test('co-op: any wing pilot whose jump commits takes the ward; a pilot who leaves does not stop it',()=>{
  const c=fixture({coop:true});
  place(c.region,c.ace,c.from,{position:[c.stop[0]+2000,c.stop[1],c.stop[2]]});// the other wingmate stays flying near the ward
  c.nearGate(c.bob);
  requestJump(locate(c.region,'bob'),'bob',{destination:c.to});
  for(let n=0;n<30*60&&c.run().node==='leg0'&&!c.ward().missionGateRun;n++)c.step();
  assert.ok(c.ward().missionGateRun,'bob jumping takes the ward');
  assert.equal(c.ward().missionGateRun.pilot,'bob');
  // bob logs out in the middle of the run: the vortex run still completes, and the ward comes out at the gate (nobody to land beside)
  locate(c.region,'bob').pilots.delete('bob');
  for(let n=0;n<30*10&&c.run().node==='leg0';n++)c.step();
  assert.equal(c.run().node,'leg1');
  assert.equal(c.run().groups.relief.systemId,c.to);
  const arrival=gateArrival(c.to);
  assert.ok(dist(c.ward(),{x:arrival[0],y:arrival[1],z:arrival[2]})<400,'it appears at the authored arrival point');
  assert.ok(!c.ward().missionGateArrive);
});

test('the ward waits for the jump on every hop of a long route',()=>{
  const c=fixture({jumps:2});
  c.nearGate(c.ace);
  c.step(10);
  assert.equal(c.run().node,'leg0');
  assert.equal(wardGateHop(c.run().definitionSnapshot,'leg0',c.run().definitionSnapshot.nodes.leg0.objective),c.def.contract.route[1]);
});

test('an old run (saved before this change: its ward has none of the new fields) holds at its stop and crosses on the jump, saved mid-run state is plain data',()=>{
  const old=fixture();
  assert.equal(old.ward().missionGateRun,undefined);assert.equal(old.ward().missionGateDone,undefined);
  old.nearGate(old.ace);old.step(5);
  assert.equal(old.run().node,'leg0');
  requestJump(locate(old.region,'ace'),'ace',{destination:old.to});
  for(let n=0;n<30*90&&!old.ward().missionGateRun;n++)old.step();
  const saved=JSON.parse(JSON.stringify(old.ward().missionGateRun));
  assert.deepEqual(Object.keys(saved).sort(),['elapsed','from','pilot']);
  for(let n=0;n<30*90&&old.run().node==='leg0';n++)old.step();
  assert.equal(old.run().node,'leg1');
});

test('chapter 1 "Mind War" (authored story mission, unchanged): the ferry holds at the lane, goes through the vortex with the pilot and emerges beside it',()=>{
  const def=missionDefinitions.find(entry=>entry.id==='ch1-mind-war');
  const region=newRegion(),home=region.get('new_harbor');
  addPilot(home,'ace','Ace');const ace=home.pilots.get('ace');ace.legalId='seat:ace';ace.account.credits=1000;
  prepare(region,def,ace);
  place(region,ace,def.contact.systemId,{portId:def.contact.portId});
  assert.ok(missionOrder(region,ace,{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},all),region.missionGraph.notice);
  const run=()=>region.missionGraph.runs.at(-1);
  for(let n=0;n<4&&run().node!=='depart';n++){
    const node=run().definitionSnapshot.nodes[run().node];
    assert.ok(missionOrder(region,ace,{action:'choose',choiceId:node.choices[0].id,runId:run().id,runRevision:run().revision},all),region.missionGraph.notice);
  }
  assert.equal(run().node,'depart');
  const ward=()=>findMissionEntities(region,run(),'quiet-ash')[0],gate=gatePoint('new_harbor');
  for(const raider of findMissionEntities(region,run(),'lane-raiders')){raider.hull=0;raider.destroyed=true;}
  {landWard(ward(),repinPoint('new_harbor',[0,80,2700]));}// the authored stop, in the turned gate's frame, with the lane beacon behind it
  {const at=frameOf(region.get('new_harbor').gate,40,0,-700);place(region,ace,'new_harbor',{position:[at.x,at.y,at.z]});}
  const step=()=>{advanceMissionSystem(region,DT,all);tickRegion(region,DT);};
  // The ferry flies to its gate stop under its hull's real acceleration and turn limits (NPC flight performance, 2026-11-29): give it a minute.
  for(let n=0;n<30*60&&!ward().missionAtGate;n++)step();
  assert.ok(ward().missionAtGate,'the ferry reaches its gate stop');
  assert.equal(run().node,'depart','the ferry holds at the lane until the pilot jumps');
  requestJump(locate(region,'ace'),'ace',{destination:'wayfarer'});
  for(let n=0;n<30*90&&run().node==='depart';n++)step();
  assert.equal(run().node,'crossing');
  assert.equal(run().groups['quiet-ash'].systemId,'wayfarer');
  const pilot=locate(region,'ace').pilots.get('ace');
  assert.equal(locate(region,'ace'),region.get('wayfarer'));
  assert.ok(dist(ward(),pilot)<350,'beside the pilot, measured '+dist(ward(),pilot).toFixed(0)+' m');
});

// Owner 2026-12-03: "the freighter just sat here after jumping to New Harbor, then the mission failed". On a gate-hop leg the objective is in
// the pilot's own system, so the HUD's jump defaulted to the way back. The projection now names the system the ward is bound for (jumpTo),
// the navigation objective carries it, and the HUD sets its jump there (main.js).
test('every gate-hop leg of a two-jump escort tells the HUD where to jump next; the last leg does not',()=>{
  const c=fixture({jumps:2}),route=c.def.contract.route;
  const view=()=>missionSystemView(c.region,locate(c.region,'ace').pilots.get('ace'),all).active;
  c.nearGate(c.ace);c.step(2);
  assert.equal(view().systemId,route[0]);
  assert.equal(view().jumpTo,route[1],'leg 0 jumps on to the first stop');
  assert.equal(missionNavigationObjective(view()).jumpTo,route[1]);
  requestJump(locate(c.region,'ace'),'ace',{destination:route[1]});
  for(let n=0;n<30*90&&c.run().node==='leg0';n++)c.step();
  assert.equal(c.run().node,'leg1');
  c.step(2);
  assert.equal(view().systemId,route[1],'the second leg is in the system the pilot just reached');
  assert.equal(view().jumpTo,route[2],'and its jump goes on, not back');
  assert.equal(missionNavigationObjective(view()).jumpTo,route[2]);
  const last=c.run().definitionSnapshot.nodes.leg2;
  assert.equal(wardGateHop(c.run().definitionSnapshot,'leg2',last.objective),null,'the last leg ends at the destination, with no jump');
});
