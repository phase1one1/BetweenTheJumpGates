// Mission design plan P1: E1 pull, E2 compact predicate and break-once, E3 fork rules in the validator, save-format-4 account default.
import test from 'node:test';
import assert from 'node:assert/strict';
import {forksOnPath,validateMissionDefinitions,testMissionPredicate} from './mission-graph.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {openPortAccount} from './port-services.mjs';
import {authorizedLocation} from './location-access.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {testBrief} from './test-brief.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {breakCompact,canBreakCompact} from './compact-break.mjs';
import {applyPull,missionPull,peekPull,personalWithPull,CONTRACT_PULL_PER_CHAPTER} from './pull.mjs';

const issuer={name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'};
const option=(id,next,rest={})=>({id,label:id,consequence:'Someone remembers.',next,...rest});
// A mission of `forks` sequential two-option forks; every fork's first option is `order`, second `ambition`.
function fixture({id='pf',kind='arc',forks=1,first='success',second='failure',extra={},requirements={},effects=[]}={}){
  const nodes={};
  for(let i=0;i<forks;i++){
    const next=i===forks-1?null:'n'+(i+1);
    nodes['n'+i]={title:'Fork '+i,text:'Choose.',objective:{type:'choice'},choices:[
      option('o'+i,next??first,{pull:'order',...(i===0&&effects.length&&{effects})}),
      option('a'+i,next??second,{pull:'ambition'})]};
  }
  return {id,version:1,brief:testBrief,kind,title:'Pull '+id,contact:issuer,premise:'Premise.',stakes:'Stakes.',requirements,start:'n0',rewards:{credits:40,failureCredits:5},nodes,...extra};
}
const v2=d=>({...d,version:2,policyVersion:2,concurrencyKey:d.id,resources:{reads:['site:epsilon:station'],writes:[]},
  completion:{success:Object.fromEntries(Object.entries(d.nodes).filter(([,n])=>n.choices.some(c=>c.next==='success')).map(([k])=>[k,{kind:'atCompletion'}])),failure:{kind:'atCompletion'}}});
function setup(defs,{names=['p']}={}){
  const region=createRegion(),w=region.get('epsilon');attachMissionRewardAdapter(region);region.missionOnline=new Set();
  const pilots=names.map(n=>{addPilot(w,n,'Pilot '+n);const p=w.pilots.get(n);p.legalId='seat-'+n;Object.assign(p,{docked:true,portId:'station'});region.missionOnline.add(p.legalId);return p;});
  const state=initializeMissionSystem(region,defs);
  return {region,w,pilots,pilot:pilots[0],state};
}
const accept=(env,d,pilot=env.pilot)=>{assert.equal(missionOrder(env.region,pilot,{action:'accept',missionId:d.id,offerRevision:env.state.worldRevision},[d]),true,env.state.notice);return env.state.runs.at(-1);};
const choose=(env,d,run,choiceId,pilot=env.pilot)=>assert.equal(missionOrder(env.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},[d]),true,env.state.notice);

test('new accounts carry pull {order:0, ambition:0}', () => {
  assert.deepEqual(openPortAccount().pull,{order:0,ambition:0});
});

test('v1 settlement: success gives the chosen side +2, failure +1 and +1 to the other side; the receipt carries the result', () => {
  const d=fixture({id:'v1pull'});
  let env=setup([d]);let run=accept(env,d);
  choose(env,d,run,'o0');
  assert.equal(run.stage,'success');
  assert.deepEqual(peekPull(env.pilot.account),{order:2,ambition:0});
  assert.deepEqual(env.pilot.account.missionReceipts.at(-1).pull,{order:2,ambition:0});
  advanceMissionSystem(env.region,1,[d]);advanceMissionSystem(env.region,1,[d]);
  assert.deepEqual(peekPull(env.pilot.account),{order:2,ambition:0},'settled once');
  // Failure by the ambition side: ambition +1 and order +1.
  env=setup([d]);run=accept(env,d);
  choose(env,d,run,'a0');
  assert.equal(run.stage,'failure');
  assert.deepEqual(peekPull(env.pilot.account),{order:1,ambition:1});
  assert.deepEqual(env.pilot.account.missionReceipts.at(-1).pull,{order:1,ambition:1});
  // Failure by the order side is the same shape: chosen +1, other +1.
  const d2={...d,nodes:{n0:{...d.nodes.n0,choices:[option('o0','failure',{pull:'order'}),option('a0','success',{pull:'ambition'})]}}};
  env=setup([d2]);run=accept(env,d2);choose(env,d2,run,'o0');
  assert.deepEqual(peekPull(env.pilot.account),{order:1,ambition:1});
});

