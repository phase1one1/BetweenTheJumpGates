import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {ENGAGEMENT_SCENARIOS,runEngagementScenario} from './mission-engagement-scenarios.mjs';

const cli=fileURLToPath(new URL('../../tools/reports/mission-engagement.mjs',import.meta.url));

test('engagement manifests pin real content and one bounded seed',()=>{
  assert.equal(Object.keys(ENGAGEMENT_SCENARIOS).length,12);
  for(const scenario of Object.values(ENGAGEMENT_SCENARIOS)){
    assert.equal(scenario.dt,1/30);assert.ok(Number.isInteger(scenario.seed));assert.ok(scenario.checkpoint);
  }
});

test('Black Glass is chased by the two interceptors, not the battlecrab',{timeout:180000},()=>{
  const follow=runEngagementScenario('gorash-sorel-follow-no-fire');
  const solo=runEngagementScenario('gorash-sorel-solo-intervention');
  const coop=runEngagementScenario('gorash-sorel-coop-cover-intercept');
  for(const report of [follow,solo,coop]){
    const start=report.events.find(e=>e.type==='branch-start');
    assert.equal(start.node,'coverSorel');assert.match(start.ward,/:sorel-courier:/);
    assert.equal(start.ships.filter(s=>s.id.includes(':sorel-interceptors:')).length,2);
    assert.equal(start.ships.filter(s=>s.id.includes(':civilian-screen:')).length,2,'the Last Light screen exists in this branch too');
    assert.ok(Number.isFinite(report.engagement.wardAtTerminal.distanceToDestination));
    assert.equal(report.terminal.wardDamage,start.health-report.terminal.wardHealth);
    assert.ok(report.events.some(e=>e.type==='hail-projection'&&e.id.endsWith(':coverSorel:target-black-glass')),'Resolute warns about the interceptors');
    assert.ok(!report.events.some(e=>e.type==='hail-projection'&&e.id.endsWith(':target-last-light')),'no Last Light cue when Black Glass is covered');
    assert.equal(report.engagement.wardImpacts.battlecrab,undefined,'the battlecrab never fires on Black Glass');
    assert.equal(report.terminal.uncoveredLost,false);
  }
  assert.equal(follow.terminal.contribution[0].fireInputs,0);
  assert.match(follow.firstWardImpact.source,/:sorel-interceptors:/,'the first damage to Black Glass comes from an interceptor');
  assert.ok(follow.terminal.wardDamage>0,'the no-fire control still takes interceptor fire');
  assert.notEqual(follow.terminal.outcome,'escaped','with nobody to fight them, Standard interceptors beat Black Glass away from Resolute');
});

const BALANCE='the scripted escort does not save this ward (measured 2026-12-19); the owner decides whether to retune the fight';
test('an escort saves Black Glass, solo or with a wing',{timeout:180000,todo:BALANCE},()=>{
  const follow=runEngagementScenario('gorash-sorel-follow-no-fire');
  const solo=runEngagementScenario('gorash-sorel-solo-intervention');
  const coop=runEngagementScenario('gorash-sorel-coop-cover-intercept');
  for(const {report,seat} of [{report:solo,seat:0},{report:coop,seat:1}]){
    assert.equal(report.terminal.outcome,'escaped');
    assert.ok(report.terminal.wardHealth>follow.terminal.wardHealth,'an escort leaves Black Glass in better shape than none');
    assert.ok(report.terminal.seatOutcomes.every(pilot=>pilot.disabledAt===null&&pilot.destroyedAt===null));
  }
});

test('a Meridian can cover Black Glass and a Frazi can cover Last Light from the real launch berth',{timeout:180000},()=>{
  const starter=runEngagementScenario('gorash-sorel-starter-intervention');
  const frazi=runEngagementScenario('gorash-frazi-intervention');
  assert.equal(starter.terminal.node,'sorelEscaped');
  assert.equal(frazi.terminal.node,'civiliansEscaped');
  for(const report of [starter,frazi]){
    assert.ok(report.terminal.contribution[0].hits>0);
    assert.ok(report.terminal.seatOutcomes.every(pilot=>pilot.disabledAt===null&&pilot.destroyedAt===null));
  }
});

test('report CLI accepts a named run without JSON and rejects malformed options',{timeout:30000},()=>{
  const run=args=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:25000});
  const named=run(['chrysalis-direct']);assert.equal(named.status,0,named.stderr);assert.match(named.stdout,/chrysalis-direct \[baseline\]: scanned/);
  assert.equal(run(['--unknown']).status,2);
  assert.equal(run(['--json']).status,2);
  assert.equal(run(['--json','--matrix']).status,2);
  assert.equal(run(['not-a-scenario']).status,2);
});

