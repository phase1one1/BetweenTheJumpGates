// 5.0 The Cheap Seats (content/missions/ch5-cheap-seats.mjs): the real mission on the real tick. What the pilot does decides each step; nobody else does it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {cheapSeats,seats,wreckPath} from '../../content/missions/ch5-cheap-seats.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {telepathsRun,telepaths} from './telepaths-support.mjs';
import {definitions,newRegion,place,order} from './mission-autoplay-support.mjs';
import {addPilot} from './flight.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {stationBodies} from './station-bodies.mjs';
import {contact} from './collision-contact.mjs';
import {createBot} from './combat-bot.mjs';
import {boardingCredits} from './boarding.mjs';
import {standingDown} from './mission-stance.mjs';
import {salvageRole} from './boarding-role.mjs';
import {runBonusLines} from './run-bonuses.mjs';

const catalog=createRequire(import.meta.url)('./outfit-catalog.json'),outfits=catalog.outfits??catalog;
const SLOW=1/10,AIM=1/30;
function seatsRun(options){
  const s=telepathsRun({mission:cheapSeats,...options});
  s.safe=()=>{for(const p of s.pilots){p.hull=p.maxHull;p.shield=p.maxShield;p.armor=p.maxArmor??0;}};
  s.wait=(seconds,done=()=>false,each=()=>{})=>s.until(done,seconds,t=>{s.safe();if(!s.pilot.docked)s.send(s.pilot,{brake:true});each(t);},SLOW);
  s.away=()=>Object.assign(s.pilot,{x:0,y:1500,z:3000,vx:0,vy:0,vz:0,speed:0});
  s.node=()=>s.run().node;
  s.fired=id=>s.run().eventTimes?.[s.node()+':'+id]!==undefined;
  s.down=(...groups)=>{for(const group of groups)for(const ship of s.ships(group)){delete ship.invulnerable;ship.hull=0;ship.destroyed=true;}};
  s.clear=(...groups)=>{const from=s.node();for(let i=0;i<900&&s.node()===from;i++){s.safe();s.down(...groups);s.step(SLOW);}assert.notEqual(s.node(),from,'left '+from);};
  s.inside=()=>s.run().counters.boarders.value;
  s.choose('launch');s.launch(s.pilot);s.away();
  return s;
}
const toHull=options=>{const s=seatsRun(options);s.clear('looker','noisy');s.dock('epsilon','station');s.choose('go');s.launch(s.pilot);s.away();return s;};
const toWreck=options=>{const s=toHull(options);s.wait(90,()=>s.ships('big-two')[0].missionAnchored);s.clear('c1','c2','c3','c4');return s;};
const toRunners=options=>{const s=toWreck(options);s.clear('big-two');return s;};
const near=(actual,wanted,within,what)=>assert.ok(actual!==null&&Math.abs(actual-wanted)<=within,what+': '+actual+' (script: '+wanted+')');
const stationHull=region=>stationBodies(region.get('epsilon')).find(body=>body.id==='station');
const touches=(region,ship)=>{const hull=stationHull(region),here={...ship};return !!contact(here,here,hull,hull);};

test('B: a pilot who never fires loses the scout that only looks; stopped, it waits for the guns that Mack mends',()=>{
  const idle=seatsRun();
  const away=idle.wait(170,()=>idle.node()!=='scouts');near(away,130,12,'the scout is back at the gate');assert.equal(idle.node(),'gotaway');
  assert.ok(!idle.heard().has('stopped'));
  const s=seatsRun();assert.ok(Math.abs(s.ships('looker')[0].x-seats.readsFrom[0])<60,'it is beside the hull from the start');s.wait(9);assert.ok(s.heard().has('crawlers'),'Mack has told about the bugs in the first ten seconds');s.wait(36);
  const looker=s.ships('looker')[0];assert.ok(looker.sectorGuard);
  Object.assign(looker,{hull:looker.maxHull*.2,disabled:true,crippled:true});s.down('noisy');s.step(SLOW);
  assert.equal(s.node(),'scouts','the step waits for the station to make the kill');assert.ok(s.fired('stopped'));
  s.wait(10,()=>s.fired('now'));assert.ok(!looker.destroyed);
  s.wait(8,()=>s.node()!=='scouts');assert.equal(s.node(),'rearm');assert.ok(looker.destroyed);
});

