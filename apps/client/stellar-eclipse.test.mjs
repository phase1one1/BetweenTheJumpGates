import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {systemBodies,systemStar} from '../../packages/sim/system-bodies.mjs';
import {createEnvironmentLighting} from './environment-lighting.js';
import {createWeaponGlow} from './weapon-glow.js';
import {ECLIPSE_LIGHT_LAYER,SCENE_LAYERS,TARGET_MODEL_LAYER} from './render-layers.mjs';
import {hullAxes,hullOcclusion,systemOcclusion} from './stellar-eclipse.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {copyStaticMesh} from './hull-templates.js';
import {registerTransitHull} from './gate-crossing.js';
import {lightFragment} from '@babylonjs/core/Shaders/ShadersInclude/lightFragment.js';

const worldPoint=body=>new Vector3(body.x,body.y,body.z);
const direction=system=>Vector3.FromArray(systemStar(system).direction).normalize();
function track(system,body=systemBodies(system)[0],axial=5500){
  const towardStar=direction(system),across=Vector3.Cross(Vector3.UpReadOnly,towardStar).normalize();
  const origin=worldPoint(body).subtractInPlace(towardStar.scale(axial));
  return offset=>origin.add(across.scale(offset));
}

test('real Epsilon III occludes only along the stellar ray and feathers across its limb',()=>{
  const system='epsilon',body=systemBodies(system)[0],point=track(system),occlusion=systemOcclusion(system);
  const samples=[-700,-200,0,200,700].map(offset=>occlusion(point(body.radius+offset)));
  assert.equal(samples[0],1);
  assert.equal(samples.at(-1),0);
  assert.ok(samples.every((value,index)=>!index || value<samples[index-1]),samples.join(', '));
  assert.ok(Math.abs(samples[2]-.5)<1e-9);
  assert.equal(occlusion(worldPoint(body).add(direction(system).scale(5500))),0);
  assert.equal(occlusion(new Vector3(Infinity,0,0)),0);
  assert.equal(systemOcclusion('unknown')(point(0)),0);
});

test('Sol includes authored satellites outside the shadow of its primary body',()=>{
  const bodies=systemBodies('sol'),occlusion=systemOcclusion('sol');
  for(const body of bodies.filter(body=>!body.primary)){
    const point=track('sol',body,body.radius+500);
    assert.equal(occlusion(point(0)),1,body.name);
    assert.equal(occlusion(point(body.radius+600)),0,body.name);
  }
});

function fixture(t){
  const engine=new NullEngine(),scene=new Scene(engine),system='epsilon',point=track(system);
  t.after(()=>{scene.dispose();engine.dispose();});
  const paint=new StandardMaterial('shared hull paint',scene),lamp=new StandardMaterial('running light',scene);
  lamp.disableLighting=true;lamp.emissiveColor.set(.9,.1,.05);
  const key=new DirectionalLight('sun',direction(system).negate(),scene);
  const eclipse=new DirectionalLight('eclipsed sun',key.direction.clone(),scene);
  const fill=new HemisphericLight('fill',Vector3.Up(),scene);
  key.diffuse.set(1,.85,.69);key.intensity=2.1;
  const planet=MeshBuilder.CreateSphere('planet',{},scene),atmosphere=MeshBuilder.CreateSphere('air',{},scene);
  planet.position.copyFrom(worldPoint(systemBodies(system)[0]));
  const nearbyRoots=[];
  const view=createEnvironmentLighting(scene,{planet,atmosphere,fill,key,eclipse,nearbyRoots:()=>nearbyRoots});
  function ship(name,offset){
    const root=new TransformNode(name,scene);
    root.position.copyFrom(point(offset));
    const hull=MeshBuilder.CreateBox(name+' body',{},scene);
    hull.parent=root;hull.material=paint;
    const beacon=MeshBuilder.CreateBox(name+' lamp',{},scene);
    beacon.parent=root;beacon.material=lamp;
    nearbyRoots.push(root);
    return {root,hull,beacon};
  }
  const frame=(ship,system='epsilon',dt=.1)=>view.frame(system,Vector3.ZeroReadOnly,ship?.root,dt);
  return {view,frame,ship,key,fill,planet,atmosphere,eclipse,lamp,point};
}

