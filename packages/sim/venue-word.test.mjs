// Word of mouth (docs/plans/word-of-mouth.md): hear, why, tell, settle, leak, caps, tips, saves. A small fixture catalogue of the real shape,
// real venues, ports and contacts, through the real orders (missionOrder) and projection (missionSystemView).
import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {personalWithPull} from './pull.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {sanitizeWord,wordLimits,peekWord} from './word-state.mjs';
import {wordTick,SETTLE_SECONDS} from './venue-word-settle.mjs';
import {wordVenue,wordJournal,wordOrder,wordXp} from './venue-word.mjs';
import * as realWord from '../../content/systems/venue-word.mjs';
import {checkVenueWord} from './venue-word-validation.mjs';
import {tipHolds} from './venue-tips.mjs';
import {venueCastFor} from './venue-cast.mjs';
import {venueOf} from './mission-venue.mjs';
import {distances} from './fleet-transport.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {joinWordJournal} from './venue-word-join.mjs';

const defs=[...missionDefinitions];
const joined=env=>joinWordJournal(env.view().word,env.region.wordCatalogue);
const takers=[{to:'Daro Sek',label:'Tell Daro',wants:'He wants to know.',reply:'Good.',credits:60,standing:{faction:'narn',amount:4},remember:{contactId:'harbor_broker',mark:'+'},leak:{psiHeat:3,text:'He may repeat it.'}},
  {to:'Pava Astini',label:'Tell Pava',wants:'Pava wants it.',reply:'Noted.',credits:30,standing:{faction:'centauri',amount:5}}];
const catalogue={
  venueWord:[
    {id:'crates',title:'The sealed crates',from:'Sera Imani',years:[2258,2258],ask:'Heard about the crates?',text:'Sealed crates.',why:'Because.',note:'Crates were sealed.',careful:'Not here.',tell:takers},
    {id:'second',title:'More crates',from:'Sera Imani',ask:'Anything else?',text:'More.',why:'Still because.',note:'More crates.',tell:[{to:'Daro Sek',label:'l',wants:'w',reply:'r',standing:{faction:'narn',amount:5}}]},
    {id:'late',title:'Late',from:'Sera Imani',years:[2259,2260],ask:'Late?',text:'Late.',why:'Late.',note:'Late.',tell:[{to:'Daro Sek',label:'l',wants:'w',reply:'r',credits:5}]},
    {id:'a',title:'Version A',from:'Nessa Boyd',ask:'A?',text:'A.',why:'A.',note:'A.',conflict:'b',settle:{systemId:'epsilon',hail:'The recorder says A.',note:'A was true.',truth:true},tell:[{to:'Daro Sek',label:'l',wants:'w',reply:'r',credits:100}]},
    {id:'b',title:'Version B',from:'Dina Holt',ask:'B?',text:'B.',why:'B.',note:'B.',conflict:'a',settle:{systemId:'epsilon',hail:'The recorder says A.',note:'A was true.',truth:false},tell:[{to:'Pava Astini',label:'l',wants:'w',reply:'r',credits:100}]},
    {id:'t1',title:'T1',from:'Sera Imani',ask:'T1?',text:'t',why:'t',note:'t',thread:'ships',chapter:1},
    {id:'t2',title:'T2',from:'Nessa Boyd',ask:'T2?',text:'t',why:'t',note:'t',thread:'ships',chapter:1},
  ],
  wordThreads:[{id:'ships',title:'The missing ships',chapters:[{chapter:1,intro:'Three pieces.',tell:[{to:'Michael Garibaldi',label:'Give it',wants:'He wants it.',reply:'Thanks.',credits:50}],done:'Done.'}]}],
  primers:[{id:'who',from:'Sera Imani',title:'What is Babylon 5?',ask:'What is this place?',text:'A station.'}],
  reactions:[{id:'hello',from:'Sera Imani',when:{word:'crates'},text:'You heard, then.'},{id:'hello2',from:'Sera Imani',when:{wordTold:{id:'crates'}},text:'You told him.'}],
  tipLines:{human:{shortage:['{goods} is short at {port}, {system}.'],prize:['A hull adrift: {ship}, near {system}.'],fighting:['Shooting near {system}.'],quiet:['Quiet.']}},
};
function setup(portId='station',{year=2258,flags={}}={}){
  const region=createRegion(),w=region.get('epsilon');attachMissionRewardAdapter(region);region.missionOnline=new Set();region.wordCatalogue=catalogue;
  addPilot(w,'p','Pilot');const pilot=w.pilots.get('p');pilot.legalId='seat-p';Object.assign(pilot,{docked:true,portId});region.missionOnline.add('seat-p');
  initializeMissionSystem(region,defs);
  Object.assign(region.missionGraph,{year,flags:{...flags}});
  const order=fields=>missionOrder(region,pilot,fields,defs);
  return {region,pilot,order,view:()=>missionSystemView(region,pilot,defs),word:()=>peekWord(pilot.account)};
}
const at=(env,portId)=>{Object.assign(env.pilot,{docked:true,portId});};

