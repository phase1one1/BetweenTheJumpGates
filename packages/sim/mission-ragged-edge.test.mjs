// 5.2 The Ragged Edge on the real definition and the real controls: the lamp off the pier (flown, idle, from the dock, with a wingman who drops
// out and comes back), the raid's ways into the look at the empty bridge or past it, and the fork. The battle's engine is in
// chapter5-battle-mechanics.test.mjs; the failure endings are in chapter5.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,setInput} from './flight.mjs';
import {tickRegion,locate} from './regional.mjs';
import {definitions,newRegion,place,prepare,order} from './mission-autoplay-support.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {createBot} from './combat-bot.mjs';
import {applyHit} from './combat-strike.mjs';
import {ships,hover} from './fleet-battle-fixture.mjs';
import {raidDefinition,rig5} from './chapter5-fixture.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {zagrosRaid} from '../../content/missions/chapter5.mjs';
import {escort} from './escort-idle-pilot.mjs';

const DT=1/30,mission=definitions.find(item=>item.id==='ch5-ragged-edge'),port={portId:'zagros-port'},lampKey='zagros-port/pier-lamp';

// In the Shuttle Head, with the talk about the lamp over: the next thing is to launch.
function atThePier({extra=[]}={}){
  const region=newRegion(),home=region.get('epsilon');
  const pilots=['p',...extra].map(id=>{addPilot(home,id,'Pilot '+id);const pilot=home.pilots.get(id);pilot.legalId='seat:'+id;return pilot;}),[pilot]=pilots;
  prepare(region,mission,pilot);
  for(const each of pilots)place(region,each,'epsilon',{portId:'station'});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:mission.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1),heard=new Map(pilots.map(each=>[each.id,[]]));let seq=0;
  for(const each of pilots.slice(1))assert.ok(order(region,each,{action:'helpAndTrack'},run),region.missionGraph.notice);
  const send=(who,cmd)=>setInput(locate(region,who.id),who.id,{seq:seq=Math.max(seq,who.seq??0)+1,...cmd});
  const step=()=>{advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);
    for(const each of pilots)if(locate(region,each.id))for(const hail of missionHailsFor(region,each)){const id=hail.id.split(':').at(-1);if(!heard.get(each.id).includes(id))heard.get(each.id).push(id);}};
  const until=(done,seconds,each=()=>{})=>{for(let t=0;t<seconds;t+=DT){if(done())return t;each(t);step();}return done()?seconds:null;};
  const choose=(choiceId,who=pilot)=>assert.ok(order(region,who,{action:'choose',choiceId},run),choiceId+': '+region.missionGraph.notice);
  const launch=who=>{for(const interact of [true,false]){send(who,{interact});tickRegion(region,DT);}assert.equal(who.docked,false,'launched');};
  choose('go');for(const each of pilots)place(region,each,'zagros',port);step();assert.equal(run.node,'witness');choose('go');assert.equal(run.node,'signal');
  const bots=new Map(),flyAt=(who,goal,hold=0)=>{if(!bots.has(who))bots.set(who,createBot());send(who,bots.get(who).step(who,{hostiles:[],goal,hold,dt:DT}));};
  return {region,run,pilots,pilot,heard,send,step,until,choose,launch,flyAt,view:(who=pilot)=>missionSystemView(region,who,definitions).active,lamp:()=>run.stationLights?.find(light=>light.key===lampKey)};
}
const point=([x,y,z])=>({x,y,z});
const wholeCall=['hatch','loiter','admire','three','call','counting','return'];

test('the lamp: a pilot who flies to the marker sees three and nine, and then the dark, and the way back leads to the dock',()=>{
  const s=atThePier(),marker=mission.nodes.signal.optional.objective;
  assert.equal(s.lamp().lit,false);assert.equal(s.run.stationLights.length,2,'the hotel windows are lit and the lamp is there, dark');
  s.until(()=>false,30);assert.deepEqual([s.run.node,s.run.elapsed,s.heard.get('p').length],['signal',0,0],'nothing starts while the ship is still in the dock');
  s.launch(s.pilot);assert.deepEqual(s.view().position,marker.position,'the marker is off the pier');
  const plays=[];let reached=null;
  const took=s.until(()=>s.run.node!=='signal',120,t=>{s.flyAt(s.pilot,point(marker.position),150);
    if(reached===null&&s.run.optionalProgress?.status==='complete')reached=t;
    const {play,lit}=s.lamp(),last=plays.at(-1),now=play?play.kind+play.times+(play.uneven?'~':''):lit?'lit':'dark';if(last?.[0]!==now)plays.push([now,play?play.at:t]);});
  assert.ok(reached<28,'at the marker before the first flash: '+reached);assert.ok(took>70&&took<80,'a wait of a minute and a quarter: '+took);
  assert.deepEqual(plays.map(row=>row[0]),['dark','lit','flash3','flash9~','dark']);
  assert.equal(s.run.node,'back');assert.deepEqual(s.heard.get('p').filter(id=>wholeCall.includes(id)),wholeCall);
  assert.ok(!s.heard.get('p').includes('pier'),'the straight way out does not call the pier guard');
  assert.equal(s.view().siteId,'zagros-port');assert.equal(s.view().music,'silent');
  s.until(()=>false,8);assert.ok(s.heard.get('p').includes('closed'));
  place(s.region,s.pilot,'zagros',port);s.step();assert.equal(s.run.node,'button');
});

