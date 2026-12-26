// The hidden road (spec 17.19): trust read from the answers in a pilot's receipts, the predicate, and what the road does for a pilot or stops doing.
// Real missions, real venues and ports.
import test from 'node:test';
import assert from 'node:assert/strict';
import roadData from '../../content/consequences/road.json' with {type:'json'};
import {missionDefinitions} from '../../content/missions/index.mjs';
import {roadTrust,roadSide,roadPeople,testRoadPredicate} from './hidden-road.mjs';
import {personalWithPull} from './pull.mjs';
import {testMissionPredicate,validateMissionDefinitions} from './mission-graph.mjs';
import {choiceCardFacts} from './mission-result.mjs';
import {settlePsiMission,stagePsiHeatEffect,psiHeatEffectProblem,psiRecord,psiHeatOf,psiTierOf,takeRoadBerth,psiView,validatePsiRecord,readPsi,syncPsiYear,hidingActive} from './psi-heat.mjs';
import {roadWarning,psiOnDock,advancePsiPursuit} from './psi-pursuit.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {wordVenue} from './venue-word.mjs';
import {whereIs} from './venue-word-where.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {checkRoad} from './content-validation.mjs';
import {testBrief} from './test-brief.mjs';

const receipt=(missionId,...choices)=>({runId:'run-'+missionId+choices.join(),missionId,title:'x',outcome:'success',credits:0,choices});
const helped=[receipt('ch1-mind-war','unregistered'),receipt('side-missing','fixer','fled'),receipt('ch3-ship-of-tears','kept'),receipt('ch5-tragedy','hide')];
const reported=[receipt('ch1-mind-war','register'),receipt('side-missing','liaison','lawful'),receipt('ch3-ship-of-tears','bester'),receipt('ch5-tragedy','handover')];
const byId=id=>missionDefinitions.find(row=>row.id===id);
const choicesOf=id=>Object.values(byId(id).nodes).flatMap(node=>node.choices??[]);
function setup({systemId='epsilon',portId,year=2259,docked=false,receipts=[]}={}){
  const region=createRegion(),world=region.get(systemId);attachMissionRewardAdapter(region);region.missionOnline=new Set(['seat-p']);
  addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');pilot.legalId='seat-p';
  Object.assign(pilot,{docked,portId:docked?portId??world.sites.find(site=>site.kind==='port').id:null},!docked&&{x:12000,y:0,z:9000,speed:0});
  pilot.account.missionReceipts=structuredClone(receipts);
  const state=initializeMissionSystem(region,[...missionDefinitions]);state.year=year;
  return {region,world,pilot,state,account:pilot.account};
}
const watched=(account,heat=25,year=2259)=>Object.assign(psiRecord(account),{heat,yearSeen:year,tierSeen:heat>=60?3:heat>=40?2:1});

test('the table names real answers: both sides of every telepath choice, and the people live in real venues',()=>{
  assert.deepEqual(checkRoad(roadData,{missionIds:new Set(missionDefinitions.map(row=>row.id))}),[]);
  assert.ok(checkRoad({...roadData,choices:{nowhere:{x:2}}},{missionIds:new Set()}).length>=2,'a wrong mission and a wrong side are both reported');
  for(const [mission,choices] of Object.entries(roadData.choices)){
    const real=choicesOf(mission);
    assert.deepEqual(Object.values(choices).sort((a,b)=>a-b)[0],-1);assert.ok(Object.values(choices).includes(1),mission+' can be answered both ways');
    for(const [id,side] of Object.entries(choices)){
      const choice=real.find(row=>row.id===id);assert.ok(choice,mission+' has the answer '+id);
      const facts=choiceCardFacts(choice,[],mission);
      assert.equal(facts.road,side,mission+'.'+id);assert.equal(facts.attention,side>0?'up':'down',mission+'.'+id+' shows the Corps side as well');
      const effect=choice.effects.find(row=>row.type==='psiHeat');
      if(side>0)assert.ok(effect.amount===13&&effect.flat===true,mission+'.'+id+' counts in full anywhere');
    }
  }
  assert.equal(choiceCardFacts(choicesOf('ch1-mind-war')[0]).road,undefined);
});

test('trust comes from the answers already in a save, once for each mission, between -4 and +4',()=>{
  assert.equal(roadTrust({}),0);assert.equal(roadTrust(undefined),0);
  assert.equal(roadTrust({missionReceipts:helped}),4);assert.equal(roadTrust({missionReceipts:reported}),-4);
  assert.equal(roadTrust({missionReceipts:[helped[0],reported[1]]}),0,'one of each cancels out');
  assert.equal(roadTrust({missionReceipts:[helped[0],helped[0]]}),1,'a mission flown twice counts once');
  assert.equal(roadTrust({missionReceipts:[helped[0],reported[0]]}),-1,'as it was last answered');
  assert.equal(roadTrust({missionReceipts:[{...helped[0],outcome:'failure'}]}),1,'you stood by them, however it ended');
  assert.equal(roadTrust({missionReceipts:[{...helped[0],policyVersion:2,qualificationOnly:true}]}),0,'a crew that only qualified did not answer');
  assert.equal(roadTrust({missionReceipts:[{...helped[0],policyVersion:2,worker:true}]}),1);
  assert.equal(roadTrust({missionReceipts:[null,{},{missionId:'__proto__',choices:['constructor']},{missionId:'ch1-mind-war',choices:'hide'}]}),0,'odd records count for nothing');
  assert.equal(roadSide('ch1-mind-war','toString'),0);
});

