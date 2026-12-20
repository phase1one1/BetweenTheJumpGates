import assert from 'node:assert/strict';
import test from 'node:test';
import {attachFlightComms} from './flight-comms.mjs';
import {createRegion,joinRegion,regionalState} from '../../packages/sim/regional.mjs';
import {launchFrontierEncounter} from '../../packages/sim/frontier-encounters.mjs';
import {distressHit,stepDistress} from '../../packages/sim/distress-rescue.mjs';

test('a direct call beyond the Mayday range opens rescue terms on the real flight channel',()=>{
  const region=createRegion(),world=region.get('riftwatch');
  joinRegion(region,'pilot','Rescuer');
  const home=region.get('epsilon'),pilot=home.pilots.get('pilot');
  home.pilots.delete(pilot.id);world.pilots.set(pilot.id,pilot);
  Object.assign(pilot,{x:8500,y:150,z:400});
  const event=launchFrontierEncounter(world,pilot,'distress',()=>.21);
  assert.ok(event);
  const freighter=world.raiders.find(ship=>ship.id===event.freighterId);
  pilot.x=freighter.x-11000;
  const state=regionalState(region,pilot.id);
  assert.equal(state.distress,null);
  assert.equal(state.distressChannel.freighterId,freighter.id);
  assert.equal(state.distressChannel.canAccept,true);
  assert.equal(state.distressChannel.canAdvance,true);
  assert.ok(state.traffic.some(ship=>ship.id===freighter.id));

  const handlers=new Map(),messages=[];
  const client={sessionId:pilot.id,send:(type,data)=>messages.push({type,...data})};
  let commits=0;
  attachFlightComms({region,clients:[client],onMessage:(type,handler)=>handlers.set(type,handler)},()=>commits++);
  const hail=(data={})=>handlers.get('hail')(client,{kind:'traffic',id:freighter.id,...data});
  const balance=pilot.account.credits;
  hail();
  assert.match(messages.at(-1).line,/120 cr.*advance 20 cr/);
  assert.equal(pilot.account.credits,balance);
  hail({eventId:'old-event',action:'rescue-advance'});
  assert.match(messages.at(-1).line,/expired/);
  hail({eventId:event.id,action:'rescue-advance'});
  assert.match(messages.at(-1).line,/20 cr transferred/);
  assert.equal(pilot.account.credits,balance+20);
  for(const ship of world.raiders.filter(ship=>event.attackerIds.includes(ship.id))){
    distressHit(world,pilot,ship);ship.hull=0;
  }
  stepDistress(world,event,0);
  const claim={eventId:event.id,action:'rescue-claim'};
  hail(claim);hail(claim);
  assert.equal(pilot.account.credits,balance+120);
  assert.equal(commits,2);

  world.pilots.delete(pilot.id);home.pilots.set(pilot.id,pilot);
  assert.equal(regionalState(region,pilot.id).distressChannel,undefined);
  hail(claim);
  assert.match(messages.at(-1).line,/closed/);
  assert.equal(commits,2);
});
