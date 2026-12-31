import { latchedInput, stepPilotMotion } from '../../packages/sim/flight.mjs';
import {holdAtDebris} from '../../packages/sim/flight-collisions.mjs';
import {brokenField,solidBodies} from '../../packages/sim/broken-planet.mjs';
import {constrainSystemFlight} from '../../packages/sim/system-boundary.mjs';
import {gateOfStage,stagingHelm,steeringInput} from '../../packages/sim/gate-staging.mjs';
import {interceptHelm} from '../../packages/sim/route-intercept-helm.mjs';
import {applyBeamPull,applyWingFlight} from '../../packages/sim/hyperspace-pull.mjs';
import { idleManeuver, lateralMotion, turnMotion } from '../../packages/sim/maneuver-motion.mjs';
import {npcDriveLevel} from '../../packages/sim/drive-plume.mjs';
import {stopOverdriveForInput} from '../../packages/sim/overdrive.mjs';
import {coldDriftInput,secondWindInput,windBlocked} from '../../packages/sim/pilot-training-active.mjs';

const tickMs = 1000 / 30;
const idle = {thrust:0,strafe:0,lift:0,brake:false,turn:0,look:0,roll:0,power:''};
const idlePropulsion = [0,idleManeuver];
const angleDelta = (a,b) => Math.atan2(Math.sin(b-a),Math.cos(b-a));
const plume = pose => pose?.drivePlume ?? pose?.longitudinalThrust ?? 0;

export function flightFrameOf(snapshot) {
  const hyper=snapshot?.hyper;
  if(hyper?.combat?.active)return hyper.combat.worldId ?? 'combat:'+hyper.instance;
  if(hyper?.flown)return 'lane:'+hyper.instance;
  return 'system:'+snapshot?.systemId;
}

// Across vertical the same attitude can be reported with yaw and roll both
// shifted by half a turn. Interpolate the nearest equivalent Euler angles.
function attitudeDelta(a,b) {
  const yaw=angleDelta(a.yaw ?? 0,b.yaw ?? 0),roll=angleDelta(a.roll ?? 0,b.roll ?? 0);
  const pitch=angleDelta(a.pitch ?? 0,b.pitch ?? 0);
  const alternateYaw=angleDelta(0,yaw+Math.PI),alternateRoll=angleDelta(0,roll+Math.PI);
  const alternatePitch=angleDelta(a.pitch ?? 0,Math.PI-(b.pitch ?? 0));
  return Math.hypot(alternateYaw,alternateRoll,alternatePitch)<Math.hypot(yaw,roll,pitch)
    ? {yaw:alternateYaw,roll:alternateRoll,pitch:alternatePitch} : {yaw,roll,pitch};
}