test('two forks add up, and an option with no pull tag adds nothing', () => {
  const d=fixture({id:'two',forks:2});
  const env=setup([d]);const run=accept(env,d);
  choose(env,d,run,'o0');choose(env,d,run,'a1');
  assert.equal(run.stage,'failure');
  assert.deepEqual(run.pullChoices.map(row=>row.side),['order','ambition']);
  assert.deepEqual(peekPull(env.pilot.account),{order:2,ambition:2});
  const plain=fixture({id:'plain'});delete plain.nodes.n0.choices[0].pull;delete plain.nodes.n0.choices[1].pull;
  const env2=setup([plain]);const run2=accept(env2,plain);choose(env2,plain,run2,'o0');
  assert.deepEqual(peekPull(env2.pilot.account),{order:0,ambition:0});
  assert.equal(Object.hasOwn(env2.pilot.account.missionReceipts.at(-1),'pull'),false);
});

test('co-op: every committed pilot gets the pull of a fork a wingmate chose; a connected non-worker gets none', () => {
  const d=v2(fixture({id:'coop'}));
  const env=setup([d],{names:['p','q','r']});const [p,q,r]=env.pilots;
  const run=accept(env,d,p);
  assert.equal(missionOrder(env.region,q,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},[d]),true,env.state.notice);
  assert.equal(missionOrder(env.region,r,{action:'leave',runId:run.id,runRevision:run.revision},[d]),true,env.state.notice);// everyone joins automatically; r steps out
  choose(env,d,run,'a0',q); // the wingmate answers the fork, not the pilot who accepted
  assert.equal(run.stage,'failure');
  for(const pilot of [p,q])assert.deepEqual(peekPull(pilot.account),{order:1,ambition:1},pilot.name);
  assert.deepEqual(peekPull(r.account),{order:0,ambition:0});
  const view=missionSystemView(env.region,p,[d]);
  assert.deepEqual(view.claims.find(c=>c.runId===run.id).personal.pull,{order:1,ambition:1},'the claim view exposes the pull earned');
  // Success path shares +2 to the chosen side with both workers, once.
  const e2=setup([d],{names:['p','q']});const run2=accept(e2,d,e2.pilots[0]);
  missionOrder(e2.region,e2.pilots[1],{action:'helpAndTrack',runId:run2.id,runRevision:run2.revision},[d]);
  choose(e2,d,run2,'o0',e2.pilots[1]);
  for(const pilot of e2.pilots)assert.deepEqual(peekPull(pilot.account),{order:2,ambition:0});
  for(let i=0;i<3;i++)advanceMissionSystem(e2.region,1,[d]);
  for(const pilot of e2.pilots)assert.deepEqual(peekPull(pilot.account),{order:2,ambition:0});
});

test('generated contracts: +1 per side per success and +4 per chapter, keyed on kind contract', () => {
  const run={pullChoices:[{side:'order'},{side:'order'},{side:'ambition'}]};
  assert.deepEqual(missionPull(run,{kind:'arc'},'success'),{order:4,ambition:2});
  assert.deepEqual(missionPull(run,{kind:'contract'},'success'),{order:1,ambition:1});
  assert.deepEqual(missionPull(run,{kind:'arc',generated:true},'success'),{order:1,ambition:1},'a generated flag also caps');
  assert.deepEqual(missionPull(run,{kind:'contract'},'failure'),{order:1,ambition:1});
  // Chapter cap, per pilot, resets when the campaign year changes.
  const account={};
  let total=0;
  for(let i=0;i<6;i++){const applied=applyPull(account,{order:1,ambition:1},{year:2258,generated:true});total+=applied.order+applied.ambition;}
  assert.equal(total,CONTRACT_PULL_PER_CHAPTER);
  assert.deepEqual(peekPull(account),{order:2,ambition:2});
  assert.deepEqual(applyPull(account,{order:1,ambition:0},{year:2259,generated:true}),{order:1,ambition:0},'a new chapter reopens the cap');
  assert.deepEqual(applyPull(account,{order:2,ambition:2},{year:2259}),{order:2,ambition:2},'story work is never capped');
  // Through the engine: a contract with two order forks earns 1, not 4.
  const d=fixture({id:'contractcap',kind:'contract',forks:2,first:'success'});
  const env=setup([d]);const r=accept(env,d);
  choose(env,d,r,'o0');choose(env,d,r,'o1');
  assert.equal(r.stage,'success');
  assert.deepEqual(peekPull(env.pilot.account),{order:1,ambition:0});
});

