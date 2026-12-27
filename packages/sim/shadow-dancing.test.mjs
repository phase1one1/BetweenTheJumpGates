// 3.3 Shadow Dancing, the battle at Sector 83 (content/missions/shadow-dancing.mjs): what a pilot's fighting buys the Neshara, and that every road
// through the battle ends. Real mission, real tick. It says nothing about how hard the fight is for a pilot who does fight.
import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {battle,nodes,SPIRE} from './shadow-dancing-support.mjs';
import {applyHit} from './combat-strike.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {testMissionPredicate,validateMissionDefinitions} from './mission-graph.mjs';
import {missionOrder,missionSystemView} from './mission-system.mjs';
import {place} from './mission-autoplay-support.mjs';
import {systemBodies} from './system-bodies.mjs';

const ended=game=>['nafter','podsLost'].includes(game.run().node);
const fighter=ship=>ship.hullId==='shadow-fighter';
const inHold=(ship,game)=>fighter(ship)&&game.run().node==='hold';
const say=(t,game)=>t.diagnostic(game.path.map(row=>row.node+' '+row.seconds).join(', ')+'; boats '+game.flags()['ch3.neshara']+', Lirenn '+game.flags()['ch3.lirenn']+', lost at '+Object.values(game.lost).join('/')+', most armed '+game.most.armed+' of '+game.most.all);

test('with nobody firing the Neshara gets one or two boats away, and nobody brings them in',{timeout:300000},t=>{
  for(const seed of [1,2]){
    const game=battle({seed,until:ended});say(t,game);
    const hold=game.path.find(row=>row.node==='hold').seconds,count=game.flags()['ch3.neshara'];
    assert.ok(hold>=35&&hold<=60,'she lasts 35 to 60 s: '+hold);
    assert.ok(count===1||count===2);assert.equal(game.group('pods').length||count,count);
    assert.equal(game.run().node,'podsLost');assert.equal(Object.keys(game.lost).length,count,'every boat is lost');
    assert.equal(game.flags()['ch3.lirenn'],undefined,'she went with the ship');
    assert.ok(nodes(game).includes('hold')&&!game.run().history.some(row=>row.node==='hold'&&row.completed?.outcome==='failure'),'the hold is never a failure');
  }
});

test('with the fighters driven off all four boats get away, and unprotected afterwards all four are lost',{timeout:300000},t=>{
  const game=battle({kill:inHold,until:ended});say(t,game);
  assert.equal(game.flags()['ch3.neshara'],4);assert.equal(game.path.find(row=>row.node==='hold').seconds,100);
  assert.equal(game.run().node,'podsLost');assert.equal(Object.keys(game.lost).length,4);assert.equal(game.flags()['ch3.lirenn'],'lost');
  // A second try puts the boats back where they waited, Lirenn's too.
  const {region,run,pilot,def}=game;
  assert.ok(missionOrder(region,pilot,{runId:run().id,runRevision:run().revision,action:'retryStep'},[def]),region.missionGraph.notice);
  assert.equal(run().node,'rescue');assert.equal(game.group('pods').length,3);assert.equal(game.group('last-boat').length,1);
  assert.ok([...game.group('pods'),...game.group('last-boat')].every(ship=>ship.hull>0&&!ship.destroyed));
  game.driver.step([[pilot,{}]]);assert.equal(game.flags()['ch3.lirenn'],'home');
  assert.ok(['alavar','army','shadow-rover','shadow-held'].every(name=>game.group(name).length===1),'the battle is still there');
});

test('a covered rescue brings every boat in, and Lirenn with them',{timeout:300000},t=>{
  const game=battle({kill:fighter,until:ended});say(t,game);
  assert.deepEqual(nodes(game),['field','hold','breaks','drift','rescue','quiet']);assert.equal(game.run().node,'nafter');
  assert.deepEqual(game.lost,{});assert.equal(game.flags()['ch3.lirenn'],'home');
  assert.ok(game.path.find(row=>row.node==='rescue').seconds<130);
  place(game.region,game.pilot,'silent_spire',{portId:'silent_spire-port'});
  const voices=missionSystemView(game.region,game.pilot,[game.def]).active.voices.map(row=>row.speaker);
  assert.equal(voices[0],'Lirenn');assert.equal(voices.length,2);
});

test('when only the last boat is left the rescue still counts',{timeout:300000},()=>{
  const game=battle({kill:fighter,until:ended,watch(game){
    if(game.run().node==='rescue'&&game.here()>5)for(const ship of game.group('pods'))Object.assign(ship,{hull:0,destroyed:true});
  }});
  assert.equal(game.run().node,'nafter');assert.equal(game.flags()['ch3.lirenn'],'home');
});

