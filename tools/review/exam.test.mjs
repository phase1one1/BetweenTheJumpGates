import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from '../../packages/sim/mission-graph.mjs';
import {applyRules,recordsOf,trusts,weigh} from './ledger.mjs';
import ledger from './ledger.json' with {type:'json'};
import limits from './limits.json' with {type:'json'};
import {RULES} from './rules.mjs';
import {CLEAN,FAULTY} from './exam/cases.mjs';
import {hashOf,planted} from './exam/plant.mjs';
import {instructionIn} from '../playtest/instruction.mjs';
import {findingsIn,markClean,markFaulty} from './exam/run.mjs';

const strict={ledger:{leastJudged:6,leastPrecision:.75}},rows=(right,wrong,taste=0,more={})=>['right','wrong','taste'].flatMap((verdict,i)=>Array.from({length:[right,wrong,taste][i]},()=>({rule:'budgets',kind:'wait',mission:'m',step:'s',verdict,...more})));
const ok=findings=>trusts(recordsOf(findings),'budgets/wait',strict);

test('the record of a sort of finding: right among right and wrong, taste aside, mended ones gone',()=>{
  const {right,wrong,taste,judged,precision}=recordsOf([...rows(6,2,3),...rows(0,4,0,{gone:'mended'})]).get('budgets/wait');
  assert.deepEqual({right,wrong,taste,judged,precision},{right:6,wrong:2,taste:3,judged:8,precision:.75});
  assert.equal(recordsOf(rows(0,0,2)).get('budgets/wait').precision,null);assert.throws(()=>recordsOf(rows(1,0,0,{verdict:'Right'})),/verdict/);
});
test('it blocks only with enough findings judged and enough of them right',()=>{
  assert.equal(ok(rows(6,2)),true);assert.equal(ok(rows(5,0)),false,'too few');assert.equal(ok(rows(5,0,9)),false,'taste makes up no number');assert.equal(ok(rows(5,2)),false,'too often wrong');assert.equal(ok([]),false);
  assert.equal(trusts(recordsOf([]),'budgets/not flown',strict),true,'that nobody has looked needs no judge');
});
test('what is not trusted leaves the blocks and is a note, with its record',()=>{
  const rule={id:'budgets',title:'No long waits',chances:2,blocks:[{step:'a',kind:'wait',saw:'waited 50 s'},{step:'b',kind:'travel',saw:'flew 400 s'}],notes:['old']},out=weigh(rule,recordsOf(rows(6,0)),strict);
  assert.deepEqual(out.blocks.map(row=>row.step),['a']);assert.deepEqual(out.doubted.map(row=>row.step),['b']);
  assert.match(out.notes[0],/Not trusted yet \(travel: none judged\): flew 400 s/);assert.equal(out.notes[1],'old');assert.match(out.title,/wait: 6 of 6 right; travel: none judged, only notes/);
});
test('every finding of the rules names its sort, and the ledger knows only sorts that exist',()=>{
  const source=readFileSync(new URL('./rules.mjs',import.meta.url),'utf8');
  for(const row of ledger.findings){assert.ok(RULES.length&&source.includes(`'${row.kind}'`),row.rule+'/'+row.kind);assert.ok(row.why?.length>10&&row.by&&row.date,'a verdict has a reason, a judge and a day: '+row.mission+' '+row.step);}
  const mission=missionDefinitions.find(row=>row.id==='ch5-movements'),given={definition:mission,definitions:missionDefinitions,runs:[],log:[{nodes:Object.keys(mission.nodes).map(nodeId=>({nodeId,seconds:300}))}],limits,cardOf:()=>null};
  for(const rule of applyRules(given,[]))for(const row of [...rule.blocks,...rule.doubted])assert.ok(row.kind,rule.id+': '+row.saw);
});

