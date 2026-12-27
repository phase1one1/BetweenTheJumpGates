import {capitalStageDistance,gateSlots,gateApproachDistance,gateStageRadius,gateStageSpeed,gateStageAngle,gateMouthScale,gateRailEnvelope,gateRailStretch} from './jump-timing.mjs';
import {shipSpeedScale} from './ship-speed.mjs';
import {hullBound} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {alignedGate,gatePoint,gateYawOf,intoGateFrame,outOfGateFrame} from './gate-frame.mjs';
import {approachVelocity,automaticHelm,helmForward,helmVelocity} from './automatic-helm.mjs';
import {gateAxis,precisionHelm,precisionPlan} from './gate-precision.mjs';

// Pure helm for gate staging. Shared by the room (authoritative) and the client
// prediction, like trade-rendezvous.mjs. It only produces ordinary stick input, so the
// ship's own thrust, turn and speed limits apply: this is an autopilot, not a pull.
const clamp=(value,low=-1,high=1)=>Math.max(low,Math.min(high,value));
// Share of the way the filtered goal direction moves toward the raw one each tick (about 0.15 s time constant at 30 Hz).
const goalSmoothing=.2;
// Within this range of the slot, traffic that is under way is waited for instead of being steered round.
const waitRange=350;
// Leave room for the established fine staging controller to settle and align at the slot.
const finalStagingRange=500;
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));

// Small craft fit the ordinary slots inside the lip. Large hulls stop with
// their full body outside the near rail plane, including while turning.
export function gateClearanceDistance(ship,distance=gateApproachDistance) {
  const reach=hullBound(shipBoxes(ship));
  return reach>85?Math.max(capitalStageDistance,59*gateRailStretch+reach+32):distance;
}

export function slotPosition(gate,slot,distance=gateApproachDistance) {
  const [x,y]=gateSlots[slot];
  return gatePoint(gate,x,y,-distance);
}

// The gate centre implied by a published stage (the client has the target and slot, not the world). A stage on a turned gate carries its yaw.
export function gateOfStage(stage) {
  const [x,y]=gateSlots[stage.slot],yaw=stage.gateYaw??0,facing={x:0,y:0,z:0,yaw},back=gatePoint(facing,x,y,-(stage.approachDistance??gateApproachDistance));
  const gate={x:stage.target.x-back.x,y:stage.target.y-back.y,z:stage.target.z-back.z};
  return yaw?{...gate,yaw}:gate;
}

const steerKeys=['thrust','strafe','lift','turn','look','roll'];
// A pilot who touches the stick takes the helm back. Small analogue noise does not count.
export function steeringInput(input={}) {
  return Boolean(input.brake) || steerKeys.some(key=>Math.abs(input[key] ?? 0)>.2);
}

