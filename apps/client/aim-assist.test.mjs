import test from 'node:test';
import assert from 'node:assert/strict';
import {AIM_ASSIST,markerRadius,assistSteering,assistWeapon,assistTarget,aimError} from './aim-assist.mjs';

const DEG=Math.PI/180;
const gun={primitive:'projectile'},beam={primitive:'beam'};
// A pilot at the origin looking down +z; the aim point sits `deg` degrees to the right (positive yaw) at 1000 m.
const pilot={x:0,y:0,z:0,yaw:0,pitch:0,roll:0};
const at=(deg,range=1000)=>({x:Math.sin(deg*DEG)*range,y:0,z:Math.cos(deg*DEG)*range});
const marker=AIM_ASSIST.markerDeg;
const steer=(deg,extra={})=>assistSteering({group:'traffic',weapon:gun,radius:12,pilot,aim:at(deg),turn:0,look:0,...extra});
// A beam aim point is the hull centre; a 12 m hull at 1 km is 0.69 deg in apparent radius.
const hull=Math.atan(12/1000)/DEG;
const steerBeam=(deg,extra={})=>steer(deg,{weapon:beam,...extra});

test('the fallback zone is the 30 px marker ring at the reference view (owner 2026-11-27)',()=>{
  assert.equal(marker,1);assert.ok(Math.abs(markerRadius()/DEG-1)<1e-12);
  const pxPerRad=Math.cos(0)*(1/Math.tan(.88/2))*900/2,px=markerRadius()*pxPerRad*2;
  assert.ok(px>31.5&&px<35,'diameter at a 900 px high view and the 0.88 rad field of view: '+px);
  assert.equal(AIM_ASSIST.markerPx*2,33);
});

test('in flight the zone passed from the drawn ring replaces the fallback',()=>{
  const small=.3*DEG;
  assert.equal(steer(.5,{markerZone:small,turn:1}).engaged,false,'outside the drawn ring: no assist');
  assert.equal(steer(.2,{markerZone:small,turn:1}).engaged,true,'inside it: assist');
});

test('projectile: zero effect outside the lead marker, whatever the stick does, and none toward the hull',()=>{
  for(const deg of [marker+.01,marker*2,10,90]){
    for(const side of [1,-1]){
      const r=steer(side*deg,{turn:.3,look:-.2});
      assert.deepEqual([r.turn,r.look,r.engaged,r.weight],[.3,-.2,false,0],deg+' deg');
    }
  }
  assert.equal(steer(marker+.5).turn,0,'an idle stick outside stays idle');
  // The hull is nowhere near the lead point here: a nose on the hull but outside the marker gets nothing.
  const r=assistSteering({group:'traffic',weapon:gun,radius:12,pilot,aim:at(3),turn:0,look:0});assert.equal(r.engaged,false);
});

test('projectile: inside the marker a firm pull settles the nose onto the lead point',()=>{
  const near=steer(marker*.5);assert.ok(near.engaged&&near.turn>0&&near.look===0,'pulls right toward a lead on the right');
  assert.ok(steer(-marker*.5).turn<0,'and left toward a lead on the left');
  assert.ok(near.turn>.02&&near.turn<=AIM_ASSIST.leadPullMax+1e-9,'a real pull, capped: '+near.turn);
  assert.equal(steer(0).turn,0,'nothing to pull right on the lead point');
  const edge=steer(marker*.999);assert.ok(Math.abs(edge.turn)<.002,'the pull ramps in from the edge, no tug on entering: '+edge.turn);
  const down=assistSteering({group:'traffic',weapon:gun,radius:12,pilot,aim:{x:0,y:-Math.sin(.5*marker*DEG)*1000,z:1000},turn:0,look:0});
  assert.ok(down.look<0&&down.look>=-AIM_ASSIST.leadPullMax,'pitch pull works too');
  const big=steer(marker*.3,{tuning:{...AIM_ASSIST,leadPullPerRad:1000}});assert.ok(Math.abs(big.turn)<=AIM_ASSIST.leadPullMax+1e-9,'capped');
  // Held anywhere inside the marker, the nose ends on the lead: integrate the pull as a steering rate.
  for(const start of [-.85,-.5,.25,.7,.85].map(f=>f*marker/.9)){
    let deg=start;
    for(let i=0;i<600;i++){const r=steer(deg);deg-=r.turn*0.25;} // 0.25 deg per tick at a full stick, 20 stick units of lag ignored
    assert.ok(Math.abs(deg)<.05,'start '+start+' settles on the lead point, ended '+deg);
  }
});

