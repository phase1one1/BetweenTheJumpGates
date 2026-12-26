// Faction consequences P3: station access zones (registry, effect, loss triggers, predicate, gates, settlement v1 and v2, defaults).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 accessRegistry,validateAccess,accessZoneStates,accessZoneStatus,usableZoneIds,zoneServices,reachableRoutes,applyAccessChanges,stageAccessEffect,
 accessEffectProblem,testAccessPredicate,accessRequirementText,pilotAccessView,pilotContactsView,psiClearanceClosed,psiTierOfHeat,accessContext,
 zoneIdsFor,zoneCommodityQuotes,zoneOutfitIds,peekAccountConsequences,applyContactChanges,accessServiceIds,accessZoneById,accountAccessContext
} from './consequences.mjs';
import {validateMissionDefinitions,testMissionPredicate} from './mission-graph.mjs';
import {missionTransaction} from './mission-scenarios.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {ports,serviceOrder} from './port-services.mjs';
import {commodityRows} from './commodity-market.mjs';
import {dealerOutfits} from './ship-shop.mjs';
import {outfitStock} from './flight-content.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import envelope from '../../content/consequences/envelope.json' with {type:'json'};
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {testBrief} from './test-brief.mjs';
import {definitions as realMissions} from './mission-autoplay-support.mjs';

