// The stars bend round an open jump point, through the starfield's cloak lens. One lens at a time: the mouth that looks largest.
// A cloaked ship's lens has the sky first, because it is a warning the pilot must see (cloak-view.js).

const clamp=value=>Math.max(0,Math.min(1,value));
const REACH=3,STRENGTH=.75; // lens radius in mouth radii; gentle

// mouths: {x,y,z,radius,open 0..1} in world space. view and projection are the camera's matrix elements (column-major, left-handed).
// Fills `out` with the lens in clip space and returns it, or returns null when no mouth is worth a lens.
export function vortexLens(mouths,view,projection,near,out={}){
  let best=0;
  for(const mouth of mouths){
    const {x,y,z,radius,open}=mouth;
    if(!(radius>0) || !(open>0))continue;
    const depth=view[2]*x+view[6]*y+view[10]*z+view[14];
    if(!(depth>Math.max(near,radius*.5)))continue;
    const sx=(view[0]*x+view[4]*y+view[8]*z+view[12])*projection[0]/depth,sy=(view[1]*x+view[5]*y+view[9]*z+view[13])*projection[5]/depth;
    const rx=radius*REACH*projection[0]/depth,ry=radius*REACH*projection[5]/depth;
    if(Math.abs(sx)>1+rx || Math.abs(sy)>1+ry)continue;
    // A mouth that fills the screen would swirl the whole sky: it lets go as the camera closes in.
    const strength=STRENGTH*clamp(open)*clamp((2.4-ry)/1.2),score=ry*strength;
    if(score>best && ry>.02){best=score;out.x=sx;out.y=sy;out.rx=rx;out.ry=ry;out.strength=strength;}
  }
  return best>0?out:null;
}

// Drives the lens each frame after the cloak view. `cloaked` true: the cloak owns the sky, leave it alone.
export function createVortexLens(stars){
  const lens={};let lit=false;
  return {
    frame({mouths,camera,seconds,off,cloaked}){
      if(cloaked){lit=false;return;}
      const found=!off && mouths.length && vortexLens(mouths,camera.getViewMatrix().m,camera.getProjectionMatrix().m,camera.minZ,lens);
      if(found){stars.setCloakLens(found.x,found.y,found.rx,found.ry,found.strength,seconds%80);lit=true;}
      else if(lit){stars.setCloakLens(0,0,1,1,0,0);lit=false;}
    },
  };
}
