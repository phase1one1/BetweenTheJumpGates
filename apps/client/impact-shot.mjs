const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const point=([x,y,z])=>({x,y,z});
const clamp=t=>Math.max(0,Math.min(1,t));

// The snapshot outlives the lost ship, so the camera keeps the breakup in
// the same composition after the victim is gone from the target list.
export function impactShot(rows,ids,focus,{planet,aspect=16/9,fov=.88}={}){
  const row=rows?.find(r=>r.victim&&ids?.includes(r.victim));
  if(!row)return null;
  const target=point(row.to),source=point(row.from);
  const dx=source.x-target.x,dz=source.z-target.z,length=Math.hypot(dx,dz);
  const ux=length>1?dx/length:1,uz=length>1?dz/length:0;
  const r=Math.max(25,row.radius||100);
  const widthScale=Math.max(1,(16/9)/aspect)*Math.max(1,Math.tan(.44)/Math.tan(fov/2));
  if(row.ancient){
    // View across the beam with the planet receding behind the ship. The
    // source is high on the left and the planet has its own space to the right.
    const between=mix(target,source,.55),aim=planet?mix(between,planet,.11):between;
    let ox=-uz,oz=ux;
    if(planet){
      const px=target.x-planet.x,pz=target.z-planet.z,depth=Math.hypot(px,pz);
      if(depth>1){ox+=.74*px/depth;oz+=.74*pz/depth;}
    }
    const d=Math.max(r*5.5,Math.hypot(length,source.y-target.y)*1.5)*widthScale;
    const eyeScale=d/Math.hypot(ox,.12,oz);
    return {aim,eye:{x:aim.x+ox*eyeScale,y:aim.y+.12*eyeScale,z:aim.z+oz*eyeScale}};
  }
  if(row.kind==='internal'){
    // Nobody fired: stand off her beam with the planet behind her, a little above, and draw back as she comes apart.
    let ox=1,oz=0;
    if(planet){const px=target.x-planet.x,pz=target.z-planet.z,depth=Math.hypot(px,pz);if(depth>1){ox=px/depth;oz=pz/depth;}}
    const turn=.38,ex=ox*Math.cos(turn)-oz*Math.sin(turn),ez=ox*Math.sin(turn)+oz*Math.cos(turn);
    const d=r*(3.5+clamp((row.impactAge||0)/7)*1.5)*widthScale;
    return {aim:target,eye:{x:target.x+ex*d,y:target.y+d*.16,z:target.z+ez*d}};
  }
  // Cut from the launch to the interceptor. A pan across the battlefield
  // would spend most of a short flight looking at empty space.
  if(row.kind==='missile'&&row.cloud&&!row.impact&&row.progress<.42){
    const d=Math.max(6200,length*.76)*widthScale;
    const aim=mix(source,target,.17);
    return {aim,eye:{x:aim.x-(uz+ux*.32)*d,y:aim.y+d*.19,z:aim.z+(ux-uz*.32)*d}};
  }
  let aim=row.impact||!focus?target:focus;
  let d=r*(4.6+clamp((row.impactAge||0)/3)*1.6);
  if(row.kind==='missile'){
    d=Math.max(760,r*(9.8+clamp((row.impactAge||0)/5)*1.3));
    if(row.cloud&&!row.impact&&focus){
      const missile=mix(source,target,clamp(row.progress));
      const gap=Math.hypot(missile.x-focus.x,missile.y-focus.y,missile.z-focus.z);
      d=Math.max(d,gap*.9);
      aim=mix(focus,missile,.40);
    }
  }
  d*=widthScale;
  return {aim,eye:{x:aim.x-uz*d,y:aim.y+d*.28,z:aim.z+ux*d}};
}
