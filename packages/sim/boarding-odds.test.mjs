import {test} from 'node:test';
import assert from 'node:assert/strict';
import {boardingOdds} from './boarding-odds.mjs';
import {boardingBaseChance,boardingChance} from './boarding.mjs';
import {validatePilotTrainingRanks} from './pilot-training.mjs';

test('independent boarding ranks and every class pairing use the shared formula',()=>{
  const factors=[0,.3,.55,.75,.9,1];
  for(let breach=0;breach<=5;breach++)for(let prize=0;prize<=5;prize++)for(let source=0;source<=4;source++)for(let target=0;target<=4;target++){
    const odds=boardingOdds(.64,{'breach-1':breach,'prize-1':prize},source,target);
    assert.ok(Math.abs(odds.loot-(.64+.10*factors[breach]))<1e-12);
    assert.ok(Math.abs(odds.hijack-(.64/8*(1+.5*factors[prize])/2**Math.max(0,target-source)))<1e-12);
  }
  assert.deepEqual(boardingOdds(1,{'breach-1':5,'prize-1':5},0,4),{loot:.95,hijack:.15/16});
  assert.deepEqual(boardingOdds(.64,{'breach-1':5,'prize-1':5},0,4),{loot:.74,hijack:.0075});
  assert.deepEqual(boardingOdds(.64,{'breach-1':8,'prize-1':-1},0,0),{loot:.64,hijack:.08});
});

test('paths are independent and the live loot chance uses the pilot ranks',()=>{
  assert.equal(validatePilotTrainingRanks({'breach-1':5,'prize-1':5},11).ok,true);
  assert.equal(validatePilotTrainingRanks({'prize-1':1},2).ok,true);
  const target={},pilot={account:{training:{ranks:{'breach-1':5,'prize-1':5}}}};
  assert.equal(boardingBaseChance(target,pilot),.33);
  assert.ok(Math.abs(boardingChance(target,pilot)-.43)<1e-12);
  target.boardingState='boarding';target.breachChance=.50;
  assert.equal(boardingChance(target,pilot),.50);
});
