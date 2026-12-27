// 2.3 leg one meets the finale (owner 2026-12-18): Na’Kal’s cruiser covers the relief lane at Narn on both fork paths, cannot be lost there
// and never turns on the pilot; Ha’Rin loads its worst wounded on the clinic and the seized paths, and they leave the hold at Babylon 5.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addPilot,setInput,withinSiteRange} from './flight.mjs';
import {locate,plotCourse,tickRegion} from './regional.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';
import {npcShipCount} from './fleet-roster.mjs';
import {steerToward} from './combat-bot.mjs';
import {landmarkPoint} from './mission-routes.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {place,newRegion,prepare} from './mission-autoplay-support.mjs';

const DT=1/30;
const chapter=missionDefinitions.find(definition=>definition.id==='ch2-twilight');

function fixture(choice,loadout){
  const region=newRegion(),home=region.get('epsilon');seedSimRandom(region,1);
  addPilot(home,'carrier','Carrier',loadout);
  const carrier=home.pilots.get('carrier');carrier.legalId='seat:carrier';
  prepare(region,chapter,carrier);
  place(region,carrier,'epsilon',{portId:'station'});
  assert.ok(missionOrder(region,carrier,{action:'accept',missionId:chapter.id,offerRevision:region.missionGraph.worldRevision},missionDefinitions));
  const run=()=>region.missionGraph.runs.at(-1);
  const choose=choiceId=>assert.ok(missionOrder(region,carrier,{action:'choose',runId:run().id,runRevision:run().revision,choiceId},missionDefinitions),region.missionGraph.notice);
  const step=(seconds=DT)=>{for(let t=0;t<seconds-1e-9;t+=DT){advanceMissionSystem(region,DT,missionDefinitions);tickRegion(region,DT);}};
  choose('load');
  if(!choice)return {region,carrier,run,choose,step,flags:()=>region.missionGraph.flags};// still at Babylon 5, with the crate aboard
  place(region,carrier,'narn',{position:chapter.nodes.narnApproach.objective.position});
  step();assert.equal(run().node,'surrender');
  choose(choice);
  return {region,carrier,run,choose,step,flags:()=>region.missionGraph.flags};
}

for(const choice of ['declare','run']){
  test(`2.3 ${choice}: Na’Kal’s cruiser covers the relief lane, takes the patrol’s fire, survives and hails the pilot`,()=>{
    const c=fixture(choice),narn=c.region.get('narn');
    const scanner=findMissionEntities(c.region,c.run(),choice==='run'?'customs':'duty-post')[0];
    // On the lane past the post, out of the scan ring: the clash and the cruiser come in together.
    place(c.region,c.carrier,'narn',{position:[scanner.x+1500,scanner.y,scanner.z+1500]});
    c.step(5);
    assert.equal(narn.clash?.phase,'live','the authored raid is still admitted first');
    const [cruiser]=findMissionEntities(c.region,c.run(),'jador-cruiser'),patrol=findMissionEntities(c.region,c.run(),'occupation-patrol');
    assert.ok(cruiser,'the cruiser is at Narn');assert.equal(cruiser.hullId,'gquan');
    assert.ok(patrol.length>0,'a Centauri patrol is on it');
    assert.equal(narn.traffic.includes(cruiser),true);
    // Scenery: no “Protect” or “Target” marker may pull the pilot off the lane.
    for(const ship of [cruiser,...patrol])assert.equal(ship.missionRole,undefined,ship.name);
    // Beside the cruiser, outside any scan: a hail is only in the feed for a while, so listen as it arrives.
    place(c.region,c.carrier,'narn',{position:[cruiser.x+1200,cruiser.y,cruiser.z]});
    let hit=false,onPilot=false,heard=false;
    for(let i=0;i<60*30&&patrol.some(ship=>!ship.destroyed&&!ship.disabled);i++){
      c.step();
      hit||=narn.impacts.some(impact=>impact.targetId===cruiser.id&&patrol.some(ship=>ship.id===impact.ownerId));
      heard||=missionHailsFor(c.region,c.carrier).some(hail=>hail.speaker.startsWith('Captain Na’Kal')&&/relief ship/i.test(hail.text));
      onPilot||=patrol.some(ship=>ship.npcTarget===c.carrier.id||ship.aggressor===c.carrier.id);
    }
    assert.ok(heard,'Na’Kal hails the pilot');
    assert.ok(hit,'the cruiser takes the patrol’s fire');
    assert.equal(onPilot,false,'the patrol never turns on the pilot');
    assert.ok(!cruiser.destroyed&&cruiser.hull>0,'the cruiser cannot be lost at Narn');
  });
}

