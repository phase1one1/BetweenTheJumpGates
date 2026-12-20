// Faction consequences P2: contacts who remember you (registry, effect, settlement v1 and v2, predicates, hails).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
 contacts,accountConsequences,peekAccountConsequences,applyContactChanges,stageContactEffect,contactAvailable,contactAvailableDuring,
 contactById,trustBand,contactLimits,validateContacts,pilotContactsView,testContactPredicate,contactRequirementText,validContactFlagKey,trustHint,contactTrustGates
} from './consequences.mjs';
import {validateMissionDefinitions,testMissionPredicate} from './mission-graph.mjs';
import {missionTransaction} from './mission-scenarios.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {triggerMissionHails} from './mission-hails.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {testBrief} from './test-brief.mjs';

const contact=(contactId,rest={})=>({type:'contact',contactId,...rest});
function definition({id='cd',kind='arc',effects=[],requirements={},hails,extra={}}={}){
 return {id,version:1,brief:testBrief,kind,title:'Contact '+id,contact:{name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Premise.',stakes:'Stakes.',requirements,start:'a',rewards:{credits:10},
  nodes:{a:{title:'A',text:'Choose.',...(hails&&{hails}),objective:{type:'choice'},choices:[{id:'go',label:'Go',consequence:'Someone remembers.',next:'success',effects}]}},...extra};
}
const v2=(d)=>({...d,version:2,policyVersion:2,concurrencyKey:d.id,resources:{reads:['site:epsilon:station'],writes:[]},completion:{success:{a:{kind:'atCompletion'}},failure:{kind:'atCompletion'}}});
function setup(defs,{names=['p']}={}){
 const region=createRegion(),w=region.get('epsilon');attachMissionRewardAdapter(region);region.missionOnline=new Set();
 const pilots=names.map(n=>{addPilot(w,n,'Pilot '+n);const p=w.pilots.get(n);p.legalId='seat-'+n;Object.assign(p,{docked:true,portId:'station'});region.missionOnline.add(p.legalId);return p;});
 const state=initializeMissionSystem(region,defs);
 return {region,w,pilots,pilot:pilots[0],state,defs};
}
const book=pilot=>peekAccountConsequences(pilot.account).contacts;

test('shipped registry: real ports, valid zones, canon entries cite verified years, original text only',()=>{
 const region=createRegion(),ids=new Set();
 for(const c of contacts.contacts){
  assert.ok(!ids.has(c.id));ids.add(c.id);
  assert.ok(region.get(c.home.systemId)?.sites.some(s=>s.id===c.home.portId&&s.kind==='port'),c.id+' home port exists');
  assert.ok(systemNames[c.home.systemId]);
 }
 assert.ok(contacts.contacts.some(c=>c.kind==='original'));
 const canon=contacts.contacts.filter(c=>c.kind==='canon');assert.ok(canon.length);
 assert.deepEqual(contactById('canon_gkar').availability,{fromYear:2258,toYear:2260},'G’Kar is a citizen on the station in 2260');
 assert.deepEqual(contactById('canon_elric').availability,{fromYear:2259,toYear:2259},'Elric leaves known space in 2259');
 assert.deepEqual(contactById('canon_kosh').availability,{fromYear:2258,toYear:2260},'Kosh is on the station to 2260');
 for(const c of canon)assert.ok(c.cite.length>40,c.id+' has a cite');
 assert.deepEqual(contactById('canon_sheridan').availability,{fromYear:2259,toYear:2262},'Sheridan commands B5 from 2259 (CR 1, 4) and is President on the station in 2262');
 assert.equal(contactById('canon_sheridan').home.systemId,'epsilon');
 assert.equal(contactById('down_below_fixer').zone,'downBelow','zone is stored for P3');
 // Availability helpers honour the years; unknown ids are never available.
 assert.equal(contactAvailable('canon_sheridan',2258),false);assert.equal(contactAvailable('canon_sheridan',2259),true);assert.equal(contactAvailable('canon_sheridan',2262),true);assert.equal(contactAvailable('canon_sheridan',2263),false);
 assert.equal(contactAvailable('nobody',2259),false);
 assert.equal(contactAvailableDuring('canon_gkar',2261,2262),false);assert.equal(contactAvailableDuring('canon_gkar',2260,2262),true);
});

test('registry validator: canon needs a cite, zones must exist at their station',()=>{
 const base={id:'abc',name:'A',kind:'original',home:{systemId:'epsilon',portId:'station'},availability:{fromYear:2258,toYear:2262}};
 assert.doesNotThrow(()=>validateContacts({version:1,contacts:[{...base,zone:'red'}]}));
 assert.throws(()=>validateContacts({version:1,contacts:[{...base,kind:'canon'}]}),/cite/);
 assert.throws(()=>validateContacts({version:1,contacts:[{...base,zone:'attic'}]}),/not a zone/);
 assert.throws(()=>validateContacts({version:1,contacts:[{...base,zone:''}]}),/zone/);
});

test('effect validation: ranges, flags, scope, era, generated contracts',()=>{
 const ok=d=>assert.doesNotThrow(()=>validateMissionDefinitions([d]));
 const bad=(d,pattern)=>assert.throws(()=>validateMissionDefinitions([d]),pattern);
 ok(definition({effects:[contact('harbor_broker',{trust:20,debt:-20,flag:'met',value:true,scope:'crew'})]}));
 ok(definition({effects:[contact('harbor_broker',{flag:'favours',value:3})]}));
 ok(definition({effects:[contact('harbor_broker',{trust:-20,scope:'actor'})]}));
 bad(definition({effects:[contact('harbor_broker',{trust:21})]}),/-20\.\.20/);
 bad(definition({effects:[contact('harbor_broker',{debt:-21})]}),/-20\.\.20/);
 bad(definition({effects:[contact('harbor_broker',{trust:1.5})]}),/integer/);
 bad(definition({effects:[contact('harbor_broker',{})]}),/at least|needs a/);
 bad(definition({effects:[contact('harbor_broker',{trust:0})]}),/needs a remember, trust/);
 bad(definition({effects:[contact('nobody',{trust:1})]}),/unknown contact/);
 bad(definition({effects:[contact('harbor_broker',{trust:1,scope:'everyone'})]}),/scope/);
 bad(definition({effects:[contact('harbor_broker',{flag:'x'.repeat(49),value:true})]}),/flag key/);
 bad(definition({effects:[contact('harbor_broker',{flag:'__proto__',value:true})]}),/flag key/);
 bad(definition({effects:[contact('harbor_broker',{flag:'has space',value:true})]}),/flag key/);
 bad(definition({effects:[contact('harbor_broker',{flag:'f',value:'yes'})]}),/boolean or an integer/);
 bad(definition({effects:[contact('harbor_broker',{flag:'f',value:1.5})]}),/boolean or an integer/);
 bad(definition({effects:[contact('harbor_broker',{flag:'f'})]}),/boolean or an integer/);
 bad(definition({effects:[contact('harbor_broker',{trust:1,value:true})]}),/value needs a flag/);
 bad(definition({effects:[{...contact('harbor_broker',{trust:1}),extra:1}]}),/unsupported effect fields/);
 // Generated contracts still reject it, whatever the amount.
 bad(definition({kind:'contract',effects:[contact('harbor_broker',{trust:1})]}),/generated contracts may not write contact/);
 // Era: a canon contact must exist somewhere in the mission's years.
 bad(definition({requirements:{minYear:2258,maxYear:2258},effects:[contact('canon_sheridan',{trust:1})]}),/not available in this mission era/);
 ok(definition({requirements:{minYear:2258,maxYear:2259},effects:[contact('canon_sheridan',{trust:1})]}));
 bad(definition({requirements:{minYear:2261},effects:[contact('canon_gkar',{trust:1})]}),/not available in this mission era/);
});

test('predicate and requirement validation',()=>{
 const ok=d=>assert.doesNotThrow(()=>validateMissionDefinitions([d]));
 const bad=(d,pattern)=>{assert.throws(()=>validateMissionDefinitions([d]),pattern);};
 const withWhen=when=>{const d=definition();d.nodes.a.choices.push({id:'g',label:'G',consequence:'G.',next:'success',when,requirement:'Needs regard.'});return d;};
 ok(withWhen({contactTrust:{id:'harbor_broker',min:20}}));
 ok(withWhen({contactDebt:{id:'harbor_broker',max:-1}}));
 ok(withWhen({contactFlag:{id:'harbor_broker',key:'met',equals:true}}));
 ok(withWhen({all:[{contactTrust:{id:'harbor_broker',min:-100,max:100}},{not:{contactFlag:{id:'harbor_broker',key:'n',equals:2}}}]}));
 bad(withWhen({contactTrust:{id:'harbor_broker'}}),/needs min or max/);
 bad(withWhen({contactTrust:{id:'harbor_broker',min:30,max:10}}),/inverted/);
 bad(withWhen({contactTrust:{id:'harbor_broker',min:101}}),/invalid contactTrust min/);
 bad(withWhen({contactDebt:{id:'harbor_broker',min:51}}),/invalid contactDebt min/);
 bad(withWhen({contactTrust:{id:'nobody',min:1}}),/unknown contact/);
 bad(withWhen({contactFlag:{id:'harbor_broker',key:'met'}}),/invalid contactFlag/);
 bad(withWhen({contactFlag:{id:'harbor_broker',key:'bad key',equals:true}}),/invalid contactFlag/);
 bad(withWhen({contactTrust:{id:'harbor_broker',min:1,extra:1}}),/unsupported contactTrust predicate fields/);
 ok(definition({requirements:{contactTrust:{id:'harbor_broker',min:10},contactDebt:{id:'harbor_broker',min:1},contactFlag:{id:'harbor_broker',key:'k',equals:true}}}));
 bad(definition({requirements:{contactTrust:{id:'nobody',min:10}}}),/unknown contact/);
 // Hail variants.
 const hail=(id,over={})=>({id,speaker:'Odalys Prin',text:'Hello, captain.',systemId:'epsilon',trigger:{kind:'presence'},...over});
 ok(definition({hails:[hail('a',{slot:'s',when:{contactTrust:{id:'harbor_broker',min:40}}}),hail('b',{slot:'s'})]}));
 ok(definition({hails:[hail('a',{when:{contactTrust:{id:'harbor_broker',min:40}}})]}));
 bad(definition({hails:[hail('a',{slot:'s'}),hail('b',{slot:'s',systemId:'new_harbor'})]}),/share system and trigger/);
 bad(definition({hails:[hail('a',{slot:'s'}),hail('b',{slot:'s',trigger:{kind:'presence'},when:{bogus:1}})]}),/unknown predicate/);
 bad(definition({hails:[hail('a',{slot:''})]}),/invalid hail slot/);
 bad(definition({hails:[hail('a',{extra:1})]}),/unsupported hail fields/);
});

test('bounds: trust -100..100, debt -50..50, 16 flags, 48-character keys, 64 contacts, never throws at settlement',()=>{
 const account={};
 applyContactChanges(account,[{contactId:'harbor_broker',trust:20,year:2258},{contactId:'harbor_broker',trust:20},{contactId:'harbor_broker',trust:20},{contactId:'harbor_broker',trust:20},{contactId:'harbor_broker',trust:20},{contactId:'harbor_broker',trust:20}],{runId:'r1'});
 assert.equal(account.consequences.contacts.harbor_broker.trust,100);
 applyContactChanges(account,Array.from({length:12},()=>({contactId:'harbor_broker',trust:-20})),{runId:'r2'});
 assert.equal(account.consequences.contacts.harbor_broker.trust,-100);
 applyContactChanges(account,Array.from({length:6},()=>({contactId:'harbor_broker',debt:20})),{runId:'r3'});
 assert.equal(account.consequences.contacts.harbor_broker.debt,50);
 applyContactChanges(account,Array.from({length:6},()=>({contactId:'harbor_broker',debt:-20})),{runId:'r3'});
 assert.equal(account.consequences.contacts.harbor_broker.debt,-50);
 const record=account.consequences.contacts.harbor_broker;
 assert.equal(record.lastRun,'r3');assert.equal(record.seenYear,2258);
 // Flags: 16 maximum, existing keys can still change, bad keys and values are dropped.
 for(let i=0;i<20;i++)applyContactChanges(account,[{contactId:'harbor_broker',flag:'f'+i,value:i%2===0}]);
 assert.equal(Object.keys(record.flags).length,contactLimits.flags);assert.equal(record.flags.f0,true);assert.equal(record.flags.f16,undefined);
 applyContactChanges(account,[{contactId:'harbor_broker',flag:'f1',value:7}]);assert.equal(record.flags.f1,7);
 applyContactChanges(account,[{contactId:'harbor_broker',flag:'k'.repeat(49),value:true},{contactId:'harbor_broker',flag:'__proto__',value:true},{contactId:'harbor_broker',flag:'f2',value:'str'}]);
 assert.equal(Object.keys(record.flags).length,16);assert.equal(record.flags.f2,true,'a bad value leaves the old value');
 assert.equal(validContactFlagKey('k'.repeat(48)),true);assert.equal(validContactFlagKey('k'.repeat(49)),false);
 // 64 contacts: a new contact beyond the book is dropped silently; known ones still update.
 const full={consequences:{contacts:{}}};
 for(let i=0;i<64;i++)full.consequences.contacts['filler_'+i]={trust:0,debt:0,flags:{},seenYear:2258,lastRun:''};
 applyContactChanges(full,[{contactId:'copper_foreman',trust:5}]);
 assert.equal(Object.keys(full.consequences.contacts).length,64);assert.equal(full.consequences.contacts.copper_foreman,undefined);
 delete full.consequences.contacts.filler_0;
 applyContactChanges(full,[{contactId:'copper_foreman',trust:5}]);assert.equal(full.consequences.contacts.copper_foreman.trust,5);
 // Unknown ids and malformed rows are ignored; a partial legacy record is repaired.
 const legacy={consequences:{version:1,contacts:{harbor_broker:{}}}};
 applyContactChanges(legacy,[{contactId:'nobody',trust:5},null,{contactId:'harbor_broker',trust:3}].filter(Boolean));
 assert.deepEqual(Object.keys(legacy.consequences.contacts),['harbor_broker']);assert.equal(legacy.consequences.contacts.harbor_broker.trust,3);
 assert.deepEqual(legacy.consequences.contacts.harbor_broker.flags,{});
});

test('property: random changes keep every bound',()=>{
 let seed=12345;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const ids=contacts.contacts.map(c=>c.id),account={};
 for(let i=0;i<3000;i++){
  const change={contactId:ids[Math.floor(rnd()*ids.length)],year:2258+Math.floor(rnd()*5)};
  if(rnd()<.6)change.trust=Math.floor(rnd()*41)-20;if(rnd()<.4)change.debt=Math.floor(rnd()*41)-20;
  if(rnd()<.4){change.flag='k'+Math.floor(rnd()*40);change.value=rnd()<.5?rnd()<.5:Math.floor(rnd()*100);}
  applyContactChanges(account,[change],{runId:'r'+i});
 }
 for(const r of Object.values(account.consequences.contacts)){
  assert.ok(r.trust>=-100&&r.trust<=100&&Number.isInteger(r.trust));assert.ok(r.debt>=-50&&r.debt<=50&&Number.isInteger(r.debt));
  assert.ok(Object.keys(r.flags).length<=16);
 }
});

test('trust bands',()=>{
 const cases=[[-100,'hostile'],[-40,'hostile'],[-39,'wary'],[-10,'wary'],[-9,'neutral'],[0,'neutral'],[9,'neutral'],[10,'friendly'],[39,'friendly'],[40,'trusted'],[100,'trusted']];
 for(const [value,band] of cases)assert.equal(trustBand(value),band,String(value));
 assert.equal(trustBand(undefined),'neutral');
});

test('staging: actor and crew scope, skip when unavailable, no audience throws',()=>{
 const members=[{id:'a'},{id:'b'}];
 assert.equal(stageContactEffect(members,contact('harbor_broker',{trust:5}),'a',2258),1);
 assert.deepEqual(members[0].consequences,[{contactId:'harbor_broker',year:2258,trust:5}]);assert.equal(members[1].consequences,undefined);
 assert.equal(stageContactEffect(members,contact('harbor_broker',{debt:2,flag:'x',value:4,scope:'crew'}),'a',2259),2);
 assert.equal(members[1].consequences[0].flag,'x');
 assert.equal(stageContactEffect(members,contact('canon_sheridan',{trust:5}),'a',2258),0,'Sheridan is not there in 2258');
 assert.equal(members[0].consequences.length,2);
 assert.throws(()=>stageContactEffect(members,contact('harbor_broker',{trust:1}),'zzz',2258),/audience/);
});

test('v1 settlement: actor scope reaches the actor only, crew scope reaches every member, applied once at the terminal',()=>{
 const d=definition({id:'v1',effects:[contact('harbor_broker',{trust:15,debt:4,flag:'owes_favour',value:true}),contact('copper_foreman',{trust:6,scope:'crew'}),contact('canon_sheridan',{trust:9})]});
 const {region,pilots,state}=setup([d],{names:['p','q']});const [p,q]=pilots;
 p.account.credits=0;
 assert.equal(missionOrder(region,p,{action:'accept',missionId:'v1'},[d]),true,state.notice);
 const run=state.runs.at(-1);
 assert.equal(missionOrder(region,q,{action:'join',runId:run.id},[d]),true,state.notice);
 assert.deepEqual(book(p),{},'nothing applies before the terminal');
 assert.equal(missionOrder(region,p,{action:'choose',runId:run.id,choiceId:'go'},[d]),true,state.notice);
 assert.equal(run.stage,'success');
 assert.deepEqual([book(p).harbor_broker.trust,book(p).harbor_broker.debt,book(p).harbor_broker.flags],[15,4,{owes_favour:true}]);
 assert.equal(book(p).copper_foreman.trust,6);assert.equal(book(q).copper_foreman.trust,6);
 assert.equal(book(q).harbor_broker,undefined,'actor scope does not reach the crew');
 assert.equal(book(p).canon_sheridan,undefined,'unavailable in 2258: nothing recorded');
 assert.equal(book(p).harbor_broker.lastRun,run.id);assert.equal(book(p).harbor_broker.seenYear,2258);
 // Settlement is once only: later ticks do not apply it again.
 advanceMissionSystem(region,1,[d]);advanceMissionSystem(region,1,[d]);
 assert.equal(book(p).harbor_broker.trust,15);assert.equal(book(q).copper_foreman.trust,6);
});

test('v1 settlement applies on failure outcomes too, and a canon contact applies in its year',()=>{
 const d=definition({id:'v1c',effects:[contact('canon_sheridan',{trust:7})]});
 d.nodes.a.choices.push({id:'bail',label:'Bail',consequence:'Walk away.',next:'failure',effects:[contact('harbor_broker',{trust:-8})]});
 const {region,pilot,state}=setup([d]);state.year=2259;
 assert.equal(missionOrder(region,pilot,{action:'accept',missionId:'v1c'},[d]),true,state.notice);
 const run=state.runs.at(-1);
 assert.equal(missionOrder(region,pilot,{action:'choose',runId:run.id,choiceId:'bail'},[d]),true,state.notice);
 assert.equal(run.stage,'failure');assert.equal(book(pilot).harbor_broker.trust,-8);assert.equal(book(pilot).canon_sheridan,undefined);
 const {region:r2,pilot:p2,state:s2}=setup([d]);s2.year=2259;
 missionOrder(r2,p2,{action:'accept',missionId:'v1c'},[d]);missionOrder(r2,p2,{action:'choose',runId:s2.runs.at(-1).id,choiceId:'go'},[d]);
 assert.equal(book(p2).canon_sheridan.trust,7);assert.equal(book(p2).canon_sheridan.seenYear,2259);
});

test('v2 settlement: actor scope reaches the actor, crew scope reaches enrolled workers, and the claim is frozen',()=>{
 const d=v2(definition({id:'v2',effects:[contact('harbor_broker',{trust:12,flag:'v2',value:2}),contact('copper_foreman',{debt:-5,scope:'crew'})]}));
 const {region,pilots,state}=setup([d],{names:['p','q','r']});const [p,q,r]=pilots;
 assert.equal(missionOrder(region,p,{action:'accept',missionId:'v2',offerRevision:state.worldRevision},[d]),true,state.notice);
 const run=state.runs.at(-1);
 assert.equal(missionOrder(region,q,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},[d]),true,state.notice);
 assert.equal(missionOrder(region,r,{action:'leave',runId:run.id,runRevision:run.revision},[d]),true,state.notice);// everyone joins automatically; r steps out
 assert.equal(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},[d]),true,state.notice);
 assert.equal(run.stage,'success');
 assert.equal(book(p).harbor_broker.trust,12);assert.deepEqual(book(p).harbor_broker.flags,{v2:2});
 assert.equal(book(p).copper_foreman.debt,-5);assert.equal(book(q).copper_foreman.debt,-5);
 assert.equal(book(q).harbor_broker,undefined);
 assert.deepEqual(book(r),{},'a connected non-worker gets no personal consequences');
 assert.deepEqual(run.rewardV2.frozen.claims['seat-p'].workerData.consequences.map(c=>c.contactId),['harbor_broker','copper_foreman']);
 // Collecting again changes nothing.
 for(const x of [p,q])advanceMissionSystem(region,1,[d]);
 assert.equal(book(p).harbor_broker.trust,12);
});

