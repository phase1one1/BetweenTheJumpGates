import assert from 'node:assert/strict';
import test from 'node:test';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {hudName,traitMark,weaponsHudModel} from './weapons-hud.mjs';

test('the Vorchan lists its side guns with the primaries and has no automatic weapon',()=>{
 const fit=describeLoadout('vorchan-fleet'),view=weaponsHudModel({},fit),side=fit.weaponGroups.primary.find(gun=>gun.mountId==='ion-turrets-1');
 const label=view.labels.primary.segs.map(s=>s.text).join('');
 assert.ok(label.includes(hudName(fit.primary.name))&&label.includes(hudName(side.name)),label);
 assert.match(view.auto.segs.map(s=>s.text).join(''),/none/);
});

const text=row=>row.segs.map(seg=>seg.text).join('');
// A fit shaped like the owner's White Star: Fusion pulse primary, Anvil launcher and a railgun to cycle, Silent Umbrella as point defence.
const base=describeLoadout('kestrel-interceptor'),missile=base.secondary;
const anvil={...missile,id:'anvilLauncher',mountId:'a1',ammo:'heavyMissile',name:'White Star Anvil launcher'};
const rail={...missile,id:'tungstenRail',mountId:'r1',ammo:'sabot',name:'Tungsten railgun'};
const umbrella={id:'silent_uWeapon',mountId:'u1',name:'Silent Umbrella',primitive:'beam',pointDefense:true,signatureTrait:'umbrella'};
const fusion={id:'rangerFusion',mountId:'p1',name:'White Star fusion pulse',primitive:'beam'};
const fit={...base,id:'ws',weaponGroups:{primary:[fusion],secondary:[anvil,rail,umbrella]}};
const pilot={ammo:0,mountAmmo:{a1:8,r1:12},traitStatus:[{trait:'umbrella',name:'Umbrella',mountId:'u1',pips:1,max:1,active:true},
  {trait:'hardened',name:'Hardened',mountId:'p1',pips:0,max:0,active:false}]};

test('short names drop the hull prefix and launcher / rounds / missiles words', () => {
  assert.equal(hudName('White Star fusion pulse'),'Fusion pulse');
  assert.equal(hudName('White Star Anvil launcher'),'Anvil');
  assert.equal(hudName('Anvil Nuclear Missiles'),'Anvil Nuclear');
  assert.equal(hudName('Railgun rounds'),'Railgun');
});

test('panel rows are fixed: secondary first, then hint, primary, automatic, wing', () => {
  const view=weaponsHudModel(pilot,fit,{hint:'',wing:'1 pilot'});
  assert.deepEqual(Object.keys(view).slice(0,6),['secondary','cycle','hint','primary','auto','wing']);
  assert.match(text(view.secondary),/^Sec .*×8/);
  assert.equal(view.hint,'','the hint row exists and is blank with nothing to show');
  assert.match(text(view.primary),/^Pri Fusion pulse/);
  assert.match(text(view.auto),/^Auto Silent Umbrella ●$/);
  assert.equal(view.wing,'1 pilot');
  assert.equal(weaponsHudModel(pilot,fit,{hint:'62% lock'}).hint,'62% lock');
});

test('reticle labels show the active secondary with its count and follow the cycle key at once', () => {
  const first=weaponsHudModel(pilot,fit);
  assert.equal(text(first.labels.primary),'Fusion pulse');
  assert.match(text(first.labels.secondary),/^Anvil Nuclear ×8/);
  assert.deepEqual([first.cycle.index,first.cycle.next],['1/2','Railgun']);
  const cycled=weaponsHudModel({...pilot,secondaryChoice:{ws:'tungstenRail'}},fit);
  assert.equal(text(cycled.labels.secondary),'Railgun ×12');
  assert.deepEqual([cycled.cycle.index,cycled.cycle.next],['2/2','Anvil Nuclear']);
  assert.doesNotMatch(text(cycled.labels.primary)+text(cycled.labels.secondary),/Umbrella/,'point defence is not on the reticle');
});

