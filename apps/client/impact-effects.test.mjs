import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createImpactEffects} from './impact-effects.js';

// Sample the painted region in the original tile coordinates. The visible
// filaments and rim must remain covered even halfway between octagon corners.
function checkCoverage(mesh,ring){
  const p=mesh.getVerticesData('position'),uv=mesh.getVerticesData('uv'),indices=mesh.getIndices();
  const cross=(a,b,x,y)=>(p[3*b]-p[3*a])*(y-p[3*a+1])-(p[3*b+1]-p[3*a+1])*(x-p[3*a]);
  let area=0;
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=indices.slice(i,i+3);
    area+=Math.abs(cross(a,b,p[3*c],p[3*c+1]))/2;
  }
  assert.ok(area<3,'skip at least a quarter of the transparent square');
  for(let i=0;i<uv.length;i++)assert.ok(Math.abs(uv[i]-(1+p[Math.floor(i/2)*3+i%2])/2)<1e-6);
  for(const radius of ring?[.78*63/64,63/64]:[0,51/64]){
    for(let j=0;j<64;j++){
      const x=radius*Math.cos(j*Math.PI/32),y=radius*Math.sin(j*Math.PI/32);
      let covered=false;
      for(let i=0;i<indices.length;i+=3){
        const [a,b,c]=indices.slice(i,i+3);
        if(Math.min(cross(a,b,x,y),cross(b,c,x,y),cross(c,a,x,y))>=-1e-6){covered=true;break;}
      }
      assert.ok(covered,mesh.name+' covers painted area');
    }
  }
}

test('faction shield hits share painted canvases and retain distinct colours across bursts',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>{scene.dispose();engine.dispose();});
  // Track painting on the actual texture used by each mesh. A cloned canvas
  // inherits a texture name and size, but starts with no image.
  engine.createCanvas=(width,height)=>{
    const ctx={
      clearRect(){},createRadialGradient:()=>({addColorStop(){}}),
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},
      beginPath(){},moveTo(){},lineTo(){},stroke(){this.arcs=true;},fillRect(){this.painted=true;},
    };
    return {width,height,getContext:()=>ctx};
  };
  const effects=createImpactEffects(scene,()=>null),textures=scene.textures.length;
  const burst=n=>{
    const impacts=['earth','minbari','shadow'].map((targetFaction,i)=>({
      id:n*10+i,x:i,y:0,z:0,weaponId:'pulse',layer:'shield',targetFaction,
    }));
    effects.sync({tick:n*30,systemId:'epsilon',impacts},n);
    for(const name of ['contact flash','impact pressure rim']){
      const meshes=scene.meshes.filter(m=>m.name===name),mats=meshes.map(m=>m.material);
      assert.equal(mats.length,impacts.length);
      assert.equal(new Set(meshes.map(m=>m.geometry)).size,1);
      checkCoverage(meshes[0],name==='impact pressure rim');
      assert.equal(new Set(mats.map(m=>m.emissiveColor.toHexString())).size,impacts.length);
      assert.equal(new Set(mats.map(m=>m.diffuseTexture)).size,1);
      const ctx=mats[0].diffuseTexture.getContext();
      assert.ok(ctx.painted);
      if(name==='contact flash')assert.ok(ctx.arcs);
    }
    effects.frame(n+1);
    assert.equal(scene.meshes.length,0);
    assert.equal(scene.geometries.length,0);
    assert.equal(scene.textures.length,textures);
  };
  burst(1);
  const warmed=scene.materials.length;
  burst(2);
  assert.equal(scene.materials.length,warmed);
});