const index=readFileSync(new URL('../../content/missions/index.mjs',import.meta.url),'utf8').replaceAll('\r\n','\n');
const listOf=(source,missions)=>Function('legacyMissionDefinitions','applyCoopPolicy',source.slice(source.indexOf('const soundMissions')).replace('export const missionDefinitions','const missionDefinitions')+'\nreturn missionDefinitions;')(missions,row=>row);
test('a fault goes into one mission of a copy, and into nothing else',()=>{
  const row={id:'x',mission:'b',plant(mission){mission.nodes.s.seconds=9;}},missions=[{id:'a',nodes:{s:{seconds:1}}},{id:'b',nodes:{s:{seconds:1}}}],made=listOf(planted(index,row),missions);
  assert.equal(made[0],missions[0]);assert.equal(made[1].nodes.s.seconds,9);assert.equal(missions[1].nodes.s.seconds,1);
  assert.throws(()=>listOf(planted(index,{...row,plant(mission){mission.nodes.s.seconds=1;}}),missions),/changes nothing/);
  assert.throws(()=>listOf(planted(index,{...row,mission:'c'}),missions),/no such mission/);
  assert.throws(()=>planted('nothing',row),/no longer made/);assert.notEqual(hashOf(row.plant),hashOf(()=>{}));
});
test('every case of the exam fits today’s missions',()=>{
  const ids=[...FAULTY,...CLEAN].map(row=>row.id);assert.equal(new Set(ids).size,ids.length);
  for(const row of [...FAULTY,...CLEAN].filter(row=>!row.revision)){
    const mission=missionDefinitions.find(one=>one.id===row.mission);assert.ok(mission,row.id);for(const step of row.steps??[])assert.ok(mission.nodes[step],row.id+': '+step);
    if(row.plant){const all=listOf(planted(index,row),missionDefinitions),made=all.find(one=>one.id===row.mission);assert.notDeepEqual(made,mission,row.id);assert.doesNotThrow(()=>validateMissionDefinitions(all),row.id+': the game would refuse this mission');}
  }
});
test('caught, seen by a rule that only leaves notes, or missed',()=>{
  const row={expect:['budgets/wait']},one=(key,step='s')=>({key,step,saw:'…'}),of=(blocks,doubted=[])=>({blocks,doubted});
  assert.equal(markFaulty(row,of([one('budgets/wait')])).mark,'caught');const may=recordsOf(rows(6,0)),mayNot=recordsOf(rows(1,5));
  assert.equal(markFaulty(row,of([],[one('budgets/wait')]),null,may).mark,'noted','the rule may block, and did not');assert.equal(markFaulty(row,of([],[one('budgets/wait')]),null,mayNot).mark,'as far as');
  const other=markFaulty(row,of([one('heard/cut short')]));assert.equal(other.mark,'missed');assert.equal(other.instead.length,1);
  assert.equal(markFaulty(row,of([one('budgets/wait')]),of([one('budgets/wait')])).mark,'missed','it says so without the fault too');
  assert.equal(markClean(of([])).mark,'silent');assert.equal(markClean(of([],[one('a')])).mark,'noted');assert.equal(markClean(of([one('a')])).mark,'false alarm');
  const rules=[{id:'budgets',blocks:[{step:'s',kind:'wait',saw:''},{step:'t',kind:'wait',saw:''}],doubted:[{step:'s',kind:'travel',saw:''}]}];
  assert.deepEqual([findingsIn(rules,['s']).blocks.length,findingsIn(rules,['s']).doubted.length,findingsIn(rules,null).blocks.length],[1,1,2]);
});