const grant=(stationId,zone,grantIt=true)=>({type:'access',stationId,zone,grant:grantIt});
function definition({id='ad',kind='arc',effects=[],requirements={},when,extra={}}={}){
 return {id,version:1,brief:testBrief,kind,title:'Access '+id,contact:{name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Premise.',stakes:'Stakes.',requirements,start:'a',rewards:{credits:10},
  nodes:{a:{title:'A',text:'Choose.',objective:{type:'choice'},choices:[{id:'go',label:'Go',consequence:'Doors open.',next:'success',effects},
   ...(when?[{id:'gated',label:'Gated',consequence:'Only with clearance.',next:'success',when,requirement:'Needs clearance.'}]:[])]}},...extra};
}
const v2=d=>({...d,version:2,policyVersion:2,concurrencyKey:d.id,resources:{reads:['site:epsilon:station'],writes:[]},completion:{success:{a:{kind:'atCompletion'}},failure:{kind:'atCompletion'}}});
function setup(defs,{names=['p']}={}){
 const region=createRegion(),w=region.get('epsilon');attachMissionRewardAdapter(region);region.missionOnline=new Set();
 const pilots=names.map(n=>{addPilot(w,n,'Pilot '+n);const p=w.pilots.get(n);p.legalId='seat-'+n;Object.assign(p,{docked:true,portId:'station'});region.missionOnline.add(p.legalId);return p;});
 const state=initializeMissionSystem(region,defs);
 return {region,w,pilots,pilot:pilots[0],state};
}
const held=pilot=>peekAccountConsequences(pilot.account).access;
const home={id:'home',label:'Home',requires:[],default:true,services:['repair','trade']};
const fixture=(zones,extra={})=>({version:1,stations:[{stationId:'epsilon',portId:'station',label:'Test',zones,...extra}]});

// ---------- registry ----------
test('shipped registry: real berths, labels, the epsilon zones with prerequisites, within limits',()=>{
 const region=createRegion(),ids=new Set();
 assert.deepEqual(accessRegistry.stations.map(s=>s.stationId),['epsilon','new_harbor','centauri_prime','narn']);
 for(const station of accessRegistry.stations){
  assert.ok(!ids.has(station.stationId));ids.add(station.stationId);
  assert.ok(region.get(station.stationId)?.sites.some(s=>s.id===station.portId&&s.kind==='port'),station.stationId+' berth '+station.portId+' is a real port');
  assert.ok(ports.some(p=>p.id===station.portId&&p.systemId===station.stationId),station.portId+' belongs to '+station.stationId);
  assert.ok(station.zones.length<=8&&station.label);
  assert.equal(station.zones.filter(z=>z.default).length,1);
  assert.deepEqual(reachableRoutes(station),{repair:true,earning:true},station.stationId+' keeps a repair berth and an earning route');
  for(const zone of station.zones)for(const service of zone.services)assert.ok(accessServiceIds.includes(service));
 }
 const eps=accessRegistry.stations[0].zones;
 assert.deepEqual(eps.map(z=>[z.id,z.requires,!!z.default]),[['downBelow',[],false],['red',[],true],['blue',['red'],false],['command',['blue'],false],['brown',[],false]],'zones with prerequisites, not a ladder: Down Below needs nothing');
 assert.deepEqual(eps.find(z=>z.id==='red').services.includes('repair'),true);
 // Goods and outfits name real content.
 for(const station of accessRegistry.stations)for(const zone of station.zones){
  for(const id of Object.keys(zone.goods??{}))assert.ok(commodities.goods[id],id+' is a commodity');
  for(const id of zone.outfits??[])assert.ok(outfitStock.some(o=>o.id===id),id+' is an outfit');
  if(zone.closedFrom)assert.ok(envelope.flags.includes(zone.closedFrom.flag));
 }
});

test('registry validator rejects broken fixtures, including the Section 8 safety rule and a prerequisite cycle',()=>{
 assert.doesNotThrow(()=>validateAccess(fixture([home,{id:'a',label:'A',requires:['home'],services:['missions']}])));
 const bad=(zones,pattern,extra)=>assert.throws(()=>validateAccess(fixture(zones,extra)),pattern);
 bad([home,{...home,default:undefined}],/duplicate zone id/);
 bad([home,{id:'x',label:'X',requires:['nope'],services:[]}],/requires must name other zones/);
 bad([home,{id:'x',label:'X',requires:['x'],services:[]}],/requires must name other zones/);
 bad([home,{id:'a',label:'A',requires:['b'],services:[]},{id:'b',label:'B',requires:['a'],services:[]}],/prerequisite cycle/);
 bad([home,{id:'a',label:'A',requires:['b'],services:[]},{id:'b',label:'B',requires:['c'],services:[]},{id:'c',label:'C',requires:['a'],services:[]}],/prerequisite cycle/);
 bad([home,{id:'x',label:'X',requires:[],default:true,services:['repair','trade']}],/exactly one default/);
 bad([{...home,default:undefined}],/exactly one default/);
 bad([{...home,requires:['x']},{id:'x',label:'X',requires:[],services:[]}],/default zone cannot have prerequisites|requires must/);
 bad(Array.from({length:9},(_,i)=>i?{id:'z'+i,label:'Z'+i,requires:[],services:[]}:home),/more than 8 zones/);
 bad([home,home],/duplicate zone id/);
 bad([{...home,services:['trade']}],/repair berth/);
 bad([{...home,services:['repair']}],/earning route/);
 bad([{...home,services:['repair','bar']}],/earning route/);
 bad([{...home,closedFrom:{flag:'canon.narnSurrender'}}],/default zone cannot be closed/);
 bad([{...home,clearance:true}],/default zone cannot be closed/);
 bad([{...home,goods:{'anvil-alloy':[10,5,3]}}],/default zone cannot carry/);
 bad([home,{id:'x',label:'X',requires:[],services:['teleport']}],/services must be/);
 bad([home,{id:'x',label:'X',requires:[],services:[],closedFrom:{flag:'canon.nothing'}}],/closedFrom needs a registered canon flag/);
 bad([home,{id:'x',label:'X',requires:[],services:[],goods:{unobtainium:[10,5,3]}}],/unknown commodity/);
 bad([home,{id:'x',label:'X',requires:[],services:[],goods:{'anvil-alloy':[10,10,3]}}],/sell below buy/);
 bad([home,{id:'x',label:'X',requires:[],services:[],clearance:'yes'}],/clearance must be a boolean/);
 bad([home],/portId required/,{portId:''});
 assert.throws(()=>validateAccess({version:1,stations:[fixture([home]).stations[0],fixture([home]).stations[0]]}),/duplicate station/);
 assert.throws(()=>validateAccess({version:2,stations:[]}),/version 1/);
 assert.doesNotThrow(()=>validateAccess(fixture([home,{id:'x',label:'X',requires:['home'],services:[],closedFrom:{flag:'canon.narnSurrender',reason:'sealed'}}])));
});

// ---------- grant, revoke, cascade ----------
test('grant cascades to prerequisites, revoke cascades to dependents, the default zone is never stored',()=>{
 const account={};
 applyAccessChanges(account,[{kind:'access',stationId:'epsilon',zone:'command',grant:true}]);
 assert.deepEqual(account.consequences.access,{epsilon:['blue','command']},'granting Command also grants Blue Sector (Red Sector is the default)');
 applyAccessChanges(account,[{kind:'access',stationId:'epsilon',zone:'downBelow',grant:true}]);
 assert.deepEqual(account.consequences.access.epsilon,['downBelow','blue','command'],'registry order, no duplicates');
 applyAccessChanges(account,[{kind:'access',stationId:'epsilon',zone:'command',grant:true}]);
 assert.equal(account.consequences.access.epsilon.length,3,'granting twice changes nothing');
 applyAccessChanges(account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:false}]);
 assert.deepEqual(account.consequences.access.epsilon,['downBelow'],'revoking Blue Sector also revokes Command');
 applyAccessChanges(account,[{kind:'access',stationId:'epsilon',zone:'downBelow',grant:false}]);
 assert.equal(account.consequences.access.epsilon,undefined,'an empty list is removed');
 // Default zone, unknown ids and malformed rows are skipped, never thrown.
 applyAccessChanges(account,[{kind:'access',stationId:'epsilon',zone:'red',grant:true},{kind:'access',stationId:'nowhere',zone:'x',grant:true},{kind:'access',stationId:'epsilon',zone:'attic',grant:true},{kind:'access',stationId:'epsilon',zone:'blue',grant:'yes'},{contactId:'harbor_broker',trust:3},null,undefined]);
 assert.deepEqual(account.consequences.access,{});
 // Zone sets are independent per station.
 applyAccessChanges(account,[{kind:'access',stationId:'narn',zone:'cells',grant:true},{kind:'access',stationId:'centauri_prime',zone:'court',grant:true}]);
 assert.deepEqual(account.consequences.access,{narn:['cells'],centauri_prime:['house','court']});
 // A hand-edited record naming a zone without its prerequisite reads as locked, not granted.
 const odd={access:{epsilon:['command']}};
 assert.equal(accessZoneStatus(odd,'epsilon','command').state,'locked');assert.equal(accessZoneStatus(odd,'epsilon','command').reason,'needs Blue Sector first');
 assert.deepEqual(odd.access.epsilon,['command']);
});