test('a pilot who does nothing still gets the whole call, and one who flies at the pier is told off once',()=>{
  const idle=atThePier();idle.launch(idle.pilot);
  assert.ok(idle.until(()=>idle.run.node==='back',95,()=>idle.send(idle.pilot,{brake:true}))!==null);assert.deepEqual(idle.heard.get('p').filter(id=>wholeCall.includes(id)),wholeCall);
  const curious=atThePier(),[x,y,z]=mission.nodes.signal.hails[0].trigger.position;curious.launch(curious.pilot);
  curious.until(()=>curious.heard.get('p').includes('pier'),40,()=>curious.flyAt(curious.pilot,{x:x+120,y:y+40,z},60));
  assert.ok(curious.heard.get('p').includes('pier'));assert.equal(curious.run.node,'signal','it changes nothing');
  assert.equal(curious.run.hailReceipts.filter(id=>id.endsWith(':pier')).length,1);
});

test('two pilots: one drops out in the middle of the call and comes back to a call that went on, and it stops with nobody there',()=>{
  const s=atThePier({extra:['q']}),[p,q]=s.pilots;s.launch(p);s.launch(q);
  s.until(()=>s.run.elapsed>49,60);
  const world=s.region.get('zagros');s.region.missionOnline=new Set(['seat:q']);world.pilots.delete(p.id);
  s.until(()=>false,8);assert.ok(s.run.elapsed>56,'the wingman still watches');assert.ok(s.heard.get('q').includes('call'));
  s.region.missionOnline=new Set();world.pilots.delete(q.id);const at=s.run.elapsed;s.until(()=>false,10);assert.equal(s.run.elapsed,at,'nobody there: it waits');
  s.region.missionOnline=new Set(['seat:p','seat:q']);world.pilots.set(p.id,p);world.pilots.set(q.id,q);
  assert.ok(s.until(()=>s.run.node==='back',45)!==null);assert.ok(s.heard.get('p').includes('return')&&s.heard.get('q').includes('return'));
  assert.ok(order(s.region,q,{action:'leave'},s.run),s.region.missionGraph.notice);place(s.region,p,'zagros',port);s.step();assert.equal(s.run.node,'button');
});

const beam=damage=>({name:'t',primitive:'projectile',damageType:'particle',damage,range:1000,fullRange:1000,endDamage:1});
function theRaid(seed=4){
  const m=zagrosRaid.points.convoy,r=rig5(seed,raidDefinition(),{systemId:'zagros',at:[m[0],m[1],m[2]-600]}),heard=new Set();
  const step=(seconds,command=()=>({}))=>{for(let i=0;i<Math.round(seconds*30)&&r.run.stage==='active';i++){r.driver.step([[r.p,command()]]);for(const hail of missionHailsFor(r.region,r.p))heard.add(hail.id.split(':').at(-1));}};
  return {...r,heard,step};
}
// Unmask the dark ship with a held lock and hurt it until it goes.
function driveOff(r){
  const [ship]=ships(r.region,r.run,'dark');
  for(let i=0;i<30*40&&!(ship.designatedSeconds>0);i++){hover(r.p,ship);r.step(DT,()=>({pdTarget:'traffic:'+ship.id}));}
  applyHit(ship,beam(1e9),10,null,{attackerId:r.p.id});
  for(let i=0;i<30*30&&r.run.node==='raid';i++)r.step(DT);
  assert.ok(ship.missionDeparted);
}

