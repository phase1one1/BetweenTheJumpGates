import test from 'node:test';
import assert from 'node:assert/strict';
import {recentBattle,noteBattleEnd} from './battle-bulletins.mjs';

test('reports are safe before campaign initialization and expire on a year change',()=>{
  const world={};
  assert.equal(recentBattle(world,0),undefined);
  world.campaignYear=2261;
  const report={reason:'decided'};
  noteBattleEnd(world,report,0);
  assert.equal(recentBattle(world,1),report);
  assert.equal(recentBattle(world,100000),undefined);
  world.campaignYear++;
  assert.equal(recentBattle(world,2),undefined);
});