test('rollback: a failed choice discards staged contacts; a thrown transaction restores the account',()=>{
 const d=definition({id:'rb',effects:[contact('harbor_broker',{trust:10}),{type:'credits',amount:-9999,scope:'actor',timing:'immediate'}]});
 const {region,pilot,state}=setup([d]);
 assert.equal(missionOrder(region,pilot,{action:'accept',missionId:'rb'},[d]),true);
 const run=state.runs.at(-1);
 assert.equal(missionOrder(region,pilot,{action:'choose',runId:run.id,choiceId:'go'},[d]),false);
 assert.equal(run.stage,'active');
 assert.equal(region.missionGraph.runs.at(-1).members[0].consequences,undefined,'the staged change rolled back');
 assert.deepEqual(book(pilot),{});
 // Direct: the pilot account is part of the transaction snapshot.
 applyContactChanges(pilot.account,[{contactId:'harbor_broker',trust:5}],{runId:'x'});
 const before=structuredClone(pilot.account.consequences);
 assert.throws(()=>missionTransaction(region,()=>{applyContactChanges(pilot.account,[{contactId:'harbor_broker',trust:20},{contactId:'copper_foreman',trust:1}],{runId:'y'});throw Error('later failure');}),/later failure/);
 assert.deepEqual(pilot.account.consequences,before);
 // v2 collection runs inside a transaction too: a throw after personalReward leaves no trace.
 const e=v2(definition({id:'rb2',effects:[contact('copper_foreman',{trust:9})]}));
 const s2=setup([e]);
 missionOrder(s2.region,s2.pilot,{action:'accept',missionId:'rb2',offerRevision:s2.state.worldRevision},[e]);
 const run2=s2.state.runs.at(-1);
 assert.throws(()=>missionTransaction(s2.region,()=>{
  missionOrder(s2.region,s2.pilot,{action:'choose',runId:run2.id,runRevision:run2.revision,choiceId:'go'},[e]);
  assert.equal(book(s2.pilot).copper_foreman.trust,9);throw Error('checkpoint failed');
 }),/checkpoint failed/);
 assert.deepEqual(book(s2.pilot),{});
});