test('B: the fastest ship, firing from the moment it is out, does not stop the scout before Mack has told about the console',()=>{
  const s=seatsRun(),bot=createBot();Object.assign(s.pilot,{x:0,y:519,z:133});
  const t=s.until(()=>s.fired('stopped')||s.node()!=='scouts',60,()=>{s.safe();s.send(s.pilot,bot.step(s.pilot,{hostiles:s.ships('looker').filter(ship=>ship.hull>0&&!ship.disabled),dt:AIM}));},AIM);
  assert.ok(s.fired('stopped'),'stopped');assert.ok(s.heard().has('crawlers')&&t>8,'after '+t);
});

test('E: boarding craft touch the hull, cut for 35 s, and only a pilot stops them; tried again it counts from where it began',()=>{
  const s=toHull(),held={},places=[['c1','nose'],['c2','tail'],['c3','arm'],['c4','spine']];
  const each=t=>{for(const [group,place] of places){const ship=s.ships(group)[0];
    if(ship?.missionPosted!==undefined&&held[group]===undefined){held[group]=t;assert.ok(touches(s.region,ship),group+' touches the '+place);assert.ok(!standingDown(ship),'still an attacker');
      const out=seats[place].out,nose=[Math.sin(ship.yaw)*Math.cos(ship.pitch),Math.sin(ship.pitch),Math.cos(ship.yaw)*Math.cos(ship.pitch)];
      assert.ok(nose.reduce((sum,value,i)=>sum-value*out[i],0)>.95,group+' has its clamps on the hull: '+nose.map(value=>value.toFixed(2)));}}};
  const gone=s.wait(140,()=>s.node()!=='hull',each);
  near(held.c1,32,4,'c1 holds on');near(held.c2,54,4,'c2 holds on');near(held.c3,59,4,'c3 holds on, almost with c2');near(held.c4,80,5,'c4 holds on');near(gone,94,5,'three are through: eighty inside');
  assert.equal(s.node(),'overrun');assert.equal(s.inside(),80);
  assert.ok(Math.hypot(...seats.arm.post.map((value,i)=>value-seats.tail.post[i]))/35>40,'both ends within one cut takes a very fast ship');
  // Nothing happens to a craft on the hull but what a pilot does to it.
  assert.ok(s.ships('c1').every(ship=>ship.hull===ship.maxHull));
  // The warship is still in the fight, with the White Star that came for it.
  const big=s.ships('big-one')[0];assert.ok(!big.disabled&&big.hull>big.maxHull*.5,'one White Star does not finish it');
  // Tried again, the count goes back to what it was when the step began.
  assert.ok(missionSystemView(s.region,s.pilot,definitions).active,'the lost step');
  assert.ok(order(s.region,s.pilot,{action:'retryStep'},s.run()),s.region.missionGraph.notice);
  s.step(SLOW);s.away();if(s.pilot.docked)s.launch(s.pilot);s.step(SLOW);
  assert.equal(s.node(),'hull');assert.equal(s.inside(),20);
  s.wait(60,()=>s.ships('c1')[0]?.missionPosted!==undefined);assert.ok(touches(s.region,s.ships('c1')[0]),'and the craft come again');
});

test('E: a craft that is already cutting can still be shot off, and one that got through still has to go',()=>{
  const s=toHull(),bot=createBot();s.wait(90,()=>s.ships('c1')[0].missionPosted>20);
  const craft=s.ships('c1')[0];Object.assign(s.pilot,{x:craft.x+500,y:craft.y+20,z:craft.z+30,yaw:-Math.PI/2,pitch:0,vx:0,vy:0,vz:0});
  s.until(()=>s.fired('off'),12,()=>{s.safe();s.send(s.pilot,bot.step(s.pilot,{hostiles:s.ships('c1').filter(ship=>ship.hull>0),dt:AIM}));},AIM);
  assert.ok(s.fired('off')&&!s.fired('in-1'),'shot off before it was through');assert.equal(s.inside(),20);
  s.wait(60,()=>s.fired('in-2'));assert.equal(s.inside(),40);assert.equal(s.node(),'hull');
  s.clear('c2','c3','c4');assert.equal(s.node(),'wreck');assert.equal(s.inside(),40);
});

test('E: Lochley answers for the one of her two that was not picked, and only for that; another White Star is another one',()=>{
  const s=toHull();s.wait(50);assert.ok(s.fired('one-each'));s.down('c1','c3');s.wait(60,()=>s.fired('in-2'));assert.equal(s.inside(),40);
  s.wait(5);assert.ok(s.fired('picked'));assert.ok(s.fired('star-another')&&!s.fired('star-one'),'this pilot flies a White Star');
  const both=toHull({fit:'meridian-courier'});both.wait(3);both.down('c1');both.wait(100,()=>both.fired('in-3'));assert.ok(both.fired('in-2'));both.down('c2','c3');
  if(both.node()==='hull')both.wait(5);assert.ok(!both.run().receipts.some(id=>id.endsWith(':event:picked')),'nobody was picked');
  assert.ok(both.run().receipts.some(id=>id.endsWith(':event:star-one'))&&!both.run().receipts.some(id=>id.endsWith(':event:star-another')));
});

