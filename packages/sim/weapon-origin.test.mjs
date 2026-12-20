// A shot and its muzzle flash start at the weapon's own mount, and each hull's primary mount sits at the
// visible front of the hull model, not under it. Mount offsets are the single source: the sim spawns the
// shot there and the client draws the barrel, flash and beam from the same point (Babylon is not loadable here,
// so the hull front comes from the sim's own collision proxies, which are authored against the meshes;
// tools/validation/weapon-origin-survey.mjs checks the same thing against the real meshes in a browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import {describeLoadout,shipSales} from './flight-content.mjs';
import {launchFrame} from './flight-combat.mjs';
import {shipBoxes} from './ship-boxes.mjs';

// The Vorlon fighter flies tentacles first (owner 2026-11-28): its beam leaves the centreline between the two tentacle pairs,
// so its front is the foremost box anywhere, not the box under the muzzle.
const frontAt=(hullId,x)=>Math.max(...shipBoxes({hullId}).filter(box=>hullId==='vorlon-fighter'||Math.abs(x-box.x)<=box.hx+.3).map(box=>box.z+box.hz));
// Nose-mounted primaries must sit at the front surface; wing or pod mounts are allowed a little more slack.
const tolerance={meridian:.3,kestrel:.3,frontier:.6,lantern:.3,swift:.3,gantry:.3,aurora:.3,'white-star':.5,sky_serpent:1.4,flyer:.8,nial:.6,sentri:.3,frazi:.3};

test('every pilot hull primary muzzle is ahead of the hull centre and at the front of the hull',()=>{
  for(const sale of shipSales){
    const fit=describeLoadout(sale.loadoutId),[x,y,z]=fit.primary.offset,id=sale.hullId;
    assert.ok(z>0,id+' primary muzzle is not ahead of the hull centre');
    const front=frontAt(id,x);
    assert.ok(z>=front-(tolerance[id]??.3),id+' primary muzzle z '+z+' is '+(front-z).toFixed(2)+' m behind the hull front '+front);
    assert.ok(z<=front+1.6,id+' primary muzzle z '+z+' floats '+(z-front).toFixed(2)+' m ahead of the hull');
  }
});

test('the Meridian and Kestrel bow guns start at the bow tip, not 1.5 m or more behind it (owner report: shot appeared on top of the ship)',()=>{
  for(const [loadoutId,hullId] of [['meridian-courier','meridian'],['kestrel-interceptor','kestrel']]){
    const [x,y,z]=describeLoadout(loadoutId).primary.offset,front=frontAt(hullId,x);
    assert.ok(front-z<=.3,hullId+' muzzle is '+(front-z)+' m behind the bow');
    assert.ok(y<=0,hullId+' muzzle is above the centreline');
  }
});

test('launch origin follows the hull frame: ahead along the heading, offset to the mount side, at any yaw and pitch',()=>{
  const fit=describeLoadout('meridian-courier'),[mx,my,mz]=fit.primary.offset;
  const base={x:100,y:50,z:-20,yaw:0,pitch:0,roll:0};
  const straight=launchFrame(base,fit.primary.offset);
  assert.deepEqual([straight.x-base.x,straight.y-base.y,straight.z-base.z].map(v=>+v.toFixed(6)),[mx,my,mz]);
  const turned=launchFrame({...base,yaw:Math.PI/2},fit.primary.offset);
  assert.ok(Math.abs(turned.x-base.x-mz)<1e-9 && Math.abs(turned.z-base.z+mx)<1e-9,'yaw 90 degrees puts the bow muzzle one mount-length along +x');
  const climbing=launchFrame({...base,pitch:Math.PI/4},fit.primary.offset);
  assert.ok(climbing.y-base.y>mz*Math.sin(Math.PI/4)-1.2,'pitch lifts the muzzle with the nose');
});

test('secondary and extra mounts keep their own offsets distinct from the primary',()=>{
  for(const sale of shipSales){
    const fit=describeLoadout(sale.loadoutId);
    const keys=Object.values(fit.weaponGroups).flat().map(w=>w.mountId+':'+w.offset.join(','));
    assert.equal(new Set(keys).size,keys.length,sale.hullId+' has two weapons on one mount');
    for(const weapon of Object.values(fit.weaponGroups).flat())assert.ok(Array.isArray(weapon.offset)&&weapon.offset.length===3&&weapon.offset.every(Number.isFinite),sale.hullId+' '+weapon.mountId);
  }
});
