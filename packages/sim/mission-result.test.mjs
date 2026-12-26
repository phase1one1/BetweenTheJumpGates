// Mission design plan P3: E7 structured mission result, E8 choice card facts, E9 "remembers" contacts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMissionDefinitions,testMissionPredicate} from './mission-graph.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {testBrief} from './test-brief.mjs';
import {accountConsequences,applyContactChanges,contactAvailable,rememberRows,testRememberPredicate,peekAccountConsequences} from './consequences.mjs';
import {buildMissionResult,choiceCardFacts,chosenChoices} from './mission-result.mjs';
import {resultDeeds,resultSections} from '../../apps/client/mission-result-ui.mjs';
import {chapterFourMissions} from '../../content/missions/chapter4.mjs';
import {pullHint,personalWithPull} from './pull.mjs';

const issuer={name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'};
const option=(id,next,rest={})=>({id,label:'Option '+id,consequence:'What '+id+' costs you later.',next,...rest});
function fixture({id='res',rewards={},effects=[],epilogue}={}){
  return {id,version:1,brief:testBrief,kind:'arc',title:'Result '+id,contact:issuer,premise:'Premise.',stakes:'Stakes.',requirements:{},start:'n0',
    rewards:{credits:120,failureCredits:10,...rewards},
    nodes:{n0:{title:'Fork',text:'Choose.',objective:{type:'choice'},choices:[
      option('o','success',{pull:'order',effects,...(epilogue&&{epilogue})}),option('a','failure',{pull:'ambition'})]}}};
}
const v2=d=>({...d,version:2,policyVersion:2,concurrencyKey:d.id,resources:{reads:['site:epsilon:station'],writes:[]},
  completion:{success:{n0:{kind:'atCompletion'}},failure:{kind:'atCompletion'}}});
function setup(defs,{names=['p'],ledger=true}={}){
  const region=createRegion(),w=region.get('epsilon');attachMissionRewardAdapter(region);if(ledger)attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const pilots=names.map(n=>{addPilot(w,n,'Pilot '+n);const p=w.pilots.get(n);p.legalId='seat-'+n;Object.assign(p,{docked:true,portId:'station'});region.missionOnline.add(p.legalId);return p;});
  const state=initializeMissionSystem(region,defs);
  return {region,w,pilots,pilot:pilots[0],state};
}
const accept=(env,d,pilot=env.pilot)=>{assert.equal(missionOrder(env.region,pilot,{action:'accept',missionId:d.id,offerRevision:env.state.worldRevision},[d]),true,env.state.notice);return env.state.runs.at(-1);};
const choose=(env,d,run,choiceId,pilot=env.pilot)=>assert.equal(missionOrder(env.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},[d]),true,env.state.notice);
const full={rewards:{rewardFamily:'plating',permits:['haven'],licenses:[{vendor:'centauri_prime',level:2}]},
  effects:[{type:'reputation',faction:'civilian',amount:3},{type:'reputation',faction:'earth',amount:-1},{type:'credits',amount:40,scope:'actor'},{type:'contact',contactId:'copper_foreman',remember:'+'}],
  epilogue:'The foreman keeps your name.'};

test('Endgame results distinguish the two home choices by the node the pilot entered',()=>{
  const endgame=chapterFourMissions.find(d=>d.id==='ch4-endgame');
  for(const node of ['quiet','glassed']){
    const {label,consequence}=endgame.nodes[node].choices.find(c=>c.id==='home');
    const history=[{node:'grid'},{node},{optional:{status:'complete'}},{choice:'home'}];
    assert.deepEqual(chosenChoices(endgame,history),[{label,consequence}]);
    // Older histories can retain the consequence without an entry for the node.
    assert.deepEqual(chosenChoices(endgame,[{choice:'home',consequence}]),[{label,consequence}]);
  }
  assert.deepEqual(chosenChoices(endgame,[{choice:'retired',consequence:'Recorded'}]),[{label:'retired',consequence:'Recorded'}]);
});

