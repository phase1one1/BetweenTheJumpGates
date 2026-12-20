import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {describeLoadout,replacementFit,resolvePilotLoadout,getFittingOutfit} from './flight-content.mjs';
import {mountMagazine} from './mount-controls.mjs';
import {activeSecondaryWeapons,cycleSecondary,secondaryType,secondaryTypes,activeSecondaryId} from './secondary-select.mjs';

// Owner 2026-12-03: coilguns fire in parallel like railguns and are never selected one by one. A Rare or Unique coilgun
// (`coilgun_r1Weapon`) is the same type as the stock one, because the hull-fitted Coil accelerator lives in flight-equipment.json.
const dt=1/30;
const single=describeLoadout('gantry-standard');
const twin=replacementFit(single,'coilgun','port-gun');
const graded=replacementFit(single,'coilgun_r1','port-gun');
const withRail=replacementFit(single,'railgun','port-gun');
let seq=0;
const seat=fit=>{
  const world=createWorld();addPilot(world,'p','Pilot',fit.id);
  const pilot=world.pilots.get('p');Object.assign(pilot,{x:0,y:0,z:0,yaw:0,pitch:0,roll:0,capacitor:100});
  return {world,pilot};
};
const press=(world,pilot,input)=>{setInput(world,pilot.id,{seq:++seq,...input});tick(world,dt);};
const rounds=pilot=>{const fit=resolvePilotLoadout(pilot);return Object.fromEntries(fit.weaponGroups.secondary.map(w=>[w.mountId,mountMagazine(pilot,fit,w)]));};
// Hold the secondary trigger long enough to wind the coils, release once, and list the sabots that left the ship.
function oneRelease(fit,hold=45){
  const {world,pilot}=seat(fit);
  const known=new Set(world.shots.map(s=>s.id)),mounts=[];
  const before=rounds(pilot);
  for(let i=0;i<hold+6;i++){
    press(world,pilot,{kinetic:i<hold});
    for(const shot of world.shots)if(shot.ownerId==='p'&&!known.has(shot.id)){known.add(shot.id);mounts.push(shot);}
  }
  return {mounts,before,after:rounds(pilot),pilot,fit};
}

test('a hull with two coilguns is one secondary type and one release launches both sabots',()=>{
  assert.ok(twin&&graded&&withRail);
  assert.equal(secondaryTypes(twin).length,1);
  const {mounts,before,after}=oneRelease(twin);
  assert.equal(mounts.length,2,'two sabots from one release');
  assert.equal(new Set(mounts.map(s=>s.weaponId)).size,1);
  for(const mount of Object.keys(before))assert.equal(before[mount]-after[mount],1,mount+' spends one round of its own magazine, as railgun mounts do');
});

test('a single coilgun still fires one sabot',()=>{
  assert.equal(oneRelease(single).mounts.length,1);
});

test('a Rare coilgun beside a stock coilgun is the same type: no cycling, both fire',()=>{
  assert.equal(secondaryTypes(graded).length,1,'secondary types: '+secondaryTypes(graded));
  assert.equal(secondaryType(graded.weaponGroups.secondary[0]),secondaryType(graded.weaponGroups.secondary[1]));
  const {pilot,fit}=oneRelease(graded,1);
  assert.equal(activeSecondaryWeapons(pilot,resolvePilotLoadout(pilot)).length,2);
  assert.equal(cycleSecondary(pilot,fit),false,'nothing to cycle to');
  assert.equal(oneRelease(graded).mounts.length,2);
});

test('a coilgun beside a railgun is still two types that cycle',()=>{
  const {pilot}=seat(withRail),fit=resolvePilotLoadout(pilot);
  const types=secondaryTypes(fit);
  assert.equal(types.length,2);
  const first=activeSecondaryId(pilot,fit);
  assert.equal(cycleSecondary(pilot,fit),true);
  assert.notEqual(activeSecondaryId(pilot,fit),first);
});

test('every graded Coil accelerator resolves to the stock coilgun weapon type',()=>{
  const stock=getFittingOutfit('coilgun').weapon;
  for(const id of ['coilgun_r1','coilgun_r2','coilgun_r3','coilgun_u']){
    assert.equal(secondaryType({id:id+'Weapon'}),stock,id);
  }
});