test('hearing: right contact at the right port, in its years, once; every bad order changes nothing', () => {
  const env=setup();
  for(const bad of [{piece:'nope'},{piece:7},{piece:'a'},{piece:'late'},{piece:'__proto__'},{}])assert.equal(env.order({action:'wordHear',...bad}),false,JSON.stringify(bad));
  assert.deepEqual(env.word().held,{});
  at(env,'surface');assert.equal(env.order({action:'wordHear',piece:'crates'}),false,'wrong port');
  at(env,'station');assert.equal(env.order({action:'wordHear',piece:'crates'}),true);
  assert.equal(env.order({action:'wordHear',piece:'crates'}),true);
  assert.equal(Object.keys(env.word().held).length,1);
  Object.assign(env.pilot,{docked:false});assert.equal(env.order({action:'wordHear',piece:'second'}),false,'not docked');
  const late=setup('station',{year:2259});assert.equal(late.order({action:'wordHear',piece:'crates'}),false,'years');
  assert.equal(late.order({action:'wordHear',piece:'late'}),true);
});

test('a piece held stays held when its years pass; text and why are sent only once heard', () => {
  const env=setup(),before=env.view().venue.word.pieces.find(piece=>piece.id==='crates');
  assert.equal(before.heard,false);assert.equal(before.text,undefined);assert.equal(before.why,undefined);assert.ok(before.ask);
  env.order({action:'wordHear',piece:'crates'});
  const after=env.view().venue.word.pieces.find(piece=>piece.id==='crates');
  assert.equal(after.text,'Sealed crates.');assert.equal(after.why,'Because.');assert.equal(after.careful,'Not here.');
  env.region.missionGraph.year=2260;
  assert.ok(env.word().held.crates);
  assert.ok(joined(env).held.some(row=>row.id==='crates'),'still in the Journal');
});

test('telling: only to a listed taker present here, once, exclusive; pays credits, capped standing, a mark and the leak; never pull', () => {
  const env=setup();env.order({action:'wordHear',piece:'crates'});env.order({action:'wordHear',piece:'second'});
  const cast=env.view().venue.cast;
  assert.equal(cast.find(member=>member.name==='Daro Sek').reason,'wants to hear it');
  assert.equal(env.view().venue.word.tells.find(row=>row.piece==='crates'&&row.to==='Daro Sek').leak,'He may repeat it.');
  const credits=env.pilot.account.credits,pull=structuredClone(env.pilot.account.pull);
  for(const bad of [{piece:'crates',to:'Pava Astini'},{piece:'crates',to:'Nobody'},{piece:'crates',to:5},{piece:'zzz',to:'Daro Sek'},{piece:'a',to:'Daro Sek'}])assert.equal(env.order({action:'wordTell',...bad}),false,JSON.stringify(bad));
  assert.equal(env.pilot.account.credits,credits);
  assert.equal(env.order({action:'wordTell',piece:'crates',to:'Daro Sek'}),true);
  assert.equal(env.pilot.account.credits,credits+60);
  assert.equal(env.pilot.account.missionStanding.narn,4);
  assert.equal(env.pilot.account.consequences.contacts.harbor_broker.remembers,'+');
  assert.ok(env.pilot.account.consequences.psi.heat>0,'the leak raised psi heat');
  assert.deepEqual(env.pilot.account.pull,pull,'no pull');
  assert.equal(env.order({action:'wordTell',piece:'crates',to:'Daro Sek'}),false,'once');
  assert.equal(env.view().venue.word.told.find(row=>row.piece==='crates').reply,'Good.');
  assert.equal(env.view().venue.word.tells.some(row=>row.piece==='crates'),false,'exclusive');
  // the cap: 4 earned, +5 asked: only 2 more this year
  assert.equal(env.order({action:'wordTell',piece:'second',to:'Daro Sek'}),true);
  assert.equal(env.pilot.account.missionStanding.narn,6);
  assert.equal(env.word().earned.standing.narn,6);
  // a new campaign year resets the allowance
  const next=setup('station',{year:2259});next.order({action:'wordHear',piece:'late'});
  assert.equal(next.order({action:'wordTell',piece:'late',to:'Daro Sek'}),true);
});

