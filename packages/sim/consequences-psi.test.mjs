// Faction consequences P6: Psi Corps heat (contract Section 7 and decisions 3 to 5 of Section 19).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 psiRecord,readPsi,psiHeatOf,psiTierOf,psiTierNames,psiGain,psiYearMultiplier,psiBandOf,addPsiHeat,coolPsiHeat,syncPsiYear,settlePsiMission,
 stagePsiHeatEffect,psiHeatEffectProblem,testPsiHeatPredicate,psiRequirementText,updatePsiHiding,psiDockingDenied,psiFine,settlePsiFine,psiFeeMultiplier,
 rollPsiInspection,psiBribe,psiFavour,bribeTerms,psiComplianceDeal,psiRefuseScan,recordPsiAssault,accruePsiCarry,splashPsiHeat,highestHeatPilot,psiHuntChance,
 psiSafeHarbour,safeHarbourList,psiView,validatePsiRecord,seededRandom,psiLimits,psiClosedClearance,earthHeld,psiLiaisonContactId,hidingActive,psiPrincipal,
} from './psi-heat.mjs';
import {
 advancePsiPursuit,notePsiAssault,psiDockDenied,psiOnDock,psiShipHail,psiLiaisonHail,psiDealOrder,flaggedCargo,flaggedMissionIds,psiShips,
} from './psi-pursuit.mjs';
import {launchPsiWing,advanceBountyHunters,psiPrincipalSeconds} from './bounty-hunters.mjs';
import {moveAlertTraffic,reactToAttack,trafficSnapshot} from './flight-traffic.mjs';
import {applyHit} from './flight-combat.mjs';
import {tick,addPilot,snapshot} from './flight.mjs';
import {negotiateWithdrawal} from './npc-parley.mjs';
import {validateMissionDefinitions,testMissionPredicate} from './mission-graph.mjs';
import {missionTransaction} from './mission-scenarios.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {createRegion} from './regional.mjs';
import {ports,serviceOrder,rearmQuote} from './port-services.mjs';
import {repairPrice} from './repair-price.mjs';
import {accessZoneStatus,accountAccessContext,applyAccessChanges,applyContactChanges,peekAccountConsequences,psiClearanceClosed,psiTierOfHeat,contactById,envelope} from './consequences.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {testBrief} from './test-brief.mjs';

