import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';
import {applyHullFinish,updateHullReflection} from './hull-finish.js';

test('the primary disc follows the camera, with a soft angular fade and distinct terrain tints',()=>{
  const scene={},planet=systemBodies('epsilon').find(b=>b.primary);
  const probe=(r,terrain)=>updateHullReflection(scene,{x:planet.x+r*planet.radius,y:planet.y,z:planet.z},planet,terrain);
  const p=probe(1.25,'ice');
  assert.equal(p[0],-1);
  assert.ok(Math.abs(p[3]-.6)<1e-6 && p[6]>p[4] && p[7]===1);
  assert.equal(probe(-2,'desert'),p);
  assert.ok(p[0]===1 && p[4]>p[6] && p[7]>0 && p[7]<1);
  assert.equal(probe(7,'ice')[7],0);
  assert.equal(probe(0,'ice')[7],0);
  assert.equal(probe(1.25,null)[7],0);
});

test('shared finish binds this scene’s disc and clears it when the sky goes away',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>engine.dispose());
  const paint=new StandardMaterial('paint',scene);
  applyHullFinish(paint);
  const coat=paint.pluginManager.getPlugin('flight hull finish');
  const planet=systemBodies('epsilon').find(b=>b.primary),eye={x:0,y:0,z:3000};
  const sent={},effect={setFloat4:(key,...values)=>{sent[key]=values;}};
  const bind=terrain=>{
    updateHullReflection(scene,eye,planet,terrain);
    coat.hardBindForSubMesh(null,scene,engine,{effect});
  };
  bind('desert');
  assert.ok(sent.hullDisc[0]<0 && sent.hullDisc[2]>0 && sent.hullSky[3]>0);
  bind(null);
  assert.deepEqual(sent.hullSky,[0,0,0,0]);
  const distant=new StandardMaterial('ship lod body',scene);
  applyHullFinish(distant);
  assert.ok(!distant.pluginManager?.getPlugin('flight hull finish'));
});
