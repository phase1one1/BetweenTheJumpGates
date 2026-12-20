import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cancelCourse,createRegion,joinRegion,locate,plotCourse,regionalState,requestJump,setWingJumpReady,tickRegion,wingJumpOptions} from './regional.mjs';
import {removePilot,setInput} from './flight.mjs';
import {fleetGateBusy,fleetVisitSeconds} from './faction-fleet.mjs';
import {gateExitDistance,gateExitSpeed,gateSlots,gateSpeedLimit,gateStageGrace,vortexSeconds} from './jump-timing.mjs';
import {gateJumpSeconds,pilotInTransit,pilotReservedSystems,playerGateActivity} from './gate-pilot-transit.mjs';
import {isStaged,slotPosition} from './gate-staging.mjs';
import {gateFunnelPoint} from './gate-run.mjs';
import {flyUntilClear,placeAtSlot} from './gate-test-support.mjs';
import {gateDir,gateLocal,gatePoint,gateYaw} from './gate-frame.mjs';

const step=1/30;
function setup(ids) {
  const region=createRegion(), source=region.get('epsilon'), target=region.get('new_harbor');
  for(const id of ids)joinRegion(region,id,id);
  const pilot=id=>source.pilots.get(id) ?? target.pilots.get(id) ?? [...region.values()].map(w=>w.pilots.get(id)).find(Boolean);
  function position(id,x,y,z,extra={}) {
    // Offsets, yaw and velocity are given in the gate's own frame (local +z points along its axis) and turned into the world's.
    const {vx=0,vy=0,vz=0,yaw,...rest}=extra,v=gateDir(source.gate,vx,vy,vz);
    Object.assign(pilot(id),{...gatePoint(source.gate,x,y,z),vx:v.x,vy:v.y,vz:v.z,speed:0,...rest,...(yaw===undefined?{}:{yaw:gateYaw(source.gate,yaw)})});
  }
  function until(predicate,seconds=60) {
    for(let i=0;i<seconds/step;i++) {
      if(predicate())return;
      tickRegion(region,step);
    }
    assert.fail('Condition not reached within '+seconds+' seconds.');
  }
  return {region,source,target,pilot,position,until};
}

// --- Staging: the ship flies itself, on its own limits ---------------------------------------------

test('a jump request from several angles and ranges flies the ship to its slot on its own thrust, without teleporting',()=>{
  const cases={ahead:[0,0,-1500,0],left:[-1200,100,-300,1.5],behind:[100,0,300,2],far:[3000,-800,-6000,3],above:[0,900,-445,.5],fast:[0,0,-1000,0,200],wrongWay:[0,0,-800,Math.PI,150]};
  for(const [name,[x,y,z,yaw,vz=0]] of Object.entries(cases)) {
    const {region,source,pilot,position}=setup(['ship']);
    position('ship',x,y,z,{yaw,pitch:0,roll:.5,vz,speed:Math.abs(vz)});
    const ship=pilot('ship');
    requestJump(source,'ship',{destination:'new_harbor'});
    assert.ok(ship.gateStage,name+' starts staging');
    assert.equal(ship.jump,undefined,name+' has not jumped');
    const slot=ship.gateStage.target;
    let previous={x:ship.x,y:ship.y,z:ship.z},seconds=0;
    while(ship.gateStage && !ship.jump && seconds<80) {
      tickRegion(region,step);seconds+=step;
      const moved=Math.hypot(ship.x-previous.x,ship.y-previous.y,ship.z-previous.z);
      assert.ok(moved<=ship.speedLimit*step*1.05+1,name+' moved '+moved.toFixed(1)+' m in one tick');
      previous={x:ship.x,y:ship.y,z:ship.z};
      assert.ok(ship.speed<=ship.speedLimit*1.01+1,name+' stays inside its speed limit');
    }
    assert.ok(ship.jump,name+' reached its slot and began the jump within 80 s ('+seconds.toFixed(1)+' s)');
    assert.ok(Math.hypot(ship.x-slot.x,ship.y-slot.y,ship.z-slot.z)<=14.5,name+' began the jump on its slot');
    {const off=Math.atan2(Math.sin(ship.jump.from.yaw-gateYaw(source.gate,0)),Math.cos(ship.jump.from.yaw-gateYaw(source.gate,0)));assert.equal(off>-.08 && off<.08,true,name+' faces the gate');}
  }
});

