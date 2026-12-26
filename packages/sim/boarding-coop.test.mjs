// Co-op boarding: a wingmate's fire must not destroy (and so despawn) a disabled prize that a partner is boarding or about to board.
// Real content (New Harbor's harbor-pirate, Epsilon's patrol), two pilots in one region, real weapon fire and the real tick.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {fireMount} from './flight-combat.mjs';
import {advanceBoarding,boardPirate,resolvePrizeDamage,BOARDING_CHANNEL_MS} from './boarding.mjs';

function setup(){
  const region=createRegion(),world=region.get('new_harbor');
  addPilot(world,'a','Ada');addPilot(world,'b','Bo');
  const a=world.pilots.get('a'),b=world.pilots.get('b'),target=world.targets.find(ship=>ship.boardable);
  Object.assign(a,{docked:false,x:target.x,y:target.y,z:target.z-55,speed:0,yaw:0,pitch:0,roll:0});
  // The wingmate is close, facing the prize, with a full capacitor.
  Object.assign(b,{docked:false,x:target.x,y:target.y+1.5,z:target.z-90,speed:0,yaw:0,pitch:0,roll:0});
  const before=target.hull;target.hull=target.hp=target.maxHull*.1;
  assert.equal(resolvePrizeDamage(world,target,before),true);
  world.randomPrize=()=>0;
  return {region,world,a,b,target};
}
const shoot=(world,pilot,times=8)=>{for(let i=0;i<times;i++){pilot.energyCooldown=0;pilot.capacitor=100;fireMount(world,pilot,'primary',.1);}};
const present=(world,ship)=>[...world.targets,...world.traffic].includes(ship);

test('a wingmate keeps firing on a prize while a partner boards it: the open channel shields it and both pilots share',()=>{
  const {region,world,a,b,target}=setup();
  const hull=target.hull;
  boardPirate(world,a,{action:'plunder',targetId:target.id,attempt:1},0);
  assert.equal(target.boardingState,'boarding');
  const credits=[a.account.credits,b.account.credits];
  shoot(world,b);shoot(world,a,2);               // mid-channel
  for(let i=0;i<30;i++){tickRegion(region,1/30);advanceBoarding(world,undefined,i*30);}
  assert.equal(target.boardingState,'boarding');
  assert.equal(target.hull,hull);assert.ok(!target.destroyed&&present(world,target));
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'plundered');
  assert.ok(present(world,target));
  assert.ok(a.account.credits>credits[0]&&b.account.credits>credits[1],'both pilots are paid their share');
  assert.deepEqual(target.prizeManifest.map(row=>row.name).sort(),['Ada','Bo']);
  // Once plundered the hulk is ordinary wreckage again.
  const plundered=target.hull;
  for(let i=0;i<300&&target.hull>0;i++)shoot(world,b,1);
  assert.ok(target.hull<plundered&&target.hull<=0,'the plundered hulk takes fire again');
});

test('a docked partner in the same system also shares, and the prize persists through the channel',()=>{
  const {world,a,b,target}=setup();
  Object.assign(b,{docked:true,portId:'harbor'});
  boardPirate(world,a,{action:'plunder',targetId:target.id,attempt:1},0);
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'plundered');assert.ok(present(world,target));
  assert.equal(target.prizeManifest.length,2);
});

test('every wing member in flight nearby is told of a failed breach and of the scuttling, not just the boarder',()=>{
  const {world,a,b,target}=setup();
  addPilot(world,'c','Cy');addPilot(world,'d','Di');
  const c=world.pilots.get('c'),d=world.pilots.get('d');
  Object.assign(c,{docked:true,portId:'harbor'});                                             // docked: not in flight, no notice
  Object.assign(d,{docked:false,x:target.x+20000,y:target.y,z:target.z,speed:0});            // out of comms range
  world.randomPrize=()=>.999;
  boardPirate(world,a,{action:'plunder',targetId:target.id,attempt:1},0);
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'repelled');
  assert.match(a.account.lawNotice,/repelled.*charges armed/);
  assert.match(b.account.lawNotice,/Ada.s boarding team was repelled/);
  assert.doesNotMatch(c.account.lawNotice??'',/repelled/);
  assert.doesNotMatch(d.account.lawNotice??'',/repelled/);
  boardPirate(world,a,{action:'plunder',targetId:target.id,attempt:2},2*BOARDING_CHANNEL_MS+2000);
  advanceBoarding(world,undefined,3*BOARDING_CHANNEL_MS+2000);
  assert.equal(target.boardingState,'scuttled');assert.ok(target.destroyed);
  assert.match(a.account.lawNotice,/Boarding failed.*self-destructing/);
  assert.match(b.account.lawNotice,/Ada.s boarding team failed.*self-destructing/);
  assert.doesNotMatch(c.account.lawNotice??'',/self-destructing/);
  assert.doesNotMatch(d.account.lawNotice??'',/self-destructing/);
});