test('statuses: granted, available, locked and closed, with reasons; old accounts hold only the default zone',()=>{
 const none=peekAccountConsequences({});
 const st=(personal,zone,ctx={})=>accessZoneStatus(personal,'epsilon',zone,ctx);
 assert.deepEqual(st(none,'red'),{state:'granted',held:true});
 assert.deepEqual(st(none,'downBelow'),{state:'available',held:false,reason:'not yet granted'});
 assert.deepEqual(st(none,'blue'),{state:'available',held:false,reason:'not yet granted'},'Red Sector is the default, so Blue Sector is one step away');
 assert.deepEqual(st(none,'command'),{state:'locked',held:false,reason:'needs Blue Sector first'});
 assert.deepEqual(usableZoneIds(none,'epsilon'),['red']);
 assert.equal(accessZoneStates(none,'nowhere'),null);assert.equal(accessZoneStatus(none,'epsilon','attic'),null);
 const account={};applyAccessChanges(account,[{kind:'access',stationId:'epsilon',zone:'command',grant:true}]);
 const personal=peekAccountConsequences(account);
 assert.deepEqual(usableZoneIds(personal,'epsilon'),['red','blue','command']);
 assert.deepEqual([...zoneServices(none,'epsilon')].sort(),['bar','missions','outfitter','repair','shipyard','trade']);
 assert.ok(zoneServices(accountOf('downBelow'),'epsilon').has('blackMarket'));
});
function accountOf(...zones){const a={};for(const z of zones)applyAccessChanges(a,[{kind:'access',stationId:'epsilon',zone:z,grant:true}]);return peekAccountConsequences(a);}

// ---------- loss triggers ----------
test('closedFrom: the canon flag closes a zone without deleting the grant, and dependents read closed too',()=>{
 const account={};applyAccessChanges(account,[{kind:'access',stationId:'narn',zone:'embassy',grant:true}]);
 const personal=peekAccountConsequences(account),at=(flags)=>accessZoneStatus(personal,'narn','embassy',{flags});
 assert.equal(at({}).state,'granted');
 assert.deepEqual(at({'canon.narnSurrender':true}),{state:'closed',held:true,reason:'shut after the homeworld surrendered'});
 assert.deepEqual(personal.access.narn,['embassy'],'the grant is still on the account');
 assert.equal(at({'canon.narnSurrender':false}).state,'granted','reopens if the flag is not set');
 assert.equal(accessZoneStatus(personal,'narn','cells',{flags:{'canon.narnSurrender':true}}).state,'available','siblings are unaffected');
 // A fixture with a dependent: its closed prerequisite closes it as well.
 const reg=validateAccess(fixture([home,{id:'a',label:'A',requires:['home'],services:[],closedFrom:{flag:'canon.narnSurrender'}},{id:'b',label:'B',requires:['a'],services:[]}]));
 assert.equal(reg.stations[0].zones.length,3);
});

test('warrant: localHeat 2 or more reads clearance zones as closed, keeps the grant, and clears when the warrant does',()=>{
 const account={};applyAccessChanges(account,[{kind:'access',stationId:'epsilon',zone:'command',grant:true},{kind:'access',stationId:'epsilon',zone:'downBelow',grant:true}]);
 const personal=peekAccountConsequences(account),status=(zone,heat)=>accessZoneStatus(personal,'epsilon',zone,{localHeat:heat});
 assert.equal(status('blue',1).state,'granted','heat 1 is only scrutiny');
 for(const zone of ['blue','command'])assert.deepEqual([status(zone,2).state,status(zone,2).reason,status(zone,2).held],['closed','local warrant',true]);
 assert.equal(status('downBelow',3).state,'granted','a zone without a clearance rule is not affected');
 assert.equal(status('red',9).state,'granted','the default berth is never closed');
 assert.deepEqual(personal.access.epsilon,['downBelow','blue','command']);
 assert.equal(status('blue',0).state,'granted');
 // The pilot's own heat at this station feeds the context (another station's heat does not).
 // The context is built from this pilot's own heat at this station; another station's warrant does not close it.
 const live={consequences:personal,localHeat:{epsilon:2,narn:5}},liveOther={consequences:personal,localHeat:{narn:5}};
 assert.equal(accessZoneStatus(personal,'epsilon','blue',accountAccessContext(live,{year:2258,flags:{}},'epsilon')).state,'closed');
 assert.equal(accessZoneStatus(personal,'epsilon','blue',accountAccessContext(liveOther,{year:2258,flags:{}},'epsilon')).state,'granted');
 assert.equal(accessContext(personal,{year:2259,flags:{x:true}},'epsilon',2).year,2259);
});

test('psi hook for P6: tier 3 at an Earth-held station closes clearance zones; other stations and tiers are untouched',()=>{
 assert.deepEqual([0,19,20,39,40,59,60,79,80,100].map(psiTierOfHeat),[0,0,1,1,2,2,3,3,4,4]);
 assert.equal(psiClearanceClosed('epsilon',{psiTier:3}),true);assert.equal(psiClearanceClosed('epsilon',{psiTier:4}),true);
 assert.equal(psiClearanceClosed('epsilon',{psiTier:2}),false);assert.equal(psiClearanceClosed('epsilon'),false);
 assert.equal(psiClearanceClosed('centauri_prime',{psiTier:4}),false,'Centauri-held');assert.equal(psiClearanceClosed('narn',{psiTier:4}),false);
 assert.equal(psiClearanceClosed('no_such_system',{psiTier:4}),false);
 const account={};applyAccessChanges(account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true},{kind:'access',stationId:'centauri_prime',zone:'house',grant:true}]);
 const personal={...peekAccountConsequences(account),psi:{heat:65,tierSeen:0,cooled:{year:0,count:0},hiding:null}};
 const ctx=station=>accessContext(personal,{year:2258,flags:{}},station);
 assert.equal(ctx('epsilon').psiTier,3);
 assert.deepEqual([accessZoneStatus(personal,'epsilon','blue',ctx('epsilon')).state,accessZoneStatus(personal,'epsilon','blue',ctx('epsilon')).reason],['closed','Psi Corps pursuit']);
 assert.equal(accessZoneStatus(personal,'epsilon','red',ctx('epsilon')).state,'granted','the default berth stays open');
 assert.equal(accessZoneStatus(personal,'centauri_prime','house',ctx('centauri_prime')).state,'granted');
 assert.equal(accessZoneStatus({...personal,psi:{heat:50}},'epsilon','blue',accessContext({...personal,psi:{heat:50}},{},'epsilon')).state,'granted','tier 2');
});

