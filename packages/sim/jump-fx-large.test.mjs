// A giant's own jump point takes longer and eases the ship through it; ordinary and shared mouths are as they were.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {LARGE_VORTEX_RADIUS,OPEN_SECONDS,VORTEX_HOLD_SECONDS,VORTEX_TAIL_SECONDS,beginJumpOut,beginVortexArrival,
  beginWingVortexArrival,stepMissionVortex,vortexRadius,vortexTiming,vortexView} from './jump-fx.mjs';
import {fleetFits} from './fleet-roster.mjs';

const TICK=1/30,GIANT='vorlon-planet-killer';
const heading={yaw:.5,pitch:.1};
const forward=[Math.sin(.5)*Math.cos(.1),Math.sin(.1),Math.cos(.5)*Math.cos(.1)];
const along=(ship,anchor)=>[ship.x,ship.y,ship.z].reduce((sum,v,i)=>sum+(v-anchor[i])*forward[i],0);
const near=(a,b,slack=1e-6)=>assert.ok(Math.abs(a-b)<=slack,a+' near '+b);
const giant=(speed=0,extra={})=>({hullId:GIANT,x:100,y:-20,z:50,...heading,speed,vx:forward[0]*speed,vy:forward[1]*speed,vz:forward[2]*speed,...extra});
const where=ship=>[ship.x,ship.y,ship.z];
const save=ship=>JSON.parse(JSON.stringify(ship));
function fly(ship,dt=TICK){
  const rows=[];
  for(let i=0;i<2000&&ship.missionVortex&&!ship.destroyed;i++){stepMissionVortex(ship,dt);rows.push({p:where(ship),speed:ship.speed,v:[ship.vx,ship.vy,ship.vz],age:ship.missionVortex?.age});}
  return rows;
}

// Recorded from the code before large mouths, for one stored vortex: [tick, x, y, z, speed].
const recorded={
  depart:[[12,10,20,30,0],[36,10,20,30,219.341],[48,53.159,26.604,106.101,219.341],[72,139.476,39.811,258.304,219.341],[91,204.214,49.717,372.457,215.258]],
  arrive:[[12,10,20,-240,0],[36,10,20,-240,357.333],[60,96.317,33.208,32.203,357.333],[84,182.634,46.415,304.406,357.333],[91,204.214,49.717,372.457,0]],
};
for(const [kind,rows] of Object.entries(recorded))test('an ordinary crossing follows the recorded positions: '+kind,()=>{
  const ship={x:10,y:20,z:kind==='arrive'?-240:30,yaw:.5,pitch:.1,inTransit:kind==='arrive'||undefined,
    missionVortex:{kind,age:0,radius:150,anchor:[110,30,200]}};
  for(let i=1;i<=rows.at(-1)[0];i++){
    stepMissionVortex(ship,TICK);
    const row=rows.find(r=>r[0]===i);
    if(row)[ship.x,ship.y,ship.z,ship.speed].forEach((v,n)=>near(v,row[n+1],.001));
  }
});

test('every ship with its own drive opens an ordinary mouth with the ordinary timing and wire row',()=>{
  for(const [hullId,fit] of Object.entries(fleetFits)){
    if(!fit.ownJumpPoint&&!['omega','sharlin','shadow-vessel','octurion','nova'].includes(hullId))continue;
    for(const begin of [beginJumpOut,beginVortexArrival]){
      const ship={hullId,x:0,y:0,z:0};
      begin(ship);
      assert.ok(ship.missionVortex.radius<LARGE_VORTEX_RADIUS,hullId);
      assert.equal(ship.missionVortex.ease,undefined,hullId);
      assert.equal(vortexView(ship).ease,undefined,hullId);
      assert.deepEqual(vortexTiming(ship.missionVortex),{open:OPEN_SECONDS,hold:VORTEX_HOLD_SECONDS,tail:VORTEX_TAIL_SECONDS});
    }
  }
});

test('a larger mouth takes longer, smoothly from the ordinary timing, and no longer than the planet-killer',()=>{
  assert.ok(vortexRadius({hullId:GIANT})>vortexRadius({hullId:'shadow-planet-killer'}));
  const [pk,cloud]=[GIANT,'shadow-planet-killer'].map(hullId=>{const ship={hullId,x:0,y:0,z:0};beginVortexArrival(ship);return vortexView(ship).ease;});
  for(const key of ['open','hold','tail'])assert.ok(pk[key]>cloud[key]&&cloud[key]>vortexTiming()[key],key);
  assert.ok(pk.open<=3&&pk.hold-pk.open<=10);
});