// ---------- helpers ----------
const heatEffect=(amount,reason='Test reason',scope)=>({type:'psiHeat',amount,reason,...(scope&&{scope})});
function definition({id='pd',kind='arc',effects=[],requirements={},when}={}){
 return {id,version:1,brief:testBrief,kind,title:'Psi '+id,contact:{name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Premise.',stakes:'Stakes.',requirements,start:'a',rewards:{credits:10},
  nodes:{a:{title:'A',text:'Choose.',objective:{type:'choice'},choices:[{id:'go',label:'Go',consequence:'Done.',next:'success',effects},
   ...(when?[{id:'gated',label:'Gated',consequence:'Only when cool.',next:'success',when,requirement:'Needs a cool file.'}]:[])]}}};
}
const v2=d=>({...d,version:2,policyVersion:2,concurrencyKey:d.id,resources:{reads:['site:epsilon:station'],writes:[]},completion:{success:{a:{kind:'atCompletion'}},failure:{kind:'atCompletion'}}});
function setup(defs=[],{names=['p'],year,systemId='epsilon',docked=true}={}){
 const region=createRegion(),w=region.get(systemId);attachMissionRewardAdapter(region);region.missionOnline=new Set();
 const pilots=names.map(n=>{addPilot(w,n,'Pilot '+n);const p=w.pilots.get(n);p.legalId='seat-'+n;Object.assign(p,{docked,portId:docked?w.sites.find(s=>s.kind==='port').id:null});region.missionOnline.add(p.legalId);return p;});
 const state=initializeMissionSystem(region,defs);
 if(year)state.year=year;
 return {region,w,world:w,pilots,pilot:pilots[0],state,graph:state};
}
// A flight world: pilots are in open space, far from any port or gate.
function flightWorld({year=2258,systemId='epsilon',names=['p'],flags={}}={}){
 const s=setup([],{names,year,systemId,docked:false});
 Object.assign(s.state.flags,flags);
 for(const [i,p] of s.pilots.entries())Object.assign(p,{x:12000+i*60,y:0,z:9000,vx:0,vy:0,vz:0,speed:0,hull:p.maxHull,disabled:false});
 return s;
}
const setHeat=(pilot,heat,year=2258)=>{const rec=psiRecord(pilot.account);rec.heat=heat;rec.yearSeen=year;rec.tierSeen=psiTierOfHeat(heat);return rec;};
const acct=(heat=0,year=2258)=>{const account={credits:5000};if(heat){const rec=psiRecord(account);rec.heat=heat;rec.yearSeen=year;rec.tierSeen=psiTierOfHeat(heat);}return account;};
const E=(year=2258,systemId='epsilon',flags={})=>({systemId,year,flags});
const zero=()=>0;
const sources=account=>Object.keys(readPsi(account).sources??{});

// ---------- validation ----------
test('the psiHeat effect validates amount, scope and reason; generated contracts may not write it, even a negative amount',()=>{
 const ok=d=>assert.doesNotThrow(()=>validateMissionDefinitions([d]));
 const bad=(d,pattern)=>assert.throws(()=>validateMissionDefinitions([d]),pattern);
 ok(definition({effects:[heatEffect(10),heatEffect(-30,'Service run','crew'),heatEffect(30,'Extreme choice','actor')]}));
 bad(definition({effects:[heatEffect(31)]}),/amount must be a non-zero integer -30..30/);
 bad(definition({effects:[heatEffect(-31)]}),/-30..30/);
 bad(definition({effects:[heatEffect(0)]}),/non-zero/);
 bad(definition({effects:[heatEffect(1.5)]}),/integer/);
 bad(definition({effects:[heatEffect(5,'')]}),/reason/);
 bad(definition({effects:[heatEffect(5,'x'.repeat(81))]}),/1 to 80/);
 bad(definition({effects:[heatEffect(5,'line\nbreak')]}),/plain text/);
 bad(definition({effects:[heatEffect(5,' padded ')]}),/plain text/);
 bad(definition({effects:[heatEffect(5,'ok','room')]}),/scope must be actor or crew/);
 bad(definition({effects:[{type:'psiHeat',amount:5}]}),/reason/);
 bad(definition({effects:[{...heatEffect(5),extra:1}]}),/unsupported effect fields/);
 // Decision: generated contracts reject the effect entirely (no negative-only exception).
 bad(definition({kind:'contract',effects:[heatEffect(5)]}),/generated contracts may not write psiHeat/);
 bad(definition({kind:'contract',effects:[heatEffect(-5)]}),/generated contracts may not write psiHeat/);
 assert.equal(psiHeatEffectProblem(heatEffect(-30)),null);
});

test('the psiHeat predicate and requirements key validate and evaluate on the stored heat',()=>{
 const ok=d=>assert.doesNotThrow(()=>validateMissionDefinitions([d]));
 const bad=(d,pattern)=>assert.throws(()=>validateMissionDefinitions([d]),pattern);
 ok(definition({when:{psiHeat:{max:39}}}));ok(definition({when:{not:{psiHeat:{min:60}}}}));ok(definition({requirements:{psiHeat:{min:20,max:59}}}));
 bad(definition({when:{psiHeat:{}}}),/needs min or max/);
 bad(definition({when:{psiHeat:{min:50,max:10}}}),/inverted/);
 bad(definition({when:{psiHeat:{min:101}}}),/0..100/);
 bad(definition({when:{psiHeat:{min:1.5}}}),/integer/);
 bad(definition({when:{psiHeat:{min:1,extra:2}}}),/only min and max/);
 bad(definition({requirements:{psiHeat:{}}}),/needs min or max/);
 const personal=(heat)=>peekAccountConsequences(acct(heat));
 const state={year:2258,flags:{}};
 assert.equal(testMissionPredicate({psiHeat:{max:39}},state,{personal:personal(10)}),true);
 assert.equal(testMissionPredicate({psiHeat:{max:39}},state,{personal:personal(45)}),false);
 assert.equal(testMissionPredicate({psiHeat:{min:60}},state,{personal:personal(60)}),true);
 assert.equal(testMissionPredicate({psiHeat:{max:0}},state,{}),true,'a run with no snapshot reads heat 0');
 assert.equal(testPsiHeatPredicate({min:20},personal(19.9)),false);
 assert.equal(psiRequirementText({max:39}),'Needs Psi Corps attention of 39 or less.');
 assert.equal(psiRequirementText({min:20,max:59}),'Needs Psi Corps attention between 20 and 59.');
 // An offer is gated by the live account with readable text.
 const d=definition({id:'gate',requirements:{psiHeat:{max:39}}});
 const {region,pilot}=setup([d]);
 const offer=()=>missionSystemView(region,pilot,[d]).offers.find(o=>o.id==='gate');
 assert.equal(offer().eligible,true);
 setHeat(pilot,50);
 assert.equal(offer().eligible,false);assert.equal(offer().blockedReason,'Needs Psi Corps attention of 39 or less.');
 assert.equal(missionOrder(region,pilot,{action:'accept',missionId:'gate'},[d]),false);
});

test('a psi record validates: ranges, hiding shape and bounded sources',()=>{
 assert.deepEqual(validatePsiRecord({heat:0,tierSeen:0,cooled:{year:0,count:0},hiding:null}),[]);
 assert.deepEqual(validatePsiRecord({heat:55.5,tierSeen:2,cooled:{year:2259,count:2},hiding:{systemId:'new_harbor',untilYear:2259},bribeDebt:true,sources:{'Attacking Psi Corps ships':8}}),[]);
 for(const broken of [{heat:101},{heat:-1},{heat:'hot'},{heat:NaN}])assert.ok(validatePsiRecord({heat:0,tierSeen:0,cooled:{year:0,count:0},hiding:null,...broken}).length,JSON.stringify(broken));
 assert.ok(validatePsiRecord({heat:0,tierSeen:5,cooled:{year:0,count:0},hiding:null}).length);
 assert.ok(validatePsiRecord({heat:0,tierSeen:0,cooled:{},hiding:null}).length);
 assert.ok(validatePsiRecord({heat:0,tierSeen:0,cooled:{year:0,count:0},hiding:{systemId:'x'}}).length);
 assert.ok(validatePsiRecord({heat:0,tierSeen:0,cooled:{year:0,count:0},hiding:null,bribeDebt:'yes'}).length);
 assert.ok(validatePsiRecord({heat:0,tierSeen:0,cooled:{year:0,count:0},hiding:null,sources:Object.fromEntries(Array.from({length:9},(_,i)=>['s'+i,1]))}).length);
 assert.ok(validatePsiRecord(null).length);
 // The record the code writes always validates, after any mix of operations.
 const account=acct();
 addPsiHeat(account,{key:'a',label:'One',amount:30},E());coolPsiHeat(account,7);addPsiHeat(account,{key:'b',label:'Two',amount:90},E());
 assert.deepEqual(validatePsiRecord(account.consequences.psi),[]);
 assert.equal(account.consequences.psi.heat,100,'heat is capped at 100');
});

// ---------- gain ----------
test('gain = source x local psiPresence x year multiplier (1.5 in 2259-2260, 1.0 in 2258 and 2261, 0.75 in 2262)',()=>{
 assert.deepEqual([2258,2259,2260,2261,2262].map(psiYearMultiplier),[1,1.5,1.5,1,.75]);
 assert.equal(psiGain(8,1,2259),12);assert.equal(psiGain(8,.8,2259),9.6);assert.equal(psiGain(8,.3,2262),1.8);assert.equal(psiGain(8,0,2259),0);
 assert.equal(psiGain(10,1,2258),10,'2258 is 1.0 (documented choice)');assert.equal(psiGain(10,1,2260),15);assert.equal(psiGain(10,1,2261),10);assert.equal(psiGain(10,1,2262),7.5);
 assert.equal(psiGain(-5,1,2258),0,'a negative source never gains');assert.equal(psiGain(10,5,2258),10,'presence is clamped to 1');
 // Through the record, using the real envelope rows.
 const gain=(year,systemId,flags)=>{const a=acct();return addPsiHeat(a,{key:'t',label:'Test',amount:10},E(year,systemId,flags)).applied;};
 assert.equal(gain(2259,'proxima'),15,'Earth-held space, presence 1, x1.5');
 assert.equal(gain(2259,'epsilon'),12,'B5 presence 0.8 in 2259');
 assert.equal(gain(2262,'proxima'),6,'2262: Earth presence 0.8 x 0.75');
 assert.equal(gain(2259,'new_harbor'),4.5,'League space presence 0.3');
 assert.equal(gain(2259,'narn'),0,'Narn space has no Corps presence');assert.equal(gain(2259,'minbar'),0,'Minbari space has none');
 assert.equal(gain(2260,'epsilon',{'canon.b5Secession':true}),3,'B5 after the secession: presence 0.2 x 1.5');
 assert.equal(gain(2260,'markab'),0,'an excluded system has no presence and does not throw');
});

test('the standing source adds 0.5 per settled mission in Earth space only when standing with Earth is below -20',()=>{
 const run=(standing,systemId,year=2258)=>{const a=acct(10,year);a.missionStanding={earth:standing};settlePsiMission(a,[],E(year,systemId));return a;};
 assert.equal(psiHeatOf(run(-21,'proxima')),10.5);
 assert.equal(psiHeatOf(run(-20,'proxima')),9,'-20 is not below -20: the quiet decay applies instead');
 assert.equal(psiHeatOf(run(-50,'new_harbor')),9,'not Earth space: no source, so -1');
 assert.equal(psiHeatOf(run(-50,'proxima',2259)),10.8-0+0,'2259 multiplier: 0.5 x 1 x 1.5 = 0.75, rounded to 0.1');
 assert.deepEqual(sources(run(-30,'epsilon')),['Poor standing with Earth']);
});

// ---------- decay ----------
test('decay: -1 per settled mission with no source, none when something raised heat, never below zero',()=>{
 const a=acct(30);
 settlePsiMission(a,[],E());assert.equal(psiHeatOf(a),29);
 settlePsiMission(a,[{kind:'psiHeat',amount:5,reason:'A choice'}],E());assert.equal(psiHeatOf(a),34,'a source this mission: no decay');
 // A flight source since the last settlement also suppresses the next decay, once.
 addPsiHeat(a,{key:'carry',label:'Carrying flagged telepaths or cargo',amount:1},E());
 const before=psiHeatOf(a);settlePsiMission(a,[],E());assert.equal(psiHeatOf(a),before,'a flight source since the last settlement counts');
 settlePsiMission(a,[],E());assert.equal(psiHeatOf(a),before-1,'then decay resumes');
 const low=acct(0.5);low.consequences.psi.heat=.5;settlePsiMission(low,[],E());assert.equal(psiHeatOf(low),0);settlePsiMission(low,[],E());assert.equal(psiHeatOf(low),0);
 // A pilot with no record and no rows is left exactly as it was (old saves are untouched).
 const old={credits:1};settlePsiMission(old,[],E());assert.deepEqual(old,{credits:1});
});

test('decay: -10 at each chapter-year change, applied lazily and once, and paused (not lost) at tier 3 or more in Earth space',()=>{
 const a=acct(50,2258);
 assert.equal(syncPsiYear(a,E(2258)),0,'same year: nothing');
 assert.equal(syncPsiYear(a,E(2259,'new_harbor')),10);assert.equal(psiHeatOf(a),40);
 assert.equal(syncPsiYear(a,E(2259,'new_harbor')),0,'applied once');
 syncPsiYear(a,E(2261,'new_harbor'));assert.equal(psiHeatOf(a),20,'a two-year jump decays twice');
 const earth=acct(70,2258);
 assert.equal(syncPsiYear(earth,E(2259,'proxima')),0);assert.equal(psiHeatOf(earth),70,'tier 3 in Earth space: no decay');
 assert.equal(readPsi(earth).yearSeen,2258,'the year step is still pending');
 assert.equal(syncPsiYear(earth,E(2259,'new_harbor')),10);assert.equal(psiHeatOf(earth),60,'it applies once the pilot leaves Earth space');
 // The quiet -1 per mission also pauses in Earth space at tier 3 or more.
 const pursued=acct(65);settlePsiMission(pursued,[],E(2258,'proxima'));assert.equal(psiHeatOf(pursued),65);
 settlePsiMission(pursued,[],E(2258,'new_harbor'));assert.equal(psiHeatOf(pursued),64);
 // Tier 2 in Earth space still decays.
 const watched=acct(45);syncPsiYear(watched,E(2259,'proxima'));assert.equal(psiHeatOf(watched),35);
 // A pilot whose record is touched only years later loses the same heat as one who was online (offline pilots).
 const away=acct(55,2258);syncPsiYear(away,E(2260,'new_harbor'));assert.equal(psiHeatOf(away),35);
});

test('decay: tier 4 is never passively cleared (floor 80); only an authored negative effect clears it',()=>{
 const a=acct(95);
 syncPsiYear(a,E(2259,'new_harbor'));assert.equal(psiHeatOf(a),85);
 syncPsiYear(a,E(2262,'new_harbor'));assert.equal(psiHeatOf(a),80,'the floor holds');
 settlePsiMission(a,[],E(2262,'new_harbor'));assert.equal(psiHeatOf(a),80,'no -1 either');
 assert.equal(psiTierOf(a),4);
 settlePsiMission(a,[{kind:'psiHeat',amount:-30,reason:'Authored resolution'}],E(2262,'new_harbor'));
 assert.equal(psiHeatOf(a),49,'80 - 30, then the quiet -1 (an authored cooling row is not a source)');assert.equal(psiTierOf(a),2,'an authored resolution clears tier 4');
});

test('nothing in the psi modules reads a clock or Math.random, and repeated reads do not decay',()=>{
 for(const file of ['psi-heat.mjs','psi-pursuit.mjs']){
  const text=readFileSync(new URL('./'+file,import.meta.url),'utf8').replace(/\/\/.*$/gm,'');
  assert.ok(!/Date\.now|new Date|performance\.now|Math\.random|setTimeout|setInterval/.test(text),file);
 }
 const a=acct(30);for(let i=0;i<50;i++)syncPsiYear(a,E(2258));assert.equal(psiHeatOf(a),30);
 assert.deepEqual(readPsi(a),readPsi(structuredClone(a)),'reads are pure');
});

// ---------- tiers ----------
test('tier edges and transitions: 0-19, 20-39, 40-59, 60-79, 80-100; the fine resets on a rise and the hail flags reset on a fall',()=>{
 assert.deepEqual([0,19.9,20,39.9,40,59.9,60,79.9,80,100].map(psiTierOfHeat),[0,0,1,1,2,2,3,3,4,4]);
 assert.deepEqual(psiTierNames,['Quiet','Watch','Notice','Pursuit','Elite']);
 assert.equal(psiBandOf(47.2),'40 to 49');assert.equal(psiBandOf(95),'90 to 100');assert.equal(psiBandOf(0),'0 to 9');
 const a=acct(55);
 const rec=psiRecord(a);rec.hailed={cop:true,principal:false};
 const rise=addPsiHeat(a,{key:'t',label:'Test',amount:10},E());
 assert.deepEqual([rise.from,rise.tier],[2,3]);assert.equal(psiRecord(a).fineSettled,false);
 assert.equal(settlePsiFine(a,E()).ok,true);assert.equal(psiRecord(a).fineSettled,true);
 addPsiHeat(a,{key:'t',label:'Test',amount:5},E());assert.equal(psiRecord(a).fineSettled,true,'a rise inside tier 3 keeps the fine paid');
 coolPsiHeat(a,30,E());assert.equal(psiTierOf(a),2);assert.equal(psiRecord(a).hailed.cop,true,'tier 2 keeps its hail flag');
 coolPsiHeat(a,15,E());assert.equal(psiTierOf(a),1);assert.equal(psiRecord(a).hailed.cop,false,'falling below tier 2 resets it');
 addPsiHeat(a,{key:'t',label:'Test',amount:50},E());assert.equal(psiRecord(a).fineSettled,false,'rising into tier 3 again needs a new fine');
 coolPsiHeat(a,100,E());assert.equal(psiRecord(a).sources,undefined,'sources clear at heat 0');
});

test('sources are kept as text, top three, bounded, and heat is only ever raised by a positive source',()=>{
 const a=acct();
 for(const [label,amount] of [['Alpha',5],['Beta',9],['Gamma',3],['Delta',7]])addPsiHeat(a,{key:label,label,amount},E());
 assert.deepEqual(psiView(a,{systemId:'proxima'}).sources,['Beta','Delta','Alpha'],'top three by points');
 for(let i=0;i<12;i++)addPsiHeat(a,{key:'x'+i,label:'Source '+i,amount:.2+i*.01},E());
 assert.ok(Object.keys(a.consequences.psi.sources).length<=psiLimits.sourceLabels);
 assert.equal(addPsiHeat(a,{key:'z',label:'Zero',amount:0},E()).applied,0);assert.equal(addPsiHeat(a,{key:'z',label:'Neg',amount:-4},E()).applied,0);
});

// ---------- tier behaviour hooks ----------
test('tier 1: Earth-held ports inspect more often (seeded), safe harbours never, and the liaison appears in the hail list',()=>{
 const rate=(heat,systemId,portId,flagged=false)=>{
  let n=0;for(let i=0;i<600;i++){const a=acct(heat);psiRecord(a).inspections=i;if(rollPsiInspection(a,{pilotKey:'k',portId,systemId,year:2259,flagged}).inspected)n++;}return n/600;
 };
 const t0=rate(5,'proxima','proxima-port'),t1=rate(25,'proxima','proxima-port'),t2=rate(45,'proxima','proxima-port');
 assert.equal(t0,0);assert.ok(t1>.18&&t1<.32,'about 25% at tier 1: '+t1);assert.ok(t2>.32&&t2<.48,'about 40% at tier 2: '+t2);
 assert.ok(rate(25,'proxima','proxima-port',true)>t1,'a flagged manifest is inspected more often');
 assert.equal(rate(45,'new_harbor','harbor'),0,'not Earth space');assert.equal(rate(45,'copper_exchange','copper_exchange-port'),0);
 assert.equal(rate(65,'proxima','proxima-port'),0,'tier 3 is denied docking instead');
 // Seeded: the same state gives the same answer.
 const a=acct(30);const first=rollPsiInspection(a,{pilotKey:'k',portId:'proxima-port',systemId:'proxima',year:2259});
 assert.deepEqual(rollPsiInspection(structuredClone(a),{pilotKey:'k',portId:'proxima-port',systemId:'proxima',year:2259}),first);
 // Liaison in the hail list: tier 1 or more, Earth-held, never a safe harbour.
 assert.deepEqual(psiView(acct(25),{systemId:'proxima',portIds:['proxima-port']}).liaison,[{portId:'proxima-port'}]);
 assert.deepEqual(psiView(acct(5),{systemId:'proxima',portIds:['proxima-port']}).liaison,[]);
 assert.deepEqual(psiView(acct(25),{systemId:'new_harbor',portIds:['harbor']}).liaison,[]);
 assert.equal(contactById(psiLiaisonContactId).name,'Tamsin Roke');
 const {world,pilot}=flightWorld({systemId:'proxima'});setHeat(pilot,25);
 const hail=psiLiaisonHail(world,pilot,world.sites.find(s=>s.kind==='port').id);
 assert.match(hail.name,/Corps liaison Tamsin Roke/);assert.equal(hail.label,undefined);// per-line label retired (owner 2026-11-29)
 assert.equal(psiLiaisonHail(world,Object.assign(pilot,{}),'not-a-port'),null);
});

test('tier 1 and 2 inspections happen on docking: a delay holds services, a flagged manifest is found and raises heat',()=>{
 const {region,world,pilot}=setup([],{});
 setHeat(pilot,45);
 pilot.account.credits=1000;
 let roll;for(let i=0;i<40&&!roll?.inspected;i++){psiRecord(pilot.account).inspections=i;roll=psiOnDock(world,pilot,{id:'station'});}
 assert.ok(roll.inspected,'an inspection is drawn within a few counters');assert.equal(pilot.psiHoldSeconds,12,'tier 2 delay');
 const credits=pilot.account.credits;pilot.hull=1;
 serviceOrder(pilot,{id:pilot.account.lastOrder+1,action:'repair'},world);
 assert.equal(pilot.account.credits,credits,'services are held during the inspection');assert.match(pilot.account.receipt,/Psi Corps inspection in progress/);
 pilot.psiHoldSeconds=0;
 // The cargo lot of a telepath mission counts as flagged.
 const run={id:'run-1',definitionId:'ch5-tragedy',stage:'active'};region.missionGraph.runs.push(run);
 pilot.account.missionCargo={id:'x',runId:'run-1',contraband:true,name:'Correspondence'};
 assert.ok(flaggedCargo(region.missionGraph,pilot.account));
 pilot.account.missionCargo.contraband=false;assert.equal(flaggedCargo(region.missionGraph,pilot.account),null,'not contraband: not flagged');
 pilot.account.missionCargo={id:'x',runId:'run-1',contraband:true};run.definitionId='ordinary-run';assert.equal(flaggedCargo(region.missionGraph,pilot.account),null,'not a registered telepath mission');
 run.definitionId='ch5-tragedy';
 const rec=psiRecord(pilot.account),before=rec.heat;
 let found;for(let i=100;i<160&&!found?.inspected;i++){rec.inspections=i;found=psiOnDock(world,pilot,{id:'station'});}
 assert.ok(found.inspected&&found.found.applied>0&&rec.heat>before,'the flagged manifest was found');
 assert.ok(sources(pilot.account).includes('Flagged passengers or cargo found at inspection'));
 // No record, no inspection: pilots with no psi history are untouched.
 const clean=setup([],{});assert.equal(psiOnDock(clean.world,clean.pilot,{id:'station'}),null);
});

test('tier 2: a Psi Cop courier hails once per rise with a compliance deal; credits, scan and informing each resolve it, and the courier leaves',()=>{
 const {world,pilot,state}=flightWorld({year:2259});setHeat(pilot,45,2259);
 advancePsiPursuit(world,1,moveAlertTraffic,zero);
 const cops=psiShips(world);assert.equal(cops.length,1);const [cop]=cops;
 assert.ok(cop.psiCop&&cop.psiCorps&&!cop.aggressor,'a courier never attacks');assert.equal(cop.psiTier,2);
 advancePsiPursuit(world,1,moveAlertTraffic,zero);assert.equal(psiShips(world).length,1,'one courier per rise');
 assert.match(pilot.account.lawNotice,/Psi Cop Renna Aldous/);assert.ok(cop.bountyHail);
 const hail=negotiateWithdrawal(world,pilot,{kind:'traffic',id:cop.id},0);
 assert.equal(hail.label,undefined);assert.deepEqual(hail.psiDeals.map(d=>d.deal),['credits','scan','inform']);
 assert.equal(hail.withdrawalOffer,undefined,'never a warrant buy-off');
 assert.match(negotiateWithdrawal(world,pilot,{kind:'traffic',id:cop.id,action:'pay-withdrawal'},0).line,/does not take payment/);
 // Credits.
 const deal=(d,extra={})=>psiDealOrder(world,pilot,{action:'psi-deal',kind:'traffic',id:cop.id,deal:d,...extra});
 pilot.account.credits=1000;
 assert.match(deal('credits').line,/Levy received/);assert.equal(pilot.account.credits,800);assert.equal(psiHeatOf(pilot.account),39);
 assert.equal(cop.withdrawal,'approach');assert.ok(cop.psiResolved);
 advancePsiPursuit(world,1,moveAlertTraffic,zero);assert.equal(psiHeatOf(pilot.account),39,'a resolved courier leaving is not an evaded scan');
 // Informing, in a fresh encounter.
 setHeat(pilot,45,2259);psiRecord(pilot.account).hailed={cop:false};world.raiders=[];
 advancePsiPursuit(world,1,moveAlertTraffic,zero);const [cop2]=psiShips(world);
 pilot.account.missionStanding={ranger:10};
 assert.match(psiDealOrder(world,pilot,{action:'psi-deal',kind:'traffic',id:cop2.id,deal:'inform'}).line,/useful/);
 assert.equal(psiHeatOf(pilot.account),33);assert.equal(pilot.account.missionStanding.ranger,6,'informing costs Ranger standing');
 assert.equal(peekAccountConsequences(pilot.account).contacts[psiLiaisonContactId].trust,6);
 // Scan, clean and flagged.
 setHeat(pilot,45,2259);psiRecord(pilot.account).hailed={cop:false};world.raiders=[];
 advancePsiPursuit(world,1,moveAlertTraffic,zero);const [cop3]=psiShips(world);
 assert.match(psiDealOrder(world,pilot,{action:'psi-deal',kind:'traffic',id:cop3.id,deal:'scan'}).line,/clean/);assert.equal(psiHeatOf(pilot.account),41);
 setHeat(pilot,45,2259);psiRecord(pilot.account).hailed={cop:false};world.raiders=[];
 const run={id:'run-9',definitionId:'ch5-tragedy',stage:'active'};state.runs.push(run);pilot.account.missionCargo={id:'c',runId:'run-9',contraband:true};
 advancePsiPursuit(world,1,moveAlertTraffic,zero);const [cop4]=psiShips(world);
 const flagged=psiDealOrder(world,pilot,{action:'psi-deal',kind:'traffic',id:cop4.id,deal:'scan'});
 assert.match(flagged.line,/found what it found/);assert.ok(psiHeatOf(pilot.account)>45,'the scan found the flagged cargo');
 // An unknown deal, a wrong pilot and a deal that is not on offer refuse cleanly.
 assert.match(psiDealOrder(world,pilot,{action:'psi-deal',kind:'traffic',id:'nobody',deal:'credits'}).line,/no longer on this channel/);
 assert.equal(psiDealOrder(world,pilot,{action:'psi-deal',kind:'port',id:'psi:x',deal:'scan'}).line!==undefined,true);
});

test('tier 2: an unanswered courier that leaves counts as an evaded scan; answering or tier 3 does not',()=>{
 const {world,pilot}=flightWorld({year:2258});setHeat(pilot,45);
 advancePsiPursuit(world,1,moveAlertTraffic,zero);const [cop]=psiShips(world);
 const before=psiHeatOf(pilot.account);
 advanceBountyHunters(world,300,moveAlertTraffic);
 assert.equal(cop.withdrawal,'approach','the courier gives up after its window');
 advancePsiPursuit(world,1,moveAlertTraffic,zero);
 assert.equal(psiHeatOf(pilot.account),before+psiLimits.scanRefuse,'refusing or evading a scan: +5');
 assert.ok(sources(pilot.account).includes('Refusing a Psi Cop scan'));
 advancePsiPursuit(world,1,moveAlertTraffic,zero);assert.equal(psiHeatOf(pilot.account),before+5,'counted once');
 // Direct refusal.
 const a=acct(45);assert.equal(psiRefuseScan(a,E()).applied,5);
});

test('tier 2: repair and rearm cost 25 percent more at Earth-held ports, never at a safe harbour, and as a pure function',()=>{
 const quote=(heat,systemId,flags)=>psiFeeMultiplier(acct(heat),E(2259,systemId,flags));
 assert.equal(quote(10,'proxima'),1);assert.equal(quote(40,'proxima'),1.25);assert.equal(quote(65,'epsilon'),1.25);
 assert.equal(quote(40,'epsilon',{'canon.b5Secession':true}),1,'B5 after the secession is a safe harbour');
 assert.equal(quote(40,'new_harbor'),1);assert.equal(quote(40,'copper_exchange'),1);assert.equal(quote(40,'narn'),1);
 // Wired into serviceOrder: the repair bill and the rearm quote.
 let due;
 const repairCost=heat=>{
  const {world,pilot}=setup([],{});pilot.account.credits=5000;if(heat)setHeat(pilot,heat);
  pilot.hull=1;due=rate=>repairPrice({...pilot,hull:1},rate);const before=pilot.account.credits;serviceOrder(pilot,{id:1,action:'repair'},world);return before-pilot.account.credits;
 };
 const base=ports.find(p=>p.id==='station').services.hangar.repair;
 const plainBill=repairCost(0);assert.equal(plainBill,due(base));assert.equal(repairCost(25),plainBill,'tier 1: no fee');
 const feeBill=repairCost(45);assert.equal(feeBill,due(Math.round(base*1.25)));assert.ok(feeBill>plainBill);assert.equal(repairCost(65),feeBill);
 const hangar=ports.find(p=>p.id==='station').services.hangar;
 const armed=setup([],{}).pilot;armed.ammo=0;
 const plain=rearmQuote(armed,hangar),charged=rearmQuote(armed,{...hangar,psiFee:1.25});
 assert.ok(plain?.unitPrice>0,'the ship has rounds to buy');
 assert.equal(charged.unitPrice,Math.round(plain.unitPrice*1.25));assert.equal(charged.price,charged.quantity*charged.unitPrice);
 // A different safe harbour berth never charges the fee even at tier 3.
 const nh=setup([],{systemId:'new_harbor'});nh.pilot.account.credits=5000;setHeat(nh.pilot,65);nh.pilot.hull=1;
 const harborRepair=ports.find(p=>p.id===nh.pilot.portId).services.hangar?.repair;
 if(harborRepair){const before=nh.pilot.account.credits,bill=repairPrice(nh.pilot,harborRepair);serviceOrder(nh.pilot,{id:1,action:'repair'},nh.world);assert.equal(before-nh.pilot.account.credits,bill);}
});

test('tier 3: Ember Wing hunts the pilot (seeded, reusing the bounty machinery), Earth-held ports refuse, clearance zones close, a fine clears the denial',()=>{
 const {world,pilot,state}=flightWorld({year:2259});setHeat(pilot,66,2259);
 for(let i=0;i<3;i++)advancePsiPursuit(world,20,moveAlertTraffic,zero);
 const wing=psiShips(world);
 assert.ok(wing.length>=2,'a wing launched');
 assert.ok(wing.every(s=>s.bountyContract&&s.psiCorps&&s.psiTier===3&&/^Ember Wing/.test(s.name)),'bounty contract machinery with the psiTier crew family');
 assert.ok(wing.every(s=>['starfury','artemis'].includes(s.hullId)),'starfury and escort families only');
 assert.ok(wing.every(s=>s.aggressor===pilot.id&&s.bountyTargetKey==='seat-p'));
 assert.match(pilot.account.lawNotice,/Ember Wing, Psi Corps/);
 assert.ok(!wing.some(s=>s.invulnerable),'tier 3 has no principal');
 const view=trafficSnapshot(world).find(s=>s.id===wing[0].id);assert.ok(view.psiCorps&&view.psiTier===3&&view.bountyTargetId===pilot.id);
 // Hailing a wing: only a fine, never a buy-off or a warrant; the fine breaks the wing off and clears the denial.
 const hail=negotiateWithdrawal(world,pilot,{kind:'traffic',id:wing[0].id},0);
 assert.deepEqual(hail.psiDeals.map(d=>[d.deal,d.price]),[['fine',psiFine(66)]]);assert.equal(hail.label,undefined);
 // Docking denial at Earth-held ports, personal and not a world closure.
 assert.equal(psiDockingDenied(pilot.account,E(2259,'proxima')).denied,true);
 assert.equal(psiDockingDenied(pilot.account,E(2259,'proxima')).fine,psiFine(66));
 assert.equal(state.flags['canon.b5Secession'],undefined);assert.equal(world.dockingClosed,undefined);
 // The P3 hook: clearance zones close at tier 3 or more in Earth-held space.
 applyAccessChanges(pilot.account,[{kind:'access',stationId:'epsilon',zone:'command',grant:true}]);
 assert.equal(accessZoneStatus(peekAccountConsequences(pilot.account),'epsilon','blue',accountAccessContext(pilot.account,state,'epsilon')).state,'closed');
 assert.equal(accessZoneStatus(peekAccountConsequences(pilot.account),'epsilon','blue',accountAccessContext(pilot.account,state,'epsilon')).reason,'Psi Corps pursuit');
 assert.equal(psiClosedClearance(pilot.account,'epsilon',E(2259)),true);assert.equal(psiClosedClearance(pilot.account,'new_harbor',E(2259)),false);
 assert.equal(psiClearanceClosed('epsilon',{year:2259,flags:{},psiTier:3}),true);
 const low=acct(45);assert.equal(psiClosedClearance(low,'epsilon',E(2259)),false);
 // Fine: clears the denial, breaks the wing off, heat unchanged.
 pilot.account.credits=1000;
 const paid=psiDealOrder(world,pilot,{action:'psi-deal',kind:'traffic',id:wing[0].id,deal:'fine'});
 assert.match(paid.line,/Fine received/);assert.equal(pilot.account.credits,1000-psiFine(66));assert.equal(psiHeatOf(pilot.account),66);
 assert.equal(psiDockingDenied(pilot.account,E(2259,'proxima')).denied,false);
 assert.ok(psiShips(world).every(s=>s.withdrawal==='approach'),'the wing breaks off');
 assert.equal(psiRecord(pilot.account).huntClock,600,'a respite follows');
 // A pilot who cannot pay is told the price and nothing changes.
 setHeat(pilot,66,2259);psiRecord(pilot.account).fineSettled=false;psiRecord(pilot.account).huntClock=undefined;pilot.account.credits=10;world.raiders=[];
 advancePsiPursuit(world,60,moveAlertTraffic,zero);
 const broke=psiDealOrder(world,pilot,{action:'psi-deal',kind:'traffic',id:psiShips(world)[0].id,deal:'fine'});
 assert.match(broke.line,/fine is \d+ cr/);assert.equal(pilot.account.credits,10);
});

test('tier 4: the original principal hails first; its ship is invulnerable and departs by script; the escorts are killable and carry loot',()=>{
 const {world,pilot}=flightWorld({year:2260});setHeat(pilot,88,2260);
 advancePsiPursuit(world,1,moveAlertTraffic,zero);
 const ships=psiShips(world);assert.equal(ships.length,4);
 const principal=ships.find(s=>s.psiPrincipal);
 assert.equal(principal,ships[0],'the principal is first in the wing');
 assert.equal(principal.name,'Psi Cop Halden Veyre · Starfury');assert.equal(principal.flightCrew.captain,'Halden Veyre');
 assert.ok(principal.invulnerable&&principal.boardable===false);
 assert.match(pilot.account.lawNotice,/^Pilot p, this is Psi Cop Halden Veyre\./);
 assert.ok(ships.slice(1).every(s=>/^Black Vigil Wing/.test(s.name)&&!s.invulnerable));
 assert.match(negotiateWithdrawal(world,pilot,{kind:'traffic',id:principal.id},0).line,/Only the Corps can close an order/);
 assert.equal(negotiateWithdrawal(world,pilot,{kind:'traffic',id:principal.id},0).psiDeals,undefined,'no deals at tier 4');
 // Invulnerable: no layer changes. Escorts: damaged.
 const total=s=>s.shield+s.armor+s.hull,hit={damage:900,damageType:'impact',fullRange:0,range:1,endDamage:1};
 const before=total(principal);applyHit(principal,hit,0,pilot);assert.equal(total(principal),before,'the principal takes no damage');
 const escort=ships[1],eb=total(escort);applyHit(escort,hit,0,pilot);assert.ok(total(escort)<eb,'escorts are killable');
 for(let i=0;i<4;i++)applyHit(escort,hit,0,pilot);assert.ok(escort.hull<=0);
 assert.ok(ships.slice(1).every(s=>s.creditStock>=120),'escorts carry loot');
 assert.equal(principal.hull,principal.maxHull);
 // Departs by script; the escorts keep their orders.
 advanceBountyHunters(world,psiPrincipalSeconds-1,moveAlertTraffic);assert.equal(principal.withdrawal,undefined);
 advanceBountyHunters(world,2,moveAlertTraffic);assert.equal(principal.withdrawal,'approach');assert.match(principal.status,/departing by order/);
 assert.ok(ships[2].withdrawal===undefined,'the other escorts stay');
 // Tier 4 offers nothing: no fine, no bribe, no favour.
 assert.deepEqual(psiDockingDenied(pilot.account,E(2260,'proxima')),{denied:true,tier:4,fine:0,harbours:['New Harbor','Mokafa']});
 pilot.account.credits=9999;assert.equal(settlePsiFine(pilot.account,E(2260)).ok,false);
 assert.equal(psiBribe(pilot.account,{pilotKey:'k',year:2260}).ok,false);
});

test('the principal does not return on every hunt: later tier 4 hunts send the wing without it',()=>{
 const {world,pilot}=flightWorld({year:2260});setHeat(pilot,90,2260);
 advancePsiPursuit(world,1,moveAlertTraffic,zero);assert.ok(psiShips(world).some(s=>s.psiPrincipal));
 world.raiders=[];
 advancePsiPursuit(world,200,moveAlertTraffic,zero);
 assert.ok(psiShips(world).length>=1&&!psiShips(world).some(s=>s.psiPrincipal),'the wing alone, still Black Vigil Wing');
 assert.ok(psiShips(world).every(s=>/^Black Vigil Wing/.test(s.name)));
});

// ---------- hunters ----------
test('hunter spawning is deterministic: the same seeded state gives the same wing, with Math.random forbidden',()=>{
 const run=()=>{
  const {world,pilot}=flightWorld({year:2259});setHeat(pilot,70,2259);
  const original=Math.random;Math.random=()=>{throw Error('Math.random must not be used');};
  try{for(let i=0;i<60;i++){advancePsiPursuit(world,46,moveAlertTraffic);if(psiShips(world).length)break;}}finally{Math.random=original;}
  return world.raiders.map(s=>[s.id,s.hullId,s.name,Math.round(s.x),Math.round(s.y),Math.round(s.z),s.captainTier,s.flightCrew.captain]);
 };
 const a=run(),b=run();assert.ok(a.length>=2);assert.deepEqual(a,b);
 // Hunt chance scales with tier and local presence; none where the Corps has no presence.
 assert.equal(psiHuntChance(2,1),0);assert.equal(psiHuntChance(3,1),.35);assert.equal(psiHuntChance(4,1),.6);assert.equal(psiHuntChance(3,.3),.35*.3);assert.equal(psiHuntChance(4,0),0);
 const narn=flightWorld({year:2259,systemId:'narn'});setHeat(narn.pilot,90,2259);
 for(let i=0;i<5;i++)advancePsiPursuit(narn.world,60,moveAlertTraffic,zero);
 assert.equal(psiShips(narn.world).length,0,'Narn space: presence 0, so no hunters');
 // The injected random is honoured and drives the draw: a high roll means no launch.
 const high=flightWorld({year:2259});setHeat(high.pilot,70,2259);
 for(let i=0;i<5;i++)advancePsiPursuit(high.world,60,moveAlertTraffic,()=>.99);
 assert.equal(psiShips(high.world).length,0);
 // Only one psi wing at a time, and nothing for a pilot who is docked.
 const docked=flightWorld({year:2259});setHeat(docked.pilot,70,2259);docked.pilot.docked=true;
 for(let i=0;i<5;i++)advancePsiPursuit(docked.world,60,moveAlertTraffic,zero);assert.equal(psiShips(docked.world).length,0);
});

test('hunters target the highest-heat pilot present, and retarget when the order changes; a bystander is not hunted',()=>{
 const {world,pilots}=flightWorld({year:2259,names:['a','b','c']});
 const [a,b,c]=pilots;setHeat(a,65,2259);setHeat(b,78,2259);setHeat(c,0,2259);
 assert.equal(highestHeatPilot([a,b,c]),b);assert.equal(highestHeatPilot([c]),null,'tier 0 is never a target');
 setHeat(a,78,2259);assert.equal(highestHeatPilot([a,b,c]),a,'a tie breaks by seat key');setHeat(a,65,2259);
 for(let i=0;i<3;i++)advancePsiPursuit(world,20,moveAlertTraffic,zero);
 const wing=psiShips(world);assert.ok(wing.length>=2);
 assert.ok(wing.every(s=>s.bountyTargetKey==='seat-b'&&s.aggressor==='b'),'the highest-heat pilot is the target');
 advanceBountyHunters(world,.05,moveAlertTraffic);
 assert.ok(wing.every(s=>s.bountyTargetKey==='seat-b'));
 setHeat(a,90,2259);
 advanceBountyHunters(world,.05,moveAlertTraffic);
 assert.ok(wing.every(s=>s.bountyTargetKey==='seat-a'&&s.bountyTargetId==='a'),'retargets when another pilot is hotter');
 assert.ok(wing.every(s=>s.bountyTargetKey!=='seat-c'));
 // When nobody is at tier 3 any more the wing breaks off.
 setHeat(a,10,2259);setHeat(b,10,2259);
 advanceBountyHunters(world,.05,moveAlertTraffic);
 assert.ok(wing.every(s=>s.withdrawal==='approach'));
});

// ---------- safe harbours ----------
test('safe harbours: tier 3 and 4 pilots can always dock at New Harbor and Mokafa, and at Babylon 5 after the secession flag',()=>{
 for(const heat of [60,75,80,100]){
  const a=acct(heat);
  for(const year of [2258,2259,2260,2261,2262]){
   assert.equal(psiDockingDenied(a,E(year,'new_harbor')).denied,false,'New Harbor '+heat+' '+year);
   assert.equal(psiDockingDenied(a,E(year,'copper_exchange')).denied,false,'Mokafa '+heat+' '+year);
   assert.equal(psiDockingDenied(a,E(year,'epsilon',{'canon.b5Secession':true})).denied,false,'B5 after secession '+heat+' '+year);
   assert.equal(psiDockingDenied(a,E(year,'proxima')).denied,true,'Earth-held port '+heat+' '+year);
  }
  assert.equal(psiDockingDenied(a,E(2258,'epsilon')).denied,true,'B5 is Earth-held until the secession');
  assert.equal(psiDockingDenied(a,E(2258,'narn')).denied,false,'a non-Earth port is not Earth-held');
 }
 assert.deepEqual(safeHarbourList({}),['New Harbor','Mokafa']);assert.deepEqual(safeHarbourList({'canon.b5Secession':true}),['Babylon 5','New Harbor','Mokafa']);
 assert.ok(psiSafeHarbour('new_harbor')&&psiSafeHarbour('copper_exchange')&&!psiSafeHarbour('epsilon')&&psiSafeHarbour('epsilon',{'canon.b5Secession':true})&&!psiSafeHarbour('proxima'));
 // Tier 2 or lower is never denied anywhere.
 for(const heat of [0,25,45,59.9])assert.equal(psiDockingDenied(acct(heat),E(2259,'proxima')).denied,false);
 // End to end through the dock itself: refused at Babylon 5 before the secession, allowed at New Harbor, with a notice naming the harbours.
 const dockAt=(systemId,heat,flags={})=>{
  const s=flightWorld({systemId,flags});setHeat(s.pilot,heat);
  const site=s.world.sites.find(x=>x.kind==='port'&&!x.surface);
  Object.assign(s.pilot,{x:site.x,y:site.y,z:site.z,speed:0});s.pilot.interactPending=true;
  tick(s.world,.05);return s.pilot;
 };
 const refused=dockAt('epsilon',70);
 assert.equal(refused.docked,false,'denied at Earth-held Babylon 5');assert.match(refused.account.lawNotice,/Safe harbours remain: New Harbor, Mokafa\. Babylon 5 opens to you after its secession\./);
 assert.match(refused.account.lawNotice,/fine of \d+ cr clears the denial/);
 assert.equal(dockAt('epsilon',70,{'canon.b5Secession':true}).docked,true,'B5 after secession');
 assert.equal(dockAt('new_harbor',90).docked,true,'New Harbor, even at tier 4');
 assert.equal(dockAt('copper_exchange',90).docked,true,'Mokafa, even at tier 4');
 assert.equal(dockAt('epsilon',45).docked,true,'tier 2 docks at Babylon 5');
 assert.match(dockAt('epsilon',90).account.lawNotice,/Safe harbours remain/);
 assert.doesNotMatch(dockAt('epsilon',90).account.lawNotice,/fine of/,'tier 4 offers no fine');
});

// ---------- cooling ----------
test('bribes: tiers 1 to 3 only, cost scales with tier, -10 to -25 heat, three coolings a year, never at tier 4 or tier 0',()=>{
 assert.deepEqual(bribeTerms,{1:{cost:150,cool:10},2:{cost:400,cool:15},3:{cost:900,cool:25}});
 for(const [heat,cost,cool] of [[25,150,10],[45,400,15],[65,900,25]]){
  const a=acct(heat,2259);const r=psiBribe(a,{pilotKey:'k',year:2259,flags:{},systemId:'proxima'});
  assert.equal(r.ok,true);assert.equal(r.cost,cost);assert.equal(r.cooled,cool);assert.equal(a.credits,5000-cost);assert.equal(psiHeatOf(a),heat-cool);
 }
 assert.equal(psiBribe(acct(80),{pilotKey:'k',year:2259}).ok,false);assert.match(psiBribe(acct(95),{pilotKey:'k',year:2259}).reason,/beyond bribes/);
 const t4=acct(85,2259);psiBribe(t4,{pilotKey:'k',year:2259});assert.equal(psiHeatOf(t4),85);assert.equal(t4.credits,5000,'nothing is taken at tier 4');
 assert.equal(psiBribe(acct(10),{pilotKey:'k',year:2259}).ok,false,'tier 0: nobody is watching');
 const poor=acct(45,2259);poor.credits=100;assert.match(psiBribe(poor,{pilotKey:'k',year:2259}).reason,/400 cr/);assert.equal(poor.credits,100);
 // Three per chapter year, then the liaison refuses; a new year resets.
 const a=acct(99);a.consequences.psi.heat=75;a.consequences.psi.tierSeen=3;
 const year=2260,outcomes=[];for(let i=0;i<4;i++)outcomes.push(psiBribe(a,{pilotKey:'k',year}).ok);
 assert.deepEqual(outcomes,[true,true,true,false]);
 psiRecord(a).heat=50;assert.match(psiBribe(a,{pilotKey:'k',year}).reason,/another approach this year/);
 assert.equal(psiBribe(a,{pilotKey:'k',year:2261,systemId:'new_harbor'}).ok,true,'a new year allows another approach');
 // Hiding cannot be bought off a bribe either way: a bribe never raises heat.
 assert.ok(psiHeatOf(a)>=0);
});

test('bribes: a seeded 30 percent chance of recording a debt flag for P7, the same every time for the same record',()=>{
 let debts=0;const runs=1000;
 for(let i=0;i<runs;i++){const a=acct(45);const r=psiBribe(a,{pilotKey:'pilot-'+i,year:2259});if(r.debt){debts++;assert.equal(a.consequences.psi.bribeDebt,true);}else assert.equal(a.consequences.psi.bribeDebt,undefined);}
 assert.ok(debts>250&&debts<350,'about 30%: '+debts);
 const once=pilotKey=>{const a=acct(45);return psiBribe(a,{pilotKey,year:2259}).debt;};
 for(const key of ['alpha','beta','gamma','delta'])assert.equal(once(key),once(key),'deterministic for '+key);
 const sticky=acct(45);sticky.consequences.psi.bribeDebt=true;psiBribe(sticky,{pilotKey:'z',year:2259});assert.equal(sticky.consequences.psi.bribeDebt,true,'a recorded debt is never erased by a later clean bribe');
 assert.deepEqual(validatePsiRecord(sticky.consequences.psi),[]);
});

test('favours: spend trust with the original liaison contact; need trust 10, cool 10 to 20, never at tier 4',()=>{
 const a=acct(45,2259);
 assert.equal(psiFavour(a,{year:2259}).ok,false);assert.match(psiFavour(a,{year:2259}).reason,/does not trust you/);
 applyContactChanges(a,[{contactId:psiLiaisonContactId,trust:20,year:2259}],{runId:'r'});
 const r=psiFavour(a,{year:2259});assert.equal(r.ok,true);assert.equal(r.cooled,11,'10 + floor((20-10)/6)');assert.equal(psiHeatOf(a),34);
 assert.equal(peekAccountConsequences(a).contacts[psiLiaisonContactId].trust,10,'the favour costs 10 trust');
 const rich=acct(65,2259);applyContactChanges(rich,[{contactId:psiLiaisonContactId,trust:100,year:2259}],{runId:'r'});
 assert.equal(psiFavour(rich,{year:2259}).cooled,20,'capped at 20');
 const elite=acct(85,2259);applyContactChanges(elite,[{contactId:psiLiaisonContactId,trust:100,year:2259}],{runId:'r'});assert.equal(psiFavour(elite,{year:2259}).ok,false);assert.equal(psiHeatOf(elite),85);
 assert.equal(psiFavour(acct(5),{year:2259}).ok,false);
});

test('hiding: docking at a sanctuary berth or leaving Earth-held space freezes routine gain for the year; deliberate acts and authored effects still count',()=>{
 const a=acct(30,2259);
 assert.equal(updatePsiHiding(a,{systemId:'proxima',docked:false,year:2259}),false,'Earth space: not hiding');assert.equal(readPsi(a).hiding,null);
 assert.equal(updatePsiHiding(a,{systemId:'new_harbor',docked:true,year:2259}),true);
 assert.deepEqual(readPsi(a).hiding,{systemId:'new_harbor',untilYear:2259});assert.equal(hidingActive(readPsi(a),2259),true);assert.equal(hidingActive(readPsi(a),2260),false);
 assert.equal(addPsiHeat(a,{key:'carry',label:'Carrying flagged telepaths or cargo',amount:10},E(2259,'proxima')).frozen,true);assert.equal(psiHeatOf(a),30);
 assert.equal(settlePsiMission(Object.assign(a,{missionStanding:{earth:-50}}),[],E(2259,'proxima')).heat,29,'the standing source is frozen too, so only the quiet decay applies');
 assert.ok(addPsiHeat(a,{key:'authored',label:'A story beat',amount:5,authored:true},E(2259,'proxima')).applied>0,'authored effects are not frozen');
 // A deliberate act breaks hiding.
 const b=acct(30,2259);updatePsiHiding(b,{systemId:'copper_exchange',docked:true,year:2259});
 assert.ok(recordPsiAssault(b,{encounterId:'e',shipId:'s1',systemId:'proxima',year:2259,flags:{}}).applied>0);assert.equal(readPsi(b).hiding,null);
 // Leaving Earth-held space sets it; returning ends it.
 const c=acct(30);assert.equal(updatePsiHiding(c,{systemId:'narn',docked:false,year:2259}),true);
 assert.equal(updatePsiHiding(c,{systemId:'narn',docked:false,year:2259}),false,'idempotent');
 assert.equal(updatePsiHiding(c,{systemId:'proxima',docked:false,year:2259}),true);assert.equal(readPsi(c).hiding,null);
 // Heat 0 never hides; a new chapter year ends it.
 assert.equal(updatePsiHiding(acct(0),{systemId:'narn',docked:false,year:2259}),false);
 const d=acct(30);updatePsiHiding(d,{systemId:'narn',docked:false,year:2259});syncPsiYear(d,E(2260,'narn'));assert.equal(readPsi(d).hiding,null);
 // In flight the driver keeps it current.
 const {world,pilot}=flightWorld({systemId:'narn',year:2259});setHeat(pilot,30,2259);advancePsiPursuit(world,1,moveAlertTraffic,zero);
 assert.equal(readPsi(pilot.account).hiding.systemId,'narn');
});

// ---------- flight sources ----------
test('assaulting Psi Corps ships: +8 raw each, once per ship, capped per encounter; presence and year apply',()=>{
 const a=acct();
 const hit=(shipId,year=2258,systemId='proxima',encounterId='enc-1')=>recordPsiAssault(a,{encounterId,shipId,systemId,year,flags:{}});
 assert.equal(hit('s1').applied,8);assert.equal(hit('s1').repeat,true,'the same ship is counted once');
 assert.equal(hit('s2').applied,8);assert.equal(hit('s3').applied,8);
 assert.equal(hit('s4').capped,true,'24 raw is the cap for one encounter');assert.equal(psiHeatOf(a),24);
 assert.equal(hit('s5',2258,'proxima','enc-2').applied,8,'a new encounter has its own cap');
 const late=acct();assert.equal(recordPsiAssault(late,{encounterId:'e',shipId:'s',systemId:'proxima',year:2259,flags:{}}).applied,12,'2259 multiplier');
 assert.equal(recordPsiAssault(acct(),{encounterId:'e',shipId:'s',systemId:'narn',year:2259,flags:{}}).applied,0,'no presence, no heat');
 assert.deepEqual(sources(a),['Attacking Psi Corps ships']);
 // Wired into reactToAttack: a hit on a Psi Corps ship raises the attacker's heat.
 const {world,pilot}=flightWorld({year:2259});setHeat(pilot,0,2259);
 const [ship]=launchPsiWing(world,pilot,zero,{kind:'wing'});
 reactToAttack(world,ship,pilot);assert.equal(psiHeatOf(pilot.account),9.6,'8 x presence 0.8 (B5) x 1.5');
 reactToAttack(world,ship,pilot);assert.equal(psiHeatOf(pilot.account),9.6,'repeat hits on the same ship add nothing');
});

test('carrying flagged telepaths or cargo: +1 raw per minute of flight, capped at 10 per mission run',()=>{
 const a=acct();let total=0;
 for(let i=0;i<30;i++)total+=accruePsiCarry(a,{runId:'r1',dt:60,systemId:'proxima',year:2258,flags:{}}).applied;
 assert.equal(total,10,'capped at 10 raw for the run');assert.equal(psiHeatOf(a),10);
 accruePsiCarry(a,{runId:'r2',dt:60,systemId:'proxima',year:2258,flags:{}});assert.equal(psiHeatOf(a),11,'a new run has its own cap');
 const b=acct();accruePsiCarry(b,{runId:'r1',dt:59,systemId:'proxima',year:2258,flags:{}});assert.equal(psiHeatOf(b),0);accruePsiCarry(b,{runId:'r1',dt:1,systemId:'proxima',year:2258,flags:{}});assert.equal(psiHeatOf(b),1);
 // The tick accrues it for a pilot carrying a registered telepath lot in flight, and not for an ordinary lot.
 const {world,pilot,state}=flightWorld({year:2258,systemId:'proxima'});
 state.runs.push({id:'run-t',definitionId:'ch5-tragedy',stage:'active'},{id:'run-o',definitionId:'some-other',stage:'active'});
 pilot.account.missionCargo={id:'c',runId:'run-o',contraband:true};
 for(let i=0;i<5;i++)advancePsiPursuit(world,60,moveAlertTraffic,zero);assert.equal(pilot.account.consequences,undefined,'an ordinary lot raises nothing and creates no record');
 pilot.account.missionCargo={id:'c',runId:'run-t',contraband:true};
 for(let i=0;i<5;i++)advancePsiPursuit(world,60,moveAlertTraffic,zero);
 assert.equal(psiHeatOf(pilot.account),5);assert.deepEqual(sources(pilot.account),['Carrying flagged telepaths or cargo']);
 assert.deepEqual(flaggedMissionIds,['ch5-tragedy'],'telepath-home was merged into 5.1 A Tragedy of Telepaths, which now stands for the telepath cargo lot');
 assert.deepEqual(flaggedMissionIds.filter(id=>!missionDefinitions.some(m=>m.id===id)),[],'every registered id is a real mission');
});

// ---------- co-op ----------
test('co-op: a harboring wingmate takes 25 percent of the source, capped so they never pass tier 2; a wingmate never loses docking to another pilot\'s heat',()=>{
 const {world,pilots}=flightWorld({year:2258,names:['a','b','c'],systemId:'proxima'});
 const [a,b,c]=pilots;Object.assign(c,{x:b.x+9000});
 setHeat(a,0);setHeat(b,0);
 const [ship]=launchPsiWing(world,a,zero,{kind:'wing'});
 const result=notePsiAssault(world,ship,a);
 assert.equal(psiHeatOf(a.account),8);assert.equal(psiHeatOf(b.account),2,'25% of the 8 raw source, with presence and year applied');
 assert.equal(c.account.consequences,undefined,'a pilot far from the action is untouched');
 assert.deepEqual(sources(b.account),['Flying with a wanted pilot']);
 // The cap: splash never lifts a bystander past heat 59 (tier 2), however hot the source.
 setHeat(b,58);splashPsiHeat(b.account,30,E(2258,'proxima'));assert.equal(psiHeatOf(b.account),59);assert.equal(psiTierOf(b.account),2);
 splashPsiHeat(b.account,30,E(2258,'proxima'));assert.equal(psiHeatOf(b.account),59,'still capped');
 setHeat(b,70);splashPsiHeat(b.account,30,E(2258,'proxima'));assert.equal(psiHeatOf(b.account),70,'splash never lowers or raises someone already past the cap');
 // A wingmate who fires first is a source in their own right: full amount, not splash.
 setHeat(b,0);setHeat(a,0);world.raiders=[];
 const [ship2]=launchPsiWing(world,a,zero,{kind:'wing'});
 reactToAttack(world,ship2,b);assert.equal(psiHeatOf(b.account),8,'b fired first and takes the full source');
 // The target is the pilot with the highest heat; the bystander at lower heat is not hunted.
 setHeat(a,75);setHeat(b,30);assert.equal(highestHeatPilot([a,b]),a);
 // Docking is personal: a at tier 3 is refused at an Earth-held port, b (heat 30 or even 59) is not.
 setHeat(b,59);
 const dock=pilot=>{Object.assign(pilot,{docked:false});const site=world.sites.find(x=>x.kind==='port'&&!x.surface);Object.assign(pilot,{x:site.x,y:site.y,z:site.z,speed:0});pilot.interactPending=true;return pilot;};
 assert.equal(psiDockDenied(world,a),true);assert.equal(psiDockDenied(world,b),false,'a wingmate is never denied for another pilot\'s heat');
 assert.equal(psiDockDenied(world,c),false);
 dock(b);tick(world,.05);assert.equal(b.docked,true,'the wingmate docks at the Earth-held port');
 dock(a);tick(world,.05);assert.equal(a.docked,false,'the hot pilot is refused');
});

test('co-op: only the hot pilot carries the denial and the fee; the replication view differs per pilot',()=>{
 const a=acct(70),b=acct(45);
 const view=(account,systemId='proxima')=>psiView(account,{systemId,portId:'proxima-port',docked:true,year:2259,flags:{},portIds:['proxima-port']});
 assert.ok(view(a).denial&&!view(b).denial);assert.equal(view(a).fee.multiplier,1.25);assert.equal(view(b).fee.multiplier,1.25);
 assert.equal(view(acct(10)).fee,null);
});

// ---------- settlement and rollback ----------
test('v1 settlement: staged psiHeat rows apply once at the terminal to the actor only (crew scope to everyone), failure outcomes too',()=>{
 const d=definition({id:'v1',effects:[heatEffect(20,'Hid a courier'),heatEffect(6,'Shared risk','crew')]});
 d.nodes.a.choices.push({id:'bail',label:'Bail',consequence:'Walk.',next:'failure',effects:[heatEffect(4,'Walked away')]});
 const {region,pilots,state}=setup([d],{names:['p','q'],year:2259});const [p,q]=pilots;
 assert.equal(missionOrder(region,p,{action:'accept',missionId:'v1'},[d]),true,state.notice);
 const run=state.runs.at(-1);assert.equal(missionOrder(region,q,{action:'join',runId:run.id},[d]),true,state.notice);
 assert.equal(p.account.consequences,undefined,'nothing applies before the terminal');
 assert.equal(missionOrder(region,p,{action:'choose',runId:run.id,choiceId:'go'},[d]),true,state.notice);
 assert.equal(run.stage,'success');
 assert.equal(psiHeatOf(p.account),31.2,'actor: both rows, B5 presence 0.8 in 2259, x1.5');
 assert.equal(psiHeatOf(q.account),7.2,'the wingmate takes only the crew-scope row');
 assert.deepEqual(sources(p.account).sort(),['Hid a courier','Shared risk']);
 advanceMissionSystem(region,1,[d]);advanceMissionSystem(region,1,[d]);assert.equal(psiHeatOf(p.account),31.2,'settled once only');
 const f=setup([d],{year:2259});missionOrder(f.region,f.pilot,{action:'accept',missionId:'v1'},[d]);
 missionOrder(f.region,f.pilot,{action:'choose',runId:f.state.runs.at(-1).id,choiceId:'bail'},[d]);
 assert.equal(f.state.runs.at(-1).stage,'failure');assert.equal(psiHeatOf(f.pilot.account),4.8,'failure outcomes settle too');
});

test('a service mission (negative psiHeat) cools the file, even at tier 4; a settled mission with no source also decays by 1',()=>{
 const d=definition({id:'svc',effects:[heatEffect(-25,'Corps service run')]});
 const {region,pilot,state}=setup([d]);setHeat(pilot,85);
 missionOrder(region,pilot,{action:'accept',missionId:'svc'},[d]);missionOrder(region,pilot,{action:'choose',runId:state.runs.at(-1).id,choiceId:'go'},[d]);
 assert.equal(psiHeatOf(pilot.account),60,'authored resolution: 85 - 25, no passive decay on top at tier 4 entry');
 assert.equal(psiRecord(pilot.account).cooled.year,2258);
 const e=definition({id:'plain',effects:[]});
 const s2=setup([e]);setHeat(s2.pilot,30);
 missionOrder(s2.region,s2.pilot,{action:'accept',missionId:'plain'},[e]);missionOrder(s2.region,s2.pilot,{action:'choose',runId:s2.state.runs.at(-1).id,choiceId:'go'},[e]);
 assert.equal(psiHeatOf(s2.pilot.account),29,'one settled mission, no source: -1');
});

test('v2 settlement: workers settle their own rows once, bystanders settle nothing, and collecting twice changes nothing',()=>{
 const d=v2(definition({id:'v2',effects:[heatEffect(10,'Ran the blockade')]}));
 const {region,pilots,state}=setup([d],{names:['p','q','r'],year:2258});const [p,q,r]=pilots;
 assert.equal(missionOrder(region,p,{action:'accept',missionId:'v2',offerRevision:state.worldRevision},[d]),true,state.notice);
 const run=state.runs.at(-1);
 assert.equal(missionOrder(region,q,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},[d]),true,state.notice);
 assert.equal(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},[d]),true,state.notice);
 assert.equal(run.stage,'success');
 assert.equal(psiHeatOf(p.account),10);
 assert.equal(q.account.consequences,undefined,'an enrolled worker had no row and no record');assert.equal(r.account.consequences,undefined,'a bystander');
 assert.deepEqual(run.rewardV2.frozen.claims['seat-p'].workerData.consequences.map(c=>[c.kind,c.amount]),[['psiHeat',10]]);
 for(const x of [p,q])advanceMissionSystem(region,1,[d]);assert.equal(psiHeatOf(p.account),10);
});