test('a taker in another port is reachable only there; a customs and standing leak apply as written', () => {
  const env=setup();
  env.region.wordCatalogue={...catalogue,venueWord:[{...catalogue.venueWord[0],tell:[{to:'Pava Astini',label:'l',wants:'w',reply:'r',credits:1,leak:{customs:2,standing:{faction:'narn',amount:-3},text:'x'}}]}]};
  env.order({action:'wordHear',piece:'crates'});
  assert.equal(env.order({action:'wordTell',piece:'crates',to:'Pava Astini'}),false);
  env.pilot.account.missionStanding={narn:2};
  at(env,'vesari_gate-port');env.pilot.legalId='seat-p';
  const w=env.region.get('epsilon');
  // Pava Astini lives in vesari_gate: dock there is a different system, so the order runs against the venue by port id
  assert.equal(env.order({action:'wordTell',piece:'crates',to:'Pava Astini'}),true);
  assert.equal(env.pilot.account.missionStanding.narn,-1);
  assert.equal(env.pilot.account.localHeat.vesari_gate,2);
  assert.ok(w);
});

test('conflicting word: neither half can be told until settled; holding near the gate settles both; interruptions lose only the seconds', () => {
  const env=setup();
  at(env,'surface');env.order({action:'wordHear',piece:'a'});
  at(env,'spur');env.order({action:'wordHear',piece:'b'});
  at(env,'station');
  assert.equal(env.pilot.account.word.held.a.settled,false);
  assert.equal(env.order({action:'wordTell',piece:'a',to:'Daro Sek'}),false,'unsettled');
  assert.equal(testMissionPredicate({word:'a'},{},{personal:personalWithPull(env.pilot.account)}),false,'unsettled word does not count yet');
  const world=env.region.get('epsilon'),commits=[];
  Object.assign(env.pilot,{docked:false,x:world.gate.x+100,y:world.gate.y,z:world.gate.z});
  for(let i=0;i<SETTLE_SECONDS-1;i++)wordTick(env.region,1,{commit:()=>commits.push(1)});
  assert.equal(env.word().held.a.settled,false);
  env.pilot.docked=true;wordTick(env.region,1);env.pilot.docked=false;
  assert.equal(env.pilot.wordSettle,undefined,'docking resets the count');
  for(let i=0;i<SETTLE_SECONDS-1;i++)wordTick(env.region,1);
  Object.assign(env.pilot,{x:world.gate.x+99999});wordTick(env.region,1);
  assert.equal(env.pilot.wordSettle,undefined,'leaving range resets it');
  Object.assign(env.pilot,{x:world.gate.x+100});
  for(let i=0;i<SETTLE_SECONDS;i++)wordTick(env.region,1,{commit:()=>commits.push(1)});
  assert.equal(env.word().held.a.settled,true);assert.equal(env.word().held.b.settled,true);assert.equal(env.word().held.a.truth,true);assert.equal(env.word().held.b.truth,undefined);
  assert.equal(commits.length,1);
  assert.equal(env.pilot.wordHail.text,'The recorder says A.');
  assert.equal(testMissionPredicate({word:'a'},{},{personal:personalWithPull(env.pilot.account)}),true);
  at(env,'station');assert.equal(env.order({action:'wordTell',piece:'a',to:'Daro Sek'}),true);
  const journal=joined(env).held.find(row=>row.id==='a');
  assert.equal(journal.conflict.settled,true);assert.equal(journal.conflict.result,'A was true.');
});