test('G: with no hits or two the wreck takes the windows; with three it comes down on Red One',()=>{
  for(const [kicks,windows] of [[0,'dark'],[2,'dark'],[3,'lit']]){
    const s=toWreck(),big=s.ships('big-two')[0];let hits=0,last,whole=0;
    const done=s.wait(90,()=>s.node()!=='wreck',t=>{
      if(hits<kicks&&t>12+hits*9){hits++;big.hull=whole*(1-.2*hits)-20;}
      if(t>1&&!whole){whole=big.hull;// what the scope shows of her is a wreck, and nothing grows back
        assert.ok(big.hull/big.maxHull<.35&&!big.maxShield&&!big.maxArmor&&big.partWear.engines===1&&big.partWear.turrets===1,'a dead ship');}
      assert.ok(!whole||!big.shield,'no shield grows back');last=[big.x,big.y,big.z];});
    near(done,60,8,kicks+' hits: it lands');assert.equal(s.run().counters.windows.value,kicks*10,'the pilot can read how far it has moved');assert.equal(s.flags()['ch5.windows'],windows,kicks+' hits');assert.equal(s.node(),'runners');
    const aim=windows==='lit'?seats.redOne:wreckPath.landings[kicks];
    assert.ok(Math.hypot(...last.map((value,i)=>value-aim[i]))<260,kicks+' hits: near '+aim.map(Math.round));
  }
});

test('H: a pilot who never fires sees the first runner reach the gate; the line waits for both',()=>{
  const s=toRunners();assert.equal(s.flags()['ch5.windows'],'lit','a wreck shot to pieces never lands');
  const out=s.wait(90,()=>s.node()!=='runners');near(out,56,7,'one is through');assert.equal(s.node(),'reported');
  const last=toRunners();last.wait(2);const craft=last.ships('last')[0];
  Object.assign(craft,{disabled:true,boardable:true,hull:craft.maxHull*.2});last.step(SLOW);assert.ok(!last.fired('nobody'));
  last.clear('r1');assert.equal(last.node(),'adrift');assert.equal(last.flags()['ch5.gallery'],'called');
  const wrecked=toRunners();wrecked.wait(1);wrecked.clear('r1','last');assert.equal(wrecked.node(),'home');assert.equal(wrecked.flags()['ch5.gallery'],'burned');
});

const toFork=()=>{const s=toRunners();s.wait(1);const craft=s.ships('last')[0];Object.assign(craft,{disabled:true,boardable:true,hull:craft.maxHull*.2,vx:0,vy:0,vz:0,speed:0});s.clear('r1');assert.equal(s.node(),'adrift');return {s,craft};};
const finish=s=>{s.wait(3);assert.equal(s.node(),'home');s.dock('epsilon','station');assert.equal(s.node(),'mess');s.choose('done');s.step(SLOW);assert.equal(s.run().stage,'success');
  assert.deepEqual(runBonusLines(s.run()),[s.flags()['ch5.windows']==='lit'?'Thirty windows, none broken. Bonus 150 cr.':'Thirty windows, broken. No bonus.']);};
const EARTH=30;// cr for one point of standing (docs/reviews/choice-values-20261224.md)

test('H: White Stars whose enemy somebody else has beaten stand guard, and never hang still',()=>{
  const s=toRunners();s.wait(2);s.down('big-one');s.wait(12);assert.equal(s.node(),'runners');
  const fleet=s.ships('relief');assert.ok(fleet.length>=3);
  for(const ship of fleet)assert.ok(ship.speed>5,ship.id+' moves: '+ship.speed+', '+ship.status);
});

test('G: a White Star as she is delivered can clear all thirty windows, if she keeps hitting the wreck',()=>{
  const s=toWreck(),big=s.ships('big-two')[0],bot=createBot();
  for(let i=0;i<70*30&&s.node()==='wreck';i++){s.safe();s.send(s.pilot,bot.step(s.pilot,{hostiles:[big],standoff:400,dt:1/30}));s.step(1/30);}
  assert.equal(s.flags()['ch5.windows'],'lit');assert.equal(s.node(),'runners');
});