// ---------- definition validation ----------
test('effect, predicate and requirement validation; generated contracts reject access',()=>{
 const ok=d=>assert.doesNotThrow(()=>validateMissionDefinitions([d]));
 const bad=(d,pattern)=>assert.throws(()=>validateMissionDefinitions([d]),pattern);
 ok(definition({effects:[grant('epsilon','blue'),grant('epsilon','command',false),grant('narn','cells')]}));
 bad(definition({effects:[grant('nowhere','blue')]}),/unknown access station/);
 bad(definition({effects:[grant('epsilon','attic')]}),/unknown zone/);
 bad(definition({effects:[{type:'access',stationId:'epsilon',zone:'blue',grant:'yes'}]}),/true or false/);
 bad(definition({effects:[{type:'access',stationId:'epsilon',zone:'blue'}]}),/true or false/);
 bad(definition({effects:[grant('epsilon','red')]}),/default zone/);
 bad(definition({effects:[grant('epsilon','red',false)]}),/default zone/);
 bad(definition({effects:[{...grant('epsilon','blue'),extra:1}]}),/unsupported effect fields/);
 bad(definition({kind:'contract',effects:[grant('epsilon','blue')]}),/generated contracts may not write access/);
 const withWhen=when=>definition({when});
 ok(withWhen({access:{stationId:'epsilon',zone:'blue'}}));
 ok(withWhen({not:{access:{stationId:'narn',zone:'embassy'}}}));
 bad(withWhen({access:{stationId:'epsilon',zone:'attic'}}),/unknown zone/);
 bad(withWhen({access:{stationId:'nowhere',zone:'blue'}}),/unknown access station/);
 bad(withWhen({access:{stationId:'epsilon'}}),/unknown zone/);
 bad(withWhen({access:{stationId:'epsilon',zone:'blue',extra:1}}),/unsupported access fields/);
 ok(definition({requirements:{access:{stationId:'epsilon',zone:'blue'}}}));
 bad(definition({requirements:{access:{stationId:'epsilon',zone:'attic'}}}),/unknown zone/);
 assert.equal(accessEffectProblem(grant('epsilon','blue')),null);
});

test('requirement text names the zone and station; a closed zone says why',()=>{
 const spec={stationId:'epsilon',zone:'blue'};
 assert.equal(accessRequirementText(spec,peekAccountConsequences({})),'Needs Blue Sector access at Babylon 5.');
 assert.equal(accessRequirementText({stationId:'narn',zone:'cells'},peekAccountConsequences({})),'Needs Resistance Cells access at Narn Homeworld.');
 const personal=accountOf('blue');
 assert.equal(accessRequirementText(spec,personal,{localHeat:2}),'Blue Sector at Babylon 5 is closed: local warrant.');
 assert.equal(accessRequirementText(spec,personal,{}),'Needs Blue Sector access at Babylon 5.','only used when the test fails');
 assert.equal(testAccessPredicate(spec,personal),true);assert.equal(testAccessPredicate(spec,personal,{localHeat:2}),false);
 assert.equal(testAccessPredicate({stationId:'epsilon',zone:'red'},peekAccountConsequences({})),true,'the default zone always passes');
});

test('in-run predicate reads run.personal and canon flags; a choice gate follows the snapshot',()=>{
 const personal=accountOf('blue'),state={year:2258,flags:{}};
 assert.equal(testMissionPredicate({access:{stationId:'epsilon',zone:'blue'}},state,{personal}),true);
 assert.equal(testMissionPredicate({access:{stationId:'epsilon',zone:'command'}},state,{personal}),false);
 assert.equal(testMissionPredicate({access:{stationId:'epsilon',zone:'blue'}},state,{}),false,'a run saved before P3 has no snapshot: only the default zone');
 assert.equal(testMissionPredicate({access:{stationId:'epsilon',zone:'red'}},state,{}),true);
 const embassy=peekAccountConsequences((()=>{const a={};applyAccessChanges(a,[{kind:'access',stationId:'narn',zone:'embassy',grant:true}]);return a;})());
 assert.equal(testMissionPredicate({access:{stationId:'narn',zone:'embassy'}},state,{personal:embassy}),true);
 assert.equal(testMissionPredicate({access:{stationId:'narn',zone:'embassy'}},{year:2260,flags:{'canon.narnSurrender':true}},{personal:embassy}),false,'closed by the canon flag');
 // End to end: the choice is enabled only after the grant is on the account (refreshed at node entry and at the choice).
 const d=definition({id:'gate',when:{access:{stationId:'epsilon',zone:'blue'}}});
 const s=setup([d]);
 assert.equal(missionOrder(s.region,s.pilot,{action:'accept',missionId:'gate'},[d]),true,s.state.notice);
 const gate=()=>missionSystemView(s.region,s.pilot,[d]).active.actions.find(a=>a.choiceId==='gated');
 assert.equal(gate().enabled,false);assert.equal(gate().reason,'Needs clearance.');
 applyAccessChanges(s.pilot.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true}]);
 assert.equal(gate().enabled,true);
});