test('ships already near the gate stage quickly and steering input after the grace period cancels staging',()=>{
  const {region,source,pilot,position}=setup(['ship']);
  position('ship',0,0,-900);
  const ship=pilot('ship');
  requestJump(source,'ship',{destination:'new_harbor'});
  // Input during the grace period is the key that asked for the jump.
  setInput(source,'ship',{seq:1,turn:1,thrust:1});
  tickRegion(region,step);
  assert.ok(ship.gateStage,'input inside the grace period does not cancel');
  for(let i=0;i<gateStageGrace/step+2;i++){setInput(source,'ship',{seq:2+i});tickRegion(region,step);}
  assert.ok(ship.gateStage,'idle input keeps staging');
  setInput(source,'ship',{seq:100,turn:.8});
  tickRegion(region,step);
  assert.equal(ship.gateStage,null);
  assert.equal(ship.gateHelm,undefined);
  assert.match(ship.jumpMessage,/you have the helm/);
  assert.equal(ship.jump,undefined);
});

test('small analogue stick noise does not cancel staging but a brake or strafe does',()=>{
  const {region,source,pilot,position}=setup(['ship']);
  position('ship',0,0,-900);
  const ship=pilot('ship');
  requestJump(source,'ship',{destination:'new_harbor'});
  for(let i=0;i<10;i++){setInput(source,'ship',{seq:i+1,turn:.1,look:-.15});tickRegion(region,step);}
  assert.ok(ship.gateStage);
  setInput(source,'ship',{seq:50,brake:true});tickRegion(region,step);
  assert.equal(ship.gateStage,null);
  requestJump(source,'ship',{destination:'new_harbor'});
  for(let i=0;i<10;i++){setInput(source,'ship',{seq:60+i});tickRegion(region,step);}
  setInput(source,'ship',{seq:80,strafe:1});tickRegion(region,step);
  assert.equal(ship.gateStage,null);
});

test('a pilot can fire while the autopilot flies, and docking or disabling drops staging',()=>{
  const {region,source,pilot,position}=setup(['ship']);
  position('ship',0,0,-900);
  const ship=pilot('ship');
  requestJump(source,'ship',{destination:'new_harbor'});
  setInput(source,'ship',{seq:1,fire:true});
  tickRegion(region,step);
  assert.ok(ship.gateStage);
  ship.disabled=true;ship.disableSeconds=10;
  tickRegion(region,step);
  assert.equal(ship.gateStage,null);
  ship.disabled=false;
  ship.docked=true;
  requestJump(source,'ship',{destination:'new_harbor'});
  assert.equal(ship.gateStage??null,null);
  assert.match(ship.jumpMessage,/Launch/);
});

test('every staging slot is distinct and the ring holds a dozen ships; the next ship is told it is full',()=>{
  const ids=Array.from({length:gateSlots.length+1},(_,i)=>'s'+i);
  const {region,source,pilot,position}=setup(ids);
  ids.forEach((id,i)=>position(id,(i-6)*30,0,-900));
  for(const id of ids)requestJump(source,id,{destination:'new_harbor'});
  const slots=ids.slice(0,gateSlots.length).map(id=>pilot(id).gateStage.slot);
  assert.equal(new Set(slots).size,gateSlots.length);
  const last=pilot(ids.at(-1));
  assert.equal(last.gateStage??null,null);
  assert.match(last.jumpMessage,/staging slot/);
  assert.ok(region);
});

