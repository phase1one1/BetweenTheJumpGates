// Hyperspace played the way a pilot plays it (owner 2026-12-05: "Validate the hyperspace experience"). Real content, a real save, real
// entry points: the course is plotted from the launch spawn and the gate autopilot stages and jumps; on the lane the bot steers only by
// what the HUD shows (site contact bearings, the beam bearing, the last known bearing the Lost zone falls back to: hyperView and the
// client's own hyperZoneModel). Nothing is teleported and no health is written. Boarding and loot use the client's lawOrder messages
// (boardPirate, lootOrder) and the host's boarding step, and the save is reopened to check that the loot stayed.
import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {createRegion,locate,plotCourse,requestBeacon,tickRegion} from '../../packages/sim/regional.mjs';
import {setInput} from '../../packages/sim/flight.mjs';
import {hyperView,inHyper,worldsOf} from '../../packages/sim/hyperspace.mjs';
import {forceAmbush} from '../../packages/sim/hyperspace-ambush.mjs';
import {siteRules,sitesOf,siteStateOf} from '../../packages/sim/hyperspace-sites.mjs';
import {bearingOf,laneMetres,unit} from '../../packages/sim/hyperspace-lane.mjs';
import {advanceBoarding,boardPirate,boardingChance,boardingDistance,hatchScanStatus,scanHatch,BOARDING_RADIUS,BOARDING_SPEED} from '../../packages/sim/boarding.mjs';
import {lootOrder} from '../../packages/sim/boarding-loot.mjs';
import {createBot} from '../../packages/sim/combat-bot.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {describeLoadout,replacementPreview} from '../../packages/sim/flight-content.mjs';
import {hyperZoneModel} from '../client/hyper-overlay.mjs';

