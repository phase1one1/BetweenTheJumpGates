// The case `it-isnt-them`, its side mission Nineteen Empty Cradles and the second way into 5.5's yard, through the real catalogue, orders and
// spawns (content/systems/word/cases/it-isnt-them.mjs, content/missions/empty-cradles.mjs, content/missions/ch5-movements.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import entry from '../../content/systems/word/cases/it-isnt-them.mjs';
import {moorings} from '../../content/missions/empty-cradles.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {newRegion,place} from './mission-autoplay-support.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {chapterShips} from './mission-combat-flight.mjs';
import {createBot} from './combat-bot.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {defaultWordCatalogue as cat,piecesOf,pieceOf} from './venue-word-core.mjs';
import {whereIs} from './venue-word-where.mjs';
import {wordTick} from './venue-word-settle.mjs';
import {peekWord} from './word-state.mjs';
import {neighbors} from './galaxy-sortie.mjs';
import {leafObjectives} from './mission-detection.mjs';

const CASE=entry.id,SIDE='side-cradles',RIGHT='crooked-rivets',JORA='Jora Bellan',DT=1/30;
const before=['ch5-tragedy','ch5-ragged-edge'];
function world(resolved=before){
  const region=newRegion(),home=region.get('epsilon');attachRewardLedger(region,Buffer.alloc(32,9));
  addFittedPilot(home,'p','Pilot',chapterShips[5][0]);const pilot=home.pilots.get('p');pilot.legalId='seat:p';region.missionOnline=new Set([pilot.legalId]);
  const state=initializeMissionSystem(region,missionDefinitions);state.year=2262;state.resolved=[...resolved];state.completed=[...resolved];
  // A refused order rolls the graph back to a copy, so both are read afresh.
  const c={region,pilot,get state(){return region.missionGraph;},get run(){return region.missionGraph.runs.at(-1);}};
  c.at=(systemId,portId)=>{place(region,pilot,systemId,{portId});return c;};
  c.to=name=>{const at=whereIs(name);return c.at(at.systemId,at.portId);};
  c.order=fields=>missionOrder(region,pilot,fields,missionDefinitions);
  c.view=()=>missionSystemView(region,pilot,missionDefinitions);
  c.hear=(...ids)=>{for(const id of ids){c.to(pieceOf(cat,id).from);assert.equal(c.order({action:'wordHear',piece:id}),true,id+': '+c.state.notice);}return c;};
  c.tell=(pick,to=JORA)=>{c.to(to);return c.order({action:'wordAnswer',case:CASE,picks:[pick],to});};
  c.leave=()=>{pilot.docked=false;wordTick(region,.1);pilot.docked=true;return c;};
  c.record=()=>peekWord(pilot.account).cases[CASE];
  c.said=()=>c.view().word.cases.find(row=>row.id===CASE).result.text;
  c.offer=id=>c.view().offers.find(row=>row.id===id);
  c.accept=id=>{const {systemId,portId}=missionDefinitions.find(def=>def.id===id).contact;c.at(systemId,portId);assert.ok(c.order({action:'accept',missionId:id,offerRevision:c.state.worldRevision}),c.state.notice);return c.run;};
  c.choose=choiceId=>c.order({action:'choose',runId:c.run.id,runRevision:c.run.revision,choiceId});
  c.group=name=>findMissionEntities(region,c.run,name);
  // Hails expire, so every step notes them.
  const heard=new Set();c.note=()=>{for(const hail of c.run.hailEvents??[])heard.add(hail.id.split(':').at(-1));};c.heard=()=>{c.note();return [...heard];};
  return c;
}
const three=['isnt-clamp','isnt-papers','isnt-wire'],solved=()=>{const c=world().hear(...three,RIGHT);assert.equal(c.tell(RIGHT),true);return c;};
const uniques=pilot=>[...pilot.account.items??[],...(pilot.account.rewardLedger?.pending??[]).map(claim=>claim.item)].filter(item=>/Jora Bellan/.test(item.acquisition??''));

