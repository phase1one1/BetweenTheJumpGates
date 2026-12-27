import test from 'node:test';
import assert from 'node:assert/strict';
import manifest from '../../content/missions/mission-art.json' with {type:'json'};
import {missionDefinitions} from '../../content/missions/index.mjs';
import {evaluateMission} from './mission-evaluator.mjs';
import {evaluateMindWar} from './mind-war-evaluation.mjs';
import {buildMissionResult} from './mission-result.mjs';
import {missionArtOutcome,resultArtFile,briefArtFile,choicePairs,artEntry,outcomeTerminals,contractArtFile,contractTemplateOf} from './mission-art.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {checkMissionArt,validateAllContent,ART_REQUIRED} from './content-validation.mjs';

const resultOf=run=>buildMissionResult({run,definition:run.definitionSnapshot??missionDefinitions.find(d=>d.id===run.definitionId),credits:0});
const clone=value=>structuredClone(value);

// A history shaped like the engine's: {node} on entering a node, {choice} for each choice taken there.
const shaped=(stage,...steps)=>({definitionId:'x',stage,history:steps.flatMap(([node,choice])=>[{node,at:0},...(choice?[{choice,consequence:'',at:1}]:[])])});

test('choicePairs reads the node of each choice from the history',()=>{
  assert.deepEqual(choicePairs([{node:'a'},{choice:'x'},{node:'b'},{choice:'y'}]),['a/x','b/y']);
  assert.deepEqual(choicePairs(undefined),[]);
  assert.deepEqual(choicePairs([{choice:'orphan'}]),[]);
});

for(const [choice,outcome] of [['register','registered'],['unregistered','free']])test('Mind War '+choice+' resolves the '+outcome+' plate from a real run, and a lost ferry the failure plate',()=>{
  const win=evaluateMindWar({choice,survives:true}).run();
  assert.equal(win.stage,'success');
  assert.equal(missionArtOutcome(manifest,'ch1-mind-war',win),outcome);
  const result=resultOf(win);
  assert.equal(result.art,outcome);
  assert.match(resultArtFile(manifest,'ch1-mind-war',result.art),new RegExp('^ch1-mind-war/outcome-'));
  const lost=evaluateMindWar({choice,survives:false}).run();
  assert.equal(lost.stage,'failure');
  assert.equal(resultOf(lost).art,'failure:ward-lost');
  assert.equal(resultArtFile(manifest,'ch1-mind-war','failure:ward-lost'),manifest.failurePlates['1']['ward-lost']);
});

for(const choice of ['posted','shortage'])test('Foundry '+choice+' resolves its own plate through the real mission',()=>{
  const result=evaluateMission({missionId:'side-foundry',choices:{bin:'fill',price:choice},
    onObjective(c,item){c.pilot.account.commodityCargo={'tungsten-concentrate':3};c.place(c.region,c.pilot,item.systemId,{portId:item.portId});c.advance(.05);}});
  assert.equal(result.run().stage,'success');
  assert.equal(resultOf(result.run()).art,choice);
  assert.equal(resultArtFile(manifest,'side-foundry',choice),'side-foundry/outcome-'+choice+'.webp');
});

test('every manifest outcome and failure resolves from a history built out of the real graph',()=>{
  for(const [id,entry] of Object.entries(manifest.missions)){
    const definition=missionDefinitions.find(d=>d.id===id);
    for(const outcome of entry.outcomes??[]){
      const route=[...(outcome.chose??[]),...(outcome.choseAny?.length?[outcome.choseAny.at(-1)]:[])].map(pair=>pair.split('/'));
      for(const terminal of outcomeTerminals(outcome)){
        const run=shaped('success',...route,terminal.split('/'));
        assert.equal(missionArtOutcome(manifest,id,run),outcome.file===null?null:outcome.id,id+' '+outcome.id+' via '+terminal);
      }
      assert.equal(resultArtFile(manifest,id,outcome.id),outcome.file??'');
    }
    for(const [pair,kind] of Object.entries(entry.failures??{})){
      if(kind===null){
        assert.equal(missionArtOutcome(manifest,id,shaped('failure',pair.split('/'))),null);
        continue;
      }
      assert.equal(missionArtOutcome(manifest,id,shaped('failure',pair.split('/'))),'failure:'+kind,id+' '+pair);
      const file=resultArtFile(manifest,id,'failure:'+kind);
      assert.equal(file,manifest.failurePlates[entry.chapter][kind]);
      assert.ok(file.startsWith('_failure/')||file.startsWith(id+'/'),id+' must use a shared plate or its own');
      // The same ending in a mission run that did not fail is not a failure plate.
      assert.equal(missionArtOutcome(manifest,id,shaped('success',pair.split('/'))),null);
    }
    assert.ok(definition,id);
  }
});

