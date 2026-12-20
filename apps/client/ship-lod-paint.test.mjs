import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {battlecrabLimbs} from '../../packages/sim/shadow-vessel.mjs';
import {battlecrabLimb} from './battlecrab-limb.js';
import {createWhiteStar} from './white-star.js';
import {createVorlonTransport} from './vorlon-ships.js';
import {createMaximus} from './maximus.js';
import {createShipLod} from './ship-lod.js';
import {distantPaint} from './ship-lod-paint.mjs';
import {lodTextureColour} from './ship-lod-colours.mjs';

test('middle meshes bake distinct pearl and silver bands without extra passes or texture reads',async t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>engine.dispose());
  engine.getCaps().instancedArrays=true;
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},
  })});
  const camera={position:{x:0,y:0,z:-1100},fov:.88};
  const lod=createShipLod(scene,camera);
  lod.setEnabled('mid');
  const white=createWhiteStar(scene),shadow=new TransformNode('battlecrab',scene);
  // Use the real long fork directly. The full builder imports Vite-only textures.
  const fork=battlecrabLimb(scene,battlecrabLimbs[0],1);
  fork.parent=shadow;fork.material=new StandardMaterial('shadow membrane',scene);
  let reads=0;
  for(const mesh of white.getChildMeshes()){
    const texture=mesh.material.diffuseTexture;
    if(texture)texture.readPixels=()=>{reads++;return null;};
  }
  for(const [root,id] of [[white,'white-star'],[shadow,'shadow-vessel']]){
    lod.track(root,id+':'+id);lod.update(root);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(lod.update(root),'mid');
    const meshes=root.getChildMeshes().filter(mesh=>mesh.isVisible);
    assert.ok(meshes.length>0 && meshes.length<=2);
    const body=meshes.find(mesh=>mesh.material.name==='ship lod body');
    const colours=body.getVerticesData('color');
    const blue=colours.filter((_,i)=>i%4===2);
    assert.ok(Math.max(...blue)-Math.min(...blue)>.15);
    assert.ok(colours.every(v=>v>=0 && v<=1));
    assert.equal(lod.update(root,{exempt:true}),'near');
  }
  assert.equal(reads,0);
  assert.equal(distantPaint('shadow slicer'),null);
  lod.dispose();
});

test('distant Vorlon transports reuse one body immediately without a GPU readback',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>engine.dispose());
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},
  })});
  const lod=createShipLod(scene,{position:{x:0,y:0,z:-8000},fov:.88});
  lod.setEnabled('mid');
  let reads=0;
  function build(){
    const root=createVorlonTransport(scene);
    for(const mesh of root.getChildMeshes()){
      const texture=mesh.material?.diffuseTexture;
      if(texture)texture.readPixels=()=>{reads++;return null;};
    }
    lod.track(root,'vorlon-transport:vorlon-transport');
    assert.equal(lod.update(root),'mid');
    const body=root.getChildMeshes().find(m=>m.material.name==='ship lod body');
    return {root,body};
  }
  const a=build(),b=build();
  assert.equal(a.body.geometry,b.body.geometry);
  assert.equal(lod.stats().templates,1);
  assert.equal(reads,0);
  const colours=b.body.getVerticesData('color');
  assert.ok(colours.some((v,i)=>i%4===1 && v>colours[i-1] && v>colours[i+1]*2));
  a.root.dispose();
  assert.ok(b.body.getTotalVertices()>0);
  lod.dispose();
});

test('paints with matching labels preserve distinct hybrid and original plating',()=>{
  const tile={name:'Omega plating panels'};
  const normal=lodTextureColour(tile,'omega:omega'),hybrid=lodTextureColour(tile,'omega-hybrid:omega-hybrid');
  assert.ok(hybrid.every((v,i)=>v<normal[i]));
  const civil={name:'Civil rust plating panels'};
  assert.notDeepEqual(lodTextureColour(civil,'lantern:lantern'),lodTextureColour(civil,'meridian:meridian'));
});

test('the Maximus retains its wing paint and silhouette in a shared middle model',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const document=globalThis.document;
  const context={
    clearRect(){},drawImage(){},fillRect(){},
    createLinearGradient(){return {addColorStop(){}};},
  };
  globalThis.document={createElement:()=>({getContext:()=>context}),removeEventListener(){}};
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>context});
  const camera={position:{x:0,y:0,z:-3300},fov:.88};
  const lod=createShipLod(scene,camera);
  t.after(()=>{
    lod.dispose();engine.dispose();
    if(document===undefined)delete globalThis.document;
    else globalThis.document=document;
  });

  const ship=createMaximus(scene,'Maximus');
  const full=ship.getChildMeshes();
  const fullVertices=full.reduce((n,mesh)=>n+mesh.getTotalVertices(),0);
  lod.track(ship,'maximus:maximus');
  assert.equal(lod.update(ship),'near');
  camera.position.z=-5000;
  assert.equal(lod.update(ship),'mid');
  const middle=ship.getChildMeshes().filter(mesh=>mesh.isVisible);
  const body=middle.find(mesh=>mesh.material.name==='ship lod body');
  const {minimum,maximum}=body.getBoundingInfo().boundingBox;
  const {min,max}=ship.getHierarchyBoundingVectors(true,mesh=>full.includes(mesh));
  assert.ok(maximum.x-minimum.x>(max.x-min.x)*.95);
  assert.equal(middle.length,2);
  assert.ok(middle.reduce((n,mesh)=>n+mesh.getTotalVertices(),0)<fullVertices/2);

  const positions=body.getVerticesData('position'),colours=body.getVerticesData('color');
  for(const sign of [-1,1]){
    const hasWingPaint=matches=>colours.some((r,i)=>i%4===0 && sign*positions[i/4*3]>15 && matches(r,colours[i+1],colours[i+2]));
    assert.ok(hasWingPaint((r,g,b)=>r>.3 && b>.3 && g<r*.7),'plum wing plating');
    assert.ok(hasWingPaint((r,g,b)=>r>.65 && r>g && g>b),'gold wing plating');
  }
  const second=createMaximus(scene,'Second Maximus');
  lod.track(second,'maximus:maximus');
  assert.equal(lod.update(second),'mid');
  assert.equal(second.getChildMeshes().find(mesh=>mesh.material===body.material).geometry,body.geometry);
  assert.equal(lod.stats().templates,1);
  assert.equal(scene.getTransformNodeByName('Maximus middle source'),null);
  camera.position.z=-3300;
  assert.equal(lod.update(ship),'near');
});
