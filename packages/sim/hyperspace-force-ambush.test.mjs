// The test-only forced ambush (B5_TEST_FORCE_AMBUSH): gated to temporary hosts, and a hit on any lane when on.
import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createRegion,joinRegion,plotCourse,tickRegion,locate} from './regional.mjs';
import {inHyper} from './hyperspace.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {forceAmbush,forcedAmbushFromEnv} from './hyperspace-ambush.mjs';

after(()=>forceAmbush(null));

test('the environment switch works only on a temporary host and only with a known kind',()=>{
  assert.equal(forcedAmbushFromEnv({}),null);
  assert.equal(forcedAmbushFromEnv({B5_TEST_FORCE_AMBUSH:'shadow'}),'shadow');
  assert.throws(()=>forcedAmbushFromEnv({B5_TEST_FORCE_AMBUSH:'raiders',B5_DEV_SAVE:'epsilon'}),/temporary host/);
  assert.throws(()=>forcedAmbushFromEnv({B5_TEST_FORCE_AMBUSH:'raiders',B5_PILOT_DATABASE_URL:'postgres://x'}),/temporary host/);
  assert.throws(()=>forcedAmbushFromEnv({B5_TEST_FORCE_AMBUSH:'bogus'}),/raiders, centauri or shadow/);
  assert.throws(()=>forceAmbush('bogus'));
});

function fly(kind) {
  forceAmbush(kind);
  const region=createRegion();
  joinRegion(region,'p','p');
  tickRegion(region,1/30);
  const source=region.get('epsilon'),pilot=locate(region,'p').pilots.get('p');
  assert.equal(plotCourse(source,'p',{destination:'carthage_reach'}),true);
  placeAtSlot(source,pilot);pilot.gateStage.staged=true;
  for(let i=0;i<30*40 && !inHyper(pilot);i++)tickRegion(region,1/30);
  assert.ok(inHyper(pilot));
  const seen={alert:false,fight:null};
  for(let i=0;i<30*60 && !seen.fight;i++){
    tickRegion(region,1/30);
    if(pilot.hyper?.alert)seen.alert=true;
    const entry=Object.values(region.hyper.combat??{})[0];
    if(entry)seen.fight=entry;
  }
  return seen;
}

test('forced on: an ambush of the asked kind happens with no war lane, after the warning',()=>{
  for(const kind of ['raiders','centauri','shadow']) {
    const seen=fly(kind);
    assert.equal(seen.alert,true,kind+' warned');
    assert.ok(seen.fight,kind+' fight opened');
    assert.equal(seen.fight.kind,kind);
    assert.equal(!!seen.fight.scoutId,kind==='shadow');
  }
});

test('forced off: the same quiet lane is not ambushed',()=>{
  forceAmbush(null);
  const seen=(()=>{
    const region=createRegion();joinRegion(region,'p','p');tickRegion(region,1/30);
    const source=region.get('epsilon'),pilot=locate(region,'p').pilots.get('p');
    plotCourse(source,'p',{destination:'carthage_reach'});placeAtSlot(source,pilot);pilot.gateStage.staged=true;
    for(let i=0;i<30*40 && !inHyper(pilot);i++)tickRegion(region,1/30);
    for(let i=0;i<30*60;i++)tickRegion(region,1/30);
    return Object.keys(region.hyper.combat??{}).length;
  })();
  assert.equal(seen,0);
});

test('the first leg never warns inside the entry swing (the entry vortex would fill the screen under the warning)',async()=>{
  const {warnMilli,entryQuietSeconds}=await import('./hyperspace-ambush.mjs');
  const {milliPerSecond}=await import('./hyperspace.mjs');
  const instance={seed:7,nodes:[0,1100],legs:[{lengthMilli:1100}]};
  for(const rating of [1,1.5,2]){
    const at=warnMilli(instance,0,rating);
    assert.ok(at>=Math.round(entryQuietSeconds*milliPerSecond(rating))-1,'rating '+rating+' warns at '+at);
    assert.ok(at<=1100);
  }
});