// A player's flight, not a teleport: the chapter's first ship at full throttle from the approach point to the dock; on the customs route, round the charted flank and clear of the scan ring.
for(const choice of ['declare','run']){
  test(`2.3 ${choice}, flown at full speed: the cruiser is there, in view and heard before the pilot docks`,()=>{
    const c=fixture(choice,'kestrel-interceptor'),p=c.carrier,node=c.run().node,narn=c.region.get('narn');
    const far=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),port=narn.sites.find(site=>site.id==='narn-port');
    const [fx,fy,fz]=landmarkPoint('narn','gate',{across:1300,along:-1358.2}),route=choice==='run'?[{x:fx,y:fy,z:fz},port]:[port];
    let seq=p.seq??0,inView=0,heard=false,clash=false,t=0;
    for(let n=0;n<120*30&&c.run().node===node;n++,t+=DT){
      if(route.length>1&&far(p,route[0])<300)route.shift();
      const customs=choice==='run'?findMissionEntities(c.region,c.run(),'customs')[0]:null,ahead=far(p,route[0])||1;
      const gap=customs?far(p,customs):Infinity,push=gap<900?(550/gap)**2:0,bend=axis=>p[axis]+1000*((route[0][axis]-p[axis])/ahead+(push?push*(p[axis]-customs[axis])/gap:0));
      const helm=steerToward(p,{x:bend('x'),y:bend('y'),z:bend('z')}),input={turn:helm.turn,look:helm.look,thrust:helm.angle<1?1:.2};
      if(route.length===1&&withinSiteRange(p,port))Object.assign(input,{thrust:0,brake:true,interact:n%2===0});
      setInput(narn,p.id,{seq:++seq,...input});c.step();
      clash||=narn.clash?.phase==='live';
      heard||=missionHailsFor(c.region,p).some(hail=>hail.speaker.startsWith('Captain Na’Kal'));
      const [cruiser]=findMissionEntities(c.region,c.run(),'jador-cruiser');
      if(cruiser&&!p.docked&&steerToward(p,cruiser).angle<.7&&far(p,cruiser)<3500)inView+=DT;
    }
    assert.equal(c.run().node,'clinic','the pilot flew to the dock with the crate, after '+t.toFixed(0)+' s');
    assert.ok(heard,'Na’Kal hails before the pilot docks');
    assert.ok(inView>2,'the cruiser is ahead of the pilot for a while: '+inView.toFixed(1)+' s');
    assert.ok(clash,'the shared raid is still admitted');
  });
}

test('2.3 in a crowded Narn: Na’Kal still arrives and hails when there is no room for the raid',()=>{
  const c=fixture('declare'),narn=c.region.get('narn');
  // Full to the ship budget, which is what holds a raid back ('capacity').
  const wave=narn.fleetWaves.find(row=>row.standing);assert.ok(wave,'Narn has a standing fleet');
  for(let i=0;shipBudgetFor('narn',narn.warLevel)-npcShipCount(narn)>=3;i++)wave.members.push({...structuredClone(wave.members[0]),id:'fill-'+i});
  const post=findMissionEntities(c.region,c.run(),'duty-post')[0];
  place(c.region,c.carrier,'narn',{position:[post.x+1500,post.y,post.z+1500]});
  let heard=false;
  for(let i=0;i<8*30;i++){c.step();heard||=missionHailsFor(c.region,c.carrier).some(hail=>hail.speaker.startsWith('Captain Na’Kal'));}
  assert.notEqual(narn.clash?.phase,'live','there was no room for the raid');
  assert.equal(findMissionEntities(c.region,c.run(),'jador-cruiser').length,1,'the cruiser is at Narn within 8 s');
  assert.ok(heard,'Na’Kal hails the pilot');
});

test('2.3 clinic path: Ha’Rin loads the cruiser’s wounded, Franklin’s Medlab receives them at Babylon 5 and the finale knows the pilot',()=>{
  const c=fixture('declare');
  place(c.region,c.carrier,'narn',{portId:'narn-port'});c.step();
  assert.equal(c.run().node,'clinic');
  assert.equal(c.carrier.account.missionCargo,undefined,'the crate is delivered');
  c.choose('open');
  assert.equal(c.run().node,'homeward');
  assert.equal(c.carrier.account.missionCargo?.id,'narn-wounded');
  assert.equal(c.carrier.account.missionCargo.contraband,false,'the wounded are not contraband');
  assert.equal(c.flags()['ch2.narnWounded'],'aboard');assert.equal(c.flags()['ch2.clinicOpen'],true);
  place(c.region,c.carrier,'epsilon',{portId:'station'});c.step();
  assert.equal(c.run().node,'sanctuaryDock');
  assert.equal(c.carrier.account.missionCargo,undefined,'the wounded leave the hold at Babylon 5');
  assert.equal(c.flags()['ch2.narnWounded'],'medlab');
});

