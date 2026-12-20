import assert from 'node:assert/strict';
import {test} from 'node:test';
import {scoutK} from './shadow-scout.mjs';
import {capitalScale,hullSpatialScale} from './capital-hulls.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {bulkFreighterLayout} from './bulk-freighter-layout.mjs';

// Apply the inverse local rotation of a proxy. The witnesses below sample
// rendered parts and openings, independently of the ship sweep implementation.
function contains(boxes,x,y,z) {
  return boxes.some(box => {
    const {yaw=0,pitch=0,roll=0} = box;
    const dx=x-box.x,dy=y-box.y,dz=z-box.z;
    const yawX=Math.cos(yaw)*dx-Math.sin(yaw)*dz;
    const yawZ=Math.sin(yaw)*dx+Math.cos(yaw)*dz;
    const pitchY=Math.cos(pitch)*dy-Math.sin(pitch)*yawZ;
    const pitchZ=Math.sin(pitch)*dy+Math.cos(pitch)*yawZ;
    const rollX=Math.cos(roll)*yawX-Math.sin(roll)*pitchY;
    const rollY=Math.sin(roll)*yawX+Math.cos(roll)*pitchY;
    return Math.abs(rollX)<=box.hx && Math.abs(rollY)<=box.hy && Math.abs(pitchZ)<=box.hz;
  });
}

test('all purchasable hulls and patrols select reusable models with valid dimensions',()=>{
  const hulls=['meridian','kestrel','frontier','swift','gantry','lantern','aurora',
    'sky_serpent','flyer','nial','frazi','sentri'];
  const models=hulls.map(hullId=>shipBoxes({hullId}));
  assert.equal(new Set(models).size,hulls.length);
  for (const boxes of models) {
    assert.ok(boxes.length>1);
    assert.ok(Object.isFrozen(boxes));
    for (const box of boxes) {
      assert.ok(Object.values(box).every(Number.isFinite));
      assert.ok(box.hx>0 && box.hy>0 && box.hz>0 && Object.isFrozen(box));
    }
  }
  assert.strictEqual(shipBoxes({kind:'patrol'}),shipBoxes({hullId:'aurora'}));
  assert.strictEqual(shipBoxes({hullId:'starfury',kind:'escort'}),shipBoxes({hullId:'aurora'}));
  assert.strictEqual(shipBoxes({hullId:'nial',kind:'escort'}),shipBoxes({hullId:'nial'}));
});

test('long shuttle nose, clipped fighter wing and generic traffic crossbar follow visible components',()=>{
  const shuttle=shipBoxes({hullId:'meridian'});
  assert.equal(contains(shuttle,0,-.7,15.3),true);
  assert.equal(contains(shuttle,4.33,0,-15.75),true);
  assert.equal(contains(shuttle,5.8,0,13),false);
  const wing=shipBoxes({hullId:'kestrel'});
  assert.equal(contains(wing,7.6,-.45,-7.8),true);
  assert.equal(contains(wing,7.6,-.45,5),false);
  const courier=shipBoxes({kind:'rescue'});
  assert.equal(contains(courier,7.9,-1,-1),true);
  assert.equal(contains(courier,7.9,-1,4),false);
});

test('separate narrow features leave the Aurora and Gantry openings free',()=>{
  const aurora=shipBoxes({hullId:'aurora'});
  assert.equal(contains(aurora,3.075,2.725,-.45),true);
  assert.equal(contains(aurora,5.25,4.55,1.5),true);
  assert.equal(contains(aurora,5.25,0,-.45),false);
  const gantry=shipBoxes({hullId:'gantry'});
  assert.equal(contains(gantry,5,0,8),true);
  assert.equal(contains(gantry,0,0,8),false);
  assert.equal(contains(gantry,-3,2,-2),true);
  assert.equal(contains(gantry,3,2,-2),false);
});

test('the Sky Serpent frame leaves its fore and aft bays open for player and traffic fire',()=>{
  const hull=shipBoxes({hullId:'sky_serpent'});
  assert.strictEqual(shipBoxes({kind:'escort',hullId:'sky_serpent'}),hull);
  assert.ok(contains(hull,0,0,0));
  assert.ok(contains(hull,5.25,0,0));
  assert.ok(contains(hull,0,0,4.3));
  assert.equal(contains(hull,0,0,3),false);
  assert.equal(contains(hull,0,0,-3),false);
  assert.equal(contains(hull,7,0,0),false);
});

test('the Frazi saddle, particle bores and rear rudders leave the fork open',()=>{
  const hull=shipBoxes({hullId:'frazi'});
  assert.ok(contains(hull,0,0,-7));
  assert.ok(contains(hull,3.3,0,7));
  assert.ok(contains(hull,4,0,8));
  assert.ok(contains(hull,3.6,2.7,-6.3));
  assert.ok(contains(hull,4,1,-2));
  assert.equal(contains(hull,7,0,-4),false);
  assert.equal(contains(hull,0,0,8),false);
});

