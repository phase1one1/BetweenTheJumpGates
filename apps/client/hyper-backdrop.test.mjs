import assert from 'node:assert/strict';
import {test} from 'node:test';
import {hyperSceneWanted} from './hyper-backdrop.mjs';

test('the hyperspace backdrop stays while a downed pilot is still held by the ambush world',()=>{
  const view={state:'lane',combat:{active:true}};
  assert.equal(hyperSceneWanted({view,defeatPhase:'critical',fight:true}),true);
  assert.equal(hyperSceneWanted({view,defeatPhase:'aftermath',fight:true}),true);
});
test('outside a fight a defeat phase or a preview shows the ordinary scene; no lane view means no scene',()=>{
  const view={state:'lane',combat:{active:false}};
  assert.equal(hyperSceneWanted({view,defeatPhase:'alarm',fight:false}),false);
  assert.equal(hyperSceneWanted({view,defeatPhase:undefined,fight:false}),true);
  assert.equal(hyperSceneWanted({view,isPreview:true}),false);
  assert.equal(hyperSceneWanted({view:undefined,fight:true}),false);
});