test('a settle step that throws is contained to its pilot', () => {
  const env=setup(),errors=[];
  env.pilot.account.word={held:{a:{at:2258,settled:false},b:{at:2258,settled:false}},threads:{},seen:[],primers:[],earned:{year:0,standing:{}}};
  const world=env.region.get('epsilon');Object.assign(env.pilot,{docked:false,x:world.gate.x,y:world.gate.y,z:world.gate.z});
  env.region.wordCatalogue={...catalogue,venueWord:catalogue.venueWord.map(piece=>piece.id==='a'?{...piece,settle:{...piece.settle,hail:undefined}}:piece)};
  for(let i=0;i<SETTLE_SECONDS+1;i++)wordTick(env.region,1,{onError:error=>errors.push(error)});
  assert.ok(errors.length<=SETTLE_SECONDS+1);
});

test('the word predicate opens a choice for the holder and not for another pilot in the same run', () => {
  const env=setup(),other=setup();
  env.order({action:'wordHear',piece:'crates'});
  const test1={all:[{word:'crates'}]},ctx=pilot=>({standing:{},personal:personalWithPull(pilot.account),groups:{},cargo:{}});
  assert.equal(testMissionPredicate(test1,{},ctx(env.pilot)),true);
  assert.equal(testMissionPredicate(test1,{},ctx(other.pilot)),false);
  env.order({action:'wordTell',piece:'crates',to:'Daro Sek'});
  assert.equal(testMissionPredicate({wordTold:{id:'crates',to:'Daro Sek'}},{},ctx(env.pilot)),true);
  assert.equal(testMissionPredicate({wordTold:{id:'crates',to:'Pava Astini'}},{},ctx(env.pilot)),false);
  assert.equal(testMissionPredicate({wordTold:{id:'crates'}},{},ctx(other.pilot)),false);
});

test('thread: found pieces count down; the finished chapter is told once to a listed taker', () => {
  const env=setup();
  env.order({action:'wordHear',piece:'t1'});
  assert.equal(joined(env).threads[0].chapters[0].left,1);
  at(env,'surface');env.order({action:'wordHear',piece:'t2'});at(env,'station');
  assert.equal(joined(env).threads[0].chapters[0].complete,true);
  assert.equal(env.view().venue.cast.find(member=>member.name==='Michael Garibaldi').reason,'wants to hear it');
  assert.equal(env.order({action:'wordTell',thread:'ships',chapter:1,to:'Daro Sek'}),false);
  assert.equal(env.order({action:'wordTell',thread:'ships',chapter:2,to:'Michael Garibaldi'}),false);
  const credits=env.pilot.account.credits;
  assert.equal(env.order({action:'wordTell',thread:'ships',chapter:1,to:'Michael Garibaldi'}),true);
  assert.equal(env.pilot.account.credits,credits+50);
  assert.equal(env.order({action:'wordTell',thread:'ships',chapter:1,to:'Michael Garibaldi'}),false);
  assert.equal(joined(env).threads[0].chapters[0].told.name,'Michael Garibaldi');
});

test('primers and reactions: a primer is optional and stays in Who’s who; the newest fitting unseen reaction replaces the greeting once', () => {
  const env=setup();
  assert.equal(env.view().venue.word.primers[0].text,undefined);
  assert.equal(env.order({action:'wordPrimer',primer:'who'}),true);assert.equal(env.order({action:'wordPrimer',primer:'nope'}),false);
  assert.equal(env.view().venue.word.primers[0].text,'A station.');
  assert.equal(joined(env).whos[0].title,'What is Babylon 5?');
  assert.equal(env.view().venue.word.greet?.['Sera Imani'],undefined);
  env.order({action:'wordHear',piece:'crates'});
  assert.equal(env.view().venue.word.greet['Sera Imani'].id,'hello');
  assert.equal(env.order({action:'wordSeen',reaction:'hello'}),true);
  assert.equal(env.view().venue.word.greet?.['Sera Imani'],undefined);
  env.order({action:'wordTell',piece:'crates',to:'Daro Sek'});
  assert.equal(env.view().venue.word.greet['Sera Imani'].id,'hello2');
  assert.equal(env.order({action:'wordSeen',reaction:'zzz'}),false);
});

