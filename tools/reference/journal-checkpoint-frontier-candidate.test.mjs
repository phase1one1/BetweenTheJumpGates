// Abstract event checkpoint examples only; not a recovery or DB implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
const effect={id:'e',delta:1};
function recover(checkpoint,event){return checkpoint.applied.includes(event.id)?checkpoint.value:checkpoint.value+event.delta;}
test('consistent checkpoints before or after the room event recover the same result',()=>{
  assert.equal(recover({value:0,applied:[]},effect),1);
  assert.equal(recover({value:1,applied:['e']},effect),1);
});
test('applied frontier ahead of projection loses the event',()=>{
  const torn={value:0,applied:['e']};assert.equal(recover(torn,effect),0);assert.notEqual(recover(torn,effect),1);
});
test('projection ahead of applied frontier duplicates the event',()=>{
  const torn={value:1,applied:[]};assert.equal(recover(torn,effect),2);assert.notEqual(recover(torn,effect),1);
});