test('rollback: a failed choice stages nothing, and a thrown transaction restores heat, sources and hiding',()=>{
 const d=definition({id:'rb',effects:[heatEffect(12,'Doomed'),{type:'credits',amount:-9999,scope:'actor',timing:'immediate'}]});
 const {region,pilot,state}=setup([d]);
 assert.equal(missionOrder(region,pilot,{action:'accept',missionId:'rb'},[d]),true);
 const run=state.runs.at(-1);
 assert.equal(missionOrder(region,pilot,{action:'choose',runId:run.id,choiceId:'go'},[d]),false);
 assert.equal(run.stage,'active');assert.equal(region.missionGraph.runs.at(-1).members[0].consequences,undefined,'the staged row rolled back');
 assert.equal(pilot.account.consequences,undefined);
 setHeat(pilot,30);pilot.account.consequences.psi.sources={Prior:5};
 const before=structuredClone(pilot.account.consequences);
 assert.throws(()=>missionTransaction(region,()=>{
  addPsiHeat(pilot.account,{key:'t',label:'Doomed source',amount:40},E());updatePsiHiding(pilot.account,{systemId:'narn',docked:false,year:2258});
  settlePsiMission(pilot.account,[{kind:'psiHeat',amount:10,reason:'Doomed'}],E());throw Error('later failure');
 }),/later failure/);
 assert.deepEqual(pilot.account.consequences,before);
 // A failed hail deal rolls back credits and heat when the checkpoint save fails.
 const flight=flightWorld({year:2259});setHeat(flight.pilot,45,2259);advancePsiPursuit(flight.world,1,moveAlertTraffic,zero);
 const [cop]=psiShips(flight.world);flight.pilot.account.credits=1000;const snap=structuredClone(flight.pilot.account.consequences);
 const failed=psiDealOrder(flight.world,flight.pilot,{action:'psi-deal',kind:'traffic',id:cop.id,deal:'credits'},()=>{throw Error('disk full');});
 assert.match(failed.line,/could not be recorded/);assert.equal(flight.pilot.account.credits,1000);assert.deepEqual(flight.pilot.account.consequences,snap);assert.equal(cop.withdrawal,undefined);
});