test('I: the two answers are worth the same within 40 cr, the average equipment roll included',()=>{
  const fork=cheapSeats.nodes.adrift.choices,points=choice=>choice.effects.filter(effect=>effect.type==='reputation').reduce((sum,effect)=>sum+effect.amount,0);
  const {s,craft}=toFork();
  const region=s.region,world=region.get('epsilon'),grade={Regular:1,Rare:1.6,Unique:3,'Elite Unique':3};let sum=0;const rolls=600;
  addPilot(world,'roller','Roller');const roller=world.pilots.get('roller');roller.legalId='seat:roller';
  for(let i=0;i<rolls;i++){const item=world.sealLoot(roller,{defer:true,key:'roll-'+i,title:'x',destination:'station',family:'boarding',salvageRole:salvageRole(craft)});roller.account.rewardLedger.pending.length=0;sum+=outfits[item.baseOutfitId].price*grade[item.rarity];}
  assert.equal(boardingCredits(craft),250,'the boarding pays 250 cr by the class of its hull');
  const order=points(fork[0])*EARTH,ambition=boardingCredits(craft)+points(fork[1])*EARTH+sum/rolls;
  assert.ok(Math.abs(order-ambition)<=40,'order '+order+', ambition '+ambition.toFixed(0));
});

test('I to K: burned and boarded both come home; a team that is too late loses nothing but the ship',()=>{
  const burn=toFork().s;burn.choose('burn');assert.equal(burn.node(),'burn');burn.clear('last');finish(burn);assert.equal(burn.flags()['ch5.gallery'],'burned');
  const {s,craft}=toFork();s.choose('board');assert.equal(s.node(),'board');
  craft.plundered=true;craft.boardingState='plundered';s.wait(3,()=>s.node()!=='board');assert.equal(s.node(),'clear');
  near(s.wait(30,()=>s.node()!=='clear'),12,3,'Lochley fires');assert.ok(craft.destroyed);finish(s);assert.equal(s.flags()['ch5.gallery'],'boarded');
  const late=toFork().s;late.region.missionGraph.flags['ch5.windows']='dark';late.choose('board');late.run().elapsed=299.5;late.wait(3,()=>late.node()!=='board');assert.equal(late.node(),'outOfTime');
  assert.equal(late.run().stage,'active');late.wait(30,()=>late.node()!=='outOfTime');finish(late);assert.ok(!late.heard().has('scratched'));
});

// ---- 5.1 after it, and every kind of world that can be waiting (script section 8) ----
function world({year=2261,resolved=['ch4-endgame'],flags={}}={}){
  const region=newRegion(),home=region.get('epsilon');addPilot(home,'p','Pilot');const pilot=home.pilots.get('p');pilot.legalId='seat:p';
  advanceMissionSystem(region,0,definitions);const graph=region.missionGraph;graph.year=year;graph.resolved=[...resolved];graph.completed=[...resolved];Object.assign(graph.flags,flags);
  place(region,pilot,'epsilon',{portId:'station'});
  const offer=(id,who=pilot)=>!!missionSystemView(region,who,definitions).offers.find(row=>row.id===id)?.eligible;
  const accept=id=>assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:graph.worldRevision},definitions),graph.notice);
  return {region,home,pilot,graph,offer,accept,both:who=>[offer('ch5-cheap-seats',who),offer('ch5-tragedy',who)]};
}
test('old and new worlds: 5.0 is offered only in 2261, and 5.1 is never blocked for good',()=>{
  assert.deepEqual(world().both(),[true,false],'2261, 5.1 not begun: this one first');
  assert.deepEqual(world({year:2262}).both(),[false,true],'2262 by any other way');
  assert.deepEqual(world({year:2262,resolved:['ch4-endgame','ch5-tragedy']}).both(),[false,false],'5.1 done');
  assert.ok(world({year:2262,resolved:['ch4-endgame','ch5-tragedy']}).offer('ch5-veil'),'5.2 needs only 5.1');
  const old=world();old.graph.resolved.push('ch5-cheap-seats');old.accept('ch5-tragedy');assert.equal(old.graph.year,2262);assert.deepEqual(old.both(),[false,false],'5.1 running: this one is never offered');
  // Flown, then left: while it runs 5.1 waits; it opens when the run ends, and for a pilot who joins the world later.
  const w=world();w.accept('ch5-cheap-seats');assert.equal(w.graph.flags['ch5.gallery'],'called');assert.deepEqual(w.both(),[false,false],'running');
  const late=()=>{if(!w.home.pilots.has('late')){addPilot(w.home,'late','Late');const pilot=w.home.pilots.get('late');pilot.legalId='seat:late';place(w.region,pilot,'epsilon',{portId:'station'});}return w.home.pilots.get('late');};
  assert.deepEqual(w.both(late()),[false,false]);
  const run=w.graph.runs.at(-1);assert.ok(order(w.region,w.pilot,{action:'abandon'},run),w.graph.notice);advanceMissionSystem(w.region,.1,definitions);
  assert.notEqual(run.stage,'active');assert.deepEqual(w.both(),[false,true],'abandoned');assert.deepEqual(w.both(late()),[false,true],'and for the late pilot');
  // A run that vanished without a result leaves the flag `called` and nothing resolved.
  const lost=world();lost.accept('ch5-cheap-seats');lost.graph.runs.length=0;assert.deepEqual(lost.both(),[false,true],'vanished');
});

