import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SCENE_LAYERS,HYPER_LAYER,TARGET_MODEL_LAYER,ECLIPSE_LIGHT_LAYER} from './render-layers.mjs';

// The black box behind a targeted ship in a hyperspace fight (owner 2026-12-05): the target card's camera shared the hyperspace layer bit,
// and the flight camera adds that bit in a fight, so it drew the card's backdrop plane in the 3D view.
test('private camera layers are distinct bits outside the scene layers', () => {
  const bits=[HYPER_LAYER,TARGET_MODEL_LAYER];
  for(const bit of bits){
    assert.equal(bit & SCENE_LAYERS,0);
    assert.equal(bit & (bit-1),0,'one bit');
  }
  assert.equal(HYPER_LAYER & TARGET_MODEL_LAYER,0);
});

test('eclipse light membership reserves a bit that no camera uses', () => {
  assert.equal(ECLIPSE_LIGHT_LAYER & (SCENE_LAYERS | HYPER_LAYER | TARGET_MODEL_LAYER),0);
  assert.equal(ECLIPSE_LIGHT_LAYER & (ECLIPSE_LIGHT_LAYER-1),0);
});

test('the hyperspace scene and the target model take their bits from render-layers', () => {
  const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
  assert.match(read('./hyperspace-scene.js'),/hyperLayer = HYPER_LAYER/);
  assert.match(read('./target-model.js'),/BIT=TARGET_MODEL_LAYER/);
  for(const file of ['./hyperspace-scene.js','./target-model.js'])assert.doesNotMatch(read(file),/0x[12]0000000/,file+' hard-codes a layer bit');
});
