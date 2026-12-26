// A pilot's private road and a security change that lasts until the year ends survive the SQLite sortie save. A pilot without roads loads as before.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {createRegion,locate,regionalState} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {applyRoads} from '../../packages/sim/mission-lanes.mjs';
import {activeLocalEffects,addLocalEffect} from '../../packages/sim/local-effects.mjs';

test('a road and a year-long security change round trip through the save',()=>{
  const name='roads-save-'+randomBytes(6).toString('hex'),keys=['a','b'].map(()=>saveSeatKey(randomBytes(32).toString('hex')));
  let save=openSortieSave(name),region=createRegion();attachRewardLedger(region,Buffer.alloc(32,41));
  const join=(id,key)=>{assert.ok(save.join(region,id,key,'Pilot '+id,'meridian-courier'));return locate(region,id).pilots.get(id);};
  try{
    const own=join('own',keys[0]);join('other',keys[1]);initializeMissionSystem(region,[]);
    applyRoads(own.account,[{kind:'road',from:'epsilon',to:'luminous_reach'}]);
    addLocalEffect(region.missionGraph,{type:'security',systemId:'new_harbor',level:2,until:'year'});
    save.commit(region);for(const id of ['own','other'])save.leave(region,id);save.close();
    save=openSortieSave(name);region=createRegion();save.restore(region);attachRewardLedger(region,Buffer.alloc(32,41));
    const back=join('back',keys[0]),plain=join('plain',keys[1]);
    assert.deepEqual(back.account.roads,[['epsilon','luminous_reach']]);assert.equal(plain.account.roads,undefined);
    const exits=id=>regionalState(region,id).routes.map(route=>route.destination);
    assert.ok(exits('back').includes('luminous_reach')&&!exits('plain').includes('luminous_reach'));
    assert.equal(activeLocalEffects(region.missionGraph).find(row=>row.systemId==='new_harbor').level,2);
    region.missionGraph.year+=1;assert.equal(activeLocalEffects(region.missionGraph).length,0);
  }finally{
    try{save.close();}catch{/* already closed */}
    rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});
  }
});
