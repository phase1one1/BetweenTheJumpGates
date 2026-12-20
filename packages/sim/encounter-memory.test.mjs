import test from 'node:test';
import assert from 'node:assert/strict';
import {fleetThanks,fleetBulletin,isSensitive} from './encounter-memory.mjs';
import {acknowledgeFollowup} from './encounter-followup.mjs';
import {seasonIncidents} from './encounter-seasons.mjs';

test('fleet bulletins keep each credited pilot on their actual side',()=>{
  const effect={systemId:'narn',incident:{fleet:[{name:'Kestrel',side:'narn',enemy:'centauri'},
    {name:'Lark',side:'centauri',enemy:'narn'}]}};
  const narn=fleetBulletin(effect,'narn'),centauri=fleetBulletin(effect,'centauri');
  assert.match(narn.body,/Kestrel/);
  assert.match(narn.body,/singled out Kestrel.*identified Lark.*opposing fleet/);
  assert.match(centauri.body,/Lark/);
  assert.match(centauri.body,/commended Lark.*protested interference by Kestrel.*opposing fleet/);
  assert.notEqual(narn.source,centauri.source);
  assert.match(narn.headline,/Narn.*Centauri.*Narn/);
  const neutral=fleetBulletin(effect,'earth');
  assert.match(neutral.body,/Kestrel supported Narn ships/);
  assert.match(neutral.body,/Lark supported Centauri ships/);
  const opponent=fleetBulletin({incident:{fleet:[effect.incident.fleet[0]]}},'centauri');
  assert.match(opponent.body,/opposing/);
  assert.match(opponent.body,/protested interference by Kestrel.*opposing fleet/);
  assert.equal(fleetBulletin({incident:{}},'narn'),undefined);
  assert.match(fleetThanks('narn','centauri','narn','Kestrel'),/Kestrel.*Centauri.*Narn/);
  assert.notEqual(fleetThanks('narn','centauri','narn','Kestrel'),fleetThanks('earth','centauri','narn','Kestrel'));
  assert.doesNotMatch(fleetThanks('bad','bad','unknown','Pilot'),/unknown|bad/);
});

test('private patrol follow-ups recall every theme and retain craft and captain',()=>{
  const lines=new Set();
  for(const theme of seasonIncidents){
    const contact={id:'event',followup:{name:'Captain Vale · Wanderer',theme:theme.id}};
    const pilot={account:{encounterHistory:[contact]}};
    acknowledgeFollowup({systemId:'sol'},pilot,{name:'Patrol 1'},contact,'threat');
    assert.equal(pilot.encounterHail.speaker,contact.followup.name);
    assert.match(pilot.encounterHail.text,/Patrol 1 is breaking off patrol/);
    assert.equal(pilot.account.encounterHistory[0].followup.usedOn,'threat');
    assert.doesNotMatch(pilot.encounterHail.text,/got us out alive last time/);
    lines.add(pilot.encounterHail.text);
  }
  assert.equal(lines.size,seasonIncidents.length);
  const contact={id:'old',followup:{name:'Old contact'}};
  const pilot={account:{encounterHistory:[contact]}};
  acknowledgeFollowup({systemId:'sol'},pilot,{name:'Patrol'},contact,'raider');
  assert.match(pilot.encounterHail.text,/got us out alive last time/);
  const fleet={id:'fleet',followup:{name:'Narn command',faction:'narn',enemy:'centauri'}};
  pilot.account.encounterHistory=[fleet];
  acknowledgeFollowup({systemId:'sol'},pilot,{name:'Patrol'},fleet,'raider');
  assert.match(pilot.encounterHail.text,/support against Centauri ships/);
});

test('confidential subject classification includes every protected theme',()=>{
  for(const id of ['sealed-research','resistance-courier','nightwatch-witness','raid-recorder',
    'proxima-defectors','shipping-attacks','telepath-asylum'])assert.ok(isSensitive(id),id);
  assert.equal(isSensitive('ragesh-seed'),false);
  assert.equal(isSensitive(undefined),false);
});
