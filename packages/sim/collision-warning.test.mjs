import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {captureShipStarts,resolveShipCollisions} from './flight-collisions.mjs';
import {collisionAlert,collisionWarning,contactSide,harmful,predictContacts,warningWindow} from './collision-warning.mjs';
import {stationBodies} from './station-bodies.mjs';
import {firstBeltAsteroid} from './outer-asteroids.mjs';
import {shipBoxes} from './ship-boxes.mjs';

const DT=1/30;
const FAR=9000; // open sky: well clear of Babylon 5, the gate and Kilo
const HULLS=['aurora','meridian','vorchan'];

function setup(systemId,hullId='meridian') {
  const world=systemId ? createWorld(systemId) : createWorld();
  world.targets.length=0;world.traffic.length=0;
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{hullId,flightAssist:false,yaw:0,pitch:0,roll:0,lastCollision:undefined});
  return {world,pilot};
}
const fly=(pilot,[x,y,z],[vx,vy,vz],yaw=0)=>Object.assign(pilot,{x,y,z,vx,vy,vz,yaw,speed:Math.hypot(vx,vy,vz)});
const ship=(over)=>({id:'ship-1',name:'Freighter',kind:'freighter',hullId:'caravan',x:0,y:0,z:0,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,
  hull:100,maxHull:100,armor:50,maxArmor:50,shield:50,maxShield:50,...over});

// Flights the real collision step (resolveShipCollisions) tick by tick, coasting. Records when the warning first showed and when the
// step really hit, and what the predictor said at the start.
function coast(world,pilot,ships=[],{seconds=12}={}) {
  const first=predictContacts(world,pilot,ships)[0];
  let alertAt,hitAt,alert;
  for (let step=0;step<seconds/DT;step++) {
    const t=step*DT;
    if (alertAt===undefined && (alert=collisionWarning(world,pilot,ships))) alertAt=t;
    const starts=captureShipStarts(world,ships);
    for (const body of [pilot,...ships]) {body.x+=body.vx*DT;body.y+=body.vy*DT;body.z+=body.vz*DT;}
    world.tick++;
    resolveShipCollisions(world,ships,starts,DT,()=>0);
    if (pilot.lastCollision) {hitAt=(step+1)*DT;break;}
  }
  return {first,alertAt,hitAt,alert};
}
const stopTime=pilot=>pilot.speed/pilot.ratedAcceleration;
function assertWarnedInTime(run,pilot,label) {
  assert.ok(run.hitAt!==undefined,label+': the step hit');
  assert.ok(run.alertAt!==undefined,label+': the warning showed');
  assert.ok(run.hitAt-run.alertAt>=stopTime(pilot),label+': '+(run.hitAt-run.alertAt).toFixed(2)+' s left, stopping needs '+stopTime(pilot).toFixed(2));
  assert.ok(Math.abs(run.first.seconds-run.hitAt)<=2.5*DT,label+': predicted '+run.first.seconds.toFixed(2)+' s, step hit at '+run.hitAt.toFixed(2));
}

const gateWorldPoint=(gate,[x,y,z])=>{ // the gate body is yawed only: local (right, up, forward) to world
  const cy=Math.cos(gate.yaw),sy=Math.sin(gate.yaw);
  return {x:gate.x+x*cy+z*sy,y:gate.y+y,z:gate.z-x*sy+z*cy};
};