// What a judge of the ledger found wrong, and the reason that was mended. Each with the case next to it that has to go on speaking.
const node=(middle,more={})=>({id:'t',title:'T',version:1,start:'middle',nodes:{middle:{title:'Middle',onSuccess:'success',onFailure:'failure',...middle},...more}});
const run=(over={})=>({player:'fighter',seconds:100,steps:[{at:0,node:'middle',status:'active',ended:'done'}],hands:[{at:0,what:'watches',of:'',seconds:100}],watch:{shots:[],still:[],detectors:{},reached:{}},...over});
const said=(id,definition,runs)=>applyRules({definition,definitions:[definition],runs:[runs].flat(),log:[],limits,waivers:[],cardOf:()=>null},[]).find(rule=>rule.id===id).doubted.map(row=>row.kind);
test('a pilot who does not shoot at what he is told to shoot at has something to do',()=>{
  assert.deepEqual(said('budgets',node({objective:{type:'escort',group:'a'}}),run()),['nothing to do']);
  assert.deepEqual(said('budgets',node({objective:{type:'all',objectives:[{type:'escort',group:'a'},{type:'down',group:'b'}]}}),run()),[]);
});
test('a city that burns from before is no strike',()=>{
  const shots=[{kind:'strikes the planet',by:'nobody',step:'middle',shots:9}],strike=kind=>node({objective:{type:'wait',seconds:9},enter:[{type:'bodyStrike',kind}]});
  assert.deepEqual(said('world',strike('burning'),run({watch:{...run().watch,shots}})),[]);assert.deepEqual(said('world',strike('bombard'),run({watch:{...run().watch,shots}})),['unseen shooter']);
});
test('a stray shot of a friend, and one that hits a station, is no attack out of nowhere',()=>{
  const shot=(by,hits)=>said('world',node({objective:{type:'escort',group:'a'},enter:[{type:'spawn',hostile:false,ships:[{name:'Friend'}]},{type:'spawn',hostile:true,ships:[{name:'Raider'}]}]}),run({watch:{...run().watch,shots:[{kind:'unseen',by,step:'middle',shots:3,metres:3000,pixels:3,hits}]}})).length;
  assert.equal(shot('Raider','the player'),1);assert.equal(shot('Raider','the Tug the player protects'),1);assert.equal(shot('Friend','the Tug the player protects'),0);assert.equal(shot('Raider','a station'),0);
});
test('a scanner sleeps only when somebody careless flew past it; one failure of one pilot proves nothing',()=>{
  const detectors={middle:{name:'patrol',most:0,closest:500,seconds:30}},guarded=node({objective:{type:'smuggle',detectorGroup:'g'}}),past=player=>run({player,watch:{...run().watch,detectors}});
  assert.deepEqual(said('world',guarded,past('fighter')),[]);assert.deepEqual(said('world',guarded,[past('fighter'),past('pauser')]),['sleeping scanner']);
  const lost=seed=>run({seed,steps:[{at:0,node:'middle',status:'active',ended:'failed'}]}),beyond=runs=>applyRules({definition:guarded,definitions:[guarded],runs,log:[],limits,waivers:[],cardOf:()=>null},[]).find(rule=>rule.id==='beyond').blocks.map(row=>row.kind);
  assert.deepEqual(beyond([lost(1)]),[]);assert.deepEqual(beyond([lost(1),lost(2)]),['nobody finished']);
});
test('a line blocks when nobody can read it, not when most people can',()=>{
  const words=Array(12).fill('word').join(' '),line=(until,under=0)=>said('heard',node({objective:{type:'wait',seconds:90},hails:[{text:words}]}),run({radio:[{at:5,until,under,text:'A Open channel '+words},{at:until,text:'B Open channel Hello.',until:99}]})).length;
  assert.equal(line(5.4,2.5),1,'covered at once');assert.equal(line(6.5),1,'gone in half its time');assert.equal(line(7.2),0,'more than half');
});
test('a marker that carries the name of the place it marks',()=>{
  const told=instruction=>said('agrees',node({instruction,objective:{type:'travel'}}),run({scenes:{markers:{middle:{ship:'Quiet Return',label:'Middle',seconds:9}},rushed:{},talkers:[],unseen:[]}})).length;
  assert.equal(told('Reach the Quiet Return.'),1);assert.equal(told('Carry the bier to the marker at the gate lane, where Quiet Return is waiting.'),0);assert.equal(told('Stay inside the marked screen and shoot the fighters from Quiet Return.'),0);
});
test('“Undock” is an order',()=>assert.ok(instructionIn('Undock and fly round the station to the marked outer lock at Brown Sector.')));
test('three ships that hang still together show sooner than one, and an enemy to be shot at has no leave to hang there',()=>{
  const still=(count,seconds,more={})=>run({watch:{...run().watch,still:Array.from({length:count},(_,i)=>({id:`mission-1-t:fleet:${i}`,name:'Ship '+i,step:'middle',held:false,seconds,seen:seconds,...more}))}}),fight=node({objective:{type:'down',group:'fleet'}}),wait=node({objective:{type:'wait',seconds:60}});
  assert.deepEqual([said('world',wait,still(3,12)).length,said('world',wait,still(2,12)).length,said('world',wait,still(1,16)).length],[1,0,1]);
  assert.deepEqual([said('world',wait,still(1,30,{held:true})).length,said('world',fight,still(1,30,{held:true})).length],[0,1]);
});