test('2.3 seized path: the confiscated crate does not block the wounded, who still reach Medlab',()=>{
  const c=fixture('run');
  c.carrier.account.missionCargo.detected=true;c.step();
  assert.equal(c.run().node,'seized');
  assert.equal(c.carrier.account.missionCargo?.id,'clinic-supplies','the seized lot is still on record');
  place(c.region,c.carrier,'narn',{portId:'narn-port'});c.step();
  assert.equal(c.run().node,'seizedWounded');
  c.choose('turnHome');
  assert.equal(c.run().node,'homeward');
  assert.equal(c.carrier.account.missionCargo?.id,'narn-wounded');
  assert.equal(c.flags()['ch2.clinicOpen'],false);assert.equal(c.flags()['ch2.clinicCargo'],'smuggled');
  place(c.region,c.carrier,'epsilon',{portId:'station'});c.step();
  assert.equal(c.run().node,'sanctuaryDock');assert.equal(c.flags()['ch2.narnWounded'],'medlab');
});

test('2.3 a ship lost on the way home still reaches the sanctuary briefing, without the wounded',()=>{
  const c=fixture('declare');
  place(c.region,c.carrier,'narn',{portId:'narn-port'});c.step();c.choose('open');
  c.carrier.account.shipGeneration=(c.carrier.account.shipGeneration??0)+1;c.step();
  assert.equal(c.run().node,'sanctuaryDock');assert.equal(c.run().stage,'active');
  assert.equal(c.flags()['ch2.narnWounded'],'aboard','only a delivery sets medlab');
});

test('2.3 a run without the wounded flag (an older save given the new battle) hears exactly the original Na’Kal lines',()=>{
  const battle=chapter.nodes.sanctuaryBattle,eligible=(rows,ids,flags)=>rows.filter(row=>ids.includes(row.id)&&(!row.when||testMissionPredicate(row.when,{flags},{}))).map(row=>row.id);
  for(const [flags,hail,exit] of [[{},'jador','jump-out'],[{'ch2.narnWounded':'aboard'},'jador','jump-out'],[{'ch2.narnWounded':'medlab'},'jador-carried','jump-out-carried']]){
    assert.deepEqual(eligible(battle.events,['jador','jador-carried'],flags),[hail]);
    assert.deepEqual(eligible(battle.events,['jump-out','jump-out-carried'],flags),[exit]);
  }
});