test('projectile: light friction inside the marker only, at most leadFriction, fading to zero at the edge',()=>{
  const flat={...AIM_ASSIST,leadPullPerRad:0},cut=AIM_ASSIST.leadFriction;
  assert.ok(cut>0&&cut<=.35,'friction stays light: '+cut);
  assert.ok(Math.abs(steer(0,{turn:1,tuning:flat}).turn-(1-cut))<1e-9,'turn rate cut by leadFriction at the lead point');
  assert.ok(Math.abs(steer(marker/2,{turn:1,tuning:flat}).turn-(1-cut/2))<1e-6,'half way: half of it');
  assert.ok(steer(marker*.999,{turn:1,tuning:flat}).turn>.999,'about zero at the edge');
  assert.equal(steer(marker*1.01,{turn:1,tuning:flat}).turn,1,'and none outside');
});

test('charged slugs pull more precisely near the lead centre within the same ring',()=>{
  const weapon={primitive:'charged_projectile'},near=marker*.15,outer=marker*.75;
  const charge=(deg,extra={})=>steer(deg,{weapon,...extra});
  assert.ok(charge(near).turn>steer(near).turn,'stronger correction for a small miss');
  assert.ok(charge(-near).turn<steer(-near).turn,'corrects either side');
  assert.equal(charge(0).turn,0,'exact centre has no pull');
  assert.deepEqual(charge(outer),steer(outer),'outer part of the ring uses the ordinary pull');
  assert.deepEqual(charge(marker*1.01),steer(marker*1.01),'same limit at the drawn edge');
  assert.deepEqual(charge(near,{turn:-1}),steer(near,{turn:-1}),'full stick away cancels the added pull');
  assert.deepEqual(charge(near,{enabled:false,turn:.03,look:.02}),{turn:.03,look:.02,engaged:false,weight:0});
});

test('a deliberate large input is not overridden',()=>{
  const away=steer(marker*.5,{turn:-AIM_ASSIST.deliberate});
  assert.ok(Math.abs(away.turn-(-AIM_ASSIST.deliberate)*(1-AIM_ASSIST.leadFriction*.5))<1e-9,'no pull added at the deliberate threshold');
  assert.ok(steer(marker*.5,{turn:-1}).turn<=-.8,'a full stick away still turns away briskly');
  const half=steer(marker*.5,{turn:-AIM_ASSIST.deliberate/2}),none=steer(marker*.5,{turn:-AIM_ASSIST.deliberate/2,tuning:{...AIM_ASSIST,leadPullPerRad:0}});
  assert.ok(half.turn>none.turn&&half.turn<0,'half a deliberate push against it halves the pull');
  assert.ok(steer(marker*.5,{turn:.4}).turn>.4*(1-AIM_ASSIST.leadFriction*.5),'a push toward the lead keeps the pull');
});

// Beams (owner 2026-12-03): the zone is the hull's apparent radius plus half the drawn marker, with light friction and a gentle pull.
const beamZone=hull+AIM_ASSIST.beamZoneMargin*marker;

test('beam: nothing beyond the hull plus a small margin; the margin starts the help as the reticle sweeps on',()=>{
  assert.ok(AIM_ASSIST.beamZoneMargin>0&&AIM_ASSIST.beamZoneMargin<=.5,'the margin stays well inside the drawn marker');
  for(const deg of [beamZone+.01,3,10,90]){
    const r=steerBeam(deg,{turn:.3,look:-.2});
    assert.deepEqual([r.turn,r.look,r.engaged],[.3,-.2,false],deg+' deg');
  }
  assert.equal(steerBeam(-(beamZone+.2)).turn,0);
  assert.equal(steerBeam(hull+.2).engaged,true,'just beside the hull already helps');
});