test('personal predicates read run.personal, refreshed at accept, choice and node entry',()=>{
 const d=definition({id:'snap'});
 d.nodes.a={title:'A',text:'Wait.',objective:{type:'wait',seconds:1},onSuccess:'b'};
 d.nodes.b={title:'B',text:'Choose.',objective:{type:'choice'},choices:[
  {id:'trusted',label:'Trusted',consequence:'Gated.',next:'success',when:{contactTrust:{id:'harbor_broker',min:20}},requirement:'The broker must trust you.'},
  {id:'plain',label:'Plain',consequence:'Plain.',next:'success'}]};
 const {region,pilot,state}=setup([d]);
 pilot.account.missionStanding={narn:5};
 assert.equal(missionOrder(region,pilot,{action:'accept',missionId:'snap'},[d]),true,state.notice);
 const run=state.runs.at(-1);
 assert.deepEqual(run.personal.contacts,{},'snapshot at accept');assert.deepEqual(run.standing,{narn:5});
 // The account changes mid-run (another settled operation). A node entry refreshes both snapshots.
 applyContactChanges(pilot.account,[{contactId:'harbor_broker',trust:30}],{runId:'other'});pilot.account.missionStanding.narn=11;
 assert.equal(testMissionPredicate({contactTrust:{id:'harbor_broker',min:20}},state,run),false,'stale until refreshed');
 advanceMissionSystem(region,2,[d]);
 assert.equal(run.node,'b');
 assert.equal(run.personal.contacts.harbor_broker.trust,30);assert.equal(run.standing.narn,11,'run.standing is refreshed at node entry too');
 assert.equal(testMissionPredicate({contactTrust:{id:'harbor_broker',min:20}},state,run),true);
 // The view evaluates for the viewer; the choice refreshes before the gate.
 const gate=()=>missionSystemView(region,pilot,[d]).active.actions.find(a=>a.choiceId==='trusted');
 assert.equal(gate().enabled,true);
 applyContactChanges(pilot.account,[{contactId:'harbor_broker',trust:-30}],{runId:'other2'});
 assert.equal(gate().enabled,false);assert.equal(gate().reason,'The broker must trust you.');
 assert.equal(missionOrder(region,pilot,{action:'choose',runId:run.id,choiceId:'trusted'},[d]),false);
 // A refused order rolls the graph back to a copy, so read the run again.
 assert.equal(region.missionGraph.runs.at(-1).stage,'active');
 applyContactChanges(pilot.account,[{contactId:'harbor_broker',trust:40}],{runId:'other3'});
 assert.equal(missionOrder(region,pilot,{action:'choose',runId:run.id,choiceId:'trusted'},[d]),true,region.missionGraph.notice);
 assert.equal(region.missionGraph.runs.at(-1).personal.contacts.harbor_broker.trust,40,'refreshed at the choice');
});