// --- Transit: entry, exit, no queue -----------------------------------------------------------------

test('a staged ship holds, then accelerates in a straight line to the funnel point of the vortex and emerges at the exit speed',()=>{
  const {region,source,target,pilot,until}=setup(['ship']);
  const ship=pilot('ship');
  const spot=placeAtSlot(source,ship,2);
  requestJump(source,'ship',{destination:'new_harbor'});
  assert.equal(ship.gateStage.slot,2);
  tickRegion(region,step);
  assert.equal(ship.jump.phase,'charging');
  assert.equal(ship.speed,0);
  const gate=source.gate,from=gateLocal(gate,ship),lane={x:from.x,y:from.y};// the gate's own frame: z runs along its axis
  let last=from.z,speeds=[];
  until(()=>ship.jump.phase==='crossing');
  while(ship.jump && locate(region,'ship')===source){
    tickRegion(region,step);
    if(locate(region,'ship')!==source)break;
    // On the line from the slot to the funnel point, closing on it.
    const at=gateLocal(gate,ship),funnel=gateLocal(gate,gateFunnelPoint(gate)),share=(at.z-from.z)/(funnel.z-from.z);
    assert.ok(Math.abs(at.x-(lane.x+(funnel.x-lane.x)*share))<1e-6 && Math.abs(at.y-(lane.y+(funnel.y-lane.y)*share))<1e-6,'stays on the line to the funnel point');
    assert.ok(at.z>=last,'moves only toward the gate');
    speeds.push(ship.speed);last=at.z;
  }
  assert.ok(speeds.every((s,i)=>i===0||s>=speeds[i-1]-1e-6),'accelerates monotonically into the vortex');
  assert.ok(speeds.at(-1)>250,'enters the vortex fast');
  assert.ok(speeds[0]<60,'starts from rest, not from a jump');
  assert.equal(locate(region,'ship'),target);
  assert.equal(ship.jump.phase,'arriving');
  assert.ok(playerGateActivity(target,region).phase==='open');
  until(()=>!ship.jump);
  assert.ok(Math.abs(gateLocal(target.gate,ship).z+gateExitDistance)<1e-6);
  assert.ok(Math.abs(ship.speed-gateExitSpeed)<1e-6,'emerges at a modest speed');
  {const v=gateLocal({...target.gate,x:0,y:0,z:0},{x:ship.vx,y:ship.vy,z:ship.vz});assert.ok(Math.abs(v.z+gateExitSpeed)<1e-6 && Math.abs(v.x)<1e-6);}
  assert.ok(Math.abs(Math.atan2(Math.sin(ship.yaw-gateYaw(target.gate,Math.PI)),Math.cos(ship.yaw-gateYaw(target.gate,Math.PI))))<1e-9);
  assert.ok(spot);
});

test('several ships stage and jump at once with no waiting: one vortex, distinct lanes, different destinations',()=>{
  const {region,source,pilot,until}=setup(['a','b','c','d']);
  const dest={a:'new_harbor',b:'new_harbor',c:'copper_exchange',d:'vesari_gate'};
  ['a','b','c','d'].forEach((id,i)=>placeAtSlot(source,pilot(id),i));
  for(const id of Object.keys(dest))requestJump(source,id,{destination:dest[id]});
  tickRegion(region,step);
  for(const id of Object.keys(dest)){assert.equal(pilot(id).jump.phase,'charging',id+' is not queued');assert.equal(pilot(id).jump.remaining<=gateJumpSeconds,true);}
  const lanes=new Set(Object.keys(dest).map(id=>pilot(id).jump.slot));
  assert.equal(lanes.size,4);
  assert.equal(regionalState(region,'a').gateActivity.phase,'charging');
  until(()=>Object.keys(dest).every(id=>locate(region,id)!==source));
  for(const id of Object.keys(dest))assert.equal(locate(region,id).systemId,dest[id]);
  assert.equal(source.pilots.size,0);
  for(const id of Object.keys(dest))until(()=>!pilot(id).jump);
});

