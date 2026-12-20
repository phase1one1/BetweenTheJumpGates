import assert from 'node:assert/strict';
import {test} from 'node:test';
import {shipBoxes} from './ship-boxes.mjs';
import {fighterLength,fighterMuzzle,fighterTubes} from './shadow-fighter-layout.mjs';
import {fleetFits} from './faction-fleet.mjs';

const boxes=shipBoxes({hullId:'shadow-fighter'});
const inside=(b,[x,y,z],pad=0)=>Math.abs(x-b.x)<=b.hx+pad&&Math.abs(y-b.y)<=b.hy+pad&&Math.abs(z-b.z)<=b.hz+pad;
const extent=(axis,h)=>[Math.min(...boxes.map(b=>b[axis]-b[h])),Math.max(...boxes.map(b=>b[axis]+b[h]))];

test('the Shadow fighter box set is finite, frozen and spans the measured hull',()=>{
  assert.ok(boxes.length>20&&Object.isFrozen(boxes));
  for(const b of boxes){assert.ok(Object.values(b).every(Number.isFinite));assert.ok(b.hx>0&&b.hy>0&&b.hz>0);}
  const [aft,fore]=extent('z','hz');
  assert.ok(fore-aft>fighterLength*.9&&fore-aft<fighterLength*1.15,`${aft}..${fore}`);
  const [left,right]=extent('x','hx');
  assert.ok(right-left>7&&right-left<10.5,`width ${right-left}`);
  assert.ok(Math.abs(left+right)<.01,'mirror symmetric');
});

test('the weapon port sits on the nose, the claws reach out on both sides, and the fit fires from the port',()=>{
  assert.ok(boxes.some(b=>inside(b,[0,0,fighterMuzzle[2]-.5])));
  for(const side of [-1,1]){
    const [x,,z]=fighterTubes.lateralClaw.at(-2);
    assert.ok(boxes.some(b=>inside(b,[side*x,fighterTubes.lateralClaw.at(-2)[1],z],.3)));
  }
  assert.deepEqual(fleetFits['shadow-fighter'].battery.map(m=>m.offset),[[...fighterMuzzle]]);
});

test('the Shadow fighter is about twice the Starfury in length and far smaller than the scout',()=>{
  const length=list=>Math.max(...list.map(b=>b.z+b.hz))-Math.min(...list.map(b=>b.z-b.hz));
  const fighter=length(boxes),fury=length(shipBoxes({hullId:'starfury'})),scout=length(shipBoxes({hullId:'shadow-scout'}));
  assert.ok(fighter>1.4*fury&&fighter<.5*scout);
});