test('the wreck: the boats fly on without the pilot, and an unread wreck closes over',{timeout:300000},t=>{
  const read=battle({picks:['salvage'],kill:fighter,until:ended,watch(game){
    const [wreck]=game.group('shadow-wreck');if(game.run().node==='salvage'&&wreck)Object.assign(game.pilot,{x:wreck.x+180,y:wreck.y,z:wreck.z,vx:0,vy:0,vz:0,speed:0});
  }});say(t,read);
  const unread=battle({picks:['salvage'],kill:inHold,until:ended});say(t,unread);
  assert.equal(unread.run().node,'podsLost');assert.equal(unread.path.find(row=>row.node==='salvage').seconds,150);
  const lost=Object.keys(unread.lost).length;assert.ok(lost>=1&&lost<4,'some boats do not get there: '+lost);
});

test('the boats keep quiet while they wait, and are the pilot’s wards only in the rescue',{timeout:300000},()=>{
  const said=[];
  const game=battle({kill:fighter,until:ended,watch(game){for(const hail of game.run().hailEvents??[])if(!said.includes(hail.id)){said.push(hail.id);game.words??=[];game.words.push([game.run().node,hail.text]);}}});
  const generated=game.words.filter(([,text])=>/Stay with (me|us)|safe here|We have arrived|holding until you are close/.test(text));
  // They call the pilot when they set out and thank the pilot as they arrive, which ends the rescue.
  assert.ok(generated.some(([node])=>node==='rescue')&&generated.every(([node])=>['rescue','quiet'].includes(node)),JSON.stringify(generated));
});

test('a fighter that breaks off goes round the Neshara, not into her',{timeout:300000},()=>{
  let near=Infinity,since,out;
  battle({until:game=>out||game.run().node==='breaks',watch(game){
    const [neshara]=game.group('neshara'),ship=game.world.traffic.find(item=>item.missionGroup==='shadow-first');
    if(game.run().node!=='hold'||!ship||game.here()<20||game.here()>50)return;
    if(!since){since=game.here();Object.assign(ship,{hull:ship.maxHull*.3,armor:0,shield:0,x:neshara.x-300,y:neshara.y,z:neshara.z+350});}
    near=Math.min(near,Math.hypot(ship.x-neshara.x,ship.y-neshara.y,ship.z-neshara.z));if(ship.missionDeparted)out=game.here()-since;
  }});
  assert.ok(out<15,'it is through the gate in seconds: '+out);assert.ok(near>120,'nearest '+near);
});

test('the wreck stays where it is after the pilot has turned to the boats',{timeout:300000},()=>{
  const at=[];
  battle({kill:fighter,until:ended,watch(game){if(game.run().node==='rescue'){const [wreck]=game.group('shadow-wreck');at.push(wreck&&[wreck.x,wreck.y,wreck.z].join());}}});
  assert.ok(at.length&&at[0]);assert.deepEqual([...new Set(at)],[at[0]]);
});

test('a pilot who flies straight to the Neshara still hears what a held Shadow ship means',{timeout:300000},()=>{
  const heard=new Set();
  battle({kill:fighter,until:ended,watch(game){for(const hail of game.run().hailEvents??[])heard.add(hail.text);}});
  for(const words of [/don’t stop to look at it/,/Each can hold one Shadow ship still/])assert.ok([...heard].some(text=>words.test(text)),String(words));
});

test('every place in the battle is clear of the planet',()=>{
  const {nodes:steps}=missionDefinitions.find(def=>def.id==='ch3-shadow-dancing'),[planet]=systemBodies('silent_spire');
  for(const id of ['field','hold','drift','rescue','salvage'])for(const item of [...steps[id].enter??[],...steps[id].events.flatMap(event=>event.effects)]){
    const place=item.position??item.destination;if(!place||item.systemId==='epsilon')continue;
    assert.ok(Math.hypot(place[0]-planet.x,place[1]-planet.y,place[2]-planet.z)-planet.radius>500,id+' '+item.type+' '+item.group);
  }
});

test('never more than twelve ships that shoot, or sixteen in all',{timeout:300000},t=>{
  for(const [name,options] of [['idle',{}],['held',{kill:inHold}],['salvage',{kill:inHold,picks:['salvage']}]]){
    const {most}=battle({...options,until:ended});t.diagnostic(name+': '+most.armed+' armed, '+most.all+' in all');
    assert.ok(most.armed<=12&&most.all<=16,name+' '+JSON.stringify(most));
  }
});

test('the hold with two pilots stays inside half the server budget',{timeout:300000},t=>{
  const times=[];let last=0;
  battle({pilots:2,until:game=>game.run().node==='breaks',watch(game){const now=performance.now();if(game.run().node==='hold'&&game.here()>1)times.push(now-last);last=now;}});
  times.sort((a,b)=>a-b);const at=share=>times[Math.floor(times.length*share)];
  t.diagnostic(times.length+' ticks: median '+at(.5).toFixed(1)+' ms, 95th percentile '+at(.95).toFixed(1)+' ms, worst '+times.at(-1).toFixed(1)+' ms');
  assert.ok(at(.95)<16,'95th percentile '+at(.95));
});