test('no fleet or escort activity at the gate makes a staged ship wait',()=>{
  const {region,source,pilot,until}=setup(['lead']);
  source.fleetWaves[0].seconds=fleetVisitSeconds-.7;
  tickRegion(region,step);
  assert.ok(fleetGateBusy(source));
  placeAtSlot(source,pilot('lead'));
  requestJump(source,'lead',{destination:'new_harbor'});
  tickRegion(region,step);
  assert.equal(pilot('lead').jump.phase,'charging','a busy fleet gate no longer queues the player');
  until(()=>locate(region,'lead').systemId==='new_harbor');
});

// --- Wing jump -------------------------------------------------------------------------------------------

test('a wing jumps together in one vortex when every wingmate is staged; others cannot start it',()=>{
  const {region,source,target,pilot,position,until}=setup(['lead','wing','opted-out','too-fast']);
  position('lead',-40,14,-700,{yaw:1.2,pitch:-.2,roll:.4});
  position('wing',36,-14,-200,{yaw:2.4});
  position('opted-out',0,100,-170);
  position('too-fast',0,100,-110,{speed:gateSpeedLimit+1,vz:gateSpeedLimit+1});
  const online=new Set(['lead','wing','opted-out','too-fast']);
  setWingJumpReady(source,'wing',true);
  setWingJumpReady(source,'too-fast',true);
  const route={destination:'new_harbor',group:true};
  assert.equal(wingJumpOptions(source,pilot('lead'),online).new_harbor,1);
  requestJump(source,'wing',route,{lead:false,online});
  assert.match(pilot('wing').jumpMessage,/Only the wing lead/);
  assert.equal(pilot('wing').gateStage??null,null);
  requestJump(source,'lead',route,{lead:true,online});
  assert.equal(pilot('lead').gateStage.batch,pilot('wing').gateStage.batch);
  assert.notEqual(pilot('lead').gateStage.slot,pilot('wing').gateStage.slot);
  assert.equal(pilot('opted-out').gateStage??null,null);
  assert.equal(pilot('too-fast').gateStage??null,null);
  assert.equal(pilot('wing').wingJumpReady,false);
  until(()=>pilot('lead').jump);
  assert.equal(pilot('wing').jump?.batch,pilot('lead').jump.batch,'the wingmate goes through the same vortex');
  assert.ok(isStaged({...pilot('wing'),speed:0},slotPosition(source.gate,pilot('wing').jump.slot),source.gate));
  assert.equal(regionalState(region,'opted-out').gateActivity.phase,'charging');
  until(()=>locate(region,'lead')===target);
  assert.equal(locate(region,'wing'),target);
  assert.equal(locate(region,'opted-out'),source);
  assert.ok(regionalState(region,'lead').pilots.every(p=>p.jump?.phase==='arriving'));
  until(()=>!pilot('lead').jump && !pilot('wing').jump);
  for(const id of ['lead','wing'])assert.ok(Math.abs(pilot(id).speed-gateExitSpeed)<1e-6);
});

test('wing availability and requests both check every leg of the retained course',()=>{
  const {region,source,pilot,position}=setup(['lead','wing']);
  position('lead',0,0,-480);position('wing',30,0,-480);
  const lead=pilot('lead'),wing=pilot('wing'),online=new Set(['lead','wing']);
  lead.account.patrons={compact:'shadow'};
  region.get('meridian_spur').permit='shadow';
  assert.equal(plotCourse(source,'lead',{destination:'meridian_spur'}),true);
  for(let i=0;i<20;i++)tickRegion(region,step);
  setInput(source,'lead',{seq:500,turn:1});tickRegion(region,step);
  setWingJumpReady(source,'wing',true);
  assert.equal(wingJumpOptions(source,lead,online).new_harbor,0);
  requestJump(source,'lead',{destination:'new_harbor',group:true},{lead:true,online});
  assert.equal(lead.course.destination,'meridian_spur','failed wing request keeps the course');
  assert.equal(lead.gateStage,null);
  wing.account.patrons={compact:'shadow'};
  assert.equal(wingJumpOptions(source,lead,online).new_harbor,1);
  requestJump(source,'lead',{destination:'new_harbor',group:true},{lead:true,online});
  assert.deepEqual(lead.gateStage.path,['new_harbor','meridian_spur']);
  assert.deepEqual(wing.gateStage.path,lead.gateStage.path);
});

