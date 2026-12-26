// Word of mouth follow-ups: slim Journal, taker years, told threads, tip sets, real tip shapes, tipAsked across a reconnect.
import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {defaultWordCatalogue as real,tipSetFor,speciesKey} from './venue-word-core.mjs';
import {joinWordJournal} from './venue-word-join.mjs';
import {checkVenueWord} from './venue-word-validation.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {personalWithPull} from './pull.mjs';
import {wordTick} from './venue-word-settle.mjs';
import {makeTip,tipHolds} from './venue-tips.mjs';
import {distances} from './fleet-transport.mjs';
import {peekWord} from './word-state.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {whereIs} from './venue-word-where.mjs';

const defs=[...missionDefinitions];
function setup(portId='station',{year=2258,catalogue}={}){
  const region=createRegion(),w=region.get('epsilon');attachMissionRewardAdapter(region);region.missionOnline=new Set();if(catalogue)region.wordCatalogue=catalogue;
  addPilot(w,'p','Pilot');const pilot=w.pilots.get('p');pilot.legalId='seat-p';Object.assign(pilot,{docked:true,portId});region.missionOnline.add('seat-p');
  initializeMissionSystem(region,defs);region.missionGraph.year=year;
  return {region,pilot,order:fields=>missionOrder(region,pilot,fields,defs),view:()=>missionSystemView(region,pilot,defs)};
}
const dock=(env,portId)=>Object.assign(env.pilot,{docked:true,portId});

test('real content: holding every piece adds only a few KB to the seat, and the join gives the Journal its text back',()=>{
  const env=setup(),bare=JSON.stringify(env.view()).length;
  env.pilot.account.word={held:Object.fromEntries(real.venueWord.map(piece=>[piece.id,{at:piece.years?.[0]??2258}])),primers:real.primers.map(primer=>primer.id),
    threads:Object.fromEntries(real.wordThreads.flatMap(thread=>thread.chapters.map(row=>[thread.id+':'+row.chapter,'Michael Garibaldi'])))};
  const view=env.view(),full=JSON.stringify(view).length,word=JSON.stringify(view.word).length;
  console.log('word block '+word+' bytes; seat '+bare+' -> '+full+' bytes ('+real.venueWord.length+' pieces, '+real.primers.length+' primers)');
  assert.ok(full-bare<12000,'added '+(full-bare)+' bytes');
  assert.ok(full<64*1024);
  const joined=joinWordJournal(view.word,real);
  assert.equal(joined.held.length,real.venueWord.length);
  assert.ok(joined.held.every(row=>row.title&&row.note));
  assert.equal(joined.whos.length,real.primers.length);
  // unknown ids from another version are skipped, never thrown
  assert.doesNotThrow(()=>joinWordJournal({year:2258,held:{'no-such-piece':{}},threads:{'x:9':{}},primers:['gone']},real));
  assert.equal(joinWordJournal({year:2258,held:{'no-such-piece':{}},threads:{},primers:[]},real).held.length,0);
});

