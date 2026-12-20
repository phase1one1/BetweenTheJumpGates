import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {unlinkSync} from 'node:fs';
import {test} from 'node:test';
import {createRegion} from '../../packages/sim/regional.mjs';
import {tick} from '../../packages/sim/flight.mjs';
import {enqueueShipBlast} from '../../packages/sim/ship-blast.mjs';
import {openSortieSave} from './sortie-save.mjs';

test('SQLite restores a critical wreck once and checkpoints damage with detonation',async()=>{
  const name='blast-'+randomBytes(9).toString('hex');
  const path=new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url);
  let save=openSortieSave(name),region=createRegion();
  try{
    let w=region.get('epsilon');
    const victim=w.targets[0];
    const blast=enqueueShipBlast(w,{id:'wreck',kind:'escort',hullId:'starfury',name:'Wreck',
      x:victim.x+20,y:victim.y,z:victim.z},null);
    tick(w,.75);assert.ok(!blast.detonated);
    save.commit(region);await save.close();
    save=openSortieSave(name);region=createRegion();save.restore(region);w=region.get('epsilon');
    const restored=w.impacts.find(e=>e.targetId==='wreck'),target=w.targets.find(t=>t.id===victim.id);
    const hp=target.hull;
    assert.equal(restored.remaining,2.25);
    tick(w,1);tick(w,1);assert.equal(target.hull,hp);
    tick(w,.25);assert.ok(restored.detonated);assert.ok(target.hull<hp);
    const remainingHull=target.hull;
    save.commit(region);await save.close();
    save=openSortieSave(name);region=createRegion();save.restore(region);w=region.get('epsilon');
    assert.ok(!w.impacts.some(i=>i.targetId==='wreck'));
    assert.equal(w.targets.find(t=>t.id===victim.id).hull,remainingHull);
  }finally{
    await save.close();unlinkSync(path);
  }
});