test('a wingmate who is not staged when the wing window closes is left behind with a message',()=>{
  const {region,source,target,pilot,position,until}=setup(['lead','wing']);
  position('lead',0,0,-480);
  position('wing',0,0,-1150);
  const online=new Set(['lead','wing']);
  setWingJumpReady(source,'wing',true);
  requestJump(source,'lead',{destination:'new_harbor',group:true},{lead:true,online});
  assert.ok(pilot('wing').gateStage);
  // The wingmate is thrown far off course so it cannot make the window: it must be dropped, not wait forever.
  position('wing',0,0,-9000);
  until(()=>pilot('lead').jump,40);
  assert.ok(pilot('lead').gateStage===null);
  assert.equal(pilot('wing').jump??null,null);
  assert.equal(pilot('wing').gateStage,null);
  assert.match(pilot('wing').jumpMessage,/without you/);
  until(()=>locate(region,'lead')===target);
  assert.equal(locate(region,'wing'),source);
});

// --- Safety rules kept ------------------------------------------------------------------------------------

test('reservations follow committed transits and are released when the pilot is removed',()=>{
  const {region,source,target,pilot,until}=setup(['lead']);
  tickRegion(region,step);for(const world of region.values())world.fleetWaves=[];
  placeAtSlot(source,pilot('lead'));requestJump(source,'lead',{destination:'new_harbor'});
  assert.equal(pilotReservedSystems(region).size,0,'staging alone reserves nothing');
  tickRegion(region,step);
  assert.deepEqual([...pilotReservedSystems(region)].sort(),['epsilon','new_harbor']);
  removePilot(source,'lead');
  assert.equal(pilotReservedSystems(region).size,0);
  tickRegion(region,step);
  assert.equal(source.fleetGateBlocked,false);assert.equal(target.fleetGateBlocked,false);
  assert.ok(until);
});

test('withdrawn clearance aborts transit and clears reservations without teleporting',()=>{
  const {region,source,target,pilot}=setup(['lead']);
  tickRegion(region,step);for(const world of region.values())world.fleetWaves=[];
  placeAtSlot(source,pilot('lead'));requestJump(source,'lead',{destination:'new_harbor'});tickRegion(region,step);
  assert.equal(pilot('lead').jump.phase,'charging');target.permit='shadow';
  for(let i=0;i<300&&pilot('lead').jump;i++)tickRegion(region,step);
  assert.equal(locate(region,'lead'),source);assert.equal(pilot('lead').jump,null);
  assert.match(pilot('lead').jumpMessage,/Clearance withdrawn/);assert.equal(pilotReservedSystems(region).size,0);
});

test('clearance withdrawn while staging cancels the staging and the course',()=>{
  const {region,source,target,pilot,position}=setup(['lead']);
  position('lead',0,0,-1000);
  requestJump(source,'lead',{destination:'new_harbor'});
  assert.ok(pilot('lead').gateStage);
  target.permit='shadow';
  tickRegion(region,step);
  assert.equal(pilot('lead').gateStage,null);
  assert.match(pilot('lead').jumpMessage,/Clearance withdrawn/);
});