const years=[{to:'Daro Sek',label:'l',wants:'Daro wants it.',reply:'r',credits:5,years:[2258,2258]},{to:'Pava Astini',label:'l',wants:'Pava wants it.',reply:'r',credits:5,years:[2258,2259]}];
const fixture={
  venueWord:[
    {id:'p1',title:'P1',from:'Sera Imani',years:[2258,2259],ask:'a',text:'t',why:'w',note:'n',tell:years},
    {id:'p2',title:'P2',from:'Sera Imani',until:{yearAtLeast:2259},ask:'a',text:'t',why:'w',note:'n',tell:[years[0]]},
    {id:'t1',title:'T1',from:'Sera Imani',thread:'th',chapter:1,ask:'a',text:'t',why:'w',note:'n'},
  ],
  wordThreads:[{id:'th',title:'Thread',chapters:[{chapter:1,intro:'i',done:'d',years:[2258,2258],tell:[{to:'Michael Garibaldi',label:'l',wants:'w',reply:'r',credits:9}]}]}],
  primers:[],reactions:[],tipLines:{human:{quiet:['Quiet.']},league:{shortage:['League {goods}.'],quiet:['League quiet.']},centauri:{quiet:['Centauri quiet.']}},
};
test('takers have years, when and until; a piece past its own years or until cannot be told but stays in the Journal; closes is shown only with two open takers',()=>{
  const env=setup('station',{catalogue:fixture});
  env.order({action:'wordHear',piece:'p1'});
  const first=env.view().venue.word.tells;
  assert.equal(first.find(row=>row.to==='Daro Sek').closes,true,'Daro and Pava are both open in 2258 (Pava is elsewhere, so only Daro shows here)');
  assert.deepEqual(env.view().word.held.p1.o,['Daro Sek','Pava Astini']);
  env.region.missionGraph.year=2259;
  assert.deepEqual(env.view().word.held.p1.o,['Pava Astini'],'Daro’s years have passed');
  assert.equal(env.order({action:'wordTell',piece:'p1',to:'Daro Sek'}),false);
  assert.equal(env.view().venue.word.tells?.some(row=>row.to==='Daro Sek')??false,false);
  env.region.missionGraph.year=2260;
  assert.equal(env.order({action:'wordTell',piece:'p1',to:'Daro Sek'}),false,'the piece’s own years are over');
  assert.ok(peekWord(env.pilot.account).held.p1,'still held');
  const quiet=joinWordJournal(env.view().word,fixture).held.find(row=>row.id==='p1');
  assert.equal(quiet.quiet,true);assert.deepEqual(quiet.wants,[]);
  // a piece with an `until` that holds is closed
  const late=setup('station',{year:2258,catalogue:fixture});late.order({action:'wordHear',piece:'p2'});
  assert.equal(late.order({action:'wordTell',piece:'p2',to:'Daro Sek'}),true);
  const closed=setup('station',{year:2258,catalogue:fixture});closed.order({action:'wordHear',piece:'p2'});closed.region.missionGraph.year=2259;
  assert.equal(closed.order({action:'wordTell',piece:'p2',to:'Daro Sek'}),false,'until');
  assert.equal(closed.view().venue.word.tells?.length??0,0);
  // a thread chapter past its years cannot be told
  const thread=setup('station',{year:2258,catalogue:fixture});thread.order({action:'wordHear',piece:'t1'});
  thread.region.missionGraph.year=2259;
  assert.equal(thread.order({action:'wordTell',thread:'th',chapter:1,to:'Michael Garibaldi'}),false);
});

test('a told thread chapter answers wordTold with its key, and both validators know the key',()=>{
  const env=setup('station',{catalogue:fixture});
  env.order({action:'wordHear',piece:'t1'});
  assert.equal(env.order({action:'wordTell',thread:'th',chapter:1,to:'Michael Garibaldi'}),true);
  const ctx=pilot=>({standing:{},personal:personalWithPull(pilot.account),groups:{},cargo:{}});
  assert.equal(testMissionPredicate({wordTold:{id:'th:1',to:'Michael Garibaldi'}},{},ctx(env.pilot)),true);
  assert.equal(testMissionPredicate({wordTold:{id:'th:1',to:'Daro Sek'}},{},ctx(env.pilot)),false);
  const mission=choice=>({nodes:{n:{at:{portId:'station',systemId:'epsilon'},choices:[{id:'x',when:choice,requirement:'r'},{id:'y'}]}},id:'m'});
  assert.ok(checkVenueWord(fixture,{missions:[mission({wordTold:{id:'th:1'}})]}).every(problem=>!/not a piece or a thread/.test(problem.message)));
  assert.ok(checkVenueWord(fixture,{missions:[mission({wordTold:{id:'th:9'}})]}).some(problem=>/not a piece or a thread/.test(problem.message)));
  // mission-graph: a real mission with a real thread key validates; an unknown key does not
  const realKey=real.wordThreads[0].id+':'+real.wordThreads[0].chapters[0].chapter;
  const base=structuredClone(defs.find(item=>item.id==='ch1-firing-line')),node=Object.values(base.nodes).find(row=>row.choices?.length>1);
  const withWhen=when=>{const copy=structuredClone(base),target=Object.values(copy.nodes).find(row=>row.choices?.length>1);target.choices[0].when=when;return copy;};
  assert.ok(node);
  assert.doesNotThrow(()=>validateMissionDefinitions([withWhen({wordTold:{id:realKey}})]));
  assert.throws(()=>validateMissionDefinitions([withWhen({wordTold:{id:'nonsense:9'}})]),/unknown word/);
});