const step=1/30,ID='p',DEST='gorash';
const fileOf=name=>fileURLToPath(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const rad=Math.PI/180;
after(()=>forceAmbush(null));

// A seat in a real save, launched at the spawn, with a course plotted to Gorash: the gate autopilot flies to the gate and jumps.
function launch({year=2258,launcher=false,beacons=0,marines=false}={}) {
  forceAmbush('none');// the war-lane ambush is its own suite (hyperspace-ambush); these scenarios are about sites, beacons and the beam
  const name='hyper-scn-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  const region=createRegion(),save=openSortieSave(name);
  initializeMissionSystem(region,[]).year=year;
  attachRewardLedger(region,undefined,()=>save.commit(region));
  assert.ok(save.join(region,ID,key,'Pilot','meridian-courier'));
  tickRegion(region,step);
  for(const world of region.values())world.fleetWaves=[];
  const pilot=locate(region,ID).pilots.get(ID);
  if(launcher)pilot.loadoutId=replacementPreview(describeLoadout(pilot.loadoutId),'navBeaconLauncher').fit.id;
  if(marines)pilot.loadoutId=replacementPreview(describeLoadout(pilot.loadoutId),'portMarines').fit.id;// the Outfitter's Regular boarding team (+12 points)
  if(beacons)(pilot.account.ammoReserve ??= {}).navBeacon=beacons;
  const r={region,save,name,key,pilot,seq:10,t:0,log:[]};
  assert.equal(plotCourse(locate(region,ID),ID,{destination:DEST}),true,'course plotted');
  // The gate autopilot from the launch spawn: no staging shortcut.
  run(r,90,()=>inHyper(pilot) && pilot.hyper.state==='lane');
  assert.ok(inHyper(pilot),'the gate autopilot staged and jumped into hyperspace');
  r.enteredAt=r.t;
  r.instance=region.hyper.instances[pilot.hyper.instance];
  return r;
}
const close=r=>{try{r.save.close();}catch{}rmSync(fileOf(r.name),{force:true});};
const reopen=r=>{
  r.save.close();
  const save=openSortieSave(r.name),region=createRegion();initializeMissionSystem(region,[]);save.restore(region);
  assert.ok(save.join(region,'q',r.key,'Pilot','meridian-courier'));
  const account=locate(region,'q').pilots.get('q').account;
  save.close();
  return account;
};
// One tick with the pilot's controls; the host's boarding step runs after the world step as in apps/server/main.mjs.
function tick(r,input={}) {
  const world=locate(r.region,ID);
  if(world)setInput(world,ID,{seq:++r.seq,flightAssist:true,thrust:0,strafe:0,lift:0,turn:0,look:0,roll:0,brake:false,fire:false,...input});
  tickRegion(r.region,step);r.t+=step;
  for(const w of worldsOf(r.region))advanceBoarding(w,()=>r.save.commit(r.region));
}
function run(r,seconds,until,control=()=>({})) {
  for(let i=0;i<Math.round(seconds/step);i++){if(until())return true;tick(r,control());}
  return until();
}
const view=r=>hyperView(r.region,r.pilot);
// Fly toward a bearing the HUD shows ({azimuth, elevation} in degrees from the nose).
const byBearing=(b,full=1)=>{
  const az=b.azimuth*rad,el=b.elevation*rad,off=Math.hypot(az,el);
  return {turn:clamp(az*2.6,-1,1),look:clamp(el*3,-1,1),thrust:off<.25?full:.2};
};
const inSite=r=>!!r.pilot.hyper?.fight;
const offBeam=r=>{const m=r.pilot.hyper;return m?Math.hypot(m.u,m.v):NaN;};

// Approach a ship in the current flight world and hold within boarding range at boarding speed (the G assist's guidance).
function approach(pilot,target) {
  const x=target.x-pilot.x,y=target.y-pilot.y,z=target.z-pilot.z;
  const v=Math.atan2(x,z)-pilot.yaw,yaw=Math.atan2(Math.sin(v),Math.cos(v)),pitch=Math.atan2(y,Math.hypot(x,z))-pilot.pitch;
  const remaining=Math.max(0,boardingDistance(pilot,target)-BOARDING_RADIUS*.6);
  const safe=Math.sqrt(2*Math.max(20,pilot.ratedAcceleration ?? 40)*remaining)*.6;
  let thrust=1,brake=false;
  if(remaining<=0 || pilot.speed>safe){thrust=0;brake=true;}
  else if(Math.hypot(yaw,pitch)>.2){thrust=0;brake=pilot.speed>15;}
  return {turn:clamp(yaw*2.6,-1,1),look:clamp(pitch*3,-1,1),thrust,brake};
}
// Close on a site contact by its HUD bearing until the sim moves the pilot into the site world.
function flyToContact(r,siteId,seconds=240) {
  return run(r,seconds,()=>inSite(r),()=>{
    const c=view(r)?.sites?.find(s=>s.id===siteId);
    return c?byBearing(c):{};
  });
}
// Back to the beam by the HUD alone: the arrow the zone model shows (beam bearing in Clear and Fading, the last known bearing in Lost and
// Edge). Inside the pull radius the pilot lets go and the beam takes the ship. Returns the track.
function backToBeam(r,seconds=240) {
  const track=[];let letGo=null;
  const done=run(r,seconds,()=>letGo!==null && r.t-letGo>6,()=>{
    const v=view(r);if(!v)return {};
    const model=hyperZoneModel(v);
    if(track.length===0 || r.t-track.at(-1).t>=5)track.push({t:Math.round(r.t),zone:v.zone.id,offM:Math.round(offBeam(r)),arrow:model.arrow && [model.arrow.azimuth,model.arrow.elevation]});
    // The pull is a spring, not a brake: a ship that comes in at full speed flies through the beam and out the far side. A pilot brakes
    // once inside the radius (brake switches the pull off), and lets go when slow, so the beam can take the ship from there.
    if(v.beamDistanceM<v.pull.radiusM){
      if(letGo===null && (r.pilot.hyper?.ship?.speed ?? 0)>30)return {brake:true};
      letGo ??= r.t;return {};
    }
    return model.arrow?byBearing(model.arrow):{thrust:.2};
  });
  return {done,track};
}
// Fly away from the beam toward a lane point (the pilot's own choice of direction), at full thrust.
function flyOut(r,point,until,seconds=200) {
  // In a site world the pilot record is the flown ship (lane x and y, z from the site); on the lane it is the lane ship.
  return run(r,seconds,until,()=>{const m=r.pilot.hyper,pose=m.fight?r.pilot:m.ship;return pose?byBearing(bearingOf(pose,{x:m.u,y:m.v,z:laneMetres(m)},point)):{};});
}
function rideToExit(r,seconds=400) {
  return run(r,seconds,()=>!r.pilot.hyper && !r.pilot.jump);
}

// The site scenarios (find a site, board it, fight its guards) moved to hyperspace-boarding.test.mjs: sites live in the one lane world now (plan 3(4)),
// and that suite flies them by the green marker and through the real lawOrder.

test('a nav beacon: launched on the lane, shown in the view, keeps the pilot Clear far off the beam; the beam ride arrives',()=>{
  const r=launch({launcher:true,beacons:5});
  try {
    const seat=r.pilot;
    assert.equal(view(r).nav.launcher,true);assert.equal(view(r).nav.carried,5);
    // Fly out 3 km on the side away from every site of this leg, launch there, then fly on to 7 km: Fading by the beam, Clear by the beacon.
    const leg=r.pilot.hyper.node,sites=sitesOf(r.instance).filter(s=>s.leg===leg || s.leg===leg+1);
    const side=[1,-1].sort((a,b)=>Math.min(...sites.map(s=>Math.hypot(s.x-a*7000,s.y)))>Math.min(...sites.map(s=>Math.hypot(s.x-b*7000,s.y)))?-1:1)[0];
    const z0=laneMetres(seat.hyper);
    assert.ok(flyOut(r,{x:side*20000,y:0,z:z0+6000},()=>offBeam(r)>3000,90),'flew 3 km off the beam');
    assert.equal(requestBeacon(locate(r.region,ID),ID),true);
    tick(r);tick(r);
    const after=view(r);
    assert.equal(after.nav.placed,1,'one beacon placed');assert.equal(after.nav.carried,4,'one beacon used');
    assert.equal(seat.account.ammoReserve.navBeacon,4,'the reserve paid for it');
    assert.ok(flyOut(r,{x:side*20000,y:0,z:laneMetres(seat.hyper)+3000},()=>offBeam(r)>7000 || inSite(r),90) && !inSite(r),'flew on to 7 km');
    const far=view(r);
    console.log('SCENARIO beacon',JSON.stringify({offBeamM:Math.round(offBeam(r)),zone:far.zone.id,reference:far.zone.referenceKind,beaconM:far.nav.nearest?.distanceM,beaconBearing:[far.nav.nearest?.azimuth,far.nav.nearest?.elevation],hud:hyperZoneModel(far).label}));
    assert.equal(far.zone.id,'clear','Clear by the beacon at 7 km off the beam');
    assert.equal(far.zone.referenceKind,'beacon');
    const model=hyperZoneModel(far);
    assert.match(model.label,/beacon/,'the HUD says the distance is from the beacon');
    // Home by the HUD cue (it points at the beacon while it is the reference, then at the beam), then ride to the exit.
    const back=backToBeam(r);
    console.log('SCENARIO beacon home',JSON.stringify(back.track));
    assert.ok(back.done,'back on the beam: '+JSON.stringify(back.track));
    assert.ok(rideToExit(r),'arrived');
    assert.equal(locate(r.region,ID).systemId,DEST);
    r.save.commit(r.region);
    assert.equal(reopen(r).ammoReserve.navBeacon,4,'the beacon ammunition used is saved');
    r.save=openSortieSave(r.name);
  } finally {close(r);}
});

test('hands off from gate to gate: the beam carries an idle ship through every waypoint orb to the destination',()=>{
  const r=launch();
  try {
    const orbs=new Set();let maxOff=0;
    const arrived=run(r,400,()=>!r.pilot.hyper && !r.pilot.jump,()=>{const v=view(r);if(v){orbs.add(v.orbsPassed);maxOff=Math.max(maxOff,v.beamDistanceM);}return {};});
    console.log('SCENARIO beam-ride',JSON.stringify({tripS:Math.round(r.t-r.enteredAt),orbs:Math.max(...orbs),hops:r.instance.legs.length,maxOffM:maxOff}));
    assert.ok(arrived,'arrived');
    assert.equal(locate(r.region,ID).systemId,DEST);
    assert.equal(Math.max(...orbs),r.instance.legs.length-1,'passed every waypoint orb');
    assert.ok(maxOff<300,'stayed on the beam');
  } finally {close(r);}
});

test('lost: out past 10 km with no beam in sight, home on the stale last-known bearing, recaptured, arrive',()=>{
  const r=launch();
  try {
    const seat=r.pilot;
    const leg=seat.hyper.node,sites=sitesOf(r.instance).filter(s=>s.leg<=leg+2);
    // The side with no site within reach of the outbound line (a pilot who wants to get lost, not to find a wreck).
    const clearOf=side=>Math.min(...sites.map(s=>Math.hypot(s.x-side*11000,s.y)),Infinity);
    const side=clearOf(1)>=clearOf(-1)?1:-1;
    const z0=laneMetres(seat.hyper);
    assert.ok(flyOut(r,{x:side*30000,y:0,z:z0+4000},()=>offBeam(r)>11000 || inSite(r),200) && !inSite(r),'flew 11 km out');
    const lost=view(r),model=hyperZoneModel(lost);
    assert.equal(lost.zone.id,'lost');assert.equal(model.marker,'stale','the beam marker is gone; only the last known bearing is left');
    // Drift on a little so the bearing goes stale, then follow it home.
    run(r,4,()=>false,()=>({}));
    const back=backToBeam(r,300);
    console.log('SCENARIO lost',JSON.stringify({outM:Math.round(Math.max(...back.track.map(p=>p.offM))),track:back.track,lostLabel:model.label}));
    assert.ok(back.done,'found the beam again from Lost: '+JSON.stringify(back.track));
    assert.ok(back.track.some(p=>p.zone==='lost') && back.track.some(p=>p.zone==='clear'),'came in through the zones');
    assert.ok(rideToExit(r),'arrived');
    assert.equal(locate(r.region,ID).systemId,DEST);
  } finally {close(r);}
});
