// Faction consequences P3: pilotAccess is sent to the owning pilot only, on change only; the client retains the last value.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {attachMissionEngine,pilotAccessFor,pilotContactsFor} from './mission-engine.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {applyAccessChanges,applyContactChanges} from '../../packages/sim/consequences.mjs';

function setup(){
 const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);
 const make=(id)=>{addPilot(world,id,'Pilot '+id);const p=world.pilots.get(id);p.legalId='seat-'+id;return p;};
 const pilot=make('p'),other=make('q');
 const engine=attachMissionEngine({region,onMessage(){}},[]);
 const project=(who=pilot,systemId='epsilon')=>{const snapshot={systemId};engine.project(who,snapshot);return snapshot;};
 return {region,world,pilot,other,engine,project};
}
const grant=(pilot,stationId,zone,on=true)=>applyAccessChanges(pilot.account,[{kind:'access',stationId,zone,grant:on}]);
const zones=(view,stationId)=>Object.fromEntries(view.stations.find(s=>s.stationId===stationId).zones.map(z=>[z.id,z.status]));

test('pilotAccess is sent on the first packet, withheld while unchanged, re-sent on a grant, a warrant, a revoke and after admit',()=>{
 const {pilot,engine,project}=setup();
 const first=project();
 assert.deepEqual(first.pilotAccess.stations.map(s=>s.stationId),['epsilon'],'a new pilot knows the station it is at');
 assert.deepEqual(zones(first.pilotAccess,'epsilon'),{downBelow:'available',red:'granted',blue:'available',command:'locked',brown:'available'});
 assert.equal(Object.hasOwn(project(),'pilotAccess'),false,'unchanged: no packet');
 grant(pilot,'epsilon','command');
 assert.deepEqual(zones(project().pilotAccess,'epsilon'),{downBelow:'available',red:'granted',blue:'granted',command:'granted',brown:'available'});
 assert.equal(Object.hasOwn(project(),'pilotAccess'),false);
 pilot.account.localHeat={epsilon:2};
 const warranted=project().pilotAccess;
 assert.deepEqual(zones(warranted,'epsilon'),{downBelow:'available',red:'granted',blue:'closed',command:'closed',brown:'available'});
 assert.equal(warranted.stations[0].zones.find(z=>z.id==='blue').reason,'local warrant');
 assert.equal(Object.hasOwn(project(),'pilotAccess'),false);
 pilot.account.localHeat={epsilon:0};
 assert.equal(zones(project().pilotAccess,'epsilon').blue,'granted','clearing the warrant re-sends and the grant was never lost');
 grant(pilot,'epsilon','blue',false);
 assert.deepEqual(zones(project().pilotAccess,'epsilon'),{downBelow:'available',red:'granted',blue:'available',command:'locked',brown:'available'});
 engine.admit(pilot);
 assert.ok(project().pilotAccess,'a reconnect clears the cache so the next packet carries the zones again');
});

test('a canon flag that closes a zone re-sends, and a newly known station appears',()=>{
 const {region,pilot,project}=setup();
 grant(pilot,'narn','embassy');
 let view=project().pilotAccess;
 assert.deepEqual(view.stations.map(s=>s.stationId),['epsilon','narn'],'a station with a grant is listed');
 assert.equal(zones(view,'narn').embassy,'granted');
 region.missionGraph.flags['canon.narnSurrender']=true;
 view=project().pilotAccess;
 assert.equal(zones(view,'narn').embassy,'closed');
 assert.equal(view.stations[1].zones.find(z=>z.id==='embassy').reason,'shut after the homeworld surrendered');
 assert.equal(Object.hasOwn(project(),'pilotAccess'),false);
 // Discovering a station through port intel adds it.
 pilot.account.portIntel={'harbor':{systemId:'new_harbor'}};
 assert.deepEqual(project().pilotAccess.stations.map(s=>s.stationId),['epsilon','new_harbor','narn']);
});

test('the list is personal: another pilot never receives it, the cache is per pilot, and no ids or numbers leak',()=>{
 const {pilot,other,project}=setup();
 grant(pilot,'epsilon','downBelow');applyContactChanges(pilot.account,[{contactId:'harbor_broker',trust:30,flag:'private_note',value:true}],{runId:'mission-9-secret'});
 const mine=project(pilot),theirs=project(other);
 assert.equal(zones(mine.pilotAccess,'epsilon').downBelow,'granted');
 assert.equal(zones(theirs.pilotAccess,'epsilon').downBelow,'available','the other pilot has no grant');
 for(const leak of ['private_note','mission-9-secret','seat-','trust','run','"year"'])assert.ok(!JSON.stringify(mine.pilotAccess).includes(leak),leak);
 assert.equal(Object.hasOwn(project(pilot),'pilotAccess'),false);assert.equal(Object.hasOwn(project(other),'pilotAccess'),false);
 const rest={...project(pilot)};delete rest.pilotAccess;
 assert.ok(!JSON.stringify(rest).includes('Down Below'));
});

test('contacts carry the zone they stand in, and the contact packet re-sends when reachability changes',()=>{
 const {region,pilot,project}=setup();
 applyContactChanges(pilot.account,[{contactId:'canon_gkar',trust:12,year:2258}],{runId:'r'});
 const view=()=>pilotContactsFor(region,pilot).list.find(r=>r.id==='canon_gkar');
 assert.deepEqual(view().zone,{id:'blue',label:'Blue Sector',usable:false});
 assert.deepEqual(project().pilotContacts.list[0].zone,{id:'blue',label:'Blue Sector',usable:false});
 assert.equal(Object.hasOwn(project(),'pilotContacts'),false);
 grant(pilot,'epsilon','blue');
 assert.equal(project().pilotContacts.list[0].zone.usable,true,'reachability changed, so the list is re-sent');
 pilot.account.localHeat={epsilon:2};
 assert.deepEqual(project().pilotContacts.list[0].zone,{id:'blue',label:'Blue Sector',usable:false,reason:'local warrant'});
 assert.equal(pilotAccessFor(region,pilot,'epsilon').stations[0].zones.find(z=>z.id==='blue').status,'closed');
});
