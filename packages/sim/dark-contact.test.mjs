// Faction consequences P8: the dark-contact spawner is deterministic, capped at one per system, never hostile and always fleeting.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot,tick} from './flight.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {advanceDarkContact,darkContactRange,darkLingerSeconds,darkWindowSeconds,darkRumors} from './dark-contact.mjs';
import {darkContactWindow,darkContactKind} from './consequence-lean.mjs';
import {trafficSnapshot,trafficWeapon,reactToAttack,advanceAmbientTraffic} from './flight-traffic.mjs';
import {landingNews} from './landing-news.mjs';

function setup(systemId='gorash',year=2259,{flying=true}={}){
  const region=createRegion(),state=initializeMissionSystem(region,[]);
  state.year=year;
  const world=region.get(systemId);
  addPilot(world,'a','Pilot A');const pilot=world.pilots.get('a');
  Object.assign(pilot,flying?{docked:false,portId:null,x:100,y:0,z:200}:{docked:true,portId:world.sites.find(site=>site.kind==='port').id});
  return {region,state,world,pilot};
}
const run=(world,seconds,step=1)=>{const seen=[];for(let t=0;t<seconds;t+=step){advanceDarkContact(world,step);seen.push((world.darkContacts??[]).map(c=>c.id).join(','));}return seen;};

test('a world with no mission graph is inert',()=>{
  const world=createRegion().get('gorash');addPilot(world,'a','Pilot A');
  assert.equal(advanceDarkContact(world,1000),null);
  assert.equal(world.darkContacts,undefined);assert.equal(world.darkBulletin,undefined);
});

test('the spawner is deterministic: the same system and year give the same windows and the same contact',()=>{
  const a=setup('gorash',2261),b=setup('gorash',2261);
  const seenA=run(a.world,3600),seenB=run(b.world,3600);
  assert.deepEqual(seenA,seenB);
  assert.ok(seenA.some(Boolean),'at least one contact in an hour at Gorash in 2261');
  assert.deepEqual(a.world.darkBulletin,b.world.darkBulletin);
  const first=index=>darkContactWindow(a.state,'gorash',index,{active:0,seed:'world'});
  const windows=[...Array(60).keys()].filter(i=>first(i).spawn);
  assert.ok(windows.length>0&&a.world.darkState.window===60,'the hour holds exactly 60 windows');
  // The id of every contact carries the window index it came from.
  const ids=new Set(seenA.flatMap(s=>s.split(',').filter(Boolean)));
  for(const id of ids)assert.ok(windows.includes(Number(id.split('-').at(-1))),'contact '+id+' came from a window that spawns');
});

test('at most one dark contact exists in a system, in every second of a long run',()=>{
  const {world}=setup('gorash',2261);
  let spawned=0,previous='';
  for(const row of run(world,6*3600)){assert.ok(row.split(',').filter(Boolean).length<=1);if(row&&row!==previous)spawned++;previous=row;}
  assert.ok(spawned>5,'the cap is tested against many spawns, not an empty run');
});

test('a contact is a sensor return at the edge of the radar that vanishes after its linger time',()=>{
  const {world,pilot}=setup('gorash',2261);
  let contact;
  for(let t=0;t<7200&&!contact;t++){advanceDarkContact(world,1);contact=world.darkContacts[0];}
  assert.ok(contact,'a contact appears');
  const distance=()=>Math.hypot(contact.x-pilot.x,contact.z-pilot.z);
  assert.ok(Math.abs(distance()-darkContactRange)<1&&darkContactRange<6000);
  const spawnedAt=contact.age;
  for(let t=0;t<darkLingerSeconds-2;t++)advanceDarkContact(world,1);
  assert.equal(world.darkContacts[0],contact,'still there before the linger time');
  assert.ok(Math.abs(Math.hypot(contact.x-pilot.x,contact.z-pilot.z)-darkContactRange)<1,'holds the radar edge while the pilot moves');
  pilot.x+=900;
  for(let t=0;t<3;t++)advanceDarkContact(world,1);
  assert.equal(world.darkContacts.includes(contact),false,'gone after '+darkLingerSeconds+' s');
  assert.equal(spawnedAt,0);
});

