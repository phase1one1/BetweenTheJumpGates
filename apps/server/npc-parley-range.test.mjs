import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,joinRegion} from '../../packages/sim/regional.mjs';
import {launchRaider} from '../../packages/sim/raider-encounters.mjs';
import {attachFlightComms} from './flight-comms.mjs';

test('server hail and payment work far across the same system and reject the old quote after a system change',()=>{
 const region=createRegion();joinRegion(region,'p','Pilot');const world=region.get('epsilon'),pilot=world.pilots.get('p');
 pilot.account.credits=500;launchRaider(world,pilot);const ship=world.raiders[0];ship.x=pilot.x+30000;
 const handlers=new Map(),messages=[],client={sessionId:'p',send:(type,data)=>messages.push({type,...data})};
 const room={region,clients:[client],onMessage:(type,handler)=>handlers.set(type,handler)};let commits=0;
 attachFlightComms(room,()=>commits++);const hail=handlers.get('hail');
 hail(client,{kind:'traffic',id:ship.id});const offer=messages.at(-1).withdrawalOffer;assert.ok(offer);
 ship.x=pilot.x-30000;hail(client,{...offer,action:'pay-withdrawal'});
 assert.match(messages.at(-1).line,/received/);assert.equal(pilot.account.credits,500-offer.price);assert.equal(commits,1);

 launchRaider(world,pilot);const next=world.raiders.at(-1);next.x=pilot.x+30000;
 // Payment callbacks are not rate limited, while regular hails are; use a new
 // client session object for a fresh, legitimately requested quote.
 const other={sessionId:'p',send:(type,data)=>messages.push({type,...data})};room.clients=[other];
 hail(other,{kind:'traffic',id:next.id});const stale=messages.at(-1).withdrawalOffer;assert.ok(stale);
 world.pilots.delete('p');region.get('new_harbor').pilots.set('p',pilot);
 const before=pilot.account.credits;hail(other,{...stale,action:'pay-withdrawal'});
 assert.match(messages.at(-1).line,/unavailable|No credits/i);assert.equal(pilot.account.credits,before);assert.equal(commits,1);
});