test('a route outcome needs its route; first match wins; the wrong ending or an active run gives nothing',()=>{
  assert.equal(missionArtOutcome(manifest,'ch1-mind-war',shaped('success',['ashore','homeward'])),null);
  assert.equal(missionArtOutcome(manifest,'ch1-mind-war',shaped('success',['ramp','register'],['ashore','homeward'])),'registered');
  assert.equal(missionArtOutcome(manifest,'ch1-mind-war',shaped('active',['ramp','register'],['ashore','homeward'])),null);
  assert.equal(missionArtOutcome(manifest,'ch1-chrysalis',shaped('success',['record','copy'])),'copy');
  assert.equal(missionArtOutcome(manifest,'ch1-chrysalis',shaped('success',['record','whole'])),'whole');
  assert.equal(missionArtOutcome(manifest,'ch1-chrysalis',shaped('success')),null);
});

test('a mission without art, a failure without a mapping and a stored result without art give nothing',()=>{
  const ordinary=missionDefinitions.find(d=>!manifest.missions[d.id]);
  assert.ok(ordinary);
  assert.equal(missionArtOutcome(manifest,ordinary.id,shaped('success',['a','b'])),null);
  assert.equal(artEntry(manifest,ordinary.id),null);
  assert.equal(briefArtFile(manifest,ordinary.id),'');
  assert.equal(missionArtOutcome(manifest,'ch1-mind-war',shaped('failure',['crossing','nothing'])),null);
  assert.equal(resultArtFile(manifest,'ch1-mind-war',undefined),'');
  assert.equal(resultArtFile(manifest,'ch1-mind-war','nonsense'),'');
  assert.equal(resultArtFile(manifest,'no-such-mission','failure:seized'),'');
  const mission=evaluateMindWar({choice:'register',survives:true}).run();
  const definition=mission.definitionSnapshot;
  const plain=buildMissionResult({run:{...mission,definitionId:ordinary.id},definition,credits:0});
  assert.ok(!('art' in plain));
});

test('replay: the art comes from the replayed run\'s own history, not the first run\'s',()=>{
  const first=evaluateMindWar({choice:'register',survives:true}).run();
  const replay=evaluateMindWar({choice:'unregistered',survives:true}).run();
  assert.equal(resultOf(first).art,'registered');
  assert.equal(resultOf(replay).art,'free');
  // Re-reading the first run after the replay changes nothing: the code is computed from each run's own history.
  assert.equal(resultOf(first).art,'registered');
});

test('aliases: an entry alias and a briefAlias resolve; a chain is bounded',()=>{
  const m={missions:{a:{chapter:1,brief:'a/brief.webp',outcomes:[{id:'x',terminal:'n/c',file:'a/outcome-x.webp'}]},b:{alias:'a'},c:{briefAlias:'a'},loop1:{alias:'loop2'},loop2:{alias:'loop1'}},failurePlates:{}};
  assert.equal(briefArtFile(m,'b'),'a/brief.webp');
  assert.equal(briefArtFile(m,'c'),'a/brief.webp');
  assert.equal(missionArtOutcome(m,'b',shaped('success',['n','c'])),'x');
  assert.equal(artEntry(m,'loop1'),null);
});

const refsFor=()=>({missions:missionDefinitions});
const broken=change=>{const data=clone(manifest);change(data);return checkMissionArt(data,refsFor()).filter(p=>p.severity==='error');};
test('content validation: the real manifest passes and the whole content set has no mission-art problem',()=>{
  assert.deepEqual(checkMissionArt(manifest,refsFor()),[]);
  assert.deepEqual(validateAllContent().filter(p=>p.file==='mission-art'),[]);
});
test('content validation rejects each kind of broken manifest',()=>{
  const cases={
    'unknown mission':data=>{data.missions['no-such-mission']={brief:'x/brief.webp'};},
    'unknown terminal':data=>{data.missions['ch1-chrysalis'].outcomes[0].terminal='record/nothing';},
    'terminal that is not a success':data=>{data.missions['ch1-chrysalis'].outcomes[0].terminal='seized/reportSeizure';},
    'unknown chose pair':data=>{data.missions['ch1-mind-war'].outcomes[0].chose=['corps/nothing'];},
    'upper-case path':data=>{data.missions['ch1-mind-war'].brief='Ch1/Brief.webp';},
    'wrong extension':data=>{data.missions['ch1-mind-war'].brief='ch1-mind-war/brief.png';},
    'path escape':data=>{data.missions['ch1-mind-war'].brief='../brief.webp';},
    'failure kind without a plate':data=>{data.missions['ch1-mind-war'].failures['ferryLost/homewardAlone']='exploded';},
    'failure that is not a failure ending':data=>{data.missions['ch1-mind-war'].failures['ashore/homeward']='ward-lost';},
    'event override without a failure':data=>{data.missions['ch4-into-the-fire'].failureEvents['quiet/count']={node:'challenge',event:'rescue',kind:'coriana-rescue'};},
    'event on wrong node':data=>{data.missions['ch4-into-the-fire'].failureEvents['relieved/names'].node='screen';},
    'event override without a plate':data=>{delete data.failurePlates['4']['coriana-rescue'];},
    'missing chapter for failures':data=>{delete data.missions['ch1-mind-war'].chapter;},
    'bad alias':data=>{data.missions['ch1-chrysalis']={alias:'nobody'};},
    'bad briefAlias':data=>{data.missions['ch1-chrysalis'].briefAlias='nobody';},
    'duplicate outcome id':data=>{data.missions['ch1-chrysalis'].outcomes[1].id='whole';},
    'bad failure plate':data=>{data.failurePlates['1']['seized']='seized.jpg';},
  };
  for(const [name,change] of Object.entries(cases))assert.ok(broken(change).length>0,name+' must be rejected');
});