// The near half of the rails is a ring between the mouth and the rail envelope. These two tests measure a straight run against it, because the
// envelope in crossesGateEnvelope reaches past the slot of a large hull: its own slot counted as a collision, and a ship in front of the gate
// flew behind it and round (owner report 2026-12-19, Vorchan).
const frontClearance=28;// under the 32 m that gateClearanceDistance leaves between a capital's bounding sphere and the rails
const railFace=gate=>gate.z-59*gateRailStretch;
function railGap(gate,x,y,z) {
  const r=Math.hypot(x-gate.x,y-gate.y);
  return Math.hypot(Math.max(46*gateMouthScale-r,r-gateRailEnvelope,0),Math.max(railFace(gate)-z,0));
}
function closestRailGap(from,to,gate) {
  let gap=Infinity;
  for(let i=0;i<=48;i++){const t=i/48;gap=Math.min(gap,railGap(gate,from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t,from.z+(to.z-from.z)*t));}
  return gap;
}
// The run to the slot stays in front of the gate and clear of the rails.
const clearInFront=(pilot,target,gate,hull)=>Math.max(pilot.z,target.z)<railFace(gate) && closestRailGap(pilot,target,gate)>=hull+frontClearance;
// A ship on the near side can pull forward to the point ahead of its slot when that never brings it closer to the rails than it already is.
function canPullForward(pilot,target,gate,hull) {
  if(pilot.z>gate.z)return false;
  const start=railGap(gate,pilot.x,pilot.y,pilot.z);
  if(pilot.z>=railFace(gate) && start<hull)return false;
  return closestRailGap(pilot,{x:target.x,y:target.y,z:gate.z-1000},gate)>=Math.min(hull+frontClearance,start*.9);
}
// Ships on or beyond the gate side of the staging plane swing out around the gate first.
function crossesGateEnvelope(pilot,target,gate) {
  const dx=pilot.x-gate.x,dy=pilot.y-gate.y;
  const hull=hullBound(shipBoxes(pilot)),half=59*gateRailStretch+hull+35,rad=gateRailEnvelope+hull+75;
  if(clearInFront(pilot,target,gate,hull))return false;
  // From inside the front half of the bore, a small ship can back straight out
  // without crossing a rail. The aperture widens toward this end of the gate.
  const bore=46*gateMouthScale-hull-40;
  if(pilot.z<=gate.z && target.z<pilot.z && Math.max(Math.hypot(dx,dy),Math.hypot(target.x-gate.x,target.y-gate.y))<bore)return false;
  const dz=target.z-pilot.z;
  const a=dz?clamp((gate.z-half-pilot.z)/dz,0,1):0,b=dz?clamp((gate.z+half-pilot.z)/dz,0,1):1;
  const lo=Math.min(a,b),hi=Math.max(a,b),sx=target.x-pilot.x,sy=target.y-pilot.y;
  // Only the part crossing the rail envelope must fit down the open bore.
  if(pilot.z<=gate.z-half&&Math.max(Math.hypot(dx+lo*sx,dy+lo*sy),Math.hypot(dx+hi*sx,dy+hi*sy))<bore)return false;
  const t=clamp(-(dx*sx+dy*sy)/(sx*sx+sy*sy||1),lo,hi);
  return Math.max(pilot.z,target.z)>=gate.z-half && Math.min(pilot.z,target.z)<=gate.z+half && Math.hypot(dx+t*sx,dy+t*sy)<rad;
}
// Everything from here to stagingHelm is written against the +z axis; the exported functions below move a turned gate's world into that
// aligned frame (and the answer back), so a gate with no yaw runs exactly the code it always did.
function alignedWaypoint(pilot,target,gate,stage) {
  if(stage) {
    if(!stage.gatePath || stage.gatePath.precision) {
      const dx=pilot.x-gate.x,dy=pilot.y-gate.y,r=Math.hypot(dx,dy);
      const intersects=crossesGateEnvelope(pilot,target,gate);
      // A side approach already outside the rails on the near side can
      // go straight to the front waypoint. Do not cross behind the gate.
      const beside=pilot.z<=gate.z&&r>=700;
      const forward=intersects&&canPullForward(pilot,target,gate,hullBound(shipBoxes(pilot)));
      stage.gatePath={x:r>1?dx/r:1,y:r>1?dy/r:0,phase:intersects?(forward?2:beside?1:0):3,z:Math.max(gate.z+650,pilot.z),direct:!intersects,...(forward&&{forward})};
    }
    const path=stage.gatePath;
    if(path) {
      const x=gate.x+path.x*700,y=gate.y+path.y*700;
      let phase=path.phase;
      if((phase===3 || phase===2 && !path.forward) && pilot.z>target.z+100 && crossesGateEnvelope(pilot,target,gate))phase=0;
      if(phase===0 && Math.hypot(pilot.x-x,pilot.y-y,pilot.z-path.z)<100)phase=1;
      if(phase===1 && Math.hypot(pilot.x-x,pilot.y-y,pilot.z-(gate.z-1000))<100)phase=2;
      if(phase===2 && Math.hypot(pilot.x-target.x,pilot.y-target.y,pilot.z-(gate.z-1000))<100 && Math.hypot(pilot.vx||0,pilot.vy||0,pilot.vz||0)<40)phase=3;
      if(phase!==path.phase)stage.gatePath={...path,phase,direct:phase===0?false:path.direct};
      if(phase===0)return {x,y,z:path.z};
      if(phase===1)return {x,y,z:gate.z-1000};
      if(phase===2)return {x:target.x,y:target.y,z:gate.z-1000};
      return target;
    }
  }
  if(pilot.z<=target.z+60)return target;
  const dx=pilot.x-gate.x,dy=pilot.y-gate.y,lateral=Math.hypot(dx,dy);
  if(lateral>500)return target;
  const ux=lateral>1?dx/lateral:1,uy=lateral>1?dy/lateral:0;
  return {x:gate.x+ux*620,y:gate.y+uy*620,z:target.z-260};
}

