import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,snapshot,setInput,tick} from '../../packages/sim/flight.mjs';
import {createFlightMotion} from '../../apps/client/flight-motion.mjs';

const turning={seq:1,thrust:1,turn:1,look:0,strafe:0,lift:0};
function setup() {
  const world=createWorld();
  addPilot(world,'pilot','Pilot');
  addPilot(world,'wing','Wing');
  return {world,motion:createFlightMotion()};
}

test('remote plume intensity interpolates and NPC plumes track travel direction',()=>{
  const {world,motion}=setup();
  const state=snapshot(world);
  delete state.tick;
  for(let i=0;i<3;i++) {
    state.pilots[1].drivePlume=i<2 ? .8 : 0;
    state.pilots[1].maneuver=[0,i<2 ? .8 : 0,0,0,0];
    state.traffic=[{id:'traffic',x:Math.min(i,1),y:0,z:Math.min(i,1)*3,yaw:0,pitch:0}];
    // Snapshots are independent decoded packets in the live client.
    motion.ingest(structuredClone(state),'pilot',i*60);
  }
  const moving=motion.frame(145);
  assert.equal(moving.remote('pilots','wing').drivePlume,.8);
  const [drive,jets]=moving.npcPropulsion('traffic','traffic',moving.remote('traffic','traffic'));
  assert.ok(drive>.5);
  assert.ok(jets[0]>.5);
  const stopped=motion.frame(199);
  assert.ok(stopped.remote('pilots','wing').drivePlume>0 && stopped.remote('pilots','wing').drivePlume<.8);
  assert.ok(stopped.remote('pilots','wing').maneuver[1]>0 && stopped.remote('pilots','wing').maneuver[1]<.8);
  const [stoppedDrive,stoppedJets]=stopped.npcPropulsion('traffic','traffic',stopped.remote('traffic','traffic'));
  assert.equal(stoppedDrive,0);
  assert.ok(stoppedJets.every(value=>value===0));
});

test('local input moves and steers on the first render before the next snapshot',()=>{
  for (const legacy of [false,true]) {
    const {world,motion}=setup();
    const state=snapshot(world);
    if (legacy) {delete state.tick;delete state.pilots[0].ackSeq;}
    motion.ingest(state,'pilot',0);
    motion.input(turning,8);
    const predicted=motion.frame(16).local;
    assert.ok(predicted.yaw>0 && predicted.z>0);
    assert.ok(predicted.maneuver[3]>0);
    assert.equal(state.pilots[0].yaw,0);
    assert.equal(state.pilots[0].z,0);
  }
});

test('prediction accepts each local tick clock and signed route pose through lane, combat and lane return',()=>{
  const {world,motion}=setup();
  const snapshotAt=(tick,hyper,pose)=>({...snapshot(world),tick,systemId:'epsilon',hyper,
    pilots:[{...snapshot(world).pilots[0],...pose}]});
  const lane={instance:'h1',flown:true,controlMode:'manual'};
  const fight={instance:'h1',combat:{active:true,worldId:'ambush:h1:0'}};
  motion.ingest(snapshotAt(2000,lane,{z:27000,vz:-100,laneFlight:true,jump:{phase:'hyperspace'}}),'pilot',0);
  assert.ok(motion.frame(10).local.z<27000 && motion.frame(10).local.z>26900,'reverse predicts beyond the realspace boundary');
  motion.ingest(snapshotAt(1,fight,{z:125,vz:0,combatFlight:true,jump:{phase:'hyperspace'}}),'pilot',75);
  assert.equal(motion.frame(75).local.z,125,'temporary world accepts its own restarted tick clock');
  motion.input({seq:1,thrust:1},80);
  assert.ok(motion.frame(100).local.z>125,'combat moves with the pilot controls');
  motion.ingest(snapshotAt(2010,lane,{z:27180,vz:0,laneFlight:true,jump:{phase:'hyperspace'}}),'pilot',135);
  assert.equal(motion.frame(135).local.z,27180,'lane frame resumes at its authoritative absolute pose');
});

