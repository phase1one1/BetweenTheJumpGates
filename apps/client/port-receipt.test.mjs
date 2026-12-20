import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPortReceipt} from './port-receipt.mjs';

test('flight warnings do not persist into station or reappear after expiry and reconnect',()=>{
 let time=0;const tracker=createPortReceipt({lifetimeMs:8000,now:()=>time});
 const pilot={docked:false,account:{receipt:'old saved notice',lastOrder:0}};
 assert.equal(tracker.observe(pilot),'');pilot.account.receipt='Boarding failed. Clear the blast radius!';assert.equal(tracker.observe(pilot),'');
 pilot.docked=true;assert.equal(tracker.observe(pilot),'');
 pilot.account.lastOrder=1;assert.equal(tracker.observe(pilot),'','an acknowledged no-op must not revive a flight warning');
 pilot.account.receipt='Ship repaired.';assert.equal(tracker.observe(pilot),'Ship repaired.');
 time=7999;assert.equal(tracker.observe(pilot),'Ship repaired.');time=8000;assert.equal(tracker.observe(pilot),'');
 time=9000;assert.equal(tracker.observe(pilot),'');tracker.reset();assert.equal(tracker.observe(pilot),'');
});

test('new dock results and repeated identical acknowledged port orders are visible for a fresh interval',()=>{
 let time=0;const tracker=createPortReceipt({lifetimeMs:8000,now:()=>time});
 const pilot={docked:false,account:{receipt:'flight message',lastOrder:4}};tracker.observe(pilot);
 pilot.docked=true;pilot.account.receipt='Mission completed.';assert.equal(tracker.observe(pilot),'Mission completed.');
 time=8001;assert.equal(tracker.observe(pilot),'');pilot.account.receipt='One crate loaded.';pilot.account.lastOrder=5;
 assert.equal(tracker.observe(pilot),'One crate loaded.');time=16002;assert.equal(tracker.observe(pilot),'');
 pilot.account.lastOrder=6;assert.equal(tracker.observe(pilot),'One crate loaded.');time=20000;assert.equal(tracker.observe(pilot),'One crate loaded.');
 pilot.docked=false;assert.equal(tracker.observe(pilot),'');pilot.docked=true;assert.equal(tracker.observe(pilot),'');
});