test('tip sets: Centauri men and women share one set; Markab and Vree fall back to the League, then to humans',()=>{
  assert.equal(speciesKey({species:'Centauri woman'}),'centauri');assert.equal(speciesKey({species:'Centauri man'}),'centauri');
  assert.equal(speciesKey({species:'Markab'}),'markab');assert.equal(speciesKey({species:'Vree'}),'vree');
  assert.equal(tipSetFor(fixture,{species:'Centauri man'}),fixture.tipLines.centauri);
  assert.equal(tipSetFor(fixture,{species:'Markab'}),fixture.tipLines.league);
  assert.equal(tipSetFor(fixture,{species:'Vree'}),fixture.tipLines.league);
  assert.equal(tipSetFor({tipLines:{human:{x:1},markab:{y:2}}},{species:'Markab'}).y,2);
  assert.equal(tipSetFor({tipLines:{human:{x:1}}},{species:'Vree'}).x,1,'no League set: humans');
  for(const person of ['Human','Narn','Centauri man','Centauri woman','Minbari','Drazi','Brakiri','Markab','Vree'])assert.ok(tipSetFor(real,{species:person}).quiet?.length||real.tipLines.human.quiet.length,person);
});

test('tips from real world state: a real prize runner, a real clash object, a real shortage; and tipAsked survives a reconnect',()=>{
  const env=setup();
  const region=env.region,reach=[...distances(region,env.pilot.account,'epsilon')].filter(([,count])=>count>=1&&count<=3).map(([id])=>id).sort();
  const prizeWorld=reach.map(id=>region.get(id)).find(world=>world.targets.some(target=>target.boardable&&target.hull>0));
  assert.ok(prizeWorld,'a real world within three jumps spawns a prize runner');
  const regular=whereIs('Sera Imani').contact;
  for(const world of region.values())if(world!==prizeWorld)world.targets=world.targets.filter(target=>!target.boardable);
  const prize=makeTip(region,region.get('epsilon'),env.pilot,region.missionGraph,real,regular);
  assert.equal(prize.kind,'prize');assert.equal(prize.systemId,prizeWorld.systemId);assert.ok(prizeWorld.targets.some(target=>target.name===prize.ship&&target.boardable));
  assert.equal(tipHolds(region,prize),true);
  // a clash as the fleet module builds it (world.clash starts idle) put live the way launchRouteClash does
  for(const world of region.values())world.targets=world.targets.filter(target=>!target.boardable);
  const clashWorld=region.get(reach[0]);
  assert.ok(clashWorld.clash&&clashWorld.clash.phase==='idle','the real world carries its own idle clash');
  Object.assign(clashWorld.clash,{phase:'live',elapsed:0,level:1,count:1,row:'real-row',center:{x:0,y:0,z:0},waveIds:[],endedAt:null,winner:undefined});
  const fighting=makeTip(region,region.get('epsilon'),env.pilot,region.missionGraph,real,regular);
  assert.equal(fighting.kind,'fighting');assert.equal(tipHolds(region,fighting),true);
  clashWorld.clash.endedAt=5;assert.equal(tipHolds(region,fighting),false);
  // tipAsked: one tip, a disconnect while docked and a rejoin with the saved account do not give a second one
  assert.equal(env.order({action:'wordTip'}),true);
  const saved=JSON.parse(JSON.stringify(env.pilot.account.word));
  assert.equal(saved.tipAsked,true);
  const back=setup();back.pilot.account.word=saved;
  wordTick(back.region,1);// docked: nothing clears it
  assert.equal(back.order({action:'wordTip'}),false,'no second tip for the same visit');
  Object.assign(back.pilot,{docked:false});wordTick(back.region,1);Object.assign(back.pilot,{docked:true,portId:'station'});
  assert.equal(back.order({action:'wordTip'}),true,'a new visit may ask again');
});

// ---------- review fixes ----------
const gift={to:'Daro Sek',label:'l',wants:'Daro wants it.',reply:'r',credits:5,standing:{faction:'narn',amount:5}};
const review={
  venueWord:[
    {id:'p1',title:'P1',from:'Sera Imani',ask:'a',text:'t',why:'w',note:'n',tell:[gift]},
    {id:'half-a',title:'Half A',from:'Sera Imani',ask:'a',text:'t',why:'w',note:'n',conflict:'half-b',settle:{systemId:'epsilon',hail:'h',note:'n',truth:true}},
    {id:'half-b',title:'Half B',from:'Nessa Boyd',years:[2258,2258],ask:'a',text:'t',why:'w',note:'n',conflict:'half-a',settle:{systemId:'epsilon',hail:'h',note:'n',truth:false}},
  ],
  wordThreads:[],primers:[],
  reactions:[{id:'old',from:'Sera Imani',when:{word:'p1'},text:'old news'},{id:'new',from:'Sera Imani',when:{word:'p1'},text:'new news'},
    {id:'news',from:'Daro Sek',when:{word:'p1'},text:'You heard.'}],
  tipLines:fixture.tipLines,
};
const reportsOf=env=>{const rows=[];env.region.onError=(error,info)=>rows.push(info.word);return rows;};