test('one stellar source per Babylon mesh while distant and sunlit hulls, the planet and running lights keep their normal lighting',t=>{
  const {view,frame,ship,key,fill,planet,atmosphere,eclipse,lamp}=fixture(t);
  const pilot=ship('pilot',3200),wing=ship('wing',3290),lit=ship('lit contact',4250),far=ship('distant shadow',3200);
  far.root.position.subtractInPlace(direction('epsilon').scale(2800));
  pilot.hull.layerMask=SCENE_LAYERS|TARGET_MODEL_LAYER;
  for(let i=0;i<15;i++)frame(pilot);
  assert.ok(eclipse.intensity<key.intensity/4);
  assert.deepEqual(eclipse.direction.asArray(),key.direction.asArray());
  assert.deepEqual(eclipse.diffuse.asArray(),key.diffuse.asArray());
  assert.equal(view.stats().eclipseMeshes,2);
  assert.equal(pilot.hull.layerMask,SCENE_LAYERS|TARGET_MODEL_LAYER|ECLIPSE_LIGHT_LAYER);
  for(const mesh of [pilot.hull,wing.hull]){
    assert.equal(mesh.lightSources[0]?.name,eclipse.name);
    assert.ok(mesh.lightSources.includes(fill));
    assert.ok(!mesh.lightSources.includes(key));
  }
  for(const mesh of [lit.hull,far.hull,planet,atmosphere,pilot.beacon]){
    assert.ok(mesh.lightSources.includes(key));
    assert.ok(!mesh.lightSources.includes(eclipse));
  }
  assert.deepEqual(lamp.emissiveColor.asArray(),[.9,.1,.05]);
  wing.root.position.subtractInPlace(direction('epsilon').scale(1900));
  frame(pilot);
  assert.equal(view.stats().eclipseMeshes,1);
  assert.ok(wing.hull.lightSources.includes(key));
  assert.ok(!wing.hull.lightSources.includes(eclipse));
});

test('instanced contacts follow their own eclipse tags and dim only the primary sun',t=>{
  const {frame,ship,key,eclipse}=fixture(t);
  const pilot=ship('pilot',3200),wing=ship('wing',3290),lit=ship('sunlit',4250);
  const source=lit.hull.clone('shared',null,true);
  source.setEnabled(false);
  source.getEngine().getCaps().instancedArrays=true;
  const instance=({root})=>{
    const mesh=copyStaticMesh(source,root,'instance');
    mesh.setEnabled(true);registerTransitHull(root);
    return mesh;
  };
  const a=instance(wing),b=instance(lit);
  for(let i=0;i<15;i++)frame(pilot);
  assert.equal(a.sourceMesh,b.sourceMesh);
  assert.equal(a.lightSources[0],key);
  assert.ok(Math.abs(a.instancedBuffers.hullSun-eclipse.intensity/key.intensity)<1e-6);
  assert.equal(b.instancedBuffers.hullSun,1);
  wing.root.position.copyFrom(lit.root.position);
  frame(pilot);
  assert.equal(a.instancedBuffers.hullSun,1);
  // Guard the Babylon shader hook against package changes.
  const hooks=source.material.pluginManager.getPlugin('Hyperspace crossing').getCustomCode('fragment');
  const pattern=new RegExp(Object.keys(hooks).find(k=>k.startsWith('!')).slice(1));
  assert.ok(pattern.test(lightFragment.shader.replaceAll('{X}','0')));
  assert.ok(!pattern.test(lightFragment.shader.replaceAll('{X}','1')));
});