test('predicate semantics: debt sign, flags default to false, missing record is neutral, old runs without personal',()=>{
 const personal={contacts:{harbor_broker:{trust:10,debt:-3,flags:{a:true,n:2}}}};
 const t=(kind,spec)=>testContactPredicate(kind,spec,personal);
 assert.equal(t('contactTrust',{id:'harbor_broker',min:10}),true);assert.equal(t('contactTrust',{id:'harbor_broker',min:11}),false);assert.equal(t('contactTrust',{id:'harbor_broker',max:9}),false);
 assert.equal(t('contactDebt',{id:'harbor_broker',max:-1}),true,'negative: you owe them');assert.equal(t('contactDebt',{id:'harbor_broker',min:0}),false);
 assert.equal(t('contactFlag',{id:'harbor_broker',key:'a',equals:true}),true);assert.equal(t('contactFlag',{id:'harbor_broker',key:'n',equals:2}),true);
 assert.equal(t('contactFlag',{id:'harbor_broker',key:'zz',equals:false}),true,'absent reads as false');assert.equal(t('contactFlag',{id:'harbor_broker',key:'zz',equals:true}),false);
 assert.equal(t('contactFlag',{id:'harbor_broker',key:'toString',equals:false}),true,'no prototype lookups');
 assert.equal(t('contactTrust',{id:'copper_foreman',min:0}),true,'no record means trust 0');assert.equal(t('contactTrust',{id:'copper_foreman',min:1}),false);
 assert.equal(testContactPredicate('contactTrust',{id:'x',max:0},undefined),true);
 assert.equal(testMissionPredicate({contactTrust:{id:'harbor_broker',max:0}},{flags:{}},{}),true,'a pinned run saved before P2 has no personal snapshot');
 assert.equal(contactRequirementText('contactTrust',{id:'harbor_broker',min:20}),'Needs Odalys Prin trust of 20 or more.');
 assert.equal(contactRequirementText('contactDebt',{id:'harbor_broker',min:1}),'Needs Odalys Prin debt balance of 1 or more (positive: they owe you).');
 assert.equal(contactRequirementText('contactFlag',{id:'harbor_broker',key:'k',equals:true}),'Needs a past arrangement with Odalys Prin.');
});