test('the boarder leaving mid-channel releases the prize cleanly; the wingmate can board it and fire is deflected again',()=>{
  const {world,a,b,target}=setup();
  boardPirate(world,a,{action:'plunder',targetId:target.id,attempt:1},0);
  assert.equal(target.boardingState,'boarding');
  world.pilots.delete('a');                       // disconnect / leave
  advanceBoarding(world,undefined,1000);
  assert.equal(target.boardingState,'disabled');
  assert.equal(target.boardingPilotId,undefined);
  const hull=target.hull;shoot(world,b);
  assert.equal(target.hull,hull);assert.ok(present(world,target)&&!target.destroyed);
  boardPirate(world,b,{action:'plunder',targetId:target.id,attempt:1},2000);
  advanceBoarding(world,undefined,2000+BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'plundered');
  assert.deepEqual(target.prizeManifest.map(row=>row.name),['Bo']);
});

test('outside the channel a disabled prize takes fire as before: a destroy objective can still finish it',()=>{
  const {world,b,target}=setup();
  const alive=ship=>!ship.destroyed&&ship.hull>0;   // the mission destroy / disable objective test (mission-system.mjs objectiveResult)
  assert.ok(target.disabled&&alive(target));
  const hull=target.hull;
  for(let i=0;i<300&&alive(target);i++)shoot(world,b,1);
  assert.ok(target.hull<hull&&!alive(target),'fire from a pilot destroys a disabled, boardable ship that is not being boarded');
});

test('a prize destroyed while its channel is open (path that skips applyHit) releases the channel',()=>{
  const {world,a,target}=setup();
  boardPirate(world,a,{action:'plunder',targetId:target.id,attempt:1},0);
  assert.equal(target.boardingState,'boarding');
  const before=target.hull;target.hull=0;
  assert.equal(resolvePrizeDamage(world,target,before),false);
  assert.equal(target.boardingState,'destroyed');
  assert.equal(target.boardingPilotId,undefined);assert.equal(target.boardingEndsAt,0);assert.equal(target.breachChance,undefined);
});

test('an ambient patrol is shielded the same way during its channel and not before',()=>{
  const world=createRegion().get('epsilon');
  addPilot(world,'a','Ada');
  const patrol=world.ambientTraffic?.find(ship=>ship.kind==='patrol');
  assert.ok(patrol,'epsilon patrol exists');
  Object.assign(patrol,{shield:0,armor:0,hull:patrol.maxHull*.1+6});
  const pilot=world.pilots.get('a');
  Object.assign(pilot,{x:patrol.x,y:patrol.y+1.5,z:patrol.z-50,yaw:0,pitch:0,roll:0,docked:false});
  shoot(world,pilot,1);
  assert.ok(patrol.disabled&&patrol.hull>0);
  world.randomPrize=()=>0;
  boardPirate(world,pilot,{action:'plunder',targetId:patrol.id},0);
  assert.equal(patrol.boardingState,'boarding');
  const hull=patrol.hull;shoot(world,pilot,3);
  assert.equal(patrol.hull,hull);
});

test('a second pilot ordering a boarding during an open channel is told who is boarding, and the channel is untouched',()=>{
  const {world,a,b,target}=setup();
  boardPirate(world,a,{action:'plunder',targetId:target.id,attempt:1},0);
  const ends=target.boardingEndsAt;
  boardPirate(world,b,{action:'plunder',targetId:target.id,attempt:1},500);
  assert.match(b.account.lawNotice,/Already being boarded by Ada/);
  assert.equal(target.boardingPilotId,'a');assert.equal(target.boardingEndsAt,ends);
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'plundered');
  assert.equal(target.prizeManifest.length,2);
});