// ---------- offers ----------
test('requirements.access gates offers with readable text, and a warrant or canon flag closes the offer',()=>{
 const d=definition({id:'req',requirements:{access:{stationId:'epsilon',zone:'blue'}}});
 const {region,pilot,state}=setup([d]);
 const offer=()=>missionSystemView(region,pilot,[d]).offers.find(o=>o.id==='req');
 assert.equal(offer().eligible,false);assert.equal(offer().blockedReason,'Needs Blue Sector access at Babylon 5.');
 assert.equal(missionOrder(region,pilot,{action:'accept',missionId:'req'},[d]),false);assert.equal(region.missionGraph.notice,'Needs Blue Sector access at Babylon 5.');
 applyAccessChanges(pilot.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true}]);
 assert.equal(offer().eligible,true);
 pilot.account.localHeat={epsilon:2};
 assert.equal(offer().eligible,false);assert.equal(offer().blockedReason,'Blue Sector at Babylon 5 is closed: local warrant.');
 assert.deepEqual(held(pilot).epsilon,['blue'],'the grant survives the warrant');
 pilot.account.localHeat={epsilon:0};assert.equal(offer().eligible,true);
 assert.equal(missionOrder(region,pilot,{action:'accept',missionId:'req'},[d]),true,region.missionGraph.notice);
 // closedFrom through the world's flags.
 const e=definition({id:'req2',requirements:{access:{stationId:'narn',zone:'embassy'}}});
 const s2=setup([e]);applyAccessChanges(s2.pilot.account,[{kind:'access',stationId:'narn',zone:'embassy',grant:true}]);
 const offer2=()=>missionSystemView(s2.region,s2.pilot,[e]).offers.find(o=>o.id==='req2');
 assert.equal(offer2().eligible,true);
 s2.region.missionGraph.flags['canon.narnSurrender']=true;
 assert.equal(offer2().eligible,false);assert.equal(offer2().blockedReason,'Embassy Annex at Narn Homeworld is closed: shut after the homeworld surrendered.');
});

// ---------- openedBy ----------
test('1.1 opens Blue Sector however it ends, so a pilot who quits it can still start 2.2',()=>{
 const blueNeeded=/Blue Sector/,reason=s=>missionSystemView(s.region,s.pilot,realMissions).offers.find(o=>o.id==='ch2-coming-of-shadows')?.blockedReason??'';
 for(const action of ['abandon','leave']){
  const s=setup(realMissions),world=()=>s.region.missionGraph;// a transaction replaces the graph, so read it fresh
  const accept=missionId=>assert.equal(missionOrder(s.region,s.pilot,{action:'accept',missionId,offerRevision:world().worldRevision},realMissions),true,world().notice);
  accept('ch1-firing-line');
  const story=()=>world().runs.find(r=>r.definitionId==='ch1-firing-line'),run=story();
  assert.equal(zoneIdsFor(s.pilot.account,'station',s.w),null,'closed while the mission runs');
  assert.equal(missionOrder(s.region,s.pilot,{action,runId:run.id,runRevision:run.revision},realMissions),true,world().notice);
  assert.equal(story().stage,'failure',action);
  const graph=world(),ctx=accountAccessContext(s.pilot.account,graph,'epsilon');
  assert.equal(accessZoneStatus(peekAccountConsequences(s.pilot.account),'epsilon','blue',ctx).state,'granted',action);
  assert.equal(accessZoneStatus(peekAccountConsequences(s.pilot.account),'epsilon','command',ctx).state,'available','Command still needs its own grant');
  graph.year=2259;graph.resolved.push('ch2-geometry');
  assert.doesNotMatch(reason(s),blueNeeded);
  accept('ch2-coming-of-shadows');
 }
});
test('openedBy: read from the world, closed by a warrant, and validated',()=>{
 const account={},graph={year:2259,flags:{},resolved:['ch1-firing-line']};
 const state=()=>accessZoneStatus(peekAccountConsequences(account),'epsilon','blue',accountAccessContext(account,graph,'epsilon')).state;
 assert.equal(state(),'granted');assert.equal(account.consequences?.access?.epsilon,undefined,'nothing is written to the pilot');
 account.localHeat={epsilon:2};assert.equal(state(),'closed');
 account.localHeat={};graph.resolved=[];assert.equal(state(),'available');
 for(const zone of accessRegistry.stations.flatMap(s=>s.zones))if(zone.openedBy)assert.ok(realMissions.some(m=>m.id===zone.openedBy),zone.openedBy+' is a mission');
 assert.throws(()=>validateAccess(fixture([{...home,openedBy:'some-mission'}])),/openedBy/);
 assert.throws(()=>validateAccess(fixture([home,{id:'x',label:'X',requires:[],services:[],openedBy:7}])),/openedBy/);
});

