// Pure fitting for the sun shadow maps (sun-shadows.js). Every map is a box in one light frame that depends only on
// the sun, so turning the camera or a ship never turns or rescales a texel. Boxes move in whole texels.
export const MAP_SIZE=2048;
// Half extents in metres. The first box belongs to the pilot's own hull, the others lie ahead of the camera.
export const RANGES=[46,230,1100,5400];
const FIRST_MAX=110,AHEAD=.88;

/** Orthonormal light frame: z runs with the sunlight. */
export function lightFrame({x,y,z}){
  const n=Math.hypot(x,y,z)||1,d=[x/n,y/n,z/n];
  const up=Math.abs(d[1])>.94?[1,0,0]:[0,1,0];
  const r=[up[1]*d[2]-up[2]*d[1],up[2]*d[0]-up[0]*d[2],up[0]*d[1]-up[1]*d[0]],m=Math.hypot(...r);
  const right=r.map(v=>v/m);
  return {right,up:[d[1]*right[2]-d[2]*right[1],d[2]*right[0]-d[0]*right[2],d[0]*right[1]-d[1]*right[0]],sun:d};
}
export const dot=(axis,p)=>axis[0]*p.x+axis[1]*p.y+axis[2]*p.z;

/** Place the maps for one view. `out` rows are {x,y,z,range,texel} in light space and are reused every frame. */
export function fitMaps(frame,eye,forward,subject,subjectRadius,out=RANGES.map(()=>({}))){
  for(let i=0;i<RANGES.length;i++){
    const own=i===0 && subject;
    // Whole-metre steps keep the first map steady while an attitude changes the hull's measured size.
    const range=own?Math.min(FIRST_MAX,Math.max(RANGES[0],Math.ceil(subjectRadius*1.35/8)*8)):RANGES[i];
    const ahead=own?0:range*AHEAD,p=own?subject:eye;
    const texel=2*range/MAP_SIZE,row=out[i];
    let x=dot(frame.right,p)+ahead*dot(frame.right,forward);
    let y=dot(frame.up,p)+ahead*dot(frame.up,forward);
    // The pilot's map travels with the hull, so its own shadows do not crawl in flight. The others are fixed in space.
    if(!own){x=Math.round(x/texel)*texel;y=Math.round(y/texel)*texel;}
    row.x=x;row.y=y;row.z=dot(frame.sun,p)+ahead*dot(frame.sun,forward);
    row.range=range;row.texel=texel;
  }
  return out;
}

/** Can a sphere (light space) darken anything inside a map, and is it large enough to show there? */
export const castsInto=(map,x,y,z,radius)=>radius>map.texel*1.3 &&
  Math.abs(x-map.x)<map.range+radius && Math.abs(y-map.y)<map.range+radius && z-radius<map.z+map.range;

/** A gate or vortex plane in a mesh's own space. Points with a positive result are beyond the mouth and cast nothing. */
export function localCut(plane,world,out){
  for(let c=0;c<4;c++)out[c]=plane[0]*world[c*4]+plane[1]*world[c*4+1]+plane[2]*world[c*4+2]+(c===3?plane[3]:0);
  return out;
}