test('limb exposure eases and restores the normal key when the pilot moves out of the shadow',t=>{
  const {view,frame,ship,key,point}=fixture(t),pilot=ship('pilot',4600);
  frame(pilot);
  assert.equal(view.stats().exposure,1);
  pilot.root.position.copyFrom(point(3800));
  frame(pilot);
  const first=view.stats().exposure;
  assert.ok(first>.6 && first<1);
  for(let i=0;i<15;i++)frame(pilot);
  assert.ok(Math.abs(view.stats().exposure-.6)<.001);
  pilot.root.position.copyFrom(point(4600));
  for(let i=0;i<15;i++)frame(pilot);
  assert.equal(view.stats().exposure,1);
  assert.ok(pilot.hull.lightSources.includes(key));
  assert.equal(pilot.hull.layerMask&ECLIPSE_LIGHT_LAYER,0);
});

test('a very large hull hides the star from what lies behind it: full behind its middle, none beside it, none before it',()=>{
  const sun=[0,0,1],boxes=shipBoxes({hullId:'vorlon-planet-killer'}),row={x:0,y:0,z:6000,axes:hullAxes(Math.PI/2,0,0),boxes};
  const at=(x,y=0,z=0)=>hullOcclusion([row],{x,y,z},sun,.02);
  assert.equal(at(0),1);assert.equal(at(9000),0);assert.equal(at(0,0,9000),0);
  const edge=Array.from({length:200},(_,i)=>at(i*30));
  assert.ok(edge.some(value=>value>.05&&value<.95),'soft at the edge');
  // The part of a hull behind its jump mouth is not there.
  assert.equal(hullOcclusion([{...row,cut:[1,0,0,1e5]}],{x:0,y:0,z:0},sun,.02),0);
});

test('a great hull darkens the ships behind it, never itself, and a small one darkens nobody',t=>{
  const {view,frame,ship,key}=fixture(t),pilot=ship('pilot',9000),wing=ship('wing',9400),great=ship('great',9000);
  great.root.position.addInPlace(direction('epsilon').scale(6000));great.root.metadata={hullId:'starfury'};
  const toward=direction('epsilon');great.root.rotation.y=Math.atan2(toward.x,toward.z)+Math.PI/2;
  for(let i=0;i<15;i++)frame(pilot);
  assert.equal(view.stats().exposure,1);
  great.root.metadata={hullId:'vorlon-planet-killer'};
  for(let i=0;i<15;i++)frame(pilot);
  assert.ok(view.stats().exposure<.25,'dark: '+view.stats().exposure);
  assert.ok(!pilot.hull.lightSources.includes(key));assert.ok(!wing.hull.lightSources.includes(key));assert.ok(great.hull.lightSources.includes(key));
  great.root.position.y+=20000;
  for(let i=0;i<15;i++)frame(pilot);
  assert.equal(view.stats().exposure,1);assert.ok(pilot.hull.lightSources.includes(key));
});

test('a great light tints the skylight on its own side and leaves it as it was',t=>{
  const {view,ship,fill}=fixture(t),pilot=ship('pilot',9000),glow={x:0,y:1,z:0,r:1,g:.5,b:.2,level:.8};
  const step=ride=>view.frame('epsilon',Vector3.ZeroReadOnly,pilot.root,.1,false,ride);
  step();const up=fill.diffuse.clone(),down=fill.groundColor.clone();
  for(let i=0;i<5;i++)step({glow});
  assert.ok(fill.diffuse.r+fill.groundColor.r>up.r+down.r+.5);assert.ok(fill.diffuse.r-up.r>fill.diffuse.b-up.b);
  step({glow:{...glow,level:0}});
  assert.deepEqual(fill.diffuse.asArray(),up.asArray());assert.deepEqual(fill.groundColor.asArray(),down.asArray());
});

