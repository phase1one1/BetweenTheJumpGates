import {predictContacts,collisionAlert,contactSide,warningWindow,harmful,unavoidable,RED_SECONDS,LOOK_AHEAD} from '../../packages/sim/collision-warning.mjs';

// Collision warning, the model (no DOM): every 0.1 s it asks the sim's predictor (packages/sim/collision-warning.mjs, the collision
// step's own hit boxes) whether the pilot's ship will touch something harmful soon enough that acting now matters, and turns the answer
// into a steady display: amber, red in the last 1.5 s, hysteresis so it never flickers, one tone when it first shows and one when it
// turns red. collision-warning-view.js draws it. Everything it reads is in the snapshot the client already holds (sites, ships, belt
// clock, mining fractures); the ships carry no velocity there, so it is worked out from their last two positions.

export const TICKS_PER_SECOND=30;
export const REFRESH=.1;           // seconds between predictions
export const SIDE_REFRESH=.5;
export const HOLD=.7;              // seconds a warning stays up after the sim stops asking for it
export const QUIET=2;              // seconds with no warning before a new one may sound its tone again
export const SLOW_CLOSING=40;      // m/s: below this a bump into a wreck is "too close", not a crash
const STILL=5;                     // m/s: below this the pilot has nothing left to brake, the other ship is the one that moves
const STILL_SHARE=.2;              // and so it is while less than this share of the closing speed is his own: a ship from behind or from the side
const EXIT_RED=2;                  // seconds: red turns amber again only above this
const EXIT_STRETCH=1.3;            // a showing warning survives to 1.3x its entry window

const airborne=pilot=>!!pilot && !pilot.docked && !pilot.jump && !pilot.trainingRecoverySeconds && !pilot.destroyed && pilot.hull!==0;
const finiteOr=(value,fallback)=>Number.isFinite(value) ? value : fallback;

// Ships in the snapshot (traffic, targets, other pilots) have positions but no velocity. Keep each one's last position, tick and velocity.
// The model can ask twice about one snapshot (a late or slow server): the ship then keeps its last velocity, it has not stopped. A ship seen
// for the first time has no known velocity and is left out until the next snapshot, so a passing ship never reads as a parked one.
export function createVelocityTracker() {
  const last=new Map();
  return (state,rows)=>{
    const tick=state.tick,out=[],seen=new Set();
    for (const row of rows) {
      if (!row || !Number.isFinite(row.x)) continue;
      seen.add(row.id);
      let vx=row.vx,vy=row.vy,vz=row.vz;
      const before=last.get(row.id),elapsed=before ? (tick-before.tick)/TICKS_PER_SECOND : 0;
      if (!Number.isFinite(vx) && before && elapsed>0 && elapsed<=1) {
        vx=(row.x-before.x)/elapsed;vy=(row.y-before.y)/elapsed;vz=(row.z-before.z)/elapsed;
      }
      else if (!Number.isFinite(vx) && before && elapsed===0) ({vx,vy,vz}=before);
      if (!before || before.tick!==tick) last.set(row.id,{x:row.x,y:row.y,z:row.z,vx,vy,vz,tick});
      if (!Number.isFinite(vx) && !row.disabled) continue;
      out.push({...row,vx:finiteOr(vx,0),vy:finiteOr(vy,0),vz:finiteOr(vz,0)});
    }
    for (const id of last.keys()) if (!seen.has(id)) last.delete(id); // a ship that left the snapshot is forgotten
    return out;
  };
}

// The sim's predictor reads a world; the snapshot is one with a few fields under other names.
export function viewOf(state) {
  return {...state,profile:state.systemProfile,gate:state.sites?.find(site=>site.kind==='gate'),mining:{...state.mining},
    traffic:state.traffic??[],targets:state.targets??[],sites:state.sites??[]};
}