test('a giant departs from the speed it had, gathers without a step and ends clear beyond the plane',()=>{
  const ship=giant(32);beginJumpOut(ship);
  const {anchor,radius,ease}=ship.missionVortex,reach=radius*1.25+10,start=where(ship);
  const rows=fly(ship);
  assert.equal(ship.missionDeparted,true);
  near(rows[0].speed,32,.5);
  let speed=32,last=along({x:start[0],y:start[1],z:start[2]},anchor);
  for(const row of rows){
    const at=along({x:row.p[0],y:row.p[1],z:row.p[2]},anchor);
    assert.ok(at>=last,'never backwards');
    assert.ok(row.speed>=speed-1e-9&&row.speed-speed<8,'no step: '+speed+' to '+row.speed);
    near(Math.hypot(...row.v),row.speed);
    if(at-last>1)near((at-last)/TICK,row.speed,8);// the last tick may be a sliver of one
    if(row.age<=ease.open)assert.ok(at<=-reach+1e-6,'behind the plane while the mouth opens');
    speed=row.speed;last=at;
  }
  near(last,reach,1e-6);
  assert.equal(rows.at(-1).speed,Math.max(...rows.map(row=>row.speed)),'fastest as it goes through');
  assert.ok(rows.at(-1).speed<2*2*reach/(ease.hold-ease.open)+1);
});

test('a giant arrives fast, settles to rest on its spawn and stays clear behind the plane until the mouth is open',()=>{
  const ship={hullId:GIANT,x:100,y:-20,z:50,...heading},home=where(ship);
  beginVortexArrival(ship);
  const {anchor,radius,ease}=ship.missionVortex,reach=radius*1.25+10;
  near(along(ship,anchor),-reach);
  let speed=null,last=-reach;
  for(let i=1;i*TICK<ease.hold-TICK;i++){
    stepMissionVortex(ship,TICK);
    const at=along(ship,anchor);
    assert.ok(at>=last,'never backwards');
    if(ship.missionVortex.age<=ease.open){near(at,-reach);assert.equal(ship.speed,0);}
    else{if(speed!==null)assert.ok(ship.speed<=speed&&speed-ship.speed<8,'slows without a step');speed=ship.speed;}
    last=at;
  }
  stepMissionVortex(ship,3*TICK);
  where(ship).forEach((v,i)=>near(v,home[i]));
  near(along(ship,anchor),reach);
  near(ship.speed,0);assert.ok(!ship.inTransit&&ship.missionVortex);
  fly(ship);
  assert.equal(ship.missionVortex,undefined);
});

for(const [kind,begin] of [['depart',beginJumpOut],['arrive',beginVortexArrival]])test('a giant saved mid-crossing, and one long tick, finish at the same place: '+kind,()=>{
  const ship=giant(kind==='depart'?32:0);begin(ship);
  const fresh=save(ship),{ease}=ship.missionVortex;
  for(let i=0;i<150;i++)stepMissionVortex(ship,TICK);
  const resumed=save(ship);
  assert.deepEqual(resumed.missionVortex,ship.missionVortex);
  stepMissionVortex(ship,TICK);stepMissionVortex(resumed,TICK);
  assert.deepEqual(where(resumed),where(ship));
  fly(ship);fly(resumed,.7);stepMissionVortex(fresh,100);
  where(ship).forEach((v,i)=>{near(resumed[['x','y','z'][i]],v);near(fresh[['x','y','z'][i]],v);});
  assert.ok(ease.hold>VORTEX_HOLD_SECONDS);
});

test('a giant crossing saved without timing finishes on the ordinary timing from where it was',()=>{
  const legacy=giant(0,{missionVortex:{kind:'depart',age:2,radius:1955,anchor:[100+forward[0]*2454,-20+forward[1]*2454,50+forward[2]*2454]}});
  const rows=fly(legacy);
  assert.equal(legacy.missionDeparted,true);
  assert.ok(rows.length*TICK<VORTEX_HOLD_SECONDS-2+2*TICK);
  near(along(legacy,[100+forward[0]*2454,-20+forward[1]*2454,50+forward[2]*2454]),1955*1.25+10,1e-6);
});

test('a broken stored timing falls back to the ordinary one and never puts a non-number on the ship',()=>{
  const ship=giant(32);beginJumpOut(ship);
  ship.missionVortex.ease={open:null,hold:13,tail:2};
  fly(ship);
  assert.ok(ship.missionDeparted&&where(ship).every(Number.isFinite)&&Number.isFinite(ship.speed));
});

test('shared and fading departures keep the ordinary timing however wide',()=>{
  const wing=[0,1].map(i=>({id:'pk'+i,hullId:GIANT,x:i*100,y:0,z:0,yaw:0,pitch:0}));
  beginWingVortexArrival(wing);
  for(const ship of wing){assert.equal(ship.missionVortex.ease,undefined);assert.equal(vortexView(ship).ease,undefined);}
  stepMissionVortex(wing[0],VORTEX_HOLD_SECONDS);
  assert.ok(!wing[0].inTransit);
  const fading={hullId:'shadow-planet-killer',x:0,y:0,z:0};
  beginJumpOut(fading);
  assert.equal(fading.missionVortex.ease,undefined);
});