// Obstacle avoidance. `obstacles` are keep-out spheres [x,y,z,r] whose radius already includes the ship's own
// hull and a safety margin (gate-avoidance.mjs builds them on the room and publishes them with the stage so
// the client predicts the identical helm). Stateless: the straight line to the goal either clears every sphere
// or the goal becomes a tangent point on the first sphere in the way. Where the line passes dead centre the
// detour side is fixed (world +x, else up), so the choice never flips while the ship swings around.
export function avoidanceGoal(pilot,goal,obstacles) {
  if(!obstacles?.length)return goal;
  const dx=goal.x-pilot.x,dy=goal.y-pilot.y,dz=goal.z-pilot.z,length=Math.hypot(dx,dy,dz);
  if(length<1)return goal;
  const d=[dx/length,dy/length,dz/length];
  let pick=null,hold=null;
  for(const [cx,cy,cz,radius,moving,underway] of obstacles) {
    const rx=cx-pilot.x,ry=cy-pilot.y,rz=cz-pilot.z,distance=Math.hypot(rx,ry,rz);
    if(Math.hypot(goal.x-cx,goal.y-cy,goal.z-cz)<radius) {
      // A ship (5th element) is sitting on the goal: stand off at its edge until it moves on. Static
      // spheres around the goal cannot be avoided and are ignored, as before.
      if(moving && distance>=radius && (!hold || distance-radius<hold.gap))hold={cx,cy,cz,radius,distance,gap:distance-radius,underway:!!underway};
      if(!(moving && distance<radius))continue;
    }
    const along=rx*d[0]+ry*d[1]+rz*d[2];
    let key;
    if(distance<radius)key=-Infinity;
    else {
      if(along<=0 || along-radius>length)continue;
      const px=rx-along*d[0],py=ry-along*d[1],pz=rz-along*d[2];
      if(Math.hypot(px,py,pz)>=radius)continue;
      key=along-radius;
    }
    if(!pick || key<pick.key)pick={key,rx,ry,rz,distance,along,radius,moving,underway:!!underway};
  }
  if(!pick && hold) {
    const k=(hold.radius+10)/hold.distance;
    return {x:hold.cx+(pilot.x-hold.cx)*k,y:hold.cy+(pilot.y-hold.cy)*k,z:hold.cz+(pilot.z-hold.cz)*k,avoiding:true,gap:hold.gap,hold:true,underway:!!hold.underway};
  }
  if(!pick)return goal;
  const {rx,ry,rz,distance,along,radius,moving,underway}=pick;
  const toward=distance?[rx/distance,ry/distance,rz/distance]:d.map(v=>-v);
  // Side: where the line already passes the centre, else a fixed axis.
  let side=[along*d[0]-rx,along*d[1]-ry,along*d[2]-rz];
  if(Math.hypot(...side)<1) {
    const reference=Math.abs(d[0])<.9?[1,0,0]:[0,1,0],dotted=reference[0]*d[0]+reference[1]*d[1]+reference[2]*d[2];
    side=reference.map((v,i)=>v-dotted*d[i]);
  }
  const lean=side[0]*toward[0]+side[1]*toward[1]+side[2]*toward[2];
  side=side.map((v,i)=>v-lean*toward[i]);
  const sideNorm=Math.hypot(...side)||1;
  side=side.map(v=>v/sideNorm);
  // A fixed obstacle can be followed tangentially right at the margin.
  // Pointing inward there would keep the helm riding the inside of the sphere.
  const angle=moving?Math.min(1.35,Math.asin(Math.min(.95,radius/distance))+.12):
    Math.asin(Math.min(1,radius/distance))+Math.min(.12,45/radius);
  const reach=Math.max(220,distance);
  const slide=[toward[0]*Math.cos(angle)+side[0]*Math.sin(angle),toward[1]*Math.cos(angle)+side[1]*Math.sin(angle),toward[2]*Math.cos(angle)+side[2]*Math.sin(angle)];
  let direction=slide;
  if(distance<radius) {
    // Inside the margin the ship leaves the sphere, leaning toward the goal. Deep inside this is the plain way out;
    // right at the edge it is the tangent direction itself, blended over 40 m of depth. An abrupt turn-back-out goal
    // at the edge made the helm swing left and right as the ship grazed the surface (the gate-approach jerk).
    const mix=Math.min(1,(radius-distance)/40),tangent=d.map((v,i)=>v-(d[0]*toward[0]+d[1]*toward[1]+d[2]*toward[2])*toward[i]);
    const out=toward.map((v,i)=>-v+tangent[i]*.5),norm=Math.hypot(...out)||1;
    direction=slide.map((v,i)=>v*(1-mix)+out[i]/norm*mix);
    const blendNorm=Math.hypot(...direction)||1;
    direction=direction.map(v=>v/blendNorm);
    return {x:pilot.x+direction[0]*220,y:pilot.y+direction[1]*220,z:pilot.z+direction[2]*220,avoiding:true,gap:distance-radius,underway};
  }
  return {x:pilot.x+direction[0]*reach,y:pilot.y+direction[1]*reach,z:pilot.z+direction[2]*reach,avoiding:true,gap:distance-radius,underway};
}

