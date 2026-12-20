import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNKS,HOT_CHUNKS,VARIANTS,CORE_END,layoutChunks,chunkDistance,chunkScale,nearFlags,needsRepartition} from './body-strike-layout.js';
import {planetBody} from '../../packages/sim/planet-flight.mjs';

const R=planetBody.radius,chunks=layoutChunks(R);

test('the layout is deterministic, capped and uses every rock variant',()=>{
  assert.equal(chunks.length,CHUNKS+HOT_CHUNKS);
  assert.deepEqual(layoutChunks(R),chunks);
  assert.equal(chunks.filter(chunk=>chunk.hot).length,HOT_CHUNKS);
  for(let v=0;v<VARIANTS;v++)assert.ok(chunks.some(chunk=>!chunk.hot&&chunk.variant===v));
  for(const chunk of chunks)assert.ok(Math.abs(Math.hypot(chunk.dx,chunk.dy,chunk.dz)-1)<1e-9);
});

test('many small pieces, few large, and every rock ends clear of the remnant core',()=>{
  const sizes=chunks.filter(chunk=>!chunk.hot).map(chunk=>chunk.size/R).sort((a,b)=>a-b),median=sizes[sizes.length>>1];
  assert.ok(median<sizes.at(-1)/3,'a skewed distribution: the median is far below the largest');
  assert.ok(sizes.at(-1)<.06);
  for(const chunk of chunks){
    const edge=chunkDistance(chunk,1,R)-chunkScale(chunk,1)*1.2;
    assert.ok(edge>R*CORE_END*(chunk.hot?1.05:1.1),'a piece does not sit inside the core (hot pieces hug it)');
    assert.ok(chunkDistance(chunk,1,R)>chunkDistance(chunk,0,R)-1e-6,'the shell only grows');
  }
});

test('near pieces are those within 20 rock radii of the camera; a far camera has none',()=>{
  const far=nearFlags(chunks,1,R,{x:R*40,y:0,z:0});
  assert.equal(far.reduce((a,b)=>a+b,0),0);
  const small=chunks.findIndex(chunk=>!chunk.hot),d=chunkDistance(chunks[small],1,R),c=chunks[small];
  const camera={x:c.dx*d+chunkScale(c,1)*5,y:c.dy*d,z:c.dz*d};
  const flags=nearFlags(chunks,1,R,camera);
  assert.equal(flags[small],1);
  assert.ok(flags.reduce((a,b)=>a+b,0)<chunks.length/4,'the camera among the rocks does not make the whole field near');
});

test('the partition is redone only after the camera moved, or time passed',()=>{
  const last={x:0,y:0,z:0,at:10};
  assert.equal(needsRepartition(null,{x:0,y:0,z:0},10),true);
  assert.equal(needsRepartition(last,{x:20,y:0,z:0},10.1),false);
  assert.equal(needsRepartition(last,{x:200,y:0,z:0},10.1),true);
  assert.equal(needsRepartition(last,{x:0,y:0,z:0},10.6),true);
});