const names=(spawns,state)=>spawns.filter(item=>item.type==='spawn'&&(!item.when||testMissionPredicate(item.when,state,{groups:{},history:[]}))).flatMap(item=>item.ships.flatMap(ship=>Array(ship.count??1).fill(ship.name)));
test('4.2 remembers the boats and the wreck with a renamed ship, never an extra one',()=>{
  const {nodes:steps}=missionDefinitions.find(def=>def.id==='ch4-into-the-fire');
  const met=(flags,completed=['ch3-shadow-dancing'])=>{const state={flags,completed};const army=Object.values(steps).find(step=>step.enter?.some(item=>item.group==='nials'&&item.type==='spawn')).enter;return {ships:names(army,state),said:['join','joinV','joinS'].map(id=>steps[id].hails.filter(hail=>testMissionPredicate(hail.when,state,{groups:{},history:[]})).map(hail=>hail.id))};};
  const plain=met({}),rescue=met({'ch3.patronRoute':'rescue','ch3.neshara':3}),salvage=met({'ch3.patronRoute':'salvage','ch3.neshara':1});
  assert.equal(rescue.ships.length,plain.ships.length);assert.equal(salvage.ships.length,plain.ships.length);
  assert.ok(rescue.ships.includes('Nial (Tavenn)')&&rescue.ships.filter(name=>name==='Minbari Nial').length===2);
  assert.ok(salvage.ships.includes('Drazi Sun-Hawk (Hard Skin)'));
  assert.deepEqual(plain.said,[[],[],[]]);assert.deepEqual(rescue.said,[['tavenn'],['tavenn'],['tavenn']]);assert.deepEqual(salvage.said,[['hard-skin'],['hard-skin'],['hard-skin']]);
  const hunted=steps=>Object.values(steps).flatMap(step=>step.enter??[]).filter(item=>item.type==='retarget'&&/^(shadow|vorlon)-(fleet|fighters|vanguard)$/.test(item.group)&&item.otherTargets?.includes('nials'));
  assert.ok(hunted(steps).length>0&&hunted(steps).every(item=>['tavenn','hard-skin'].every(group=>item.otherTargets.includes(group))&&!item.otherTargets.includes('taren-tug')),'they are hunted like the wing they fly with, the tug escort is not');
  // A lost rescue, and a run from before the Neshara, are remembered by nobody.
  for(const other of [met({'ch3.patronRoute':'rescue','ch3.neshara':3},[]),met({'ch3.patronRoute':'rescue'})]){assert.deepEqual(other.ships,plain.ships);assert.deepEqual(other.said,plain.said);}
});

test('4.1 Sorel remembers what the captain said to Morden',()=>{
  const {voices}=missionDefinitions.find(def=>def.id==='ch4-apotheosis').nodes.orderS;
  const heard=flags=>voices.filter(voice=>!voice.when||testMissionPredicate(voice.when,{flags},{})).map(voice=>voice.text).join(' ');
  assert.match(heard({'ch3.mordenCase':'carried'}),/carried a case for us/);assert.match(heard({'ch3.mordenCase':'refused'}),/wouldn’t carry Morden’s case/);
  for(const flags of [{},{'ch3.mordenCase':'carried','ch3.blackGlassLost':true},{'ch3.mordenCase':'refused','ch3.blackGlassLost':true}])assert.doesNotMatch(heard(flags),/carried a case|wouldn’t carry Morden’s case/);
});

test('a pilot who keeps firing on a canon ally the mission names is told once to stop; a stray burst says nothing',()=>{
  const warning='Civilian, that one is ours.',event={id:'own-side',after:0,trigger:{kind:'friendlyFire',group:'army',fraction:.02},effects:[],hail:{speaker:'Ivanova',text:warning,systemId:SPIRE}};
  const def=structuredClone(missionDefinitions.find(d=>d.id==='ch3-shadow-dancing'));def.nodes.field.events.push(event);
  validateMissionDefinitions(missionDefinitions.map(d=>d.id===def.id?def:d));
  assert.throws(()=>{const bad=structuredClone(def);delete bad.nodes.field.events.at(-1).trigger.fraction;validateMissionDefinitions(missionDefinitions.map(d=>d.id===bad.id?bad:d));},/friendlyFire/);
  let added=false,burst=false,quiet=null,steady=0;
  const heard=new Set();
  battle({limit:40,watch:game=>{
    const run=game.run();if(run.node!=='field')return;
    if(!added){run.definitionSnapshot.nodes.field.events.push(structuredClone(event));added=true;}
    const [ally]=game.group('army');if(!ally)return;
    // The pilot's own round, as the gun step hands it to applyHit; the cruiser is invulnerable.
    const shot=share=>applyHit(ally,{damage:(ally.maxHull+ally.maxArmor+ally.maxShield)*share,damageType:'energy',fullRange:1e9,range:1e9,endDamage:1},0,ally,{world:game.world,attackerId:game.pilot.id});
    for(const line of missionHailsFor(game.region,game.pilot))if(line.text===warning)heard.add(line.id);
    if(game.driver.seconds<8){if(!burst){shot(.5);burst=true;}}
    else{quiet??=heard.size;if(++steady%15===0)shot(.004);}
  }});
  assert.ok(added&&burst,'the battle reached the field');
  assert.equal(quiet,0,'one stray burst set it off');
  assert.equal(heard.size,1,'called once');
});
