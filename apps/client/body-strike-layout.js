// Pure layout of the planet-strike debris field (apps/client/body-strike-view.js): no Babylon, so it runs in Node tests.
// A chunk is a belt rock (variant 0..variants-1) on a ray out of the remnant core. Its distance grows with the shell progress, its size
// follows a skewed distribution (many small pieces, few large), and the pieces are split into near and far buffers by camera distance.
export const CHUNKS=300,HOT_CHUNKS=40,VARIANTS=3,NEAR_FACTOR=20,CORE_END=.21;// CORE_END: core radius at the end, in planet radii
export const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};

// {dx,dy,dz} unit direction, speed, shell (0.5..1), spin, size in metres, variant, hot.
export function layoutChunks(radius,{count=CHUNKS,hot=HOT_CHUNKS,variants=VARIANTS,seed=5150}={}){
  const rnd=seeded(seed),out=[];
  for(let i=0;i<count+hot;i++){
    const isHot=i>=count,u=rnd()*2-1,theta=rnd()*Math.PI*2,s=Math.sqrt(1-u*u);
    const size=isHot?radius*(.006+rnd()*.012):radius*(.005+.05*rnd()*rnd()*rnd());
    out.push({dx:s*Math.cos(theta),dy:u,dz:s*Math.sin(theta),speed:.5+rnd()*.5,shell:.5+rnd()*.5,spin:rnd()*6,size,variant:Math.floor(rnd()*variants)%variants,hot:isHot});
  }
  return out;
}
// Distance from the core centre, in metres, for shell progress `grown` (0..1, eased). Pieces start inside the core and end clear of it.
export function chunkDistance(chunk,grown,radius){
  if(chunk.hot)return radius*(CORE_END+.07+chunk.size/radius*1.5+.3*chunk.speed*grown);
  return radius*(.3+(.12+chunk.shell*.9)*chunk.speed*grown)+chunk.size;
}
export function chunkScale(chunk,grown){return chunk.size*(.6+.4*grown);}
// Which chunks are near: camera (relative to the field centre, in the same frame as the chunk offsets) within NEAR_FACTOR rock radii of the chunk, like the belt.
export function nearFlags(chunks,grown,radius,camera,out=new Uint8Array(chunks.length)){
  for(let i=0;i<chunks.length;i++){
    const chunk=chunks[i],d=chunkDistance(chunk,grown,radius);
    const x=chunk.dx*d-camera.x,y=chunk.dy*d-camera.y,z=chunk.dz*d-camera.z;
    const range=chunkScale(chunk,grown)*NEAR_FACTOR;out[i]=x*x+y*y+z*z<range*range?1:0;
  }
  return out;
}
// Re-partition only when the camera moved far enough or enough time passed (the field is huge; a frame to frame change is invisible).
export function needsRepartition(last,camera,now,{distance=150,seconds=.5}={}){
  if(!last)return true;
  return Math.hypot(camera.x-last.x,camera.y-last.y,camera.z-last.z)>distance||now-last.at>=seconds||now<last.at;
}
