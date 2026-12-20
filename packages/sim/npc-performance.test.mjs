import test from 'node:test';
import assert from 'node:assert/strict';
import {behaviourSpeed,flyToward,npcLimits} from './npc-performance.mjs';

test('Earth capitals can close on a retreating Sharlin but cannot keep pace with a Hyperion',()=>{
  const cruiser={hullId:'hyperion'},heavy={hullId:'sharlin'};
  for(const hullId of ['omega','omega-hybrid','nova']){
    const ship={hullId};
    for(const order of ['cruise','closing']){
      assert.ok(behaviourSpeed(ship,order)>behaviourSpeed(heavy,order),hullId);
      assert.ok(behaviourSpeed(ship,order)<behaviourSpeed(cruiser,order),hullId);
    }
    assert.ok(npcLimits(ship).yaw<npcLimits(cruiser).yaw,hullId);
  }
  assert.ok(npcLimits({hullId:'omega'}).accel>npcLimits({hullId:'omega-hybrid'}).accel);
  assert.ok(npcLimits({hullId:'omega-hybrid'}).accel>npcLimits({hullId:'nova'}).accel);
});

test('a slow formation order keeps the same pace across Earth capital hulls',()=>{
  const pace=behaviourSpeed({hullId:'nova'},'cruise');
  for(const hullId of ['omega','omega-hybrid','nova']){
    const ship={hullId,x:0,y:0,z:0},dt=1/30;
    flyToward(ship,[0,0,5000],pace,dt);
    assert.ok(Math.abs(ship.speed-npcLimits(ship).accel*dt)<1e-8);
    for(let i=0;i<150;i++)flyToward(ship,[0,0,5000],pace,dt);
    assert.ok(Math.abs(ship.speed-pace)<1e-8,hullId);
  }
});
