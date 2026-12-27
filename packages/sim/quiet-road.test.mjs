// The case `quiet-road` and its mission Under the Keel (content/systems/word/cases/quiet-road.mjs, content/missions/quiet-road.mjs) through the
// real catalogue, orders, berth and controls: the proof on the real chart, every answer, and the flight hidden, in the open and with a wrong answer behind it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readSeconds} from './hail-turns.mjs';
import quietRoad from '../../content/systems/word/cases/quiet-road.mjs';
import {keelRoad} from '../../content/missions/quiet-road.mjs';
import {neighbors,systemNames} from './galaxy-sortie.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';
import {peekWord} from './word-state.mjs';
import {psiHeatOf} from './psi-heat.mjs';
import {privateRoads} from './mission-lanes.mjs';
import {quietRoadWorld,CASE,ID,home} from './quiet-road-support.mjs';

const MOVA='Mova Kur',solved=c=>peekWord(c.pilot.account).cases[CASE].solved,tries=c=>peekWord(c.pilot.account).cases[CASE].tries;
const standing=c=>c.pilot.account.missionStanding?.civilian??0;

test('the answer is the only system that is on Mova Kur’s books, two hours there and back from Vega, and neither Earth nor Centauri space',()=>{
  const from=(start)=>{const d=new Map([[start,0]]),queue=[start];for(const at of queue)for(const next of neighbors[at])if(!d.has(next)){d.set(next,d.get(at)+1);queue.push(next);}return d;};
  const jumps=from('meridian_spur'),all=Object.keys(systemNames),book=quietRoad.clues.find(clue=>clue.id==='five-ferries').note;
  const ferry=all.filter(id=>new RegExp('\\b'+systemNames[id]+'\\b').test(book));
  assert.deepEqual(ferry.map(id=>systemNames[id]).sort(),['Brakir','Deneb','Krindar','Ragesh','Zhabar']);
  const owner=id=>resolveSystemAuthority(id,{year:2260,flags:{'canon.narnSurrender':true}}).authorityFaction;
  const far=id=>jumps.get(id)>=4,believed=id=>!['earth','centauri'].includes(owner(id));
  assert.deepEqual(ferry.filter(id=>far(id)&&believed(id)),quietRoad.answer.right);
  assert.deepEqual(ferry.filter(far).sort(),['ragesh','split_crest'],'without Bridie Cobb it is still a gamble');
  assert.ok(ferry.filter(believed).length>2,'and without the count from Vega');
  assert.equal(quietRoad.answer.to,MOVA);
  // The mistake to expect: from Procyon, Zhabar and Brakir look right as well.
  const wrong=from(home.systemId);assert.deepEqual(ferry.filter(id=>wrong.get(id)>=4&&believed(id)).sort(),['brakir','split_crest','zhabar']);
  assert.deepEqual(neighbors[home.systemId].filter(id=>Object.hasOwn(systemNames,id)),['meridian_spur'],'Vega is the only road to Procyon');
});

test('three clues open the answer, and the right lie to the right person solves it the first time',()=>{
  const c=quietRoadWorld().hear('nine-at-procyon','three-hours');
  assert.equal(c.tell('split_crest'),false,'two clues are not enough');
  c.hear('before-the-kettle');
  assert.equal(c.tell('split_crest','Oren Pike'),false,'he is not somebody to lie to');
  const before=standing(c);
  assert.equal(c.tell('split_crest'),true,c.state.notice);
  assert.equal(solved(c),'right');assert.equal(standing(c),before+2);assert.equal(psiHeatOf(c.pilot.account),0);
  assert.equal(c.book().state,'solved');assert.match(c.book().result.text,/Nine berths, to Krindar/);
  assert.equal(quietRoadWorld({resolved:[]}).order({action:'wordHear',piece:'nine-at-procyon'}),false,'not before Severed Dreams');
});

