// The camera of a held quiet view (a node's `quiet`, packages/sim/mission-beats.mjs): it swings round the pilot's own ship until the ship stands
// low in the picture with the watched place beyond it. Pure, so the framing is tested without a scene.
// `weight` 0 is the ordinary chase view, 1 the full view. The camera goes round the ship, never through it.
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z}),plus=(a,b,k)=>({x:a.x+b.x*k,y:a.y+b.y*k,z:a.z+b.z*k});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,unit=a=>{const n=Math.hypot(a.x,a.y,a.z)||1;return {x:a.x/n,y:a.y/n,z:a.z/n};};
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
function swing(from,to,w,side){
  const c=Math.max(-1,Math.min(1,dot(from,to)));
  // Straight behind: go round by the ship's side, so the way is always the same.
  if(c<-.98&&w>0&&w<1&&side){const by=unit(side);return w<.5?swing(from,by,w*2):swing(by,to,w*2-1);}
  const angle=Math.acos(c),s=Math.sin(angle);
  if(s<1e-4)return w<.5?from:to;
  return unit(plus({x:from.x*Math.sin((1-w)*angle)/s,y:from.y*Math.sin((1-w)*angle)/s,z:from.z*Math.sin((1-w)*angle)/s},to,Math.sin(w*angle)/s));
}
const BACK=1.7,HEIGHT=.36;// ship lengths behind and above, against the chase view's own distance

export function watchShot({ship,forward,up,focus,chase,weight}){
  const w=Math.max(0,Math.min(1,weight)),mix=(a,b)=>a+(b-a)*w,world={x:0,y:1,z:0};
  const back=mix(chase.back,chase.back*BACK),flat=unit(sub(focus,ship)),side=cross(up,forward);
  const heading=swing(unit(forward),flat,w,side),lift=unit({x:mix(up.x,0),y:mix(up.y,world.y),z:mix(up.z,0)});
  const eye=plus(plus(ship,heading,-back),lift,mix(chase.up,chase.back*BACK*HEIGHT));
  const ahead=unit(sub(plus(plus(ship,forward,chase.aimForward),up,chase.aimUp),plus(plus(ship,forward,-chase.back),up,chase.up)));
  return {eye,aim:plus(eye,swing(ahead,unit(sub(focus,eye)),w,side),Math.max(50,chase.back+chase.aimForward))};
}