test('scripted maneuver rendering follows wrapped steering and stops with stale or disabled traffic',()=>{
  const {world,motion}=setup();
  const state=snapshot(world);
  delete state.tick;
  const first={id:'cargo',x:0,y:0,z:0,yaw:Math.PI-.03,pitch:0};
  state.traffic=[first];
  motion.ingest(structuredClone(state),'pilot',0);
  state.traffic=[{...first,yaw:-Math.PI+.03,x:1,y:1}];
  motion.ingest(structuredClone(state),'pilot',60);
  const moving=motion.frame(150);
  const [,jets]=moving.npcPropulsion('traffic','cargo',moving.remote('traffic','cargo'));
  assert.ok(jets[0]<-.5 && jets[1]>.5 && jets[3]>.9 && jets[3]<1.1);
  const stale=motion.frame(500);
  assert.deepEqual(stale.npcPropulsion('traffic','cargo',stale.remote('traffic','cargo')),[0,[0,0,0,0,0]]);
  state.traffic=[{...first,disabled:true}];
  motion.ingest(state,'pilot',520);
  const wreck=motion.frame(620);
  assert.deepEqual(wreck.npcPropulsion('traffic','cargo',wreck.remote('traffic','cargo')),[0,[0,0,0,0,0]]);
});

test('predicted turns remain continuous across jittered acknowledgements and converge when steering stops',()=>{
  const {world,motion}=setup();
  motion.ingest(snapshot(world),'pilot',0);
  const jitter=[16,33,10,25];
  const packets=[];
  let priorYaw=0, maxFrameStep=0;
  for (let frame=1;frame<=150;frame++) {
    const t=frame*1000/60;
    if (frame%6===1) {
      const control={...turning,seq:frame,turn:frame<=60 ? 1 : 0,thrust:frame<=60 ? 1 : 0};
      motion.input(control,t);
      packets.push({due:t+16,input:control});
    }
    for (const p of packets) {
      if (!p.delivered && p.due<=t) {
        if (p.input) setInput(world,'pilot',p.input);
        else motion.ingest(p.state,'pilot',t);
        p.delivered=true;
      }
    }
    if (frame%2===0) tick(world,1/30);
    if (frame%4===0) packets.push({due:t+jitter[(frame/4)%4],state:snapshot(world)});
    const p=motion.frame(t).local;
    const delta=Math.abs(p.yaw-priorYaw);
    // Yaw rate ramps up from rest, so the first frames move less than .001 rad; a freeze is judged after that.
    if (frame>4 && frame<60) assert.ok(delta>.001,'local turn froze between snapshots');
    maxFrameStep=Math.max(maxFrameStep,delta);
    priorYaw=p.yaw;
  }
  assert.ok(maxFrameStep<.035);
  assert.ok(Math.abs(priorYaw-world.pilots.get('pilot').yaw)<.001);
});

test('steering before the next snapshot preserves authoritative world-space velocity',()=>{
  const {world,motion}=setup();
  const hold={...turning,turn:0,strafe:.3,lift:.4,flightAssist:false};
  setInput(world,'pilot',hold);
  for (let i=0;i<8;i++) tick(world,1/30);
  const state=snapshot(world);
  const [pilot]=state.pilots;
  motion.ingest(state,'pilot',0);
  motion.input({...hold,seq:2,thrust:0,strafe:0,lift:0,turn:1},0);
  const first=motion.frame(16).local;
  const second=motion.frame(100).local;
  assert.ok(second.yaw>first.yaw);
  for (const axis of ['x','y','z']) {
    assert.equal(second[`v${axis}`],pilot[`v${axis}`]);
    assert.ok(Math.abs(second[axis]-first[axis]-pilot[`v${axis}`]*.084)<1e-8);
  }
});

