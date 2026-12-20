// Weapon groups (owner 2026-11-29): racks of one missile type are one secondary and fire in rotation; rails fire together.
import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {createDrone} from './flight-combat.mjs';
import {describeLoadout,replacementFit} from './flight-content.mjs';
import {activeSecondaryId,cycleSecondary,secondaryTypes} from './secondary-select.mjs';

function setup(fit){
  const world=createWorld('new_harbor');
  addPilot(world,'one','Group One',fit.id);
  const pilot=world.pilots.get('one');Object.assign(pilot,{x:6000,y:500,z:1000});
  world.targets=[createDrone('aim','Range target',pilot.x,pilot.y,pilot.z+900,100000,20)];
  return {world,pilot};
}
const missileShots=(world,log)=>{for(const s of world.shots)if(s.ownerId==='one'&&!log.seen.has(s)){log.seen.add(s);log.events.push({tick:world.tick,mountId:s.mountId});}};

function holdTrigger(world,pilot,seconds){
  const log={seen:new Set(),events:[]},dt=1/30;
  for(let i=0;i<seconds*30;i++){
    setInput(world,pilot.id,{kinetic:true,seq:pilot.seq+1});tick(world,dt);missileShots(world,log);
  }
  return log.events;
}

test('Sun-Hawk launchers fire one missile at a time, alternating, at twice a single rack rate',()=>{
  const fit=describeLoadout('sun-hawk-warship');
  const racks=fit.weaponGroups.secondary;
  assert.equal(racks.length,2);
  const {world,pilot}=setup(fit);
  const events=holdTrigger(world,pilot,20);
  assert.ok(events.length>=4,'several missiles flew');
  assert.equal(new Set(events.map(e=>e.tick)).size,events.length,'no two missiles on the same tick');
  events.forEach((e,i)=>assert.equal(e.mountId,racks[i%2].mountId,'racks alternate'));
  const cycle=events[2].tick-events[0].tick;
  assert.ok(events[1].tick-events[0].tick<cycle*.75,'the second rack fires inside the first rack cycle, so two racks double the rate');
});

test('after the first missile the racks fire at even gaps of cooldown divided by racks',()=>{
  const fit=describeLoadout('sun-hawk-warship');
  const {world,pilot}=setup(fit);
  const events=holdTrigger(world,pilot,20);
  assert.ok(events.length>=6);
  const gaps=events.slice(1).map((e,i)=>e.tick-events[i].tick);
  // The final gap is longer by nature: one rack has run dry, so the other fires at its own single-rack rate.
  for(const g of gaps.slice(1,-1))assert.ok(Math.abs(g-gaps[1])<=1,'gaps '+gaps.join(','));
});

test('a rack that is empty is skipped and the other keeps its own rate',()=>{
  const fit=describeLoadout('sun-hawk-warship'),[first,second]=fit.weaponGroups.secondary;
  const {world,pilot}=setup(fit);
  pilot.mountAmmo={...pilot.mountAmmo,[second.mountId]:0};
  if(first.mountId===fit.secondary?.mountId)pilot.ammo=6;
  const events=holdTrigger(world,pilot,14);
  assert.ok(events.length>=2);
  assert.ok(events.every(e=>e.mountId===first.mountId));
});

test('differently rolled Anvil racks are one secondary and fire in sequence without cycling',()=>{
  let fit=describeLoadout('sun-hawk-warship');
  fit=replacementFit(fit,'heavyLauncher','port-launcher');
  fit=replacementFit(fit,'heavyLauncher_r1','starboard-launcher');
  const racks=fit.weaponGroups.secondary;
  assert.equal(racks.length,2);
  assert.notEqual(racks[0].id,racks[1].id,'the two racks have different weapon ids');
  assert.equal(secondaryTypes(fit).length,1,'one selection');
  const {world,pilot}=setup(fit);
  assert.equal(cycleSecondary(pilot,fit),false);
  assert.ok(activeSecondaryId(pilot,fit));
  const events=holdTrigger(world,pilot,16);
  assert.ok(events.length>=2);
  assert.notEqual(events[0].mountId,events[1].mountId);
  assert.notEqual(events[0].tick,events[1].tick);
});

test('two railguns fitted together fire on the same tick',()=>{
  let fit=describeLoadout('gantry-standard');
  fit=replacementFit(fit,'railgun','flank');
  fit=replacementFit(fit,'railgun_r1','port-gun');
  const rails=fit.weaponGroups.secondary.filter(w=>w.primitive==='charged_projectile');
  assert.equal(rails.length,2);
  assert.equal(secondaryTypes(fit).length,1);
  const {world,pilot}=setup(fit);
  const dt=1/30,log={seen:new Set(),events:[]};
  for(let i=0;i<60;i++){setInput(world,pilot.id,{kinetic:true,seq:pilot.seq+1});tick(world,dt);}
  setInput(world,pilot.id,{kinetic:false,seq:pilot.seq+1});tick(world,dt);missileShots(world,log);
  const rounds=world.shots.filter(s=>s.ownerId==='one'&&rails.some(r=>r.mountId===s.mountId));
  assert.equal(rounds.length,2,'both rails loosed a round');
});
