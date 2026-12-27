// Holding attention (mission-lure.mjs) and the shown count (mission-counter.mjs), through 2.1, the first mission that uses them.
// The pilot is placed, not flown: the flights are the storyboard's and the combat autoplay's job.
import assert from 'node:assert/strict';
import test from 'node:test';
import {definitions,newRegion,place,prepare,order} from './mission-autoplay-support.mjs';
import {advanceMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {addFittedPilot,MERIDIAN_REFIT} from './benchmark-loadouts.mjs';
import {tickRegion} from './regional.mjs';
import {findMissionEntities} from './mission-entities.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {lureStatus,LURE_DEFAULTS} from './mission-lure.mjs';
import {applyCount,counterView,stepCounter,MAX_COUNTERS} from './mission-counter.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {chooseVoices} from './node-voices.mjs';
import {missionRoles} from './mission-detection.mjs';
import {checklistView} from '../../apps/client/mission-objective-view.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {steerToward} from './combat-bot.mjs';
import {areaRow} from './mission-area.mjs';
import {objectiveLine} from './mission-objective-lines.mjs';
import {baitPoint,behindPoint} from '../../content/missions/geometry.mjs';

const geometry=definitions.find(item=>item.id==='ch2-geometry'),{lure}=geometry.nodes.bait;
const gone=(game,group)=>findMissionEntities(game.region,game.run(),group).filter(ship=>ship.missionDeparted).length;
const flying=ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0;
// One or more pilots on one run at the bait point, the hunters just arrived. `hidden`: `beside` has led them behind the planet, where they cannot see the gate.
function hunt({pilots=1,hidden=true}={}){
  const region=newRegion(),world=region.get('epsilon'),crew=[];
  for(let i=0;i<pilots;i++){
    const id='pilot'+i;addFittedPilot(world,id,'Pilot '+i,MERIDIAN_REFIT);
    const pilot=world.pilots.get(id);pilot.legalId='seat:'+id;crew.push(pilot);
  }
  prepare(region,geometry,crew[0]);
  for(const pilot of crew)place(region,pilot,'epsilon',{portId:'station'});
  assert.ok(missionOrder(region,crew[0],{action:'accept',missionId:geometry.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const run=()=>region.missionGraph.runs.at(-1);
  if(run().node==='request')order(region,crew[0],{action:'choose',choiceId:'accept'},run());
  for(const other of crew.slice(1))assert.ok(missionOrder(region,other,{action:'helpAndTrack',runId:run().id,runRevision:run().revision},definitions),region.missionGraph.notice);
  for(const pilot of crew)place(region,pilot,'epsilon',{position:baitPoint});
  const game={region,world,crew,pilot:crew[0],run,hunters:()=>findMissionEntities(region,run(),'trackers').filter(flying),
    // Advance `seconds`; `each` sets the pilots up before every step.
    fly(seconds,each=()=>{},step=.25){for(let t=0;t<seconds&&run().stage==='active';t+=step){each(t);advanceMissionSystem(region,step,definitions);}return game;},
    beside(pilot=crew[0],off=500){if(hidden)for(const ship of game.hunters())[ship.x,ship.y,ship.z]=behindPoint;const hunter=game.hunters()[0];if(hunter)Object.assign(pilot,{x:hunter.x+off,y:hunter.y,z:hunter.z,speed:200});},
    count:()=>counterView(run())?.value};
  game.fly(.5);
  assert.equal(run().node,'bait');
  return game;
}

test('hunters follow a pilot in sight, and the count climbs to the end of the step',()=>{
  const game=hunt();
  game.fly(20,()=>game.beside());
  assert.deepEqual(lureStatus(game.run()),{hunting:3,turned:0});
  assert.ok(game.hunters().every(ship=>ship.missionAttackGroup===undefined));
  const early=game.count();
  game.fly(20,()=>game.beside());
  assert.ok(game.count()>early,'the count climbs while they follow');
  game.fly(200,()=>{if(game.run().node==='bait')game.beside();});
  assert.notEqual(game.run().node,'bait');
  assert.notEqual(game.run().node,'lost');
});

test('no mage ship leaves while a hunter can see the gate: behind the planet they go, out again they wait',()=>{
  const game=hunt({hidden:false}),lead=point=>()=>{for(const ship of game.hunters())[ship.x,ship.y,ship.z]=point;game.beside();};
  const line=()=>checklistView(missionSystemView(game.region,game.pilot,definitions).active).map(row=>row.text).join(' | ');
  game.fly(20,lead(baitPoint));
  assert.deepEqual(lureStatus(game.run()),{hunting:3,turned:0});
  assert.ok(findMissionEntities(game.region,game.run(),'first-mages')[0].missionHold,'they have the hunters, and the gate is in plain sight');
  assert.match(line(),/Lead them behind the planet · 3 on you/);
  const marker=missionSystemView(game.region,game.pilot,definitions).active;
  assert.deepEqual([marker.targetId,marker.position,marker.placeName],[undefined,behindPoint,'Behind Epsilon III'],'the marker is the place to lead them to');
  game.fly(2,lead(behindPoint));
  assert.ok(!findMissionEntities(game.region,game.run(),'first-mages')[0].missionHold,'out of sight: the first one goes');assert.match(line(),/They cannot see the gate/);
  game.fly(20,lead(baitPoint));
  assert.ok(findMissionEntities(game.region,game.run(),'second-mages')[0].missionHold,'in sight again: the second waits');
  assert.ok(game.run().hailEvents.some(hail=>/They can see the gate again/.test(hail.text)));assert.equal(game.run().node,'bait','and that is no failure');
  game.fly(2,lead(behindPoint));assert.ok(!findMissionEntities(game.region,game.run(),'second-mages')[0].missionHold);
});

test('a pilot who only flies to the marker brings the hunters behind the planet, and the first mage ship goes',()=>{
  const game=hunt({hidden:false}),{pilot,region}=game,driver=createFlightDriver(region,definitions,[pilot]),[x,y,z]=behindPoint;
  let turned=0,there=false;
  const waits=()=>findMissionEntities(region,game.run(),'first-mages')[0]?.missionHold;assert.ok(waits());
  while(driver.seconds<60&&waits()){
    there||=Math.hypot(pilot.x-x,pilot.y-y,pilot.z-z)<900;pilot.hull=pilot.maxHull;const s=driver.seconds/4;
    const {turn,look}=steerToward(pilot,there?{x:x+Math.sin(s)*1200,y,z:z+Math.cos(s)*900}:{x,y,z});
    driver.step([[pilot,{turn,look,thrust:1}]]);turned=Math.max(turned,lureStatus(game.run())?.turned??0);
  }
  assert.equal(turned,0,'nobody loses sight of a pilot on the straight way there');assert.equal(game.run().node,'bait');
  assert.ok(driver.seconds>15&&driver.seconds<45,'the first one goes after '+driver.seconds+' s');
});

test('the count of a group whose losses were made up says how many are left',()=>{
  const down=geometry.nodes.chase.objective.objectives.find(item=>item.group==='trackers'),line=(gone,came)=>objectiveLine(geometry,down,null,undefined,{gone:Array(gone).fill('Hired hunter'),came});
  assert.match(line(0,3),/×3/);assert.match(line(3,6),/×3/);assert.match(line(4,6),/×2/);assert.doesNotMatch(line(5,6),/×/);
});

test('too far ahead they turn on the prize, the count waits, and coming back wins them back',()=>{
  const game=hunt();
  game.fly(10,()=>game.beside());
  game.fly(LURE_DEFAULTS.patience+3,()=>game.beside(game.pilot,lure.range+2500));
  assert.equal(lureStatus(game.run()).hunting,0);
  assert.ok(game.hunters().every(ship=>ship.missionAttackGroup===lure.prize));
  const held=game.count();
  game.fly(40,()=>game.beside(game.pilot,lure.range+2500));
  assert.equal(game.count(),held,'nobody goes through while the hunters look at the gate');
  const line=checklistView(missionSystemView(game.region,game.pilot,definitions).active).map(row=>row.text).join(' | ');
  assert.match(line,/heading for the gate/);assert.match(line,/Mage ships through the gate: \d of 5/);
  game.fly(3,()=>game.beside());
  assert.equal(lureStatus(game.run()).turned,0);
  assert.ok(game.hunters().every(ship=>ship.missionAttackGroup===undefined));
});

test('a pilot who sits still loses the bait part way; the count shows it and nobody is paid',()=>{
  const game=hunt();
  Object.assign(game.pilot,{speed:0});
  // The hunters' guns are real here. The pilot is kept whole, so that only the waiting decides.
  let mages=[];
  game.fly(120,()=>{Object.assign(game.pilot,{speed:0,shield:game.pilot.maxShield,hull:game.pilot.maxHull});
    if(game.run().node==='bait'){mages=findMissionEntities(game.region,game.run(),'last-mages').map(ship=>({...ship}));tickRegion(game.region,1/30);}},1/30);
  assert.equal(game.run().node,'lost');
  assert.ok(game.run().counters.mages.value<3);
  assert.ok(mages.every(ship=>ship.hull>0&&!ship.destroyed),'every mage still leaves');
  assert.ok(mages.some(ship=>ship.hull+ship.armor+ship.shield<ship.maxHull+ship.maxArmor+ship.maxShield),'one ship is burned');
  assert.equal(geometry.rewards.failureCredits,0);
  // The text says that they left, so they do: nobody stays parked at the gate.
  for(let i=0;i<30*60&&findMissionEntities(game.region,game.run(),'last-mages').length;i++)tickRegion(game.region,1/30);
  for(const group of ['first-mages','second-mages','third-mages','last-mages'])assert.deepEqual(findMissionEntities(game.region,game.run(),group).filter(ship=>!ship.missionDeparted),[],group+' has left');
  // And a second try finds the ones that were still waiting when it was lost.
  assert.ok(missionOrder(game.region,game.pilot,{action:'retryStep',runId:game.run().id,runRevision:game.run().revision},definitions),game.region.missionGraph.notice);
  const last=findMissionEntities(game.region,game.run(),'last-mages');
  assert.equal(last.length,2);assert.ok(last.every(ship=>ship.hull===ship.maxHull&&ship.missionHold),'whole, and waiting');
});

test('the marker leads back to a hunter that has turned, not to the nearest one',()=>{
  const game=hunt(),[near,far]=game.hunters();
  Object.assign(near,{x:game.pilot.x+300,y:game.pilot.y,z:game.pilot.z});Object.assign(far,{x:game.pilot.x+6000,y:game.pilot.y,z:game.pilot.z});
  const target=()=>missionSystemView(game.region,game.pilot,definitions).active.targetId;
  assert.equal(target(),undefined,'nobody has turned: the marker is the place to lead them to');
  game.run().lure={node:game.run().node,ships:{[near.id]:{away:0},[far.id]:{away:9,turned:true}},still:{},lost:[]};
  assert.equal(target(),far.id);
});

test('two hunters flying side by side reach the prize at speed: touching hulls do not stop each other',()=>{
  const game=hunt(),[one,two,three]=game.hunters();Object.assign(three,{hull:0,destroyed:true});
  Object.assign(one,{x:-3622,y:698,z:3868});Object.assign(two,{x:-3604,y:698,z:3868});
  let slow=0;
  game.fly(24,t=>{Object.assign(game.pilot,{x:-9500,y:200,z:2500,speed:100,shield:game.pilot.maxShield});tickRegion(game.region,1/30);
    if(t>10&&Math.min(one.speed,two.speed)<100)slow+=1/30;},1/30);
  assert.ok(slow<2,'crawled for '+slow.toFixed(1)+' s');
});

test('a downed hunter is replaced, up to the limit, and never beside the pilot',()=>{
  const game=hunt();
  game.fly(5,()=>game.beside());
  const [first]=game.hunters();first.hull=0;first.destroyed=true;
  game.fly(lure.replace.after+2,()=>game.beside());
  assert.equal(game.hunters().length,3);
  assert.equal(game.run().groups.trackers.ids.length,4);
});

test('a pilot who leads the hunters is not told that he has left an area',()=>{
  const game=hunt();game.beside();
  assert.equal(areaRow(game.region,geometry.nodes.bait,game.pilot),null);
});

test('beating every hunter ends the hunt at once: no treadmill, and whoever still waits goes through',()=>{
  const game=hunt();let seconds=0;
  for(;seconds<120&&game.run().node==='bait';seconds+=.5){if(seconds%10===5)for(const ship of game.hunters()){ship.hull=0;ship.destroyed=true;}game.fly(.5,()=>{game.pilot.speed=200;});}
  assert.equal(game.run().node,'chase');
  assert.equal(game.run().groups.trackers.ids.length,3+lure.replace.max,'the hunters who come are counted, and few');
  assert.ok(seconds<45,'the step ended with its last hunter: '+seconds+' s');
  assert.ok(game.count()<3,'before the three ships were through');
  game.fly(25,()=>{});
  assert.equal(game.count(),3,'the ones that were waiting left at once, and each was counted');
  assert.equal(gone(game,'last-mages'),0);
  const said=game.run().hailEvents.map(hail=>hail.id);
  assert.ok(said.some(id=>id.endsWith('all-down'))&&!said.some(id=>id.endsWith('one-ship')),'nobody who is dead gives orders');
  assert.ok(!said.some(id=>id.endsWith('hidden')||id.endsWith('seen')),'and nobody holds the eyes of the dead');
});

test('a bait that is tried again starts with whole ships, and those that are through stay through',()=>{
  const game=hunt();
  game.fly(20,()=>game.beside());
  assert.equal(game.count(),1);
  const [ship]=findMissionEntities(game.region,game.run(),'last-mages');Object.assign(ship,{shield:0,armor:0,hull:ship.maxHull*.4});
  game.fly(1);assert.equal(game.run().node,'lost');
  assert.ok(missionOrder(game.region,game.pilot,{action:'retryStep',runId:game.run().id,runRevision:game.run().revision},definitions),game.region.missionGraph.notice);
  game.fly(2,()=>game.beside());
  assert.equal(game.run().node,'bait');assert.equal(game.count(),1);
  assert.ok(findMissionEntities(game.region,game.run(),'last-mages').every(item=>item.hull===item.maxHull));
  game.fly(200,()=>{if(game.run().node==='bait')game.beside();});
  assert.equal(game.run().node,'chase');assert.equal(game.count(),3);
});

test('co-op: either pilot holds them, and one leaving strands nobody',()=>{
  const game=hunt({pilots:2}),[one,two]=game.crew;
  game.fly(20,()=>{Object.assign(one,{x:-30000,z:-30000,speed:300});game.beside(two);});
  assert.equal(lureStatus(game.run()).turned,0,'the second pilot holds them alone');
  assert.ok(missionOrder(game.region,one,{action:'leave',runId:game.run().id,runRevision:game.run().revision},definitions));
  game.fly(220,()=>{if(game.run().node==='bait')game.beside(two);});
  assert.equal(game.run().stage,'active');
  assert.notEqual(game.run().node,'bait');assert.notEqual(game.run().node,'lost');
});

test('the state is saved whole, and a run in the middle of the hunt goes on after a reload',()=>{
  const game=hunt();
  game.fly(LURE_DEFAULTS.patience+12,()=>game.beside(game.pilot,lure.range+2500));
  const saved=JSON.stringify(game.region.missionGraph);
  assert.ok(!/null/.test(JSON.stringify([game.run().lure,game.run().counters])),'only finite numbers');
  game.region.missionGraph=JSON.parse(saved);
  game.fly(4,()=>game.beside());
  assert.equal(lureStatus(game.run()).turned,0);
});

test('the pilot reads the rule, the count, the name the ship answers to, and is pointed at a hunter that has turned',()=>{
  const game=hunt();game.fly(3,()=>game.beside());
  const view=missionSystemView(game.region,game.pilot,definitions).active;
  assert.equal(view.disguise,'Mage transport');
  assert.match(checklistView(view)[0].text,/^They cannot see the gate/);
  assert.equal(missionNavigationObjective(view).systemId,'epsilon');
  for(const row of Object.values(game.run().lure.ships))row.turned=true;
  Object.assign(view,missionSystemView(game.region,game.pilot,definitions).active);
  assert.ok(game.hunters().some(ship=>ship.id===missionNavigationObjective(view).entityId));
});

test('a count adds departures and effects, stays inside its total, and starts again on a second try',()=>{
  const run={stage:'active',node:'a',history:[{node:'a'}],groups:{ships:{outcomes:{one:{departed:true},two:{}}}},
    definitionSnapshot:{nodes:{a:{counter:{id:'out',label:'Out',total:10,from:4,departures:{group:'ships',each:5}}},b:{counter:{id:'out',label:'Out',total:10}},c:{}}}};
  stepCounter(run,1,()=>true);
  assert.equal(counterView(run).text,'Out: 4 of 10','ships that left before the step do not count twice');
  run.groups.ships.outcomes.two.departed=true;stepCounter(run,1,()=>true);
  assert.equal(counterView(run).value,9);
  applyCount(run,{id:'out',amount:5});assert.equal(counterView(run).value,10);
  assert.ok(testMissionPredicate({counter:{id:'out',atLeast:10}},{},run));
  run.node='b';run.history.push({node:'b'});stepCounter(run,1,()=>true);
  assert.equal(counterView(run).value,10,'a later step goes on from there');
  applyCount(run,{id:'out',amount:-3});assert.equal(counterView(run).value,7);
  run.node='c';run.history.push({node:'c'});stepCounter(run,1,()=>true);assert.equal(counterView(run),null);
  run.node='a';run.history.push({node:'a'});stepCounter(run,1,()=>true);assert.equal(counterView(run).value,4);
  for(let i=0;i<MAX_COUNTERS+4;i++){run.definitionSnapshot.nodes.a.counter={id:'n'+i,label:'N',total:5};stepCounter(run,1,()=>true);}
  assert.ok(Object.keys(run.counters).length<=MAX_COUNTERS);
});

test('a count of several groups misses no ship that leaves between two steps',()=>{
  const departures={groups:['one','two'],each:1},counter={id:'out',label:'Out',total:3,departures};
  const run={stage:'active',node:'a',history:[{node:'a'}],groups:{one:{outcomes:{a:{departed:true}}},two:{outcomes:{b:{},c:{}}}},definitionSnapshot:{nodes:{a:{counter},b:{counter}}}};
  stepCounter(run,1,()=>true);assert.equal(counterView(run).value,0);
  run.groups.two.outcomes.b.departed=true;stepCounter(run,1,()=>true);assert.equal(counterView(run).value,1);
  run.node='b';run.history.push({node:'b'});run.groups.two.outcomes.c.departed=true;stepCounter(run,1,()=>true);
  assert.equal(counterView(run).value,2);
});

test('the validator refuses a hunt or a count that could not work',()=>{
  const broken=edit=>{const copy=structuredClone(geometry);edit(copy.nodes);return ()=>validateMissionDefinitions([copy]);};
  const alone=structuredClone(geometry);alone.requirements={minYear:2259,maxYear:2259};
  assert.doesNotThrow(()=>validateMissionDefinitions([alone]));
  assert.throws(broken(nodes=>{nodes.bait.lure.prize='trackers';}),/lure prize/);
  assert.throws(broken(nodes=>{nodes.bait.lure.groups=['first-mages'];}),/hostile group/);
  assert.throws(broken(nodes=>{nodes.bait.lure.range=NaN;}),/lure range/);
  assert.throws(broken(nodes=>{nodes.bait.counter.seconds=0;}),/timed counter/);
  assert.throws(broken(nodes=>{nodes.sight.counter.departures.groups=['nobody'];}),/departures/);
  assert.throws(broken(nodes=>{nodes.sight.counter.departures.group='last-mages';}),/departures/);
  assert.throws(broken(nodes=>{nodes.sight.events[0].effects[0].count=0;}),/release count/);
  assert.throws(broken(nodes=>{delete nodes.bait.lure;}),/lured needs a lure/);
  assert.throws(broken(nodes=>{nodes.launch.disguise='';}),/disguise/);
  const counted=structuredClone(alone);counted.nodes.gather.enter=[{type:'count',id:'mages',amount:2}];
  assert.doesNotThrow(()=>validateMissionDefinitions([counted]));
  assert.throws(broken(nodes=>{nodes.gather.enter=[{type:'count',id:'mages',amount:'two'}];}),/count/);
});

test('every ship a shown count waits to see leave is marked for the pilot, and a hostile one keeps its own mark',()=>{
  const roles=missionRoles(geometry);
  for(const group of geometry.nodes.bait.counter.departures.groups)assert.equal(roles.get(group),'protect',group);
  assert.equal(roles.get('trackers'),'target');
  const enemies=structuredClone(geometry);enemies.nodes.bait.counter.departures.groups=['trackers'];
  assert.equal(missionRoles(enemies).get('trackers'),'target');
});

test('of the voices that share a slot only the first that fits is heard',()=>{
  const voices=[{slot:'a',speaker:'E',text:'one',when:{no:1}},{slot:'a',speaker:'E',text:'two'},{slot:'a',speaker:'E',text:'three'},{speaker:'E',text:'four'}];
  assert.deepEqual(chooseVoices(voices,()=>false).map(voice=>voice.text),['two','four']);
  assert.deepEqual(chooseVoices(voices,()=>true).map(voice=>voice.text),['one','four']);
});

test('Elric tells every captain one thing, and it fits what that captain did',()=>{
  const read=flags=>chooseVoices(geometry.nodes.box.voices,when=>testMissionPredicate(when,{flags},{})).at(-1).text;
  const kind={'ch1.ionaRegistered':false,'ch1.ruskHidden':false,'ch1.mordenAnswer':'duty','ch1.raiderLog':'garibaldi'};
  const heard=[read(kind),read({...kind,'ch1.ionaRegistered':true}),read({...kind,'ch1.ruskHidden':true}),read({...kind,'ch1.mordenAnswer':'want'}),read({...kind,'ch1.raiderLog':'londo'}),read({})];
  heard.push(read({'ch1.raiderLog':'garibaldi','ch1.mordenAnswer':'duty'}),read({'ch1.ruskHidden':false}),read({'ch1.mordenAnswer':'duty'}));
  assert.equal(new Set(heard).size,9);
  assert.equal(geometry.nodes.box.voices.filter(voice=>voice.slot==='reading').length,9);
  for(const flags of [kind,{}])assert.equal(chooseVoices(geometry.nodes.box.voices,when=>testMissionPredicate(when,{flags},{})).length,3);
});