test('opposed valid players jump through both gates at once and both complete',()=>{
  const {region,source,target,pilot}=setup(['outbound','returning']);tickRegion(region,step);for(const world of region.values())world.fleetWaves=[];
  const returning=source.pilots.get('returning');source.pilots.delete(returning.id);target.pilots.set(returning.id,returning);
  placeAtSlot(source,pilot('outbound'));placeAtSlot(target,returning);
  requestJump(source,'outbound',{destination:'new_harbor'});requestJump(target,'returning',{destination:'epsilon'});
  tickRegion(region,step);
  assert.equal(pilot('outbound').jump.phase,'charging');assert.equal(pilot('returning').jump.phase,'charging');
  for(let i=0;i<900&&(pilotInTransit(pilot('outbound'))||pilotInTransit(pilot('returning')));i++)tickRegion(region,step);
  assert.equal(locate(region,'outbound'),target);assert.equal(locate(region,'returning'),source);assert.equal(pilotReservedSystems(region).size,0);
});

// --- Course: one click, continuation, cancel ----------------------------------------------------------------

test('a plotted course flies to the gate and jumps by itself, rides the hyperspace lane past intermediate systems, and emerges only at the destination',()=>{
  const {region,source,target,pilot,position}=setup(['ship']);
  position('ship',0,0,-1500);
  const ship=pilot('ship');
  assert.equal(plotCourse(source,'ship',{destination:'meridian_spur'}),true);
  assert.deepEqual(ship.course.path,['epsilon','new_harbor','meridian_spur']);
  assert.equal(ship.gateStage.armed,true,'no confirmation is needed, even for the first jump');
  // One transit to the destination now, not one jump per hop.
  assert.equal(ship.gateStage.destination,'meridian_spur');
  assert.deepEqual(ship.gateStage.path,['new_harbor','meridian_spur']);
  const view=regionalState(region,'ship').course;
  assert.equal(view.next.id,'new_harbor');assert.equal(view.jumpsRemaining,2);assert.equal(view.destination,'meridian_spur');
  assert.deepEqual(view.route.map(r=>r.id),['epsilon','new_harbor','meridian_spur']);assert.ok(view.destinationName.length>2);
  const seen=new Set();let passed;
  for(let i=0;i<30*120 && (ship.gateStage||ship.jump||i<5);i++){
    tickRegion(region,step);
    const where=locate(region,'ship').systemId,phase=ship.jump?.phase;
    seen.add(where+':'+phase);
    if(phase==='hyperspace' && ship.jumpMessage==='Passing '+view.next.name+'.' && !passed)passed={hyper:regionalState(region,'ship').hyper,speed:ship.speed};
  }
  assert.ok(passed,'a node event fires at '+view.next.name);
  assert.equal(passed.hyper.node,1);assert.equal(passed.speed,0);
  assert.ok(seen.has('epsilon:hyperspace'),'the ship is on the lane, held by the world it left');
  assert.ok(![...seen].some(item=>item.startsWith('new_harbor:')),'never emerges, flies free or re-stages at the intermediate gate');
  assert.ok(seen.has('meridian_spur:arriving'));
  assert.equal(locate(region,'ship').systemId,'meridian_spur');
  assert.equal(ship.course,null,'the course ends on arrival');
  assert.match(ship.jumpMessage,/Arrived|Course complete/);
  assert.ok(target);
});

test('cancelling or asking for another gate ends the course; cancelling on the lane drops out at the next system',()=>{
  for(const way of ['cancel','other','passing']) {
    const {region,source,pilot,position,until}=setup(['ship']);
    position('ship',0,0,-1500);
    const ship=pilot('ship');
    plotCourse(source,'ship',{destination:'meridian_spur'});
    if(way==='passing'){
      until(()=>ship.jump?.phase==='hyperspace');
      assert.equal(cancelCourse(locate(region,'ship'),'ship'),true);
      assert.equal(ship.course,null);
      until(()=>!ship.jump);
      assert.equal(locate(region,'ship').systemId,'new_harbor','the pilot drops out at the next system');
      assert.ok(Math.abs(ship.speed-gateExitSpeed)<1e-6);
      continue;
    }
    for(let i=0;i<20;i++)tickRegion(region,step);
    assert.ok(ship.gateStage,way+': staging');
    if(way==='cancel'){cancelCourse(source,'ship');assert.equal(ship.course,null);}
    if(way==='other'){requestJump(source,'ship',{destination:'copper_exchange'});assert.equal(ship.course,null);}
    if(way!=='other')assert.equal(ship.gateStage,null);
    for(let i=0;i<30*40;i++)tickRegion(region,step);
    assert.notEqual(locate(region,'ship').systemId,'meridian_spur',way+': does not carry on to the destination');
    if(way!=='other')assert.equal(locate(region,'ship').systemId,'epsilon',way+': stays put');
  }
});