test('E7 v1 result: outcome, epilogue, credits with bonus, gear with rarity, licence, permit, reputation, pull, remembered person, choices', () => {
  const d=fixture({id:'v1full',...full});
  const env=setup([d]);const run=accept(env,d);
  choose(env,d,run,'o');
  const result=env.pilot.account.missionResult;
  assert.ok(result,'a result is stored');
  assert.equal(result.runId,run.id);assert.equal(result.missionId,'v1full');assert.equal(result.outcome,'success');
  assert.equal(result.epilogue,'The foreman keeps your name.');
  assert.equal(result.credits,160,'declared credits plus the actor bonus');
  assert.equal(result.items.length,1);assert.ok(['Regular','Rare','Unique'].includes(result.items[0].rarity));assert.ok(result.items[0].name);
  assert.ok(['received','waiting'].includes(result.items[0].status));
  assert.deepEqual(result.licenses,[{vendor:'centauri_prime',level:2}]);
  assert.deepEqual(result.permits,['haven']);
  assert.deepEqual(result.reputation,[{faction:'civilian',amount:3},{faction:'earth',amount:-1}]);
  assert.deepEqual(result.pull,{order:2,ambition:0});
  assert.deepEqual(result.remembers,[{contactId:'copper_foreman',name:'Ilse Dornan',remember:'+'}]);
  assert.deepEqual(result.choices,[{label:'Option o',consequence:'What o costs you later.'}]);
  assert.equal(env.pilot.account.missionResults.at(-1),result,'kept in the Journal history list');
  assert.doesNotMatch(String(env.pilot.account.receipt??''),/credits received/,'the one-sentence mission receipt is gone');
  advanceMissionSystem(env.region,1,[d]);advanceMissionSystem(env.region,1,[d]);
  assert.equal(env.pilot.account.missionResults.length,1,'settled once');
});

test('E7 failure result: outcome, a half pull on both sides, no gear, licence or permit', () => {
  const d=fixture({id:'v1fail',...full});
  const env=setup([d]);const run=accept(env,d);
  choose(env,d,run,'a');
  const result=env.pilot.account.missionResult;
  assert.equal(result.outcome,'failure');assert.equal(result.credits,10);
  assert.deepEqual([result.items,result.licenses,result.permits],[[],[],[]]);
  assert.deepEqual(result.pull,{order:1,ambition:1});
});

test('E7 v2 result: shared claim fills the same record (credits, gear, licence, permit, reputation, pull, remembered person)', () => {
  const d=v2(fixture({id:'v2full',...full,rewards:{...full.rewards,permits:['haven']}}));
  d.nodes.n0.choices[0].effects=full.effects.filter(effect=>effect.type!=='credits').concat([{type:'credits',amount:40,scope:'actor'}]);
  const env=setup([d],{names:['p','q']});const [p,q]=env.pilots;
  const run=accept(env,d,p);
  missionOrder(env.region,q,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},[d]);
  choose(env,d,run,'o',q);
  assert.equal(run.stage,'success');
  for(let i=0;i<3;i++)advanceMissionSystem(env.region,1,[d]);
  // Both pilots are workers. The wingmate who answered gets the contact mark; the pilot who accepted does not.
  const chooser=q.account.missionResult;
  assert.ok(chooser&&p.account.missionResult);
  assert.equal(chooser.credits,160,'claim credits include the answering pilot\'s bonus');
  assert.equal(p.account.missionResult.credits,120);
  for(const pilot of [p,q]){
    const result=pilot.account.missionResult;
    assert.equal(result.outcome,'success');assert.equal(result.epilogue,'The foreman keeps your name.');
    assert.equal(result.items.length,1);assert.ok(result.items[0].rarity);
    assert.deepEqual(result.licenses,[{vendor:'centauri_prime',level:2}]);
    assert.deepEqual(result.pull,{order:2,ambition:0});
    assert.doesNotMatch(String(pilot.account.receipt??''),/credits received/);
  }
  assert.deepEqual(chooser.reputation,[{faction:'civilian',amount:3},{faction:'earth',amount:-1}]);
  assert.deepEqual(chooser.remembers,[{contactId:'copper_foreman',name:'Ilse Dornan',remember:'+'}]);
  assert.deepEqual(p.account.missionResult.remembers,[]);
  assert.deepEqual(chooser.choices,[{label:'Option o',consequence:'What o costs you later.'}]);
});

