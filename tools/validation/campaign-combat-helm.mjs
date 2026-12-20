import {launchFrame} from '../../packages/sim/flight-combat.mjs';
import {projectileLead} from '../../apps/client/projectile-lead.mjs';

const clamp=value=>Math.max(-1,Math.min(1,value));
const wrapped=value=>Math.atan2(Math.sin(value),Math.cos(value));
const stickForAxis=value=>Math.sign(value)*(.006+.714*(-.3+Math.sqrt(.09+2.8*Math.abs(clamp(value))))/1.4);
const initialized=new WeakMap();
export function resetCombatHelm(page){initialized.delete(page);}

// Read-only aiming calculations drive actual L and mouse movement. No game state,
// projectiles, hits or damage are injected. Feed-forward tracks angular motion
// just as a player would follow a moving lead marker. The precision is an
// automated upper bound, not evidence of novice human accuracy.
export async function pointCombatHelm(page,pilot,target,weapon,{lead=true,gain=4}={}){
 const muzzle=launchFrame(pilot,weapon.offset??[0,0,0]);
 const velocity=[target.vx??0,target.vy??0,target.vz??0];
 const aim=lead&&projectileLead(muzzle,pilot,target,velocity,weapon)||target;
 const dx=aim.x-muzzle.x,dy=aim.y-muzzle.y,dz=aim.z-muzzle.z,horizontal=Math.hypot(dx,dz);
 const yaw=Math.atan2(dx,dz),pitch=Math.atan2(dy,horizontal);
 const yawError=wrapped(yaw-pilot.yaw),pitchError=pitch-pilot.pitch;
 const rvx=velocity[0]-pilot.vx,rvy=velocity[1]-pilot.vy,rvz=velocity[2]-pilot.vz;
 const yawRate=(dz*rvx-dx*rvz)/Math.max(1,horizontal**2);
 const radial=(dx*rvx+dz*rvz)/Math.max(1,horizontal);
 const pitchRate=(horizontal*rvy-dy*radial)/Math.max(1,horizontal**2+dy**2);
 const roll=pilot.roll??0,c=Math.cos(roll),s=Math.sin(roll),cy=Math.cos(pilot.yaw),sy=Math.sin(pilot.yaw),cp=Math.cos(pilot.pitch),sp=Math.sin(pilot.pitch);
 const forward=[sy*cp,sp,cy*cp],right=[cy,0,-sy],up=[-sy*sp,cp,-cy*sp];
 const bodyRight=right.map((v,i)=>v*c-up[i]*s),bodyUp=up.map((v,i)=>v*c+right[i]*s);
 const length=Math.hypot(dx,dy,dz),direction=[dx/length,dy/length,dz/length];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
 const angular=cross(forward,direction),sine=Math.hypot(...angular),angle=Math.atan2(sine,dot(forward,direction));
 const correction=sine<1e-6&&dot(forward,direction)<0?bodyUp.map(v=>v*Math.PI):angular.map(v=>v*angle/Math.max(.00001,sine));
 const feed=cross(direction,[rvx/length,rvy/length,rvz/length]);
 const desired=correction.map((v,i)=>v*gain+feed[i]);
 const turn=clamp(dot(desired,bodyUp)/Math.max(.1,pilot.yawLimit??1));
 const look=clamp(-dot(desired,bodyRight)/Math.max(.1,pilot.pitchLimit??1));
 const box=await page.locator('#space').boundingBox();if(!box)throw Error('Flight canvas is not visible for combat helm');
 const center={x:box.x+box.width/2,y:box.y+box.height/2};
 // Initialize once. Intermediate recentering would inject opposite mouse motion
 // and repeatedly restart the game's real 220ms angular acceleration ramp.
 let pointer=initialized.get(page);
 if(!pointer){
  await page.mouse.move(center.x,center.y);await page.keyboard.press('l');
  await page.keyboard.press('ArrowLeft',{delay:1});pointer={x:center.x,y:center.y,rawX:0,rawY:0,lastAt:Date.now(),jitter:1};
 }
 // Match the shipped stick's idle decay when evidence writes or browser events
 // take longer than250ms. A tiny alternating physical movement keeps a steady
 // command alive; an unmoving cursor deliberately recenters in the real game.
 const fade=Math.max(0,Math.min(1,(500-(Date.now()-pointer.lastAt))/250));
 pointer.jitter*=-1;
 const rawX=stickForAxis(turn)+pointer.jitter*2/box.width,rawY=stickForAxis(look)+pointer.jitter*2/box.height;
 let x=pointer.x+(rawX-pointer.rawX*fade)*box.width/2,y=pointer.y+(rawY-pointer.rawY*fade)*box.height/2;
 if(x<box.x+5||x>box.x+box.width-5||y<box.y+5||y>box.y+box.height-5){
  await page.mouse.move(center.x,center.y);await page.keyboard.press('ArrowLeft',{delay:1});
  x=center.x+rawX*box.width/2;y=center.y+rawY*box.height/2;
 }
 await page.mouse.move(x,y);
 initialized.set(page,{x,y,rawX,rawY,lastAt:Date.now(),jitter:pointer.jitter});
 return {yawError,pitchError,angle,distance:Math.hypot(dx,dy,dz),turn,look,aim:{x:aim.x,y:aim.y,z:aim.z},yawRate,pitchRate,roll,yawLimit:pilot.yawLimit,pitchLimit:pilot.pitchLimit};
}