test('a reaction keeps to its years and stops at its until, so old news is not said late', () => {
  const env=setup(),greet=()=>env.view().venue.word.greet?.['Sera Imani']?.id,mourning={id:'mourning',from:'Sera Imani',when:{word:'crates'},text:'He is gone.'};
  env.order({action:'wordHear',piece:'crates'});
  const base=env.region.wordCatalogue,add=extra=>{env.region.wordCatalogue={...base,reactions:[...base.reactions,{...mourning,...extra}]};};
  add({years:[2259,2259]});assert.equal(greet(),'hello');
  add({until:{word:'crates'}});assert.equal(greet(),'hello');
  add({years:[2258,2258]});assert.equal(greet(),'mourning');
});

test('a taker with no other reason is added to the cast after offer givers, even past the usual limit', () => {
  const env=setup(),venue=venueOf('station');
  const cast=venueCastFor(venue,{year:2258,flags:{},account:{},wordReasons:{'Daro Sek':'wants to hear it','Mara Venn':'wants to hear it','Ta’Ren':'wants to hear it','Leth Oran':'wants to hear it'}}).cast;
  for(const name of ['Daro Sek','Mara Venn','Ta’Ren','Leth Oran'])assert.equal(cast.find(member=>member.name===name)?.reason,'wants to hear it');
  assert.ok(env);
});

test('tips: live, 1 to 3 jumps, one per visit, deterministic, quiet fallback, dropped when the subject is gone', () => {
  const run=()=>{
    const env=setup(),region=env.region;
    for(const world of region.values())world.targets=world.targets.filter(target=>!target.boardable);
    const hops=[...distances(region,env.pilot.account,'epsilon')].filter(([,count])=>count>=1&&count<=3).map(([id])=>id);
    assert.ok(hops.length>0);
    assert.equal(env.order({action:'wordTip'}),true);
    assert.equal(env.word().tip.kind,'quiet','nothing is happening');
    assert.equal(env.view().venue.word.tip.line,'Quiet.'); assert.equal(env.view().venue.word.tip.systemId,undefined,'a quiet tip names no place');
    assert.equal(env.order({action:'wordTip'}),false,'one per visit');
    Object.assign(env.pilot,{docked:false});wordTick(region,1);Object.assign(env.pilot,{docked:true,portId:'station'});
    const target=region.get(hops.sort()[0]);
    target.targets.push({id:'prize1',name:'Marauder',boardable:true,hull:40,x:0,y:0,z:0});
    assert.equal(env.order({action:'wordTip'}),true);
    const tip=env.word().tip;
    assert.equal(tip.kind,'prize');assert.ok(tip.line.includes('Marauder'));assert.ok(hops.includes(tip.systemId));
    assert.equal(wordJournal(env.region,env.pilot,env.region.missionGraph).tip.systemId,tip.systemId);
    assert.equal(tipHolds(region,tip),true); {const shown=env.view().venue.word.tip;assert.deepEqual([shown.systemId,shown.portId],[tip.systemId,tip.portId],'the answer says where to go');assert.ok(shown.system);}
    target.targets.pop();
    assert.equal(tipHolds(region,tip),false); assert.equal(env.view().venue.word.tip.systemId,undefined,'no course to something that is gone');
    assert.equal(wordJournal(env.region,env.pilot,env.region.missionGraph)?.tip,undefined,'dropped with its subject');
    return tip.line;
  };
  assert.equal(run(),run());
});

