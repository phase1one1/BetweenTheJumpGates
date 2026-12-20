import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chaseBaseDistance,chaseClearance,chaseOffsets,hullFraming,sightClearancePx,sightDepths,sightMarginPx,sightMaxRaise} from './chase-camera.mjs';
import {hullDistance} from '../../packages/sim/compound-sweep.mjs';
import {flightLoadouts} from '../../packages/sim/flight-content.mjs';
import {hullBound} from '../../packages/sim/compound-sweep.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';

test('small hulls keep the established 70 m framing',()=>{
  for(const hullId of ['meridian','kestrel','frontier','swift']){
    const o=chaseOffsets({hullId});
    assert.equal(o.back,chaseBaseDistance,hullId);assert.equal(o.up,11);assert.equal(o.aimForward,15);assert.equal(o.aimUp,6.5);
  }
});

test('every flyable hull gets a camera well outside its bounding radius, scaled framing for big hulls',()=>{
  const ids=[...new Set(flightLoadouts.map(fit=>fit.hullId))];
  assert.ok(ids.includes('white-star'));
  for(const hullId of ids){
    const bound=hullBound(shipBoxes({hullId})),o=chaseOffsets({hullId});
    assert.ok(o.back>=chaseBaseDistance&&o.back>=chaseClearance*bound-1e-9,hullId+' distance '+o.back);
    assert.ok(Math.abs(o.aimForward/o.back-15/70)<1e-9||hullFraming[hullId],hullId+' look-ahead scales with distance');
    assert.ok(o.up/o.back>=11/70-1e-9,hullId+' camera is never lower than the base framing');
  }
  // The Sun-Hawk sits higher and a little further back, so its wide stern doesn't fill the view (owner 2026-11-28).
  const hawk=chaseOffsets({hullId:'sun-hawk'}),plain=chaseClearance*hullBound(shipBoxes({hullId:'sun-hawk'}));
  assert.ok(hawk.back>Math.max(chaseBaseDistance,plain)&&hawk.up/hawk.back>11/70*1.5,'Sun-Hawk camera raised and pulled back');
  const star=chaseOffsets({hullId:'white-star'});
  assert.ok(star.back>=80,'the White Star camera is further back than the old 70 m ('+star.back.toFixed(1)+')');
});

// Line of sight (owner 2026-12-18): the reticle is a point on the nose axis; the hull must not cross the line from the camera to it.
const flyable=[...new Set(flightLoadouts.map(fit=>fit.hullId))];
const baseUp=hullId=>{const o=chaseOffsets({hullId});return 11*(o.back/chaseBaseDistance)*(hullFraming[hullId]?.up??1);};
const atCap=hullId=>chaseOffsets({hullId}).up>=baseUp(hullId)*sightMaxRaise-1e-6;

test('the hull never sits on the line of sight to the aim point, except hulls at the raise cap',()=>{
  const capped=[];
  for(const hullId of flyable){
    const boxes=shipBoxes({hullId}),o=chaseOffsets({hullId});
    for(const depth of sightDepths){
      const px=sightClearancePx(boxes,o.back,o.up,depth);
      if(atCap(hullId)){capped.push(hullId);break;}
      assert.ok(px>=(hullFraming[hullId]?.sightMargin??sightMarginPx)-1e-6,hullId+' sight line clears the hull by '+px.toFixed(1)+' px at '+depth+' m');
    }
  }
  assert.ok(capped.length<=1,'at most the Sharlin may reach the cap: '+capped);
  for(const hullId of ['vorchan','tinashi','omega','hyperion','nova'])assert.ok(!atCap(hullId),hullId+' is cleared by raising the camera');
  for(const hullId of ['vorchan','tinashi','omega','hyperion'])assert.ok(chaseOffsets({hullId}).up>baseUp(hullId)*1.2,hullId+' camera was raised');
});

test('the Vorchan sits higher in the view than the shared margin would put it, with its fin still off the sight line',()=>{
  const boxes=shipBoxes({hullId:'vorchan'}),o=chaseOffsets({hullId:'vorchan'}),clear=Math.min(...sightDepths.map(depth=>sightClearancePx(boxes,o.back,o.up,depth)));
  assert.ok(clear>0&&clear<sightMarginPx,'clears the line by '+clear.toFixed(1)+' px');
});

test('small hulls and hulls that already clear the line keep exactly the base framing',()=>{
  for(const hullId of ['meridian','aurora','kestrel','white-star','caravan']){
    const o=chaseOffsets({hullId}),k=o.back/chaseBaseDistance;
    assert.equal(o.up,11*k,hullId);assert.equal(o.aimUp,6.5*k,hullId);assert.equal(o.aimForward,15*k,hullId);
  }
});

test('a raised camera stays outside every hull, behind the ship, and keeps the ship below the aim point',()=>{
  for(const hullId of flyable){
    const boxes=shipBoxes({hullId}),o=chaseOffsets({hullId});
    const gap=hullDistance({x:0,y:0,z:0,yaw:0,pitch:0,roll:0},{x:0,y:o.up,z:-o.back},boxes);
    assert.ok(gap>1,hullId+' camera is '+gap.toFixed(1)+' m from the hull');
    assert.ok(o.aimUp<o.up&&o.aimUp>0,hullId+' aim point lies between the ship centre and the camera height');
    assert.ok(Number.isFinite(o.up)&&Number.isFinite(o.aimUp)&&o.back>0,hullId);
  }
});