test('requirements gate offers on the pilot account with readable text',()=>{
 const d=definition({id:'req',requirements:{contactTrust:{id:'harbor_broker',min:20}}});
 const {region,pilot,state}=setup([d]);
 const offer=()=>missionSystemView(region,pilot,[d]).offers.find(o=>o.id==='req');
 assert.equal(offer().eligible,false);assert.equal(offer().blockedReason,'Needs Odalys Prin trust of 20 or more.');
 assert.equal(missionOrder(region,pilot,{action:'accept',missionId:'req'},[d]),false);assert.equal(region.missionGraph.notice,'Needs Odalys Prin trust of 20 or more.');
 applyContactChanges(pilot.account,[{contactId:'harbor_broker',trust:20}],{runId:'x'});
 assert.equal(offer().eligible,true);assert.equal(missionOrder(region,pilot,{action:'accept',missionId:'req'},[d]),true);
});

test('hail variants: the first variant whose when passes is used, one transmission per slot, plain hails unchanged',()=>{
 const hail=(id,text,over={})=>({id,speaker:'Odalys Prin',text,systemId:'epsilon',trigger:{kind:'presence'},...over});
 const hails=[
  hail('trusted','You again. The good berth is yours.',{slot:'greet',when:{contactTrust:{id:'harbor_broker',min:40}}}),
  hail('wary','State your business and keep it short.',{slot:'greet',when:{contactTrust:{id:'harbor_broker',max:-10}}}),
  hail('owed','I still owe you, captain.',{slot:'greet',when:{contactDebt:{id:'harbor_broker',min:1}}}),
  hail('plain','Welcome to the pier.',{slot:'greet'}),
  hail('solo','Separate notice.'),
  hail('gated','Only for friends.',{when:{contactTrust:{id:'harbor_broker',min:10}}}),
 ];
 const d=definition({id:'hl',hails});
 const run=(change)=>{
  const s=setup([d]);if(change)applyContactChanges(s.pilot.account,[change],{runId:'seed'});
  assert.equal(missionOrder(s.region,s.pilot,{action:'accept',missionId:'hl'},[d]),true,s.state.notice);
  Object.assign(s.pilot,{docked:false,portId:null});
  const r=s.state.runs.at(-1);
  assert.equal(triggerMissionHails(s.region,r,d.nodes.a,undefined,1000),true);
  return {...s,run:r,texts:()=>(r.hailEvents??[]).map(e=>e.text)};
 };
 assert.deepEqual(run().texts(),['Welcome to the pier.','Separate notice.'],'neutral: the unconditional variant and the plain hail');
 assert.deepEqual(run({contactId:'harbor_broker',trust:20}).texts().sort(),['Only for friends.','Separate notice.','Welcome to the pier.'].sort());
 // Trusted: two +20 changes accumulate to 40 before accept.
 const s=setup([d]);applyContactChanges(s.pilot.account,[{contactId:'harbor_broker',trust:20},{contactId:'harbor_broker',trust:20}],{runId:'seed'});
 missionOrder(s.region,s.pilot,{action:'accept',missionId:'hl'},[d]);Object.assign(s.pilot,{docked:false});
 const r=s.state.runs.at(-1);triggerMissionHails(s.region,r,d.nodes.a,undefined,1000);
 assert.deepEqual(r.hailEvents.map(e=>e.text),['You again. The good berth is yours.','Separate notice.','Only for friends.'].sort((a,b)=>hails.findIndex(h=>h.text===a)-hails.findIndex(h=>h.text===b)),'order follows the node; one greet variant only');
 assert.equal(r.hailEvents.filter(e=>['trusted','wary','owed','plain'].some(id=>e.id.endsWith(':'+id))).length,1);
 // Once per slot: a later change of heart does not fire a second variant.
 r.personal.contacts.harbor_broker.trust=-50;triggerMissionHails(s.region,r,d.nodes.a,undefined,1100);
 assert.equal(r.hailEvents.length,3);
 // Wary and owed pick their own variants.
 assert.ok(run({contactId:'harbor_broker',trust:-15}).texts().includes('State your business and keep it short.'));
 assert.ok(run({contactId:'harbor_broker',debt:5}).texts().includes('I still owe you, captain.'));
 // Variants of a slot are chosen in list order: wary and owed both true gives wary.
 const both=setup([d]);applyContactChanges(both.pilot.account,[{contactId:'harbor_broker',trust:-15,debt:5}],{runId:'seed'});
 missionOrder(both.region,both.pilot,{action:'accept',missionId:'hl'},[d]);Object.assign(both.pilot,{docked:false});
 const br=both.state.runs.at(-1);triggerMissionHails(both.region,br,d.nodes.a,undefined,1000);
 assert.ok(br.hailEvents.some(e=>e.text==='State your business and keep it short.')&&!br.hailEvents.some(e=>e.text==='I still owe you, captain.'));
});

