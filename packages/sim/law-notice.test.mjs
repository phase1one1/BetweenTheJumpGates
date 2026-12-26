// One-shot law notices clear after a while (owner 2026-12-05: "Local warrant cleared" kept popping up long after the warrant was paid).
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,tick} from './flight.mjs';
import {legalView} from './space-law.mjs';
import {ports,serviceOrder} from './port-services.mjs';
import {NOTICE_SECONDS,goodNews,isGoodNews} from './law-notice.mjs';

const step=1/30;
const run=(world,seconds)=>{for(let i=0;i<Math.round(seconds/step);i++)tick(world,step);};

test('a settled warrant notice shows, then clears; a new notice starts its own time', () => {
  const port=ports.find(candidate=>candidate.systemId==='epsilon');
  const world=createWorld(port.systemId);addPilot(world,'p','Pat');
  const pilot=world.pilots.get('p');Object.assign(pilot,{docked:true,portId:port.id});
  pilot.account.credits=10000;pilot.account.localHeat={[port.systemId]:4};
  serviceOrder(pilot,{id:1,action:'settleWarrant'},world);
  const notice=pilot.account.lawNotice;
  assert.match(notice,/warrant cleared/);
  run(world,NOTICE_SECONDS/2);
  assert.equal(legalView(world,pilot).notice,notice,'still shown halfway');
  pilot.account.lawNotice='Customs bulletin.';
  run(world,NOTICE_SECONDS*.75);
  assert.equal(legalView(world,pilot).notice,'Customs bulletin.','a new notice restarts the clock');
  run(world,NOTICE_SECONDS*.5);
  assert.equal(legalView(world,pilot).notice,'','cleared once it has stood unchanged');
});

test('a notice loaded from an old save expires too, and the age is never in the account', () => {
  const world=createWorld('epsilon');addPilot(world,'p','Pat');
  const pilot=world.pilots.get('p');
  pilot.account.lawNotice='Local warrant cleared. Hangar services restored.';
  run(world,NOTICE_SECONDS+1);
  assert.equal(pilot.account.lawNotice,'');
  assert.deepEqual(Object.keys(pilot.account).filter(key=>/noticeAge|noticeSeen/i.test(key)),[]);
});

test('only good news is flagged for the client',()=>{
  const pilot={account:{lawNotice:goodNews('Paid · 45 cr.')}};
  assert.equal(isGoodNews(pilot.account.lawNotice),true);
  assert.equal(isGoodNews('Watch your fire!'),false);
});