test('one malformed predicate leaves out only its own piece, taker or reaction; each is reported once, not on every view',()=>{
  const bad={all:'oops'};
  const cat={...review,venueWord:[{...review.venueWord[0],tell:[{...gift,to:'Daro Sek',when:bad},{...gift,to:'Pava Astini'}]},{id:'p9',title:'P9',from:'Sera Imani',until:bad,ask:'a',text:'t',why:'w',note:'n'},review.venueWord[1],review.venueWord[2]],
    reactions:[{id:'bad',from:'Sera Imani',when:bad,text:'x'},{id:'good',from:'Sera Imani',when:{word:'p1'},text:'fine'}]};
  const env=setup('station',{catalogue:cat}),errors=reportsOf(env);
  env.order({action:'wordHear',piece:'p1'});
  for(let i=0;i<15;i++)assert.doesNotThrow(()=>env.view());
  const view=env.view();
  assert.equal(view.venue.word.greet['Sera Imani'].id,'good','the good reaction still shows');
  assert.ok(view.venue.word.pieces.some(row=>row.id==='p1'),'the good piece still shows');
  assert.ok(view.word.held.p1,'the Journal still shows the piece');
  assert.deepEqual([...new Set(errors)].sort(),['piece:p9','reaction:bad','taker:p1:Daro Sek']);
  assert.equal(errors.length,3,'each id is reported once');
});

test('the validator runs the mission predicate rules over every when and until, and checks word ids and takers inside them',()=>{
  const problems=mutate=>{const cat=structuredClone(review);mutate(cat);return checkVenueWord(cat,{missions:[]}).map(row=>row.path+' '+row.message).join('\n');};
  assert.match(problems(cat=>{cat.reactions[0].when={all:'oops'};}),/reactions\[0\].*not a valid predicate/);
  assert.match(problems(cat=>{cat.venueWord[0].tell[0].until={nonsense:1};}),/tell\[0\]\.until.*not a valid predicate/);
  assert.match(problems(cat=>{cat.venueWord[0].until={bogus:true};}),/\.until.*not a valid predicate/);
  assert.match(problems(cat=>{cat.reactions[0].when={word:'zzz'};}),/names word 'zzz'/);
  assert.match(problems(cat=>{cat.reactions[0].when={wordTold:{id:'p1',to:'Nobody'}};}),/not one of its takers/);
  assert.doesNotMatch(problems(cat=>{cat.reactions[0].when={wordTold:{id:'p1',to:'Daro Sek'}};}),/valid predicate|names word|not one of/);
});

test('the Journal says who holds the other half, and that it was never heard once it can no longer be; the gate is only for two halves',()=>{
  const env=setup('station',{catalogue:review});
  env.order({action:'wordHear',piece:'half-a'});
  let slim=env.view().word,row=joinWordJournal(slim,review).held[0];
  assert.equal(row.conflict.heard,false);assert.equal(row.conflict.other.name,'Nessa Boyd');assert.ok(row.conflict.other.place,'says where');assert.equal(row.conflict.lost,undefined);
  env.region.missionGraph.year=2259;// Nessa's half has run out of years
  slim=env.view().word;assert.equal(slim.held['half-a'].g,1);
  row=joinWordJournal(slim,review).held[0];assert.equal(row.conflict.lost,true);assert.equal(row.conflict.other,undefined);
  const both=setup('station',{catalogue:review});both.pilot.account.word={held:{'half-a':{at:2258,settled:false},'half-b':{at:2258,settled:false}}};
  assert.equal(both.view().word.held['half-a'].g,undefined);
  assert.equal(joinWordJournal(both.view().word,review).held[0].conflict.other,undefined);
});