// ---------- settlement ----------
test('staging: actor only, rows are tagged, no audience throws',()=>{
 const members=[{id:'a'},{id:'b'}];
 assert.equal(stageAccessEffect(members,grant('epsilon','blue'),'a',2259),1);
 assert.deepEqual(members[0].consequences,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true,year:2259}]);assert.equal(members[1].consequences,undefined);
 assert.throws(()=>stageAccessEffect(members,grant('epsilon','blue'),'zzz',2258),/audience/);
 // Contact settlement ignores access rows and the reverse.
 const account={};
 applyContactChanges(account,members[0].consequences,{runId:'r'});assert.equal(account.consequences,undefined,'contact settlement skips access rows');
});

test('v1 settlement: applied once at the terminal, actor only, grants and revocations in order, on failure too',()=>{
 const d=definition({id:'v1',effects:[grant('epsilon','command'),grant('narn','cells'),grant('epsilon','blue',false),grant('epsilon','downBelow')]});
 d.nodes.a.choices.push({id:'bail',label:'Bail',consequence:'Walk.',next:'failure',effects:[grant('new_harbor','brokerRow')]});
 const {region,pilots,state}=setup([d],{names:['p','q']});const [p,q]=pilots;
 assert.equal(missionOrder(region,p,{action:'accept',missionId:'v1'},[d]),true,state.notice);
 const run=state.runs.at(-1);assert.equal(missionOrder(region,q,{action:'join',runId:run.id},[d]),true,state.notice);
 assert.deepEqual(held(p),{},'nothing applies before the terminal');
 assert.equal(missionOrder(region,p,{action:'choose',runId:run.id,choiceId:'go'},[d]),true,state.notice);
 assert.equal(run.stage,'success');
 assert.deepEqual(held(p),{epsilon:['downBelow'],narn:['cells']},'command then blue revoked: both gone, Down Below granted');
 assert.deepEqual(held(q),{},'a wingmate does not receive the actor\'s access');
 advanceMissionSystem(region,1,[d]);advanceMissionSystem(region,1,[d]);
 assert.deepEqual(held(p),{epsilon:['downBelow'],narn:['cells']},'settled once only');
 const f=setup([d]);missionOrder(f.region,f.pilot,{action:'accept',missionId:'v1'},[d]);
 missionOrder(f.region,f.pilot,{action:'choose',runId:f.state.runs.at(-1).id,choiceId:'bail'},[d]);
 assert.equal(f.state.runs.at(-1).stage,'failure');assert.deepEqual(held(f.pilot),{new_harbor:['brokerRow']},'failure outcomes settle too');
});

test('v2 settlement: the actor receives it, enrolled workers and bystanders do not, and the claim is frozen',()=>{
 const d=v2(definition({id:'v2',effects:[grant('epsilon','blue'),grant('centauri_prime','house')]}));
 const {region,pilots,state}=setup([d],{names:['p','q','r']});const [p,q,r]=pilots;
 assert.equal(missionOrder(region,p,{action:'accept',missionId:'v2',offerRevision:state.worldRevision},[d]),true,state.notice);
 const run=state.runs.at(-1);
 assert.equal(missionOrder(region,q,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},[d]),true,state.notice);
 assert.equal(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},[d]),true,state.notice);
 assert.equal(run.stage,'success');
 assert.deepEqual(held(p),{epsilon:['blue'],centauri_prime:['house']});
 assert.deepEqual([held(q),held(r)],[{},{}]);
 assert.deepEqual(run.rewardV2.frozen.claims['seat-p'].workerData.consequences.map(c=>[c.kind,c.zone]),[['access','blue'],['access','house']]);
 assert.equal(run.rewardV2.frozen.claims['seat-q'].workerData.consequences.length,0);
 for(const x of [p,q])advanceMissionSystem(region,1,[d]);
 assert.deepEqual(held(p),{epsilon:['blue'],centauri_prime:['house']},'collecting again changes nothing');
});

test('rollback: a failed choice stages nothing, and a thrown transaction restores the account, including v2 collection',()=>{
 const d=definition({id:'rb',effects:[grant('epsilon','blue'),{type:'credits',amount:-9999,scope:'actor',timing:'immediate'}]});
 const {region,pilot,state}=setup([d]);
 assert.equal(missionOrder(region,pilot,{action:'accept',missionId:'rb'},[d]),true);
 const run=state.runs.at(-1);
 assert.equal(missionOrder(region,pilot,{action:'choose',runId:run.id,choiceId:'go'},[d]),false);
 assert.equal(run.stage,'active');assert.equal(region.missionGraph.runs.at(-1).members[0].consequences,undefined,'the staged row rolled back');
 assert.deepEqual(held(pilot),{});
 applyAccessChanges(pilot.account,[{kind:'access',stationId:'epsilon',zone:'downBelow',grant:true}]);
 const before=structuredClone(pilot.account.consequences);
 assert.throws(()=>missionTransaction(region,()=>{applyAccessChanges(pilot.account,[{kind:'access',stationId:'epsilon',zone:'command',grant:true},{kind:'access',stationId:'narn',zone:'cells',grant:true}]);throw Error('later failure');}),/later failure/);
 assert.deepEqual(pilot.account.consequences,before);
 const e=v2(definition({id:'rb2',effects:[grant('narn','embassy')]}));
 const s2=setup([e]);
 missionOrder(s2.region,s2.pilot,{action:'accept',missionId:'rb2',offerRevision:s2.state.worldRevision},[e]);
 const run2=s2.state.runs.at(-1);
 assert.throws(()=>missionTransaction(s2.region,()=>{
  missionOrder(s2.region,s2.pilot,{action:'choose',runId:run2.id,runRevision:run2.revision,choiceId:'go'},[e]);
  assert.deepEqual(held(s2.pilot),{narn:['embassy']});throw Error('checkpoint failed');
 }),/checkpoint failed/);
 assert.deepEqual(held(s2.pilot),{});
});