test('an old account with no consequences defaults cleanly and is created on first settlement',()=>{
 const account={credits:5};
 assert.deepEqual(peekAccountConsequences(account).contacts,{});assert.equal(account.consequences,undefined,'reads never create the container');
 assert.deepEqual(pilotContactsView(account,2258),{unresolved:0,list:[]});
 assert.equal(testContactPredicate('contactTrust',{id:'harbor_broker',min:0},peekAccountConsequences(account)),true);
 applyContactChanges(account,[{contactId:'harbor_broker',trust:1}],{runId:'r'});
 assert.equal(account.consequences.version,1);assert.deepEqual(account.consequences.access,{});assert.equal(account.consequences.psi.heat,0);
 assert.equal(accountConsequences(account).contacts.harbor_broker.trust,1);
 // An account that never had the container can still accept a mission and finish it.
 const d=definition({id:'old',effects:[contact('epsilon_dock_chief',{trust:3})]});
 const s=setup([d]);assert.equal(s.pilot.account.consequences,undefined);
 missionOrder(s.region,s.pilot,{action:'accept',missionId:'old'},[d]);missionOrder(s.region,s.pilot,{action:'choose',runId:s.state.runs.at(-1).id,choiceId:'go'},[d]);
 assert.equal(book(s.pilot).epsilon_dock_chief.trust,3);
});

