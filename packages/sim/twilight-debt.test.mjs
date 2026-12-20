// 2.3 leg one meets the finale (owner 2026-12-18): Ja’Dor’s cruiser covers the relief lane at Narn on both fork paths, cannot be lost there
// and never turns on the pilot; Ha’Rin loads its worst wounded on the clinic and the seized paths, and they leave the hold at Babylon 5.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addPilot,setInput,withinSiteRange} from './flight.mjs';
import {tickRegion} from './regional.mjs';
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
  place(region,carrier,'narn',{position:chapter.nodes.narnApproach.objective.position});
  step();assert.equal(run().node,'surrender');
  choose(choice);
  return {region,carrier,run,choose,step,flags:()=>region.missionGraph.flags};
}

for(const choice of ['declare','run']){
  test(`2.3 ${choice}: Ja’Dor’s cruiser covers the relief lane, takes the patrol’s fire, survives and hails the pilot`,()=>{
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
      heard||=missionHailsFor(c.region,c.carrier).some(hail=>hail.speaker.startsWith('Captain Ja’Dor')&&/relief ship/i.test(hail.text));
      onPilot||=patrol.some(ship=>ship.npcTarget===c.carrier.id||ship.aggressor===c.carrier.id);
    }
    assert.ok(heard,'Ja’Dor hails the pilot');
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
      heard||=missionHailsFor(c.region,p).some(hail=>hail.speaker.startsWith('Captain Ja’Dor'));
      const [cruiser]=findMissionEntities(c.region,c.run(),'jador-cruiser');
      if(cruiser&&!p.docked&&steerToward(p,cruiser).angle<.7&&far(p,cruiser)<3500)inView+=DT;
    }
    assert.equal(c.run().node,'clinic','the pilot flew to the dock with the crate, after '+t.toFixed(0)+' s');
    assert.ok(heard,'Ja’Dor hails before the pilot docks');
    assert.ok(inView>2,'the cruiser is ahead of the pilot for a while: '+inView.toFixed(1)+' s');
    assert.ok(clash,'the shared raid is still admitted');
  });
}

test('2.3 in a crowded Narn: Ja’Dor still arrives and hails when there is no room for the raid',()=>{
  const c=fixture('declare'),narn=c.region.get('narn');
  // Full to the ship budget, which is what holds a raid back ('capacity').
  const wave=narn.fleetWaves.find(row=>row.standing);assert.ok(wave,'Narn has a standing fleet');
  for(let i=0;shipBudgetFor('narn',narn.warLevel)-npcShipCount(narn)>=3;i++)wave.members.push({...structuredClone(wave.members[0]),id:'fill-'+i});
  const post=findMissionEntities(c.region,c.run(),'duty-post')[0];
  place(c.region,c.carrier,'narn',{position:[post.x+1500,post.y,post.z+1500]});
  let heard=false;
  for(let i=0;i<8*30;i++){c.step();heard||=missionHailsFor(c.region,c.carrier).some(hail=>hail.speaker.startsWith('Captain Ja’Dor'));}
  assert.notEqual(narn.clash?.phase,'live','there was no room for the raid');
  assert.equal(findMissionEntities(c.region,c.run(),'jador-cruiser').length,1,'the cruiser is at Narn within 8 s');
  assert.ok(heard,'Ja’Dor hails the pilot');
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

test('2.3 a run without the wounded flag (an older save given the new battle) hears exactly the original Ja’Dor lines',()=>{
  const battle=chapter.nodes.sanctuaryBattle,eligible=(rows,ids,flags)=>rows.filter(row=>ids.includes(row.id)&&(!row.when||testMissionPredicate(row.when,{flags},{}))).map(row=>row.id);
  for(const [flags,hail,exit] of [[{},'jador','jump-out'],[{'ch2.narnWounded':'aboard'},'jador','jump-out'],[{'ch2.narnWounded':'medlab'},'jador-carried','jump-out-carried']]){
    assert.deepEqual(eligible(battle.hails,['jador','jador-carried'],flags),[hail]);
    assert.deepEqual(eligible(battle.events,['jump-out','jump-out-carried'],flags),[exit]);
  }
});
