import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture as hullCanvas} from './hull-canvas.js';
import {kept} from './steps.mjs';
import {scoutBody,scoutK,scoutTubes} from '../../packages/sim/shadow-scout.mjs';

// Shadow scout, rebuilt from the canon PTEN/Warner CGI renders (2026-12-04). The measured shape (side, top and front
// views, a table of proportions and the inferred parts) lives in packages/sim/shadow-scout.mjs, which the collision
// boxes read too. This module only turns it into a mesh: a lofted flattened body, and the spines, beak horns, jaw
// horns and tail prongs as tapered elliptical tubes swept along the measured centre lines (Catmull-Rom smoothed).
// Skin (references): near-black glossy cells inside a raised lilac-violet crackle of veins, cell walls about 0.3 of a
// cell, cells about 1.3 m across on the 52 m hull at one constant scale (side view: ~12-20 px cells on a 584 px hull).
// Measured colours (non-white pixels): walls #9a809c (lit) .. #7e687f, cells #07050a. No plating, markings or lights;
// the faction look follows the battlecrab and planet-killer (Voronoi reticulation, black glass catching purple).
// One material, one mesh, one draw call.
const CELL=1.3,CELLS=20,TILE=CELL*CELLS,TEX=512;   // texture repeat in metres (20 x 20 cells per tile)

