// Gossip cases (spec 11.8): the clues, committing an answer, right, late, wrong and near, the hints, the year, what the client may see,
// the save and the content rules. Fixture cases of the real shape (venue-case-support.mjs) through the real orders and projection.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {personalWithPull} from './pull.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {validateMissionPredicate} from './mission-graph.mjs';
import {peekWord,sanitizeWord,wordLimits} from './word-state.mjs';
import {wordTick} from './venue-word-settle.mjs';
import {checkVenueWord} from './venue-word-validation.mjs';
import {defaultWordCatalogue as real} from './venue-word-core.mjs';
import {checkedCatalogue,fixtureCatalogue,fixtureCases} from './venue-case-support.mjs';
import {whereIs} from './venue-word-where.mjs';

const defs=missionDefinitions,YARD='fixture-yard',WORD='fixture-word',ORDER='fixture-order';
function setup(portId='station',{year=2258}={}){
  const region=createRegion(),first=region.get('epsilon');attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,7));
  region.missionOnline=new Set(['seat-p']);region.wordCatalogue=fixtureCatalogue();
  addPilot(first,'p','Pilot');const pilot=first.pilots.get('p');pilot.legalId='seat-p';Object.assign(pilot,{docked:true,portId});
  initializeMissionSystem(region,defs);region.missionGraph.year=year;
  const env={region,pilot,order:fields=>missionOrder(region,pilot,fields,defs),view:()=>missionSystemView(region,pilot,defs),word:()=>peekWord(pilot.account)};
  env.at=port=>{Object.assign(env.pilot,{docked:true,portId:port});return env;};
  env.leave=()=>{env.pilot.docked=false;wordTick(region,.1);env.pilot.docked=true;return env;};
  env.hear=(...ids)=>{for(const id of ids){const clue=fixtureCases.flatMap(entry=>entry.clues).find(row=>row.id===id);env.at(whereIs(clue.from).portId);assert.equal(env.order({action:'wordHear',piece:id}),true,id);}return env;};
  env.answer=(picks,to)=>env.order({action:'wordAnswer',case:to?WORD:YARD,picks,...(to&&{to})});
  env.is=(id,is)=>testMissionPredicate({case:{id,is}},region.missionGraph,{standing:{},personal:personalWithPull(pilot.account),groups:{},cargo:{}});
  env.book=id=>env.view().word?.cases?.find(row=>row.id===id);
  return env;
}

test('the predicate reads right, late, solved, missed and open, and is false for a case nobody told the pilot about',()=>{
  const env=setup(),states=()=>['right','late','solved','missed','open'].filter(is=>env.is(YARD,is));
  assert.deepEqual(states(),[]);
  for(const [record,expected] of [[{tries:0,hints:[]},['open']],[{tries:2,hints:[]},['missed','open']],[{tries:0,hints:[],solved:'right'},['right','solved']],[{tries:1,hints:[],solved:'late'},['late','solved','missed']]]){
    env.pilot.account.word={held:{},cases:{[YARD]:record}};
    assert.deepEqual(states(),expected,JSON.stringify(record));
  }
  assert.throws(()=>validateMissionPredicate({case:{id:'no-such-case',is:'right'}}),/unknown case/);
  assert.throws(()=>validateMissionPredicate({case:{id:'x',is:'won'}}),/case is must be/);
});

test('a clue is heard like a piece of news, opens the case and is not for sale',()=>{
  const env=setup();
  const asked=env.view().venue.word.pieces.find(row=>row.id==='yard-heading');
  assert.equal(asked.heard,false);assert.equal(asked.text,undefined,'the words are sent once heard');
  assert.equal(env.view().word?.cases,undefined,'no case before its first clue');
  assert.equal(env.order({action:'wordHear',piece:'yard-fuel'}),false,'she is at another port');
  env.hear('yard-heading');
  assert.match(env.view().venue.word.pieces.find(row=>row.id==='yard-heading').text,/flight plan/);
  assert.equal((env.view().venue.word.tells??[]).some(row=>row.piece==='yard-heading'),false);
  const row=env.book(YARD);
  assert.deepEqual([row.state,row.hold,row.clues.map(clue=>clue.from)],['open','more',['Sera Imani']]);
  assert.equal(row.picks,undefined);
  assert.equal(env.answer(['zagros']),false,'not enough heard');
  const late=setup('station',{year:2259});
  assert.equal(late.order({action:'wordHear',piece:'yard-heading'}),false,'its year is over');
});