test('pilotContactsView: met contacts only, band, debt sign, unresolved count, availability, no numbers or flags',()=>{
 const account={};
 applyContactChanges(account,[
  {contactId:'harbor_broker',trust:45,debt:3,flag:'secret',value:true},{contactId:'copper_foreman',trust:-15,debt:-2},{contactId:'epsilon_dock_chief',trust:2},
  {contactId:'canon_gkar',trust:12}],{runId:'run-private'});
 const home=h=>h.systemId+'/'+h.portId;
 const view=pilotContactsView(account,2261,home);
 assert.equal(view.unresolved,2);
 assert.deepEqual(view.list.map(r=>[r.id,r.band,r.debt,r.available]),[['harbor_broker','trusted',1,true],['epsilon_dock_chief','neutral',0,true],['copper_foreman','wary',-1,true],['canon_gkar','friendly',0,false]]);
 assert.equal(view.list[0].name,'Odalys Prin');assert.deepEqual(view.list[0].home,{systemId:'new_harbor',portId:'harbor',label:'new_harbor/harbor'});
 const text=JSON.stringify(view);
 for(const leak of ['secret','run-private','trust":45','flags','seenYear','lastRun'])assert.ok(!text.includes(leak),leak);
 assert.equal(pilotContactsView(account,2258).list.at(-1).available,true);
});

