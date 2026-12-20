import assert from 'node:assert/strict';
import test from 'node:test';
import {attachRewardLedger} from '../server/reward-ledger.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {createRegion,joinRegion} from '../../packages/sim/regional.mjs';
import {createAcquisitionTracker} from './acquisition-feed.mjs';
import {createContainerOpening} from './container-opening.mjs';

function fixture({reducedMotion=false,checkpoint}={}){
  const region=createRegion();
  joinRegion(region,'pilot','Pilot','gantry-standard');
  const world=region.get('epsilon'),pilot=world.pilots.get('pilot');
  Object.assign(pilot,{docked:true,portId:'station'});
  pilot.account.credits=10_000;
  attachRewardLedger(region,Buffer.alloc(32,3),checkpoint);
  let time=1000;
  const opening=createContainerOpening({now:()=>time,reducedMotion:()=>reducedMotion});
  const begin=(id,containerId='bonded')=>{
    const sequence=pilot.account.containerSequence??0;
    opening.begin({seat:pilot.id,portId:pilot.portId,containerId,sequence,orderId:id});
    return ()=>serviceOrder(pilot,{id,action:'buyContainer',containerId,containerSequence:sequence},world);
  };
  return {pilot,opening,begin,advance:ms=>{time+=ms;}};
}

test('only the matching durable receipt opens a sealed view, with one paid and stored item before activation',()=>{
  const {pilot,opening,begin}=fixture();
  const tracker=createAcquisitionTracker();
  tracker.observe(pilot);
  const reply=begin(1);
  opening.observe(pilot,true);
  assert.equal(opening.view,undefined);
  reply();
  const {item}=pilot.account.lastContainer;
  assert.equal(pilot.account.credits,9400);
  pilot.account.credits+=650; // A pickup can arrive in the same snapshot.
  opening.observe(pilot,true);
  const view=opening.view;
  assert.equal(view.phase,'sealed');
  assert.equal(view.receipt.sequence,1);
  assert.equal(view.receipt.containerId,'bonded');
  assert.equal(opening.banner(pilot.account.receipt),'');
  assert.deepEqual(tracker.observe(pilot,false,opening.acquiredItemId).map(gain=>gain.key),['credits']);
  assert.ok(pilot.account.items.some(entry=>entry.id===item.id));
  opening.observe(pilot,true);
  assert.equal(opening.view,view);
  assert.equal(view.phase,'sealed');
  assert.equal(opening.reveal(),false);
  assert.equal(opening.activate(),true);
  assert.equal(view.phase,'opening');
  assert.equal(opening.activate(),false);
  assert.equal(opening.reveal(),true);
  assert.equal(view.phase,'result');
  assert.equal(opening.reveal(),false);
  assert.equal(pilot.account.credits,10050);
  assert.deepEqual(pilot.account.items,[item]);
  opening.finish();
  opening.observe(pilot,true);
  assert.equal(opening.view,undefined);
  assert.equal(opening.acquiredItemId,undefined);
  assert.deepEqual(tracker.observe(pilot),[]);
});

test('a prior receipt remains archived after a rejected save, a hidden purchase, or a port/seat mismatch',()=>{
  let fail=false;
  const {pilot,opening,begin}=fixture({checkpoint:()=>{if(fail)throw Error('Save failed');}});
  begin(1)();
  opening.observe(pilot,false);
  opening.observe(pilot,true);
  assert.equal(opening.view,undefined);
  assert.equal(opening.review(pilot),true);
  assert.equal(opening.view.phase,'result');
  assert.equal(opening.view.archive,true);
  assert.equal(opening.activate(),false);
  opening.finish();
  const prior=structuredClone(pilot.account.lastContainer);
  fail=true;
  begin(2,'priority')();
  opening.observe(pilot,true);
  assert.match(opening.failure.text,/No credits were charged/);
  assert.equal(opening.view,undefined);
  assert.equal(opening.pending,undefined);
  assert.deepEqual(pilot.account.lastContainer,prior);
  fail=false;
  begin(3)();
  for(const mismatch of [{...pilot,portId:'another-port'},{...pilot,id:'another-seat'}]){
    opening.reset();
    opening.begin({seat:pilot.id,portId:pilot.portId,containerId:'bonded',sequence:1,orderId:3});
    opening.observe(mismatch,true);
    assert.equal(opening.view,undefined);
    opening.observe(pilot,true);
    assert.equal(opening.view,undefined);
  }
});

test('reduced motion waits for activation and a late acknowledgement stays in the receipt',()=>{
  const {pilot,opening,begin,advance}=fixture({reducedMotion:true});
  begin(1)();
  opening.observe(pilot,true);
  assert.equal(opening.view.phase,'sealed');
  assert.equal(opening.pending,undefined);
  assert.equal(opening.acquiredItemId,pilot.account.lastContainer.item.id);
  advance(12_000);
  opening.observe(pilot,true);
  assert.equal(opening.view.phase,'sealed');
  assert.equal(opening.activate(),true);
  assert.equal(opening.view.phase,'result');
  assert.equal(opening.activate(),false);
  opening.finish();
  const late=begin(2);
  advance(12_000);
  opening.observe(pilot,true);
  assert.equal(opening.pending,undefined);
  assert.match(opening.failure.text,/hasn’t confirmed/);
  late();
  opening.observe(pilot,true);
  assert.equal(opening.view,undefined);
  assert.equal(opening.failure,undefined);
  assert.equal(pilot.account.lastContainer.sequence,2);
});

test('exiting before the animation leaves the stored item and a quiet result to revisit',()=>{
  const {pilot,opening,begin}=fixture();
  begin(1,'priority')();
  opening.observe(pilot,true);
  assert.equal(opening.view.phase,'sealed');
  const receipt=structuredClone(opening.view.receipt);
  opening.finish();
  assert.equal(opening.activate(),false);
  const reloaded=createContainerOpening();
  reloaded.observe(pilot,true);
  assert.equal(reloaded.view,undefined);
  assert.equal(reloaded.review(pilot),true);
  assert.equal(reloaded.view.phase,'result');
  assert.deepEqual(reloaded.view.receipt,receipt);
  assert.deepEqual(pilot.account.items,[receipt.item]);
  reloaded.observe({...pilot,docked:false},false);
  assert.equal(reloaded.view,undefined);
});