// Coverage is on: the real manifest passes against the real content, and each gap says exactly what is missing.
test('coverage is required and every live mission is covered',()=>{
  assert.equal(ART_REQUIRED,true);
  const live=[...new Map(missionDefinitions.filter(d=>!d.retired&&!d.apart).map(d=>[d.id,d])).values()];// an epilogue has no plates
  assert.ok(live.length>=30);
  for(const d of live){
    const entry=artEntry(manifest,d.id);
    assert.ok(entry,d.id+' has an entry');
    assert.ok(briefArtFile(manifest,d.id)||manifest.missions[d.id]?.brief===null,d.id+' has a briefing plate');
  }
  assert.equal(manifest.missions['side-endgame'],undefined,'the retired side-endgame has no entry');
});
test('coverage errors name the missing piece',()=>{
  const msg=change=>broken(change).map(p=>p.path+': '+p.message).join(' | ');
  assert.match(msg(data=>{delete data.missions['ch2-geometry'];}),/live mission 'ch2-geometry' has no entry/);
  assert.match(msg(data=>{delete data.missions['ch1-mind-war'].brief;}),/'ch1-mind-war' has no briefing plate/);
  assert.match(msg(data=>{data.missions['ch1-chrysalis'].outcomes.pop();}),/success ending 'record\/copy' of 'ch1-chrysalis' has no outcome plate/);
  assert.match(msg(data=>{delete data.missions['ch1-mind-war'].failures['ferryLost/homewardAlone'];}),/failure ending 'ferryLost\/homewardAlone' of 'ch1-mind-war' maps to no failure kind/);
  assert.match(msg(data=>{delete data.contracts.convoy;}),/'convoy' contract template has no plate/);
  assert.match(msg(data=>{data.contracts.strike={alias:'nowhere'};}),/contracts\.strike\.alias/);
  assert.match(msg(data=>{data.missions['ch5-fall'].outcomes[1].choseAny=['forward/nothing'];}),/not a node\/choice of ch5-fall/);
});