test('old accounts and non-mission worlds are untouched: no record is created and no hook fires',()=>{
 const old=acct();delete old.consequences;
 assert.deepEqual(readPsi(old),{heat:0,tierSeen:0,cooled:{year:0,count:0},hiding:null});
 assert.equal(psiDockingDenied(old,E(2259,'proxima')).denied,false);assert.equal(psiFeeMultiplier(old,E(2259,'proxima')),1);
 assert.equal(syncPsiYear(old,E(2260)),0);assert.equal(updatePsiHiding(old,{systemId:'narn',year:2260}),false);assert.equal(old.consequences,undefined);
 assert.equal(psiView(old,{}).tier,0);assert.equal(old.consequences,undefined,'reading the view creates nothing');
 // A bare world with no mission graph: the tick does nothing, docking is never denied.
 const world={systemId:'epsilon',pilots:new Map(),raiders:[],sites:[]};
 assert.doesNotThrow(()=>advancePsiPursuit(world,1,moveAlertTraffic,zero));
 assert.equal(psiDockDenied(world,{account:acct(90)}),false);
 // Tier-1 wording check on the stored record: validating an old partial record fills defaults.
 const partial={consequences:{version:1,contacts:{},access:{}}};
 psiRecord(partial);assert.deepEqual(validatePsiRecord(partial.consequences.psi),[]);
});
test('the original Corps principal and wing stay (the old no-canon-names rule was removed in E12)',()=>{
 assert.equal(psiPrincipal.name,'Psi Cop Halden Veyre');assert.equal(psiPrincipal.wing,'Black Vigil Wing');
});
