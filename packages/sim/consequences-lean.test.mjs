// Faction consequences, lean reads (E10, 2026-11-27): lean is read from the canon envelope by year only. Missions no longer write it.
// Covers the dark-contact weight, hail variants and the 2261 Vorlon warning, and that every removed effect type is rejected.
import test from 'node:test';
import assert from 'node:assert/strict';
import {effectiveLean,envelopeYears,darkBase,leanBandEdges,envelope} from './consequences.mjs';
import {darkContactWeight,darkContactWindow,darkContactKind,darkChancePerWeight,helpfulnessChances,hailVariant,hailVariantFor,vorlonEscalationHail} from './consequence-lean.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import * as consequenceLean from './consequence-lean.mjs';
import {testBrief} from './test-brief.mjs';

function definition(effect){
 return {id:'e10',version:1,brief:testBrief,kind:'arc',title:'E10',contact:{name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Premise.',stakes:'Stakes.',requirements:{},start:'a',rewards:{credits:10},
  nodes:{a:{title:'A',text:'Choose.',objective:{type:'choice'},choices:[{id:'c',label:'Choose',consequence:'Shifts.',next:'success',effects:[effect]}]}}};
}

test('E10: lean, influence, war, relief, debt, stock and outpost are no longer mission effect types',()=>{
 const removed=[{type:'lean',systemId:'gorash',patron:'shadow',amount:1},{type:'influence',systemId:'gorash',faction:'centauri',amount:1},{type:'war',systemId:'gorash',amount:1},
  {type:'relief',systemId:'narn',commodityId:'medical-supplies',amount:1},{type:'debt',patron:'shadow'},{type:'stock',systemId:'epsilon',outfitId:'x',available:true},{type:'outpost',systemId:'epsilon',siteId:'x',destroyed:false}];
 for(const effect of removed)assert.throws(()=>validateMissionDefinitions([definition(effect)]),/unknown effect/,effect.type);
 assert.doesNotThrow(()=>validateMissionDefinitions([definition({type:'flag',key:'e10',value:true})]));
 for(const key of ['influence','lean','debt','broker'])assert.throws(()=>validateMissionDefinitions([{...definition({type:'flag',key:'e10',value:true}),requirements:{[key]:{}}}]),/unsupported requirements fields/,key);
 for(const name of ['brokerApproach','brokerApproaches','patronArcLength','brokerLeanThreshold'])assert.equal(consequenceLean[name],undefined,name+' is replaced by pull');
});

test('dark-contact weight is darkBase * (1 + shadow/40), deterministic, at most one active, rumours at low lean',()=>{
 for(const year of envelopeYears)for(const systemId of ['gorash','epsilon','new_harbor','minbar']){
  const graph={year,flags:{}},shadow=effectiveLean(graph,systemId).shadow;
  assert.equal(darkContactWeight(graph,systemId),darkBase(year)*(1+shadow/40),systemId+' '+year);
 }
 assert.equal(darkContactWeight({year:2258,flags:{}},'narn')>0,true);
 assert.equal(darkContactWeight({year:2258,flags:{}},'zhadum'),0,'no row, no traffic to go missing');
 const graph={year:2260,flags:{}};
 const run=seed=>Array.from({length:200},(_,i)=>darkContactWindow(graph,'gorash',i,{seed}).spawn);
 assert.deepEqual(run('a'),run('a'));assert.notDeepEqual(run('a'),run('b'));
 assert.equal(darkContactWindow(graph,'gorash',3,{active:1,seed:'a'}).spawn,false);
 const win=darkContactWindow(graph,'gorash',3,{seed:'a'});
 assert.equal(win.chance,Math.min(.9,win.weight*darkChancePerWeight));assert.ok(win.roll>=0&&win.roll<1);
 const rate=(systemId,y)=>Array.from({length:4000},(_,i)=>darkContactWindow({year:y,flags:{}},systemId,i,{seed:'rate'}).spawn).filter(Boolean).length;
 assert.ok(rate('gorash',2260)>rate('narn',2260),'shadow-heavy gorash beats low-lean narn');
 assert.ok(rate('narn',2261)>rate('narn',2262),'darkBase by year: 2.0 against 0.5');
 assert.equal(darkContactKind({year:2258,flags:{}},'narn'),'rumor');assert.equal(darkContactKind({year:2260,flags:{}},'gorash'),'dark-contact');
});

test('helpfulness variants are seeded, bounded and never hostile; neutral share damps them; the canon envelope drives them by year',()=>{
 const graph={year:2260,flags:{}};
 const pick=id=>hailVariant(graph,'gorash',id);
 const kinds={};
 for(let i=0;i<3000;i++){
  const v=pick('ship-'+i);assert.deepEqual(v,pick('ship-'+i),'deterministic');
  const kind=v?.kind??'answer';kinds[kind]=(kinds[kind]??0)+1;
  if(v){assert.deepEqual(Object.keys(v).sort(),['kind','line']);assert.equal(typeof v.line,'string');assert.doesNotMatch(v.line,/attack|destroy|kill|fire|hostile|die/i);}
 }
 assert.ok(kinds.noReply>0&&kinds.guarded>0&&kinds.answer>kinds.noReply,JSON.stringify(kinds));
 assert.ok((kinds.scripted??0)<kinds.noReply/4,'gorash has almost no vorlon lean, so scripted politeness is rare');
 const hi=helpfulnessChances({shadow:60,vorlon:0}),lo=helpfulnessChances({shadow:6,vorlon:0});
 assert.ok(hi.noReply>lo.noReply&&hi.guarded>lo.guarded);
 const vor=helpfulnessChances({shadow:0,vorlon:40});assert.ok(vor.scripted>0&&vor.noReply===0);
 assert.ok(Math.abs(hi.noReply+hi.guarded+hi.scripted+hi.answer-1)<1e-9);
 assert.equal(helpfulnessChances({shadow:0,vorlon:0}).answer,1,'a fully neutral place always answers');
 const damped=helpfulnessChances({shadow:30,vorlon:0}).noReply,crowded=helpfulnessChances({shadow:30,vorlon:60}).noReply;
 assert.ok(damped<30/180,'neutral share damps the variant');assert.ok(crowded>damped,'less neutral share, less help');
 const vorlonKinds=new Set(Array.from({length:600},(_,i)=>hailVariant({year:2261,flags:{}},'new_harbor','s'+i)?.kind));
 assert.ok(vorlonKinds.has('scripted'));
 assert.equal(hailVariant(graph,'zhadum','x'),null);
 // The wired read follows the envelope: gorash 2260 (shadow 40) varies more replies than the same system in 2262 (lean has faded).
 const count=g=>Array.from({length:600},(_,i)=>hailVariantFor(g,'gorash','s'+i)).filter(Boolean).length;
 assert.ok(count(graph)>count({year:2262,flags:{}}));assert.ok(count(graph)>0);
 assert.equal(hailVariantFor(null,'gorash','s1'),null);
});

test('2261 Vorlon warning: only systems that held a strong Shadow lean in the 2260 envelope, words only',()=>{
 const strong2260=Object.keys({...envelope.systems,...envelope.regionOf}).filter(id=>effectiveLean({year:2260,flags:{}},id)?.shadow>=leanBandEdges.strong);
 assert.ok(strong2260.includes('gorash'),'the 2260 envelope has strong-Shadow systems: '+strong2260);
 const graph={year:2261,flags:{}},before=JSON.stringify(graph);
 const hits=[];
 for(let i=0;i<400;i++){const h=vorlonEscalationHail(graph,'gorash','ship-'+i);if(h)hits.push(h);assert.deepEqual(h,vorlonEscalationHail(graph,'gorash','ship-'+i));}
 assert.ok(hits.length>100&&hits.length<300,'about half of routine hails: '+hits.length);
 for(const h of hits){assert.deepEqual(Object.keys(h).sort(),['kind','line']);assert.equal(h.kind,'vorlonWarning');assert.match(h.line,/Vorlon/);}
 assert.equal(JSON.stringify(graph),before,'a pure read changes nothing');
 assert.equal(vorlonEscalationHail({year:2260,flags:{}},'gorash','ship-1'),null,'not outside 2261');
 assert.equal(vorlonEscalationHail(graph,'narn','ship-1'),null,'a system with no strong 2260 lean');
 assert.equal(vorlonEscalationHail(graph,'zhadum','ship-1'),null,'no model');
 assert.equal(Array.from({length:200},(_,i)=>vorlonEscalationHail({year:2262,flags:{}},'gorash','s'+i)).filter(Boolean).length,0);
});