function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
// Wrapped square tile on the shared painter (hull-canvas.js), with anisotropic filtering for grazing views.
function canvasTexture(scene,label,paint){
  const tex=hullCanvas(scene,label,TEX,TEX,paint,true);
  tex.anisotropicFilteringLevel=Math.min(8,scene.getEngine().getCaps().maxAnisotropy||1);
  return tex;
}
// Tileable crackle: distance to the nearest cell wall for every texel (jittered Voronoi, wrapped), with a per-cell
// wall thickness so the veins vary like the reference's. Returns the wall field and the owning cell of each texel.
function* crackle(){
  const random=seeded(2259),sites=Array.from({length:CELLS*CELLS},()=>[.03+random()*.94,.03+random()*.94,random()]);
  const edge=new Float32Array(TEX*TEX),owner=new Int32Array(TEX*TEX);
  for(let y=0;y<TEX;y++){if(y%32===0)yield;for(let x=0;x<TEX;x++){
    const u=x*CELLS/TEX+.18*Math.sin(y*4*Math.PI/TEX),v=y*CELLS/TEX+.16*Math.sin(x*6*Math.PI/TEX);
    const col=Math.floor(u),row=Math.floor(v);
    let d1=Infinity,d2=Infinity,best=0;
    for(let j=row-1;j<=row+1;j++)for(let i=col-1;i<=col+1;i++){
      const id=((j+CELLS)%CELLS)*CELLS+(i+CELLS)%CELLS,[sx,sy]=sites[id];
      const d=Math.hypot(i+sx-u,j+sy-v);
      if(d<d1){d2=d1;d1=d;best=id;}else if(d<d2)d2=d;
    }
    edge[y*TEX+x]=(d2-d1)/(.55+.9*sites[best][2]);owner[y*TEX+x]=best;
  }}
  return {edge,owner,sites};
}
function skinTextures(scene){
  const field=kept(function*(){
  const {edge,owner,sites}=yield* crackle(),ridge=new Float32Array(TEX*TEX);
  for(let i=0;i<ridge.length;i++){const t=Math.min(1,edge[i]/.27);ridge[i]=1-t*t*(3-2*t);}
  return {ridge,owner,sites};
  });
  const diffuse=canvasTexture(scene,'shadow scout crackle',function*(ctx){
    const {ridge,owner,sites}=yield* field.steps(),img=ctx.createImageData(TEX,TEX);
    for(let y=0;y<TEX;y++){if(y%128===0)yield;for(let x=0;x<TEX;x++){
      const i=y*TEX+x,a=x*2*Math.PI/TEX,b=y*2*Math.PI/TEX,w=Math.min(1,ridge[i]*1.35);
      // Iridescence: the veins drift between pink-lilac and blue-violet over a few cells; the cells stay black glass.
      const shift=.5+.25*Math.sin(a*2+b)+.2*Math.sin(3*b-a+1.3),cell=sites[owner[i]][2];
      const wall=[172-14*shift,132-8*shift,162+4*shift].map(c=>c*(.86+.2*cell));
      const pit=[9+5*cell,6+3*cell,12+6*cell];
      const k=4*i;for(let c=0;c<3;c++)img.data[k+c]=pit[c]+(wall[c]-pit[c])*w;img.data[k+3]=255;
    }}
    ctx.putImageData(img,0,0);
  });
  // Normal map from the wall ridges: raised veins, cells sunk between them.
  const bump=canvasTexture(scene,'shadow scout crackle relief',function*(ctx){
    const {ridge}=yield* field.steps(),img=ctx.createImageData(TEX,TEX),h=(x,y)=>ridge[((y+TEX)%TEX)*TEX+(x+TEX)%TEX];
    for(let y=0;y<TEX;y++)for(let x=0;x<TEX;x++){
      const dx=(h(x+1,y)-h(x-1,y))*2.2,dy=(h(x,y+1)-h(x,y-1))*2.2,n=Math.hypot(dx,dy,1),k=4*(y*TEX+x);
      img.data[k]=(-dx/n*.5+.5)*255;img.data[k+1]=(-dy/n*.5+.5)*255;img.data[k+2]=(1/n*.5+.5)*255;img.data[k+3]=255;
    }
    ctx.putImageData(img,0,0);
  });
  return {diffuse,bump};
}
const finishes=new WeakMap();
function skin(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const {diffuse,bump}=skinTextures(scene),m=new StandardMaterial('shadow scout skin',scene);
  m.diffuseTexture=diffuse;m.diffuseColor=Color3.White();
  m.bumpTexture=bump;bump.level=.8;
  // Glossy black glass: broad pale highlights in the cells, as in every reference render.
  m.specularColor=Color3.FromHexString('#7c7282');m.specularPower=46;
  // The veins keep a faint violet glow so the hull still reads against space on its night side.
  m.emissiveTexture=diffuse;m.emissiveColor=Color3.FromHexString('#261d28');
  finishes.set(scene,m);return m;
}

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a)||1;return a.map(x=>x/n);};
// Uniform Catmull-Rom through every component of the rows (positions and radii), `steps` samples per span.
function smooth(rows,steps){
  const out=[],at=i=>rows[Math.max(0,Math.min(rows.length-1,i))];
  for(let i=0;i<rows.length-1;i++)for(let s=0;s<steps;s++){
    const t=s/steps,p0=at(i-1),p1=at(i),p2=at(i+1),p3=at(i+2);
    out.push(p1.map((_,k)=>Math.max(k>2?0:-Infinity,.5*(2*p1[k]+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t))));
  }
  out.push(rows.at(-1));return out;
}
// Ramanujan's ellipse perimeter, for constant-scale U.
const perimeter=(a,b)=>Math.PI*(3*(a+b)-Math.sqrt((3*a+b)*(a+3*b)));