test('beam: light friction and a gentle pull to the hull centre, both weaker than the projectile rule',()=>{
  const on=steerBeam(hull*.7);
  assert.ok(on.engaged&&on.turn>0&&on.turn<=AIM_ASSIST.beamPullMax,'pulls right: '+on.turn);
  assert.ok(steerBeam(-hull*.7).turn<0,'and left');
  const flat={...AIM_ASSIST,beamPullPerRad:0},cut=AIM_ASSIST.beamFriction;
  assert.ok(cut>0&&cut<AIM_ASSIST.leadFriction,'beam friction is light and below the lead friction: '+cut);
  assert.ok(Math.abs(steerBeam(0,{turn:1,tuning:flat}).turn-(1-cut))<1e-9,'turn rate cut by beamFriction on the hull centre');
  assert.ok(steerBeam(beamZone*.999,{turn:1,tuning:flat}).turn>.999,'about zero at the zone edge');
  assert.equal(steerBeam(0).turn,0,'no pull on the centre');
  assert.ok(steerBeam(.1).turn>0,'no dead spot: a small error already pulls a little');
  // A third of the old pull (30 per radian, cap .4) or less, and at most half the lead pull's cap.
  assert.ok(AIM_ASSIST.beamPullPerRad<=10&&AIM_ASSIST.beamPullMax<=.4/3+1e-9&&AIM_ASSIST.beamPullPerRad<AIM_ASSIST.leadPullPerRad);
  assert.ok(AIM_ASSIST.beamPullMax<=AIM_ASSIST.leadPullMax/2);
  const err=.6;assert.ok(steerBeam(err,{radius:20}).turn<steer(err*.9).turn/2,'beam pull is at most half the lead pull for a similar error');
  // A bigger hull widens the zone; the same angle that is off a small hull is on a large one.
  assert.equal(steerBeam(1.5,{radius:12}).engaged,false);assert.equal(steerBeam(1.5,{radius:40}).engaged,true);
  // An unknown (zero) radius gets only the margin.
  const margin=AIM_ASSIST.beamZoneMargin*marker;
  assert.equal(steerBeam(margin*.8,{radius:0}).engaged,true);assert.equal(steerBeam(margin*1.2,{radius:0}).engaged,false);
});

test('the beam and projectile rules differ for the same geometry',()=>{
  // Between the 1 deg lead marker and the beam zone (a 12 m hull at 1 km plus the margin): only the beam engages.
  const deg=(marker+beamZone)/2,p=steer(deg,{weapon:gun}),b=steer(deg,{weapon:beam});
  assert.equal(p.engaged,false);assert.equal(b.engaged,true);
  // 0.5 deg off: both engage, the projectile far harder.
  const p2=steer(.5,{weapon:gun}),b2=steer(.5,{weapon:beam});
  assert.ok(b2.engaged&&p2.turn>b2.turn*2,'lead pull '+p2.turn+' vs beam '+b2.turn);
  for(const primitive of ['charged_projectile','burst_projectile'])assert.equal(steer(.8,{weapon:{primitive}}).engaged,true,primitive+' uses the lead rule');
});

test('no effect beyond weapon range',()=>{
  assert.equal(steer(.5,{weapon:{primitive:'projectile',range:900},turn:.2}).engaged,false);
  assert.equal(steer(.5,{weapon:{primitive:'projectile',range:1100},turn:.2}).engaged,true);
  assert.equal(steerBeam(.3,{weapon:{primitive:'beam',range:900}}).engaged,false);
});

test('roll is respected: with the ship rolled 90 degrees a lead to the right needs a look input',()=>{
  const rolled={...pilot,roll:Math.PI/2};
  const r=assistSteering({group:'traffic',weapon:gun,radius:12,pilot:rolled,aim:at(.6),turn:0,look:0});
  assert.ok(Math.abs(r.turn)<1e-9&&r.look>0);
});

test('off for players, duels, missiles, turrets, no target and the host setting',()=>{
  const base={turn:.2,look:.1};
  for(const weapon of [gun,beam]){
    const off=extra=>{const r=steer(.3,{weapon,...base,...extra});assert.deepEqual([r.turn,r.look,r.engaged],[.2,.1,false]);};
    off({group:'pilots'});off({group:'pilots',duel:true});off({duel:true});
    off({group:'chunks'});off({group:undefined});
    off({weapon:{primitive:'guided_projectile'}});off({weapon:{...weapon,pointDefense:true}});
    off({weapon:{...weapon,trackingTurret:true}});
    off({weapon:{...weapon,turret:true}});off({weapon:{...weapon,autoAim:true}});off({weapon:undefined});
    off({aim:undefined});off({enabled:false});
    assert.equal(steer(.3,{weapon,...base}).engaged,true,weapon.primitive+' is on for the same case with the defaults');
  }
  assert.equal(assistTarget('traffic')&&assistTarget('targets')&&!assistTarget('pilots'),true);
  assert.equal(assistWeapon(beam)&&assistWeapon({primitive:'charged_projectile'})&&assistWeapon({primitive:'burst_projectile'}),true);
});

test('aimError reports signed ship-frame angles',()=>{
  const e=aimError({...pilot,yaw:.1,pitch:-.05},pilot,{x:0,y:0,z:1000});
  assert.ok(Math.abs(e.yaw+.1*Math.cos(-.05))<1e-9&&Math.abs(e.pitch-.05)<1e-9&&e.angle>.1);
});