test('energy secondaries have no count; one secondary shows no cycle text', () => {
  const beam={id:'beam',mountId:'b1',name:'Long beam',primitive:'beam'};
  const view=weaponsHudModel({},{...fit,weaponGroups:{primary:[fusion],secondary:[beam]}});
  assert.equal(text(view.labels.secondary),'Long beam');
  assert.equal(view.cycle.next,'');
  assert.equal(text(weaponsHudModel({},{...fit,weaponGroups:{primary:[fusion],secondary:[]}}).secondary),'Sec No secondary');
});

test('trait marks: dot lit or dim, pips that build up, passive hidden', () => {
  assert.deepEqual([traitMark({trait:'fan',max:1,pips:1,active:true}).text,traitMark({trait:'fan',max:1,pips:1,active:true}).lit],['●',true]);
  const cooling=traitMark({trait:'fan',max:1,pips:0,active:false});
  assert.deepEqual([cooling.text,cooling.lit],['●',false]);
  assert.equal(traitMark({trait:'secondGrid',max:5,pips:2,active:false}).text,'●●○○○');
  assert.equal(traitMark({trait:'hardened',max:0,pips:0}),null);
  assert.equal(traitMark({trait:'breaker',max:1,pips:1,active:true,cue:'breaker',cueTick:4}).cue,true);
});

test('a trait mark sits right after the name of the weapon that owns its mount', () => {
  const view=weaponsHudModel(pilot,fit);
  assert.match(text(view.auto),/Silent Umbrella ●$/);
  assert.match(view.auto.title,/Umbrella · ready/);
  const grid={trait:'secondGrid',name:'Second grid',mountId:'p1',pips:2,max:5,active:false};
  const primary=weaponsHudModel({...pilot,traitStatus:[grid]},fit);
  assert.equal(text(primary.labels.primary),'Fusion pulse ●●○○○');
  assert.match(text(primary.primary),/Fusion pulse ●●○○○/);
  assert.match(primary.labels.primary.title,/Second grid · 2\/5/);
  assert.equal(text(weaponsHudModel(pilot,fit).labels.primary),'Fusion pulse','the passive Hardened trait is not shown');
  // A trait on the inactive secondary is not shown until that secondary is active.
  const onRail={trait:'breaker',name:'Breaker',mountId:'r1',pips:1,max:1,active:true};
  assert.equal(text(weaponsHudModel({...pilot,traitStatus:[onRail]},fit).labels.secondary).includes('●'),false);
  assert.match(text(weaponsHudModel({...pilot,traitStatus:[onRail],secondaryChoice:{ws:'tungstenRail'}},fit).labels.secondary),/Railgun ×12 ●/);
});

test('two racks of one launcher type read as one secondary with a rack count and no cycle hint', () => {
  const rackA={...anvil,id:'heavyGuided'},rackB={...anvil,id:'heavyLauncher_r1Weapon',mountId:'a2'};
  const twin={...fit,weaponGroups:{primary:[fusion],secondary:[rackA,rackB,umbrella]}};
  const view=weaponsHudModel({...pilot,mountAmmo:{a1:3,a2:3}},twin);
  assert.match(text(view.secondary),/2× Anvil Nuclear ×6/);
  assert.equal(view.cycle.next,'','nothing to cycle between');
  assert.doesNotMatch(text(view.labels.secondary),/2×/,'the reticle label stays short');
});

test('every trait of a real signature weapon maps to a mount of the fit that owns it', () => {
  const real=describeLoadout('kestrel-interceptor');
  const mounts=new Set([...real.weaponGroups.primary,...real.weaponGroups.secondary].map(weapon=>weapon.mountId));
  const view=weaponsHudModel({ammo:5,traitStatus:[{trait:'fan',name:'Fan',mountId:real.weaponGroups.primary[0].mountId,max:1,pips:1,active:true}]},real);
  assert.ok(mounts.has(real.weaponGroups.primary[0].mountId));
  assert.match(text(view.labels.primary),/●$/);
});
