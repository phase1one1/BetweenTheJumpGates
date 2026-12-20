// Small abstract room-generation history; no identity grammar or database.
import test from 'node:test';
import assert from 'node:assert/strict';
const history=[{tick:1,id:'e1',delta:1},{tick:2,id:'e2',delta:2}];
function uniqueHistory(events){const seen=new Set();for(const e of events){if(seen.has(e.id))return false;seen.add(e.id);}return true;}
function replay(checkpoint,events){let value=checkpoint.value;for(const e of events)if(e.tick>checkpoint.frontier)value+=e.delta;return value;}
test('different new events cannot reuse an ID in later ticks of one journal',()=>{
  assert.equal(uniqueHistory(history),true);
  assert.equal(uniqueHistory([history[0],{...history[1],id:'e1'}]),false);
});
test('checkpoint before event replays it, checkpoint after does not apply it twice',()=>{
  assert.equal(replay({frontier:0,value:0},history),3);
  assert.equal(replay({frontier:1,value:1},history),3);
  assert.equal(replay({frontier:2,value:3},history),3);
});
test('global seen state alone incorrectly skips an event absent from an older checkpoint',()=>{
  const old={frontier:0,value:0},globalSeen=new Set(history.map(e=>e.id));
  const broken=history.reduce((v,e)=>v+(globalSeen.has(e.id)?0:e.delta),old.value);
  assert.equal(broken,0);assert.equal(replay(old,history),3);
});