test('pull and compact predicates gate choices, branches and offers', () => {
  const personal=(pull,compact=null)=>({personal:{pull,compact}});
  const run=personal({order:5,ambition:1},'vorlon');
  assert.equal(testMissionPredicate({pull:{side:'order',min:5}},{},run),true);
  assert.equal(testMissionPredicate({pull:{side:'ambition',min:2}},{},run),false);
  assert.equal(testMissionPredicate({pull:{side:'order',min:1}},{},{}),false,'a run with no snapshot reads zero');
  assert.equal(testMissionPredicate({compact:'vorlon'},{},run),true);
  assert.equal(testMissionPredicate({compact:'shadow'},{},run),false);
  assert.equal(testMissionPredicate({compact:'none'},{},run),false);
  assert.equal(testMissionPredicate({compact:'none'},{},personal({order:0,ambition:0})),true);
  assert.equal(testMissionPredicate({all:[{compact:'none'},{not:{pull:{side:'order',min:3}}}]},{},personal({order:0,ambition:0})),true);
  // As a choice gate, read from the chooser's live account.
  const d=fixture({id:'gate'});
  d.nodes.n0.choices[0].when={pull:{side:'order',min:2}};
  d.nodes.n0.choices.push(option('free','success'));
  const env=setup([d]);
  const actions=()=>missionSystemView(env.region,env.pilot,[d]).active?.actions??[];
  const run0=accept(env,d);
  assert.equal(actions().find(a=>a.choiceId==='o0').enabled,false);
  assert.equal(missionOrder(env.region,env.pilot,{action:'choose',runId:run0.id,choiceId:'o0'},[d]),false,'refused while pull is low');
  env.pilot.account.pull={order:2,ambition:0};
  assert.equal(actions().find(a=>a.choiceId==='o0').enabled,true);
  choose(env,d,run0,'o0');
  // As an offer gate (requirements.pull / requirements.compact), through the view.
  const offer=fixture({id:'offer',requirements:{pull:{side:'ambition',min:3},compact:'none'}});
  const env2=setup([offer]);
  const row=()=>missionSystemView(env2.region,env2.pilot,[offer]).offers.find(o=>o.id==='offer');
  assert.equal(row().eligible,false);
  env2.pilot.account.pull={order:0,ambition:3};
  assert.equal(row().eligible,true);
  env2.pilot.account.patrons={compact:'shadow'};
  assert.equal(row().eligible,false);
  assert.match(row().blockedReason,/no compact/);
  // Validation of the predicate shapes.
  for(const bad of [{pull:{side:'good',min:2}},{pull:{side:'order',min:0}},{pull:{side:'order'}},{compact:'ancient'},{pull:{side:'order',min:1,extra:1}}]){
    const broken=fixture({id:'badpred'});broken.nodes.n0.choices[0].when=bad;
    assert.throws(()=>validateMissionDefinitions([broken]),/Mission configuration/,JSON.stringify(bad));
  }
  const okBranch=fixture({id:'okpred'});okBranch.nodes.n0.choices[0].when={all:[{pull:{side:'order',min:2}},{compact:'none'}]};
  assert.doesNotThrow(()=>validateMissionDefinitions([okBranch]));
});