for (const hull of HULLS) {
  test('a '+hull+' flying at a station is warned with at least its stopping time left, and the predicted time is the step\'s',()=>{
    const {world,pilot}=setup(undefined,hull);
    fly(pilot,[0,0,-4200],[0,0,300]);
    assertWarnedInTime(coast(world,pilot),pilot,hull+' station');
  });

  test('a '+hull+' flying at a freighter, a gate arm, an asteroid and a wreck is warned in time',()=>{
    // freighter, at rest in the path
    let {world,pilot}=setup(undefined,hull);
    fly(pilot,[FAR,0,-2000],[0,0,250]);
    const parked=ship({x:FAR,y:0,z:-1200});
    assertWarnedInTime(coast(world,pilot,[parked]),pilot,hull+' freighter');
    // gate arm: aim at the biggest box of the real gate hull from 1000 m out, along the gate's own axis
    ({world,pilot}=setup(undefined,hull));
    const gate=stationBodies(world).find(body=>body.id==='gate');
    const arm=[...gate.boxes].sort((a,b)=>b.hx*b.hy*b.hz-a.hx*a.hy*a.hz)[0];
    const target=gateWorldPoint(gate,[arm.x,arm.y,arm.z]),axis=gateWorldPoint({...gate,x:0,y:0,z:0},[0,0,1]);
    fly(pilot,[target.x-axis.x*1000,target.y,target.z-axis.z*1000],[axis.x*220,0,axis.z*220],gate.yaw);
    assertWarnedInTime(coast(world,pilot),pilot,hull+' gate arm');
    // asteroid: the surveyed rock of Vega's belt
    ({world,pilot}=setup('meridian_spur',hull));
    const rock=firstBeltAsteroid(world);
    fly(pilot,[rock.x,rock.y,rock.z-900],[0,0,260]);
    assertWarnedInTime(coast(world,pilot),pilot,hull+' asteroid');
    // wreck: a disabled hull at 12% closing fast enough to hurt
    ({world,pilot}=setup(undefined,hull));
    fly(pilot,[FAR,0,-1500],[0,0,120]);
    const wreck=ship({id:'wreck-1',name:'Wreck',kind:'raider',hullId:'frazi',disabled:true,hull:12,maxHull:100,x:FAR,z:-900});
    const run=coast(world,pilot,[wreck]);
    assertWarnedInTime(run,pilot,hull+' wreck');
    assert.equal(run.alert.disabled,true);
  });
}

test('a near miss stays silent, and so does a harmless dock approach and a run through the gate',()=>{
  let {world,pilot}=setup(undefined,'vorchan');
  fly(pilot,[1700,0,-4200],[0,0,300]); // well to the side of Babylon 5's 1333 m reach
  let run=coast(world,pilot,[],{seconds:10});
  assert.equal(run.alertAt,undefined);assert.equal(run.hitAt,undefined);
  ({world,pilot}=setup(undefined,'meridian'));
  fly(pilot,[0,0,-4200],[0,0,10]); // a 10 m/s dock approach: below the speed at which an impact counts
  const before=predictContacts(world,pilot,[])[0];
  assert.equal(before,undefined,'nothing within the 6 s look-ahead at 10 m/s');
  fly(pilot,[0,0,-2700],[0,0,10]);
  for (let step=0;step<400 && !pilot.lastCollision;step++) {
    assert.equal(collisionWarning(world,pilot,[]),null,'silent at step '+step);
    const starts=captureShipStarts(world,[]);pilot.z+=pilot.vz*DT;world.tick++;resolveShipCollisions(world,[],starts,DT,()=>0);
  }
  ({world,pilot}=setup(undefined,'meridian'));
  const gate=stationBodies(world).find(body=>body.id==='gate'),axis=gateWorldPoint({...gate,x:0,y:0,z:0},[0,0,1]);
  fly(pilot,[gate.x-axis.x*1500,gate.y,gate.z-axis.z*1500],[axis.x*250,0,axis.z*250],gate.yaw);
  run=coast(world,pilot,[],{seconds:7});
  assert.equal(run.alertAt,undefined,'the gate run is silent');
  assert.equal(run.hitAt,undefined,'and the step agrees: the throat is clear');
});

test('a wing-only hit warns although the crosshair line is clear, naming the wing',()=>{
  const {world,pilot}=setup(undefined,'vorchan');
  const wing=Math.max(...shipBoxes(pilot).map(box=>Math.abs(box.x)+box.hx));
  const target=ship({id:'raider-1',name:'Raider',kind:'raider',hullId:'frazi',x:FAR,y:0,z:-1200});
  const half=Math.max(...shipBoxes(target).map(box=>Math.abs(box.x)+box.hx));
  const offset=40;
  assert.ok(offset>half+2 && offset<wing+half,'the nose line passes clear ('+half+' m half-width) while the wing reaches ('+wing+' m)');
  fly(pilot,[FAR+offset,0,-2000],[0,0,250]);
  const run=coast(world,pilot,[target]);
  assert.ok(run.hitAt!==undefined && run.alertAt!==undefined,'the wing really hit, and the warning came');
  assert.ok(run.hitAt-run.alertAt>=stopTime(pilot));
  fly(pilot,[FAR+offset,0,-2000],[0,0,250]);pilot.lastCollision=undefined;
  const hit=predictContacts(world,pilot,[target])[0];
  assert.equal(contactSide(pilot,hit),'left','the target is on the left wing');
  fly(pilot,[FAR-offset,0,-2000],[0,0,250]);
  assert.equal(contactSide(pilot,predictContacts(world,pilot,[target])[0]),'right');
});

