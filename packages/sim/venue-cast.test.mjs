// Social areas phase 1 (owner 2026-12-05): who is in a venue. Real content (venues, rumours, missions) through the real projection.
import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {socialVenues} from '../../content/systems/social-venues.mjs';
import {venueRumours} from '../../content/systems/venue-rumours.mjs';
import {venueOf,offerResident,venueResidents} from './mission-venue.mjs';
import {portById} from './port-services.mjs';
import {offerOf} from './mission-offers.mjs';
import {venueCastFor,hearTopic,rumoursFor,MAX_OTHERS,MAX_HEARD,venueRegular} from './venue-cast.mjs';
import {venueCast} from '../../apps/client/venue-offers.mjs';
import {validateAllContent,checkSocialVenues} from './content-validation.mjs';

const defs=[...missionDefinitions];
function setup(portId,{year=2258,flags={}}={}){
  const region=createRegion(),w=region.get('epsilon');attachMissionRewardAdapter(region);region.missionOnline=new Set();
  addPilot(w,'p','Pilot');const pilot=w.pilots.get('p');pilot.legalId='seat-p';Object.assign(pilot,{docked:true,portId});region.missionOnline.add('seat-p');
  initializeMissionSystem(region,defs);
  Object.assign(region.missionGraph,{year,flags:{...flags}});
  return {region,pilot,view:()=>missionSystemView(region,pilot,defs)};
}
const names=view=>view.venue.cast.map(member=>member.name);

test('every venue has exactly one regular, and content validation holds', () => {
  for(const [id,venue] of Object.entries(socialVenues))assert.equal(venue.contacts.filter(contact=>contact.regular).length,1,id);
  assert.deepEqual(validateAllContent().filter(problem=>problem.file==='social-venues'),[]);
  const two=structuredClone(socialVenues);two.station.contacts[1].regular=true;
  assert.ok(checkSocialVenues({venues:two,rumours:venueRumours}).some(problem=>/exactly one regular/.test(problem.message)));
});

test('a venue with no offers shows only its regular (Kilo mess, 2258, nothing on offer)', () => {
  const env=setup('surface'),view=env.view();
  assert.deepEqual(names(view),['Nessa Boyd']);
  assert.deepEqual(view.residents,['Nessa Boyd']);
  assert.equal(view.venue.cast[0].reason,'rumours');
  assert.ok(view.venue.rumours.length<=3,'2258 has no rumours any more: the tip, the primers and the greeting do that job');
});

test('a venue with a story lead shows the regular plus the lead giver with a reason tag', () => {
  const env=setup('surface');
  env.region.missionGraph.resolved.push('ch1-firing-line');// opens the foundry side offer, which Oren Pell gives
  const view=env.view();
  assert.deepEqual(names(view),['Nessa Boyd','Oren Pell']);
  assert.equal(view.venue.cast[1].reason,'has work');
  // the client turns it into a cast: contact copies, regular first, rumours as extra topics of the regular only
  const cast=venueCast(socialVenues.surface,view);
  assert.deepEqual(cast.map(contact=>contact.name),['Nessa Boyd','Oren Pell']);
  assert.equal(cast[1].reason,'has work');
  assert.equal(cast[0].topics.length,socialVenues.surface.contacts[0].topics.length+view.venue.rumours.length);
  assert.equal(cast[1].topics.length,socialVenues.surface.contacts[1].topics.length);
});

test('a one-person venue is only its regular; the client never shows the whole room before the projection arrives', () => {
  assert.deepEqual(venueCast(socialVenues.station,null).map(contact=>contact.name),['Sera Imani']);
  assert.deepEqual(names(setup('harbor').view()).slice(0,1),['Oren Pike']);
});

test('the Zócalo shows the regular and at most 3 others, canon speakers first only while they have something unheard', () => {
  for(const year of [2258,2259,2260,2261,2262]){
    const env=setup('station',{year}),view=env.view();
    assert.equal(view.venue.cast[0].name,'Sera Imani');
    const others=view.venue.cast.slice(1);
    const givers=new Set(view.offers.filter(row=>row.here&&row.eligible&&row.resident).map(row=>row.resident));
    assert.ok(others.length<=Math.max(MAX_OTHERS,givers.size),year+': '+names(view));
    for(const member of others)assert.ok(member.reason,member.name+' has a reason in '+year);
  }
});

