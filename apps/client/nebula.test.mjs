import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';
import {SYSTEM_RADIUS} from '../../packages/sim/outer-asteroids.mjs';
import {createFlightStarfield} from './flight-starfield.js';
import {FLIGHT_FAR_PLANE} from './flight-sky-depth.mjs';
import {WIDTH,HEIGHT,gasStrip,nebulaLook} from './nebula.mjs';
import {HYPER_LAYER,TARGET_MODEL_LAYER} from './render-layers.mjs';

test('interstellar gas fades at both poles, keeps dark space and has thin bright ridges',()=>{
  const data=gasStrip();
  assert.deepEqual(data,gasStrip());
  let dark=0,lit=0,ridges=0,hot=0,seam=0;
  for(let y=0;y<HEIGHT;y++){
    const row=y*WIDTH*4;
    for(let channel=0;channel<4;channel++){
      seam=Math.max(seam,Math.abs(data[row+channel]-data[row+(WIDTH-1)*4+channel]));
    }
    for(let x=0;x<WIDTH;x++){
      const k=row+x*4;
      if(y===0||y===HEIGHT-1)assert.equal(data[k]+data[k+1]+data[k+2],0);
      if(data[k]<32)dark++;
      if(data[k]>160)lit++;
      if(data[k+1]>96)ridges++;
      if(data[k+2]>128)hot++;
    }
  }
  assert.ok(seam<48,'the wrap crosses neighbouring samples');
  assert.ok(dark>WIDTH*HEIGHT*.4);
  assert.ok(lit>WIDTH*HEIGHT*.01);
  assert.ok(ridges>0 && ridges<WIDTH*HEIGHT*.1);
  assert.ok(hot>0 && hot<ridges);
});

test('flight renderer reuses one belt across the galaxy, hidden with stars and on Low',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>{scene.dispose();engine.dispose();});
  const stars=createFlightStarfield({Mesh,VertexData,Color3},scene);
  stars.setDetail(false);
  assert.equal(scene.meshes.length,1);
  stars.setSystem('epsilon',systemProfiles.epsilon.culture);
  stars.setDetail(true);
  const [belt]=stars.getChildMeshes(),textures=scene.textures.length;
  const geometry=belt.geometry,positionBuffer=belt.getVertexBuffer('position');
  const material=belt.material,texture=material.getActiveTextures()[0];
  const plainStars=stars.material;
  const sceneMaterials=scene.materials.length,sceneMeshes=scene.meshes.length;
  stars.setCloakLens(0,0,.15,.1,1,2);
  assert.notEqual(stars.material,plainStars);
  assert.notEqual(belt.material,material);
  assert.equal(belt.material.getActiveTextures()[0],texture);
  stars.setCloakLens(0,0,1,1,0,0);
  assert.equal(stars.material,plainStars);
  assert.equal(belt.material,material);
  assert.equal(scene.materials.length,sceneMaterials);
  const start=belt.rotation.clone(),skies=new Set();
  const heights=[];
  function measureHeight(){
    const positions=belt.getVerticesData('position');
    const latitude=offset=>Math.atan2(positions[offset+1],Math.hypot(positions[offset],positions[offset+2]));
    return latitude(positions.length-3)-latitude(0);
  }
  const startHeight=measureHeight();
  assert.equal(belt.layerMask&(HYPER_LAYER|TARGET_MODEL_LAYER),0);
  assert.equal(belt.isPickable,false);
  for(const [id,{culture}] of Object.entries(systemProfiles)){
    stars.setSystem(id,culture);
    skies.add(belt.rotation.toString());
    const height=measureHeight();
    assert.ok(Math.abs(height-nebulaLook(id,culture).height)<1e-6,id);
    heights.push(height*180/Math.PI);
    assert.equal(belt.geometry,geometry);
    assert.equal(belt.getVertexBuffer('position'),positionBuffer);
    assert.equal(belt.material,material);
    assert.equal(material.getActiveTextures()[0],texture);
  }
  assert.equal(skies.size,Object.keys(systemProfiles).length);
  assert.ok(heights.every(height=>height>=35&&height<=62));
  assert.ok(heights.filter(height=>height>=45&&height<=55).length>heights.length*.75);
  assert.ok(heights.filter(height=>height<45).length>=2);
  assert.ok(heights.filter(height=>height>55).length>=2);
  assert.notEqual(nebulaLook('minbar','minbari').cloud,nebulaLook('sol','earth').cloud);
  assert.notEqual(nebulaLook('epsilon',systemProfiles.epsilon.culture).edge,nebulaLook('sol',systemProfiles.sol.culture).edge);
  stars.setSystem('epsilon',systemProfiles.epsilon.culture);
  assert.ok(start.equals(belt.rotation));
  assert.equal(measureHeight(),startHeight);
  stars.setEnabled(false);
  assert.equal(belt.isEnabled(),false);
  stars.setEnabled(true);
  stars.setDetail(false);
  assert.equal(belt.isEnabled(),false);
  stars.setDetail(true);
  assert.equal(belt.isEnabled(),true);
  assert.equal(scene.meshes.length,sceneMeshes);
  assert.equal(scene.textures.length,textures);
});

test('camera-relative stars and gas are beyond the system chord and inside the far plane',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>{scene.dispose();engine.dispose();});
  const stars=createFlightStarfield({Mesh,VertexData,Color3},scene);
  stars.position.set(0,0,SYSTEM_RADIUS);
  stars.setDetail(true);
  const [belt]=stars.getChildMeshes();
  assert.ok(belt.alphaIndex<stars.alphaIndex && stars.alphaIndex<0);
  for(const mesh of [stars,belt]){
    const world=mesh.computeWorldMatrix(true),positions=mesh.getVerticesData('position');
    for(let i=0;i<positions.length;i+=3){
      const point=Vector3.TransformCoordinates(Vector3.FromArray(positions,i),world);
      const distance=Vector3.Distance(stars.position,point);
      assert.ok(distance>2*SYSTEM_RADIUS && distance<FLIGHT_FAR_PLANE,mesh.name);
    }
  }
});
