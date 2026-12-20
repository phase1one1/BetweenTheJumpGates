// Scene-scoped mission ships (owner 2026-11-29): a spawned group is released when the run has left the node that spawned it and no node
// reachable from the current node names the group. Real content (2.3 "The Long, Twilight Struggle"), the real tick (advanceMissionSystem + tickRegion).
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {tickRegion} from './regional.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {findMissionEntities,neededGroupText} from './mission-scenarios.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {place,newRegion,prepare} from './mission-autoplay-support.mjs';
import {withdrawalGateActivity} from './gate-withdrawal.mjs';

const DT=1/30;
const all=[...missionDefinitions,...generateMissionContracts('scene-scoped',2260,0,{flags:{}})];
const twilight=missionDefinitions.find(entry=>entry.id==='ch2-twilight');

function fixture(choiceId){
  const region=newRegion(),home=region.get(twilight.contact.systemId);
  addPilot(home,'ace','Ace');const ace=home.pilots.get('ace');ace.legalId='seat:ace';ace.account.credits=100000;
  prepare(region,twilight,ace);
  const offer=twilight.contact;place(region,ace,offer.systemId,{portId:offer.portId});
  assert.ok(missionOrder(region,ace,{action:'accept',missionId:twilight.id,offerRevision:region.missionGraph.worldRevision},all),region.missionGraph.notice);
  const run=()=>region.missionGraph.runs.at(-1);
  const step=(seconds=DT)=>{for(let t=0;t<seconds-1e-9;t+=DT){advanceMissionSystem(region,DT,all);tickRegion(region,DT);}};
  // Load the crates through the real choice (the loading scene), then jump to the fork scene as a finished earlier leg would.
  const loader=Object.keys(twilight.nodes).find(id=>twilight.nodes[id].choices?.some(entry=>entry.id==='load'));
  run().node=loader;run().history.push({node:loader,at:0});
  assert.ok(missionOrder(region,ace,{action:'choose',runId:run().id,runRevision:run().revision,choiceId:'load'},all),region.missionGraph.notice);
  run().node='surrender';run().history.push({node:'surrender',at:0});
  place(region,ace,'narn',{position:[0,0,-3000]});
  assert.ok(missionOrder(region,ace,{action:'choose',runId:run().id,runRevision:run().revision,choiceId},all),region.missionGraph.notice);
  return {region,run,step,ace};
}

test('reachability: the customs group is named by its own node and by no node after the clinic',()=>{
  assert.ok(neededGroupText(twilight,'declared').includes('"duty-post"'));
  assert.ok(neededGroupText(twilight,'run').includes('"customs"'));
  assert.equal(neededGroupText(twilight,'clinic').includes('"duty-post"'),false);
  assert.equal(neededGroupText(twilight,'clinic').includes('"customs"'),false);
  assert.equal(neededGroupText(twilight,'homeward').includes('"customs"'),false);
});

for(const [choice,node,group] of [['declare','declared','duty-post'],['run','run','customs']]){
  test('2.3 '+node+': the customs ship stays while the node needs it, then is released and leaves through the gate',()=>{
    const c=fixture(choice);
    assert.equal(c.run().node,node);
    c.step(5);
    let ship=findMissionEntities(c.region,c.run(),group)[0];
    assert.ok(ship,'customs ship spawned');
    assert.equal(!!ship.missionRetiring,false,'held while its node is current');
    // The run moves on to the clinic scene (as the delivery would): the next tick releases it, with its role line.
    c.run().node='clinic';c.run().history.push({node:'clinic',at:1});
    c.step(DT*2);
    ship=findMissionEntities(c.region,c.run(),group)[0];
    assert.equal(ship.missionRetiring,true);
    assert.equal(ship.status,'Inspection over · returning to patrol');
    assert.equal(c.run().stage,'active');
    for(let n=0;n<30*400&&findMissionEntities(c.region,c.run(),group).some(entry=>!entry.destroyed);n++)c.step();
    assert.ok(findMissionEntities(c.region,c.run(),group).every(entry=>entry.destroyed),'it reached the gate');
    c.step(15);
    assert.equal(findMissionEntities(c.region,c.run(),group).length,0,'and was pruned from the world');
  });
}

test('a group named by a later node (a convoy ward across legs) is not released mid-run',()=>{
  const def=all.find(entry=>entry.contract?.variant==='convoy'&&entry.contract.jumps>=1);
  const region=newRegion(),home=region.get(def.contact.systemId);
  addPilot(home,'ace','Ace');const ace=home.pilots.get('ace');ace.legalId='seat:ace';ace.account.credits=1000;
  advanceMissionSystem(region,0,all);
  place(region,ace,def.contact.systemId,{portId:def.contact.portId});
  assert.ok(missionOrder(region,ace,{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},all),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1);
  for(let n=0;n<90;n++){advanceMissionSystem(region,DT,all);tickRegion(region,DT);}
  const ward=findMissionEntities(region,run,'relief')[0];
  assert.ok(ward&&!ward.missionRetiring,'the ward is still under its orders');
});

// Owner request 2026-12-06: a released ship goes through the jumpgate the way a ward does (the gate charges, the vortex opens), not an instant delete.
test('a released ship crosses the gate with the vortex and counts as departed, not as a kill',()=>{
  const c=fixture('run'),group='customs';
  c.step(5);
  const ship=findMissionEntities(c.region,c.run(),group)[0],world=[...c.region.values()].find(w=>w.traffic.includes(ship));
  assert.ok(ship&&world);
  c.run().node='clinic';c.run().history.push({node:'clinic',at:1});
  c.step(DT*2);
  assert.equal(ship.missionRetiring,true);
  let ranGate=false,gateShown=false,instantDelete=false;
  for(let n=0;n<30*400&&!ship.destroyed;n++){
    c.step();
    if(ship.missionGateRun){ranGate=true;if(withdrawalGateActivity(world))gateShown=true;}
    if(ship.destroyed&&!ship.missionGateRun)instantDelete=true;
  }
  assert.ok(ship.destroyed,'it left the world');
  assert.ok(ranGate&&gateShown&&!instantDelete,'it ran the gate crossing with the vortex shown');
  assert.equal(ship.missionDeparted,true);assert.equal(ship.despawned,true);
  assert.equal(ship.killedBy??null,null,'never credited to a player');
});

test('a ship saved mid-retirement with only the old plain route still finishes through the gate',()=>{
  const c=fixture('run'),group='customs';
  c.step(5);
  const ship=findMissionEntities(c.region,c.run(),group)[0],world=[...c.region.values()].find(w=>w.traffic.includes(ship));
  Object.assign(ship,{missionHostile:false,missionRetiring:true,missionRoute:{destination:[world.gate.x,world.gate.y,world.gate.z],speed:75}});
  delete ship.missionGateRun;
  let ranGate=false;
  for(let n=0;n<30*400&&!ship.destroyed;n++){c.step();if(ship.missionGateRun)ranGate=true;}
  assert.ok(ship.destroyed&&ship.missionDeparted&&ranGate);
});