test('the Journal screen: one half held names the holder with no recorder text and no gate; the lost half says so; two halves send you to the gate',async()=>{
  const {renderWordJournal}=await import('../../apps/client/word-journal-ui.js');
  const pair=real.venueWord.find(piece=>piece.conflict),other=real.venueWord.find(piece=>piece.id===pair.conflict);
  const draw=held=>{
    const texts=[],buttons=[],line=(parent,tag,text)=>{if(text)texts.push(text);return {};},nav=(parent,spec,label)=>buttons.push(label);
    renderWordJournal({replaceChildren(){}},{year:2258,held,threads:{},primers:[]},{line,navigateButton:nav,disclosure:()=>({})});
    return {text:texts.join(' | '),buttons};
  };
  const one=draw({[pair.id]:{u:1}});
  assert.match(one.text,new RegExp(other.from.replace(/[()]/g,'')));assert.doesNotMatch(one.text,/Hold near the gate|recorder/);
  assert.ok(one.buttons.some(label=>label==='Navigate to '+other.from),'navigates to who has the other side');
  assert.equal(one.buttons.some(label=>/Navigate to [A-Za-z_ ]*(gate|Gate)/.test(label)),false);
  assert.match(draw({[pair.id]:{u:1,g:1}}).text,/other side was never heard/);
  const two=draw({[pair.id]:{u:1},[other.id]:{u:1}});
  assert.match(two.text,/Hold near the gate/);
});

test('a card shows the standing the pilot will really get, and the payment uses the same number; a spent year says so plainly',()=>{
  for(const [earned,shown,paid] of [[0,5,5],[4,2,2],[6,undefined,0]]){
    const env=setup('station',{catalogue:review});
    env.pilot.account.word={held:{p1:{at:2258}},earned:{year:2258,standing:{narn:earned}}};
    dock(env,'station');
    const row=env.view().venue.word.tells.find(entry=>entry.piece==='p1'),before=env.pilot.account.missionStanding?.narn??0;
    assert.equal(row.standing?.amount,shown,'view, earned '+earned);
    assert.equal(row.capped,earned>0?'narn':undefined);
    assert.equal(env.order({action:'wordTell',piece:'p1',to:'Daro Sek'}),true);
    assert.equal((env.pilot.account.missionStanding?.narn??0)-before,paid,'payment, earned '+earned);
  }
});

test('somebody with an unseen reaction waiting counts as a reason to be in the room',()=>{
  const env=setup('station',{catalogue:review});
  const member=()=>env.view().venue.cast.find(entry=>entry.name==='Daro Sek');
  env.order({action:'wordHear',piece:'p1'});
  assert.equal(member()?.reason,'wants to hear it','Daro is here for the card');
  env.order({action:'wordTell',piece:'p1',to:'Daro Sek'});
  assert.equal(member()?.reason,'has news','the told card is gone, the reaction remains');
  env.order({action:'wordSeen',reaction:'news'});
  assert.notEqual(member()?.reason,'has news');
});

test('seeing the newest greeting also settles that person\'s older ones that fit, so they do not replay',()=>{
  const env=setup('station',{catalogue:review});
  env.order({action:'wordHear',piece:'p1'});
  const greet=()=>env.view().venue.word.greet?.['Sera Imani']?.id;
  assert.equal(greet(),'new');
  env.order({action:'wordSeen',reaction:'new'});
  assert.equal(greet(),undefined,'the older greeting does not come back');
  assert.ok(peekWord(env.pilot.account).seen.includes('old'));
});

test('a campaign replay room refuses every word order and sends no word view',()=>{
  const env=setup('station',{catalogue:review});
  env.order({action:'wordHear',piece:'p1'});
  assert.ok(env.view().venue.word);assert.ok(env.view().word);
  env.region.trainingReplay=true;
  const seen=peekWord(env.pilot.account);
  for(const order of [{action:'wordHear',piece:'half-a'},{action:'wordTell',piece:'p1',to:'Daro Sek'},{action:'wordTip'},{action:'wordSeen',reaction:'new'},{action:'wordTell',runId:'mission-1-x',piece:'p1',to:'Daro Sek'}])
    assert.equal(env.order(order),false,JSON.stringify(order));
  assert.deepEqual(peekWord(env.pilot.account),seen);
  const view=env.view();assert.equal(view.venue.word,undefined);assert.equal(view.word,undefined);
});

test('a refused word order is not cloned or saved; an accepted one is saved once',()=>{
  const env=setup('station',{catalogue:review});let saves=0;
  const send=fields=>missionOrder(env.region,env.pilot,fields,defs,()=>{saves++;});
  assert.equal(send({action:'wordHear',piece:'nope'}),false);assert.equal(send({action:'wordTell',piece:'p1',to:'Daro Sek'}),false);assert.equal(send({action:'wordSeen',reaction:'zzz'}),false);
  assert.equal(saves,0,'refused orders save nothing');
  assert.equal(env.pilot.account.word,undefined,'and do not even create the record');
  assert.equal(send({action:'wordHear',piece:'p1'}),true);assert.equal(saves,1);
});
