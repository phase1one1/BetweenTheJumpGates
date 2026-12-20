import assert from 'node:assert/strict';
import {test} from 'node:test';
import {shipBoxes} from './ship-boxes.mjs';
import {thunderboltBoxSpecs,thunderboltPodCentres,thunderboltPod,thunderboltKnuckle,thunderboltGunMounts,thunderboltFin} from './thunderbolt-layout.mjs';

// Specs to boxes in the ship-boxes.mjs shape, and the same inverse-rotation containment test as ship-boxes.test.mjs.
const boxes=thunderboltBoxSpecs().map(([x,y,z,w,h,d,angles])=>({x,y,z,hx:w/2,hy:h/2,hz:d/2,...angles}));
function contains(list,x,y,z){
  return list.some(box=>{
    const {yaw=0,pitch=0,roll=0}=box;
    const dx=x-box.x,dy=y-box.y,dz=z-box.z;
    const yawX=Math.cos(yaw)*dx-Math.sin(yaw)*dz,yawZ=Math.sin(yaw)*dx+Math.cos(yaw)*dz;
    const pitchY=Math.cos(pitch)*dy-Math.sin(pitch)*yawZ,pitchZ=Math.sin(pitch)*dy+Math.cos(pitch)*yawZ;
    const rollX=Math.cos(roll)*yawX-Math.sin(roll)*pitchY,rollY=Math.sin(roll)*yawX+Math.cos(roll)*pitchY;
    return Math.abs(rollX)<=box.hx&&Math.abs(rollY)<=box.hy&&Math.abs(pitchZ)<=box.hz;
  });
}
const extent=(list,axis,h)=>[Math.min(...list.map(b=>b[axis]-b[h])),Math.max(...list.map(b=>b[axis]+b[h]))];

test('the Thunderbolt box set is finite and spans the measured hull',()=>{
  assert.ok(boxes.length>20);
  for(const b of boxes){assert.ok(Object.values(b).every(Number.isFinite));assert.ok(b.hx>0&&b.hy>0&&b.hz>0);}
  const [aft,fore]=extent(boxes,'z','hz');
  assert.ok(fore>7 && aft<-8,`z ${aft}..${fore}`);
  // Fins reach out toward the 19.78 m fin-tip span (yawed boxes: the unrotated extent over-reaches, so a loose bound).
  assert.ok(contains(boxes,8.5,thunderboltPod.y,-8.3)&&contains(boxes,-8.5,-thunderboltPod.y,-8.3));
});

test('pods, knuckles, cockpit and the chin gun muzzle are solid; the X stays open between them',()=>{
  for(const [x,y] of thunderboltPodCentres){
    assert.ok(contains(boxes,x,y,-3),'pod body '+x+','+y);
    assert.ok(contains(boxes,x,y,thunderboltPod.end+.2),'pod nozzle '+x+','+y);
  }
  for(const s of [1,-1])for(const y of [thunderboltKnuckle.yUpper,thunderboltKnuckle.yLower])
    assert.ok(contains(boxes,s*thunderboltKnuckle.x,y,-4.8),'knuckle');
  assert.ok(contains(boxes,0,.4,4));                                        // cockpit
  for(const {id,offset} of thunderboltGunMounts)assert.ok(contains(boxes,...offset),id);
  assert.ok(!contains(boxes,thunderboltPod.x,0,-3),'gap between the upper and lower pods');
  assert.ok(!contains(boxes,0,thunderboltPod.y,-3),'gap between the upper pods over the block');
  assert.ok(!contains(boxes,0,-thunderboltPod.y-.3,-3),'gap between the lower pods under the keel');
  assert.ok(!contains(boxes,thunderboltPod.x,thunderboltPod.y,-9.6),'nothing past the fins');
  assert.ok(thunderboltFin.stations.at(-1)[0]+thunderboltPod.x>9.5);
});

// Longer and wider than the game Starfury; not taller (its pods sit +-4.55 m apart in y, the Thunderbolt's +-2.45 m).
test('the two-seat Thunderbolt is longer and wider than the Starfury',()=>{
  const fury=shipBoxes({hullId:'starfury'});
  for(const [axis,h] of [['x','hx'],['z','hz']]){
    const [a0,a1]=extent(boxes,axis,h),[b0,b1]=extent(fury,axis,h);
    assert.ok(a1-a0>b1-b0,axis);
  }
});
