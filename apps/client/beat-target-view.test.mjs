import test from 'node:test';
import assert from 'node:assert/strict';
import {createBeatTargetView} from './beat-target-view.mjs';

function rig({known=['warship'],selected='fighter',view=false}={}){
  const s={selected,view,calls:[]};
  const ops={find:ids=>ids.find(id=>known.includes(id)),selectedKey:()=>s.selected,select:k=>{s.selected=k;s.calls.push('select '+k);},
    viewActive:()=>s.view,setView:on=>{s.view=on;s.calls.push('view '+on);}};
  return {s,tv:createBeatTargetView(ops)};
}
const beat={id:'b1',focus:{entityIds:['warship'],x:0,y:0,z:0}};

test('a beat selects its focus and opens the target view, then restores both',()=>{
  const {s,tv}=rig();
  tv.tick(beat);assert.equal(s.selected,'warship');assert.equal(s.view,true);
  tv.tick(beat);assert.deepEqual(s.calls,['select warship','view true']);
  tv.tick(null);assert.equal(s.selected,'fighter');assert.equal(s.view,false);
});
test('a pilot already in target view keeps it after the beat',()=>{
  const {s,tv}=rig({view:true});
  tv.tick(beat);tv.tick(null);assert.equal(s.view,true);assert.equal(s.selected,'fighter');
});
test('C during the beat releases it and the beat never grabs again',()=>{
  const {s,tv}=rig();
  tv.tick(beat);s.view=false;tv.release();assert.equal(tv.released(),true);
  tv.tick(beat);assert.equal(s.view,false);
  tv.tick(null);assert.equal(s.view,false);
  tv.tick(beat);assert.equal(s.view,false,'same beat id stays handled');
});
test('a target the pilot picked mid-beat is kept',()=>{
  const {s,tv}=rig();
  tv.tick(beat);s.selected='raider';tv.tick(null);assert.equal(s.selected,'raider');
});
test('an unresolvable focus falls back and retries until it appears',()=>{
  const known=[],r=rig({known});
  r.tv.tick(beat);assert.equal(r.s.view,false);assert.deepEqual(r.s.calls,[]);
  known.push('warship');r.tv.tick(beat);
  assert.equal(r.s.view,true);assert.equal(r.s.selected,'warship');
  r.tv.tick(null);assert.equal(r.s.selected,'fighter');assert.equal(r.s.view,false);
});
test('a pilot with no selection gets target chase once the beat names a visible ship',()=>{
  const {s,tv}=rig({selected:null});
  tv.tick({...beat,focus:{...beat.focus,entityIds:[]}});
  assert.equal(s.view,false);
  tv.tick(beat);
  assert.equal(s.selected,'warship');assert.equal(s.view,true);
  tv.tick(null);
  assert.equal(s.selected,null);assert.equal(s.view,false);
});
test('a temporary target loss during arrival resumes chase and retains the original selection',()=>{
  const known=['warship'],{s,tv}=rig({known});
  tv.tick(beat);
  known.pop();s.selected=undefined;s.view=false;
  tv.tick(beat);
  assert.equal(tv.released(),false);
  known.push('warship');tv.tick(beat);
  assert.equal(s.selected,'warship');assert.equal(s.view,true);
  tv.tick(null);
  assert.equal(s.selected,'fighter');assert.equal(s.view,false);
});
test('a transient renderer reset reacquires the same contact without stealing a changed selection',()=>{
  const {s,tv}=rig();
  tv.tick(beat);
  s.view=false;
  tv.tick(beat);
  assert.equal(s.view,true);
  s.view=false;s.selected='wingmate';
  tv.tick(beat);
  assert.equal(s.view,false);assert.equal(s.selected,'wingmate');
});
test('C stays released for the current beat when its contact drops and returns',()=>{
  const known=['warship'],{s,tv}=rig({known});
  tv.tick(beat);
  known.pop();s.view=false;tv.release();
  tv.tick(beat);
  known.push('warship');tv.tick(beat);
  assert.equal(s.view,false);assert.equal(tv.released(),true);
  tv.tick({...beat,id:'reply'});
  assert.equal(s.view,true);assert.equal(tv.released(),false);
  tv.tick(null);
  assert.equal(s.selected,'fighter');assert.equal(s.view,false);
});
test('a refused camera activation restores selection and retries the same beat',()=>{
  let ready=false,selected='fighter',view=false;
  const tv=createBeatTargetView({find:()=> 'warship',selectedKey:()=>selected,select:k=>{selected=k;},
    viewActive:()=>view,setView:on=>{if(ready)view=on;}});
  tv.tick(beat);assert.equal(view,false);assert.equal(selected,'fighter');
  ready=true;tv.tick(beat);assert.equal(view,true);assert.equal(selected,'warship');
  tv.tick(null);assert.equal(view,false);assert.equal(selected,'fighter');
});
test('docking or camera motion off: no grab, and a running beat restores cleanly',()=>{
  const a=rig();a.tv.tick(beat,true,false);assert.equal(a.s.view,false);
  const b=rig();b.tv.tick(beat);b.s.view=false;b.tv.tick(beat,false);assert.equal(b.s.selected,'fighter');
  const c=rig();c.tv.tick(beat);c.tv.reset();assert.equal(c.s.view,false);assert.equal(c.s.selected,'fighter');
  const d=rig();d.tv.tick(beat);d.tv.tick(beat,true,false);assert.equal(d.s.view,false);assert.equal(d.s.selected,'fighter');
  d.tv.tick(beat,true,true);assert.equal(d.s.view,false,'a released beat does not grab again');
});
