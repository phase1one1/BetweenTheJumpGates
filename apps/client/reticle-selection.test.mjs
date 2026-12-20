import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nearestInView} from './reticle-selection.mjs';

test('aim selection uses the offset gun sight and only considers on-screen contacts', () => {
  const sight={x:120,y:65}, size=[200,150];
  const center={x:100,y:75}, offAxis={x:138,y:64}, rear={...sight,behind:true};
  const invisible=[null,rear,{x:201,y:65},{x:120,y:-1}];
  const choose=items=>nearestInView(items,item=>item,sight,...size);
  assert.equal(choose([...invisible,center,offAxis]),offAxis);
  assert.equal(choose(invisible),undefined);
});