// Append one closed piece (rings of equal size plus end caps) to the shared buffers, wound so its normals face out.
// box: each triangle takes its own planar UVs from the axis its face looks along (box projection), for a flaring end
// where lofted UVs shear into streaks; the normal weld in createShadowScout keeps the shading smooth.
function addPiece(buf,rings,faces,centres,box=false){
  const base=buf.p.length/3,p=[],uv=[],ix=[];
  for(const ring of rings)for(const [x,y,z,u,v] of ring){p.push(x,y,z);uv.push(u,v);}
  const stride=faces+1;
  for(let i=1;i<rings.length;i++)for(let k=1;k<=faces;k++){const j=i*stride+k;ix.push(j-stride-1,j-1,j,j-stride-1,j,j-stride);}
  for(const [r,c] of [[0,centres[0]],[rings.length-1,centres[1]]]){
    if(!c)continue;                            // open end, continued by the next piece
    const hub=p.length/3;p.push(c[0],c[1],c[2]);uv.push(c.length>3?c[3]:rings[r][0][3],c.length>3?c[4]:rings[r][0][4]);
    for(let k=0;k<faces;k++){const a=r*stride+k,b=a+1;if(r)ix.push(hub,a,b);else ix.push(hub,b,a);}
  }
  // Orientation check on the widest ring: the computed normal must point away from the ring centre.
  const normals=[];VertexData.ComputeNormals(p,ix,normals);
  let widest=0,size=0;rings.forEach((ring,i)=>{const d=Math.hypot(...sub(ring[0],ring[Math.floor(faces/4)]));if(d>size){size=d;widest=i;}});
  const ring=rings[widest],mid=[0,1,2].map(c=>ring.slice(0,faces).reduce((n,q)=>n+q[c],0)/faces),j=widest*stride;
  const out=sub(ring[0],mid),flip=normals[3*j]*out[0]+normals[3*j+1]*out[1]+normals[3*j+2]*out[2]<0;
  if(box){
    for(let i=0;i<ix.length;i+=3){
      const tri=(flip?[ix[i],ix[i+2],ix[i+1]]:[ix[i],ix[i+1],ix[i+2]]).map(v=>[p[3*v],p[3*v+1],p[3*v+2]]);
      const n=cross(sub(tri[1],tri[0]),sub(tri[2],tri[0])).map(Math.abs),axis=n[2]>=n[0]&&n[2]>=n[1]?2:n[0]>=n[1]?0:1;
      for(const q of tri){
        buf.ix.push(buf.p.length/3);buf.p.push(...q);
        buf.uv.push(...(axis===2?[q[0],q[1]]:axis===0?[q[2],q[1]]:[q[0],q[2]]).map(c=>c/TILE));
      }
    }
    return;
  }
  for(let i=0;i<ix.length;i+=3){const [a,b,c]=flip?[ix[i],ix[i+2],ix[i+1]]:[ix[i],ix[i+1],ix[i+2]];buf.ix.push(base+a,base+b,base+c);}
  buf.p.push(...p);buf.uv.push(...uv);
}
// V runs along each meridian's own arc length, so the cells keep one size over bends, tapers and closing ends.
function meridianV(rings){
  const run=rings[0].map(()=>0);
  rings.forEach((ring,i)=>ring.forEach((q,k)=>{if(i)run[k]+=Math.hypot(...sub(q,rings[i-1][k]));q[4]=run[k]/TILE;}));
}
// A tapered elliptical tube: lateral radius across the horizontal normal of the path, vertical radius across the
// other. The texture seam runs along the underside.
function tube(buf,rows,mirror){
  const path=smooth(rows,rows.length>9?2:3),faces=Math.max(...rows.map(r=>Math.max(r[3],r[4])))>1.2?12:9;
  const rings=[];
  path.forEach((q,i)=>{
    const t=unit(sub(path[Math.min(path.length-1,i+1)],path[Math.max(0,i-1)]));
    let side=unit(cross(t,[0,1,0]));if(Math.hypot(...side)<.5)side=[1,0,0];
    let up=unit(cross(side,t));if(up[1]<0)up=up.map(x=>-x);
    const [x,y,z,rl,rv]=q,around=perimeter(Math.max(rl,1e-3),Math.max(rv,1e-3))/TILE,ring=[];
    for(let k=0;k<=faces;k++){
      const a=-Math.PI/2+k/faces*Math.PI*2,c=Math.cos(a)*rl,s=Math.sin(a)*rv;
      ring.push([x+side[0]*c+up[0]*s,y+side[1]*c+up[1]*s,z+side[2]*c+up[2]*s,k/faces*around,0]);
    }
    rings.push(ring);
  });
  meridianV(rings);
  const centres=[path[0].slice(0,3),path.at(-1).slice(0,3)];
  if(mirror){for(const ring of rings)for(const v of ring)v[0]=-v[0];for(const c of centres)c[0]=-c[0];}
  addPiece(buf,rings,faces,centres);
}
// The body: flattened elliptical sections (end-on references: a flat 9.8 m deep body thinning to ~3.3 m side lobes) with a slow,
// mirror-symmetric organic swell on the back and belly (the flanks keep the measured plan width), lofted through the
// measured stations.
function body(buf){
  const faces=32,rows=smooth(scoutBody.map(([z,w,b,t])=>[z,w,b,t]),2),rings=[];
  for(const [z,w,b,t] of rows){
    const yc=(b+t)/2,h=(t-b)/2,ring=[],pts=[];
    for(let k=0;k<=faces;k++){
      const a=-Math.PI/2+k/faces*Math.PI*2,c=Math.cos(a),s=Math.sin(a),e=1;
      const swell=1+Math.abs(s)*(.045*Math.cos(3*(a-Math.PI/2)+z*.35)+.03*Math.cos(5*(a-Math.PI/2)-z*.5));
      pts.push([Math.sign(c)*Math.abs(c)**e*w*swell,yc+Math.sign(s)*Math.abs(s)**e*h*swell,z]);
    }
    // U runs both ways from the keel line (mirrored, like the canon model's symmetric crackle), so the keel and back
    // centre lines carry no seam.
    const arcs=[0];pts.forEach((q,k)=>{if(k)arcs.push(arcs[k-1]+Math.hypot(q[0]-pts[k-1][0],q[1]-pts[k-1][1]));});
    pts.forEach((q,k)=>ring.push([...q,Math.min(arcs[k],arcs[faces]-arcs[k])/TILE,0]));
    rings.push(ring);
  }
  meridianV(rings);
  // Both ends take a box projection, where lofted UVs shear into streaks: the stern, which flares from a point to full
  // width within 8 m (side x 112..200; the chase view), and the head from x=440 (the shoulder between the arch roots
  // and the snout, seen head-on). Their seam rings lie under the tail prongs and the spine roots.
  const front=rows.findIndex(([z])=>z>=rows.at(-1)[0]-60*scoutK),back=rows.findLastIndex(([z])=>z<=rows[0][0]+7.8);
  const [aft,fore]=[rows[0],rows.at(-1)].map(([z,,b,t])=>[0,(b+t)/2,z]);
  addPiece(buf,rings.slice(0,back+1),faces,[aft,null],true);
  addPiece(buf,rings.slice(back,front+1),faces,[null,null]);
  addPiece(buf,rings.slice(front),faces,[null,fore],true);
}

