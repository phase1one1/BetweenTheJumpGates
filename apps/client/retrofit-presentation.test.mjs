import test from 'node:test';
import assert from 'node:assert/strict';
import {retrofitCapacity,retrofitPrice} from './retrofit-presentation.mjs';

test('retrofit preview adds permanent frame mass to fitted capacity',()=>{
  const fit={massKg:900,hull:{outfitMassKg:1000}};
  assert.deepEqual(retrofitCapacity(fit,{massKg:85}),{resultingKg:985,capacityKg:1000,overKg:0});
  assert.deepEqual(retrofitCapacity(fit,{massKg:100}),{resultingKg:1000,capacityKg:1000,overKg:0});
  assert.deepEqual(retrofitCapacity(fit,{massKg:125}),{resultingKg:1025,capacityKg:1000,overKg:25});
});

test('test mode displays the server-authorized zero-credit retrofit price',()=>{
  assert.equal(retrofitPrice({price:260},false),260);
  assert.equal(retrofitPrice({price:260},true),0);
});
