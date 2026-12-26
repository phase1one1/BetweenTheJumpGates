// The chase view under a ship that hides the pilot (packages/sim/mission-cover.mjs, a `cover` with `below`). The ordinary view looks a little
// down on the pilot's own ship, so a hull overhead is off the top of the picture. Here the camera drops back and looks up until the hull's far
// edge ahead sits just above the middle: its belly fills the top of the picture and the pilot's ship stays below. Only the picture moves. The
// reticle and every marker are projected through this camera, so aiming and steering stay the same.
const NEAR=1.15,FAR=2.4;// shares of `within` from the hull: the view is all the way down at NEAR, untouched at FAR
const BACK=1.3;// how much farther behind the ship the camera sits
const EDGE=.09;// where the far edge of the hull is drawn: this share of the picture's height above the middle
const OWN=.29;// and the pilot's own ship is never drawn lower than this share below the middle, clear of the instruments
const EASE=.75,FOLLOW=.35;// seconds: how the view comes and goes, and how it follows the edge as the pilot moves

const clamp=(v,low,high)=>Math.max(low,Math.min(high,v)),smooth=t=>t*t*(3-2*t);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
/** How far (0..1) the view belongs under the hull: `cover` is the mission view's detection.cover record. */
export function coverWeight(cover,below){
  if(!cover?.below||!below)return 0;
  return smooth(clamp((FAR-cover.distance/cover.within)/(FAR-NEAR),0,1));
}
/** The angle to look up from the ship's heading so the hull's edge ahead sits at EDGE. `at` and `ahead` are the pilot's place and heading in the hull's own frame. */
export function coverLook(cover,at,ahead,{back,up,fov}){
  const [hx,hz]=cover.half,flat=Math.hypot(ahead.x,ahead.z)||1,dx=ahead.x/flat,dz=ahead.z/flat;
  // Metres along the heading to where the footprint ends.
  const out=(p,d,half)=>Math.abs(d)<1e-6?Infinity:((d>0?half:-half)-p)/d,reach=Math.max(20,Math.min(out(at.x,dx,hx),out(at.z,dz,hz)));
  const pitch=Math.atan2(ahead.y,flat),edge=Math.atan2(cover.keel-at.y,reach)-pitch;
  const seen=Math.atan2(Math.hypot(reach,cover.keel-at.y)*Math.sin(edge)-up,Math.hypot(reach,cover.keel-at.y)*Math.cos(edge)+back);
  const angle=share=>Math.atan(2*share*Math.tan(fov/2));
  return Math.min(angle(OWN)-Math.atan2(up,back),seen-angle(EDGE));
}
export function createCoverCamera(){
  let share=0,look=0;
  return {
    reset(){share=0;},
    get weight(){return smooth(share);},
    // eye and aim (world points) are moved in place. shelter: {x,y,z, right, up, forward}, the hull's place and axes, or null once there is none.
    apply(eye,aim,{ship,forward,up,offsets,cover,shelter,fov,dt}){
      let wanted=0;
      if(cover&&shelter){
        const off={x:ship.x-shelter.x,y:ship.y-shelter.y,z:ship.z-shelter.z},local=v=>({x:dot(v,shelter.right),y:dot(v,shelter.up),z:dot(v,shelter.forward)});
        const at=local(off);wanted=coverWeight(cover,at.y<cover.keel);
        if(wanted){const goal=coverLook(cover,at,local(forward),{back:offsets.back*BACK,up:offsets.up,fov});look=share?look+(goal-look)*(1-Math.exp(-dt/FOLLOW)):goal;}
      }
      share+=clamp(wanted-share,-dt/EASE,dt/EASE);
      const w=smooth(share);if(!(w>0))return false;
      const rest=Math.atan2(offsets.aimUp-offsets.up,offsets.aimForward+offsets.back),angle=rest+(Math.max(rest,look)-rest)*w,back=offsets.back*(BACK-1)*w;
      const c=Math.cos(angle),s=Math.sin(angle),far=offsets.back+offsets.aimForward;
      for(const k of ['x','y','z']){eye[k]-=forward[k]*back;aim[k]=eye[k]+(forward[k]*c+up[k]*s)*far;}
      return true;
    }
  };
}