test('the dark ship driven off: the hulls go dark together, a pilot who looks sees the empty bridge, and the Rangers do not say it again',()=>{
  const r=theRaid();r.step(2);driveOff(r);
  assert.equal(r.run.node,'look');const hulls=ships(r.region,r.run,'raiders').filter(ship=>!ship.destroyed);
  assert.ok(hulls.length>0&&hulls.every(ship=>ship.crippled&&ship.disabled));
  assert.ok(!r.heard.has('never-seen'));const near=hulls[0],view=missionSystemView(r.region,r.p,[r.def]).active;
  assert.ok(view.targetId&&hulls.some(ship=>ship.id===view.targetId),'the marker is on a raider');
  assert.deepEqual(view.objectives.map(row=>row.line??row.text),['Look in at the nearest raider'],'one task, and no waiting for a message');
  // A pilot who comes in too fast hits her, and she is still there to look into.
  const whole=near.hull;for(let i=0;i<20;i++){Object.assign(r.p,{x:near.x,y:near.y,z:near.z+20,vx:0,vy:0,vz:-300,speed:300,shield:r.p.maxShield});r.step(.05);}
  assert.ok(!near.destroyed&&near.hull===whole,'a bump does not break a stopped mission ship');
  Object.assign(r.p,{x:near.x+900,y:near.y,z:near.z,vx:0,vy:0,vz:0,speed:0});
  r.step(4);assert.ok(r.heard.has('ask'));assert.equal(r.run.node,'look');
  Object.assign(r.p,{x:near.x+150,y:near.y,z:near.z,vx:0,vy:0,vz:0,speed:0});r.step(2);
  assert.ok(r.heard.has('seats')&&!r.heard.has('saw'));
  Object.assign(r.p,{x:near.x+900});r.step(9);// one look is enough: the second line comes whether he stays or not
  assert.ok(r.heard.has('saw'));assert.equal(r.run.node,'home');r.step(3);assert.ok(!r.heard.has('searched'));
});

test('a pilot who does not look is told by the Rangers after a minute, once',()=>{
  const r=theRaid();r.step(2);driveOff(r);assert.equal(r.run.node,'look');
  Object.assign(r.p,{x:r.p.x+5000,vx:0,vy:0,vz:0,speed:0});r.step(55);assert.equal(r.run.node,'look');
  const rangers=()=>ships(r.region,r.run,'rangers').filter(ship=>!ship.missionRetiring&&ship.missionVortex?.kind!=='depart');
  assert.equal(rangers().length,2,'the Rangers who search the wrecks are there');r.step(7);
  assert.equal(r.run.node,'home');assert.ok(r.heard.has('searched')&&!r.heard.has('seats'));
  r.step(20);assert.ok(!r.run.receipts.some(id=>id.endsWith(':home:event:searched')),'not a second time on the way home');
});

test('a pilot who stops the raid and never finds the dark ship looks inside too, if one hull of the three is whole; the dark ship leaves',()=>{
  const r=theRaid();r.step(2);const [whole,...rest]=ships(r.region,r.run,'raiders');
  for(const ship of [...rest,...ships(r.region,r.run,'drones')])Object.assign(ship,{hull:0,destroyed:true});
  r.step(.2);assert.equal(r.run.node,'raid','one is still fighting');
  Object.assign(whole,{disabled:true,hull:whole.maxHull*.1,shield:0});r.step(.2);assert.equal(r.run.node,'look');
  const view=missionSystemView(r.region,r.p,[r.def]).active;assert.equal(view.targetId,whole.id,'the marker is on the hull that is left');
  Object.assign(r.p,{x:whole.x+5000,vx:0,vy:0,vz:0,speed:0});r.step(40);
  assert.ok(!whole.destroyed,'nobody shoots at a hull that has stopped');assert.equal(r.run.node,'look');assert.ok(r.heard.has('never-seen'),'and Teral says that there was one more');
  assert.ok(ships(r.region,r.run,'dark').every(ship=>ship.missionDeparted||ship.missionWithdrawing||ship.missionVortex||ship.inTransit),'the dark ship does not stay to be found');
  Object.assign(r.p,{x:whole.x+150,y:whole.y,z:whole.z,vx:0,vy:0,vz:0,speed:0});r.step(11);
  assert.ok(r.heard.has('seats')&&r.heard.has('saw'));assert.equal(r.run.node,'home');
});

test('no hull left to look at: straight home, and Teral says what the Rangers found',()=>{
  for(const found of [true,false]){
    const r=theRaid();r.step(2);
    for(const ship of ships(r.region,r.run,'raiders'))Object.assign(ship,{hull:0,destroyed:true});
    if(found)driveOff(r);else{for(const ship of ships(r.region,r.run,'drones'))Object.assign(ship,{hull:0,destroyed:true});r.step(.2);}
    assert.equal(r.run.node,'home',found?'dark ship gone':'dark ship never found');r.step(3);
    assert.ok(!r.heard.has('searched'),'nobody has searched a wreck in three seconds');r.step(16);assert.ok(r.heard.has('searched'));if(!found)assert.ok(r.heard.has('never-seen'));
    assert.ok(ships(r.region,r.run,'dark').every(ship=>ship.missionDeparted||ship.missionWithdrawing||ship.missionVortex||ship.inTransit),'the dark ship does not stay');
  }
});

