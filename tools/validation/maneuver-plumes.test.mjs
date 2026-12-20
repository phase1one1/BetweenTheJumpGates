import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createShipEffects} from '../../apps/client/ship-effects.js';

test('mounted maneuver plumes produce opposed force and torque and fade at rest',()=>{
  const engine=new NullEngine();
  const scene=new Scene(engine);
  try {
    const root=new TransformNode('test shuttle',scene);
    const update=createShipEffects(scene)(root,'meridian','shuttle-standard');
    const jets=root.getChildMeshes().filter(mesh=>mesh.name==='maneuver plume');
    const active=()=>jets.filter(jet=>jet.isEnabled());
    assert.equal(jets.length,12);
    assert.equal(active().length,0);
    const direction=jet=>Vector3.Forward().rotateByQuaternionToRef(jet.rotationQuaternion,new Vector3());
    update(0,1,[1,0,0,0,0]);
    assert.equal(active().length,2);
    assert.ok(active().every(jet=>jet.position.x<0 && direction(jet).x<-.99));
    update(0,1,[0,0,0,1,0]);
    assert.equal(active().length,2);
    assert.ok(active().every(jet=>jet.position.z*direction(jet).x<0));
    update(0,1,[0,0,0,0,-1]);
    assert.equal(active().length,4);
    assert.ok(active().every(jet=>jet.position.x*direction(jet).y>0));
    update(0,1);
    assert.equal(active().length,0);
  } finally {
    engine.dispose();
  }
});