test('5.1 opens differently after each ending, and is unchanged for a world that never saw this',()=>{
  const voices=(flags,resolved=['ch5-cheap-seats'])=>{const s=telepathsRun({mission:telepaths,flags,resolved});assert.equal(s.run().node,'terms');
    return (s.view().voices??[]).map(voice=>voice.text).join(' | ');};
  const follows=voices({'ch5.gallery':'burned','ch5.liftNine':true}),reads=voices({'ch5.gallery':'boarded'}),lost=voices({'ch5.gallery':'called'});
  assert.match(follows,/you destroyed it/);assert.match(follows,/from Lift Nine/);assert.match(reads,/went aboard it first/);assert.doesNotMatch(reads,/Lift Nine/);assert.match(lost,/You still launched/);
  assert.doesNotMatch(voices({}),/asked for you by name|Lift Nine|launched/);
  assert.match(telepaths.nodes.terms.text,/^It is 2262\./);
});

test('`posted`: checked when written, counts only while the craft holds, and survives a save',()=>{
  const broken=change=>{const list=structuredClone(missionDefinitions),event=list.find(item=>item.id==='ch5-cheap-seats').nodes.hull.events.find(item=>item.id==='in-1');change(event.trigger);return ()=>validateMissionDefinitions(list);};
  assert.throws(broken(trigger=>{delete trigger.seconds;}));
  for(const seconds of [0,301,Infinity,NaN,'35'])assert.throws(broken(trigger=>{trigger.seconds=seconds;}),String(seconds));
  assert.throws(broken(trigger=>{trigger.group='escort';}),/sent to a post/);
  const s=toHull(),craft=s.ships('c1')[0];assert.equal(craft.missionPosted,undefined,'under way');
  s.wait(50,()=>craft.missionPosted>=10);assert.equal(JSON.parse(JSON.stringify(craft)).missionPosted,craft.missionPosted);
  const before=craft.missionPosted;s.region.missionOnline=new Set();for(let i=0;i<20;i++)s.step(SLOW);assert.equal(craft.missionPosted,before,'the clock stops while nobody is online');
});

test('what the pilot is told is true: the second warship is an enemy, the clear lines come only when they hold, and the marks point at the ship in question',()=>{
  const s=seatsRun(),alert=()=>s.view().alert,titles=()=>s.view().objectives.map(row=>row.objectiveType);
  s.wait(3);assert.ok(alert(),'the scout banner');assert.ok(!titles().includes('wait'),'no waiting while there is work: '+titles());
  s.down('looker');s.step(SLOW);assert.equal(s.node(),'scouts');assert.ok(!alert(),'and it goes with the scout');
  assert.equal(s.ships('noisy')[0].faction,'unknown');
  const hull=toHull(),big=hull.ships('big-two')[0];
  assert.ok(big.hostile!==false&&!big.protected&&big.legalRole==='pirate',JSON.stringify({role:big.legalRole,hostile:big.hostile}));
  assert.equal(big.faction,'unknown');
  hull.wait(3);hull.down('c2','c4');hull.wait(75,()=>hull.node()!=='hull');assert.ok(!hull.fired('one-each')&&!hull.fired('underside'),'no news of a craft that is gone');
  const {s:fork,craft}=toFork();assert.ok(!fork.heard().has('nobody'),'one is still there');assert.equal(fork.view().targetId??fork.view().objectives.find(row=>row.targetId)?.targetId,craft.id,'the question marks the ship');
  fork.choose('burn');fork.clear('last');fork.wait(6);assert.ok(fork.heard().has('nobody'));
});
