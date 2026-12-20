import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {createShipEffects} from './ship-effects.js';
import {registerTransitHull} from './gate-crossing.js';
import {OFF,DRIVE,FULL,nearestCut,propulsionDetail} from './propulsion-detail.mjs';

test('nearest cut includes both pools, ties and shrinking formations',()=>{
  const pool=xs=>xs.map(x=>({position:{x,y:0,z:0}}));
  const camera={x:1,y:0,z:0},nearest=new Float64Array(4);
  const groups=[['traffic',pool([100,500,50,400,60])],['targets',pool([100,10,200])]];
  assert.equal(nearestCut(groups,camera,nearest),99**2);
  assert.equal(nearestCut([['traffic',pool([9])]],camera,nearest),64);
  assert.equal(nearestCut([],camera,nearest),0);
});

test('crowded view keeps main drive, prewarms edges and preserves near detail through hysteresis',()=>{
  const tier=(x,z,diameter,last=OFF)=>propulsionDetail({x,y:0,z},.8,.5,1,diameter,last);
  assert.equal(tier(900,1000,.5),DRIVE);
  assert.equal(tier(2000,1000,4),OFF);
  assert.equal(tier(0,-900,4),OFF);
  assert.equal(tier(0,1000,4),FULL);
  assert.equal(tier(0,1000,1.5,FULL),FULL);
  assert.equal(tier(0,1000,1.5,DRIVE),DRIVE);
});

test('NPC propulsion attaches once per tier, clips at gates, settles and disposes with its hull',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),root=new TransformNode('escort',scene);
  try{
    let mounts=0;
    const fx=createShipEffects(scene)(root,'meridian',undefined,ship=>{mounts++;registerTransitHull(ship);});
    const tick=detail=>fx(detail===OFF?0:1,1,[1,0,0,0,0],0,undefined,false,detail);
    const active=name=>root.getChildMeshes().some(m=>m.name===name && m.isEnabled());
    const main=()=>root.getChildMeshes().filter(m=>m.name==='drive exhaust');
    tick(OFF);assert.equal(scene.meshes.length,0);
    tick(DRIVE);assert.ok(active('drive exhaust'));assert.ok(main().every(m=>m.metadata.detail===0));
    assert.ok(!root.getChildMeshes().some(m=>m.name==='maneuver plume'));
    tick(FULL);assert.ok(active('maneuver plume'));assert.ok(main().every(m=>m.metadata.detail===2));
    assert.ok(root.getChildMeshes().filter(m=>m.material.getClassName()==='StandardMaterial')
      .every(m=>m.material.pluginManager.getPlugin('Hyperspace crossing')));
    tick(DRIVE);assert.ok(!active('maneuver plume'));assert.ok(active('drive exhaust'));
    tick(OFF);assert.equal(fx.detail,OFF);assert.ok(!active('drive exhaust'));
    tick(FULL);assert.equal(mounts,2);assert.ok(active('maneuver plume'));
    root.dispose();assert.equal(scene.meshes.length,0);
  }finally{engine.dispose();}
});