test('the first right answer pays all of it: credits, experience, standing and a Unique, once',()=>{
  const env=setup().hear('yard-heading','yard-fuel'),account=env.pilot.account,before={credits:account.credits,xp:account.training?.xp??0};
  const row=env.book(YARD);
  assert.equal(row.hold,undefined);assert.ok(row.warning);assert.deepEqual(row.picks,[{ask:'Where is the yard?',from:'systems'}]);
  for(const bad of [undefined,[],['zagros','zagros'],['nowhere'],[7],['__proto__']])assert.equal(env.answer(bad),false,String(bad));
  assert.equal(env.order({action:'wordAnswer',case:YARD,picks:['zagros'],to:'Sera Imani'}),false,'an answer from the Journal is told to nobody');
  assert.deepEqual(env.word().cases[YARD],{tries:0,hints:[],at:2258},'a refused answer costs nothing');
  assert.equal(env.answer(['zagros']),true);
  assert.equal(account.credits,before.credits+400);assert.ok((account.training?.xp??0)>before.xp);
  assert.equal(account.missionStanding.civilian,2);
  const uniques=[...account.items??[],...account.rewardLedger.pending.map(claim=>claim.item)].filter(item=>item.acquisition==='From the fixture yard');
  assert.equal(uniques.length,1);assert.equal(uniques[0].rarity,'Unique');
  assert.ok(env.is(YARD,'right')&&!env.is(YARD,'missed'));
  const done=env.book(YARD);
  assert.deepEqual([done.state,done.result.kind,done.result.said,done.result.prize],['solved','solved',['Zagros'],true]);
  assert.equal(done.picks,undefined);
  env.leave();assert.equal(env.answer(['zagros']),false,'solved is solved');
  assert.equal(account.credits,before.credits+400);
  env.at('riftwatch-port');assert.equal(env.order({action:'wordHear',piece:'yard-signal'}),false,'nobody goes on about a case that is solved');
});

test('a wrong answer costs, waits for another docking, and makes the right one late',()=>{
  const env=setup().hear('yard-heading','yard-fuel'),account=env.pilot.account;
  assert.equal(env.answer(['krindar']),false,'an id that is no system');
  assert.equal(env.answer(['brakir']),true);
  assert.equal(account.missionStanding.civilian,-1);
  let row=env.book(YARD);
  assert.deepEqual([row.state,row.hold,row.result.kind,row.result.said],['open','again','wrong',['Brakir']]);
  assert.equal(env.answer(['zagros']),false,'not twice in one docking');
  env.leave();
  assert.equal(env.answer(['markab']),true);
  assert.match(env.book(YARD).result.text,/cutting torch/,'a near miss has its own reply');
  assert.equal(account.missionStanding.civilian,-1,'the near miss has its own effects too');
  env.leave();
  env.pilot.docked=false;assert.equal(env.book(YARD).hold,'dock');assert.equal(env.answer(['zagros']),false,'not in flight');env.pilot.docked=true;
  const credits=account.credits;
  assert.equal(env.answer(['zagros']),true);
  assert.equal(account.credits,credits+150);
  assert.ok(env.is(YARD,'late')&&env.is(YARD,'missed')&&!env.is(YARD,'right'));
  assert.equal(env.word().cases[YARD].tries,2);
});

test('the first hint is free, the second one lowers the pay, and hearing one again costs nothing',()=>{
  const free=setup().hear('yard-fuel','yard-heading'),ask=(env,clue)=>env.order({action:'wordRethink',case:YARD,clue});
  assert.equal(ask(free,'yard-fuel'),false,'only from the person who said it');
  assert.equal(ask(free,'yard-signal'),false,'only about a clue the pilot has');
  let row=free.view().venue.word.rethinks.find(entry=>entry.clue==='yard-heading');
  assert.deepEqual([row.heard,row.text,row.costs],[false,undefined,undefined]);
  assert.equal(ask(free,'yard-heading'),true);assert.equal(ask(free,'yard-heading'),true);
  assert.match(free.view().venue.word.rethinks.find(entry=>entry.clue==='yard-heading').text,/nobody files/);
  assert.match(free.book(YARD).clues.find(clue=>clue.id==='yard-heading').hint,/nobody files/);
  assert.equal(free.answer(['zagros']),true);assert.ok(free.is(YARD,'right'));
  const paid=setup().hear('yard-heading','yard-fuel');
  paid.at('station');ask(paid,'yard-heading');paid.at('wayfarer-port');
  assert.equal(paid.view().venue.word.rethinks.find(entry=>entry.clue==='yard-fuel').costs,true,'the price is on the question');
  ask(paid,'yard-fuel');paid.answer(['zagros']);
  assert.ok(paid.is(YARD,'late')&&!paid.is(YARD,'missed'));
});

