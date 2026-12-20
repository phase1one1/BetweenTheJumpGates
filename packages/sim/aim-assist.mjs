// Sticky-reticle aim assist (owner-approved design 2026-11-27, retuned from play feedback the same day). Pure maths, no DOM and no Babylon.
//
// It only bends the player's STEERING input; shots still leave along the nose and the server never changes them. Two separate rules:
//   projectile weapons: assist ONLY while the reticle is inside the drawn lead marker. Since 2026-11-27 (owner) the marker is the
//     white reticle's 30 px ring, and the zone is that ring's angle (`markerZone`, from scene.js each frame), so what is drawn is
//     what assists on any screen size. `markerDeg` is only the fallback when no zone is passed.
//     Outside it there is no effect at all. Inside, a firm smooth pull settles the nose onto the lead point, with light friction.
//   beam weapons: assist ONLY while the reticle is over the target's hull or just beside it (half the drawn marker), with light
//     friction and a gentle pull toward its centre (owner 2026-12-03).
// It is off for another player (duel or not), guided missiles, self-aiming turret guns, with no target selected, and
// when the host turns it off.
const DEG=Math.PI/180;

// Tuned in docs/reviews/aim-assist-tuning.md. Change them there first.
export const AIM_ASSIST={
  markerDeg:1,                     // fallback zone radius in degrees (the sim's difficulty model): the 16.5 px ring at the reference 900 px, 0.88 rad view.
                                   // History: 1.25 (42 px marker), then 0.9 (30 px), then 1.0 (owner 2026-11-27). In flight the zone is markerZone.
  markerPx:16.5,                   // drawn lead marker radius in px (flight.css #leadPip is 33 px across, about the white reticle ring)
  leadFriction:.3,                 // projectile: largest turn-rate cut, at the lead point, fading to 0 at the marker edge
  // The stick units are small because the ships turn fast: 3 per radian settles the nose in about 0.4 s, and a gain of 8 or more
  // oscillates once the 100-200 ms between the stick and the snapshot it is read from is counted (measured in .tmp/settle.mjs, see the review).
  leadPullPerRad:3,leadPullMax:.35, // projectile: stick units per radian of error, and the most the pull may add
  leadEdgeFade:.2,                 // the pull ramps in over the outer 20% of the marker, so crossing the edge is not a tug
  chargedCenterBoost:.25,          // charged slugs get up to 25% more pull, tapering to zero by half the marker
  chargedBoostGainLimit:3.99,      // keep the extra boost below the gain where delayed corrections overshoot
  // Beams (owner 2026-12-03: lasers were hard to keep on target): a gentle pull, light friction and a zone a little wider than the hull.
  beamPullPerRad:1.2,beamPullMax:.12, // beam: pull toward the hull centre, a third of the lead pull's cap (was .05; the old pull was 30 per radian)
  beamDeadDeg:0,beamRampDeg:.25,   // beam pull ramps to full over this angle from the hull centre (no dead spot; was .15)
  beamFriction:.2,                 // beam: turn-rate cut at the hull centre, fading to 0 at the zone edge, so the nose lingers on target (was 0)
  beamZoneMargin:.5,               // beam zone: the hull's apparent radius plus this share of the drawn marker, so help starts as you sweep on
  deliberate:.5                    // a stick push this large (0..1) AGAINST the pull switches the pull off completely
};

/** The lead marker radius in radians. The client draws the marker at this angular size so the circle you see is the assist zone. */
export const markerRadius=(tuning=AIM_ASSIST)=>tuning.markerDeg*DEG;

/** True for a weapon the sticky reticle helps: a nose-fixed gun or beam. Missiles, point defence and turrets are excluded. */
export function assistWeapon(weapon){
  if(!weapon)return false;
  if(!['beam','projectile','charged_projectile','burst_projectile'].includes(weapon.primitive))return false;
  return !(weapon.pointDefense||weapon.trackingTurret||weapon.turret||weapon.autoAim);
}

/** True for a selected non-player contact: ships in `traffic` or `targets`. Another pilot (`pilots` group) never qualifies. */
export function assistTarget(group){return group==='traffic'||group==='targets';}

const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

/**
 * Angular error from the nose to a world point, as {angle, yaw, pitch, range}. `yaw` and `pitch` are the signed ship-frame errors in
 * radians (yaw already scaled by cos(pitch) so both are true angles), `angle` the angle between the nose and the point.
 */
