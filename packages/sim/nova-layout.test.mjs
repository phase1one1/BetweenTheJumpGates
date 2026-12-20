import assert from 'node:assert/strict';
import {test} from 'node:test';
import {shipBoxes} from './ship-boxes.mjs';
import {shipBlastProfile} from './ship-blast.mjs';
import {hullOffset,hullSpatialScale} from './capital-hulls.mjs';
import {fleetFits} from './fleet-roster.mjs';
import {novaBow,novaGunMounts,novaTurrets,novaMuzzle,novaLength} from './nova-layout.mjs';

const inside=(b,[x,y,z],pad=0)=>Math.abs(x-b.x)<=b.hx+pad && Math.abs(y-b.y)<=b.hy+pad && Math.abs(z-b.z)<=b.hz+pad;
const gap=(b,[x,y,z])=>Math.hypot(Math.max(0,Math.abs(x-b.x)-b.hx),Math.max(0,Math.abs(y-b.y)-b.hy),Math.max(0,Math.abs(z-b.z)-b.hz));

test('the Nova box set is finite, frozen and spans the measured hull',()=>{
  const boxes=shipBoxes({hullId:'nova'});
  assert.ok(boxes.length>20 && Object.isFrozen(boxes));
  for(const b of boxes){assert.ok(Object.values(b).every(Number.isFinite));assert.ok(b.hx>0&&b.hy>0&&b.hz>0&&Object.isFrozen(b));}
  const fore=Math.max(...boxes.map(b=>b.z+b.hz)),aft=Math.min(...boxes.map(b=>b.z-b.hz));
  // Bow face to nozzle ends is the hull length; barrels and the stern spike reach beyond it.
  const half=novaLength*hullSpatialScale('nova')/2;
  assert.ok(fore>half && aft<-half);
  assert.ok(boxes.some(b=>inside(b,[0,0,0])));
});

test('the bow keel is a V: solid on the centre line, open off its flat bottom',()=>{
  const boxes=shipBoxes({hullId:'nova'}),{keel}=novaBow,z=(keel.frontBottom+keel.aftBottom)/2;
  assert.ok(boxes.some(b=>inside(b,hullOffset('nova',[0,keel.bottom+2,z]))));
  assert.ok(!boxes.some(b=>inside(b,hullOffset('nova',[novaBow.half-1,keel.bottom+2,z]))));
});

test('every Nova gun mount sits on a barrel box and launch points are clear of the hull',()=>{
  const boxes=shipBoxes({hullId:'nova'});
  assert.equal(novaGunMounts.length,novaTurrets.length);
  for(const {id,offset} of fleetFits.nova.battery)assert.ok(boxes.some(b=>inside(b,offset,.01)),id);
  for(const {id,offset} of fleetFits.nova.fighterComplement.launchMounts)assert.ok(Math.min(...boxes.map(b=>gap(b,offset)))>8,id);
});

test('spine turret barrels stop short of the bow block, bow guns reach ahead of it',()=>{
  const bowAft=novaBow.outline[3][0],bowFront=novaBow.outline[2][0];
  for(const t of novaTurrets){
    const muzzle=novaMuzzle(t)[2];
    if(/prow|bow/.test(t.id))assert.ok(muzzle>bowFront+10,t.id);
    else assert.ok(muzzle<bowAft,t.id);
  }
});

test('the gun groups span the miniature plan width while the bow block stays narrower',()=>{
  const boxes=shipBoxes({hullId:'nova'}),span=Math.max(...boxes.map(b=>Math.abs(b.x)+b.hx))/hullSpatialScale('nova');
  // top-01: turret groups 0.20..0.21 of the length across; the bow slab is +-17 m.
  assert.ok(span>=.095*novaLength && span<=.105*novaLength,String(span));
  assert.ok(novaBow.half<span-5);
  const muzzles=novaGunMounts.filter(m=>/upper|lower/.test(m.id)).map(m=>Math.abs(m.offset[0]));
  assert.ok(muzzles.every(x=>x>novaBow.half),'flank guns sit outboard of the bow block');
});

test('the Nova falls in the capital blast class, like the Omega',()=>{
  assert.equal(shipBlastProfile({hullId:'nova'}).blastClass,'capital');
  assert.equal(shipBlastProfile({hullId:'omega'}).blastClass,'capital');
});