export function createShadowScout(scene,name='Shadow scout'){
  const root=new TransformNode(name,scene),buf={p:[],uv:[],ix:[]};
  body(buf);
  for(const rows of Object.values(scoutTubes))for(const mirror of [false,true])tube(buf,rows,mirror);
  const data=new VertexData();data.positions=buf.p;data.uvs=buf.uv;data.indices=buf.ix;data.normals=[];
  VertexData.ComputeNormals(buf.p,buf.ix,data.normals);
  // Weld normals of coincident vertices (UV seams, the snout split, tube tips) so no shading crease shows there.
  const sums=new Map(),keys=[];
  for(let i=0;i<buf.p.length;i+=3){
    const key=Math.round(buf.p[i]*1e4)+','+Math.round(buf.p[i+1]*1e4)+','+Math.round(buf.p[i+2]*1e4),n=sums.get(key)??[0,0,0];
    for(let c=0;c<3;c++)n[c]+=data.normals[i+c];sums.set(key,n);keys.push(key);
  }
  keys.forEach((key,v)=>{const n=unit(sums.get(key));for(let c=0;c<3;c++)data.normals[3*v+c]=n[c];});
  const mesh=new Mesh(name+' skin',scene);data.applyToMesh(mesh);
  mesh.material=skin(scene);mesh.parent=root;mesh.isPickable=true;
  // Shadow hulls carry no drive plumes, thrusters or braking jets.
  root.metadata={driveSockets:[],maneuverBanks:[],brakeSockets:[]};
  return root;
}
