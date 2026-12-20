import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';

// One unit of depth from the mouth to the throat. Only the sign of the
// depth scale changes between an arrival and a departure. The luminous
// wall always extends away from the part of the hull in normal space.
const tau=2*Math.PI;
const neck=.105;
const depth=r=>Math.max(0,(1-r)/(1-neck))**2;

function surface(){
  const data=new VertexData();
  data.positions=[];data.indices=[];data.uvs=[];data.colors=[];
  return data;
}

function vertex(data,row,col,stride,r,a,z,u,v,alpha){
  const i=data.positions.length/3;
  data.positions.push(r*Math.cos(a),r*Math.sin(a),z);
  data.uvs.push(u,v);
  data.colors.push(1,1,1,alpha);
  if(row && col)data.indices.push(i-stride-1,i-1,i,i-stride-1,i,i-stride);
}

function wall(){
  const data=surface(),rings=32,sides=80;
  for(let row=0;row<=rings;row++){
    const t=row/rings,r=neck+(1-neck)*t;
    for(let col=0;col<=sides;col++){
      const a=tau*col/sides;
      const fold=.018*Math.sin(3*a+5*t)+.009*Math.sin(7*a-12*t);
      // Wrap the existing photograph into the narrowing neck. Its feather
      // stays at the lip, while the far end fades into the dark core.
      const phase=a+.45*Math.log(r)+fold*3;
      vertex(data,row,col,sides+1,r*(1+fold),a,depth(r)*(1+fold),
        .5+.5*r*Math.cos(phase),.5+.5*r*Math.sin(phase),Math.min(1,t*4));
    }
  }
  return data;
}

// Tapered ribbons turn faster than the wall. Their pitch converts rotation
// into inward/outward motion. Reuse the flash gradient across each ribbon
// so the filament has a bright core and soft edges without a light source.
function wisps(){
  const data=surface(),steps=64,across=6;
  for(let i=0;i<14;i++){
    const rim=i>=8,seed=i*2.4;
    for(let row=0;row<=steps;row++){
      const t=row/steps,taper=Math.sin(Math.PI*t);
      const r=rim?.73+.24*t:.155+.72*t;
      const a=seed-2.05*Math.log(r)+.078*Math.sin(seed+9*t)-(rim?1.45*t:0);
      const pulse=.65+.35*Math.sin(17*t+seed);
      const width=(rim?.04:.016+.037*r)*taper*pulse;
      for(let col=0;col<=across;col++){
        const u=col/across,radius=r+(2*u-1)*width;
        const lift=.025*taper*(1+Math.sin(8*t+seed));
        vertex(data,row,col,across+1,radius,a,depth(radius)-lift,u,.42,taper*pulse);
      }
    }
  }
  return data;
}

// Share immutable vertex data across a formation. Each live mouth owns
// its two meshes and releases them with its transform.
let wallData,wispData;
export function createFunnel(B,scene,root,materials){
  function layer(name,data,material,order){
    const mesh=new B.Mesh(name,scene);
    data.applyToMesh(mesh);
    mesh.hasVertexAlpha=true;mesh.material=material;mesh.parent=root;
    mesh.isPickable=false;mesh.alphaIndex=order;
    return mesh;
  }
  return {
    wall:layer('own vortex funnel',wallData??=wall(),materials.spiral,2),
    wisps:layer('own vortex wisps',wispData??=wisps(),materials.flash,3),
  };
}