test('training drones keep an open ring and the prize runner has asymmetric cargo and engines',()=>{
  const drone=shipBoxes({id:'drone-1',hp:66,radius:21});
  assert.equal(contains(drone,0,0,3.15),true);
  assert.equal(contains(drone,5.18,0,0),true);
  assert.equal(contains(drone,3.8,0,0),false);
  assert.equal(contains(drone,0,0,7),false);
  const prize=shipBoxes({id:'spur-pirate',boardable:true,hp:96});
  assert.equal(contains(prize,-9.5,0,-2),true);
  assert.equal(contains(prize,9.5,0,-2),false);
  assert.equal(contains(prize,6.8,-1,-9),true);
  assert.equal(contains(prize,6.8,-1,9),false);
});

test('the large evacuation liner has a long pressure hull and clear space off its flanks',()=>{
  const liner=shipBoxes({kind:'evacuation',id:'evacuation-transport'});
  assert.equal(contains(liner,0,0,13),true);
  assert.equal(contains(liner,7,-1,-1),false);
});

test('the Sharlin armor tiers and blades intercept fire without filling the open tail and ventral slot',()=>{
  const hull=shipBoxes({hullId:'sharlin'}), scale=capitalScale('sharlin')*hullSpatialScale('sharlin');
  const hit=(...point)=>contains(hull,...point.map(value=>value*scale));
  assert.ok(hit(0,0,-58),'tapered afterbody');
  assert.ok(hit(0,80,-13),'dorsal crescent');
  for(const side of [-1,1]){
    assert.ok(hit(side*36,5,-5),'wide middle lip');
    assert.ok(hit(side*35,-78,-11),'ventral crescent');
    assert.ok(hit(side*5.3,-10,70),'emitter fairing');
    assert.equal(hit(side*35,0,-35),false,'clear air beside the caudal leaf');
    assert.equal(hit(side*30,-13,-5),false,'vent behind the rim');
  }
  assert.equal(hit(0,-78,-11),false,'open ventral slot');
});

test('the bulk carrier exposes its cargo slabs, spine and bow disc, with clear air above and between bays',()=>{
  const hull=shipBoxes({hullId:'bulk-freighter'}),{modules:M,disc:D,spine:P}=bulkFreighterLayout;
  const mid=M.inner+M.width/2,top=M.tiers.at(-1)[1];
  for(const side of [-1,1])for(const [z0,z1] of M.bays)for(const [y0,y1] of M.tiers)assert.ok(contains(hull,side*mid,(y0+y1)/2,(z0+z1)/2));
  assert.ok(contains(hull,0,0,(P.fore+P.aft)/2));
  assert.ok(contains(hull,0,0,D.z));
  // Above the slabs, in the gap between bays, and beside the disc stay open.
  assert.equal(contains(hull,mid,top+2,M.bays[1][0]+5),false);
  assert.equal(contains(hull,mid,M.tiers[0][0]+1,(M.bays[0][1]+M.bays[1][0])/2),false);
  assert.equal(contains(hull,D.r+3,0,D.z),false);
});

test('the Shadow scout body, arches and spines intercept fire while the space between them stays open',()=>{
  const hull=shipBoxes({hullId:'shadow-scout'});
  // Points on the measured centre lines (packages/sim/shadow-scout.mjs), on both sides.
  const K=scoutK,at=(x,y,lat)=>[lat*K,(218-y)*K,(x-298)*K];
  assert.ok(contains(hull,0,0,0));
  for(const side of [-1,1]){
    for(const [x,y,lat] of [[376,10,30],[348,69,194],[168,346,30]]){
      const [px,py,pz]=at(x,y,lat);assert.ok(contains(hull,side*px,py,pz),'spine point '+[x,y,lat]);
    }
  }
  assert.equal(contains(hull,0,12,2),false,'under the dorsal arches');
  assert.equal(contains(hull,0,-6,-5),false,'between the keel spines and the belly');
  assert.equal(contains(hull,20,0,-25),false,'beside the tail');
});

test('Shadow vessel carapace and spines intercept fire while open space between them stays clear',()=>{
  const hull=shipBoxes({hullId:'shadow-vessel'});
  assert.ok(contains(hull,0,0,10));
  for(const side of [-1,1]){
    assert.ok(contains(hull,side*82,5,56));
    assert.ok(contains(hull,side*61,-5,-42));
    assert.equal(contains(hull,side*82,2,50),false);
    assert.equal(contains(hull,side*49,-4,-40),false);
  }
  assert.equal(contains(hull,0,0,54),false);
  assert.ok(hull.some(b=>b.x>110));
});

test('the Maximus crescent wing is hittable along its arch while the space under the arch stays clear',async()=>{
  const {maximusWingPoint,maximusChord,maximusHull}=await import('./maximus.mjs');
  const hull=shipBoxes({hullId:'maximus'});
  assert.ok(contains(hull,0,0,0));
  assert.ok(contains(hull,0,0,maximusHull.bow.front-1));
  for(const side of [-1,1])for(const f of [.15,.5,.85]){
    const [x,y]=maximusWingPoint(f),[fore,aft]=maximusChord(f);
    assert.ok(contains(hull,side*x,y,(fore+aft)/2),'wing at '+f);
  }
  // Below the keel, inside the drooped arch, and ahead of the swept tips: open space.
  assert.equal(contains(hull,0,-10,0),false);
  assert.equal(contains(hull,30,-3,30),false);
});
