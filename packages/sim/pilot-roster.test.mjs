import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,joinRegion,locate,pilotRoster} from './regional.mjs';
import {requestDuel,duelView} from './pilot-duels.mjs';

// Owner 2026-11-29: every other human pilot is a friend unless hostile (active duel or pending offer).
function fleet() {
  const region=createRegion();
  for(const id of ['ann','bob','cy','dee'])joinRegion(region,id,id.toUpperCase());
  const pilots=Object.fromEntries(['ann','bob','cy','dee'].map(id=>[id,locate(region,id).pilots.get(id)]));
  return {region,pilots};
}
const launch=(pilot,x)=>{pilot.docked=false;pilot.portId=null;pilot.x=x;pilot.y=0;pilot.z=0;};

test('roster lists flying, docked and hyperspace pilots, with positions only inside the recipient system',()=>{
  const {region,pilots}=fleet();
  launch(pilots.ann,0);launch(pilots.bob,40000);
  const port=region.get('epsilon').sites.find(site=>site.kind==='port');
  assert.ok(port,'a real Epsilon port');
  Object.assign(pilots.cy,{docked:true,portId:port.id});
  // dee leaves for the neighbouring system and is on the lane.
  const epsilon=region.get('epsilon'),away=region.get('new_harbor');
  epsilon.pilots.delete('dee');away.pilots.set('dee',pilots.dee);
  pilots.dee.docked=false;pilots.dee.jump={phase:'hyperspace',destination:'centauri_prime',remaining:5};
  const roster=pilotRoster(region,'ann'),by=Object.fromEntries(roster.map(entry=>[entry.id,entry]));
  assert.deepEqual(Object.keys(by).sort(),['bob','cy','dee']);
  assert.equal(by.bob.status,'flight');assert.equal(by.bob.sameSystem,true);assert.equal(by.bob.x,40000);
  assert.equal(by.bob.systemId,'epsilon');assert.ok(by.bob.ship.length>0);
  assert.equal(by.cy.status,'docked');assert.equal(by.cy.portId,pilots.cy.portId);
  assert.ok(by.cy.portName && by.cy.portName!==pilots.cy.portId,'a port name, not a raw id');
  assert.equal(by.cy.x,undefined);
  assert.equal(by.dee.status,'hyperspace');assert.equal(by.dee.destination,'centauri_prime');
  assert.ok(by.dee.destinationName && by.dee.destinationName!=='centauri_prime');
  assert.equal(by.dee.x,undefined);
  // A pilot in another system flying (not docked) has a system but no position for the recipient.
  pilots.dee.jump=null;
  const other=Object.fromEntries(pilotRoster(region,'ann').map(entry=>[entry.id,entry]));
  assert.equal(other.dee.status,'flight');assert.equal(other.dee.systemId,'new_harbor');assert.equal(other.dee.x,undefined);
  assert.equal(JSON.stringify(roster).includes('account'),false,'no account data leaves the roster');
});

test('a duel offer or an active duel hides the pilot from that recipient only',()=>{
  const {region,pilots}=fleet();
  launch(pilots.ann,0);launch(pilots.bob,500);launch(pilots.cy,900);
  assert.equal(requestDuel(region,pilots.ann,{action:'challenge',targetId:'bob',requestId:'r1'}),true);
  const ids=id=>pilotRoster(region,id).map(entry=>entry.id).sort();
  assert.deepEqual(ids('ann'),['cy','dee'],'pending offer: the challenger no longer sees the challenged pilot');
  assert.deepEqual(ids('bob'),['cy','dee'],'and the challenged pilot no longer sees the challenger');
  assert.deepEqual(ids('cy'),['ann','bob','dee'],'bystanders still see both as friends');
  const view=duelView(region,pilots.bob);
  assert.equal(requestDuel(region,pilots.bob,{action:'accept',duelId:view.id,revision:view.revision}),true);
  assert.deepEqual(ids('ann'),['cy','dee'],'active duel keeps them hostile');
  assert.deepEqual(ids('cy'),['ann','bob','dee']);
  const decline=duelView(region,pilots.ann);
  assert.ok(decline);
});
