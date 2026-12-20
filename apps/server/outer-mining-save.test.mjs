import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {rm} from 'node:fs/promises';
import test from 'node:test';
import {createRegion,regionalState} from '../../packages/sim/regional.mjs';
import {firstBeltAsteroid} from '../../packages/sim/outer-asteroids.mjs';
import {mine,miningView} from '../../packages/sim/mining.mjs';
import {collectOreChunks} from '../../packages/sim/asteroid-fracture.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';

test('a named sortie restores damaged rock, cooldown, fractured deposit, loose fragments and collected cargo',async()=>{
  const name='ore-'+randomUUID().slice(0,18);
  const key=saveSeatKey('a'.repeat(64));
  let save=openSortieSave(name),region=createRegion();
  try {
    save.join(region,'miner',key,'Miner','meridian-courier');
    let world=region.get('epsilon'),pilot=world.pilots.get('miner');
    world.tick=31551;
    const rock=firstBeltAsteroid(world);
    Object.assign(pilot,{x:rock.x,y:rock.y,z:rock.z+rock.radius+58,vx:rock.vx,vy:rock.vy,vz:rock.vz});
    assert.equal(mine(world,'miner',rock.id),true);
    save.commit(region);await save.close();
    region=createRegion();save=openSortieSave(name);save.restore(region);
    save.join(region,'returning',key,'Miner','meridian-courier');
    world=region.get('epsilon');pilot=world.pilots.get('returning');
    assert.equal(world.tick,0);
    assert.deepEqual(firstBeltAsteroid(world),rock);
    assert.deepEqual(firstBeltAsteroid(regionalState(region,'returning')),rock);
    assert.equal(pilot.account.ore??0,0);
    assert.equal(miningView(world,pilot).fractures[rock.id].integrity,35);
    assert.equal(mine(world,pilot.id,rock.id),false);
    assert.match(pilot.account.miningMessage,/cooling/);
    world.tick+=90;
    assert.equal(mine(world,pilot.id,rock.id),true);
    assert.equal(world.mining.beltReserves[rock.id],0);
    const released=miningView(world,pilot).chunks;
    assert.equal(released.reduce((sum,c)=>sum+c.units,0),rock.initialOre);
    save.commit(region);await save.close();
    region=createRegion();save=openSortieSave(name);save.restore(region);
    save.join(region,'final',key,'Miner','meridian-courier');
    world=region.get('epsilon');pilot=world.pilots.get('final');
    assert.deepEqual(miningView(world,pilot).chunks,released);
    const chunk=released[0];
    Object.assign(pilot,{x:chunk.x,y:chunk.y,z:chunk.z});
    world.tick++;collectOreChunks(world,new Map([[pilot.id,chunk]]));
    const remaining=miningView(world,pilot).chunks.reduce((sum,c)=>sum+c.units,0);
    assert.ok(pilot.account.ore>0);assert.equal(remaining+pilot.account.ore,rock.initialOre);
    save.commit(region);await save.close();
    region=createRegion();save=openSortieSave(name);save.restore(region);
    save.join(region,'readback',key,'Miner','meridian-courier');
    world=region.get('epsilon');pilot=world.pilots.get('readback');
    assert.equal(miningView(world,pilot).chunks.reduce((sum,c)=>sum+c.units,0),remaining);
    assert.equal(pilot.account.ore,rock.initialOre-remaining);
  } finally {
    await save.close();
    await rm(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});
  }
});