test('Teral speaks of all three warships only while all three are after the freighter',()=>{
  const at80=(kill)=>{const r=theRaid();r.step(1);
    for(const group of ['freighter','rangers'])for(const ship of ships(r.region,r.run,group))Object.assign(ship,{hull:1e7,maxHull:1e7});
    const raiders=ships(r.region,r.run,'raiders');for(const ship of raiders)Object.assign(ship,{hull:1e7,maxHull:1e7});
    if(kill)Object.assign(raiders[0],{hull:0,destroyed:true});
    // They arrive one at a time: fly until the last is in the fight.
    r.step(85);return r.heard.has('turn');};
  assert.equal(at80(true),false);assert.equal(at80(false),true);
});

test('the fork at the hatch: both answers finish the mission, pay what the card says and leave the flag that 5.3 and 5.4 read',()=>{
  for(const [choice,value,paid,ranger] of [['tell','told',1000,8],['keep','kept',1500,0]]){
    const region=newRegion(),home=region.get('epsilon');addPilot(home,'p','Pilot');const pilot=home.pilots.get('p');pilot.legalId='seat:p';
    prepare(region,mission,pilot);place(region,pilot,'epsilon',{portId:'station'});
    assert.ok(missionOrder(region,pilot,{action:'accept',missionId:mission.id,offerRevision:region.missionGraph.worldRevision},definitions));
    const run=region.missionGraph.runs.at(-1),before=pilot.account.credits,standing=pilot.account.missionStanding?.ranger??0;
    run.node='home';place(region,pilot,'epsilon',{portId:'station'});advanceMissionSystem(region,DT,definitions);
    assert.equal(run.node,'flask');assert.ok(order(region,pilot,{action:'choose',choiceId:choice},run),region.missionGraph.notice);assert.equal(run.node,'thanks');
    const voices=missionSystemView(region,pilot,definitions).active.voices;assert.equal(voices.length,1);assert.match(voices[0].text,value==='told'?/asked Zack/:/I’m handling it/);
    assert.ok(order(region,pilot,{action:'choose',choiceId:'done'},run),region.missionGraph.notice);collectSharedRewards(region,run,pilot);
    assert.equal(run.stage,'success');assert.equal(region.missionGraph.flags['ch5.flask'],value);
    assert.equal(pilot.account.credits-before,paid);assert.equal((pilot.account.missionStanding?.ranger??0)-standing,ranger);
  }
});

test('a hail near a place takes a position or a group, never both, and a finite one',()=>{
  const withTrigger=trigger=>{const copy=structuredClone(mission);copy.nodes.signal.hails[0].trigger={kind:'proximity',distance:200,...trigger};return ()=>validateMissionDefinitions(definitions.map(item=>item.id===copy.id?copy:item));};
  assert.doesNotThrow(withTrigger({position:[1,2,3]}));
  for(const bad of [{},{position:[1,2]},{position:[1,2,NaN]},{position:[1,2,3],group:'dark'},{position:[1,2,3],distance:5}])assert.throws(withTrigger(bad),/hail/);
});

// Three warships whose first salvos landed together broke her in two seconds: nobody can guard that.
test('the raiders reach Green Ninth one at a time, and she breaks up only if the pilot never fires',()=>{
  const first=new Map();let begun=null,crippled=false;
  const result=escort({id:'ch5-ragged-edge',node:'raid',start:'convoy',ward:['freighter'],systemId:'zagros'},{seed:1,watch:({region,run,seconds})=>{
    if(run().node!=='raid')return;begun??=seconds;
    const [ward]=ships(region,run(),'freighter'),raiders=ships(region,run(),'raiders').map(ship=>ship.id);crippled||=!!ward?.disabled;
    for(const hit of region.get('zagros').impacts??[])if(hit.targetId===ward?.id&&raiders.includes(hit.ownerId)&&!first.has(hit.ownerId))first.set(hit.ownerId,seconds-begun);
  }});
  const times=[...first.values()];
  assert.equal(times.length,3,'all three get to her: '+times);
  for(let i=1;i<3;i++)assert.ok(times[i]-times[i-1]>=5,'each comes as its own event: '+times);
  assert.ok(result.lost-begun>=45,'there is time to act: lost at '+(result.lost-begun));
  assert.ok(result.allLost&&!crippled,'nobody helped: she is destroyed, never a hulk');
});
