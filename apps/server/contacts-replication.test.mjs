// Faction consequences P2: pilotContacts is sent to the owning pilot only, on change only; the client retains the last value.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {attachMissionEngine,pilotContactsFor} from './mission-engine.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {applyContactChanges} from '../../packages/sim/consequences.mjs';

function setup(){
 const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);
 const make=(id)=>{addPilot(world,id,'Pilot '+id);const p=world.pilots.get(id);p.legalId='seat-'+id;return p;};
 const pilot=make('p'),other=make('q');
 const engine=attachMissionEngine({region,onMessage(){}},[]);
 const project=(who=pilot)=>{const snapshot={systemId:'epsilon'};engine.project(who,snapshot);return snapshot;};
 return {region,pilot,other,engine,project};
}
const meet=(pilot,changes)=>applyContactChanges(pilot.account,changes,{runId:'mission-9-secret'});

test('pilotContacts is sent on the first packet, withheld while unchanged, re-sent on change and after admit',()=>{
 const {pilot,engine,project}=setup();
 const first=project();
 assert.deepEqual(first.pilotContacts,{unresolved:0,list:[]},'a pilot with no contacts still gets one first packet');
 assert.equal(Object.hasOwn(project(),'pilotContacts'),false);
 meet(pilot,[{contactId:'harbor_broker',trust:45,debt:5,year:2258}]);
 const changed=project();
 assert.equal(changed.pilotContacts.list.length,1);
 assert.deepEqual([changed.pilotContacts.list[0].name,changed.pilotContacts.list[0].band,changed.pilotContacts.list[0].debt,changed.pilotContacts.unresolved],['Odalys Prin','trusted',1,1]);
 assert.equal(changed.pilotContacts.list[0].home.label,'New Harbor Exchange, Ross 128');
 assert.equal(Object.hasOwn(project(),'pilotContacts'),false);
 // A trust change inside the same band changes nothing the client shows: not re-sent.
 meet(pilot,[{contactId:'harbor_broker',trust:3}]);
 assert.equal(Object.hasOwn(project(),'pilotContacts'),false,'same band, same debt sign: no packet');
 // A band change and a debt change both re-send.
 meet(pilot,[{contactId:'harbor_broker',trust:-100}]);
 assert.equal(project().pilotContacts.list[0].band,'hostile');
 meet(pilot,[{contactId:'harbor_broker',debt:-20}]);
 assert.equal(project().pilotContacts.list[0].debt,-1);
 assert.equal(Object.hasOwn(project(),'pilotContacts'),false);
 // A reconnect clears the cache so the first packet carries the list again.
 engine.admit(pilot);
 assert.equal(project().pilotContacts.list.length,1);
});

test('the list is personal: another pilot never receives it, and it carries no numbers, flags or run ids',()=>{
 const {pilot,other,project}=setup();
 meet(pilot,[{contactId:'copper_foreman',trust:25,debt:-4,flag:'private_note',value:true},{contactId:'harbor_broker',trust:-50}]);
 const mine=project(pilot),theirs=project(other);
 assert.equal(mine.pilotContacts.list.length,2);
 assert.deepEqual(theirs.pilotContacts,{unresolved:0,list:[]});
 for(const leak of ['private_note','mission-9-secret','"trust"','flags','lastRun','seenYear',':25'])assert.ok(!JSON.stringify(mine.pilotContacts).includes(leak),leak);
 // The cache is per pilot: the owner is not re-sent because the other pilot was projected.
 assert.equal(Object.hasOwn(project(pilot),'pilotContacts'),false);
 assert.equal(Object.hasOwn(project(other),'pilotContacts'),false);
 // The rest of the snapshot never mentions contacts either.
 const rest={...project(pilot)};delete rest.pilotContacts;
 assert.ok(!JSON.stringify(rest).includes('Odalys Prin')&&!JSON.stringify(rest).includes('private_note'));
});

test('an availability change at a year boundary re-sends, and home labels resolve',()=>{
 const {region,pilot,project}=setup();
 meet(pilot,[{contactId:'canon_gkar',trust:12,year:2259}]);
 region.missionGraph.year=2259;
 let view=project().pilotContacts;
 assert.deepEqual([view.list[0].name,view.list[0].available,view.list[0].home.label],["Ambassador G'Kar",true,'Babylon 5, Epsilon']);
 region.missionGraph.year=2261;
 view=project().pilotContacts;
 assert.equal(view.list[0].available,false);
 assert.equal(pilotContactsFor(region,pilot).list[0].home.systemId,'epsilon');
});
