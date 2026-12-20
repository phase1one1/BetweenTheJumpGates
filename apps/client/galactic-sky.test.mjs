import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector2,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';
import {SYSTEM_RADIUS} from '../../packages/sim/outer-asteroids.mjs';
import {createFlightStarfield} from './flight-starfield.js';
import {FLIGHT_FAR_PLANE} from './flight-sky-depth.mjs';
import {galacticDirection} from './galactic-sky.mjs';

test('the galactic plane closes at every latitude with its centre above and left of forward',()=>{
  for(let row=0;row<=12;row++){
    const a=Vector3.FromArray(galacticDirection(0,row/12));
    const b=Vector3.FromArray(galacticDirection(1,row/12));
    assert.ok(Vector3.Distance(a,b)<1e-6);
  }
  const [x,y,z]=galacticDirection(.5,.5);
  assert.ok(x<0 && y>0 && z>0);
});

test('one camera-relative galactic plane on High shares optics across all systems',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>{scene.dispose();engine.dispose();});
  const stars=createFlightStarfield({Mesh,VertexData,Color3},scene);
  stars.position.set(SYSTEM_RADIUS,0,0);
  stars.setDetail(false);
  assert.equal(stars.getChildMeshes().length,0);
  stars.setDetail(true);
  const [gas,plane]=stars.getChildMeshes();
  assert.equal(stars.getChildMeshes().length,2);
  assert.ok(plane.alphaIndex<gas.alphaIndex);
  assert.equal(plane.layerMask,stars.layerMask);
  assert.equal(plane.isPickable,false);
  const world=plane.computeWorldMatrix(true).clone(),positions=plane.getVerticesData('position');
  for(let i=0;i<positions.length;i+=3){
    const point=Vector3.TransformCoordinates(Vector3.FromArray(positions,i),world);
    const distance=Vector3.Distance(stars.position,point);
    assert.ok(distance>2*SYSTEM_RADIUS && distance<FLIGHT_FAR_PLANE);
  }
  const plain=plane.material,[texture]=plain.getActiveTextures();
  assert.match(texture.url,/galactic-sky\.webp$/);
  const counts=()=>[scene.meshes.length,scene.textures.length,scene.materials.length];
  const start=counts();
  for(const [id,{culture}] of Object.entries(systemProfiles)){
    stars.setSystem(id,culture);
    assert.ok(plane.computeWorldMatrix(true).equals(world));
    assert.equal(plane.material.getActiveTextures()[0],texture);
    stars.setDetail(false);
    assert.equal(plane.isEnabled(),false);
    stars.setDetail(true);
    assert.equal(plane.isEnabled(),true);
    assert.deepEqual(counts(),start);
  }
  stars.setEnabled(false);
  assert.equal(plane.isEnabled(),false);
  stars.setEnabled(true);
  stars.setCloakLens(0,0,.2,.2,1,2);
  const warped=plane.material;
  assert.notEqual(warped,plain);
  stars.setDriveRefraction({view:new Vector2(1,1),bounds:new Vector4(),axes:[],wakes:[]});
  stars.setCloakLens(0,0,1,1,0,0);
  assert.equal(plane.material,warped);
  assert.equal(warped.getActiveTextures()[0],texture);
  stars.setDriveRefraction(null);
  assert.equal(plane.material,plain);
  stars.dispose();
  assert.ok(!scene.textures.includes(texture));
  assert.ok(!scene.materials.includes(plain) && !scene.materials.includes(warped));
});
