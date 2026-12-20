import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {createWeaponGlow} from './weapon-glow.js';
import {applyHullFinish,updateHullReflection} from './hull-finish.js';

test('High reuses the existing glow layer and preserves disc reflection during grading',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>engine.dispose());
  const glow=createWeaponGlow(scene),base=glow.layer.intensity;
  const paint=new StandardMaterial('paint',scene);
  applyHullFinish(paint);
  const coat=paint.pluginManager.getPlugin('flight hull finish');
  const eye={x:0,y:0,z:0},planet={x:0,y:0,z:4,radius:3};
  let disc;
  const effect={setFloat4:(key,x,y,z,w)=>{if(key==='hullDisc')disc=w;}};
  for(const quality of ['high','medium','low','high']){
    const high=quality==='high';
    glow.setEnabled(quality!=='low',quality);
    assert.equal(glow.enabled,quality!=='low');
    assert.equal(glow.layer.intensity>base,high);
    assert.deepEqual(scene.effectLayers,[glow.layer]);
    scene.metadata={celestialDetail:high};
    for(const terrain of [null,'ice']){
      const expected=updateHullReflection(scene,eye,planet,terrain)[3];
      coat.hardBindForSubMesh(null,scene,engine,{effect});
      assert.equal(disc<0,high);
      assert.equal(disc<0?-1-disc:disc,expected);
    }
  }
});