// `gate` (or any {yaw}) says which way the gate axis points; the ship should face along it.
export function stagingError(pilot,target,gate) {
  const dist=Math.hypot(target.x-pilot.x,target.y-pilot.y,target.z-pilot.z);
  return {dist,yaw:wrap(gateYawOf(gate)-pilot.yaw),pitch:wrap(0-pilot.pitch)};
}

export function isStaged(pilot,target,gate) {
  const e=stagingError(pilot,target,gate);
  return e.dist<=gateStageRadius && (pilot.speed ?? Math.hypot(pilot.vx,pilot.vy,pilot.vz))<=gateStageSpeed &&
    Math.abs(e.yaw)<=gateStageAngle && Math.abs(e.pitch)<=gateStageAngle;
}

const stopForTraffic=(pilot,facing=gateAxis)=>automaticHelm(pilot,{velocity:{x:0,y:0,z:0},facing,brake:true,assisted:true});

function alignedPlan(pilot,target,gate,stage) {
  // Forecast distant traffic for cruise planning; only nearby ship spheres cause a steering detour.
  const steeringObstacles=stage?.obstacles?.filter(([x,y,z,r,ship])=>!ship || Math.hypot(x-pilot.x,y-pilot.y,z-pilot.z)<900+r);
  const precision=gate && stage && !stage.detour && precisionPlan(pilot,target,gate,stage.gatePath);
  if(precision && avoidanceGoal(pilot,precision.goal,steeringObstacles)===precision.goal) {
    if(!stage.gatePath?.precision || stage.gatePath.braking!==precision.brake)
      stage.gatePath={precision:true,braking:precision.brake};
    return {way:precision.goal,precision};
  }
  // The broad approach takes over around obstructions. Let the same short
  // route become eligible again if a crossing ship clears it.
  let way=gate?alignedWaypoint(pilot,target,gate,stage):target;
  if(precision && !stage.gatePath.precisionRetry)stage.gatePath={...stage.gatePath,precisionRetry:true};
  if(stage?.detour)way=stage.detour;
  return {way,steeringObstacles};
}