test('the answer is the only one: every other piece a pilot can hold in 2262 is refused by the one man who can read a rivet',()=>{
  const heard2262=piecesOf(cat).filter(piece=>piece.case===CASE||piece.thread&&(!piece.years||piece.years[1]>=2258)).map(piece=>piece.id);
  assert.ok(['still-needle','same-recording','cabin-cut-out','isnt-clamp'].every(id=>heard2262.includes(id)));
  const solving=heard2262.filter(id=>{const c=world().hear(...three);if(!peekWord(c.pilot.account).held[id])c.pilot.account.word.held[id]={at:2262};assert.equal(c.tell(id),true,id);return !!c.record().solved;});
  assert.deepEqual(solving,[RIGHT]);
  const {systemId}=whereIs(JORA);
  assert.deepEqual([...neighbors[systemId]],['crestfall_estate'],'every hull leaves Capella by Gamma Pavonis');
  for(const [clue,says] of [['isnt-needle',/2260 .*didn’t move/],['isnt-voice',/Shadows used old voices too/],['isnt-clamp',/takes hold of steel by itself/],['isnt-papers',/Bellan of Capella/]])assert.match(entry.clues.find(row=>row.id===clue).note,says);
  assert.doesNotMatch(JSON.stringify([entry,missionDefinitions.find(def=>def.id===SIDE)]),/drakh/i);
});

test('heard at the real ports; the first right answer pays a Unique, the late one does not, and the game says why',()=>{
  assert.notEqual(world(['ch5-tragedy']).to('Aya Shiro').order({action:'wordHear',piece:'isnt-clamp'}),true,'not before 5.3');
  const few=world().hear('isnt-clamp','isnt-papers',RIGHT);assert.equal(few.tell(RIGHT),false,'two of its clues are not enough');
  const right=solved();assert.equal(right.record().solved,'right');assert.match(right.said(),/grain bins/);assert.equal(uniques(right.pilot).length,1);assert.equal(right.pilot.account.missionStanding.centauri,3);
  const late=world().hear(...three,RIGHT,'still-needle');
  assert.equal(late.tell('still-needle'),true);assert.match(late.said(),/can’t weigh a noise/);assert.equal(late.pilot.account.missionStanding.centauri,-2);
  assert.equal(late.tell(RIGHT),false,'not in the same docking');late.leave();assert.equal(late.tell(RIGHT),true);
  assert.equal(late.record().solved,'late');assert.match(late.said(),/three stories/);assert.equal(uniques(late.pilot).length,0);
});

test('each wrong listener has a reply; Delenn and Lochley cost no standing',()=>{
  for(const [pick,to,says,cost] of [[RIGHT,'Delenn',/it is not they/,0],[RIGHT,'Captain Elizabeth Lochley',/wake the President/,0],['isnt-clamp','Delenn',/such things themselves/,0],['isnt-clamp','Captain Elizabeth Lochley',/use to do that/,0],
    [RIGHT,'Gresh Takk',/My rivets/,-2],[RIGHT,'Keth’Var',/whose ship it was/,-2],['isnt-clamp',JORA,/done properly/,-2],['isnt-wire','Gresh Takk',/next table has it/,-2]]){
    const c=world().hear(...three,RIGHT);assert.equal(c.tell(pick,to),true,pick+' to '+to);
    assert.match(c.said(),says);assert.equal(c.pilot.account.missionStanding?.centauri??0,cost,pick+' to '+to);assert.ok(!c.record().solved);
  }
});

test('Jora Bellan offers the mission once the case is solved, and not after 5.5',()=>{
  const open=world().hear(...three);open.to(JORA);assert.notEqual(open.offer(SIDE)?.eligible,true);
  const c=solved();c.to(JORA);assert.equal(c.offer(SIDE)?.eligible,true,c.offer(SIDE)?.blockedReason);assert.equal(c.offer(SIDE).resident,JORA);
  c.state.resolved.push('ch5-movements');assert.notEqual(c.offer(SIDE)?.eligible,true);
});