test('a freighter crossing the path is predicted as the step finds it',()=>{
  const {world,pilot}=setup(undefined,'meridian');
  fly(pilot,[FAR,0,-2000],[0,0,200]);
  const crossing=ship({x:FAR+300,y:0,z:-1400,vx:-100,yaw:-Math.PI/2}); // crosses the line of flight 3 s out, as the pilot arrives
  const run=coast(world,pilot,[crossing]);
  assert.ok(run.first,'predicted');
  assertWarnedInTime(run,pilot,'crossing freighter');
});

test('a bump that does no harm is silent, a bump into a disabled wreck is not',()=>{
  const {world,pilot}=setup(undefined,'meridian');
  fly(pilot,[FAR,0,-1000],[0,0,10]);
  const wreck=ship({id:'wreck-2',name:'Wreck',kind:'raider',hullId:'frazi',disabled:true,hull:12,maxHull:100,x:FAR,z:-970});
  assert.equal(collisionWarning(world,pilot,[wreck]),null,'10 m/s is below the speed at which an impact counts');
  fly(pilot,[FAR,0,-1000],[0,0,18]);
  const slow=collisionWarning(world,pilot,[wreck]);
  assert.ok(slow && slow.disabled,'18 m/s into a wreck hurts it');
  assert.ok(slow.gap>0 && slow.gap<60,'the gap to the hull is reported: '+slow.gap);
});

test('a ship opening from a body, or moving with it, is silent; a docked or jumping pilot gets nothing',()=>{
  const {world,pilot}=setup(undefined,'meridian');
  const parked=ship({x:FAR,y:0,z:-1000});
  fly(pilot,[FAR,0,-1100],[0,0,-100]);
  assert.deepEqual(predictContacts(world,pilot,[parked]),[]);
  fly(pilot,[FAR,0,-1100],[0,0,100]);
  assert.ok(predictContacts(world,pilot,[parked]).length);
  pilot.docked=true;assert.deepEqual(predictContacts(world,pilot,[parked]),[]);pilot.docked=false;
  pilot.jump={remaining:3};assert.deepEqual(predictContacts(world,pilot,[parked]),[]);
});

test('the notice window grows with the stopping time and never passes 6 s',()=>{
  const slow=warningWindow({speed:10,ratedAcceleration:150}),fast=warningWindow({speed:500,ratedAcceleration:150}),crawl=warningWindow({speed:900,ratedAcceleration:20});
  assert.ok(fast>slow);assert.ok(slow>=1.5);assert.equal(crawl,6);
  assert.equal(harmful({strength:0,disabled:false}),false);
  assert.equal(harmful({strength:.5,disabled:true}),true);
  assert.equal(collisionAlert({speed:100,ratedAcceleration:100},[{strength:9,seconds:5,disabled:false}]),null);
});

test('cost per call in a busy system',()=>{
  const {world,pilot}=setup(undefined,'vorchan');
  const crowd=Array.from({length:60},(_,i)=>ship({id:'c'+i,x:(i%10)*900-4000,y:(i%3)*200,z:-9000+Math.floor(i/10)*900,vx:20,vz:15}));
  fly(pilot,[0,0,-9500],[0,0,300]);
  for (let i=0;i<30;i++) predictContacts(world,pilot,crowd);
  const calls=300,start=performance.now();
  for (let i=0;i<calls;i++) predictContacts(world,pilot,crowd);
  const open=(performance.now()-start)/calls;
  fly(pilot,[0,0,-3500],[0,0,300]);
  for (let i=0;i<30;i++) predictContacts(world,pilot,crowd,{horizon:3});
  const near=performance.now();
  for (let i=0;i<calls;i++) predictContacts(world,pilot,crowd,{horizon:3});
  const close=(performance.now()-near)/calls;
  console.log('collision-warning cost: '+open.toFixed(3)+' ms/call in open space with 60 ships, '+close.toFixed(3)+' ms/call 2 s short of Babylon 5');
  assert.ok(open<2 && close<5);
});
