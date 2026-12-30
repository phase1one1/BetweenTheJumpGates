import test from 'node:test';
import assert from 'node:assert/strict';
import {throatSeen,vortexPlane} from './transit-plane.mjs';

const at={x:100,y:0,z:0},way=[0,0,1],length=1620,rim=1150;
const seen=(x,z)=>throatSeen({x:at.x+x,y:0,z},at,way,length,rim);
test('the dark end of a jump mouth shows to an eye that looks into it, and not from the side or from behind',()=>{
  assert.equal(seen(0,-6000),1,'straight in');
  assert.equal(seen(0,800),1,'from inside the funnel');
  assert.equal(seen(6000,0),0,'from beside the mouth');
  assert.equal(seen(6000,3000),0,'from beside and behind');
  assert.equal(seen(0,6000),0,'from behind');
  const steps=[0,2000,3500,4500,5500,7000].map(x=>seen(x,-4000));
  assert.ok(steps.every((value,i)=>i===0||value<=steps[i-1]),'it only fades on the way round: '+steps);
  assert.ok(steps.at(-1)===0);
  // the funnel of a ship that leaves lies ahead of its mouth, that of one that arrives behind it
  for(const [kind,side] of [['depart',-1],['arrive',1]]){
    const mouth={kind,...at},cut=vortexPlane(mouth,0,0);
    assert.equal(throatSeen({x:at.x,y:0,z:side*6000},mouth,cut,length,rim),1,kind);
    assert.equal(throatSeen({x:at.x,y:0,z:-side*6000},mouth,cut,length,rim),0,kind);
  }
});
