// The parts of the mission scenery that can run without a renderer: how a row of windows and a lamp are lit, and which ships fade away.
import test from 'node:test';
import assert from 'node:assert/strict';
import {flashLight,paneLight} from './port-lights-view.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createVorlonTransport} from './vorlon-ships.js';
import {createHullTemplates} from './hull-templates.js';
import {cloneWreckTree} from './capital-breakup.js';
import {createShadowFade,fadeAt,fadesAway} from './shadow-fade.js';
import {createVortexPlayback} from './vortex-playback.mjs';
import {VORTEX_HOLD_SECONDS} from '../../packages/sim/jump-fx.mjs';

test('a sweep whitens the windows one after another and leaves every one of them dark',()=>{
  const row={lit:false,color:'warm',play:{kind:'sweep',seconds:4,from:true}},bright=(at,age)=>paneLight(row,at,age)[0];
  assert.equal(bright(1,1),1,'the far end is still lit as before');
  assert.ok(bright(.25,1.05)>1.4&&paneLight(row,.25,1.05)[1]===1,'the flash is white where it is');
  assert.ok(bright(0,1)<.05,'black behind it');
  for(const at of [0,.5,1])assert.equal(bright(at,9),0);
});
test('a flash signal shows as many flashes as were asked for, with dark between them, even or uneven',()=>{
  for(const uneven of [undefined,true])for(const times of [1,3,9]){
    let count=0,was=false;
    for(let age=0;age<times*.6;age+=.01){const lit=flashLight({times,seconds:.6,uneven},age)>.5;if(lit&&!was)count++;was=lit;}
    assert.equal(count,times);assert.equal(flashLight({times,seconds:.6,uneven},times*.6+.01),null);
  }
});
// The Shadow hull's own builder needs the bundler (fleet-paint.js), so a real hull that loads here stands in: what matters is the sharing.
test('a hull that shares its instances is drawn fainter while its sister ship stays solid, and it comes back whole if it does not leave after all',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);engine.getCaps().instancedArrays=true;t.after(()=>engine.dispose());
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})});
  const templates=createHullTemplates(scene,(scene,id,name)=>createVorlonTransport(scene,name)),leaving=templates.fleetHull('shadow-vessel','leaving'),staying=templates.fleetHull('shadow-vessel','staying');
  const drawn=root=>root.getChildMeshes().filter(mesh=>mesh.isEnabled()&&mesh.isVisible&&mesh.getTotalVertices()>0),before=drawn(leaving).length;
  assert.ok(before>0&&drawn(leaving).some(mesh=>mesh.isAnInstance),'the ships of this class share instances');
  const fade=createShadowFade({modelFor:id=>({leaving,staying})[id],cloneTree:cloneWreckTree});
  const state=age=>({traffic:[{id:'leaving',hullId:'shadow-vessel',...(age!==undefined&&{vortex:{kind:'depart',age}})},{id:'staying',hullId:'shadow-vessel'}]});
  let last=1;
  for(const age of [.5,.9,1.3]){
    fade.sync(state(age),age);fade.frame(age);
    const meshes=drawn(leaving);assert.equal(meshes.length,before);
    assert.ok(meshes.every(mesh=>!mesh.isAnInstance&&mesh.visibility>0&&mesh.visibility<last),'every part is fainter at '+age);last=meshes[0].visibility;
    assert.ok(drawn(staying).length===before&&drawn(staying).every(mesh=>mesh.visibility===1));
  }
  fade.sync(state(2),2);fade.frame(2);assert.equal(drawn(leaving).length,0,'gone');
  fade.sync(state(),3);assert.equal(drawn(leaving).length,before);assert.ok(drawn(leaving).every(mesh=>mesh.visibility===1));assert.equal(fade.active(),false);
});
test('only a Shadow ship that leaves by itself fades, it is gone before the server removes it, and no jump point sounds',()=>{
  const row=(hullId,vortex)=>({id:'x',hullId,vortex:{kind:'depart',age:.2,radius:200,x:0,y:0,z:100,...vortex}});
  assert.equal(fadesAway(row('shadow-vessel')),true);
  assert.equal(fadesAway(row('shadow-vessel',{kind:'arrive'})),false);
  assert.equal(fadesAway(row('shadow-scout',{shared:'lead'})),false);
  assert.equal(fadesAway(row('white-star')),false);assert.equal(fadesAway({hullId:'shadow-vessel'}),false);
  assert.equal(fadeAt(0),1);assert.equal(fadeAt(VORTEX_HOLD_SECONDS),0);
  const sounds=hullId=>{const asked=[];
    createVortexPlayback({state:'running',currentTime:1},null,{bufferFor:id=>(asked.push(id),null)}).update({systemId:'sol',traffic:[row(hullId)]},{id:'p',x:0,y:0,z:0,yaw:0,pitch:0});
    return asked;};
  assert.deepEqual(sounds('shadow-vessel'),[]);assert.deepEqual(sounds('white-star'),['vortex.depart']);
});
