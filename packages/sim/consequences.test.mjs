import test from 'node:test';
import assert from 'node:assert/strict';
import launch40 from '../../content/systems/launch40.json' with {type:'json'};
import {
 envelope,contacts,accessRegistry,influenceFactions,envelopeYears,patrons,
 validateEnvelope,validateContacts,validateAccess,
 clampToEnvelope,clampWithReport,normaliseInfluence,envelopeRow,envelopeBaseline,
 effectiveInfluence,effectiveLean,warIntensity,darkBase,psiPresence,
 accountConsequences,peekAccountConsequences
} from './consequences.mjs';
import {globalResourceFootprint} from './mission-resources.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {createRegion} from './regional.mjs';

const clone=value=>structuredClone(value);
const sum=map=>Object.values(map).reduce((a,b)=>a+b,0);
const systemIds=launch40.systems.map(s=>s.id);
function mulberry32(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

test('shipped registries validate and every launch system resolves to a row, region default or exclusion',()=>{
 assert.doesNotThrow(()=>validateEnvelope(envelope,{systemIds}));
 assert.deepEqual(envelope.years,envelopeYears);
 assert.ok(envelope.excluded.markab,'markab is excluded, not modelled');
 assert.equal(envelopeRow('markab',2260,{}),null);
 assert.equal(effectiveInfluence({year:2260},'markab'),null);
 for(const id of ['epsilon','narn','gorash','ragesh','zagros','proxima','centauri_prime','minbar','brakir','sol','zhabar'])assert.ok(envelope.systems[id],id);
 assert.equal(contacts.contacts.length,44,'P2 starter registry plus the P6 Psi Corps liaison, the two P7 brokers, the four P8 arc contacts, the twelve P5 chapter 1, the eight chapter 2, the three chapter 3, the three chapter 4 the four chapter 5 contacts and the cook of the gossip cases: thirty-one original and thirteen canon contacts');
 assert.equal(accessRegistry.stations[0].zones.find(z=>z.default).id,'red');
});
test('low-confidence rows are flagged and every entry cites its source',()=>{
 assert.equal(envelope.systems.ragesh.rows[2260].confidence,'low');
 assert.equal(envelope.systems.brakir.rows[2260].confidence,'low');
 assert.equal(envelope.leanTable.minbari.confidence,'low');
 for(const entry of [...Object.values(envelope.systems),...Object.values(envelope.regions)])assert.ok(entry.cite);
});
test('broken envelope fixtures are rejected',()=>{
 const cases={
  'baseline not 100':e=>{e.systems.sol.rows[2259].baseline.earth=80;},
  'lo sum over 100':e=>{e.systems.sol.rows[2258].influence.earth=[95,100];e.systems.sol.rows[2258].influence.civilian=[10,15];e.systems.sol.rows[2258].baseline={...e.systems.sol.rows[2258].baseline,earth:95,civilian:5};},
  'hi sum under 100':e=>{const i=e.systems.sol.rows[2258].influence;for(const f of influenceFactions)i[f]=[0,Math.min(i[f][1],5)];},
  'missing year':e=>{delete e.systems.narn.rows[2261];},
  'shadow.lo + vorlon.lo over 100':e=>{e.leanTable.earth.years[2260]={shadow:[60,70],vorlon:[50,60]};},
  'unregistered milestone flag':e=>{e.systems.epsilon.milestones[0].when.flag='canon.madeUp';},
  'bad confidence':e=>{e.systems.ragesh.rows[2259].confidence='high';},
  'unknown region':e=>{e.regionOf.new_harbor='nowhere';},
  'unknown lean faction':e=>{e.systems.sol.rows[2258].leanFaction='nobody';},
  'war out of range':e=>{e.systems.sol.rows[2258].war=[0,4];},
  'missing cite':e=>{delete e.systems.sol.cite;},
  'uncovered system id':e=>{delete e.regionOf.new_harbor;}
 };
 for(const [name,mutate] of Object.entries(cases)){
  const broken=clone(envelope);mutate(broken);
  assert.throws(()=>validateEnvelope(broken,{systemIds}),/Invalid consequence envelope/,name);
 }
});
test('contacts and access validators reject broken fixtures',()=>{
 assert.throws(()=>validateContacts({version:1,contacts:[{id:'a',name:'A',kind:'original',home:{systemId:'epsilon',portId:'x'},availability:{fromYear:2262,toYear:2258}}]}),/availability/);
 assert.throws(()=>validateContacts({version:1,contacts:[{id:'ab',name:'A',kind:'weird'}]}),/kind/);
 const access=clone(accessRegistry);access.stations[0].zones[2].requires=['command'];
 assert.throws(()=>validateAccess(access),/cycle/);
 const access2=clone(accessRegistry);access2.stations[0].zones.forEach(z=>delete z.default);
 assert.throws(()=>validateAccess(access2),/default/);
});
test('region default fallback widens the matching core row and follows its milestones',()=>{
 const core=envelope.systems.narn.rows[2259].influence.narn,wide=envelopeRow('sigma_957',2259,{}).row.influence.narn;
 assert.deepEqual(wide,[Math.max(0,core[0]-15),Math.min(100,core[1]+15)]);
 const flags={'canon.narnSurrender':true};
 assert.equal(envelopeRow('sigma_957',2260,flags).milestone,'canon.narnSurrender');
 assert.equal(envelopeRow('sigma_957',2260,{}).milestone,null);
 const neutral=effectiveInfluence({year:2260},'new_harbor');
 assert.equal(sum(neutral),100);
});
test('clamp: baseline reads, milestone rows and year jumps',()=>{
 // Epsilon 2258: Earth band [40,80].
 const raw={earth:200,centauri:0,narn:0,minbari:0,drazi:0,civilian:0,ranger:0};
 const clamped=clampToEnvelope('influence','epsilon',2258,{},raw);
 assert.equal(clamped.earth,80);assert.equal(sum(clamped),100);
 assert.equal(clampWithReport('influence','epsilon',2258,{},raw).clipped,true);
 assert.equal(clampWithReport('influence','epsilon',2258,{},envelope.systems.epsilon.rows[2258].baseline).clipped,false);
 // Same stored raw, year jump to 2261 with the secession flag: Earth band collapses to [0,35].
 const jumped=clampToEnvelope('influence','epsilon',2261,{'canon.b5Secession':true},raw);
 assert.ok(jumped.earth<=35);assert.equal(sum(jumped),100);
 assert.ok(clampToEnvelope('influence','epsilon',2261,{},raw).earth>=40,'no flag: unflagged row still holds');
 // Milestone row only applies once its flag is set.
 assert.equal(envelopeRow('epsilon',2260,{}).milestone,null);
 assert.equal(envelopeRow('epsilon',2260,{'canon.b5Secession':true}).milestone,'canon.b5Secession');
 // Narn: later flag (alliance) overrides earlier (surrender) in 2261.
 const surrender={'canon.narnSurrender':true},alliance={'canon.narnSurrender':true,'canon.allianceFounded':true};
 assert.deepEqual(envelopeRow('narn',2261,surrender).row.influence.narn,[5,35]);
 assert.deepEqual(envelopeRow('narn',2261,alliance).row.influence.narn,[10,60]);
 // Lean and war.
 assert.deepEqual(clampToEnvelope('lean','centauri_prime',2260,{},{shadow:99,vorlon:99}),{shadow:55,vorlon:5});
 assert.equal(clampToEnvelope('war','markab',2260,{},3),null);
 assert.equal(clampToEnvelope('war','minbar',2260,{},3),0);
 assert.equal(clampToEnvelope('war','minbar',2261,{},3),2);
 assert.equal(clampToEnvelope('war','gorash',2259,{'canon.gorashShadowStrike':true},0),3);
 // Year outside coverage uses the nearest covered year.
 assert.deepEqual(envelopeRow('sol',2300,{}).row,envelope.systems.sol.rows[2262]);
});
test('normalisation is deterministic, sums to 100 and breaks ties by fixed faction order',()=>{
 const bands=envelope.systems.epsilon.rows[2259].influence,baseline=envelope.systems.epsilon.rows[2259].baseline;
 const raw={earth:70,centauri:0,narn:0,minbari:0,drazi:0,civilian:0,ranger:0};
 const a=normaliseInfluence(raw,bands,baseline),b=normaliseInfluence(clone(raw),clone(bands),clone(baseline));
 assert.deepEqual(a,b);assert.equal(sum(a),100);
 for(const f of influenceFactions){assert.ok(a[f]>=bands[f][0]&&a[f]<=bands[f][1],f);assert.ok(Number.isInteger(a[f]));}
 // Equal weights and a 1-unit residual: the earliest faction in fixed order takes it.
 const flat={earth:[0,100],centauri:[0,100],narn:[0,100],minbari:[0,100],drazi:[0,100],civilian:[0,100],ranger:[0,100]};
 const equal={earth:10,centauri:10,narn:10,minbari:10,drazi:10,civilian:10,ranger:10};
 const tie=normaliseInfluence({earth:15,centauri:15,narn:15,minbari:15,drazi:15,civilian:15,ranger:14},flat,equal);
 assert.equal(sum(tie),100);
 const odd=normaliseInfluence({earth:0,centauri:0,narn:0,minbari:0,drazi:0,civilian:0,ranger:0},flat,equal);
 assert.deepEqual(Object.values(odd),[15,15,14,14,14,14,14]);
});
test('property: reads across all systems, years and flag sets stay inside the envelope and sum to 100',()=>{
 const random=mulberry32(0xB5F00D);
 const flagList=envelope.flags,ids=systemIds.filter(id=>!envelope.excluded[id]);
 let checks=0;
 for(let n=0;n<4000;n++){
  const systemId=ids[Math.floor(random()*ids.length)],year=envelopeYears[Math.floor(random()*5)];
  const flags={};for(const f of flagList)if(random()<0.5)flags[f]=true;
  const graph={year,flags};
  const {row,year:y}=envelopeRow(systemId,year,flags);
  const inf=effectiveInfluence(graph,systemId);
  assert.equal(sum(inf),100,systemId+' '+year);
  for(const f of influenceFactions){assert.ok(Number.isInteger(inf[f]));assert.ok(inf[f]>=row.influence[f][0]&&inf[f]<=row.influence[f][1],systemId+' '+year+' '+f+'='+inf[f]);}
  const lean=effectiveLean(graph,systemId),table=envelope.leanTable[row.leanFaction].years[y],w=row.leanWiden??0;
  for(const p of patrons){assert.ok(lean[p]>=Math.max(0,table[p][0]-w)&&lean[p]<=Math.min(100,table[p][1]+w),systemId+' '+p);}
  assert.ok(lean.shadow+lean.vorlon<=100);
  const war=warIntensity(graph,systemId);
  assert.ok(war>=row.war[0]&&war<=row.war[1]);
  // Raw (unbounded) input also stays inside the envelope.
  const wild=clampToEnvelope('influence',systemId,year,flags,Object.fromEntries(influenceFactions.map(f=>[f,Math.floor(random()*1000)-500])));
  assert.equal(sum(wild),100);
  for(const f of influenceFactions)assert.ok(wild[f]>=row.influence[f][0]&&wild[f]<=row.influence[f][1]);
  checks++;
 }
 assert.equal(checks,4000);
});
test('property: every row of every entry can normalise any raw vector',()=>{
 const random=mulberry32(7);
 const entries=[...Object.values(envelope.systems),...Object.values(envelope.regions)];
 for(const entry of entries){
  const rows=[...Object.values(entry.rows),...(entry.milestones??[]).flatMap(m=>Object.values(m.rows))];
  for(const row of rows)for(let i=0;i<25;i++){
   const out=normaliseInfluence(Object.fromEntries(influenceFactions.map(f=>[f,Math.floor(random()*400)-150])),row.influence,row.baseline);
   assert.equal(sum(out),100);
   for(const f of influenceFactions)assert.ok(out[f]>=row.influence[f][0]&&out[f]<=row.influence[f][1]);
  }
 }
});
test('absent containers mean baseline and reads never mutate',()=>{
 const graph={year:2259,flags:{}};
 assert.deepEqual(effectiveInfluence(graph,'epsilon'),envelope.systems.epsilon.rows[2259].baseline);
 assert.deepEqual(effectiveLean(graph,'epsilon'),envelopeBaseline('lean','epsilon',2259));
 assert.equal(warIntensity(graph,'epsilon'),0);
 assert.equal(graph.consequences,undefined,'reads must not create containers');
 const account={credits:5};
 const peek=peekAccountConsequences(account);
 assert.equal(peek.psi.heat,0);assert.deepEqual(peek.access,{});assert.equal(peek.debts,undefined,'debts are gone');assert.equal(peek.leanSeen,undefined,'lean discovery is gone');
 assert.equal(account.consequences,undefined);
 const made=accountConsequences(account);
 assert.equal(account.consequences,made);assert.equal(accountConsequences(account),made,'idempotent');
 const partial={consequences:{version:1,contacts:{x:{}}}};
 assert.deepEqual(accountConsequences(partial).contacts,{x:{}});assert.deepEqual(partial.consequences.access,{});
 assert.equal(darkBase(2260),1.6);assert.equal(psiPresence('sol',2260),1);assert.equal(psiPresence('sol',2262),0.8);
 assert.equal(psiPresence('epsilon',2258),1);assert.equal(psiPresence('epsilon',2259),0.8);assert.equal(psiPresence('epsilon',2260),0.8);
 assert.equal(psiPresence('epsilon',2260,{'canon.b5Secession':true}),0.2);assert.equal(psiPresence('epsilon',2261),0.1);assert.equal(psiPresence('epsilon',2262),0.5);
 assert.equal(psiPresence('narn',2259),0);assert.equal(psiPresence('minbar',2259),0);assert.equal(psiPresence('brakir',2259),0.3);
 assert.equal(envelope.systems.epsilon.rows[2259].psiConfidence,'low');
});
test('initializeMissionSystem keeps no per-system consequence state (E10)',()=>{
 const region=createRegion();
 const state=initializeMissionSystem(region,[]);
 assert.equal(state.consequences,undefined);
 assert.equal(initializeMissionSystem(region,[]),state);
});
test('resource footprint reviews every mission effect type and rejects the removed and unknown ones',()=>{
 const def=effects=>({contact:{systemId:'epsilon',portId:'p'},nodes:{a:{objective:{systemId:'epsilon',portId:'p'},enter:effects}}});
 const out=globalResourceFootprint(def([{type:'flag',key:'k',value:true},{type:'price',systemId:'narn',commodityId:'medicine'},{type:'contact'},{type:'psiHeat'},{type:'access'}]));
 assert.deepEqual(out.writes,['flag:k','price:narn:medicine']);
 for(const type of ['teleport','influence','lean','war','relief','debt','stock','outpost'])assert.throws(()=>globalResourceFootprint(def([{type}])),new RegExp('Unreviewed mission effect '+type),type);
});