test('hyperspace or recovery clear tags immediately and a system change copies its own stellar key',t=>{
  const {view,frame,ship,key,fill,eclipse}=fixture(t),pilot=ship('pilot',0);
  frame(pilot);
  assert.ok(view.stats().eclipseMeshes);
  frame(null);
  assert.equal(view.stats().exposure,1);
  assert.equal(view.stats().eclipseMeshes,0);
  assert.ok(pilot.hull.lightSources.includes(key));
  frame(pilot);
  assert.ok(view.stats().eclipseMeshes);
  key.direction.copyFrom(direction('sol').negate());key.diffuse.copyFrom(Color3.White());
  frame(null,'sol');
  assert.equal(view.stats().eclipseMeshes,0);
  assert.equal(view.stats().system,'sol');
  assert.ok(fill.intensity>.32);
  assert.deepEqual(eclipse.direction.asArray(),key.direction.asArray());
  assert.deepEqual(eclipse.diffuse.asArray(),key.diffuse.asArray());
});

test('a cool fill follows the shadowed flank as the system changes without adding another light',t=>{
  const {frame,ship,key,fill}=fixture(t),pilot=ship('pilot',4600);
  const count=pilot.root.getScene().lights.length;
  for(const system of ['epsilon','sol','wayfarer']){
    key.direction.copyFrom(direction(system).negate());
    frame(pilot,system);
    assert.ok(Vector3.Dot(fill.direction,key.direction)>0);
    assert.ok(fill.diffuse.b>fill.diffuse.r && fill.diffuse.r>fill.groundColor.r);
    assert.ok(fill.specular.b<fill.diffuse.b && fill.intensity<key.intensity);
    assert.equal(pilot.root.getScene().lights.length,count);
  }
});

test('shared hull paint gets one flight finish with glow off and running lights keep their own material',t=>{
  const {ship,lamp}=fixture(t),pilot=ship('pilot',4600),wing=ship('wing',4700);
  const scene=pilot.root.getScene(),glow=createWeaponGlow(scene);
  glow.setEnabled(false);
  const count=[scene.materials.length,scene.textures.length];
  glow.occlude(pilot.root);
  const paint=pilot.hull.material,plugin=paint.pluginManager.getPlugin('flight hull finish');
  assert.ok(plugin);
  glow.occlude(pilot.root);glow.occlude(wing.root);
  assert.equal(wing.hull.material.pluginManager.getPlugin('flight hull finish'),plugin);
  assert.ok(!lamp.pluginManager?.getPlugin('flight hull finish'));
  assert.deepEqual([scene.materials.length,scene.textures.length],count);
  pilot.root.dispose();wing.root.dispose();
  assert.equal(glow.occluders,0);
});

test('late and reparented meshes inherit the right key on the next frame without disturbing target tags',t=>{
  const {view,frame,ship,key,eclipse,lamp}=fixture(t),pilot=ship('pilot',3200),distant=ship('distant',4600);
  const targetMask=SCENE_LAYERS|TARGET_MODEL_LAYER;
  frame(pilot);
  assert.equal(view.stats().eclipseMeshes,1);

  const late=MeshBuilder.CreateBox('late LOD body',{},pilot.root.getScene());
  late.layerMask=targetMask;late.material=pilot.hull.material;late.parent=pilot.hull;
  frame(pilot);
  assert.equal(late.layerMask,targetMask|ECLIPSE_LIGHT_LAYER);
  assert.ok(late.lightSources.includes(eclipse));
  assert.equal(view.stats().eclipseMeshes,2);

  late.parent=distant.root;
  frame(pilot);
  assert.equal(late.layerMask,targetMask);
  assert.ok(late.lightSources.includes(key));
  late.parent=pilot.root;late.material=lamp;
  frame(pilot);
  assert.equal(late.layerMask,targetMask);
  late.material=pilot.hull.material;late.layerMask=0;
  frame(pilot);
  assert.equal(late.layerMask,0);
  late.layerMask=targetMask;
  frame(pilot);
  assert.equal(late.layerMask,targetMask|ECLIPSE_LIGHT_LAYER);
  late.dispose();
  frame(pilot);
  assert.equal(view.stats().eclipseMeshes,1);
});
