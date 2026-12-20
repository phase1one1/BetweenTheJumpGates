import assert from 'node:assert/strict';
import {test} from 'node:test';
import {shipBoxes} from './ship-boxes.mjs';
import {shipBlastProfile} from './ship-blast.mjs';
import {olympusLength,olympusPods,olympusHull,olympusCorners,olympusGunMounts,olympusMissileMounts,olympusBarrels} from './olympus-layout.mjs';

const inside=(b,[x,y,z],pad=0)=>Math.abs(x-b.x)<=b.hx+pad && Math.abs(y-b.y)<=b.hy+pad && Math.abs(z-b.z)<=b.hz+pad;

test('the Olympus box set is finite, frozen and spans the measured hull',()=>{
  const boxes=shipBoxes({hullId:'olympus'});
  assert.ok(boxes.length>=15 && Object.isFrozen(boxes));
  for(const b of boxes){assert.ok(Object.values(b).every(Number.isFinite));assert.ok(b.hx>0&&b.hy>0&&b.hz>0&&Object.isFrozen(b));}
  const fore=Math.max(...boxes.map(b=>b.z+b.hz)),aft=Math.min(...boxes.map(b=>b.z-b.hz));
  // Pod noses to fin tips is the hull length; the bow barrels reach beyond it.
  assert.ok(aft<=-olympusLength/2+.01 && fore>olympusLength/2,`${aft}..${fore}`);
  assert.ok(boxes.some(b=>inside(b,[0,0,0])));
});

test('the pods sit at the hull corners, ahead of the bow face, with the plan wider than the hull is tall',()=>{
  const boxes=shipBoxes({hullId:'olympus'}),span=k=>Math.max(...boxes.filter(b=>b.z+b.hz>2 && b.z-b.hz<10).map(b=>Math.abs(b[k])+b['h'+k]));
  assert.ok(olympusPods.nose>olympusHull[0][0]);
  for(const x of olympusPods.xs)for(const y of olympusPods.ys)assert.ok(boxes.some(b=>inside(b,[x,y,olympusPods.nose-1])));
  // Mid-body plan 0.30 of the length over the pods (ortho-01 top, top-01), height 0.22 (ortho-01 side).
  assert.ok(2*span('x')>2*span('y') && 2*span('x')>=.27*olympusLength && 2*span('x')<=.33*olympusLength && 2*span('y')<=.25*olympusLength,String(span('x')));
  // The narrow forward body leaves a gap between it and the pods (front-01).
  assert.ok(olympusHull[1][1]<Math.abs(olympusPods.xs[0])-olympusPods.r+.5);
});

test('every Olympus gun and rack seat sits on a box, and the corner housings carry the fins',()=>{
  const boxes=shipBoxes({hullId:'olympus'});
  for(const {id,offset} of [...olympusGunMounts,...olympusMissileMounts])assert.ok(boxes.some(b=>inside(b,offset,.05)),id);
  const bow=olympusGunMounts.filter(m=>/bow-gun/.test(m.id));
  assert.equal(bow.length,2);
  for(const m of bow)assert.ok(m.offset[2]>olympusPods.nose,'bow guns reach ahead of the pod noses');
  assert.equal(olympusBarrels.xs.length,2);
  for(const sx of [-1,1])for(const sy of [-1,1])for(const [dx,dy] of [[3,0],[0,2.5]])
    assert.ok(boxes.some(b=>inside(b,[sx*(olympusCorners.x+dx),sy*(olympusCorners.y+dy),-24])),'fin box '+[sx,sy,dx,dy]);
});

test('the Olympus falls in the medium blast class, under the Artemis frigate and the Hyperion',()=>{
  assert.equal(shipBlastProfile({hullId:'olympus'}).blastClass,'medium');
  for(const hullId of ['artemis','hyperion']){
    const larger=shipBlastProfile({hullId});
    assert.ok(larger.blastRadius>shipBlastProfile({hullId:'olympus'}).blastRadius,hullId);
  }
});