test('every wrong answer has its own reply; a lie sold to Mova Kur draws the Corps, one told to the others does not; after it the right one is late',()=>{
  for(const [system,to,reply] of [['split_crest','Pavel Nass',/thought about breakfast/],['split_crest','Dren Vekk',/What is the record/],['farpoint_relay',MOVA,/one road and no ferry/],['arcturus',MOVA,/does not laugh/],
    ['ragesh',MOVA,/sell such people back/],['zhabar',MOVA,/three jumps/],['brakir',MOVA,/look out of the window/],['narn',MOVA,/no ferry going there/]]){
    const c=quietRoadWorld().hear(),before=standing(c);
    assert.equal(c.tell(system,to),true,system+' to '+to);assert.equal(solved(c),undefined);assert.equal(tries(c),1);
    assert.match(c.book().result.text,reply);assert.equal(psiHeatOf(c.pilot.account)>0,to===MOVA,system+' to '+to);assert.equal(standing(c),before);
    assert.notEqual(c.offer()?.eligible,true);
    assert.equal(c.tell('split_crest'),false,'not again in the same docking');
    c.leave();assert.equal(c.tell('split_crest'),true);assert.equal(solved(c),'late');assert.equal(standing(c),before);assert.match(c.book().result.text,/checks the line twice/);
  }
});

test('Colm Ridley offers the job once the case is solved, and what he says depends on how',()=>{
  const none=quietRoadWorld();none.hear();none.move(home.systemId,home.portId);assert.notEqual(none.offer()?.eligible,true);
  for(const wrong of [[],[['zhabar']]]){
    const c=quietRoadWorld().solve(...wrong);c.move(home.systemId,home.portId);
    assert.equal(c.offer().eligible,true,c.offer().blockedReason);assert.equal(c.offer().resident,'Colm Ridley');
    assert.ok(c.accept(),c.state.notice);
    const voices=JSON.stringify(c.view().active.voices??[]);
    assert.equal(/asking a Drazi tow crew/.test(voices),!wrong.length);assert.equal(/worse than I said/.test(voices),!!wrong.length);
  }
});

test('a pilot who keeps station under Evening Round is never scanned, and nobody fires a shot',()=>{
  const c=quietRoadWorld().solve();c.sail();
  let covered=0,ticks=0,progress=0,nearest=Infinity,started=false;const [watcher]=c.ships('watcher'),health=()=>watcher.hull+watcher.armor+watcher.shield,full=health();
  const seconds=c.fly(c.pilots.hide,{each:t=>{
    assert.ok(!c.run().scanProgress,'not looked at for a moment');
    const d=Math.round(t*30)%10?null:c.view().active?.detection;if(!d)return;
    assert.ok(watcher.missionHold===true&&!watcher.missionHostile&&health()===full);
    nearest=Math.min(nearest,d.distance);progress=Math.max(progress,d.progress);started||=!!d.cover?.covered;
    if(d.cover&&started){ticks++;if(d.cover.covered)covered++;}}});
  assert.equal(c.run().node,'door');assert.ok(seconds>95&&seconds<130,'under two minutes: '+seconds.toFixed(0));
  assert.ok(nearest<keelRoad.speed*10,'she really passes in front of him: '+nearest);assert.equal(progress,0);
  assert.ok(covered/ticks>.97,'covered '+covered/ticks);assert.equal(watcher.missionHostile,false,'and it never fights');
  for(const line of ['outbound','coffee','dinner','outer-lane'])assert.ok(c.said.has(line),line);
  assert.equal(c.said.has('coffee-forgotten'),false);assert.equal(c.said.has('scan-complete'),false);

  const {account}=c.pilot,credits=account.credits,run=c.deliver();assert.ok(c.said.has('arrival')&&c.said.has('no-names'));
  assert.match(run.epilogue,/nothing in any record says so/);assert.equal(account.credits,credits+320);assert.equal(psiHeatOf(account),0);
  assert.ok(privateRoads(account).some(road=>road.includes(home.systemId)&&road.includes('luminous_reach')),'the road to Sigma Draconis is on the chart');
  assert.equal(account.items.filter(item=>item.rarity==='Unique').length,1,'and one thing the runaways left behind');
});