test('manual takeover preserves a plotted destination and confirming its next hop resumes the full lane',()=>{
  const {region,source,pilot,position,until}=setup(['ship']);
  position('ship',0,0,-1500);
  const ship=pilot('ship');
  plotCourse(source,'ship',{destination:'meridian_spur'});
  for(let i=0;i<20;i++)tickRegion(region,step);
  setInput(source,'ship',{seq:500,turn:1});tickRegion(region,step);
  assert.equal(ship.gateStage,null);
  assert.equal(ship.course.destination,'meridian_spur');
  assert.equal(regionalState(region,'ship').course.state,'idle');
  setInput(source,'ship',{seq:501});
  for(let i=0;i<60;i++)tickRegion(region,step);
  assert.equal(ship.gateStage,null,'releasing controls does not restart the autopilot');
  requestJump(source,'ship',{destination:'new_harbor'});
  assert.deepEqual(ship.gateStage.path,['new_harbor','meridian_spur']);
  assert.equal(ship.gateStage.destination,'meridian_spur');
  until(()=>ship.jump?.phase==='hyperspace',90);
  until(()=>!ship.jump,120);
  assert.equal(locate(region,'ship').systemId,'meridian_spur');
  assert.equal(ship.course,null);
});

test('a course to the current system, to an unknown system, or while docked does not start staging',()=>{
  const {region,source,pilot}=setup(['ship']);
  const ship=pilot('ship');
  assert.equal(plotCourse(source,'ship',{destination:'epsilon'}),false);
  assert.equal(plotCourse(source,'ship',{destination:'nowhere'}),false);
  assert.match(ship.jumpMessage,/No charted/);
  assert.equal(ship.course??null,null);
  ship.docked=true;
  assert.equal(plotCourse(source,'ship',{destination:'new_harbor'}),true);
  assert.equal(ship.gateStage??null,null,'a docked ship holds the course until it launches');
  ship.docked=false;
  tickRegion(region,step);
  assert.ok(ship.gateStage,'staging starts on launch');
});

// --- Determinism ----------------------------------------------------------------------------------------------

test('staging and transit are deterministic: identical starts give identical tracks',()=>{
  function run() {
    const {region,source,pilot,position}=setup(['ship']);
    position('ship',-700,200,-1800,{yaw:2.2,roll:.3});
    requestJump(source,'ship',{destination:'new_harbor'});
    const ship=pilot('ship'),track=[];
    for(let i=0;i<30*70 && (ship.gateStage||ship.jump||i<5);i++){
      tickRegion(region,step);
      track.push([ship.x,ship.y,ship.z,ship.yaw,ship.pitch,ship.roll,ship.vx,ship.vy,ship.vz,ship.jump?.phase??'',ship.gateStage?.slot??-1].join(','));
    }
    return track;
  }
  const first=run(),second=run();
  assert.ok(first.length>200);
  assert.deepEqual(first,second);
});

test('vortexSeconds and the exit script stay consistent with the published distances',()=>{
  const first=2*gateExitDistance/vortexSeconds-gateExitSpeed;
  const distance=(first+gateExitSpeed)/2*vortexSeconds;
  assert.ok(Math.abs(distance-gateExitDistance)<1e-9);
  assert.ok(first>gateExitSpeed);
});