test('break-once: clears the compact, marks broken, removes permit gear and the route, and blocks a second break', () => {
  const breakOption=option('break','success',{when:{any:[{compact:'vorlon'},{compact:'shadow'}]},effects:[{type:'breakCompact'}],pull:'ambition'});
  const d=fixture({id:'brk'});d.nodes.n0.choices.push(breakOption);
  assert.doesNotThrow(()=>validateMissionDefinitions([d]));
  const env=setup([d]);const pilot=env.pilot,a=pilot.account;
  a.patrons={compact:'vorlon',haven:true};
  a.items=[{id:'v1',template:'hardware',permit:'vorlon',name:'Vorlon part'},{id:'plain',template:'hardware',name:'Ordinary part'},{id:'s1',template:'hardware',permit:'shadow',name:'Shadow part'}];
  a.bondedStorage={version:1,revision:3,items:[{id:'v2',template:'hardware',permit:'vorlon'},{id:'plain2',template:'hardware'}],lastSeq:0};
  assert.equal(authorizedLocation(a,'vorlon'),true);
  const run=accept(env,d);
  choose(env,d,run,'break');
  assert.equal(a.patrons.compact,undefined);assert.equal(a.patrons.broken,true);assert.equal(a.patrons.haven,true,'the haven token is not a compact');
  assert.deepEqual(a.items.map(i=>i.id),['plain','s1'],'only the broken compact\'s gear is removed');
  assert.deepEqual(a.bondedStorage.items.map(i=>i.id),['plain2']);assert.equal(a.bondedStorage.revision,4);
  assert.equal(authorizedLocation(a,'vorlon'),false,'the homeworld route closes');
  assert.equal(testMissionPredicate({compact:'none'},{},{personal:personalWithPull(a)}),true);
  assert.match(canBreakCompact(a),/only once/);
  assert.match(canBreakCompact({patrons:{}}),/hold no compact/);
  // A second break is refused even after a new compact is signed.
  a.patrons.compact='shadow';
  assert.match(canBreakCompact(a),/only once/);
  assert.throws(()=>breakCompact(pilot),/only once/);
  assert.equal(a.patrons.compact,'shadow','the refused break changed nothing');
  // Through the engine: the second break rolls the choice back.
  const env2=setup([d]);env2.pilot.account.patrons={compact:'shadow',broken:true};
  const run2=accept(env2,d);
  assert.equal(missionOrder(env2.region,env2.pilot,{action:'choose',runId:run2.id,runRevision:run2.revision,choiceId:'break'},[d]),false);
  assert.equal(run2.stage,'active');assert.equal(env2.pilot.account.patrons.compact,'shadow');
  // The effect is authored only, never by generated contracts.
  assert.throws(()=>validateMissionDefinitions([{...d,kind:'contract'}]),/generated contracts may not write breakCompact/);
});