test('a contact is never hostile, armed, boardable or damaging, and attacking it is no crime',()=>{
  const {world,pilot}=setup('gorash',2261);
  for(let t=0;t<7200&&!world.darkContacts?.length;t++)advanceDarkContact(world,1);
  const contact=world.darkContacts[0];assert.ok(contact);
  assert.equal(trafficWeapon(contact),null);
  assert.equal(contact.invulnerable,true);assert.equal(contact.boardable,false);
  const row=trafficSnapshot(world).find(entry=>entry.id===contact.id);
  assert.ok(row,'the contact is on the scanner list');
  assert.equal(row.kind,'dark-contact');assert.equal(row.armed,false);assert.equal(row.aggressor??null,null);assert.equal(row.boardable??false,false);
  // Attack it: no local heat, no aggressor, no notice, and the tick keeps it passive.
  const before=JSON.stringify(pilot.account.localHeat??null);
  reactToAttack(world,contact,pilot);
  assert.equal(JSON.stringify(pilot.account.localHeat??null),before);assert.equal(contact.aggressor,null);assert.equal(pilot.account.lawNotice,undefined);
  contact.aggressor=pilot.id;contact.alertSeconds=30;
  advanceDarkContact(world,1);
  assert.equal(contact.aggressor,null);assert.equal(contact.alertSeconds,0);
});

test('a low-lean system shows only a rumour: no craft is ever spawned',()=>{
  const {state,world}=setup('new_harbor',2261);
  assert.equal(darkContactKind(state,'new_harbor'),'rumor');
  const seen=run(world,6*3600);
  assert.ok(seen.every(row=>row===''),'no craft');
  assert.ok(world.darkBulletin,'a rumour is posted by some window');
  assert.equal(world.darkBulletin.kind,'rumor');
  assert.ok(darkRumors.rumor.some(([headline])=>headline===world.darkBulletin.headline));
});

test('with nobody flying the window posts a rumour and spawns no craft',()=>{
  const {world}=setup('gorash',2261,{flying:false});
  const seen=run(world,6*3600);
  assert.ok(seen.every(row=>row===''));
  assert.ok(world.darkBulletin);
});

test('a rumour reaches the port bulletins and carries no number',()=>{
  const {region,world}=setup('gorash',2261);
  run(world,3600);
  assert.ok(world.darkBulletin,'a bulletin exists after an hour');
  const items=landingNews(region,world,{routes:[],systemName:'Gorash'});
  const found=items.find(item=>item.headline===world.darkBulletin.headline);
  assert.ok(found,'the rumour appears in the landing news');
  assert.doesNotMatch(found.body,/\d/);
});

test('the year and its canon lean set the chance of a window spawning (E10: missions no longer move lean)',()=>{
  const {state}=setup('gorash',2259);
  const base=darkContactWindow(state,'gorash',0,{active:0,seed:'world'});
  assert.deepEqual(darkContactWindow(state,'gorash',0,{active:0,seed:'world'}),base,'the same inputs give the same window');
  state.year=2260;
  const later=darkContactWindow(state,'gorash',0,{active:0,seed:'world'});
  assert.ok(later.weight!==base.weight,'a new year reads a new envelope row');
});

test('the hook runs through the real traffic advance and the whole thing stays inside the tick',()=>{
  const {world}=setup('gorash',2261);
  for(let t=0;t<darkWindowSeconds*3;t++)advanceAmbientTraffic(world,1);
  assert.equal(world.darkState.window,3);
  assert.ok((world.darkContacts??[]).length<=1);
  assert.doesNotThrow(()=>tick(world,1/10));
});