// Real spawns and the real tick. The pilot is placed beside the third ship for the scan and then flies, or only watches.
function readyCradles(told){
  const c=world().hear(...three,RIGHT);seedSimRandom(c.region,7);
  if(told){assert.equal(c.tell('isnt-clamp',told),true);c.leave();}
  assert.equal(c.tell(RIGHT),true);c.accept(SIDE);
  c.voices=JSON.stringify(c.view().active.voices??[]);return c;
}
function flyCradles({fight,told,limit=240}){
  const c=readyCradles(told);assert.ok(c.choose('go'),c.state.notice);
  const [x,y,z]=moorings.points.lighter;place(c.region,c.pilot,moorings.systemId,{position:[x+40,y-140,z]});
  const driver=createFlightDriver(c.region,missionDefinitions,[c.pilot]),bot=createBot();let seconds=0;
  c.step=(cmd={})=>{driver.step([[c.pilot,cmd]]);c.note();seconds+=DT;};
  c.until=(done,limit,cmd=()=>({brake:true}))=>{const from=seconds;while(!done()&&seconds-from<limit)c.step(cmd());return seconds-from;};
  c.until(()=>c.run.node!=='marks',60);assert.equal(c.run.node,'home');assert.equal(c.state.flags['side.cradles'],'read');
  for(const id of ['rib','lining'])assert.ok(c.heard().includes(id),id);
  assert.equal(c.group('moored').length,5);
  c.seconds=c.until(()=>c.run.node!=='home',limit,()=>{
    const [lighter]=c.group('lighter'),hostiles=['wing','wing-two','hunters'].flatMap(c.group).filter(ship=>ship.missionHostile&&!ship.missionHold&&!ship.destroyed&&!ship.disabled&&ship.hull>0);
    c.leaverSeen||=c.group('leaver').some(ship=>ship.speed>20);c.first??=c.leaverSeen?'leaver':hostiles.length?'fighters':undefined;c.most=Math.max(c.most??0,c.group('hunters').length);
    if(fight)c.pilot.hull=c.pilot.maxHull;// the question is the boat, not the pilot
    return fight?bot.step(c.pilot,{hostiles,goal:lighter,hold:250,dt:DT}):{brake:true};
  });
  return c;
}
test('a pilot who never fires loses the boat; one who fights brings it home, and every ship the scene needs stays',()=>{
  const idle=flyCradles({fight:false});assert.equal(idle.run.node,'taken');assert.ok(idle.seconds>40,'time to act: '+idle.seconds);
  assert.ok(idle.choose('back'));assert.equal(idle.run.stage,'failure');
  const won=flyCradles({fight:true});assert.equal(won.run.node,'berth',JSON.stringify(won.heard()));
  console.log('idle lost after',idle.seconds.toFixed(0),'s; fought home in',won.seconds.toFixed(0),'s');
  assert.equal(won.first,'leaver','the end ship leaves, and before a fighter stirs, so that it can be watched');assert.equal(won.most,0,'nobody heard a rumour');
  for(const id of ['hammers','engines','walls','lights','two-more','say-twelve','twelve'])assert.ok(won.heard().includes(id),'heard '+id);
  for(let i=0;i<60;i++)won.step({brake:true});
  assert.equal(won.group('moored').filter(ship=>!ship.missionRetiring&&!(ship.speed>1)).length,5,'the moored ships stay where they are');
  won.at('crestfall_estate','crestfall_estate-port');won.step();assert.equal(won.run.node,'plates');
  assert.match(JSON.stringify(won.view().active.voices),/Cradles four/);assert.ok(won.choose('done'),won.state.notice);assert.equal(won.run.stage,'success');
});
test('the scanner reads every cradle that Jora thanks the pilot for, and the panel does not name an attack before it starts',()=>{
  const {nodes}=missionDefinitions.find(def=>def.id===SIDE),numbers=text=>text.match(/four|seven|eight|eleven|sixteen/gi).slice(0,5).map(word=>word.toLowerCase());
  assert.deepEqual(numbers(nodes.marks.events.find(event=>event.id==='rib').hail.text),numbers(nodes.plates.voices.find(voice=>/Cradles/.test(voice.text)).text));
  assert.ok(!/fighters/.test(nodes.home.alert)||nodes.home.alertWhen?.eventFired==='engines');
});
test('a rumour brings two Drazi hunters; Delenn keeps hers to herself',()=>{
  const loud=flyCradles({fight:true,told:'Gresh Takk',limit:52});assert.equal(loud.most,2);assert.match(loud.voices,/There are Drazi/);
  assert.doesNotMatch(readyCradles('Delenn').voices,/There are Drazi/);// the ships ask the same predicate as the voice
  const {nodes}=missionDefinitions.find(def=>def.id===SIDE);
  assert.deepEqual(nodes.home.events.find(event=>event.id==='black-ships').when,nodes.lamp.voices.find(voice=>/There are Drazi/.test(voice.text)).when);
});

