import {localContactPoint} from './compound-sweep.mjs';

// Release B hit model.
//
// Player-fired rounds use a fatter projectile (weapon.playerRadius) and, while
// a target's shield is up, collide with a shield bubble instead of the sparse
// hull boxes. NPC weapons and NPC-fired rounds keep the authored radius and
// hull-box tests, so the player gets the forgiveness and NPC accuracy is
// unchanged. The bubble is server-side and deterministic: the same swept
// segment test on both ends, no client input.

// Scale applied to the hull's per-axis extent. The review asked for 1.3-1.5x.
export const SHIELD_VOLUME_SCALE=1.4;

// The weapon as its firer experiences it: pilot-fired rounds get the player
// radius and the shield bubble; NPC rounds pass through untouched.
export function shotProfile(world,ownerId,weapon){
  if(!world.pilots.has(ownerId))return weapon;
  return {...weapon,radius:Math.max(weapon.radius,weapon.playerRadius ?? 0),shieldVolume:true};
}

const extents=new WeakMap();
// Half-extent of the hull along each local axis. Rotated boxes contribute their
// full diagonal, which only ever makes the volume slightly larger.
export function hullExtents(boxes){
  let cached=extents.get(boxes);
  if(!cached){
    cached=[0,0,0];
    for(const box of boxes){
      const rotated=Boolean(box.yaw || box.pitch || box.roll),diagonal=Math.hypot(box.hx,box.hy,box.hz);
      const half=[box.hx,box.hy,box.hz],center=[box.x,box.y,box.z];
      for(let i=0;i<3;i++)cached[i]=Math.max(cached[i],Math.abs(center[i])+(rotated?diagonal:half[i]));
    }
    extents.set(boxes,cached);
  }
  return cached;
}
export function shieldSemiAxes(boxes,scale=SHIELD_VOLUME_SCALE){
  return hullExtents(boxes).map(value=>value*scale);
}

// Only a living, powered shield forms a bubble. Static scenery, rocks and
// disabled hulls (shields offline) keep their precise hull boxes.
export function shieldBubbleActive(target){
  return !target.boxes && !target.oreRock && !target.disabled && target.shield>0 && Number.isFinite(target.x) &&
    !(target.partsRecover>0); // hits must reach the parts of a protected ship (capital-parts.mjs)
}

const angles=['yaw','pitch','roll'];
const wrapped=v=>Math.atan2(Math.sin(v),Math.cos(v));
// Entry fraction (0..1) of the segment from..to into the target's shield
// ellipsoid, inflated by the projectile radius. The target moves from b0 to b1
// over the same interval. Infinity when the segment never reaches the bubble.
export function shieldBubbleEntry(from,to,b0,b1,boxes,radius){
  const semi=shieldSemiAxes(boxes).map(value=>value+radius);
  const start=[from.x-b0.x,from.y-b0.y,from.z-b0.z],end=[to.x-b1.x,to.y-b1.y,to.z-b1.z];
  const reach=Math.max(...semi);
  const delta=end.map((v,i)=>v-start[i]);
  const lengthSq=delta[0]**2+delta[1]**2+delta[2]**2;
  const closest=lengthSq ? Math.max(0,Math.min(1,-(start[0]*delta[0]+start[1]*delta[1]+start[2]*delta[2])/lengthSq)) : 0;
  if(Math.hypot(...start.map((v,i)=>v+delta[i]*closest))>reach)return Infinity;
  const pose={x:0,y:0,z:0};
  for(const key of angles)pose[key]=(b0[key] ?? b1[key] ?? 0)+wrapped((b1[key] ?? 0)-(b0[key] ?? b1[key] ?? 0))/2;
  const scaled=point=>localContactPoint(pose,{x:point[0],y:point[1],z:point[2]}).map((v,i)=>v/semi[i]);
  const p=scaled(start),q=scaled(end);
  const d=q.map((v,i)=>v-p[i]);
  const c=p[0]**2+p[1]**2+p[2]**2-1;
  if(c<=0)return 0;
  const a=d[0]**2+d[1]**2+d[2]**2;
  if(!a)return Infinity;
  const b=p[0]*d[0]+p[1]*d[1]+p[2]*d[2];
  if(b>=0)return Infinity;
  const discriminant=b*b-a*c;
  if(discriminant<0)return Infinity;
  const t=c/(-b+Math.sqrt(discriminant));
  return t<=1 ? t : Infinity;
}