test('validator fork rules apply to definitions that declare a chapter', () => {
  const chapter=(extra={},forks=1)=>fixture({id:'ch',kind:'campaign',forks,extra:{chapter:1,canon:{event:'Raid on Ragesh III',episode:'Midnight on the Firing Line',year:2258},...extra}});
  assert.doesNotThrow(()=>validateMissionDefinitions([chapter()]));
  assert.doesNotThrow(()=>validateMissionDefinitions([chapter({},3)]),'three forks are allowed');
  assert.throws(()=>validateMissionDefinitions([chapter({},4)]),/4 forks on one path; at most 3/);
  // Four options at one node.
  const many=chapter();many.nodes.n0.choices.push(option('x','success',{pull:'order'}),option('y','success',{pull:'ambition'}));
  assert.throws(()=>validateMissionDefinitions([many]),/more than 3 options/);
  // Two options on the same side, or an untagged option.
  const twin=chapter();twin.nodes.n0.choices[1].pull='order';
  assert.throws(()=>validateMissionDefinitions([twin]),/one order and one ambition/);
  const untagged=chapter();delete untagged.nodes.n0.choices[1].pull;
  assert.throws(()=>validateMissionDefinitions([untagged]),/needs pull order or ambition/);
  // Answers that only record what was said, and all lead on to the same step, are a reply: up to three, no pull.
  const said=chapter(),say=value=>[{type:'flag',key:'said',value}];said.nodes.n0.choices=['a','b','c'].map(id=>option(id,'success',{effects:say(id)}));
  assert.doesNotThrow(()=>validateMissionDefinitions([said]));
  said.nodes.n0.choices[2].effects.push({type:'credits',amount:5});
  assert.throws(()=>validateMissionDefinitions([said]),/needs pull order or ambition/,'an answer that pays is a fork');
  // Three options need both sides present.
  const three=chapter();three.nodes.n0.choices.push(option('c','success',{pull:'order'}));
  assert.doesNotThrow(()=>validateMissionDefinitions([three]));
  three.nodes.n0.choices[1].pull='order';
  assert.throws(()=>validateMissionDefinitions([three]),/one order and one ambition/);
  // A single-option node is a Continue and is never a fork.
  const cont=chapter();cont.nodes.n0.choices=[option('go','success')];
  assert.doesNotThrow(()=>validateMissionDefinitions([cont]));
  // Chapter and canon.
  assert.throws(()=>validateMissionDefinitions([chapter({chapter:6})]),/chapter must be an integer 1-5/);
  assert.throws(()=>validateMissionDefinitions([chapter({chapter:0})]),/chapter must be an integer 1-5/);
  assert.throws(()=>validateMissionDefinitions([chapter({canon:undefined})]),/needs canon/);
  assert.throws(()=>validateMissionDefinitions([chapter({canon:{event:'E',episode:'',year:2258}})]),/canon episode/);
  assert.throws(()=>validateMissionDefinitions([chapter({canon:{event:'E',episode:'X',year:2263}})]),/canon year/);
  assert.throws(()=>validateMissionDefinitions([chapter({canon:{event:'E',episode:'X',year:2258,note:'?'}})]),/unsupported canon grounding fields/);
  assert.throws(()=>validateMissionDefinitions([fixture({id:'orphan',extra:{canon:{event:'E',episode:'X',year:2258}}})]),/canon grounding needs a chapter/);
  // A non-campaign chapter definition may omit canon.
  assert.doesNotThrow(()=>validateMissionDefinitions([fixture({id:'side',extra:{chapter:3}})]));
  // Definitions without a chapter keep the old rules: five forks and untagged four-option nodes stay valid until P5.
  const legacy=fixture({id:'legacy',forks:5});legacy.nodes.n0.choices.push(option('x','success'),option('y','success'));
  for(const node of Object.values(legacy.nodes))for(const c of node.choices)delete c.pull;
  assert.doesNotThrow(()=>validateMissionDefinitions([legacy]));
  assert.throws(()=>validateMissionDefinitions([fixture({id:'badpull',extra:{}})].map(x=>{x.nodes.n0.choices[0].pull='good';return x;})),/choice pull must be order or ambition/);
});

test('a locked choice that pays nothing is a way round, not a fork; one with consequences still needs its pull',()=>{
  const base=()=>{const def=fixture({id:'round',extra:{chapter:3},forks:1});def.nodes.n0.choices=def.nodes.n0.choices.slice(0,1);delete def.nodes.n0.choices[0].pull;return def;};
  const way={id:'way',label:'Another way',consequence:'It leads round.',next:'success',when:{flag:'x',equals:true},requirement:'Somebody knows.'};
  const plain=base();plain.nodes.n0.choices.push(way);assert.doesNotThrow(()=>validateMissionDefinitions([plain]));
  for(const extra of [{effects:[{type:'credits',amount:5}]},{when:undefined,requirement:undefined,effects:[{type:'credits',amount:5}]},{epilogue:'It ended otherwise.'}]){
    const real=base();real.nodes.n0.choices.push(JSON.parse(JSON.stringify({...way,...extra})));
    assert.throws(()=>validateMissionDefinitions([real]),/needs pull order or ambition/,JSON.stringify(extra));
  }
});