// The two long flights, flown on the real gate course (autopilot, hyperspace, arrival): what the pilot hears, and when.
function course(c,from,to,launch){
  const p=c.carrier,node=c.run().node,heard=[],near=new Map();let t=0;
  const listen=()=>{for(const hail of missionHailsFor(c.region,p))if(!heard.some(row=>row.id===hail.id))heard.push({id:hail.id,name:hail.id.split(':').at(-1),speaker:hail.speaker,t});};
  c.region.missionOnline=new Set([p.legalId]);
  place(c.region,p,from,{portId:from==='narn'?'narn-port':'station'});for(let i=0;i<30;i++)c.step();// a player reads the step docked: no line may be spent there
  place(c.region,p,from,{position:launch});assert.ok(plotCourse(c.region.get(from),p.id,{destination:to}));
  for(;t<200&&c.run().node===node&&!(p.jump===null&&!p.gateStage&&locate(c.region,p.id)?.systemId===to);t+=DT){
    Object.assign(p,{hull:99999,maxHull:99999,shield:9999});c.step();// an ambush on the lane may delay the ship, never end the test
    listen();
    if(!p.jump)for(const group of ['refugee-transport','refugee-ship','refugee-ship-b','relief-tug'])for(const ship of findMissionEntities(c.region,c.run(),group))
      near.set(group,Math.min(near.get(group)??Infinity,Math.hypot(ship.x-p.x,ship.y-p.y,ship.z-p.z)));
  }
  c.step();if(c.run().node===node)listen();
  return {heard,near,t,names:heard.map(row=>row.name)};
}
const FAST='meridian-courier~laserHead~escortScreen~defenseMinigun_r1_sd135~portMarines~ablativePlating~gateScanner~courierDrive_e~fusionReactor~gimbalJets~~massExpansionS';
for(const loadout of [undefined,FAST]){
  test('2.3 the way to Narn in a '+(loadout?'fast':'stock')+' ship: refugee ships pass close by, and the council feed is heard in canon order and to its end',()=>{
    const c=fixture(null,loadout),flight=course(c,'epsilon','narn',[90,60,150]);
    assert.equal(c.run().node,'surrender');
    assert.deepEqual(flight.names,['isn','refugees','turned-back','terms','ordered-out','gkar','gkar-free']);
    assert.equal(flight.near.size,4);for(const [group,metres] of flight.near)assert.ok(metres<250&&metres>70,group+' passed at '+Math.round(metres)+' m');
    // The radio shows only the newest line: each needs its own time on the air, and the last has its own before the scene at Narn opens.
    flight.heard.forEach((row,n)=>{const seconds=(flight.heard[n+1]?.t??flight.t)-row.t;assert.ok(seconds>=2.5,row.name+' is on the air for '+seconds.toFixed(1)+' s');});
    // What the flight told is not told again.
    assert.doesNotMatch(chapter.nodes.surrender.text,/thousand years|Gorash/);
    // The ships leave with the step: they dock, and none stays for the battle.
    for(let i=0;i<150*30&&[...flight.near.keys()].some(group=>findMissionEntities(c.region,c.run(),group).some(ship=>!ship.missionExit));i++)c.step();
    for(const group of flight.near.keys())assert.ok(findMissionEntities(c.region,c.run(),group).every(ship=>ship.missionExit?.kind==='dock'),group+' has docked');
  });
}
test('2.3 the way home: one call at a time, and two of the wounded speak while they are aboard',()=>{
  for(const aboard of [true,false]){
    const c=fixture('declare',FAST);place(c.region,c.carrier,'narn',{portId:'narn-port'});c.step();c.choose('open');
    if(!aboard)c.flags()['ch2.narnWounded']='lost';
    const flight=course(c,'narn','epsilon',[120,92,900]);
    assert.deepEqual(flight.names,aboard?['gunner','engine-hand','sheridan','vestara','clinic-open','medlab']:['sheridan','vestara','clinic-open','cc-cleared']);
    for(let i=1;i<flight.heard.length;i++)assert.ok(flight.heard[i].t-flight.heard[i-1].t>=4,flight.heard[i].name+' leaves room for the line before it: '+(flight.heard[i].t-flight.heard[i-1].t).toFixed(1)+' s');
  }
});
test('2.3 whoever sold the cruiser is not thanked for her escape, by anyone; whoever did not still is',()=>{
  const {cruiserEscaped,fall,fallAfter,sanctuaryBattle}=chapter.nodes,praise=/the Narn remember|pass on his thanks|first round|nurse to tell you|stood with us when|relief ship\. Keep/i;
  for(const bounty of ['taken','refused'])for(const wounded of ['medlab','aboard']){
    const flags={'ch2.sanctuaryBounty':bounty,'ch2.sanctuaryCruiser':'escaped','ch2.narnWounded':wounded};
    const heard=rows=>{const slots=new Set();return rows.filter(row=>(!row.when||testMissionPredicate(row.when,{flags},{}))&&!(row.slot&&slots.has(row.slot))&&(row.slot&&slots.add(row.slot),true));};
    for(const node of [cruiserEscaped,fall,fallAfter])assert.equal(heard(node.voices).some(voice=>praise.test(voice.text)),bounty==='refused',bounty+' '+wounded+': '+node.title);
    const exits=heard(sanctuaryBattle.events.filter(event=>event.id.startsWith('jump-out')));
    assert.deepEqual(exits.map(event=>event.id),[bounty==='taken'?'jump-out-sold':wounded==='medlab'?'jump-out-carried':'jump-out']);
    for(const node of [fall,fallAfter])assert.equal(heard(node.voices).some(voice=>/who told the Centauri/.test(voice.text)),bounty==='taken');
  }
  assert.doesNotMatch(cruiserEscaped.text,/Civilian/,'what everybody reads thanks Alpha Wing alone');
});
test('2.3 the ending without the crate says what became of the wounded and of the cruiser',()=>{
  const choice=chapter.nodes.fallAfter.choices[0];
  const page=flags=>(choice.epilogues.find(row=>testMissionPredicate(row.when,{flags},{}))?.text)??choice.epilogue;
  for(const wounded of ['medlab','lost'])for(const cruiser of ['escaped','lost','stranded']){
    const text=page({'ch2.narnWounded':wounded,'ch2.sanctuaryCruiser':cruiser}),at=wounded+' '+cruiser;
    assert.match(text,/clinic stays open with almost no medicine/,at);
    assert.equal(/Medlab/.test(text),wounded==='medlab',at);
    assert.equal(/reached the gate with you beside it/.test(text),cruiser==='escaped',at);
    assert.equal(/you could not protect it/.test(text),cruiser!=='escaped',at);
  }
});
test('2.3 every ending closes in the Zócalo, where Londo is asked what he saw',()=>{
  for(const id of ['fall','fallAfter','fallLost'])assert.match(chapter.nodes[id].voices.at(-1).text,/Londo Mollari.*“I saw\.\.\. nothing\.”/);
});