test('an answer said to a person: the listeners who are there, the wrong one of them, and a door that opens',()=>{
  const env=setup().hear('word-first','word-second');
  const book=env.book(WORD);
  assert.deepEqual(book.listeners,['Daro Sek','Sera Imani'],'in alphabetical order');assert.equal(book.picks,undefined);
  assert.equal(env.answer(['rain','bread'],'Daro Sek'),false,'he is at the station, not here');
  env.at('station');
  const cards=env.view().venue.word.answers.filter(row=>row.case===WORD);
  assert.deepEqual(cards.map(row=>row.to).sort(),['Daro Sek','Sera Imani']);
  assert.deepEqual({...cards[0],to:0},{...cards[1],to:0},'nothing sets the right listener apart');
  assert.ok(env.view().venue.cast.some(member=>member.name==='Daro Sek'),'and he is in the room');
  assert.equal(env.answer(['rain','bread'],'Mara Venn'),false,'she would not know what this is about');
  assert.equal(env.answer(['rain','bread'],'Sera Imani'),true);
  const reply=env.view().venue.word.answers.find(row=>row.to==='Sera Imani');
  assert.match(reply.result.text,/why are you telling me/);
  assert.equal(env.view().venue.word.answers.find(row=>row.to==='Daro Sek').wait,true);
  env.leave();
  assert.equal(env.answer(['rain','bread'],'Daro Sek'),true);assert.ok(env.is(WORD,'late'));
  const first=setup().hear('word-first','word-second').at('station');
  first.answer(['rain','bread'],'Daro Sek');
  assert.deepEqual(first.pilot.account.consequences.access.epsilon,['downBelow'],'the back room is open');
  assert.equal(first.view().venue.word.answers.find(row=>row.to==='Daro Sek').result.access,'Down Below');
  assert.equal((first.leave().view().venue.word.answers??[]).length,0,'the reply is for that visit');
});

test('a case that ends with its years stays in the Journal unanswered and costs nothing',()=>{
  const env=setup().hear('yard-heading','yard-fuel'),account=env.pilot.account,credits=account.credits;
  env.region.missionGraph.year=2259;
  const row=env.book(YARD);
  assert.equal(row.state,'closed');assert.equal(row.result,undefined);assert.equal(row.picks,undefined);assert.equal(row.clues.length,2);
  assert.equal(env.answer(['zagros']),false);
  env.at('station');assert.equal(env.order({action:'wordRethink',case:YARD,clue:'yard-heading'}),false);
  assert.equal(account.credits,credits);assert.deepEqual(account.missionStanding??{},{});
});

test('nothing sent to the client says what is right or that every clue was heard',()=>{
  const env=setup(),sent=()=>JSON.stringify(env.view());
  const secrets=[...fixtureCases.flatMap(entry=>[entry.outcomes.right.text,entry.outcomes.late.text,entry.outcomes.wrong.text,...entry.clues.map(clue=>clue.rethink)])];
  const shape=()=>{const {clues,...rest}=env.book(YARD);return rest;};
  env.hear('yard-heading','yard-fuel');env.at('station');
  const some=shape(),view=env.view(),about=JSON.stringify([view.word.cases,view.venue.word.answers,view.venue.word.rethinks,view.venue.word.pieces]);
  for(const secret of secrets)assert.ok(!sent().includes(JSON.stringify(secret).slice(1,-1)),secret);
  assert.ok(!/"(right|needs|near|late|outcomes|to)"|zagros/i.test(about),'no answer, no count, and the right system is named nowhere');
  env.hear('yard-signal').at('station');
  assert.deepEqual(shape(),some,'the last clue changes nothing but the list of clues');
  // A refused and a wrong answer look the same whatever was picked right.
  const partly=setup().hear('word-first','word-second').at('station'),wholly=setup().hear('word-first','word-second').at('station');
  partly.answer(['rain','boots'],'Daro Sek');wholly.answer(['boots','boots'],'Daro Sek');
  const {said:_a,...one}=partly.book(WORD).result,{said:_b,...two}=wholly.book(WORD).result;
  assert.deepEqual(one,two);
});

