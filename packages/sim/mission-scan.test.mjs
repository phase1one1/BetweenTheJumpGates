// Observation scans start by themselves (mission-scan.mjs), through the real entry points on real generated contracts: no key press, a
// stop says why and restarts by itself, two pilots, the optional close pass of the far-side survey, key 0, a saved mid-scan run.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {findMissionEntities,missionPilotKey} from './mission-scenarios.mjs';
import {place,newRegion} from './mission-autoplay-support.mjs';

const survey=far=>{for(let epoch=0;epoch<12;epoch++){const found=generateMissionContracts('scan-test',2258,epoch,{flags:{}}).find(def=>def.contract.variant==='observation'&&(def.contract.site?.id==='planet-far-side')===far);if(found)return found;}};
function start(definition,wing=false){
  const region=newRegion(),systemId=definition.contact.systemId,world=region.get(systemId),pilots=[];
  for(const id of wing?['lead','wing']:['lead']){addPilot(world,id,'Pilot '+id);const pilot=world.pilots.get(id);pilot.legalId='seat:'+id;pilot.account.credits=0;place(region,pilot,systemId,{portId:definition.contact.portId});pilots.push(pilot);}
  advanceMissionSystem(region,0,[definition]);
  assert.ok(missionOrder(region,pilots[0],{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},[definition]),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1);
  if(wing)assert.ok(missionOrder(region,pilots[1],{action:'helpAndTrack',runId:run.id,runRevision:run.revision},[definition]),region.missionGraph.notice);
  const contact=run.groups['unfamiliar-contact'],ship=()=>findMissionEntities(region,run,'unfamiliar-contact')[0];
  const at=(pilot,dx,speed=0)=>{const s=ship();place(region,pilot,contact.systemId,{position:[s.x+dx,s.y,s.z]});pilot.speed=speed;};
  const run1=(seconds,count=Math.ceil(seconds*2))=>{for(let i=0;i<count;i++)advanceMissionSystem(region,seconds/count,[definition]);};
  const rows=pilot=>missionSystemView(region,pilot,[definition]).active?.scans??[];
  return {region,run,pilots,ship,at,run1,rows,definition};
}

test('an ordinary survey scan starts by itself, shows a countdown, and completes with no key press',()=>{
  const g=start(survey(false));const [pilot]=g.pilots;
  g.at(pilot,2500,50);g.run1(1);
  assert.equal(g.run.scans?.['0'],undefined,'too far: nothing starts');
  g.at(pilot,1800,50);
  assert.deepEqual(g.rows(pilot).map(row=>[row.state,row.blocked]),[['near','range']],'near but not ready says why');
  g.at(pilot,900,50);g.run1(2);
  const scan=g.run.scans['0'];assert.equal(scan.actor,missionPilotKey(pilot));assert.equal(scan.interrupted,false);assert.ok(scan.elapsed>1&&scan.elapsed<5);
  const [row]=g.rows(pilot);assert.equal(row.state,'scanning');assert.equal(row.mine,true);assert.equal(row.duration,5);assert.ok(row.elapsed>1);
  g.run1(4);assert.equal(g.run.stage,'success');
});

test('speeding or leaving stops the scan with the reason, shows it for a while, and it restarts by itself',()=>{
  const g=start(survey(false));const [pilot]=g.pilots;
  g.at(pilot,900,50);g.run1(2);assert.ok(g.run.scans['0'].elapsed>1);
  const revision=g.run.revision;
  g.at(pilot,900,300);g.run1(.5,1);
  assert.equal(g.run.scans['0'].interrupted,true);assert.equal(g.run.scans['0'].reason,'speed');assert.equal(g.run.scans['0'].elapsed,0);
  assert.deepEqual(g.rows(pilot).map(row=>[row.state,row.reason]),[['stopped','speed']]);
  g.run1(3);assert.equal(g.run.scans['0'].interrupted,true,'no restart while still too fast');
  g.at(pilot,5000,50);g.run1(.5,1);g.run.scans['0'].interrupted=true;g.run.scans['0'].reason='range';
  g.at(pilot,900,50);g.run1(1);
  assert.equal(g.run.scans['0'].interrupted,false,'back in range and slow: it starts again by itself');
  assert.ok(g.run.revision-revision<=3,'a few revision bumps for the stops and starts, none per tick');
  g.run1(6);assert.equal(g.run.stage,'success');
});

