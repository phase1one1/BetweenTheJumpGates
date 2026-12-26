import test from 'node:test';
import assert from 'node:assert/strict';
import {distantPixel,beamLayers,sizeBeam,beamStyle,sheathWidth,sizePulse} from './beam-range.mjs';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createWeaponShotFactory} from './weapon-shot-models.js';

test('fleet beams, player lances and graded fits retain distinct family profiles',()=>{
  const family=id=>{
    assert.equal(weapons[id].primitive,'beam',id);
    return beamStyle(id,weapons[id]);
  };
  const coherent=family('rangerNeutron'),organic=family('vorlonLance'),cutter=family('shadowSlicer');
  const earth=family('omegaLaser'),narn=family('gquanLaser'),centauri=family('octurionLaser');
  assert.equal(new Set([coherent,organic,cutter,earth,narn,centauri]).size,6);
  assert.equal(family('b5GridHeavyLaser'),earth);
  assert.equal(family('thentusLaser'),narn);
  for(const id of ['rangerPatrolNeutron','sharlinNeutron','torothaFusion','rangerNeutronHead_eWeapon'])assert.equal(family(id),coherent);
  for(const id of ['vorlonFighterBeam','vorlonTransportBeam','vorlonLanceHead_eWeapon'])assert.equal(family(id),organic);
  for(const id of ['shadowRay','shadowFighterRay','shadowFighterCut','darkShipBeam'])assert.equal(family(id),cutter);
  const pixel=distantPixel(view(),point(2200));
  for(const style of [organic,cutter]){
    assert.ok(sheathWidth(style,5)/pixel>=6,'room for characteristic edges on the narrow fighter beams');
    assert.ok(sheathWidth(style,8)/pixel<10,'outer gas stays bounded on the wider lances');
  }
});

// Look down +X from x=1000, to catch accidentally using world Z or radial distance.
function view(height=720,fov=.88){
  const m=new Float32Array(16);
  m[2]=1;m[14]=-1000;
  return {activeCamera:{fov,getViewMatrix:()=>({m})},getEngine:()=>({getRenderHeight:()=>height})};
}
const point=(depth,z=0)=>({x:1000+depth,y:0,z});
const layer=()=>({scaling:{x:1,y:1,z:1}});

test('beam width follows view depth and render resolution with a bounded far limit',()=>{
  const scene=view();
  assert.equal(distantPixel(scene,point(20),point(5900)),0);
  assert.equal(distantPixel(scene,point(5900),point(20)),0);
  assert.equal(distantPixel(scene,point(-10)),0);
  assert.equal(distantPixel(scene,point(2000,1000)),distantPixel(scene,point(2000)));
  const pixel=distantPixel(scene,point(2000));
  assert.ok(Math.abs(distantPixel(scene,point(6000))-pixel*3)<1e-6);
  assert.equal(distantPixel(view(1440),point(2000)),pixel/2);
  assert.ok(distantPixel(view(720,.44),point(2000))<pixel);
  assert.ok(Math.abs(distantPixel(scene,point(12000))-pixel*6)<1e-6,'fire is still a pixel wide where a battle first comes into sight');
  assert.equal(distantPixel(scene,point(24000)),distantPixel(scene,point(14000)));
  assert.ok(distantPixel(view(180),point(6000))<pixel*4);
});

test('core and sheath have independent floors and a reused shot recovers its authored width',()=>{
  const layers=beamLayers(layer(),layer(),layer(),1,3,21,true,true);
  const scene=view();
  sizeBeam(layers,distantPixel(scene,point(2000)));
  assert.ok(layers.core.scaling.x>1);
  assert.equal(layers.sheath.scaling.x,1,'native gas envelope is already broad enough');
  sizeBeam(layers,distantPixel(scene,point(6000)));
  assert.ok(layers.core.scaling.x>layers.body.scaling.x);
  assert.ok(layers.body.scaling.x>layers.sheath.scaling.x);
  assert.ok(layers.sheath.scaling.x>1);
  sizeBeam(layers,0);
  for(const mesh of [layers.core,layers.body,layers.sheath])assert.deepEqual(mesh.scaling,layer().scaling);
});

test('an energy bolt reads at 3 and 6 km and resets its dimensions when reused nearby',t=>{
  const engine=new NullEngine(),flight=new Scene(engine);
  t.after(()=>{flight.dispose();engine.dispose();});
  const mesh=createWeaponShotFactory(flight)({weaponId:'pulse',primitive:weapons.pulse.primitive,kind:'energy'});
  const scene=view(),{diameter,length}=mesh.metadata.pulse;
  for(const distance of [3000,6000]){
    const pixel=distantPixel(scene,point(distance));
    sizePulse(mesh,pixel);
    assert.ok(diameter*mesh.scaling.x/pixel>=1.5);
    assert.equal(mesh.scaling.y,mesh.scaling.x);
    assert.ok(length*mesh.scaling.z/pixel>=3);
  }
  sizePulse(mesh,distantPixel(scene,point(500)));
  assert.deepEqual([mesh.scaling.x,mesh.scaling.y,mesh.scaling.z],[1,1,1]);
});