test('the client cannot reach the case files: they hold the answers',()=>{
  const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),seen=new Map(),queue=[[join(root,'apps/client/main.js'),null]];
  while(queue.length){
    const [file,from]=queue.pop();
    if(seen.has(file)||!existsSync(file))continue;
    seen.set(file,from);
    if(/\.m?js$/.test(file))for(const [,spec] of readFileSync(file,'utf8').matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+)['"]/g))queue.push([resolve(dirname(file),spec),file]);
  }
  assert.ok(seen.size>100,'the client was walked: '+seen.size);
  const bad=[...seen.keys()].filter(file=>/word[\\/]cases[\\/]|venue-case/.test(file)).map(file=>file+' from '+seen.get(file));
  assert.deepEqual(bad,[]);
});

test('the record: absent without a case, rebuilt within its caps, and the same after a save',()=>{
  assert.equal('cases' in sanitizeWord({held:{}}),false,'an old save gains nothing');
  const many=Object.fromEntries(Array.from({length:60},(_,index)=>['case-'+index,{tries:index===59?1e9:0,hints:Array.from({length:50},(_,at)=>'h'+at),at:NaN,solved:'won',docked:'yes',said:['a','b','c','d','e'],to:'Somebody'}]));
  const clean=sanitizeWord({cases:{...many,bad:7}}).cases,last=clean['case-59'];
  assert.ok(Object.keys(clean).length<=wordLimits.cases);
  assert.deepEqual(last,{tries:wordLimits.tries,hints:Array.from({length:wordLimits.hints},(_,at)=>'h'+(50-wordLimits.hints+at)),at:2258});
  assert.deepEqual(sanitizeWord({cases:clean}).cases,clean,'a second pass changes nothing');
  const env=setup().hear('yard-heading','yard-fuel');env.answer(['brakir']);
  const before=env.book(YARD);
  env.pilot.account=JSON.parse(JSON.stringify(env.pilot.account));
  assert.deepEqual(env.book(YARD),before);
  assert.equal(env.answer(['zagros']),false,'a reload is not another docking');
});

test('one broken case costs only itself',()=>{
  const env=setup();env.region.wordCatalogue.cases.unshift({id:'broken',years:[2258,2258],clues:[{id:'broken-clue',from:'Sera Imani'}],needs:1});
  env.pilot.account.word={held:{'broken-clue':{at:2258}},cases:{broken:{tries:0,hints:[],at:2258}}};
  env.hear('yard-heading');
  assert.ok(env.book(YARD));assert.ok(env.view().venue.word.pieces.length);
});