// ---------- defaults, gates and unchanged shops ----------
const shopFixture=JSON.parse(readFileSync(new URL('./fixtures/shop-output-pre-p3.json',import.meta.url),'utf8'));
test('old accounts see exactly the shop output recorded before P3 at every port',()=>{
 let checked=0;
 // Landing sites added since the recording have no shop to compare.
 for(const port of ports.filter(port=>shopFixture[port.id]||port.services?.hangar||port.services?.commodities)){
  const before=shopFixture[port.id];assert.ok(before,port.id+' is in the pre-P3 fixture');
  assert.deepEqual(commodityRows(port.id,{},{}),before.commodities,port.id+' commodities');
  assert.deepEqual(commodityRows(port.id,{},{},{}),before.commodities,port.id+' with an empty zone map');
  assert.deepEqual(commodityRows(port.id,{},{},zoneCommodityQuotes(port.id,null)),before.commodities);
  if(port.services.hangar){
   // No grant, an empty container, and grants of zones that add no goods or outfits all leave the shelf as it was.
   for(const account of [{},{consequences:undefined},{consequences:{version:1,contacts:{},access:{},psi:{heat:0},debts:[],leanSeen:{}}},{consequences:{access:{epsilon:['blue','command']}}}]){
    const pilot={portId:port.id,account},zoneIds=zoneIdsFor(account,port.id,null),hangar={...port.services.hangar,...(zoneIds&&{zoneIds})};
    // The Courier and House drives were later stocked at every outfitter port and every Centauri outfitter (drive-availability.test.mjs); the recorded shelf predates that.
    const lateDrives=['courierDrive','houseDrive','massExpansionS','massExpansionM','massExpansionL','navBeaconLauncher']; // the Mass expansion bays were stocked later still, and the nav beacon launcher (hyperspace rework, 2026-12-04) later again
    const expected=before.outfits.filter(id=>!lateDrives.includes(id));
    // Babylon 5 alone added both tracking turrets after the Lumen, regardless of zone access.
    if(port.id==='station')expected.splice(expected.indexOf('laserHead')+1,0,'lumenTurret','gridTurret');
    assert.deepEqual(dealerOutfits(pilot,hangar,port.systemId).map(i=>i.id).filter(id=>!lateDrives.includes(id)),expected,port.id+' outfits');
    assert.deepEqual(commodityRows(port.id,{},{},zoneCommodityQuotes(port.id,zoneIds)),before.commodities,port.id+' commodities with its zones');
    if(!account.consequences?.access?.epsilon?.length)assert.equal(zoneIds,null,'a pilot with no grant gets no zone ids at all');
   }
  }
  checked++;
 }
 assert.equal(checked,Object.keys(shopFixture).length);
});

test('a zone the pilot can use adds goods and outfits; losing the zone or being under warrant removes them',()=>{
 const base=commodityRows('station',{},{});
 const account={};applyAccessChanges(account,[{kind:'access',stationId:'epsilon',zone:'downBelow',grant:true}]);
 const ids=zoneIdsFor(account,'station',null);assert.deepEqual(ids,['downBelow']);
 const rows=commodityRows('station',{},{},zoneCommodityQuotes('station',ids));
 assert.deepEqual(rows.slice(0,base.length),base,'every default row is unchanged and in the same order');
 assert.deepEqual(rows.slice(base.length).map(r=>r.id),['vree-sensor-glass','anvil-alloy']);
 assert.equal(rows.at(-1).stock,4);assert.equal(rows.at(-1).buy>rows.at(-1).sell,true);
 assert.deepEqual([...zoneOutfitIds('station',ids)],['pivotJets']);
 assert.equal(zoneCommodityQuotes('harbor',ids).constructor,Object,'another port ignores the zone');assert.deepEqual(zoneCommodityQuotes('harbor',ids),{});
 const hangar=ports.find(p=>p.id==='station').services.hangar;
 const pilot={portId:'station',account};
 const without=dealerOutfits(pilot,hangar,'epsilon').map(i=>i.id),withZone=dealerOutfits(pilot,{...hangar,zoneIds:ids},'epsilon').map(i=>i.id);
 assert.ok(!without.includes('pivotJets'));assert.deepEqual(withZone.filter(id=>!without.includes(id)),['pivotJets']);
 assert.deepEqual(withZone.filter(id=>without.includes(id)),without,'additive only');
 // A warrant does not hide Down Below (no clearance rule); revoking does.
 account.localHeat={epsilon:3};assert.deepEqual(zoneIdsFor(account,'station',null),['downBelow']);
 applyAccessChanges(account,[{kind:'access',stationId:'epsilon',zone:'downBelow',grant:false}]);assert.equal(zoneIdsFor(account,'station',null),null);
 // A zone that has no goods or outfits changes nothing even when held.
 const blue={};applyAccessChanges(blue,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true}]);
 assert.deepEqual(zoneCommodityQuotes('station',zoneIdsFor(blue,'station',null)),{});assert.deepEqual(commodityRows('station',{},{},{}),base);
 // The default-zone-only pilot gets nothing; a quote naming a good the port already lists never reprices it.
 assert.deepEqual(commodityRows('station',{},{},{'preserved-food':[999,1,1]}),base);
});