// All times are in milliseconds on performance.now()'s monotonic clock.
export function createFlightMotion() {
  let localId, base, baseAt, baseSeq, baseInput, correction;
  let lastArrival, tickOrigin, spacing, lastTick, measuredRTT, lead, timeline;
  let inputs, frames;
  let flightFrame,laneBoost,systemId,debris;// debris: what the snapshot says of a broken planet, while there is one

  function reset() {
    localId=base=correction=lastArrival=tickOrigin=lastTick=flightFrame=laneBoost=undefined;
    baseInput=idle; baseSeq=-1; baseAt=0; spacing=2*tickMs; measuredRTT=[]; lead=tickMs; timeline=0;
    inputs=[]; frames=[];
  }
  reset();

  function prediction(now) {
    if (!base) return;
    const result={...base,roll:base.roll || 0,allocation:{...base.allocation},input:baseInput};
    if(base.combatFlight)result.jump=undefined;
    // A ship on a hyperspace lane (laneFlight) is flown like any other; only the autopilot's own flying is not predicted.
    if (base.docked || base.disabled || (base.jump && !base.laneFlight && !base.combatFlight) || base.trainingRecoverySeconds>0) return result;
    // Bound travel while the tab is suspended or the connection is lost.
    const end=Math.min(now,baseAt+300);
    let time=baseAt;
    // Gate staging: the room flies the ship with stagingHelm. Predict the same helm unless the pilot steers.
    // A copy: stagingHelm keeps its smoothed goal direction on the stage, and every frame replays from the snapshot.
    const stage=base.gateStage?.target ? {...base.gateStage} : undefined;
    const stageGate=stage && gateOfStage(stage);
    const wind=base.training?.technique?.slot==='secondWind'?base.training.technique:null;
    if(wind?.forcedOverdrive)result.secondWindOverdrive=true;
    let windEnded=false;
    function windInput(manual){
      if(!wind)return manual;
      const active=!windEnded&&time-baseAt<wind.remaining*1000;
      const shaped=secondWindInput(result,manual,active);
      if(!active||windBlocked(manual)){
        windEnded=true;
        result.training={...result.training,technique:null};
      }
      return shaped;
    }
    function advance(until) {
      while (time+0.001<until) {
        const step=Math.min(tickMs,until-time);
        const manual=result.input;
        if(wind){result.input=windInput(manual);stopOverdriveForInput(result,result.input);}
        if (stage && !steeringInput(manual)) result.input={...manual,drift:false,...stagingHelm(result,stage.target,stageGate,stage)};
        else if(base.interceptStage && !steeringInput(manual)) result.input={...manual,drift:false,...interceptHelm(result,base.interceptStage)};
        const technique=base.training?.technique;
        if(technique?.slot==='dogfightAssist'&&technique.helm&&!steeringInput(manual)&&time-baseAt<technique.remaining*1000)
          result.input={...manual,...technique.helm};
        if(technique?.slot==='coldDrift'&&time-baseAt<technique.remaining*1000){result.input=coldDriftInput(manual);result.overdrive=false;result.overdriveHold=0;}
        // A ship on a hyperspace lane is flown like in normal space; the beam adds its pull on top (the same call as the sim's stepLane).
        // A hop skip runs with the pilot's hands off.
        const pull=base.laneFlight && laneBoost?.pull;
        if (pull?.forced) result.input={...idle,drift:false};
        // Flying with a wingmate: the same carry as the sim's, toward where the wingmate will be, until the pilot steers.
        const mate=pull && !pull.forced && laneBoost.follow?.lead,late=(time-baseAt)/1000;
        if(mate && !steeringInput(manual))applyWingFlight(result,{...mate,x:mate.x+mate.vx*late,y:mate.y+mate.vy*late,z:mate.z+mate.vz*late},step/1000);
        else {
        const start=debris&&!laneBoost?{x:result.x,y:result.y,z:result.z,yaw:result.yaw,pitch:result.pitch,roll:result.roll}:null;
        stepPilotMotion(result,step/1000,laneBoost,systemId,debris?solidBodies(debris,localId):undefined);
        if(start)holdAtDebris(debris,result,start);
        if (pull) applyBeamPull(result,result.input,step/1000,{...pull,cruiseMult:pull.cruiseMult});
        }
        result.input=manual;
        if(!base.laneFlight && !base.combatFlight)constrainSystemFlight(result);
        time+=step;
      }
    }
    for (const sample of inputs) {
      if (sample.seq<=baseSeq || sample.applyAt>end) continue;
      advance(sample.applyAt);
      stopOverdriveForInput(result,windInput(sample.input));
      result.input=sample.input;
    }
    advance(end);
    if (correction) {
      const retain=Math.exp(-Math.max(0,now-correction.time)/54);
      for (const key of ['x','y','z','yaw','pitch','roll']) result[key]+=correction[key]*retain;
      // Velocity (and the speed readout) ease to the authoritative value too.
      for (const key of ['vx','vy','vz','speed']) if (correction[key]) result[key]+=correction[key]*retain;
    }
    if(!base.laneFlight && !base.combatFlight)constrainSystemFlight(result);
    return result;
  }

  function ingest(snapshot,id,now) {
    if (!id && !snapshot?.traffic?.length) { reset(); return; }
    id??='spectator'; // nobody is flying yet, but there are ships to watch (the pilot menu)
    const frame=flightFrameOf(snapshot);
    if (localId!==id || frame!==flightFrame || now-lastArrival>550) reset();
    localId=id;
    flightFrame=frame;
    systemId=snapshot.systemId; // whose bodies the prediction keeps out of
    const {bodyStrikes,bodyShattered,hyper,combatSpace}=snapshot,planet={systemId,bodyStrikes,bodyShattered,hyper,combatSpace};
    debris=(bodyStrikes||bodyShattered)&&brokenField(planet,id)?planet:null;
    const tick=snapshot.tick;
    if (Number.isFinite(tick) && lastTick!==undefined && tick<=lastTick) return;
    const prevLast=lastArrival;
    if (prevLast!==undefined && now>prevLast) spacing+=.1*(Math.min(350,now-prevLast)-spacing);
    lastArrival=now;
    // Smooth the offset to a server tick clock to absorb uneven packet arrival.
    // Older session hosts provide only the receipt time of their snapshots.
    let stamp=now;
    if (Number.isFinite(tick)) {
      // A snapshot can arrive late but never early, so the earliest arrival sets the clock at once. Otherwise one late
      // snapshot after a reset (a load hitch, a burst of queued messages) put every stamp seconds in the future for a minute,
      // and the timeline sat before every frame: remote ships stepped at the oldest snapshot. Later arrivals ease it up.
      const offset=now-tick*tickMs;
      if (tickOrigin===undefined) tickOrigin=offset;
      else if (offset<tickOrigin) {
        // Restamp the buffered frames on the corrected clock so they stay in order.
        for (const frame of frames) frame.time+=offset-tickOrigin;
        tickOrigin=offset;
      } else tickOrigin+=Math.min(3,(offset-tickOrigin)*.1);
      lastTick=tick;
      stamp=tickOrigin+tick*tickMs;
    }
    const entities=new Map();
    for (const kind of ['pilots','traffic','targets','shots']) {
      for (const entity of snapshot[kind] || []) entities.set(kind+':'+entity.id,entity);
    }
    frames.push({time:stamp,entities,shots:snapshot.shots || [],gateActivity:snapshot.gateActivity});
    if (frames.length>10) frames.shift();
    const authoritative=snapshot.pilots.find(p=>p.id===id);
    if (!authoritative) {base=undefined;correction=undefined;return;}
    const old=prediction(now);
    const ack=authoritative.ackSeq;
    const accepted=Number.isSafeInteger(ack) && inputs.find(sample=>sample.seq===ack);
    if (accepted && ack!==baseSeq) {
      measuredRTT.push(Math.max(0,now-accepted.time));
      if (measuredRTT.length>24) measuredRTT.shift();
      lead+=.15*(Math.min(160,...measuredRTT)-lead);
    }
    // Acknowledgement time includes server sample phase. The fastest recent
    // observation limits how far we replay unacknowledged local controls.
    baseAt=Math.min(now,stamp)-lead;
    const prior=Number.isSafeInteger(ack) ? accepted : inputs.findLast(sample=>sample.time<=baseAt);
    baseSeq=Number.isSafeInteger(ack) ? ack : prior?.seq ?? -1;
    if (prior) {
      // The acknowledged mode is already present in the authoritative state.
      const {flightAssist,...axes}=prior.input;
      baseInput=axes;
    }
    // The previous prediction can be on the far side of a thin wing or rail.
    // Once an impact arrives, display the server's corrected side immediately.
    const newContact = authoritative.lastCollision &&
      authoritative.lastCollision.tick !== base?.lastCollision?.tick;
    base=authoritative;
    laneBoost=snapshot.hyper;
    correction=undefined;
    const fresh=prediction(now);
    if (old && !newContact && old.docked===fresh.docked && Math.hypot(old.x-fresh.x,old.y-fresh.y,old.z-fresh.z)<30) {
      correction={time:now,x:old.x-fresh.x,y:old.y-fresh.y,z:old.z-fresh.z,
        ...attitudeDelta(fresh,old)};
      for (const key of ['vx','vy','vz','speed']) {
        const delta=old[key]-fresh[key];
        if (Number.isFinite(delta)) correction[key]=delta;
      }
    }
    inputs=inputs.filter(sample=>sample.seq>baseSeq || sample===prior);
  }

  // Velocity (m/s) of an entity between the snapshot before `frame` and `frame`; undefined for a jump, a respawn or a gap in the stream.
  function measuredVelocity(key,frame) {
    const index=frames.indexOf(frame),before=index>0 ? frames[index-1] : undefined;
    const a=before?.entities.get(key),b=frame.entities.get(key),interval=before && frame.time-before.time;
    if (!a || !b || !(interval>0 && interval<=350) || a.docked || a.disabled || b.disabled) return;
    const dt=interval/1000,v=[(b.x-a.x)/dt,(b.y-a.y)/dt,(b.z-a.z)/dt];
    if (!v.every(Number.isFinite) || Math.hypot(...v)>600) return; // a route rebase or respawn, not motion
    return v;
  }

  // Attitude rate (rad/s: yaw, pitch, roll) over the same interval; undefined where measuredVelocity is.
  function measuredTurnRate(key,frame) {
    if (!measuredVelocity(key,frame)) return;
    const before=frames[frames.indexOf(frame)-1],dt=(frame.time-before.time)/1000;
    const d=attitudeDelta(before.entities.get(key),frame.entities.get(key)),w=[d.yaw/dt,d.pitch/dt,d.roll/dt];
    return w.every(Number.isFinite) && Math.hypot(...w)<8 ? w : undefined;
  }

  function frame(now) {
    const delay=Math.max(100,Math.min(350,spacing*1.45));
    timeline=Math.max(timeline,now-delay);
    const nextIndex=frames.findIndex(f=>f.time>=timeline);
    const next=nextIndex<0 ? frames.at(-1) : frames[nextIndex];
    const previous=nextIndex>0 ? frames[nextIndex-1] : next;
    const mix=previous && next.time>previous.time ? (timeline-previous.time)/(next.time-previous.time) : 1;
    const gateFrame=mix<1 ? previous : next;
    const gateActivity=gateFrame?.gateActivity;
    const renderLagMs=Math.max(0,Math.min(350,now-timeline)),renderLag=renderLagMs/1000;
    // The pose on the interpolation timeline (100-350 ms behind now).
    function interpolated(key) {
      const b=next?.entities.get(key);
      const a=previous?.entities.get(key);
      if (!b || !a || a.docked!==b.docked) return mix<1 ? a : b;
      if (a===b) {
        // Keep remote ships moving briefly when a single snapshot is late.
        const dt=Math.max(0,Math.min(80,timeline-next.time))/1000;
        const held=timeline-next.time>200 && b.maneuver ? {...b,maneuver:idleManeuver} : b;
        if (!dt || b.docked) return held;
        // Traffic rows carry no velocity: use the movement between its last two snapshots, as for any ship that is not
        // moving fast between updates. Without it a late snapshot freezes the ship and then jumps it by the whole gap.
        const v=b.vx!==undefined ? [b.vx,b.vy,b.vz] : measuredVelocity(key,next);
        if (!v) return held;
        return {...held,x:b.x+v[0]*dt,y:b.y+v[1]*dt,z:b.z+v[2]*dt};
      }
      const delta=attitudeDelta(a,b);
      return {x:a.x+(b.x-a.x)*mix,y:a.y+(b.y-a.y)*mix,z:a.z+(b.z-a.z)*mix,
        yaw:(a.yaw ?? 0)+delta.yaw*mix,pitch:(a.pitch ?? 0)+delta.pitch*mix,
        roll:(a.roll || 0)+delta.roll*mix,docked:b.docked,
        longitudinalThrust:(a.longitudinalThrust ?? 0)+((b.longitudinalThrust ?? 0)-(a.longitudinalThrust ?? 0))*mix,
        drivePlume:plume(a)+(plume(b)-plume(a))*mix,
        maneuver:b.maneuver?.map((value,i)=>(a.maneuver?.[i] ?? 0)*(1-mix)+value*mix)};
    }
    // A measured rate at the timeline point: the previous segment's rate blends into the current one, so the projected pose
    // is continuous across snapshots (a stepped rate would step the drawn hull by the change times the lag).
    const blended=(key,measure)=>{
      const current=measure(key,next),before=previous!==next && measure(key,previous);
      return current && before ? current.map((value,i)=>before[i]*(1-mix)+value*mix) : current;
    };
    // Velocity (m/s) and attitude rate at the timeline point. Rows that carry a velocity (pilots) are interpolated.
    // Undefined (no projection) for a docked, disabled, jumping or reappearing ship, or a rebase.
    function presentMotion(key) {
      const b=next?.entities.get(key),a=previous?.entities.get(key);
      if (!(renderLag>0) || !a || !b || a.docked!==b.docked || b.docked || b.disabled || b.jump) return;
      const finite=row=>[row.vx,row.vy,row.vz].every(Number.isFinite);
      let v;
      if (finite(b)) v=a!==b && finite(a) ? [0,1,2].map(i=>[a.vx,a.vy,a.vz][i]*(1-mix)+[b.vx,b.vy,b.vz][i]*mix) : [b.vx,b.vy,b.vz];
      else if (b.vx===undefined) v=blended(key,measuredVelocity);
      if (!v || !v.every(Number.isFinite) || Math.hypot(...v)>600) return;
      return {v,w:blended(key,measuredTurnRate) ?? [0,0,0]};
    }
    return {
      local: prediction(now),
      // How far behind "now" the interpolation timeline runs. remote() already advances ships by it; shots are not advanced.
      renderLagMs,
      shots: (mix<1 ? previous : next)?.shots || [],
      gateActivity:gateActivity && {...gateActivity,elapsed:gateActivity.elapsed+Math.max(0,Math.min(120,timeline-gateFrame.time))/1000},
      npcPropulsion(kind,id,pose) {
        // Scripted traffic publishes poses. Use its measured movement in the
        // hull's frame because these routes have no pilot actuator inputs.
        if (!pose || pose.disabled || pose.hull===0) return idlePropulsion;
        const end=next;
        const start=nextIndex<0 ? frames.at(-2) : previous;
        const interval=end?.time-start?.time;
        if (!(interval>0 && interval<=350) || timeline-end.time>200) return idlePropulsion;
        const key=kind+':'+id;
        const a=start.entities.get(key), b=end.entities.get(key);
        if (!a || !b || a.disabled || b.disabled || b.hull===0) return idlePropulsion;
        const yaw=pose.yaw ?? 0, pitch=pose.pitch ?? 0;
        const dt=interval/1000;
        const vx=(b.x-a.x)/dt, vy=(b.y-a.y)/dt, vz=(b.z-a.z)/dt;
        if (Math.hypot(vx,vy,vz)>160) return idlePropulsion; // a route rebase or respawn
        const drive=npcDriveLevel(vx,vy,vz,yaw,pitch);
        const [side,lift]=lateralMotion(vx,vy,vz,yaw,pitch,pose.roll ?? 0);
        return [drive,[side/25,lift/25,...turnMotion(a,b,dt)]];
      },
      // One rule for every remote ship (pilots, traffic, raiders, targets): the pose interpolated on the timeline, then advanced
      // to the present by the render lag along its velocity at the same point of the timeline. The hull is drawn where the
      // server's hitbox is, so the aim solutions need no second step, and no ship is drawn on a timeline of its own. Shots stay
      // on the interpolation timeline.
      remote(kind,id) {
        const key=kind+':'+id;
        const pose=interpolated(key);
        const motion=pose && kind!=='shots' && presentMotion(key);
        if (!motion) return pose;
        const {v,w}=motion,t=renderLag;
        return {...pose,x:pose.x+v[0]*t,y:pose.y+v[1]*t,z:pose.z+v[2]*t,
          yaw:(pose.yaw ?? 0)+w[0]*t,pitch:(pose.pitch ?? 0)+w[1]*t,roll:(pose.roll || 0)+w[2]*t,present:true};
      },
    };
  }

  return {
    ingest,frame,reset,
    input(intent,now) {
      // The server plays a control tapped and released between two ticks for one
      // whole tick (latchedInput in packages/sim/flight.mjs). Hold the release
      // for the same duration so the prediction matches.
      const input={...idle,...intent},prev=inputs.at(-1);
      let applyAt=now;
      if (prev) {
        if (now-prev.time<tickMs && latchedInput(input,prev.input)!==input) applyAt=prev.time+tickMs;
        applyAt=Math.max(applyAt,prev.applyAt);
      }
      inputs.push({seq:intent.seq,time:now,applyAt,input});
      if (inputs.length>100) inputs.shift();
    },
  };
}