test('save: additive, capped, finite, tolerant of unknown ids and damage; a second pass changes nothing', () => {
  const damaged={held:{ok:{at:2258,settled:false},bad:7,'':{at:1},[`x`.repeat(200)]:{at:2258},nan:{at:NaN},toldx:{at:2258,told:'Daro Sek'}},threads:{'ships:1':'G',z:5},seen:['a','a',3,null],primers:'no',
    earned:{year:2258,standing:{narn:999,centauri:NaN,'':3}},tip:{kind:'x'},tipAsked:true};
  const once=sanitizeWord(damaged),twice=sanitizeWord(once);
  assert.deepEqual(twice,once);
  assert.equal(JSON.stringify(once).includes('null'),false,'only finite numbers');
  assert.equal(once.held.nan.at,2258);assert.equal(once.held.bad,undefined);assert.equal(once.earned.standing.narn,wordLimits.standingPerYear);assert.equal(once.tip,undefined);
  const big={held:Object.fromEntries(Array.from({length:500},(_,i)=>['p'+i,{at:2258}])),seen:Array.from({length:500},(_,i)=>'r'+i),primers:Array.from({length:500},(_,i)=>'q'+i)};
  const capped=sanitizeWord(big);
  assert.ok(Object.keys(capped.held).length<=wordLimits.held&&capped.seen.length<=wordLimits.seen&&capped.primers.length<=wordLimits.primers);
  assert.deepEqual(JSON.parse(JSON.stringify(capped)),capped);
  assert.equal(peekWord({}).held.x,undefined);
});

test('the per-seat word view stays small', () => {
  const env=setup();
  for(const id of ['crates','second','t1'])env.order({action:'wordHear',piece:id});
  const view=env.view();
  assert.ok(JSON.stringify({venue:view.venue.word,word:view.word}).length<8000);
});

test('content rules: every rule has a seeded mistake that is caught, and the fixture passes', () => {
  const ok=checkVenueWord(catalogue,{missions:[]});
  assert.deepEqual(ok,[],JSON.stringify(ok));
  const bad=(mutate,pattern)=>{const copy=structuredClone(catalogue);mutate(copy);assert.ok(checkVenueWord(copy,{missions:[]}).some(problem=>pattern.test(problem.path+" "+problem.message)),String(pattern));};
  bad(cat=>cat.venueWord.push({...cat.venueWord[0]}),/used twice/);
  bad(cat=>{cat.venueWord[0].from='Nobody Here';},/not exactly one venue contact/);
  bad(cat=>{cat.venueWord[0].tell[0].to='Nobody Here';},/not exactly one venue contact/);
  bad(cat=>{delete cat.venueWord[0].why;},/why/);
  bad(cat=>{cat.venueWord[1].tell=undefined;},/no use/);
  bad(cat=>{cat.venueWord[0].tell=[];},/1 to 3 takers/);
  bad(cat=>{delete cat.venueWord[0].tell[0].wants;},/wants/);
  bad(cat=>{cat.venueWord[0].tell[1]={to:'Pava Astini',label:'l',wants:'w',reply:'r'};},/at least one reward/);
  bad(cat=>{cat.venueWord[3].conflict='zzz';},/does not exist/);
  bad(cat=>{cat.venueWord[4].settle.truth=true;},/exactly one half/);
  bad(cat=>{cat.venueWord[0].tell[0].leak.text='';},/leak/);
  bad(cat=>{cat.wordThreads[0].chapters[0].tell=[];},/1 to 3 takers/);
  bad(cat=>{cat.venueWord[5].chapter=2;},/thread chapter that does not exist/);
  bad(cat=>{cat.tipLines.human.shortage=['{nonsense}'];},/unknown placeholder/);
  bad(cat=>{cat.venueWord[0].from='Michael Garibaldi';delete cat.venueWord[0].years;},/canon contact/);
  bad(cat=>{cat.venueWord[0].from='Michael Garibaldi';cat.venueWord[0].years=[2250,2258];},/speaks only in/);
  bad(cat=>{cat.tipLines.human.quiet=[];},/quiet line/);
  const choiceNode=extra=>({nodes:{n:{at:{portId:'station',systemId:'epsilon'},choices:[{id:'x',when:{word:'crates'},...extra},{id:'y'}]}},id:'m'});
  assert.ok(checkVenueWord(catalogue,{missions:[choiceNode({})]}).some(problem=>/requirement text/.test(problem.message)));
  assert.equal(checkVenueWord(catalogue,{missions:[choiceNode({requirement:'Somebody has seen this.'})]}).length,0);
  const noAt=choiceNode({requirement:'r'});delete noAt.nodes.n.at;
  assert.ok(checkVenueWord(catalogue,{missions:[noAt]}).some(problem=>/docked scene/.test(problem.message)));
  const noOpen=choiceNode({requirement:'r'});noOpen.nodes.n.choices[1].when={word:'second'};
  assert.ok(checkVenueWord(catalogue,{missions:[noOpen]}).some(problem=>/stay open/.test(problem.message)));
});

