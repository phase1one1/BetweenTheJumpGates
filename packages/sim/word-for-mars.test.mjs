// The case `word-for-mars` and the Lamp Room, on the real catalogue and through the real orders. Its mission is in mission-mars-air.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import wordForMars from '../../content/systems/word/cases/word-for-mars.mjs';
import {whereIs} from './venue-word-where.mjs';
import {portById} from './port-services.mjs';
import {outfitStock} from './flight-content.mjs';
import {outfitAvailable} from './faction-dealer.mjs';
import {zoneIdsFor,zoneCommodityQuotes} from './consequences.mjs';
import {before,everyClue,mapOrder,right,to,clue,world} from './word-for-mars-support.mjs';

const {listeners,picks}=wordForMars.answer;

// ---------- the proof ----------
// What each stop gave the woman, and who saw it on her. Each pattern has to stand in one clue's words, and the thing in that clue's note.
const LINKS=[
  {gives:/I tied my scarf round it, the red one with the crane on/,sees:/She had a red scarf knotted round one hand, with a little crane on it/,thing:/red scarf/},
  {gives:/I put on a proper ship’s dressing, white with a blue stripe/,sees:/She’d a ship’s bandage, white, with a blue stripe/,thing:/ship’s dressing/},
  {gives:/I put my cap on her/,sees:/She had on a packer’s cap/,thing:/packer’s cap/}];
const permutations=(list,size)=>size===0?[[]]:list.flatMap((item,index)=>permutations([...list.slice(0,index),...list.slice(index+1)],size-1).map(rest=>[item,...rest]));
const only=pattern=>{const found=wordForMars.clues.filter(row=>pattern.test(row.words));assert.equal(found.length,1,String(pattern));return found[0];};

test('the clues leave one order out of 120: three things handed on, and a piece that the crane crew changed',()=>{
  const links=LINKS.map(({gives,sees,thing})=>{const [from,then]=[only(gives),only(sees)];assert.match(from.note,thing);assert.match(then.note,thing);return [from.id,then.id];});
  const phrases=wordForMars.clues.filter(row=>/^“.+”$/.test(row.title)).map(row=>row.id);
  assert.equal(phrases.length,5);
  for(const id of phrases)assert.ok(clue(id).words.replaceAll(/[‘’]/g,'').includes(clue(id).title.replaceAll(/[“”‘’]/g,'')),id+' says the piece on its title');
  // One piece at each stop, and the crane crew are one stop: the piece they sold is not the piece they teach now.
  assert.match(clue('mars-bought').words,/bought one piece from a man on the crane crew/);assert.match(clue('mars-crane').words,/One of our own sold that to the Nightwatch for forty credits, and we voted in a new one/);
  const fits=rules=>permutations(phrases,4).filter(order=>!order.includes('mars-bought')&&rules.every(([a,b])=>order.indexOf(a)<order.indexOf(b)));
  assert.deepEqual(fits(links),[right]);
  for(const left of links)assert.ok(fits(links.filter(rule=>rule!==left)).length>1,'every link is needed');
  assert.notDeepEqual(mapOrder,right,'the order of the map is not the answer');
});

test('only Joss Harrow has the lamp and the ledger, and he says so himself',()=>{
  const said=name=>{const person=portById.get(whereIs(name).portId).services.bar.venue.contacts.find(row=>row.name===name);return [person.greeting,...person.topics.flatMap(row=>[row.question,row.answer])].join(' ');};
  const who=pattern=>[to,...listeners].filter(name=>pattern.test(said(name)));
  assert.deepEqual(who(/lamp that buzzes/),[to]);assert.deepEqual(who(/ledger/),[to]);assert.match(said(to),/no names in it/);
  assert.match(clue('mars-lamp').words,/lamp.+buzzes/);assert.match(clue('mars-breaker').words,/old man with the ledger/);
});

test('no text gives it away: outside the reward nobody names two of the four pieces, or the man',()=>{
  const {outcomes,clues,question,title,answer}=wordForMars,texts=[question,title,answer.warning,...picks.map(row=>row.ask),...clues.flatMap(row=>[row.title,row.ask,row.words,row.note,row.about,row.rethink]),
    ...[outcomes.wrong,...outcomes.near].flatMap(row=>[row.text,row.note])];
  const pieces=right.map(id=>clue(id).title.replaceAll(/[“”.]/g,''));
  for(const text of texts)assert.ok(pieces.filter(piece=>text.includes(piece)).length<2,text);
  for(const text of [question,title,answer.warning,...clues.flatMap(row=>[row.title,row.ask,row.words,row.note,row.about,row.rethink]),outcomes.wrong.text])assert.ok(!/Joss|Harrow|New Harbor/.test(text),text);
});

