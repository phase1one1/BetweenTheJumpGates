import test from 'node:test';
import assert from 'node:assert/strict';
import {nextPart,partPose,partState} from './target-parts.mjs';
import {classifyHit} from './weapon-feel.mjs';
import {impactKind} from './impact-kind.mjs';
import {hullParts} from '../../packages/sim/capital-parts.mjs';

test('the key steps through the working parts and back to the whole ship',()=>{
  const parts={engines:100,turrets:0,launchers:40};
  assert.equal(nextPart(parts,''),'engines');assert.equal(nextPart(parts,'engines'),'launchers');
  assert.equal(nextPart(parts,'launchers'),'');assert.equal(nextPart({engines:0},''),'');
  assert.deepEqual([100,40,0].map(p=>partState(p).state),['ready','worn','out']);
});
test('the aim point is the place of the part nearest the pilot, and the hull itself when nothing working is chosen',()=>{
  const pose={x:500,y:0,z:0,yaw:0,pitch:0,roll:0},entity={hullId:'omega',parts:{engines:100,turrets:100,launchers:0}},spots=hullParts('omega').spots;
  const astern=partPose(pose,entity,'engines',{x:500,y:0,z:-900});
  assert.ok(astern.z<-100);
  const left=partPose(pose,entity,'turrets',{x:-400,y:0,z:60}),right=partPose(pose,entity,'turrets',{x:1400,y:0,z:60});
  assert.ok(left.x<500&&right.x>500&&spots.turrets.length>1);
  for(const part of ['','launchers'])assert.equal(partPose(pose,entity,part,{x:0,y:0,z:0}),pose);
});
test('a destroyed part is its own effect, not a second hit marker',()=>{
  const event={layer:'part',ownerId:'me',targetId:'cap'};
  assert.equal(impactKind(event),'part');assert.equal(classifyHit(event,'me',undefined).kind,'none');
});
