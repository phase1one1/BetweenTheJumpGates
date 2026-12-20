import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {rm} from 'node:fs/promises';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {removePilot} from '../../packages/sim/flight.mjs';
import {advanceShots,fireMount} from '../../packages/sim/flight-combat.mjs';
import {launchRaider} from '../../packages/sim/raider-encounters.mjs';
import {combatRecord} from '../../packages/sim/pilot-record.mjs';

test('ordnance already launched credits the reconnected seat and survives a saved host restart',async()=>{
  const name='pilot-record-'+randomUUID().slice(0,15),key=saveSeatKey('a'.repeat(64));
  let save=openSortieSave(name),region=createRegion();
  try{
    save.join(region,'first',key,'Pilot','meridian-courier');
    const world=region.get('epsilon'),pilot=world.pilots.get('first');
    Object.assign(pilot,{x:3100,y:100,z:3000});
    pilot.account.localHeat={epsilon:2};
    launchRaider(world,pilot);
    const ship=world.raiders[0];
    Object.assign(ship,{x:3100,y:100,z:3180,shield:0,armor:0,hull:1});
    fireMount(world,pilot,'secondary',.1);
    assert.equal(world.shots.length,1);
    Object.assign(ship,{x:world.shots[0].x,y:world.shots[0].y,yaw:0,pitch:0});
    save.leave(region,'first');removePilot(world,'first');
    save.join(region,'second',key,'Pilot','meridian-courier');
    for(let i=0;i<100 && world.shots.length;i++)advanceShots(world,1/30);
    assert.equal(ship.hull,0,JSON.stringify(world.impacts));
    assert.equal(combatRecord(world.pilots.get('second').account).kills,1);
    assert.deepEqual(world.pilots.get('second').account.localHeat,{epsilon:1});
    save.commit(region);await save.close();
    save=openSortieSave(name);region=createRegion();save.restore(region);
    save.join(region,'restarted',key,'Pilot','meridian-courier');
    const restored=region.get('epsilon').pilots.get('restarted').account;
    assert.equal(combatRecord(restored).rank,'Rookie');
    assert.deepEqual(restored.combatRecord.localService,{epsilon:1});
    assert.deepEqual(restored.localHeat,{epsilon:1});
  }finally{
    await save.close();
    await rm(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});
  }
});