const movements=missionDefinitions.find(def=>def.id==='ch5-movements'),spawns=node=>(node.enter??[]).filter(effect=>effect.type==='spawn');
test('5.3: the service road brings in every ship that the yard does',()=>{
  const {yard,service}=movements.nodes;assert.deepEqual(service.enter,yard.enter);
  const known=new Set(spawns(service).map(effect=>effect.group)),missing=new Set(),seen=new Set();
  const walk=(id,have)=>{const node=movements.nodes[id];if(!node||seen.has(id))return;seen.add(id);
    const now=new Set([...have,...spawns(node).map(effect=>effect.group),...(node.events??[]).flatMap(event=>event.effects).filter(effect=>effect.type==='spawn').map(effect=>effect.group)]);
    const named=[...(node.enter??[]).flatMap(effect=>effect.groups??(effect.attackGroup?[effect.attackGroup]:[])),...leafObjectives(node.objective).map(leaf=>leaf.group).filter(Boolean),...(node.events??[]).map(event=>event.trigger.group).filter(Boolean)];
    for(const group of named)if(!now.has(group))missing.add(id+'/'+group);
    for(const next of [node.onSuccess,node.onFailure,...[...node.choices??[],...node.branches??[],...node.failureBranches??[]].map(row=>row.next)])if(next)walk(next,now);};
  walk('service',new Set());assert.deepEqual([...missing],[]);assert.ok(known.has('writ')&&seen.has('hunt')&&seen.has('desk'));
});
test('5.5: the rivet is locked for a pilot who never solved the case, and holds the charges back for one who did',()=>{
  const start=c=>{c.state.resolved.push('ch5-no-answer');c.accept('ch5-movements');assert.ok(c.choose('go'),c.state.notice);c.at('zhabar','zhabar-port');const driver=createFlightDriver(c.region,missionDefinitions,[c.pilot]);c.step=(cmd={brake:true})=>{driver.step([[c.pilot,cmd]]);c.note();};c.step();assert.equal(c.run.node,'denied');
    // The choice takes effect when the pilot leaves the dock.
    c.launch=choice=>{assert.ok(c.choose(choice),c.state.notice);place(c.region,c.pilot,'zhabar',{position:missionDefinitions.find(def=>def.id==='ch5-movements').nodes.service.objective.position.map((value,axis)=>value+(axis===1?-900:0))});c.step();};return c;};
  const none=start(world()),row=none.view().active.actions.find(action=>action.choiceId==='rivet');
  assert.equal(row.enabled,false);assert.match(JSON.stringify(row),/People in bars are arguing/);assert.notEqual(none.choose('rivet'),true);none.launch('yard');assert.equal(none.run.node,'yard');
  const c=start(solved());c.launch('rivet');assert.equal(c.run.node,'service');
  const {position}=movements.nodes.service.objective;place(c.region,c.pilot,'zhabar',{position});
  for(let t=0;t<3&&c.run.node==='service';t+=DT)c.step();assert.equal(c.run.node,'aboard','she is reached with nothing blown up');
  assert.equal(c.group('moored').filter(ship=>!ship.destroyed).length,10);assert.equal(c.group('writ').length,1);
  for(let t=0;t<11;t+=DT)c.step();assert.equal(c.group('cutters').length,1,'one crew, not two');assert.ok(c.heard().includes('key'));
});