// `avoid` is the published stage: {obstacles, detour}. A detour is a back-off point the room sets after the
// ship has sat in contact with geometry; the helm flies there first, then re-plans.
function alignedHelm(pilot,target,gate,avoid) {
  if(avoid)delete avoid.waiting;
  const wait=facing=>{if(avoid)avoid.waiting=true;return stopForTraffic(pilot,facing);};// the route strip says so (route-hud.mjs)
  const {way: waypoint,precision,steeringObstacles}=alignedPlan(pilot,target,gate,avoid);
  const toSlot=waypoint===target;
  const way=precision?waypoint:avoidanceGoal(pilot,waypoint,steeringObstacles);
  const slotBlocked=avoid?.obstacles?.some(([x,y,z,r,ship])=>ship && Math.hypot(target.x-x,target.y-y,target.z-z)<r);
  // Each moving ship publishes its present sphere followed by two forecasts.
  // A forecast inside the margin calls for waiting; only a present intrusion
  // calls for an immediate escape, which may otherwise chase a future position.
  const intruding=avoid?.obstacles?.some(([x,y,z,r,ship])=>ship && Math.hypot(pilot.x-x,pilot.y-y,pilot.z-z)<r);
  let currentIntrusion=false;
  let crossing=false;
  for(let i=0;i<(avoid?.obstacles?.length??0);i++) {
    const [x,y,z,r,ship,moving]=avoid.obstacles[i];
    if(ship && Math.hypot(pilot.x-x,pilot.y-y,pilot.z-z)<r)currentIntrusion=true;
    if(ship && moving) {
      const future=avoid.obstacles[i+2];
      if(future) {
        // The last published sphere is 1.5 s ahead; double its displacement
        // for a 3 s fast-crossing forecast (300 m means 100 m/s).
        const dx=2*(future[0]-x),dy=2*(future[1]-y),dz=2*(future[2]-z);
        const length=dx*dx+dy*dy+dz*dz;
        const time=length?clamp(((target.x-x)*dx+(target.y-y)*dy+(target.z-z)*dz)/length,0,1):0;
        if(time>0 && Math.hypot(dx,dy)>Math.abs(dz)*1.5 && Math.hypot(dx,dy)>300 && Math.hypot(target.x-x-time*dx,target.y-y-time*dy,target.z-z-time*dz)<r+25)crossing=true;
      }
      i+=2;
    }
  }
  if(avoid && (!toSlot || !slotBlocked || intruding))delete avoid.gateHold;
  if(avoid && toSlot && way.hold && !way.underway) {
    const speed=Math.hypot(pilot.vx||0,pilot.vy||0,pilot.vz||0);
    const stopping=speed*speed/(2*Math.max(10,pilot.ratedAcceleration||60));
    if(way.gap<=stopping+60 && !intruding)avoid.gateHold=true;
  }
  if(avoid?.gateHold && slotBlocked && !intruding) {
    return wait();
  }
  // A crossing can enter the slot between the three sampled forecast spheres.
  // Hold early enough to stop short of that corridor, before it becomes an intrusion.
  const slotDistance=Math.hypot(target.x-pilot.x,target.y-pilot.y,target.z-pilot.z);
  if(toSlot && crossing && !currentIntrusion && slotDistance>140 && slotDistance<1200) {
    return wait();
  }
  // Near the slot, a ship under way is waited out, not dodged: the old
  // detour swung the ship wide and round on tangent goals for tens of seconds while the craft passed. The helm brakes
  // with its nose on the slot; if the craft closes inside its keep-out sphere the escape goal takes over as before.
  if(way.avoiding && way.underway && way.gap>-12 && Math.hypot(target.x-pilot.x,target.y-pilot.y,target.z-pilot.z)<waitRange) {
    // Close to the slot the direction to it is noise: square to the gate axis, as the final approach does.
    const gap=Math.hypot(target.x-pilot.x,target.y-pilot.y,target.z-pilot.z);
    return wait(gap<60?gateAxis:{x:target.x-pilot.x,y:target.y-pilot.y,z:target.z-pilot.z});
  }
  if(precision) {
    delete avoid.aim;
    return precisionHelm(pilot,precision);
  }
  let dx=way.x-pilot.x,dy=way.y-pilot.y,dz=way.z-pilot.z;
  const dist=Math.hypot(dx,dy,dz)||1e-9;
  const final=way===target;
  // Smooth the direction of the goal. The goal can change abruptly (a tangent point on one keep-out sphere, then the
  // stand-off point at a ship on the slot, then the slot itself) and the helm used to chase every change at full
  // stick, which looked like the ship jerking left and right. The filtered direction is kept on the stage (the room
  // publishes it, and the client predicts from a copy), so room and prediction stay in step. The last stretch into
  // the slot is not filtered, so the final alignment is exact.
  if(avoid) {
    const raw=[dx/dist,dy/dist,dz/dist],prev=avoid.aim;
    let smooth=raw;
    if(prev && !(final && dist<200)) {
      const mix=prev.map((v,i)=>v+(raw[i]-v)*goalSmoothing),length=Math.hypot(...mix);
      if(length>.05)smooth=mix.map(v=>v/length);
    }
    avoid.aim=smooth;
    [dx,dy,dz]=[smooth[0]*dist,smooth[1]*dist,smooth[2]*dist];
  }
  const accel=Math.max(10,pilot.ratedAcceleration || 60);
  // Close to a keep-out sphere the ship slows, so its momentum cannot carry it through the margin.
  const careful=way.avoiding?Math.max(45,(way.gap+160)*.35):Infinity;
  const fittedLimit=pilot.speedLimit || 200;
  const {x:vx,y:vy,z:vz}=helmVelocity(pilot);
  const speed=Math.hypot(vx,vy,vz);
  const {x:nx,y:ny,z:nz}=helmForward(pilot);
  const noseAlong=(nx*dx+ny*dy+nz*dz)/dist;
  const velocityAlong=speed>10?(vx*dx+vy*dy+vz*dz)/(speed*dist):1;
  const nearbyObstacle=avoid?.obstacles?.some(([x,y,z,r,ship])=>{
    const ox=x-pilot.x,oy=y-pilot.y,oz=z-pilot.z;
    if(!ship)return Math.hypot(ox,oy,oz)-r<450;
    const along=(ox*dx+oy*dy+oz*dz)/dist;
    return along>-r && along<dist+r && Math.hypot(ox-along*dx/dist,oy-along*dy/dist,oz-along*dz/dist)<r+200;
  });
  const shortCruise=!!avoid && final && !way.avoiding && !nearbyObstacle && dist>finalStagingRange && dz/dist>.98 && noseAlong>.98 && velocityAlong>.98;
  const clearLeg=shortCruise || (final && !way.avoiding && dist>2500);
  const cruise=Math.min(clearLeg?fittedLimit:Math.min(fittedLimit*.8,300*shipSpeedScale),careful);
  const settlingSpeed=Math.min(fittedLimit*.8,300*shipSpeedScale,Math.sqrt(2*accel*.4*(finalStagingRange-2)),finalStagingRange*1.2);
  const envelope=shortCruise?Math.sqrt(settlingSpeed**2+2*accel*.8*(dist-finalStagingRange)):Math.sqrt(2*accel*.4*Math.max(0,dist-(final?2:0)));
  let wanted=final?Math.min(cruise,envelope,dist*1.2):Math.min(cruise,envelope);
  if(avoid?.gatePath?.phase===2 && !way.avoiding)wanted=Math.min(wanted,dist*.5);
  if(final && avoid?.gatePath && !avoid.gatePath.direct)wanted=Math.min(wanted,Math.sqrt(2*accel*.25*Math.max(0,dist-10)),dist*.7);
  // Turn-radius limit. A ship whose nose is theta off the goal reaches it only along a circle of radius dist/(2 sin theta),
  // and it flies that circle at speed/turnRate. Above the speed that fits, it swings past the goal and circles it
  // (the owner's looping gate approach: 300 m/s, turn rate under 1 rad/s, 250 m out, nose off the goal). So the goal
  // speed is also capped by turnRate*dist/(2 sin theta), which is no limit at all once the nose is on the goal.
  {
    const cosTheta=clamp((nx*dx+ny*dy+nz*dz)/dist,-1,1),theta=Math.acos(cosTheta);
    const sinTheta=theta<Math.PI/2?Math.sin(theta):1;
    const turnRate=Math.min(pilot.yawLimit || .8,pilot.pitchLimit || .72);
    if(sinTheta>.05)wanted=Math.min(wanted,Math.max(12,turnRate*dist/(2*sinTheta)));
  }
  const goal={x:pilot.x+dx,y:pilot.y+dy,z:pilot.z+dz};
  const velocity=approachVelocity(pilot,goal,{cruise:wanted});
  const error=Math.hypot(velocity.x-vx,velocity.y-vy,velocity.z-vz);
  const closing=(vx*dx+vy*dy+vz*dz)/dist;
  // During a bypass, cap drift on the whole velocity vector. Near the slot
  // the jets cancel sideways motion while the nose squares to the gate.
  const bypass=avoid?.gatePath && !avoid.gatePath.direct && (!final || dist>=160);
  const brake=(bypass?speed:closing)>wanted*1.03+1.5;
  const facing=final && dist<110 && error<18?gateAxis:{x:dx,y:dy,z:dz};
  return automaticHelm(pilot,{velocity,facing,brake,assisted:true,gain:2.8});
}