test('real content: all 52 definitions validate; real chapter and compact definitions accept or reject the fork rules correctly', () => {
  assert.equal(missionDefinitions.length,52,'The planet sites added two (side-yedor-roof, side-kiln-street; 50 before). The gossip cases added four side missions (side-raider-yard, side-quiet-road, side-mars-air, side-cradles; 46 before). The Cheap Seats (ch5-cheap-seats) opens chapter 5. No Answer and He Left on Tuesday (ch5-no-answer, side-tuesday) and Sleeping in Light joined chapter 5. The Lady in the Veil joined chapter 5 (ch5-veil; 41 before). chapter 3 added the Ranger side arc (ranger-quiet-cargo, ranger-long-watch; 39 before). chapter 5 then added 5.2 and 5.4 (ch5-ragged-edge, ch5-fall) and kept the retired ch5-objects-at-rest in the list (37 before). Chapter 4 added 4.3 and 4.4 (ch4-darkness-light, ch4-endgame); chapters 4 and 5 added 9 missions after five legacy missions were retired (campaign-giants, campaign-witness, campaign-peace, telepath-home, culture-remembrance). 41 before P5 chapter 1: 12 deleted and 5 added; chapter 2 deleted 11 and added 6 and 4 compact scenes; chapter 3 deleted 8 and added 4 and 2 compact scenes (Neris Quill)');
  // Every chapter story or side definition is a real chapter definition: canon grounding and tagged forks.
  for(const definition of missionDefinitions.filter(d=>d.chapter!==undefined&&d.kind!=='compact'))for(const node of Object.values(definition.nodes))if((node.choices?.length??0)>=2&&node.choices.some(choice=>choice.pull!==undefined)){
    const sides=node.choices.map(choice=>choice.pull);
    assert.ok(sides.every(side=>side==='order'||side==='ambition'),definition.id+' tags every real fork option');
    assert.ok(sides.includes('order')&&sides.includes('ambition'),definition.id+' opposes order and ambition');
  }
  const mordenDefinition=missionDefinitions.find(d=>d.id==='ch3-shadow-dancing'),morden=mordenDefinition.nodes.morden,refusal=mordenDefinition.nodes.mordenRefusal;
  assert.deepEqual(morden.choices.map(choice=>[choice.id,choice.pull,choice.next]),[['listen','ambition','mordenTake'],['refuse','order','mordenRefusal']],'Morden’s favour is a marked fork');
  assert.equal(refusal.choices.length,1);assert.equal(refusal.choices[0].pull,undefined,'the answer was already given');assert.deepEqual(refusal.at,morden.at);
  // Its four forks lie on three routes: no pilot meets more than two.
  const forks=new Set(Object.entries(mordenDefinition.nodes).filter(([,node])=>node.choices?.some(choice=>choice.pull)).map(([id])=>id));
  assert.deepEqual([...forks].sort(),['choose','drift','line','morden']);assert.equal(forksOnPath(mordenDefinition,forks),2);
  assert.doesNotThrow(()=>validateMissionDefinitions(structuredClone(missionDefinitions)));
  const withDefinition=replacement=>missionDefinitions.map(d=>d.id===replacement.id?replacement:structuredClone(d));
  // A real chapter fork with both options on the same side is rejected, as is a missing canon grounding.
  const firing=structuredClone(missionDefinitions.find(d=>d.id==='ch1-firing-line'));
  firing.nodes.report.choices[1].pull='order';
  assert.throws(()=>validateMissionDefinitions(withDefinition(firing)),/one order and one ambition/);
  const berths=structuredClone(missionDefinitions.find(d=>d.id==='ch2-coming-of-shadows'));delete berths.nodes.berths.choices[1].pull;
  assert.throws(()=>validateMissionDefinitions(withDefinition(berths)),/needs pull order or ambition/);
  const noCanon=structuredClone(missionDefinitions.find(d=>d.id==='ch2-twilight'));delete noCanon.canon;
  assert.throws(()=>validateMissionDefinitions(withDefinition(noCanon)),/needs canon/);
  // Decision 7: a compact scene's "Sign / Not yet" carries no pull and has at most two options.
  const compact=missionDefinitions.find(d=>d.id==='compact-vorlon');
  assert.equal(compact.kind,'compact');assert.ok(compact.nodes.offer.choices.every(c=>c.pull===undefined));
  const pulled=structuredClone(compact);pulled.nodes.offer.choices[0].pull='order';pulled.nodes.offer.choices[1].pull='ambition';
  assert.throws(()=>validateMissionDefinitions(withDefinition(pulled)),/gives no pull/);
  const three=structuredClone(compact);three.nodes.offer.choices.push({id:'maybe',label:'Maybe',consequence:'Maybe.',next:'success'});
  assert.throws(()=>validateMissionDefinitions(withDefinition(three)),/more than 2 options/);
  // The same untagged fork on a story kind is rejected.
  const asStory=structuredClone(compact);asStory.kind='arc';
  assert.throws(()=>validateMissionDefinitions(withDefinition(asStory)),/needs pull order or ambition/);
});
