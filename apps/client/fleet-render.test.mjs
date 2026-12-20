import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {fleetFits} from '../../packages/sim/fleet-roster.mjs';
import {createNpcAttachments} from './npc-attachments.js';
import {createFleetBatteryEffects} from './fleet-battery-effects.js';
import {createWeaponGlow} from './weapon-glow.js';
import {warmFleetShaders} from './fleet-shader-warmup.js';

function setup(t){
  const engine=new NullEngine();
  t.after(()=>engine.dispose());
  return new Scene(engine);
}

test('mission fleets publish every contact immediately and attach distant hulls over successive frames',t=>{
  const scene=setup(t),traffic=new Map(),seen=[];
  const queue=createNpcAttachments(scene,{
    build:(roots,ship)=>new TransformNode(ship.id,scene),
    update:(roots,root,ship)=>seen.push(ship.id),
  });
  const ranks={pilot:{x:0,y:0,z:0},critical:new Set(['critical']),detonated:new Set(),selected:'selected',focus:['focus']};
  const row=(id,z)=>({id,name:id,x:0,y:0,z,missionEntity:true,hull:fleetFits.sharlin.hull,hullId:'sharlin'});
  const fleet=Array.from({length:30},(_,i)=>row('fleet-'+i,3000+i*90));
  const priority=['near','selected','focus','critical'].map((id,i)=>row(id,i?20000:150));
  queue.sync(traffic,[...fleet,...priority],ranks);
  assert.deepEqual(seen,priority.map(s=>s.id));
  assert.equal(traffic.size,fleet.length+priority.length);
  for(const ship of fleet){
    const root=traffic.get(ship.id);
    assert.ok(root.isEnabled() && !root.getChildMeshes().length);
    assert.equal(root.metadata.hullId,ship.hullId);
    assert.equal(root.getAbsolutePosition().z,ship.z);
  }
  const before=queue.stats().pending;
  const gone=traffic.get('fleet-20');
  queue.frame(ranks.pilot,'fleet-29',['fleet-28']);
  assert.ok(queue.stats().pending>0 && queue.stats().pending<before);
  assert.ok(seen.includes('fleet-29') && seen.includes('fleet-28') && seen.includes('fleet-0'));
  fleet[18].z=1200;
  queue.sync(traffic,fleet.filter(s=>s.id!=='fleet-20'),ranks);
  assert.ok(gone.isDisposed());
  for(let i=0;i<fleet.length && queue.stats().pending;i++)queue.frame(ranks.pilot);
  assert.equal(queue.stats().pending,0);
  assert.equal(traffic.get('fleet-18').position.z,1200);
  assert.ok(!seen.includes('fleet-20'));
  queue.sync(traffic,[],ranks);
  assert.equal(scene.transformNodes.length,0);
});

test('discharges reuse the same geometry and local light, including across the fade',t=>{
  const scene=setup(t),fx=createFleetBatteryEffects(scene);
  const root=new TransformNode('warship',scene);
  root.metadata={hullId:'omega'};
  const plate=CreateBox('plate',{},scene),other=CreateBox('other hull',{},scene);
  plate.parent=root;
  plate.material=new StandardMaterial('plating',scene);
  const shot={sourceHullId:'omega',weaponId:fleetFits.omega.weapon,muzzle:fleetFits.omega.battery[0].offset};
  const fire=id=>fx.frame([{...shot,id}],()=>root,.05);
  const fade=()=>{for(let i=0;i<8;i++)fx.frame([],()=>root,.1);};
  fire('late join');
  root.metadata.pendingHull=true;
  fire('still waiting for the hull');
  assert.equal(scene.getMeshByName('firing aperture'),null);
  root.metadata.pendingHull=false;
  assert.equal(scene.lights.length,0);
  fire('first');
  const core=scene.getMeshByName('firing aperture'),spill=scene.lights[0];
  assert.ok(core.isEnabled() && spill.intensity>0);
  assert.ok(plate.lightSources.includes(spill) && !other.lightSources.includes(spill));
  fade();
  assert.ok(!core.isEnabled() && !core.parent && spill.intensity===0);
  assert.ok(plate.lightSources.includes(spill));
  fire('next');
  assert.equal(scene.lights.length,1);
  assert.ok(core.parent===root && core.isEnabled() && spill.intensity>0);
  root.dispose();
  fade();
  assert.equal(scene.lights.length,0);
  fx.reset();
  assert.deepEqual(scene.meshes,[other]);
});

test('prewarm retains hull, flyover, glow, scorch and arrival variants in isolation',async t=>{
  const scene=setup(t),engine=scene.getEngine(),glow=createWeaponGlow(scene);
  // The null engine has no GPU upload to complete or hardware caps to query.
  const upload=engine.createRawTexture.bind(engine);
  engine.createRawTexture=(...args)=>Object.assign(upload(...args),{isReady:true});
  Object.assign(engine.getCaps(),{standardDerivatives:true,instancedArrays:true});
  const before=[scene.meshes.length,scene.materials.length,scene.lights.length,engine.scenes.length];
  const effects=new Set(),create=engine.createEffect.bind(engine);
  engine.createEffect=(...args)=>{
    const effect=create(...args);
    effects.add(effect);
    return effect;
  };
  const stats=await warmFleetShaders(scene,glow.layer);
  const defines=[...effects].map(e=>e.defines);
  assert.ok(defines.some(d=>d.includes('VERTEXALPHA') && d.includes('GLOW')));
  assert.ok(defines.some(d=>d.includes('VERTEXALPHA') && d.includes('VERTEXCOLOR') && !d.includes('LIGHT0')));
  assert.ok(defines.some(d=>d.includes('INSTANCES') && d.includes('BUMP') && d.includes('VERTEXCOLOR')));
  const decals=defines.filter(d=>d.includes('ALPHAFROMDIFFUSE') && !d.includes('GATECUT'));
  for(const count of [3,4]){
    const lit=decals.filter(d=>d.includes('LIGHTCOUNT '+count) && d.includes('POINTLIGHT2'));
    assert.ok(lit.some(d=>d.includes('EMISSIVEASILLUMINATION')),'heated decal with '+count+' lights');
    assert.ok(lit.some(d=>!d.includes('EMISSIVEASILLUMINATION')),'cooled decal with '+count+' lights');
  }
  const hulls=defines.filter(d=>d.includes('HULLCOAT') && d.includes('GATECUT') && d.includes('ALPHABLEND'));
  const flyover=hulls.filter(d=>d.includes('FLYOVER') && d.includes('POINTLIGHT3'));
  assert.ok(flyover.some(d=>d.includes('DIFFUSEDIRECTUV 1')));
  assert.ok(flyover.some(d=>d.includes('DIFFUSEDIRECTUV 0')));
  assert.ok(hulls.some(d=>d.includes('LIGHTCOUNT 3')));
  assert.ok(hulls.some(d=>d.includes('LIGHTCOUNT 4') && d.includes('POINTLIGHT3')));
  assert.ok(stats().variants.every(v=>v.evicted===false));
  assert.deepEqual([scene.meshes.length,scene.materials.length,scene.lights.length,engine.scenes.length],before);
});