export function stagingWaypoint(pilot,target,gate,stage) {
  return withGateFrame(pilot,target,gate,stage,(p,t,g,s)=>outOfGateFrame(gate,alignedPlan(p,t,g,s).way));
}

// The helm's answer is stick input, which does not depend on the frame; its inputs do. State kept on the stage (gatePath, aim, gateHold)
// stays in the aligned frame on both room and client, which always see the same gate.
function withGateFrame(pilot,target,gate,stage,plan) {
  if(!gateYawOf(gate))return plan(pilot,target,gate,stage);
  const local=stage&&{...stage,obstacles:stage.obstacles?.map(o=>{const p=intoGateFrame(gate,{x:o[0],y:o[1],z:o[2]});return [p.x,p.y,p.z,...o.slice(3)];}),
    detour:stage.detour&&intoGateFrame(gate,stage.detour)};
  const out=plan(intoGateFrame(gate,pilot),intoGateFrame(gate,target),alignedGate(gate),local);
  if(stage)for(const key of ['gatePath','aim','gateHold','waiting']){if(local[key]===undefined)delete stage[key];else stage[key]=local[key];}
  return out;
}

export function stagingHelm(pilot,target,gate,stage) {
  return withGateFrame(pilot,target,gate,stage,alignedHelm);
}
