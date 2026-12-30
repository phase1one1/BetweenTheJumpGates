import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {questGuideData as guide} from './quest-guide-data.mjs';
import {updatedCopy,sourceIdentity,paths} from '../../tools/reports/write-quest-guide.mjs';

test('guide source identity detects content changes requiring regeneration',async()=>{
 assert.deepEqual(guide.sourcePaths,paths,'Regenerate the guide after adding or removing a mission file');
 assert.equal(await sourceIdentity(guide.sourcePaths),guide.identity,'Regenerate and review the guide after mission content changes');
});
test('all current authored missions, requirements, objectives and branches have guide entries',()=>{
 assert.equal(guide.authored.length,missionDefinitions.length);assert.deepEqual(new Set(guide.authored.map(x=>x.id)),new Set(missionDefinitions.map(x=>x.id)));
 for(const m of missionDefinitions){const g=guide.authored.find(x=>x.id===m.id);assert.equal(g.version,m.version);assert.ok(g.contact&&g.system&&g.premise&&g.stakes&&g.requirements.length&&g.rewards.length,m.id);assert.equal(g.steps.length,Object.keys(m.nodes).length,m.id);assert.equal(g.start,m.nodes[m.start].title);for(const [index,n] of Object.values(m.nodes).entries()){const s=g.steps[index];assert.equal(s.title,n.title);assert.equal(s.choices.length,(n.choices||[]).length,m.id+': '+s.title);if(n.objective)assert.ok(s.objective,m.id+': '+s.title);for(const [i,c] of (n.choices||[]).entries()){assert.equal(s.choices[i].label,c.label);assert.equal(s.choices[i].consequence,updatedCopy(c.consequence));assert.ok(s.choices[i].next);}}for(const id of [...(m.requirements?.completed||[]),...(m.requirements?.resolved||[])])assert.ok(g.requirements.some(x=>x.includes(missionDefinitions.find(x=>x.id===id).title)),m.id+': '+id);}
});
test('generated guide documents each contract type',()=>{assert.equal(guide.generated.length,8,'six terminal variants, the operation and the defence of a settlement (the favour offer is a venue follow-up, not sampled; recovery is off the boards until tuned, 2026-11-28)');for(const m of guide.generated){assert.ok(m.steps.length&&m.rewards.length&&m.stakes);}});

test('guide source uses current mission and favour odds and preserves promised guarantees',async()=>{
 const {make}=await import('../../tools/reports/write-quest-guide.mjs');
 const {generateMissionContracts}=await import('../../packages/sim/mission-contracts.mjs');
 const guaranteed=missionDefinitions.find(mission=>mission.rewards?.odds?.Unique===100);
 const favour=generateMissionContracts('guide-odds',2258,0).find(mission=>mission.contract.favour);
 for(const story of missionDefinitions.filter(mission=>mission.rewards?.pool)){
  const line=make(story).rewards.find(text=>/One prize per/.test(text));assert.ok(line,story.id+' prints its list');
  const total=[...line.matchAll(/(\d+(?:\.\d+)?)%/g)].reduce((sum,[,share])=>sum+Number(share),0);assert.ok(Math.abs(total-100)<1.5,story.id+' odds add up to '+total);
 }
 assert.match(make(favour).rewards.join(' '),/Regular 55%, Rare 40%, Unique 5%/);
 assert.match(make(guaranteed).rewards.join(' '),/Regular 0%, Rare 0%, Unique 100%/);
 assert.doesNotMatch(make(guaranteed).rewards.join(' '),/Elite Unique/);
});