test('every present non-regular has a non-empty reason; a heard canon speaker keeps the tag in the client for the visit', () => {
  const env=setup('station',{year:2258}),view=env.view(),seen=new Set();
  for(const member of view.venue.cast.slice(1))assert.ok(member.reason?.length,member.name);
  const canon=view.venue.cast.find(member=>member.reason==='in town'),contact=socialVenues.station.contacts.find(entry=>entry.name===canon.name);
  assert.equal(venueCast(socialVenues.station,view,seen).find(entry=>entry.name===canon.name).reason,'in town');
  for(let topic=0;topic<contact.topics.length;topic++)missionOrder(env.region,env.pilot,{action:'venueTopic',contact:canon.name,topic},defs);
  assert.equal(venueCast(socialVenues.station,env.view(),seen).find(entry=>entry.name===canon.name).reason,'in town');
});

test('a canon speaker with every topic heard and no offer is gone next visit; heard topics are range-checked and capped', () => {
  const env=setup('station',{year:2258}),venue=socialVenues.station;
  const canonBefore=env.view().venue.cast.filter(member=>member.reason==='in town');
  assert.ok(canonBefore.length>0,'a canon speaker is in the Zócalo in 2258');
  const who=canonBefore[0].name,contact=venue.contacts.find(entry=>entry.name===who);
  for(let topic=0;topic<contact.topics.length;topic++)assert.equal(missionOrder(env.region,env.pilot,{action:'venueTopic',contact:who,topic},defs),true);
  assert.ok(!names(env.view()).includes(who),'heard everything: not here next visit');
  assert.ok(env.pilot.account.venueHeard.includes(who+'#0'));
  // bad ids are refused and change nothing
  const before=structuredClone(env.pilot.account.venueHeard);
  for(const order of [{contact:'Nobody',topic:0},{contact:'Sera Imani',topic:9},{contact:'Sera Imani',topic:-1},{contact:'Sera Imani',topic:1.5},{contact:'Sera Imani',rumour:'nope'},{contact:'Daro Sek',rumour:venueRumours[0].id},{contact:7,topic:0}])
    assert.equal(missionOrder(env.region,env.pilot,{action:'venueTopic',...order},defs),false,JSON.stringify(order));
  assert.deepEqual(env.pilot.account.venueHeard,before);
  // not docked at a venue: nothing is kept
  Object.assign(env.pilot,{docked:false});
  assert.equal(missionOrder(env.region,env.pilot,{action:'venueTopic',contact:'Sera Imani',topic:0},defs),false);
  // cap: oldest dropped
  const account={venueHeard:Array.from({length:MAX_HEARD},(_,i)=>'x#'+i)};
  assert.equal(hearTopic(account,venue,{contact:'Sera Imani',topic:0},{year:2258,flags:{}}),true);
  assert.equal(account.venueHeard.length,MAX_HEARD);assert.equal(account.venueHeard.at(-1),'Sera Imani#0');assert.equal(account.venueHeard[0],'x#1');
});

test('rumours follow the year and world flags; heard ones sink but stay', () => {
  const a=rumoursFor({year:2259,flags:{}});
  assert.ok(a.length>0&&a.every(rumour=>/y2259/.test(rumour.id)));
  const b=rumoursFor({year:2259,flags:{'canon.koshDead':true}});
  assert.equal(b[0].id,'f-kosh-dead','a flag outranks the year');
  const c=rumoursFor({year:2259,flags:{},heard:new Set(['r:y2259-lights'])});
  assert.equal(c.at(-1).id,'y2259-lights');assert.equal(c.at(-1).heard,true);
  assert.ok(rumoursFor({year:2262,flags:{}}).length<=3);
});

test('rumours no longer depend on the last mission; the six retired ids are gone and old saves that heard them still load', () => {
  for(const id of ['y2258-lanes','y2260-dark','y2258-war','l-firing-line','l-mind-war','l-severed'])assert.ok(!venueRumours.some(rumour=>rumour.id===id),id);
  assert.ok(venueRumours.every(rumour=>!('last' in rumour)));
  assert.deepEqual(rumoursFor({year:2258,flags:{}}),[],'2258 keeps none');
  for(const year of [2259,2260,2261,2262])assert.ok(rumoursFor({year,flags:{}}).length>0,'year '+year);
  const venue=Object.values(socialVenues)[0];
  const account={venueHeard:['r:l-firing-line','r:y2258-war','Sera Imani#0']};
  const regular=venue.contacts.find(contact=>contact.regular);
  const out=venueCastFor(venue,{year:2258,flags:{},account});
  assert.ok(out.cast.some(member=>member.name===regular.name),'the regular is still shown');
  assert.ok(out.rumours.every(rumour=>!rumour.heard),'ids no longer in the list are simply ignored');
});

