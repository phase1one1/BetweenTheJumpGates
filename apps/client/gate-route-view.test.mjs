import assert from 'node:assert/strict';
import test from 'node:test';
import {gateLabelScale,gateLabelPixels,gateLabelClear} from './gate-route-view.js';

// Screen height in pixels of the label plane (base height 52.5 world units) at a given distance and scale.
function pixelsFor(scale,distance,fov,viewportHeight) {
  const worldHeight=52.5*scale;
  return worldHeight*viewportHeight/(2*distance*Math.tan(fov/2));
}

test('gate label keeps the same on-screen height at near and far distances',()=>{
  const fov=.88,viewport=900;
  for(const distance of [200,450,1000,2500]){
    const scale=gateLabelScale(distance,fov,viewport);
    assert.ok(Math.abs(pixelsFor(scale,distance,fov,viewport)-gateLabelPixels)<1e-6,`distance ${distance}`);
  }
});

test('gate label scale is clamped to a bounded range',()=>{
  assert.equal(gateLabelScale(1e9,.88,900),20);
  assert.equal(gateLabelScale(1e-3,.88,900),.05);
});

test('the gate label gives way to the reticle block without covering it or jumping',()=>{
  const block={left:590,right:690,top:300,bottom:385},pivot=380;
  const place=(x,y)=>gateLabelClear({x,y,width:352,height:44},block,pivot,100);
  assert.deepEqual(place(640,200),{y:200,alpha:1},'clear above: untouched');
  assert.deepEqual(place(1000,330),{y:330,alpha:1},'clear to the side: untouched');
  assert.ok(place(640,330).y+22<block.top && place(640,330).alpha===1,'lifted clear');
  assert.ok(place(640,420).y-22>block.bottom,'pushed under when steered below the reticle');
  // Sweep across every edge a pixel at a time: visible labels never cover the block, and nothing steps.
  for(let x=200;x<=1080;x+=4) {
    let last=place(x,150);
    for(let y=151;y<=520;y++) {
      const now=place(x,y);
      assert.ok(Math.abs(now.alpha-last.alpha)<.1,'opacity steps at '+x+','+y);
      if(now.alpha>0 && last.alpha>0)assert.ok(Math.abs(now.y-last.y)*Math.min(now.alpha,last.alpha)<14,'label jumps at '+x+','+y);
      if(now.alpha===1 && Math.abs(x-640)<=226)assert.ok(now.y+22<=block.top || now.y-22>=block.bottom,'covers the reticle at '+x+','+y);
      last=now;
    }
  }
  assert.equal(gateLabelClear({x:640,y:150,width:352,height:44},{...block,top:110},pivot,100).alpha,0,'no room above: hidden');
});