test('the road predicate validates and reads the pilot',()=>{
  const definition=when=>({id:'road-test',version:1,brief:testBrief,kind:'arc',title:'Road',contact:{name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Premise.',stakes:'Stakes.',requirements:{},start:'a',rewards:{credits:10},
    nodes:{a:{title:'A',text:'Choose.',objective:{type:'choice'},choices:[{id:'go',label:'Go',consequence:'Done.',next:'success',effects:[]},{id:'door',label:'Door',consequence:'Done.',next:'success',when,requirement:'Nobody opens it for you.'}]}}});
  for(const when of [{road:{min:2}},{road:{max:-1}},{all:[{road:{min:0,max:3}},{not:{road:{min:2}}}]}])assert.doesNotThrow(()=>validateMissionDefinitions([definition(when)]),JSON.stringify(when));
  for(const [when,why] of [[{road:{}},/needs min or max/],[{road:{min:5}},/-4\.\.4/],[{road:{min:1.5}},/integer/],[{road:{min:2,max:1}},/inverted/],[{road:{min:1,who:'x'}},/only min and max/],[{road:2},/only min and max/]])
    assert.throws(()=>validateMissionDefinitions([definition(when)]),why,JSON.stringify(when));
  const run=receipts=>({personal:personalWithPull({missionReceipts:receipts})}),state={year:2262,flags:{}};
  assert.equal(testMissionPredicate({road:{min:2}},state,run(helped.slice(0,2))),true);
  assert.equal(testMissionPredicate({road:{min:2}},state,run(helped.slice(0,1))),false);
  assert.equal(testMissionPredicate({road:{max:-1}},state,run(reported.slice(0,1))),true);
  assert.equal(testRoadPredicate({min:0,max:0},undefined),true,'no snapshot reads as 0');
});

test('a flat raise counts in full anywhere; one kindness stays below Watched, two close together reach it',()=>{
  assert.equal(psiHeatEffectProblem({type:'psiHeat',amount:13,flat:true,reason:'Test'}),null);
  for(const bad of [{amount:13,flat:false},{amount:-3,flat:true},{amount:13,flat:1}])assert.ok(psiHeatEffectProblem({type:'psiHeat',reason:'Test',...bad}),JSON.stringify(bad));
  const settle=(account,mission,choice,systemId,year)=>{
    const member={id:'k'};stagePsiHeatEffect([member],choicesOf(mission).find(row=>row.id===choice).effects.find(row=>row.type==='psiHeat'),'k',year);
    syncPsiYear(account,{systemId,year,flags:{}});settlePsiMission(account,member.consequences,{systemId,year,flags:{}});return psiHeatOf(account);
  };
  const near=(mission,choice,systemId,year)=>settle({},mission,choice,systemId,year);
  assert.equal(near('ch1-mind-war','unregistered','wayfarer',2258),13,'Iona');
  assert.equal(near('side-missing','fled','wayfarer',2259),19.5,'Sera, in the war years');
  for(const [mission,choice,year] of [['ch1-mind-war','unregistered',2258],['side-missing','fled',2259],['ch3-ship-of-tears','kept',2260],['ch5-tragedy','hide',2262]]){
    const account={};settle(account,mission,choice,'epsilon',year);
    assert.ok(psiHeatOf(account)>9&&psiTierOf(account)===0,mission+': a single kindness goes unpunished ('+psiHeatOf(account)+')');
  }
  const two={};settle(two,'ch1-mind-war','unregistered','wayfarer',2258);settle(two,'side-missing','fled','wayfarer',2259);
  assert.equal(psiTierOf(two),1,'two, one year apart: Watched ('+psiHeatOf(two)+')');
  settle(two,'ch3-ship-of-tears','kept','epsilon',2260);settle(two,'ch5-tragedy','hide','epsilon',2262);
  assert.ok(psiTierOf(two)<3,'never hunted for kindness alone ('+psiHeatOf(two)+')');
});

test('from 1 the road calls before a Corps inspection, and the warned port really inspects',()=>{
  const env=setup({receipts:helped.slice(0,1)}),{world,pilot,account,region,state}=env,ctx={systemId:'epsilon',year:2259,flags:state.flags,graph:state};
  watched(account,45);
  let call;for(let i=0;i<60&&!call;i++){psiRecord(account).inspections=i;call=roadWarning(world,pilot,ctx);}
  assert.ok(call,'an inspection is drawn within a few counters');
  assert.match(call.text,/Psi Corps inspectors are waiting for your ship at /);
  assert.ok(missionHailsFor(region,pilot).some(hail=>hail.id===call.id),'the call reaches the pilot');
  assert.equal(roadWarning(world,pilot,ctx),null,'once for each inspection');
  const port=world.sites.find(site=>site.kind==='port'&&call.text.includes(site.name));
  assert.equal(psiOnDock(world,pilot,port).inspected,true,'the warning was right');
  // The same pilot with no trust hears nothing.
  const cold=setup();watched(cold.account,45);
  for(let i=0;i<60;i++){psiRecord(cold.account).inspections=i;assert.equal(roadWarning(cold.world,cold.pilot),null);}
  // Through the tick, once a second.
  const live=setup({receipts:helped.slice(0,1)});watched(live.account,45).inspections=psiRecord(account).inspections-1;live.world.tick=30;
  advancePsiPursuit(live.world,1/30,()=>{},()=>.999);
  assert.match(live.pilot.wordHail?.text??'',/Psi Corps inspectors/);
});

test('from 2 a safe harbour hides the ship once a year: attention falls and hiding starts',()=>{
  const {world,pilot,account}=setup({systemId:'new_harbor',docked:true,receipts:helped.slice(0,2)});watched(account,29);
  assert.equal(psiView(account,{year:2259}).road.berth,'open');
  psiOnDock(world,pilot,{id:pilot.portId});
  assert.equal(psiHeatOf(account),19);assert.match(account.lawNotice,/off this port’s books/);
  assert.ok(hidingActive(readPsi(account),2259));assert.deepEqual(validatePsiRecord(psiRecord(account)),[]);
  assert.deepEqual(psiView(account,{year:2259}).road,{trust:2,berth:'used',harbours:['New Harbor','Mokafa']});
  Object.assign(psiRecord(account),{heat:29});
  assert.equal(takeRoadBerth(account,{systemId:'new_harbor',year:2259}),null,'once a year');
  assert.equal(takeRoadBerth(structuredClone(account),{systemId:'epsilon',year:2260}),null,'only at a safe harbour');
  assert.ok(takeRoadBerth(structuredClone(account),{systemId:'new_harbor',year:2260}),'and again the next year');
  for(const [receipts,heat,why] of [[helped.slice(0,1),29,'trust 1 is not enough'],[helped.slice(0,2),10,'nobody is watching: the berth is kept'],[helped.slice(0,2),85,'nobody can hide a pilot the Elite squadrons hunt']]){
    const other=setup({systemId:'new_harbor',docked:true,receipts});watched(other.account,heat);if(heat>=80)psiRecord(other.account).tierSeen=4;
    assert.equal(takeRoadBerth(other.account,{systemId:'new_harbor',year:2259}),null,why);
  }
  // An odd or old record loads: no berth year means it is open.
  assert.equal(psiRecord({consequences:{psi:{heat:30,sources:{},yearSeen:2259,tierSeen:1,berthYear:'x'}}}).berthYear,undefined);
});

test('below 0 the people of the road say why and nothing else; at 0 they talk; their missions stay on offer',()=>{
  const definitions=[...missionDefinitions];
  for(const name of roadPeople){
    const where=whereIs(name),spot=where&&{systemId:where.systemId,portId:where.portId};
    assert.ok(spot,name+' is in a real venue');
    const seen=receipts=>{const env=setup({...spot,docked:true,year:2258,receipts});return {...env,...wordVenue(env.region,env.pilot,env.state)};};
    const open=seen([]),shut=seen(reported.slice(0,1)),of=(view,key)=>(view.view?.[key]??[]).filter(row=>row.from===name||row.to===name).length;
    assert.ok(of(open,'pieces')+of(open,'primers')+of(open,'told')>0||name==='Colm Ridley',name+' has something to say in 2258');
    for(const key of ['pieces','primers','tells','told'])assert.equal(of(shut,key),0,name+' '+key);
    assert.equal(shut.view.greet[name].text,roadData.people.find(row=>row.name===name).closed);assert.equal(open.view?.greet?.[name]?.text===shut.view.greet[name].text,false);
    assert.notEqual(shut.view.tip?.from,name);assert.equal(shut.reasons[name],undefined);
    const ids=env=>missionSystemView(env.region,env.pilot,definitions).offers.map(row=>row.id);
    assert.deepEqual(ids(shut),ids(open),name+': the same missions');
  }
  // The order handler refuses as well, whatever a client sends.
  const env=setup({systemId:'new_harbor',portId:'harbor',docked:true,year:2258,receipts:reported.slice(0,1)});
  assert.equal(missionOrder(env.region,env.pilot,{action:'wordHear',piece:'sealed-crates'},definitions),false);
  const friend=setup({systemId:'new_harbor',portId:'harbor',docked:true,year:2258});
  assert.equal(missionOrder(friend.region,friend.pilot,{action:'wordHear',piece:'sealed-crates'},definitions),true);
});
