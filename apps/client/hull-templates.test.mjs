import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {blankCanvases} from './blank-canvas-support.mjs';
import {Scene} from '@babylonjs/core/scene.js';
import {createHullTemplates} from './hull-templates.js';
import {cloneWreckTree} from './capital-breakup.js';
import {clipSectionMaterials} from './hull-section-clips.js';
import {createVorlonTransport,createVorlonFighter} from './vorlon-ships.js';
import {createWhiteStar} from './white-star.js';
import {createOmega} from './omega.js';
import {registerTransitHull} from './gate-crossing.js';
import {createWeaponGlow} from './weapon-glow.js';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';

test('static fleet copies share geometry, retain scaled bounds and leave each other intact',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  engine.getCaps().instancedArrays=true;
  t.after(()=>engine.dispose());
  // Exercise actual hull builders without rasterizing their painted textures.
  blankCanvases(t,engine);
  const builders={'vorlon-transport':createVorlonTransport,'vorlon-fighter':createVorlonFighter};
  const createFleetHull=(scene,id,name)=>builders[id](scene,name);
  const templates=createHullTemplates(scene,createFleetHull);
  for(const id of ['white-star',...Object.keys(builders)]){
    const reference=id==='white-star'?createWhiteStar(scene):createFleetHull(scene,id);
    const first=templates.fleetHull(id,'first'),second=templates.fleetHull(id,'second');
    const bounds=reference.getHierarchyBoundingVectors(true),actual=first.getHierarchyBoundingVectors(true);
    assert.ok(bounds.min.equalsWithEpsilon(actual.min,1e-4)&&bounds.max.equalsWithEpsilon(actual.max,1e-4),id);
    for(const key of ['driveSockets','brakeSockets','maneuverBanks'])assert.deepEqual(first.metadata[key],reference.metadata[key],id);
    assert.notEqual(first.metadata,second.metadata);
    const a=first.getChildMeshes(),b=second.getChildMeshes();
    assert.equal(a.length,reference.getChildMeshes().length,id);
    assert.ok(a.length>0);
    assert.ok(a.some(mesh=>mesh.isAnInstance),id);
    for(const [i,mesh] of a.entries()){
      assert.notEqual(mesh,b[i]);
      assert.ok(mesh.geometry && mesh.geometry===b[i].geometry,id);
      assert.ok(mesh.isEnabled(),id);
    }
    a[0].isVisible=false;
    first.dispose(false,false);
    assert.ok(b[0].isVisible && b[0].getTotalVertices()>0,id);
    const geometry=b[0].geometry;
    second.dispose(false,false);
    assert.ok(templates.fleetHull(id,'return').getChildMeshes()[0].geometry===geometry,id);
  }
  scene.dispose();
  assert.equal(templates.size,0);
});

test('opaque plates batch, translucent parts sort independently and each copy carries a live clip plane',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>engine.dispose());
  const build=()=>{
    const root=new TransformNode('ship',scene);
    for(const alpha of [1,.5]){
      const mesh=CreateBox('plating',{},scene);mesh.parent=root;
      mesh.material=new StandardMaterial('finish',scene);mesh.material.alpha=alpha;
    }
    return root;
  };
  const templates=createHullTemplates(scene,build);
  const spawn=()=>templates.fleetHull('sharlin','test');
  const fallback=spawn();
  assert.ok(fallback.getChildMeshes().every(m=>!m.isAnInstance));
  fallback.dispose();
  engine.getCaps().instancedArrays=true;
  const a=spawn(),b=spawn();
  const [panel,glass]=a.getChildMeshes(),other=b.getChildMeshes()[0];
  assert.ok(panel.isAnInstance && panel.sourceMesh===other.sourceMesh);
  assert.ok(!glass.isAnInstance);
  const glow=createWeaponGlow(scene);
  for(const root of [a,b]){registerTransitHull(root);glow.occlude(root);}
  assert.equal(glow.occluders,3);
  const data=new Float32Array(8);
  a.gateCut=[1,2,3,4];b.vortexCut=[5,6,7,8];
  panel.instancedBuffers.hullCut.toArray(data,0);
  other.instancedBuffers.hullCut.toArray(data,4);
  assert.deepEqual([...data],[1,2,3,4,5,6,7,8]);
  a.dispose();
  assert.equal(glow.occluders,2);
  b.vortexCut=null;
  other.instancedBuffers.hullCut.toArray(data,4);
  assert.deepEqual([...data.slice(4)],[0,0,0,0]);
  b.dispose();
  assert.equal(glow.occluders,0);
});

test('capital wreck sections can clip instanced White Star panels without changing the live fleet',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  engine.getCaps().instancedArrays=true;
  t.after(()=>engine.dispose());
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},
  })});
  const live=createHullTemplates(scene).fleetHull('white-star','live');
  registerTransitHull(live);
  const panels=live.getChildMeshes(),index=panels.findIndex(m=>m.isAnInstance);
  assert.ok(index>=0);
  const panel=panels[index],count=panel.sourceMesh.instances.length;
  panel.position.x+=3;
  const wreck=cloneWreckTree(live,new TransformNode('piece',scene));
  const fragments=wreck.getChildMeshes(),fragment=fragments[index];
  assert.ok(fragments.every(m=>!m.isAnInstance || m.instancedBuffers?.hullCut),'no unbound instances');
  assert.equal(panel.sourceMesh.instances.length,count);
  assert.equal(fragment.geometry,panel.geometry);
  assert.equal(fragment.position.x,panel.position.x);
  clipSectionMaterials(fragments,true,null);
  assert.ok(fragment.material.clipPlane&&!panel.material.clipPlane);
  wreck.dispose();
  assert.ok(panel.instancedBuffers.hullCut && panel.getTotalVertices()>0);
});

test('stateful hulls keep their own builders and do not enter the template cache',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>engine.dispose());
  const templates=createHullTemplates(scene,(_,id,name)=>({id,name}));
  for(const id of ['cargo','salt-jackal','vorlon-planet-killer','shadow-planet-killer']){
    assert.deepEqual(templates.fleetHull(id,'test'),{id,name:'test'});
  }
  assert.equal(templates.size,0);
});

test('Omega copies share their geometry and each turns its own habitat drum',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  engine.getCaps().instancedArrays=true;
  t.after(()=>engine.dispose());
  blankCanvases(t,engine);
  const templates=createHullTemplates(scene,(scene,id,name)=>createOmega(scene,name,id==='omega-hybrid'));
  const a=templates.fleetHull('omega','a'),b=templates.fleetHull('omega','b');
  const drum=root=>root.getDescendants(false).find(node=>node.name==='habitat axle');
  assert.ok(a.getChildMeshes().every((mesh,i)=>mesh.geometry===b.getChildMeshes()[i].geometry));
  assert.ok(drum(a).getChildMeshes().length>0&&drum(a)!==drum(b));
  engine.getDeltaTime=()=>50;
  scene.onBeforeRenderObservable.notifyObservers(scene);
  const turned=drum(a).rotation.z;
  assert.ok(turned>0&&drum(b).rotation.z===turned);
  const observers=scene.onBeforeRenderObservable.observers.length;
  a.dispose(false,false);
  scene.onBeforeRenderObservable.notifyObservers(scene);
  assert.ok(drum(b).rotation.z>turned);
  assert.ok(scene.onBeforeRenderObservable.observers.filter(o=>!o._willBeUnregistered).length<observers,'a copy that is gone turns nothing');
});
