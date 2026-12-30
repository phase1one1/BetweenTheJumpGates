import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';

// The painted funnel is a picture file the bundler turns into an address.
register('data:text/javascript,'+encodeURIComponent("export async function load(url,context,next){return url.includes('.jpg')?{format:'module',source:'export default \"painting\"',shortCircuit:true}:next(url,context);}"));
const {createVortexFx}=await import('./vortex-fx.js');

test('jump point meshes are reused, the spare ones are bounded and the mouths are reported',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const gradient={addColorStop(){}};
  const context=new Proxy({createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)})},
    {get:(target,key)=>key in target?target[key]:()=>{},set:()=>true});
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>context})};
  globalThis.Image=class{set src(value){}};
  class Painted extends Texture{constructor(name,size,s){super(null,s);this.name=name;}getContext(){return context;}update(){}}
  t.after(()=>{delete globalThis.document;delete globalThis.Image;scene.dispose();engine.dispose();});
  const B={DynamicTexture:Painted,StandardMaterial,Color3,MeshBuilder,Mesh,TransformNode,Engine:{ALPHA_ADD:Constants.ALPHA_ADD}};
  const fx=createVortexFx(B,scene);
  const openings=(n,first)=>({traffic:Array.from({length:n},(_,i)=>({id:first+i,vortex:{kind:'depart',age:1,radius:50,x:i*500,y:0,z:1000}}))});
  fx.sync(openings(6,'a'),new Map(),1);
  assert.equal(fx.liveCount(),6);
  assert.equal(fx.mouths([]).length,6);
  fx.sync(openings(0,'a'),new Map(),2);fx.sync(openings(0,'a'),new Map(),10);
  assert.equal(fx.liveCount(),0);
  assert.equal(fx.spareCount(),4);
  assert.deepEqual(fx.mouths([]),[]);
  const meshes=scene.meshes.length;
  fx.sync(openings(4,'b'),new Map(),11);
  assert.equal(scene.meshes.length,meshes);
  assert.equal(fx.spareCount(),0);
  assert.ok(fx.mouths([])[0].radius>0);
  fx.dispose();
  assert.equal(scene.meshes.length,0);
});