test('a scan that is stopped for range names it',()=>{
  const g=start(survey(false));const [pilot]=g.pilots;
  g.at(pilot,900,50);g.run1(2);g.at(pilot,1500,50);g.run1(.5,1);
  assert.equal(g.run.scans['0'].reason,'range');
  assert.deepEqual(g.rows(pilot).map(row=>[row.state,row.reason]),[['stopped','range']]);
});

test('key 0 still starts a scan at once, and pressing it mid-scan keeps the progress',()=>{
  const g=start(survey(false));const [pilot]=g.pilots;
  g.at(pilot,900,50);
  assert.ok(missionOrder(g.region,pilot,{action:'interact',runId:g.run.id,runRevision:g.run.revision},[g.definition]),g.region.missionGraph.notice);
  assert.equal(g.run.scans['0'].interrupted,false);g.run1(2);const before=g.run.scans['0'].elapsed;
  assert.ok(missionOrder(g.region,pilot,{action:'interact',runId:g.run.id,runRevision:g.run.revision},[g.definition]));
  assert.equal(g.run.scans['0'].elapsed,before);
});

test('the far-side survey does not scan by itself while its close pass is open; key 0 does; the close pass stays reachable',()=>{
  const definition=survey(true);
  const held=start(definition),[pilot]=held.pilots;
  held.at(pilot,900,50);held.run1(3);
  assert.equal(held.run.scans?.['0'],undefined,'the standoff scan waits for a choice');
  const [row]=held.rows(pilot);assert.equal(row.state,'near');assert.equal(row.blocked,null);assert.match(row.optionalFirst,/close visual pass/);
  assert.ok(missionOrder(held.region,pilot,{action:'interact',runId:held.run.id,runRevision:held.run.revision},[definition]),held.region.missionGraph.notice);
  held.run1(6);assert.equal(held.run.stage,'success');assert.equal(held.run.history[0].optional.status,'failed');
  const pass=start(definition),[flyer]=pass.pilots;
  pass.at(flyer,900,50);pass.run1(2);
  pass.at(flyer,300,50);pass.run1(1);
  assert.equal(pass.run.optionalProgress.status,'complete');
  pass.run1(7);assert.equal(pass.run.stage,'success','once the pass is done the scan runs by itself');
  assert.equal(pass.run.history[0].optional.status,'complete');
});

test('with two pilots the nearest starts it, and when it leaves the other takes over',()=>{
  const g=start(survey(false),true);const [lead,wing]=g.pilots;
  g.at(lead,800,50);g.at(wing,300,50);g.run1(1);
  assert.equal(g.run.scans['0'].actor,missionPilotKey(wing),'the nearest pilot scans');
  g.at(wing,900,400);g.run1(.5,1);
  assert.equal(g.run.scans['0'].interrupted,true);assert.equal(g.run.scans['0'].reason,'speed');
  g.run1(2);
  assert.equal(g.run.scans['0'].actor,missionPilotKey(lead));assert.equal(g.run.scans['0'].interrupted,false);
  g.run1(6);assert.equal(g.run.stage,'success');
});

test('docking, jumping or being disabled stops the scan as leaving, and a destroyed target still fails the contract',()=>{
  const g=start(survey(false));const [pilot]=g.pilots;
  g.at(pilot,900,50);g.run1(2);pilot.disabled=true;g.run1(.5,1);
  assert.equal(g.run.scans['0'].reason,'left');pilot.disabled=false;g.run1(2);assert.equal(g.run.scans['0'].interrupted,false);
  const ship=g.ship();ship.hull=0;ship.destroyed=true;g.run1(1);assert.equal(g.run.stage,'failure');
});

test('a run saved mid-scan before this change (no reason, no stop time) loads and continues',()=>{
  const g=start(survey(false));const [pilot]=g.pilots;
  g.at(pilot,900,50);g.run1(2);
  const saved=JSON.parse(JSON.stringify(g.run.scans['0']));delete saved.reason;delete saved.stoppedAt;g.run.scans['0']=saved;
  g.run1(1);assert.ok(g.run.scans['0'].elapsed>2.5);
  g.run.scans['0']={actor:saved.actor,elapsed:0,interrupted:true};g.run.interacting=false;
  g.run1(1);assert.equal(g.run.scans['0'].interrupted,false,'an old interrupted record restarts by itself');
  assert.deepEqual(g.rows(pilot).map(row=>row.state),['scanning']);
});