test('content rules: the real catalogue and the fixtures pass, and each kind of mistake is found',()=>{
  assert.deepEqual(checkVenueWord(real,{missions:missionDefinitions}),[]);
  assert.deepEqual(checkVenueWord(checkedCatalogue(),{missions:defs}),[]);
  const wrong=(change,pattern,at=0)=>{
    const cat=checkedCatalogue();change(cat.cases[at]);
    const found=checkVenueWord(cat,{missions:defs}).map(row=>row.path+': '+row.message);
    assert.ok(found.some(line=>pattern.test(line)),pattern+' in '+JSON.stringify(found));
  };
  wrong(entry=>{entry.id='fixture-word';},/used twice/);
  wrong(entry=>{entry.clues[0].id='casting-fault';},/used twice/);
  wrong(entry=>{entry.clues[0].from='Nobody Here';},/not exactly one venue contact/);
  wrong(entry=>{entry.clues[0].from='Delenn';entry.years=[2050,2051];},/is at no venue in|speaks only in/);
  wrong(entry=>{entry.clues[0].about='';},/about: is required/);
  wrong(entry=>{entry.clues[0].tell=[];},/not for sale/);
  wrong(entry=>{entry.clues[0].when={case:{id:'no-such',is:'solved'}};},/does not exist/);
  wrong(entry=>{entry.needs=3;},/fewer than the clues/);
  wrong(entry=>{entry.answer.right=['atlantis'];},/cannot be picked/);
  wrong(entry=>{entry.answer.right=['zagros','brakir'];},/one id for each pick/);
  wrong(entry=>{entry.answer.picks[0].from='people';entry.answer.right=['Pesh Drom'];},/speaker of one of the clues/);
  wrong(entry=>{entry.answer.to='Sera Imani';},/given to a person/);
  wrong(entry=>{entry.answer.listeners=['Daro Sek'];},/names a person twice/,1);
  wrong(entry=>{entry.answer.warning='';},/what a wrong answer costs/);
  wrong(entry=>{entry.clues[1].rethink='“Try Zagros.”';},/gives the answer away/);
  wrong(entry=>{entry.clues[1].words='“He said: It rained at home. My mother baked bread.”';},/gives the answer away/,1);
  wrong(entry=>{entry.outcomes.late=undefined;},/outcomes\.late\.text: is required/);
  wrong(entry=>{entry.outcomes.right.prize=[{outfit:'coilgun',grade:'Elite Unique',story:'x'}];},/prize/);
  wrong(entry=>{entry.outcomes.right.access={stationId:'epsilon',zone:'attic'};},/unknown zone/);
  wrong(entry=>{entry.outcomes.near=[{picks:['zagros'],text:'x',note:'x'}];},/is the right answer/);
  wrong(entry=>{entry.answer.right=['order-lamp','order-lamp'];},/names a clue twice/,2);
  wrong(entry=>{entry.needs=1;},/must be at least 2/,2);
  wrong(entry=>{entry.answer.right=['order-lamp','yard-fuel'];},/cannot be picked/,2);
  wrong(entry=>{entry.answer.picks[0].threads='yes';},/threads/,2);
  wrong(entry=>{entry.answer.greeting=['Nobody Here'];},/not exactly one venue contact/,2);
  wrong(entry=>{entry.clues[0].when={case:{id:WORD,is:'missed',to:'Nessa Boyd'}};},/hears no answer/,2);
  const naming=checkedCatalogue();naming.cases[0].clues[1].words='“Zagros, or Brakir. One of the two.”';
  assert.deepEqual(checkVenueWord(naming,{missions:defs}),[],'the right place beside a wrong one is a fair clue');
  const mission={id:'m',requirements:{when:{case:{id:'nope',is:'solved'}}},nodes:{}};
  assert.ok(checkVenueWord(checkedCatalogue(),{missions:[...defs,mission]}).some(row=>/names case 'nope'/.test(row.message)));
});

test('a pick from clues offers this case’s clues only, thread pieces when it says so, and no clue twice',()=>{
  const env=setup().hear('yard-heading','order-crate','order-lamp').at('station'),card=()=>env.view().venue.word.answers.find(row=>row.case===ORDER&&row.to==='Daro Sek');
  const thread=real.venueWord.find(piece=>piece.thread),say=(...picks)=>env.order({action:'wordAnswer',case:ORDER,picks,to:'Daro Sek'});
  env.pilot.account.word.held[thread.id]={at:2258};
  assert.deepEqual(card().picks,['First:','Then:'].map(ask=>({ask,options:[{id:'order-crate',label:'A crate'},{id:'order-lamp',label:'A lamp'}],once:true})));
  for(const bad of [['order-lamp','order-lamp'],['yard-heading','order-crate'],['order-lamp',thread.id],['order-lamp','order-rope']])assert.equal(say(...bad),false,bad.join());
  env.region.wordCatalogue.cases.find(entry=>entry.id===ORDER).answer.picks[0].threads=true;
  assert.ok(card().picks[0].options.some(option=>option.id===thread.id));assert.equal(card().picks[1].options.length,2);
  assert.equal(say('order-lamp','order-crate'),true);assert.ok(env.is(ORDER,'right'));
});