test('a held Corps ship scans a pilot in the open, cannot be hurt until it has, and then it fights; a pilot who never fires loses the nine',()=>{
  const c=quietRoadWorld().solve();c.sail();
  const [watcher]=c.ships('watcher');let held=true;
  c.fly(c.pilots.beside,{until:()=>c.said.has('scan-complete'),each:()=>{if(!c.run().cargo['nine-passengers'].detected)held&&=watcher.missionHold===true&&watcher.invulnerable===true&&!watcher.missionHostile&&watcher.speed===0;}});
  assert.ok(held,'it scans from where it stands, friendly and out of reach');assert.ok(c.said.has('coffee-forgotten'));
  assert.match(c.said.get('scan-complete').text,/nine people aboard, and they are ours/);
  c.fly(c.pilots.beside,{seconds:1});
  assert.equal(watcher.missionHostile,true);assert.equal(watcher.missionRole,'target');assert.ok(!watcher.invulnerable&&!watcher.missionHold);
  assert.equal(Object.values(c.pilot.account.localHeat??{}).some(Boolean),false,'he is not customs');
  for(let i=0;i<4&&!['taken'].includes(c.run().node)&&c.run().stage==='active';i++)c.fly(c.run().node==='under'?c.pilots.beside:c.pilots.idle,{seconds:240});
  assert.equal(c.run().node,'taken');assert.equal(c.wakeUp(),home.portId,'and wakes up at Procyon');
  const run=c.run();c.choose('close');assert.equal(run.stage,'failure');assert.equal(privateRoads(c.pilot.account).length,0);
});

test('a pilot who was seen and fights gets the nine away; the Corps remembers it',()=>{
  const c=quietRoadWorld({fit:'white-star-ranger'}).solve();c.sail();
  c.fly(c.pilots.beside,{until:()=>c.said.has('scan-complete')});
  c.fly(c.pilots.hide,{seconds:200});assert.equal(c.run().node,'watched');
  c.fly(c.pilots.fight('watcher'),{seconds:240});assert.equal(c.run().node,'door');
  assert.match(c.deliver().epilogue,/doesn’t know where/);assert.ok(psiHeatOf(c.pilot.account)>0);
});

test('after a wrong answer two more are waiting, however well the pilot hid: idle loses the nine, and beating them brings the ship',()=>{
  for(const fights of [false,true]){
    const c=quietRoadWorld({fit:fights?'white-star-ranger':undefined}).solve(['zhabar']),before=psiHeatOf(c.pilot.account);c.sail();
    c.fly(c.pilots.hide);assert.equal(c.run().node,'pair');
    assert.equal(c.ships('pair').length,2);c.fly(c.pilots.idle,{seconds:2});assert.ok(c.said.has('waited'));assert.ok(c.ships('pair').every(ship=>ship.missionHostile&&!ship.missionHold&&!ship.unlit));
    c.fly(fights?c.pilots.fight('pair'):c.pilots.idle,{seconds:300});
    assert.equal(c.run().node,fights?'door':'taken');
    if(fights){assert.ok(c.said.has('one-down'));assert.equal(c.said.has('scan-complete'),false);
      assert.match(c.deliver().epilogue,/doesn’t know where/);assert.ok(psiHeatOf(c.pilot.account)>before);}
  }
});

test('a straight dash past the Corps ship is seen, in the first ship and in a White Star, and Isa says nothing that is not so',()=>{
  for(const fit of [undefined,'white-star-ranger']){
    const c=quietRoadWorld({fit}).solve();c.sail();
    c.fly(c.pilots.dash,{seconds:60});assert.equal(c.run().cargo['nine-passengers']?.detected,true,fit);
    if(c.run().node==='under')c.fly(c.pilots.dash,{seconds:60});
    assert.equal(c.said.has('coffee'),false,'nobody is bored after he has read the hold');assert.equal(c.said.has('dinner'),false);
  }
});

test('the dinner line is for a pilot under the boat; the panel sends the pilot on when she turns; Sherann is heard out',()=>{
  const c=quietRoadWorld().solve();c.sail();let covered=0;
  c.fly(c.pilots.hide,{seconds:200,each:()=>{if(c.said.has('dinner')&&!covered)covered=c.view().active.detection?.cover?.covered?1:-1;}});
  assert.equal(covered,1);assert.equal(c.run().node,'door');
  const {under}=c.run().definitionSnapshot.nodes;assert.deepEqual(under.instructions.map(row=>row.when),[{eventFired:'turn'}]);
  let from;const seconds=c.fly(c.pilots.meet,{seconds:90,each:at=>{if(from===undefined&&c.said.has('no-names'))from=at;}});
  assert.equal(c.run().node,'aboard');assert.ok(seconds-from>=readSeconds(c.said.get('no-names').text),'read for '+(seconds-from));
});