test('parallel objectives, commodity names and non-default eligibility render correctly',async()=>{
 const {objective,requirements}=await import('../../tools/reports/write-quest-guide.mjs');
 assert.match(objective({type:'supply',commodityId:'pressure-seals',quantity:3,systemId:'epsilon',portId:'station'}),/Pressure seals/);
 assert.match(objective({type:'all',objectives:[{type:'wait',seconds:1},{type:'wait',seconds:2},{type:'wait',seconds:3}]}),/every objective \(in any order\)/);
 assert.match(objective({type:'any',objectives:[{type:'wait',seconds:1},{type:'wait',seconds:2}]}),/at least one/);
 assert.deepEqual(requirements({requirements:{rank:1,standing:{faction:'narn',min:3}}}),['Requires combat rank Rookie or higher.','Requires narn relationship 3 or higher.']);
});
test('all automatic branches, survival guards and mechanical choice effects are mapped',()=>{
 for(const m of missionDefinitions){const g=guide.authored.find(x=>x.id===m.id);for(const [i,n] of Object.values(m.nodes).entries()){const s=g.steps[i];assert.equal(s.branches.length,(n.branches||[]).length+Number(Boolean(n.onDisabled)),m.id);assert.equal(Boolean(s.guard),Boolean(n.failWhen),m.id);assert.equal(s.enter.length,(n.enter||[]).length,m.id);for(const [j,c] of (n.choices||[]).entries())assert.equal(s.choices[j].effects.length,(c.effects||[]).length,m.id);}}
 // (The campaign-witness hearing mapping went with that mission; the 3.1 and 3.3 branch mappings below keep the same check on live content.)
 assert.match(guide.authored.find(x=>x.id==='ch3-severed-dreams').steps.find(x=>x.guard).guard,/destroyed/);// campaign-patients was folded into chapter 3
 const shadow=guide.authored.find(x=>x.id==='ch3-shadow-dancing');
 const recovery=shadow.steps.find(x=>x.title==='Recover the case');
 assert.match(shadow.steps.find(x=>x.title==='Cover Sorel').branches.find(x=>x.next===recovery.title).when,/disabled and can still be boarded/);
 assert.match(recovery.objective,/pilot who boards carries it/);
});
test('generated samples remain illustrative across seeds and years',async()=>{
 const {generateMissionContracts}=await import('../../packages/sim/mission-contracts.mjs');const {make}=await import('../../tools/reports/write-quest-guide.mjs');
 for(const seed of ['one','another','distant'])for(const year of [2258,2262])for(let epoch=0;epoch<4;epoch++)for(const m of generateMissionContracts(seed,year,epoch)){const g=make(m);assert.equal(g.title,m.title);assert.equal(g.steps.length,Object.keys(m.nodes).length);assert.ok(g.contact&&g.rewards.length);}
});
test('standalone review embeds assets and safely escapes data',async()=>{
 const html=await readFile('docs/reviews/quest-guide.html','utf8');assert.doesNotMatch(html,/\b(?:src|href)=["']\.\.\/\.\.\/apps\/client/);assert.match(html,/<style>/);assert.match(html,/function mountQuestGuide/);assert.match(html,/mountQuestGuide\(document/);
});

test('embedded data cannot terminate its script element',async()=>{
 const {safeJson}=await import('../../tools/reports/write-quest-guide.mjs');const raw={text:'</script><script>bad()</script>'};const escaped=safeJson(raw);assert.ok(!escaped.includes('<'));assert.deepEqual(JSON.parse(escaped),raw);
});

test('observation and escort guidance includes the controls and completion envelope',async()=>{
 const {objective}=await import('../../tools/reports/write-quest-guide.mjs');
 assert.match(objective({type:'scan',radius:350,duration:12,systemId:'valens_passage'}),/25 m\/s or slower.*starts by itself.*stops the scan/);
 assert.match(objective({type:'scan',radius:350,duration:12,maxSpeed:100,systemId:'epsilon'}),/100 m\/s or slower.*starts by itself.*stops the scan/);
 assert.match(objective({type:'escort',minSurvivors:1,systemId:'epsilon'}),/within 800 m.*fails/);
});
test('the guide knows only the twelve mission effect types left after E10',async()=>{
 const {effect}=await import('../../tools/reports/write-quest-guide.mjs');
 for(const type of ['stock','outpost','lean','influence','war','relief','debt'])assert.throws(()=>effect({type,systemId:'epsilon'}),/Unknown effect/,type);
 assert.match(effect({type:'price',systemId:'epsilon',commodityId:'machine-spares',multiplier:.9}),/./);
});

test('v2 guide exposes pinned success policies and avoids legacy participation claims',()=>{
 for(const m of missionDefinitions){const entry=guide.authored.find(x=>x.id===m.id);for(const node of Object.keys(m.completion.success)){const index=Object.keys(m.nodes).indexOf(node);assert.ok(entry.steps[index]?.delivery?.length,m.id+': '+node);}const copy=JSON.stringify(entry);assert.doesNotMatch(copy,/per enrolled pilot|per participating pilot|accepting or joining consents|issuing berth/i,m.id);}
 assert.ok(guide.authored.find(m=>m.id==='compact-vorlon').steps.some(s=>s.delivery.some(x=>/at completion/i.test(x))));// telepath-volunteer was retired in chapter 3
 assert.ok(guide.authored.find(m=>m.id==='side-foundry').steps.some(s=>s.delivery.some(x=>/Weather station Kilo/.test(x))),'the Kilo foundry order (side-foundry, P5 chapter 1) settles at Kilo');
});

test('guide maps authored speaker metadata without exposing extra fields',async()=>{
 const {make}=await import('../../tools/reports/write-quest-guide.mjs');
 const definition=structuredClone(missionDefinitions[0]);const node=definition.nodes[definition.start];
 node.speaker={name:'A <speaker>',role:'A role',channel:'local',private:'never render'};
 const step=make(definition).steps.find(row=>row.title===node.title);
 assert.deepEqual(step.speaker,{name:'A <speaker>',role:'A role',channel:'local'});
 delete node.speaker;assert.equal(make(definition).steps.find(row=>row.title===node.title).speaker,undefined);
});
