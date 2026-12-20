import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,confirmRecovery,createWorld,setInput,snapshot,tick} from './flight.mjs';
import {recoveryPort} from './recovery-port.mjs';
import {recoveryReadySeconds} from './pilot-defeat.mjs';
import {recoverFromNpcDefeat} from './flight-combat.mjs';

function ready(){const world=createWorld();addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');Object.assign(pilot,{x:0,y:0,z:200,shield:0,armor:0,hull:0});recoverFromNpcDefeat(world,pilot);pilot.trainingRecoverySeconds=recoveryReadySeconds;return {world,pilot};}

test('recovery selects the nearest surviving local berth with deterministic ties and access checks',()=>{
 const {world,pilot}=ready();world.sites=[{id:'z',name:'Z',kind:'port',x:0,y:0,z:150,radius:80},{id:'a',name:'A',kind:'port',x:0,y:0,z:250,radius:80},{id:'wreck',kind:'port',x:0,y:0,z:200,destroyed:true}];
 assert.equal(recoveryPort(world,pilot).id,'a');world.dockingClosed=true;assert.equal(recoveryPort(world,pilot),null);world.dockingClosed=false;world.permit='haven';assert.equal(recoveryPort(world,pilot),null);pilot.account.patrons={haven:true};assert.equal(recoveryPort(world,pilot).id,'a');
});

test('confirmation docks, clears stale controls and weapon charges, and does not invoke payout hooks',()=>{
 const {world,pilot}=ready(),port=recoveryPort(world,pilot),credits=pilot.account.credits,fee=pilot.account.recoveryDeductible;
 let claims=0;world.claimLoot=()=>claims++;pilot.account.crates=2;pilot.account.passengers=[{id:'unpaid'}];const cargo=structuredClone(pilot.account.passengers),ammo=pilot.ammo;
 setInput(world,pilot.id,{seq:1,interact:true,fire:true,kinetic:true});pilot.chargeProgress=1;pilot.weaponControls.test={chargeProgress:1};
 assert.equal(confirmRecovery(world,pilot.id,0),false);assert.equal(confirmRecovery(world,pilot.id,1),true);assert.equal(confirmRecovery(world,pilot.id,1),false);
 assert.equal(pilot.docked,true);assert.equal(pilot.portId,port.id);assert.deepEqual([pilot.x,pilot.y,pilot.z],[port.x,port.y,port.z]);assert.equal(pilot.interactPending,false);assert.equal(pilot.input.interact,false);assert.equal(pilot.chargeProgress,0);assert.equal(pilot.weaponControls.test.chargeProgress,0);
 tick(world,.1);assert.equal(pilot.docked,true);assert.equal(claims,0);assert.equal(pilot.account.credits,credits);assert.equal(pilot.account.recoveryDeductible,fee);assert.equal(pilot.account.shipGeneration,1);assert.equal(pilot.hull,pilot.maxHull);assert.equal(pilot.ammo,ammo);assert.equal(pilot.account.crates,2);assert.deepEqual(pilot.account.passengers,cargo);
 // A fresh ordinary departure request still works.
 setInput(world,pilot.id,{seq:2,interact:true});tick(world,.1);assert.equal(pilot.docked,false);
});

test('a stale destination is recomputed after berth loss or closure, retaining honest flight fallback',()=>{
 for(const restricted of [false,true]){
  const {world,pilot}=ready();world.sites=[{id:'only',name:'Only berth',kind:'port',x:0,y:0,z:0,radius:80}];
  assert.deepEqual(snapshot(world).pilots[0].recoveryDestination,{portId:'only',name:'Only berth'});
  if(restricted)world.dockingClosed=true;else world.sites[0].destroyed=true;
  assert.equal(snapshot(world).pilots[0].recoveryDestination,null);assert.ok(confirmRecovery(world,pilot.id,1));assert.equal(pilot.docked,false);assert.equal(pilot.portId,null);assert.equal(Object.hasOwn(snapshot(world).pilots[0],'recoveryDestination'),false);
 }
});
