import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld,snapshot,tick} from './flight.mjs';
import {createDrone,detonateShip} from './flight-combat.mjs';
import {destroyShip} from './flight-traffic.mjs';
import {blastDamage,enqueueShipBlast,restoreShipBlasts,savedShipBlasts,shipBlastProfile} from './ship-blast.mjs';
import {startTestDuel} from './pilot-duels.fixture.mjs';

const frame=1/30;
const wreck={id:'wreck',name:'Wreck',x:5400,y:0,z:0,hullId:'frazi',kind:'escort'};
const advance=(world,frames)=>{for(let i=0;i<frames;i++)tick(world,frame);};
function flight(){
  const world=createWorld();
  world.targets=[];world.traffic=[];
  return world;
}
function pilotAt(world,id,x){
  addPilot(world,id,id);
  const pilot=world.pilots.get(id);
  Object.assign(pilot,{x,y:0,z:0});
  return pilot;
}

test('hull size determines the warning radius and surface distance determines damage',()=>{
  const hulls=['starfury','cargo','bulk-freighter','omega'];
  const tiers=hulls.map(hullId=>shipBlastProfile({kind:'escort',hullId}));
  assert.deepEqual(tiers.map(p=>p.blastClass),['light','medium','heavy','capital']);
  assert.equal(shipBlastProfile({kind:'freighter',hullId:'bulk-freighter',hp:0}).blastClass,'heavy');
  const world=flight(),event=enqueueShipBlast(world,wreck);
  const ship={...wreck,id:'other'};
  const peak=blastDamage(event,ship);
  assert.ok(peak>blastDamage(event,{...ship,x:ship.x+45}));
  assert.equal(blastDamage(event,{...ship,x:ship.x+event.blastRadius+35}),0);
});

test('one delayed blast samples each ship at detonation and gives a secondary wreck its own escape period',()=>{
  const world=flight();
  const chain=createDrone('chain','Chain target',wreck.x+25,0,0,5,6);
  Object.assign(chain,{armor:0,shield:0});
  const untouched=createDrone('far','Far target',wreck.x+170,0,0,100,6);
  world.targets.push(chain,untouched);
  const pilot=pilotAt(world,'escaping',wreck.x+50);
  const health=pilot.shield;
  const event=enqueueShipBlast(world,wreck);
  assert.equal(enqueueShipBlast(world,wreck),undefined);
  advance(world,89);
  assert.equal(event.detonated,false);assert.equal(chain.hull,5);
  pilot.x+=400;
  advance(world,1);
  assert.equal(event.detonated,true);assert.equal(chain.hull,0);
  assert.equal(pilot.shield,health);assert.equal(untouched.hull,untouched.maxHull);
  const secondary=world.impacts.find(e=>e.targetId===chain.id);
  assert.equal(secondary.detonateTick,world.tick+90);
  advance(world,89);assert.equal(secondary.detonated,false);
  advance(world,1);assert.equal(secondary.detonated,true);
});

test('player-caused blast affects the boarder and active duel opponent while protecting wingmates and docked ships',()=>{
  const world=flight(),owner=pilotAt(world,'boarder',wreck.x+23),other=pilotAt(world,'other',wreck.x+44);
  const neutral=pilotAt(world,'wing',wreck.x+42),docked=pilotAt(world,'berthed',wreck.x+11);
  docked.docked=true;owner.legalId='private-owner-key';
  startTestDuel(world,owner,other);
  const event=enqueueShipBlast(world,wreck,owner.id);
  const impact=snapshot(world).impacts[0];
  assert.deepEqual(impact.blastThreats,[owner.id,other.id]);
  assert.ok(!JSON.stringify(impact).includes('private-owner-key'));
  detonateShip(world,event);
  assert.ok(owner.shield<owner.maxShield && other.shield<other.maxShield);
  assert.equal(neutral.shield,neutral.maxShield);assert.equal(docked.shield,docked.maxShield);
  const before=owner.shield,port=world.sites.find(s=>s.kind==='port');
  Object.assign(owner,{x:port.x,y:port.y,z:port.z});
  detonateShip(world,{...event,x:port.x,y:port.y,z:port.z});
  assert.equal(owner.shield,before);
});

test('reconnecting pilot sees their own countdown under their current session ID',()=>{
  const world=flight(),pilot=pilotAt(world,'first-session',wreck.x);
  pilot.legalId='private-recovery-key';
  enqueueShipBlast(world,pilot);
  world.pilots.delete(pilot.id);
  const reconnected=pilotAt(world,'second-session',wreck.x);
  Object.assign(reconnected,{legalId:pilot.legalId,trainingRecoverySeconds:4});
  const impact=snapshot(world).impacts[0];
  assert.equal(impact.targetId,reconnected.id);
  assert.ok(!JSON.stringify(impact).includes(pilot.legalId));
  assert.deepEqual(impact.blastThreats,[]);
});

test('restored countdown uses remaining simulation time and a detonated blast cannot replay',()=>{
  const world=flight();destroyShip(world,{...wreck},null);
  advance(world,60);
  const next=flight();restoreShipBlasts(next,structuredClone(savedShipBlasts(world)));
  const event=next.impacts[0];
  assert.equal(event.detonateTick,30);
  tick(next,.5);assert.equal(event.detonated,false);
  tick(next,.5);assert.equal(event.detonated,true);
  assert.deepEqual(savedShipBlasts(next),[]);
});