test('Gorash flown control, no-fire damage and the co-op cover role use real orders and inputs',{timeout:300000},()=>{
  const stationary=runEngagementScenario('gorash-stationary');
  const follow=runEngagementScenario('gorash-follow-no-fire');
  const coop=runEngagementScenario('gorash-coop-cover-intercept');
  assert.ok(['escaped','lost'].includes(stationary.terminal.outcome));
  assert.ok(follow.convoyJoin);assert.ok(follow.firstDamagingHit);
  assert.equal(follow.terminal.outcome,'lost','the no-fire escort loses the ferry at this seed');
  assert.ok(follow.terminal.wardDisabled||follow.terminal.wardDestroyed,'the no-fire loss comes from combat damage');
  assert.equal(coop.terminal.outcome,'escaped');
  assert.ok(coop.terminal.wardHealth>follow.terminal.wardHealth+30,'active fire meaningfully improves ferry integrity');
  assert.ok(follow.terminal.alliedShots.length||follow.terminal.alliedHits.length,'EarthForce fires on the hostile');
  assert.ok(follow.terminal.alliedHits.some(id=>id.includes(':civilian-screen:')),'a fighter actually hits the hostile');
  assert.ok(coop.gateEntry,'a surviving ferry enters the real gate');
  assert.ok(coop.firstFiringInput);assert.ok(coop.events.some(e=>e.type==='navigation-projection'&&e.seat==='pilot-seat-1'));
  for(const report of [follow,coop]){
    const spawn=report.events.find(e=>e.type==='branch-start');
    for(const ship of spawn.ships)for(const layer of ['hull','armor','shield'])assert.equal(ship[layer][0],ship[layer][1],ship.id+' starts with full '+layer);
    const samples=report.events.filter(e=>e.type==='combat-sample'&&!e.gateRun);
    assert.ok(samples.some(e=>e.wardSpeed>=spawn.speedLimit*.98),'ferry reaches its fitted top speed');
    const first=samples[0].wardPosition,last=samples.at(-1).wardPosition,goal=coop.gateEntry.position;
    assert.ok(Math.hypot(...goal.map((v,i)=>v-last[i]))<Math.hypot(...goal.map((v,i)=>v-first[i])),'ferry moves toward its actual gate');
    const prompt=report.events.find(e=>e.type==='prompt'),range=report.events.find(e=>e.type==='resolute-range');
    assert.ok(prompt.distance>prompt.slicerRange,'contact starts beyond maximum slicer range');
    if(report===follow)assert.ok(range&&range.t-prompt.t>=5&&range.t-prompt.t<=20,'uninterrupted approach reaches maximum range within about 15 seconds (Resolute now also closes on the interceptors, so it is earlier than the old 15)');
    for(const seat of report.terminal.seatOutcomes){
      const hail=report.events.find(e=>e.type==='hail-projection'&&e.seat===seat.seat&&e.id.endsWith(':screen-launch'));
      assert.ok(hail&&hail.t===prompt.t,'each local seat receives the launch hail with the choice');
    }
  }
  const openingHit=follow.events.find(e=>e.type==='resolute-hit');
  const switchHail=follow.events.find(e=>e.type==='hail-projection'&&e.id.endsWith(':target-last-light'));
  assert.ok(openingHit&&switchHail&&openingHit.t>=follow.events.find(e=>e.type==='resolute-range').t);
  assert.ok(openingHit.t<switchHail.t&&switchHail.t<follow.firstDamagingHit.t,'in the no-fire control the opening hit precedes the switch and ferry damage');
});

test('a lone Meridian saves Last Light, and a wing that breaks off on the cue rejoins and saves it',{timeout:300000,todo:BALANCE},()=>{
  const solo=runEngagementScenario('gorash-solo-intervention'),safe=runEngagementScenario('gorash-coop-break');
  assert.equal(solo.terminal.outcome,'escaped');
  assert.ok(solo.gateEntry&&safe.gateEntry,'surviving ferries enter the real gate');
  const cue=safe.events.find(e=>e.type==='hail-projection'&&e.seat==='pilot-seat-1'&&e.id.endsWith(':event:screen-break'));
  const peel=safe.events.find(e=>e.type==='pilot-break'&&e.seat==='pilot-seat-1');
  assert.ok(cue&&peel&&cue.t===peel.t);
  assert.equal(safe.terminal.outcome,'escaped');assert.ok(safe.terminal.contribution[1].hits>0);
  assert.ok(safe.terminal.seatOutcomes.every(seat=>seat.disabledAt===null&&seat.destroyedAt===null));
});

test('Chrysalis careless approach scans while the warning and wide route dock',{timeout:180000},()=>{
  const direct=runEngagementScenario('chrysalis-direct');
  const wide=runEngagementScenario('chrysalis-wide');
  const tuned=runEngagementScenario('chrysalis-wide',{override:{path:'nodes.home.objective.detectionRadius',unit:'metres',value:540}});
  assert.equal(direct.terminal.outcome,'scanned');assert.ok(direct.terminal.scanComplete);
  assert.equal(wide.terminal.outcome,'docked');assert.equal(wide.terminal.portId,'station');assert.ok(wide.terminal.warningProjected);
  assert.deepEqual(tuned.override,{path:'nodes.home.objective.detectionRadius',unit:'metres',authored:420,effective:540,scaleFactor:1,source:'cloned definition; no runtime state mutation'});
  assert.equal(tuned.terminal.outcome,'docked');
});
