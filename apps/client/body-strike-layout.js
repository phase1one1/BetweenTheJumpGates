// Pure layout of the planet-strike debris field (apps/client/body-strike-view.js): no Babylon, so it runs in Node tests.
// A chunk is a belt rock (variant 0..variants-1) on a ray out of the remnant core. Its distance grows with the shell progress, its size
// follows a skewed distribution (many small pieces, few large), and the pieces are split into near and far buffers by camera distance.
import {CHUNKS,chunkDistance,chunkScale} from '../../packages/sim/shatter-layout.mjs';
export {CHUNKS,HOT_CHUNKS,VARIANTS,CORE_END,seeded,layoutChunks,chunkDistance,chunkScale} from '../../packages/sim/shatter-layout.mjs';
export const NEAR_FACTOR=20;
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