// ---------- playing it ----------
test('heard at six ports, open only between 4.3 and 4.5; four pieces are enough, and nothing in the room points at Joss',()=>{
  const early=world({resolved:['ch4-into-the-fire']});early.visit('Ruth Paredes');assert.equal(early.order({action:'wordHear',piece:'mars-crane'}),false,'Proxima is still shut in');
  const late=world({resolved:[...before,'ch4-darkness-light','ch4-endgame']});late.visit('Ruth Paredes');assert.equal(late.order({action:'wordHear',piece:'mars-crane'}),false,'the war is over');
  const away=world({resolved:[...before,'ch4-darkness-light']});away.visit('Dr. Stephen Franklin');assert.equal(away.order({action:'wordHear',piece:'mars-cards'}),false,'he is on Mars');
  away.hear('mars-crane');
  const c=world().hear('mars-crane','mars-sleeper','mars-packer');
  assert.equal(c.answer(right),false,'three are not enough');
  c.hear('mars-breaker','mars-bought').visit(to);
  const {venue}=c.view(),tag=name=>JSON.stringify(Object.entries(venue.cast.find(row=>row.name===name)).filter(([key])=>/reason|tag/i.test(key)));
  assert.equal(tag('Joss Harrow'),tag('Oren Pike'),'the same tag on both');
  const [one,two]=[to,'Oren Pike'].map(name=>({...venue.word.answers.find(row=>row.to===name),to:null}));assert.deepEqual(one,two);
  const labels=one.picks[0].options.map(row=>row.label);assert.deepEqual(labels,[...labels].sort((a,b)=>a.localeCompare(b)));assert.equal(labels.length,5);
  assert.equal(venue.word.greet?.[to],undefined,'his own greeting is a clue: nothing replaces it');
});

test('right the first time: the Lamp Room, a good name, and Ruth Paredes has work',()=>{
  const c=world();assert.notEqual(c.offer()?.eligible,true,'no work before the word');
  const hangar=()=>({...portById.get('harbor').services.hangar,zoneIds:zoneIdsFor(c.pilot.account,'harbor',c.region.get('new_harbor'))}),shelf=['pulseHead','surveyLance','mediumLauncher'].map(id=>outfitStock.find(row=>row.id===id));
  c.visit(to);for(const part of shelf)assert.equal(outfitAvailable(c.pilot,hangar(),'new_harbor',part),false,part.id);
  c.solve();assert.equal(c.record().solved,'right');
  assert.equal(c.pilot.account.missionStanding.civilian,3);assert.equal(c.book().result.access,'The Lamp Room');assert.match(c.book().result.text,/it stops buzzing/);
  assert.deepEqual(hangar().zoneIds,['lampRoom']);
  for(const part of shelf){assert.ok(part.price>0);assert.equal(outfitAvailable(c.pilot,hangar(),'new_harbor',part),true,part.id);}
  assert.deepEqual(zoneCommodityQuotes('harbor',['lampRoom']),{'vree-sensor-glass':[122,102,4]});
  assert.equal(c.offer().eligible,true);assert.equal(c.offer().resident,'Ruth Paredes');
  c.state.resolved.push('ch4-endgame');assert.notEqual(c.offer()?.eligible,true,'after 4.5 nobody needs the boats');
});

test('wrong answers: each listener has a reply, only a loud one costs, and the right answer after one is late',()=>{
  const said=(order,name)=>{const c=world().hear(...everyClue);assert.ok(c.answer(order,name),name);assert.equal(c.record().solved,undefined);return [c.book().result.text,c.pilot.account.missionStanding?.civilian??0];};
  const row=(order,name,pattern,cost)=>{const [text,standing]=said(order,name);assert.match(text,pattern);assert.equal(standing,cost,name);};
  row(mapOrder,to,/bolted up wrong/,-2);
  row(['mars-bought','mars-sleeper','mars-packer','mars-breaker'],to,/Where’d you buy that/,-2);
  row(['mars-breaker','mars-sleeper','mars-packer','mars-crane'],to,/writing something on his hand/,-2);
  row(right,'Commander Mae Calder',/didn’t hear you/,0);row(right,'Oren Pike',/is that a complaint/,-2);row(right,'Bridie Cobb',/soup/,0);
  const c=world().hear(...everyClue);assert.ok(c.answer(mapOrder));assert.equal(c.answer(right),false,'not in the same docking');
  c.leave();assert.match(JSON.stringify(c.view().venue.word.greet?.[to]),/Lamp’s still buzzing/);
  assert.ok(c.answer(right));assert.equal(c.record().solved,'late');assert.match(c.book().result.text,/four men up all night/);
  assert.equal(c.pilot.account.missionStanding.civilian,-2);assert.deepEqual(c.pilot.account.consequences.access.new_harbor,['lampRoom']);assert.equal(c.offer().eligible,true);
});
