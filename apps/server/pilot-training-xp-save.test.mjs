import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from '../../packages/sim/regional.mjs';
import {awardTrainingXp,trainingView} from '../../packages/sim/pilot-training-account.mjs';
import {freshWorldSnapshot,openMemoryPilotCampaign,saveSeatKey} from './sortie-save.mjs';

test('v7 campaign snapshots and reloads XP beyond the level cap',()=>{
  const key=saveSeatKey('91'.repeat(32)),region=createRegion(),save=openMemoryPilotCampaign('training-xp-test',freshWorldSnapshot(),()=>{});
  let payload;
  try{
    save.restore(region);assert.ok(save.join(region,'p',key,'Training pilot','meridian-courier'));
    const pilot=region.get('epsilon').pilots.get('p');pilot.account.training={xp:3510,revision:0,ranks:{},cooldowns:{}};
    assert.equal(awardTrainingXp(pilot.account,730),730);payload=structuredClone(save.snapshot(region));
    assert.equal(payload.version,7);assert.equal(payload.seats[key].account.training.xp,4240);
  }finally{save.close();}
  const restored=createRegion(),reopened=openMemoryPilotCampaign('training-xp-test',payload,()=>{});
  try{
    reopened.restore(restored);assert.ok(reopened.join(restored,'p',key,'Training pilot','meridian-courier'));
    const account=restored.get('epsilon').pilots.get('p').account;
    assert.equal(trainingView(account).xp,4240);assert.equal(awardTrainingXp(account,5),5);assert.equal(account.training.xp,4245);
  }finally{reopened.close();}
});