test('E9 remembers: effect validates, stores per pilot, old numeric trust maps to a mark, predicate reads it', () => {
  const ok=fixture({id:'rem-ok',effects:[{type:'contact',contactId:'harbor_broker',remember:'-'}]});
  validateMissionDefinitions([ok]);
  const bad=fixture({id:'rem-bad',effects:[{type:'contact',contactId:'harbor_broker',remember:'x'}]});
  assert.throws(()=>validateMissionDefinitions([bad]),/remember/);
  const none=fixture({id:'rem-none',effects:[{type:'contact',contactId:'harbor_broker'}]});
  assert.throws(()=>validateMissionDefinitions([none]),/needs a/);
  const env=setup([ok]);const run=accept(env,ok);choose(env,ok,run,'o');
  assert.equal(peekAccountConsequences(env.pilot.account).contacts.harbor_broker.remembers,'-');
  const other=setup([ok]);
  assert.equal(peekAccountConsequences(other.pilot.account).contacts.harbor_broker,undefined,'stored per pilot');
  // Numeric trust still works and maps to a mark by sign.
  const account={};
  applyContactChanges(account,[{contactId:'copper_foreman',trust:5}]);
  assert.equal(accountConsequences(account).contacts.copper_foreman.trust,5);
  assert.equal(accountConsequences(account).contacts.copper_foreman.remembers,'+');
  applyContactChanges(account,[{contactId:'copper_foreman',trust:-8}]);
  assert.equal(accountConsequences(account).contacts.copper_foreman.remembers,'-');
  applyContactChanges(account,[{contactId:'copper_foreman',debt:2}]);
  assert.equal(accountConsequences(account).contacts.copper_foreman.remembers,'-','a debt-only change leaves the mark alone');
  assert.deepEqual(rememberRows([{contactId:'copper_foreman',trust:4},{contactId:'harbor_broker',remember:'-'},{contactId:'copper_foreman',remember:'-'},{contactId:'nobody',remember:'+'}]).map(row=>row.contactId+row.remember),['copper_foreman-','harbor_broker-']);
  // The predicate: bare, inside all/not, and as a choice gate and an offer requirement.
  const personal={contacts:{copper_foreman:{remembers:'+'}}};
  assert.equal(testRememberPredicate({id:'copper_foreman',remember:'+'},personal),true);
  assert.equal(testRememberPredicate({id:'copper_foreman',remember:'-'},personal),false);
  assert.equal(testMissionPredicate({remembers:{id:'copper_foreman',remember:'+'}},{},{personal}),true);
  assert.equal(testMissionPredicate({not:{remembers:{id:'harbor_broker',remember:'+'}}},{},{personal}),true);
  assert.equal(testMissionPredicate({remembers:{id:'copper_foreman',remember:'+'}},{},{}),false);
  const gated=fixture({id:'rem-gate'});
  gated.nodes.n0.choices.push(option('known','success',{when:{remembers:{id:'copper_foreman',remember:'+'}}}));
  gated.nodes.n0.choices.push(option('free','success'));
  gated.requirements={remembers:{id:'copper_foreman',remember:'+'}};
  validateMissionDefinitions([gated]);
  const e2=setup([gated]);
  assert.equal(missionOrder(e2.region,e2.pilot,{action:'accept',missionId:'rem-gate',offerRevision:e2.state.worldRevision},[gated]),false,'offer needs the mark');
  applyContactChanges(e2.pilot.account,[{contactId:'copper_foreman',remember:'+'}]);
  assert.equal(missionOrder(e2.region,e2.pilot,{action:'accept',missionId:'rem-gate',offerRevision:e2.state.worldRevision},[gated]),true,e2.state.notice);
  const actions=missionSystemView(e2.region,e2.pilot,[gated]).active.actions;
  assert.equal(actions.find(a=>a.choiceId==='known').enabled,true);
  assert.deepEqual(personalWithPull(e2.pilot.account).contacts.copper_foreman.remembers,'+');
  assert.throws(()=>validateMissionDefinitions([{...gated,id:'rem-badgate',requirements:{remembers:{id:'copper_foreman',remember:'?'}}}]));
});