test('trust progress hint: distance to the next offer gate, else warming or cooling, never the stored number',()=>{
 const defs=[{requirements:{contactTrust:{id:'epsilon_dock_chief',min:4}},nodes:{a:{choices:[{when:{contactTrust:{id:'epsilon_dock_chief',min:3}}}]}}},{requirements:{contactTrust:{id:'epsilon_dock_chief',min:25}},nodes:{}}];
 const gates=contactTrustGates(defs);
 assert.deepEqual(gates.get('epsilon_dock_chief'),[3,4,25]);assert.equal(contactTrustGates(defs),gates,'cached per array');
 const g=gates.get('epsilon_dock_chief');
 assert.equal(trustHint(0,g),'3 to go for their next request');assert.equal(trustHint(1,g),'2 to go for their next request');
 assert.equal(trustHint(3,g),'1 to go for their next request');
 assert.equal(trustHint(4,g),'warming','the next gate is 21 away, so only a direction is shown');
 assert.equal(trustHint(8,g),'warming');assert.equal(trustHint(-4,g),'cooling');assert.equal(trustHint(0,[]),'');assert.equal(trustHint(12,[]),'');
 const account={};applyContactChanges(account,[{contactId:'epsilon_dock_chief',trust:1}]);
 const row=pilotContactsView(account,2258,()=>null,null,gates).list.find(r=>r.id==='epsilon_dock_chief');
 assert.equal(row.hint,'2 to go for their next request');assert.equal(row.band,'neutral');assert.ok(!JSON.stringify(row).includes('"trust"'));
 assert.equal(Object.hasOwn(pilotContactsView(account,2258).list[0],'hint'),true,'warming without gates');
});

test('the run snapshot and staged consequences are never projected to other pilots',()=>{
 const d=definition({id:'priv',effects:[contact('harbor_broker',{trust:5,flag:'quietly',value:true,scope:'crew'})]});
 const s=setup([d],{names:['p','q']});const [p,q]=s.pilots;
 applyContactChanges(p.account,[{contactId:'copper_foreman',trust:33,flag:'favourite',value:true}],{runId:'seed'});
 missionOrder(s.region,p,{action:'accept',missionId:'priv'},[d]);
 const run=s.state.runs.at(-1);missionOrder(s.region,q,{action:'join',runId:run.id},[d]);
 // Stage (do not settle): a choice that throws leaves staged data, so inject directly.
 run.members[0].consequences=[{contactId:'harbor_broker',year:2258,flag:'quietly',value:true}];
 for(const viewer of [p,q]){
  const view=JSON.stringify(missionSystemView(s.region,viewer,[d]));
  for(const leak of ['quietly','favourite','"personal"','"consequences"','trust'])assert.ok(!view.includes(leak),'missionSystemView leaks '+leak);
 }
 assert.equal(run.personal.contacts.copper_foreman.trust,33,'stored on the saved run for the actor');
});