// One route outcome per chapter 2-5, from the real graph's pairs.
test('route outcomes resolve in chapters 2 to 5',()=>{
  assert.equal(missionArtOutcome(manifest,'ch2-geometry',shaped('success',['navlog','keep'])),'tool');
  assert.equal(missionArtOutcome(manifest,'side-missing',shaped('success',['sera','fled'],['answer','signOff'])),'chose');
  assert.equal(missionArtOutcome(manifest,'side-missing',shaped('success',['answer','signOff'])),null);
  assert.equal(missionArtOutcome(manifest,'ch3-shadow-dancing',shaped('success',['sorelRecoveryDebrief','send'])),'morden');
  assert.equal(missionArtOutcome(manifest,'ch3-shadow-dancing',shaped('success',['nafter','nend'])),'line');
  assert.equal(missionArtOutcome(manifest,'ch3-shadow-dancing',shaped('success',['choose','turn'],['civilianDebrief','tend'])),'garibaldi');
  assert.equal(missionArtOutcome(manifest,'ch4-long-night',shaped('success',['registry','fee'],['lineEnd','done'])),'fee');
  assert.equal(missionArtOutcome(manifest,'ch4-into-the-fire',shaped('success',['lastOrderN','wrecks'],['quiet','count'])),'unaligned');
  assert.equal(missionArtOutcome(manifest,'ch4-into-the-fire',shaped('success',['lastOrderS','stay'],['quiet','count'])),'shadow');
  assert.equal(missionArtOutcome(manifest,'ch4-into-the-fire',shaped('success',['quiet','count'])),null,'no route, no plate');
  assert.equal(missionArtOutcome(manifest,'ch5-tragedy',shaped('success',['cadet','hide'],['caught','heave'])),'caught');
  assert.equal(missionArtOutcome(manifest,'ch5-fall',shaped('success',['forward','who'],['frame2262','on'])),'who');
  assert.equal(missionArtOutcome(manifest,'ch5-fall',shaped('success',['forward','who'],['frameLast','on'])),'who','a run begun when the mission still ended on the later card');
  assert.equal(missionArtOutcome(manifest,'ch5-fall',shaped('success',['forward','want'],['frame2262','on'])),'want');
  assert.equal(missionArtOutcome(manifest,'ch5-fall',shaped('success',['replayEnd','done'])),'crowned');
});
test('Coriana relief shows a tow only when this run recorded the rescue event',()=>{
  const id='ch4-into-the-fire',run={...shaped('failure',['lastOrderV','stay'],['relieved','names']),id:'flight',definitionId:id};
  assert.equal(resultOf(run).art,'failure:coriana-cover');
  run.receipts=['another:challenge:event:rescue','flight:screen:event:rescue','flight:challenge:event:rescue:0'];
  assert.equal(resultArtFile(manifest,id,resultOf(run).art),'ch4-into-the-fire/outcome-unaligned.webp');
  run.receipts.push('flight:challenge:event:rescue');
  const code=resultOf(run).art;
  assert.equal(code,'failure:coriana-rescue');
  assert.equal(resultArtFile(manifest,id,code),'ch4-into-the-fire/outcome-rescue.webp');
  assert.equal(resultArtFile(manifest,id,'failure:ward-lost'),'_failure/ch4-ward-lost.webp');
});
test('one failure per chapter, the retired Objects at Rest through its alias, and a -break brief',()=>{
  for(const [id,pair,kind,chapter] of [['ch1-firing-line','lost/tellMara','ward-lost',1],['ch2-twilight','fallAfter/keepAfter','seized',2],['ch3-ship-of-tears','wreckReport/report','cargo-lost',3],['ch4-endgame','chorusLost/on','ward-lost',4],['ch5-movements','grounded/report','cargo-lost',5]]){
    const art=missionArtOutcome(manifest,id,shaped('failure',pair.split('/')));
    assert.equal(art,'failure:'+kind,id);
    assert.equal(resultArtFile(manifest,id,art),`_failure/ch${chapter}-${kind}.webp`);
  }
  assert.equal(manifest.failurePlates['5'].seized,undefined,'chapter 5 has no seized plate');
  assert.equal(missionArtOutcome(manifest,'ch5-objects-at-rest',shaped('success',['forward','who'],['frameLast','on'])),'who');
  assert.equal(resultArtFile(manifest,'ch5-objects-at-rest','who'),'ch5-fall/outcome-who.webp');
  assert.equal(briefArtFile(manifest,'ch5-objects-at-rest'),'ch5-fall/brief.webp');
  assert.equal(briefArtFile(manifest,'compact-vorlon-break'),'compact-vorlon/brief.webp');
  assert.equal(missionArtOutcome(manifest,'compact-shadow-break',shaped('success',['reckoning','break'])),'break');
  assert.equal(resultArtFile(manifest,'compact-shadow-break','kept-faith'),'compact-shadow/brief.webp');
});

test('generated contracts: each template has a plate (strike and favour share intercept), and results carry the template',()=>{
  const seen=new Set();
  for(const year of [2258,2259,2260,2261,2262])for(let epoch=0;epoch<6;epoch++)for(const def of generateMissionContracts('art-test',year,epoch,{flags:{}})){
    const template=contractTemplateOf(def.id);
    assert.ok(template,def.id);
    seen.add(template);
    const file=contractArtFile(manifest,template);
    if(template==='recovery')assert.equal(file,'');else assert.match(file,/^_contract\/[a-z]+\.webp$/,def.id);
    for(const stage of ['success','failure']){
      const run={id:'c1',definitionId:def.id,title:def.title,stage,history:[]};
      const result=buildMissionResult({run,definition:def,credits:0});
      if(file){assert.equal(result.art,'contract:'+template);assert.equal(resultArtFile(manifest,def.id,result.art),file);}
      else assert.ok(!('art' in result));
    }
    assert.equal(missionArtOutcome(manifest,def.id,{stage:'active',history:[]}),null);
  }
  assert.ok(seen.has('intercept')&&seen.has('convoy'));
  assert.equal(contractArtFile(manifest,'strike'),manifest.contracts.intercept);
  assert.equal(contractArtFile(manifest,'favour'),manifest.contracts.intercept);
  assert.equal(contractArtFile(manifest,'recovery'),'');
  assert.equal(resultArtFile(manifest,'contract-convoy-x-1','contract:intercept'),'','a code for another template is not trusted');
});