test('E8 card facts: label, credits, pull marker and one remembered name; consequence stays out of the card facts', () => {
  assert.deepEqual(choiceCardFacts({effects:[{type:'credits',amount:-50,scope:'actor'},{type:'credits',amount:20,scope:'actor'}],pull:'ambition',
    }),{credits:-30,pull:'ambition'});
  assert.deepEqual(choiceCardFacts({pull:'order',effects:[{type:'contact',contactId:'copper_foreman',remember:'-'},{type:'contact',contactId:'harbor_broker',trust:3}]}),
    {pull:'order',remembers:{contactId:'copper_foreman',name:'Ilse Dornan',remember:'-'}});
  assert.deepEqual(choiceCardFacts({remembers:'harbor_broker'}).remembers,{contactId:'harbor_broker',name:'Odalys Prin',remember:'+'});
  assert.deepEqual(choiceCardFacts({effects:[{type:'contact',contactId:'copper_foreman',trust:-3}]}).remembers.remember,'-','old trust maps by sign');
  assert.deepEqual(choiceCardFacts({label:'x'}),{});
  // Through the projection: the action carries the facts and the hint; the label is the only text on the card.
  const d=fixture({id:'card',effects:[{type:'credits',amount:-25,scope:'actor',timing:'settlement'},{type:'contact',contactId:'copper_foreman',remember:'+'}]});
  d.nodes.n0.choices[1].remembers='harbor_broker';
  validateMissionDefinitions([d]);
  const env=setup([d]);accept(env,d);
  const actions=missionSystemView(env.region,env.pilot,[d]).active.actions.filter(a=>a.action==='choose');
  const order=actions.find(a=>a.choiceId==='o'),ambition=actions.find(a=>a.choiceId==='a');
  assert.equal(order.credits,-25);assert.equal(order.pull,'order');assert.equal(order.remembers.name,'Ilse Dornan');assert.equal(order.remembers.remember,'+');
  assert.equal(order.pullHint,'Who are you?');assert.equal(ambition.pullHint,'What do you want?');
  assert.equal(ambition.remembers.name,'Odalys Prin');assert.equal(Object.hasOwn(ambition,'credits'),false);
  assert.ok(order.consequence,'the consequence is still carried for the after-action notice');
  // Marker tooltips: questions before the reveal, names after it.
  assert.equal(pullHint('order',{}),'Who are you?');assert.equal(pullHint('ambition',{}),'What do you want?');
  assert.equal(pullHint('order',{'canon.vorlonsRevealed':true}),'Vorlon');assert.equal(pullHint('ambition',{'canon.shadowsRevealed':true}),'Shadow');
  assert.equal(pullHint('order',{'canon.shadowsRevealed':true}),'Who are you?','each marker waits for its own patron');
  assert.ok(contactAvailable('copper_foreman',2258));
});

test('a choice marked record:false is played but not listed, and never carries a pull', () => {
  const d=fixture({id:'page'});d.nodes.n0.choices=[option('o','n1',{record:false}),option('a','failure')];
  d.nodes.n1={title:'Next',text:'Choose.',objective:{type:'choice'},choices:[option('b','success'),option('c','failure')]};
  const env=setup([d]),run=accept(env,d);choose(env,d,run,'o');choose(env,d,run,'b');
  assert.equal(run.stage,'success');assert.deepEqual(chosenChoices(d,run.history).map(row=>row.label),['Option b']);
  const bad=structuredClone(d);bad.nodes.n0.choices[0].pull='order';assert.throws(()=>validateMissionDefinitions([bad]),/choice record/);
});

test('standing that an answer moved is marked on a lost mission only', () => {
  for(const [next,marked] of [['failure',true],['success',undefined]]){
    const d=fixture({id:'answer'});Object.assign(d.nodes.n0.choices[0],{next,effects:[{type:'reputation',faction:'minbari',amount:2}]});d.nodes.n0.choices[1].next='success';
    const env=setup([d]),run=accept(env,d);choose(env,d,run,'o');
    const row=env.pilot.account.missionResult.reputation.find(r=>r.faction==='minbari');
    assert.equal(row?.amount,2,next);assert.equal(row.answer,marked,next);
  }
});

test('a result marks a one-button answer, so "What you did" lists real choices only',()=>{
  const definition={nodes:{fork:{choices:[{id:'a',label:'A',consequence:'a'},{id:'b',label:'B',consequence:'b'}]},go:{choices:[{id:'go',label:'On my way',consequence:'g'}]}}};
  const history=[{node:'fork'},{choice:'a'},{node:'go'},{choice:'go'},{node:'fork'},{choice:'b',offered:1}];
  const {choices}=buildMissionResult({run:{id:'r',definitionId:'x',title:'X',stage:'success',history},definition,credits:0});
  assert.deepEqual(choices.map(row=>!!row.only),[false,true,true]);
  assert.deepEqual(resultDeeds(resultSections({outcome:'success',credits:0,choices}).sections).lines.map(row=>row.text),['A']);
});