// What the line says. The wreck wording is for a slow approach to a disabled ship, where a gentle bump is the harm.
// `alongside`: the ship the pilot has to stay with (its tow, or the hull it hides under). Braking there loses it, so the hint says to steer.
export function warningText(hit,{brakeKey='B',alongside=false,still=false}={}) {
  if (alongside) return {line:'TOO CLOSE · '+hit.name+' · '+hit.side,hint:'Steer away · keep your speed'};
  if (hit.disabled && hit.closing<SLOW_CLOSING) return {line:'TOO CLOSE · '+Math.max(0,Math.round(hit.gap))+' m',hint:'Brake · '+brakeKey};
  return {line:'COLLISION · '+hit.seconds.toFixed(1)+' s · '+hit.side,hint:still?hit.name+' is moving at you · fly clear':'Brake · '+brakeKey};
}

const staysWith=(state,pilot,id)=>state.missionSystem?.active?.detection?.cover?.entityId===id || !!state.traffic?.some(ship=>ship.id===id && ship.towedBy===pilot.id);

export function createCollisionWarning({brakeKey='B',tone=()=>{}}={}) {
  const velocities=createVelocityTracker();
  let shown=null,lastAsked=-Infinity,lastSeen=-Infinity,lastTone=-Infinity,hidden={visible:false},display=hidden,sideFor=null;
  return function update(state,pilot,at) {
    if (!state || !airborne(pilot)) {
      shown=null;display=hidden;
      return display;
    }
    if (at-lastAsked<REFRESH) return display;
    lastAsked=at;
    const ships=velocities(state,[...(state.targets??[]),...(state.traffic??[]),...(state.pilots??[]).filter(p=>p.id!==pilot.id)]);
    const window=warningWindow(pilot);
    const horizon=Math.min(LOOK_AHEAD,window*EXIT_STRETCH+.5);
    const contacts=predictContacts(viewOf(state),pilot,ships,{horizon});
    // A warning that is already up is kept for the same body a little past its entry window, so it cannot flicker at the edge.
    const beside=hit=>staysWith(state,pilot,hit.id);
    const keep=shown && contacts.find(hit=>hit.id===shown.id && harmful(hit) && (beside(hit)?unavoidable(pilot,hit,EXIT_STRETCH):hit.seconds<=window*EXIT_STRETCH+.5));
    const hit=collisionAlert(pilot,contacts,{window,beside}) ?? keep ?? null;
    if (!hit) {
      if (shown && at-lastSeen>HOLD) {shown=null;display=hidden;}
      return display;
    }
    lastSeen=at;
    const wasRed=shown?.red;
    // Red from the last 1.5 s; it falls back to amber only above 2 s.
    const red=hit.seconds<=RED_SECONDS || (!!wasRed && hit.seconds<=EXIT_RED);
    // The side costs a sweep per hull box, so it is worked out for the shown body only, twice a second.
    if (!sideFor || sideFor.id!==hit.id || at-sideFor.at>SIDE_REFRESH) sideFor={id:hit.id,at,side:contactSide(pilot,hit,{horizon})};
    hit.side=sideFor.side;
    // One tone when a warning first shows (the red one if it starts red), one more when it turns red; none for a flicker.
    if (!shown) {if (at-lastTone>=QUIET) {tone(red?'red':'first');lastTone=at;}}
    else if (red && !wasRed) {tone('red');lastTone=at;}
    shown={id:hit.id,red};
    const alongside=staysWith(state,pilot,hit.id),still=Math.hypot(pilot.vx??0,pilot.vy??0,pilot.vz??0)<STILL||hit.own<STILL_SHARE*hit.closing,{line,hint}=warningText(hit,{brakeKey,alongside,still});
    // The screen reader hears one message per warning and one when it turns red, never the counting seconds.
    const spoken=(red?'Collision imminent. ':'Collision warning. ')+hit.name+' '+(hit.disabled && hit.closing<SLOW_CLOSING?'too close.':hit.side+'.')+(alongside?' Steer away.':still?' Fly clear.':' Brake.');
    display={visible:true,level:red?'red':'amber',line,hint,name:hit.name,spoken,key:hit.id+'|'+(red?'red':'amber')};
    return display;
  };
}
