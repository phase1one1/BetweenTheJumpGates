import assert from 'node:assert/strict';
import test from 'node:test';
import {gateLabelScale,gateLabelPixels} from './gate-route-view.js';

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