export function aimError(pilot,from,point){
  const dx=point.x-from.x,dy=point.y-from.y,dz=point.z-from.z,flat=Math.hypot(dx,dz),length=Math.hypot(dx,dy,dz)||1;
  const yaw=wrap(Math.atan2(dx,dz)-pilot.yaw),pitch=Math.atan2(dy,flat)-pilot.pitch;
  const nose=[Math.sin(pilot.yaw)*Math.cos(pilot.pitch),Math.sin(pilot.pitch),Math.cos(pilot.yaw)*Math.cos(pilot.pitch)];
  const angle=Math.acos(Math.max(-1,Math.min(1,(nose[0]*dx+nose[1]*dy+nose[2]*dz)/length)));
  return {angle,yaw:yaw*Math.cos(pilot.pitch),pitch,range:length};
}

/**
 * Applies the assist to one steering input.
 *   enabled  host setting (state.aimAssist), false turns everything off
 *   group    contact group of the selected target ('traffic' | 'targets' | 'pilots' ...)
 *   weapon   the weapon whose aim point is used (see assistWeapon); a beam takes the beam rule, anything else the lead-marker rule
 *   radius   the target's hull radius in metres (the beam rule's "on target")
 *   pilot    {x,y,z,yaw,pitch,roll}; from is the muzzle (defaults to the pilot)
 *   aim      the world aim point: the lead point for projectiles, the target hull centre for beams
 * Returns {turn,look,engaged,weight}; turn and look are unchanged when not engaged.
 */
export function assistSteering({enabled=true,group,weapon,radius,markerZone,pilot,from=pilot,aim,turn,look,duel=false,tuning=AIM_ASSIST}){
  const off={turn,look,engaged:false,weight:0};
  if(!enabled||duel||!aim||!pilot||!assistTarget(group)||!assistWeapon(weapon))return off;
  const error=aimError(pilot,from,aim);
  if(error.range>(weapon.range??Infinity))return off; // only a target in weapon range
  const beam=weapon.primitive==='beam';
  // The zone: the drawn lead marker for projectiles, the hull's apparent size for beams. Nothing at all outside it.
  const marker=markerZone??markerRadius(tuning);
  const zone=beam?Math.atan(Math.max(0,radius??0)/(error.range||1))+(tuning.beamZoneMargin??0)*marker:marker;
  if(!(error.angle<zone))return off;
  const weight=1-error.angle/zone; // 1 at the centre, 0 at the edge
  const friction=beam?tuning.beamFriction:tuning.leadFriction,cut=1-friction*weight;
  let nextTurn=turn*cut,nextLook=look*cut;
  // Ship-frame error to stick axes, with the roll mixed in as the waypoint assist does (main.js).
  const roll=pilot.roll||0,c=Math.cos(roll),s=Math.sin(roll);
  const wantTurn=error.yaw*c-error.pitch*s,wantLook=error.pitch*c+error.yaw*s;
  let ramp,gain,cap;
  if(beam){ // gentle, ramping in from the hull centre
    ramp=Math.max(0,Math.min(1,(error.angle/DEG-tuning.beamDeadDeg)/tuning.beamRampDeg));gain=tuning.beamPullPerRad;cap=tuning.beamPullMax;
  }else{ // firm toward the lead point, fading in over the outer part of the marker
    ramp=Math.max(0,Math.min(1,(1-error.angle/zone)/tuning.leadEdgeFade));gain=tuning.leadPullPerRad;cap=tuning.leadPullMax;
    if(weapon.primitive==='charged_projectile'){
      const boost=(tuning.chargedCenterBoost??0)*Math.max(0,2*weight-1);
      gain=Math.min(gain*(1+boost),Math.max(gain,tuning.chargedBoostGainLimit??gain));
    }
  }
  let pullTurn=wantTurn*gain*ramp,pullLook=wantLook*gain*ramp;
  const size=Math.hypot(pullTurn,pullLook);
  if(size>cap){pullTurn*=cap/size;pullLook*=cap/size;}
  // A stick pushed against the pull is a deliberate turn away: the pull yields completely once that push reaches `deliberate`.
  const against=size>0?Math.max(0,-(turn*pullTurn+look*pullLook)/Math.hypot(pullTurn,pullLook)):0,gate=Math.max(0,1-against/tuning.deliberate);
  pullTurn*=gate;pullLook*=gate;
  nextTurn=Math.max(-1,Math.min(1,nextTurn+pullTurn));nextLook=Math.max(-1,Math.min(1,nextLook+pullLook));
  return {turn:nextTurn,look:nextLook,engaged:true,weight};
}