test('prediction steers cruising velocity and reconciles a drift toggle',()=>{
  const {world,motion}=setup();
  const pilot=world.pilots.get('pilot');
  pilot.vz=150;
  pilot.speed=150;
  const coast={...turning,thrust:0};
  motion.ingest(snapshot(world),'pilot',0);
  motion.input(coast,0);
  const assisted=motion.frame(100).local;
  const noseVelocity=assisted.speed*Math.sin(assisted.yaw);
  assert.ok(assisted.vx>noseVelocity*.45 && assisted.vx<noseVelocity*.65);
  assert.ok(Math.abs(assisted.speed-150)<1e-8);
  const drift={...coast,seq:2,flightAssist:false};
  motion.input(drift,110);
  const toggled=motion.frame(120).local;
  assert.equal(toggled.flightAssist,false);
  const predicted=motion.frame(145).local;
  assert.ok(predicted.yaw>toggled.yaw);
  assert.equal(predicted.vx,toggled.vx);
  setInput(world,'pilot',drift);
  tick(world,1/30);
  motion.ingest(snapshot(world),'pilot',145);
  const accepted=motion.frame(170).local;
  assert.equal(accepted.flightAssist,false);
  // Velocity now eases to the server value (F-R7) instead of snapping, so
  // check that it converges rather than that it matches on the first frame.
  assert.ok(Math.abs(accepted.vx-pilot.vx)<2);
  assert.ok(Math.abs(motion.frame(350).local.vx-pilot.vx)<.1);
});

test('a confirmed wing or station contact discards prediction through the surface',()=>{
  const {world,motion}=setup();
  const pilot=world.pilots.get('pilot');
  pilot.vz=90;
  motion.ingest(snapshot(world),'pilot',0);
  const predicted=motion.frame(90).local.z;
  world.tick=3;
  pilot.z=3;
  pilot.vz=0;
  pilot.lastCollision={tick:3,name:'Gate rail',closingSpeed:90,damage:3};
  motion.ingest(snapshot(world),'pilot',100);
  assert.ok(predicted>pilot.z);
  assert.equal(motion.frame(101).local.z,pilot.z);
});

test('remote interpolation crosses the yaw seam and preserves the docking teleport',()=>{
  const {world,motion}=setup();
  const wing=world.pilots.get('wing');
  wing.yaw=Math.PI-.03; wing.z=0;
  motion.ingest(snapshot(world),'pilot',0);
  world.tick=2; wing.yaw=-Math.PI+.03; wing.z=12;
  motion.ingest(snapshot(world),'pilot',70);
  const p=motion.frame(135).remote('pilots','wing');
  assert.ok(p.z>4 && p.z<8);
  assert.ok(Math.abs(p.yaw)>3.09);
  world.tick=4; wing.docked=true; wing.z=100;
  motion.ingest(snapshot(world),'pilot',135);
  assert.equal(motion.frame(230).remote('pilots','wing').z,12);
  assert.equal(motion.frame(245).remote('pilots','wing').z,100);
});

test('raiders and moving traffic interpolate heading on the same timeline as position',()=>{
  const {world,motion}=setup();
  const first=snapshot(world);
  const a={id:'contact',x:0,y:0,z:0,yaw:Math.PI-.04,pitch:0};
  const b={...a,z:12,yaw:-Math.PI+.04,pitch:.4};
  motion.ingest({...first,targets:[a],traffic:[a]},'pilot',0);
  motion.ingest({...first,tick:2,targets:[b],traffic:[b]},'pilot',70);
  const frame=motion.frame(135);
  for(const kind of ['traffic','targets']) {
    const contact=frame.remote(kind,'contact');
    // Drawn at the present: past the newest snapshot, with position and attitude advanced by the same fraction.
    const along=contact.z/12;
    assert.ok(along>1.2 && along<2.5,String(along));
    assert.ok(Math.abs(contact.pitch/.4-along)<.01);
    assert.ok(Math.abs(Math.atan2(Math.sin(contact.yaw-a.yaw),Math.cos(contact.yaw-a.yaw))/.08-along)<.01);
    assert.ok(Math.abs(contact.yaw)>3.1);
  }
});
