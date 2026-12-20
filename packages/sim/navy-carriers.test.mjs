import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';
import {member,convoyUnderFire,advanceFleets,activeFleetContacts,fleetVisitSeconds,transferFleetWaves} from './faction-fleet.mjs';
import {bayPoint} from './carrier-deck.mjs';
import {followRoute,moveAlertTraffic} from './flight-traffic.mjs';

function patrol(standing=false,stageLaunch=false){
  const world=createWorld('sol');
  addPilot(world,'aggressor','Aggressor');
  const pilot=Object.assign(world.pilots.get('aggressor'),{x:15000,y:0,z:15000,docked:false});
  const carrier=Object.assign(member('flagship','omega','Carrier'),{x:15000,z:14000,yaw:.75,pitch:.1});
  const wave={id:'local',faction:'earth',seconds:30,gateRevision:3,crossings:0,contractId:'patrol',members:[carrier],
    standing,clock:0,respawn:[],destinationSystemId:'proxima',itinerary:['sol','proxima'],lane:0};
  Object.assign(world,{fleetWaves:[wave],traffic:[],ambientTraffic:[],raiders:[],targets:[]});
  if(stageLaunch)Object.assign(carrier,{vx:29,vy:-15,vz:63});
  convoyUnderFire(world,carrier,pilot);
  const fighters=()=>wave.members.filter(craft=>craft.launchedComplement&&!craft.destroyed);
  const step=()=>advanceFleets(world,1/30,moveAlertTraffic,followRoute);
  if(stageLaunch)return {world,carrier,fighters};
  for(let i=0;i<90&&fighters().length<2;i++)step();
  assert.equal(fighters().length,2);
  return {world,pilot,carrier,wave,fighters,step};
}

test('each launch clears its moving bay before normal patrol movement takes over',()=>{
  for(const standing of [false,true]){
    const {world,carrier,fighters}=patrol(standing,true);
    const [first]=fighters();
    assert.ok(first.captainTier&&first.flightCrew);
    const point=bayPoint(carrier,first.carrierSlot);
    const separation=()=>Math.hypot(first.x-carrier.x,first.y-carrier.y,first.z-carrier.z);
    const start=separation();
    for(const axis of ['x','y','z'])assert.equal(first[axis],point[axis]);
    const executed=new Set();
    const simulate=(world,craft,dt)=>{
      executed.add(craft);
      if(craft===carrier)for(const axis of ['x','y','z'])craft[axis]+=dt*craft['v'+axis];
      return true;
    };
    for(let i=0;i<60;i++)advanceFleets(world,1/30,simulate,()=>{});
    const [,second]=fighters();
    assert.ok(separation()>start+190,'the fighter moved outward relative to its carrier');
    assert.equal(first.launchSeconds,undefined);
    assert.ok(second.launchSeconds>0,'the staggered second fighter still has to clear its bay');
    assert.ok(!executed.has(first)&&!executed.has(second));
    advanceFleets(world,1/30,simulate,()=>{});
    assert.ok(executed.has(first)&&!executed.has(second));
  }
});

test('the wave recovers the survivor, services it, and never replaces a destroyed slot',()=>{
  const {world,pilot,carrier,wave,fighters,step}=patrol();
  const [survivor,lost]=fighters();
  Object.assign(lost,{destroyed:true,hull:0});
  survivor.armor=0;survivor.shield=0;survivor.mainAmmo=0;
  pilot.docked=true;
  for(let i=0;i<1800&&fighters().length;i++)step();
  assert.ok(!activeFleetContacts(world).includes(survivor));
  assert.deepEqual(carrier.carrierDeck.slots.map(slot=>slot.state),['service','lost']);
  pilot.docked=false;
  convoyUnderFire(world,carrier,pilot);
  assert.equal(fighters().length,0);
  for(let i=0;i<900&&!fighters().length;i++)step();
  assert.equal(fighters().length,1);
  const [replacement]=fighters();
  assert.notEqual(replacement.id,survivor.id);
  assert.equal(replacement.carrierSlot,survivor.carrierSlot);
  assert.equal(replacement.hull,replacement.maxHull);
  assert.equal(replacement.armor,replacement.maxArmor);
  assert.notEqual(replacement.mainAmmo,0);
  assert.equal(wave.members.filter(ship=>ship.launchedComplement).length,2);
});

test('gate-bound patrol waits for recovery and transfers only the carrier and its serviced deck',()=>{
  const {world,carrier,wave,fighters,step}=patrol();
  wave.seconds=fleetVisitSeconds-8;
  for(const craft of wave.members)craft.routeDelay=0;
  for(const fighter of fighters())fighter.z+=700;
  step();
  assert.equal(carrier.carrierDeck.recalling,true);
  assert.notEqual(wave.gatePhase,'departure');
  for(let i=0;i<1600&&fighters().length;i++){
    assert.notEqual(wave.gatePhase,'departure');
    step();
  }
  assert.equal(fighters().length,0);
  assert.ok(carrier.carrierDeck.slots.every(slot=>slot.state==='service'||slot.state==='ready'));
  const destination=createWorld('proxima');
  Object.assign(destination,{traffic:[],ambientTraffic:[],raiders:[],targets:[],fleetWaves:[]});
  wave.seconds=10000;
  transferFleetWaves(new Map([['sol',world],['proxima',destination]]));
  assert.ok(destination.fleetWaves.includes(wave));
  assert.equal(wave.members.length,1);
  assert.equal(wave.members[0].carrierDeck.slots.length,2);
});

test('standing carrier delays a withdrawal, then resumes once the wing has landed',()=>{
  const {carrier,wave,fighters,step}=patrol(true);
  for(const craft of wave.members)craft.withdrawal='approach';
  step();
  assert.equal(carrier.withdrawal,undefined);
  assert.equal(carrier.carrierDeck.pendingGate,true);
  assert.ok(fighters().every(fighter=>!fighter.launchSeconds),'recall preempts the launch leg');
  for(const fighter of fighters())Object.assign(fighter,bayPoint(carrier,fighter.carrierSlot),{vx:0,vy:0,vz:0});
  step();
  assert.equal(fighters().length,0);
  assert.equal(carrier.withdrawal,'approach');
  assert.equal(carrier.carrierDeck.pendingGate,undefined);
});

test('a lost carrier or a missed rendezvous sends its remaining wing away independently',()=>{
  for(const reason of ['lost','timeout']){
    const {carrier,fighters,step}=patrol();
    if(reason==='lost')Object.assign(carrier,{destroyed:true,hull:0});
    else {
      carrier.retreating=true;
      for(const fighter of fighters())fighter.carrierRecallSeconds=91;
    }
    step();
    assert.ok(fighters().every(craft=>craft.retreating));
    assert.ok(carrier.carrierDeck.slots.every(slot=>slot.state==='lost'));
  }
});