test('every venue offer in the real catalogue stays reachable from its venue under the new cast rules', () => {
  const failures=[];
  for(const definition of defs){
    if(definition.kind==='contract')continue;
    const offer=offerOf(definition),venue=venueOf(offer.portId);
    if(!venue)continue;
    const year=Math.max(definition.requirements?.minYear??2258,2258);
    const context={year,flags:{}};
    const giver=offerResident(venue,definition,context);
    if(!giver){failures.push(definition.id+': no giver');continue;}
    const row={here:true,eligible:true,resident:giver.name,approach:offer.approach,conversation:definition.kind==='compact'};
    const {cast}=venueCastFor(venue,{...context,account:{},offerRows:[row]});
    if(!cast.some(member=>member.name===giver.name))failures.push(definition.id+': '+giver.name+' not shown in '+offer.portId);
    assert.ok(cast.length<=1+Math.max(MAX_OTHERS,1),definition.id);
  }
  assert.deepEqual(failures,[]);
});

test('real projection: every venue, every year, cast is the regular plus at most 3 and offer givers are always shown', () => {
  const worst=[];
  for(const port of portById.values()){
    const venue=port.services.bar?.venue;if(!venue)continue;
    for(const year of [2258,2260,2262]){
      const env=setup(port.id,{year});
      env.region.missionGraph.year=year;
      const view=env.view();
      if(!view.venue)continue;
      const regular=venueRegular(venue);
      assert.equal(view.venue.cast[0].name,regular.name,port.id);
      for(const row of view.offers.filter(row=>row.here&&row.eligible&&row.resident&&(!row.conversation||row.compactRole==='sign')))
        assert.ok(names(view).includes(row.resident),port.id+': '+row.id+' giver '+row.resident);
      assert.ok(view.venue.cast.length-1<=Math.max(MAX_OTHERS,new Set(view.offers.filter(row=>row.here&&row.eligible&&row.resident).map(row=>row.resident)).size),port.id);
      worst.push(view.venue.cast.length);
    }
  }
  assert.ok(Math.max(...worst)<=1+MAX_OTHERS+2);
});

test('contact names are unique across venues and a rumour never names a venue', () => {
  const seen=new Set();
  for(const venue of Object.values(socialVenues))for(const contact of venue.contacts){assert.ok(!seen.has(contact.name),contact.name);seen.add(contact.name);}
  assert.ok(venueRumours.length<=20);
  for(const rumour of venueRumours)assert.ok(!/["“”]/.test(rumour.text),rumour.id+' quotes nobody');
});

test('a giver whose job is under way is still in the room, without the tag, and so is one whose job waits for another to end', () => {
  const env=setup('surface');env.region.missionGraph.resolved.push('ch1-firing-line');const heard=new Set();
  assert.equal(venueCast(socialVenues.surface,env.view(),heard)[1].reason,'has work');
  assert.ok(missionOrder(env.region,env.pilot,{action:'accept',missionId:'side-foundry',offerRevision:env.region.missionGraph.worldRevision},defs),env.region.missionGraph.notice);
  const member=env.view().venue.cast.find(entry=>entry.name==='Oren Pell');assert.ok(member,'he does not walk out');assert.notEqual(member.reason,'has work');
  assert.notEqual(venueCast(socialVenues.surface,env.view(),heard).find(entry=>entry.name==='Oren Pell')?.reason,'has work','nor does the client keep the tag for the visit');
});

test('G’Kar leaves the bar at the surrender, is back once Londo is Emperor to ask for company, and is gone after he has flown', () => {
  const tuesday=missionDefinitions.find(row=>row.id==='side-tuesday'),venue=venueOf('station'),lost={'canon.narnSurrender':true},crowned={...lost,'canon.londoEmperor':true};
  const there=(year,flags)=>venueResidents(venue,{year,flags}).some(contact=>contact.name==='G’Kar');
  assert.ok(there(2258,{}));assert.ok(!there(2260,lost));assert.ok(there(2262,crowned));
  assert.equal(offerResident(venue,tuesday,{year:2262,flags:crowned}).name,'G’Kar','he asks himself, not somebody else in the bar');
  for(const node of ['clear','back']){
    const flags=Object.fromEntries(tuesday.nodes[node].enter.filter(effect=>effect.type==='flag').map(effect=>[effect.key,effect.value]));
    assert.ok(!there(2262,{...crowned,...flags}),node);
  }
});