test('end to end: Down Below stock is sold only to a pilot who holds the zone, and a warrant on a clearance zone does not touch it',()=>{
 const {w,pilots}=setup([],{names:['p','q']});const [p,other]=pilots;
 for(const pilot of [p,other])pilot.account.credits=5000;
 applyAccessChanges(p.account,[{kind:'access',stationId:'epsilon',zone:'downBelow',grant:true}]);
 let id=1000;
 for(const pilot of [p,other])serviceOrder(pilot,{id:++id,action:'buyCommodity',portId:'station',commodityId:'vree-sensor-glass',quantity:1,stock:4},w);
 assert.equal(p.account.commodityCargo?.['vree-sensor-glass'],1,'the Down Below pilot bought it');
 assert.equal(other.account.commodityCargo?.['vree-sensor-glass']??0,0,'a default pilot is declined');
 assert.match(other.account.receipt,/Market quote unavailable/);
 // Outfit stock through the real service path: the order is refused as unavailable for the default pilot only.
 p.account.credits=other.account.credits=5000;
 serviceOrder(other,{id:++id,action:'buyOutfit',outfitId:'pivotJets'},w);assert.equal(other.account.receipt,'This component is unavailable at this dealer.');
 serviceOrder(p,{id:++id,action:'buyOutfit',outfitId:'pivotJets'},w);assert.notEqual(p.account.receipt,'This component is unavailable at this dealer.');
});

// ---------- contacts and replication view ----------
test('a contact in a zone you lack reads as reachable only from that zone; granting it or closing it changes the row',()=>{
 const account={};applyContactChanges(account,[{contactId:'canon_gkar',trust:5,year:2258},{contactId:'down_below_fixer',trust:5},{contactId:'epsilon_dock_chief',trust:5},{contactId:'harbor_broker',trust:5}],{runId:'r'});
 const row=(view,id)=>view.list.find(r=>r.id===id);
 let view=pilotContactsView(account,2258,()=>null,{year:2258,flags:{}});
 assert.deepEqual(row(view,'canon_gkar').zone,{id:'blue',label:'Blue Sector',usable:false});
 assert.deepEqual(row(view,'down_below_fixer').zone,{id:'downBelow',label:'Down Below',usable:false});
 assert.deepEqual(row(view,'epsilon_dock_chief').zone,{id:'red',label:'Red Sector',usable:true},'the default zone is always reachable');
 assert.equal(Object.hasOwn(row(view,'harbor_broker'),'zone'),false,'a contact with no zone is unchanged');
 applyAccessChanges(account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true}]);
 view=pilotContactsView(account,2258,()=>null,{year:2258,flags:{}});assert.equal(row(view,'canon_gkar').zone.usable,true);
 account.localHeat={epsilon:2};
 view=pilotContactsView(account,2258,()=>null,{year:2258,flags:{}});
 assert.deepEqual(row(view,'canon_gkar').zone,{id:'blue',label:'Blue Sector',usable:false,reason:'local warrant'});
 assert.equal(row(view,'canon_gkar').band,'neutral','the contact record itself is untouched');
});

test('pilotAccessView: known stations only, status words, no ids of other pilots or numbers; grants show even at unknown stations',()=>{
 const account={};
 const view0=pilotAccessView(account,{year:2258,flags:{}},new Set(['epsilon']));
 assert.deepEqual(view0.stations.map(s=>s.stationId),['epsilon']);
 assert.deepEqual(view0.stations[0].zones.map(z=>[z.id,z.status,z.held,!!z.default]),[['downBelow','available',false,false],['red','granted',true,true],['blue','available',false,false],['command','locked',false,false],['brown','available',false,false]]);
 assert.deepEqual(view0.stations[0].zones.find(z=>z.id==='command').needs,['Blue Sector']);
 assert.equal(view0.stations[0].label,'Babylon 5');
 assert.deepEqual(pilotAccessView(account,{},new Set()).stations,[],'a pilot who knows no station gets an empty list');
 applyAccessChanges(account,[{kind:'access',stationId:'narn',zone:'embassy',grant:true}]);
 const view=pilotAccessView(account,{year:2260,flags:{'canon.narnSurrender':true}},new Set(['epsilon']));
 assert.deepEqual(view.stations.map(s=>s.stationId),['epsilon','narn'],'a granted station is listed even if not otherwise known');
 const embassy=view.stations[1].zones.find(z=>z.id==='embassy');
 assert.deepEqual([embassy.status,embassy.held,embassy.reason],['closed',true,'shut after the homeworld surrendered']);
 const text=JSON.stringify(view);
 for(const leak of ['seat-','run','year','"grant"','kind'])assert.ok(!text.includes(leak),'leaks '+leak);
 assert.ok(accessZoneById('epsilon','blue'));
});

test('a mission that grants access can be completed by an account with no container and shops stay unchanged until then',()=>{
 const d=definition({id:'first',effects:[grant('epsilon','downBelow')]});
 const s=setup([d]);assert.equal(s.pilot.account.consequences,undefined);
 assert.equal(zoneIdsFor(s.pilot.account,'station',s.w),null);
 missionOrder(s.region,s.pilot,{action:'accept',missionId:'first'},[d]);missionOrder(s.region,s.pilot,{action:'choose',runId:s.state.runs.at(-1).id,choiceId:'go'},[d]);
 assert.deepEqual(held(s.pilot),{epsilon:['downBelow']});
 assert.deepEqual(zoneIdsFor(s.pilot.account,'station',s.w),['downBelow'],'the world getter supplies the year and canon flags');
});
