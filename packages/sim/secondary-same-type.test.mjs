import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {describeLoadout,getFittingOutfit,replacementFit} from './flight-content.mjs';
import {activeSecondaryWeapons,secondaryTypes} from './secondary-select.mjs';

// Owner decision 2026-11-27/28: one secondary type is active at a time; two or more of the same type fire together,
// which doubles the magazine and the shots per trigger pull. (The four-emitter shot count is in weapon-rules.test.mjs.)
const single=describeLoadout('gantry-standard');
const outfitId=single.installed.find(i=>i.mountId==='flank').id;
const double=replacementFit(single,outfitId,'port-gun');
const seat=fit=>{
  const world=createWorld('new_harbor');addPilot(world,'one','One',fit.id);
  return world.pilots.get('one');
};
const rounds=(pilot,fit)=>activeSecondaryWeapons(pilot,fit).reduce((sum,w)=>sum+(w.rounds??0),0);

test('two same-type secondaries are one selectable type with twice the magazine and twice the weapons per trigger',()=>{
  assert.ok(double,'the same weapon fits a second mount');
  assert.equal(secondaryTypes(single).length,1);
  assert.equal(secondaryTypes(double).length,1,'same weapon on two mounts is still one type');
  const one=activeSecondaryWeapons(seat(single),single),two=activeSecondaryWeapons(seat(double),double);
  assert.equal(two.length,2*one.length,'both fire on one trigger pull');
  assert.ok(rounds(seat(single),single)>0,'the stock secondary carries a magazine');
  // The second mount brings its own magazine, so the available rounds add up (here: stock rounds plus a full magazine).
  assert.equal(rounds(seat(double),double),rounds(seat(single),single)+getFittingOutfit(outfitId).magazine,'magazines add');
});

// Owner 2026-11-28: two railguns of the same base type fire together even when one is a Rare or Unique grade.
import {weapons} from './flight-content.mjs';
import {secondaryType} from './secondary-select.mjs';
test('regular, Rare and Unique grades of one base weapon are one type and fire together',()=>{
  for(const id of ['railgun_r1Weapon','railgun_r2Weapon','railgun_r3Weapon','railgun_uWeapon'])assert.equal(secondaryType({...weapons[id],id}),'tungstenRail',id);// fitted weapons carry their id
  assert.notEqual(secondaryType({...weapons.tungstenRail,id:'tungstenRail'}),secondaryType({...weapons.rail,id:'rail'}),'a railgun and the coilgun are different types');
  // A Meridian-style fit with a regular railgun and a Rare one: one type, both fire on one trigger.
  const fit={id:'mixed-grades',weaponGroups:{secondary:[{...weapons.tungstenRail,id:'tungstenRail',mountId:'flank',rounds:30},{...weapons.railgun_r1Weapon,id:'railgun_r1Weapon',mountId:'retrofit-port',rounds:32}]}};
  assert.equal(secondaryTypes(fit).length,1);
  assert.deepEqual(activeSecondaryWeapons({},fit).map(w=>w.mountId),['flank','retrofit-port'],'both railguns fire');
});