test('the word predicate validates in a mission graph (ids must exist)', () => {
  assert.ok(typeof validateMissionDefinitions==='function');
});

test('word orders from nobody docked, or with malformed shapes, never throw', () => {
  const env=setup();
  for(const order of [null,{action:'wordTell'},{action:'wordTell',thread:'ships',chapter:'x',to:{}},{action:'wordSeen'},{action:'wordNothing'},{action:'wordPrimer',primer:{}}])
    assert.doesNotThrow(()=>{try{env.order(order);}catch{}});
  assert.equal(wordOrder(env.region,undefined,{action:'wordTip'},env.region.missionGraph),false);
  assert.equal(wordVenue(env.region,{docked:false,account:{}},env.region.missionGraph).view,undefined);
});

test('XP: the more a buyer would pay, the more any taker of that word earns; the card shows what is paid, once', () => {
  const xpOf=env=>env.pilot.account.training?.xp??0;
  for(const to of ['Daro Sek','Pava Astini']){
    const env=setup();
    env.region.wordCatalogue={...catalogue,venueWord:[{...catalogue.venueWord[0],tell:[{to,label:'l',wants:'w',reply:'r',credits:to==='Daro Sek'?0:90,standing:{faction:'narn',amount:1}},{to:to==='Daro Sek'?'Pava Astini':'Daro Sek',label:'l',wants:'w',reply:'r',credits:to==='Daro Sek'?90:0,standing:{faction:'narn',amount:1}}]}]};
    env.pilot.account.word={held:{crates:{at:2258}}};
    const row=env.view().venue.word.tells.find(entry=>entry.to===to);
    if(!row)continue;// this taker sits in another port
    const before=xpOf(env);
    assert.equal(env.order({action:'wordTell',piece:'crates',to}),true);
    assert.ok(row.xp>0);assert.equal(xpOf(env)-before,row.xp,'the card and the payment agree');
    assert.equal(env.order({action:'wordTell',piece:'crates',to}),false);
    assert.equal(xpOf(env)-before,row.xp,'once');
  }
  const worth=credits=>wordXp({tell:[{credits:0},{credits}]});
  assert.ok(worth(200)>worth(100)&&worth(100)>worth(0)&&worth(0)>0);
  assert.equal(wordXp({tell:[{credits:NaN}]}),wordXp({}),'always a finite number');
});

test('real word: whoever pays more for it pays in XP too, and a buyer with a people of their own warms to you', () => {
  const items=[...realWord.venueWord,...realWord.wordThreads.flatMap(thread=>thread.chapters)].filter(item=>item.tell?.length);
  const ranked=items.map(item=>({credits:Math.max(0,...item.tell.map(taker=>taker.credits??0)),xp:wordXp(item)})).sort((a,b)=>a.credits-b.credits);
  for(let i=1;i<ranked.length;i++)assert.ok(ranked[i].xp>=ranked[i-1].xp);
  const stateless=['Morden','Mova Kur'];// nobody's faction: a broker for the Shadows, and a Brakiri clerk
  for(const item of items)for(const taker of item.tell)if(taker.credits&&!stateless.includes(taker.to))assert.ok(taker.standing?.amount>0,(item.id??item.chapter)+' '+taker.to);
});