test('everybody who would listen has one and the same tag from the first clue until it is over, and a greeting that is a clue stays',()=>{
  const env=setup().hear('order-crate').at('station'),tags=()=>['Daro Sek','Sera Imani'].map(name=>env.view().venue.cast.find(row=>row.name===name)?.reason);
  const says=()=>env.view().venue.word.greet?.['Daro Sek']?.text;
  env.region.wordCatalogue.reactions=[...real.reactions,{id:'daro-chat',from:'Daro Sek',text:'“Nice day.”'}];
  assert.deepEqual(tags(),['might listen','might listen'],'with one clue of two, and although Sera has more to tell');
  assert.equal(says(),undefined,'his own greeting stays');
  env.region.wordCatalogue.reactions.push({id:'daro-case',from:'Daro Sek',when:{case:{id:ORDER,is:'missed'}},text:'“Still looking?”'});
  assert.equal(says(),undefined);
  env.hear('order-lamp').at('station');
  assert.deepEqual(tags(),['might listen','might listen']);
  const say=(to,...picks)=>env.order({action:'wordAnswer',case:ORDER,picks,to}),missed=to=>testMissionPredicate({case:{id:ORDER,is:'missed',to}},env.region.missionGraph,{personal:personalWithPull(env.pilot.account)});
  assert.equal(missed('Sera Imani'),false);
  assert.equal(say('Sera Imani','order-lamp','order-crate'),true);assert.deepEqual([missed('Sera Imani'),missed('Daro Sek')],[true,false]);
  assert.equal(says(),'“Still looking?”','a reaction to this very case may speak');
  env.leave();say('Daro Sek','order-crate','order-lamp');env.leave();say('Sera Imani','order-crate','order-lamp');
  assert.deepEqual(env.word().cases[ORDER].missedTo,['Sera Imani','Daro Sek'],'each name once');
  env.leave();assert.equal(say('Daro Sek','order-lamp','order-crate'),true);
  assert.deepEqual([missed('Sera Imani'),env.is(ORDER,'late')],[true,true],'still remembered once solved');
  assert.ok(!tags().includes(undefined),'nobody walks out before the pilot leaves');
  env.leave();assert.ok(!tags().includes('might listen'));assert.equal(says(),'“Still looking?”');
  assert.throws(()=>validateMissionPredicate({case:{id:'x',is:'open',to:'Daro Sek'}}),/belongs to missed/);
});

test('an answer in a mission that a case opens says what is missing',()=>{
  const locked={id:'tell',label:'Tell them',when:{case:{id:YARD,is:'solved'}},requirement:'Somebody knows where the yard is.'};
  const problems=choices=>checkVenueWord(checkedCatalogue(),{missions:[...defs,{id:'m',nodes:{fork:{choices}}}]}).map(row=>row.message).join();
  assert.equal(problems([locked,{id:'go',label:'Go'}]),'');
  assert.match(problems([{...locked,requirement:undefined},{id:'go',label:'Go'}]),/needs a requirement text/);
  assert.match(problems([locked]),/must stay open/);
});

// The sweep: every case, real and fixture, can be heard, asked about again and solved through missionOrder at the ports its people sit at.
test('case sweep: every clue and hint can be had, and the right answer is accepted, at the ports the case names',t=>{
  const problems=[],unstaged=[];
  for(const entry of [...real.cases,...fixtureCases]){
    const env=setup('station',{year:entry.years[0]});env.region.wordCatalogue={...real,cases:[...real.cases,...fixtureCases]};
    for(const clue of entry.clues){
      let done=false;
      for(let year=entry.years[0];year<=entry.years[1]&&!done;year++){env.region.missionGraph.year=year;env.at(whereIs(clue.from).portId);done=env.order({action:'wordHear',piece:clue.id});}
      // `opens` and `when` may need story state that no sweep stages: held by hand then, and named in the output.
      if(!done&&(entry.opens||clue.when)){unstaged.push(clue.id);env.pilot.account.word=sanitizeWord({...env.word(),held:{...env.word().held,[clue.id]:{at:entry.years[0]}},cases:{[entry.id]:{tries:0,hints:[],at:entry.years[0]}}});}
      else if(!done)problems.push(entry.id+'/'+clue.id+': cannot be heard from '+clue.from);
    }
    const years=[...Array(entry.years[1]-entry.years[0]+1).keys()].map(step=>entry.years[0]+step);
    const inSome=fields=>years.some(year=>{env.region.missionGraph.year=year;return env.order(fields);});
    env.at(whereIs(entry.clues[0].from).portId);
    if(!inSome({action:'wordRethink',case:entry.id,clue:entry.clues[0].id}))problems.push(entry.id+': no hint from '+entry.clues[0].from);
    if(entry.answer.where==='person')env.at(whereIs(entry.answer.to).portId);
    const proof=entry.answer.right.filter((id,index)=>entry.answer.picks[index].from==='clues'&&!env.word().held[id]);
    if(proof.length)env.pilot.account.word=sanitizeWord({...env.word(),held:{...env.word().held,...Object.fromEntries(proof.map(id=>[id,{at:entry.years[0]}]))}});
    if(!inSome({action:'wordAnswer',case:entry.id,picks:entry.answer.right,...(entry.answer.to&&{to:entry.answer.to})})||!env.is(entry.id,'right'))problems.push(entry.id+': the right answer is refused');
  }
  if(unstaged.length)t.diagnostic('held by hand: '+unstaged.join(', '));
  assert.deepEqual(problems,[]);
});
