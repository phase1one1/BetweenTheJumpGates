import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture as hullCanvas} from './hull-canvas.js';
import {kept} from './steps.mjs';
import {fighterBody,fighterPort,fighterTubes} from '../../packages/sim/shadow-fighter-layout.mjs';

// Shadow fighter ("Shadow flyer"), built from the canon PTEN/Warner CGI renders (2026-12-04). The measured shape (top,
// side and front views, a table of proportions and the inferred parts) lives in packages/sim/shadow-fighter-layout.mjs,
// which the collision boxes read too. This module turns it into a mesh: a lofted palm that narrows into the snout and
// the tail spine, and the blades, claws and spines as tapered elliptical tubes swept along the measured centre lines
// (Catmull-Rom smoothed), mirrored to port. The skin follows the Shadow scout (shadow-scout.js): black glass cells in a
// raised crackle of veins. Measured colours (top/front renders, non-white pixels): mean #343c4b; lit veins
// #7d8fb8 .. #4c5a80, cells #06070b, so the veins here are slate blue rather than the scout's lilac.
// Cells measure 10-15 px on the 579 px top view (0.3-0.4 m), at one constant scale.
// Two materials: the skin (one mesh) and the weapon port, a pale glowing disc on the nose (front view).
const CELL=.36,CELLS=16,TILE=CELL*CELLS,TEX=512;   // texture repeat in metres (16 x 16 cells per tile)

function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
function canvasTexture(scene,label,paint){
  const tex=hullCanvas(scene,label,TEX,TEX,paint,true);
  tex.anisotropicFilteringLevel=Math.min(8,scene.getEngine().getCaps().maxAnisotropy||1);
  return tex;
}
// Tileable crackle: distance to the nearest cell wall for every texel (jittered Voronoi, wrapped), with a per-cell
// wall thickness so the veins vary like the reference's.
function* crackle(){
  const random=seeded(7121),sites=Array.from({length:CELLS*CELLS},()=>[.05+random()*.9,.05+random()*.9,random()]);
  const edge=new Float32Array(TEX*TEX),owner=new Int32Array(TEX*TEX);
  for(let y=0;y<TEX;y++){if(y%32===0)yield;for(let x=0;x<TEX;x++){
    const u=x*CELLS/TEX+.15*Math.sin(y*4*Math.PI/TEX),v=y*CELLS/TEX+.14*Math.sin(x*6*Math.PI/TEX);
    const col=Math.floor(u),row=Math.floor(v);
    let d1=Infinity,d2=Infinity,best=0;
    for(let j=row-1;j<=row+1;j++)for(let i=col-1;i<=col+1;i++){
      const id=((j+CELLS)%CELLS)*CELLS+(i+CELLS)%CELLS,[sx,sy]=sites[id];
      const d=Math.hypot(i+sx-u,j+sy-v);
      if(d<d1){d2=d1;d1=d;best=id;}else if(d<d2)d2=d;
    }
    edge[y*TEX+x]=(d2-d1)/(.5+.8*sites[best][2]);owner[y*TEX+x]=best;
  }}
  return {edge,owner,sites};
}
function skinTextures(scene){
  const field=kept(function*(){
  const {edge,owner,sites}=yield* crackle(),ridge=new Float32Array(TEX*TEX);
  // The canon fighter's veins are broad (about 0.35 of a cell), wider than the scout's.
  for(let i=0;i<ridge.length;i++){const t=Math.min(1,edge[i]/.34);ridge[i]=1-t*t*(3-2*t);}
  return {ridge,owner,sites};
  });
  const diffuse=canvasTexture(scene,'shadow fighter crackle',function*(ctx){
    const {ridge,owner,sites}=yield* field.steps(),img=ctx.createImageData(TEX,TEX);
    for(let y=0;y<TEX;y++){if(y%128===0)yield;for(let x=0;x<TEX;x++){
      const i=y*TEX+x,a=x*2*Math.PI/TEX,b=y*2*Math.PI/TEX,w=Math.min(1,ridge[i]*1.3);
      // Iridescence: the veins drift between steel blue and blue-violet over a few cells; the cells stay black glass.
      const shift=.5+.25*Math.sin(a*2+b)+.2*Math.sin(3*b-a+1.3),cell=sites[owner[i]][2];
      const wall=[58+6*shift,80-2*shift,130+6*shift].map(c=>c*(.84+.22*cell));
      const pit=[5+4*cell,6+4*cell,10+6*cell];
      const k=4*i;for(let c=0;c<3;c++)img.data[k+c]=pit[c]+(wall[c]-pit[c])*w;img.data[k+3]=255;
    }}
    ctx.putImageData(img,0,0);
  });
  // Normal map from the wall ridges: raised veins, cells sunk between them.
  const bump=canvasTexture(scene,'shadow fighter crackle relief',function*(ctx){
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
function materials(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const {diffuse,bump}=skinTextures(scene),skin=new StandardMaterial('shadow fighter skin',scene);
  skin.diffuseTexture=diffuse;skin.diffuseColor=Color3.White();
  skin.bumpTexture=bump;bump.level=.8;
  // Glossy black glass: broad pale highlights in the cells, as in every reference render.
  skin.specularColor=Color3.FromHexString('#78808e');skin.specularPower=46;
  // The veins keep a faint blue glow so the hull still reads against space on its night side.
  skin.emissiveTexture=diffuse;skin.emissiveColor=Color3.FromHexString('#141a28');
  // The weapon port: a pale, slightly blue-white glowing disc (front view), unlit so it reads from any angle.
  const port=new StandardMaterial('shadow fighter weapon port',scene);
  port.diffuseColor=Color3.Black();port.specularColor=Color3.Black();
  port.emissiveColor=Color3.FromHexString('#e6ecf2');port.disableLighting=true;
  const set={skin,port};finishes.set(scene,set);return set;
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
function addPiece(buf,rings,faces,centres){
  const base=buf.p.length/3,p=[],uv=[],ix=[];
  for(const ring of rings)for(const [x,y,z,u,v] of ring){p.push(x,y,z);uv.push(u,v);}
  const stride=faces+1;
  for(let i=1;i<rings.length;i++)for(let k=1;k<=faces;k++){const j=i*stride+k;ix.push(j-stride-1,j-1,j,j-stride-1,j,j-stride);}
  for(const [r,c] of [[0,centres[0]],[rings.length-1,centres[1]]]){
    if(!c)continue;
    const hub=p.length/3;p.push(c[0],c[1],c[2]);uv.push(rings[r][0][3],rings[r][0][4]);
    for(let k=0;k<faces;k++){const a=r*stride+k,b=a+1;if(r)ix.push(hub,a,b);else ix.push(hub,b,a);}
  }
  // Orientation check on the widest ring: the computed normal must point away from the ring centre.
  const normals=[];VertexData.ComputeNormals(p,ix,normals);
  let widest=0,size=0;rings.forEach((ring,i)=>{const d=Math.hypot(...sub(ring[0],ring[Math.floor(faces/4)]));if(d>size){size=d;widest=i;}});
  const ring=rings[widest],mid=[0,1,2].map(c=>ring.slice(0,faces).reduce((n,q)=>n+q[c],0)/faces),j=widest*stride;
  const out=sub(ring[0],mid),flip=normals[3*j]*out[0]+normals[3*j+1]*out[1]+normals[3*j+2]*out[2]<0;
  for(let i=0;i<ix.length;i+=3){const [a,b,c]=flip?[ix[i],ix[i+2],ix[i+1]]:[ix[i],ix[i+1],ix[i+2]];buf.ix.push(base+a,base+b,base+c);}
  buf.p.push(...p);buf.uv.push(...uv);
}
// V runs along each meridian's own arc length, so the cells keep one size over bends and tapers.
function meridianV(rings){
  const run=rings[0].map(()=>0);
  rings.forEach((ring,i)=>ring.forEach((q,k)=>{if(i)run[k]+=Math.hypot(...sub(q,rings[i-1][k]));q[4]=run[k]/TILE;}));
}
// A tapered elliptical tube: lateral radius across the horizontal normal of the path, vertical radius across the other.
function tube(buf,rows,mirror){
  const path=smooth(rows,3),faces=Math.max(...rows.map(r=>Math.max(r[3],r[4])))>.3?12:8,rings=[];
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
// The palm: elliptical sections with a slow organic swell on the back and belly, lofted through the measured stations.
// The nose face is left open where the weapon port's recess continues it.
function body(buf,portBuf){
  const faces=28,rows=smooth(fighterBody,2),rings=[],{halfWidth:pw,halfHeight:ph,depth}=fighterPort;
  for(const [z,w,b,t] of rows){
    // Wide stations (the palm and its webbing) pinch into a lens, so the flanks thin out into the spine roots as the
    // front and rear views show; the round snout and tail keep an ellipse.
    const yc=(b+t)/2,h=(t-b)/2,pts=[],pinch=1+Math.min(.8,Math.max(0,(w/h-1.3)*.8));
    for(let k=0;k<=faces;k++){
      const a=-Math.PI/2+k/faces*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
      const swell=1+Math.abs(s)*(.05*Math.cos(3*(a-Math.PI/2)+z*1.1)+.03*Math.cos(5*(a-Math.PI/2)-z*1.7));
      pts.push([c*w*swell,yc+Math.sign(s)*Math.abs(s)**pinch*h*swell,z]);
    }
    // U runs both ways from the keel line, so the keel and back centre lines carry no seam.
    const arcs=[0];pts.forEach((q,k)=>{if(k)arcs.push(arcs[k-1]+Math.hypot(q[0]-pts[k-1][0],q[1]-pts[k-1][1]));});
    rings.push(pts.map((q,k)=>[...q,Math.min(arcs[k],arcs[faces]-arcs[k])/TILE,0]));
  }
  // Nose: a lip ring around the port, then the recess wall down to the port disc.
  const nose=rows.at(-1),lip=[],floor=[];
  for(let k=0;k<=faces;k++){
    const a=-Math.PI/2+k/faces*Math.PI*2,c=Math.cos(a),s=Math.sin(a),u=rings.at(-1)[k][3];
    lip.push([c*pw*1.04,(nose[2]+nose[3])/2+s*ph*1.04,nose[0]+.02,u,0]);
    floor.push([c*pw*.92,(nose[2]+nose[3])/2+s*ph*.92,nose[0]-depth,u,0]);
  }
  rings.push(lip,floor);
  meridianV(rings);
  const tail=rows[0];
  addPiece(buf,rings,faces,[[0,(tail[2]+tail[3])/2,tail[0]],null]);
  // The port disc itself, a flat ellipse facing forward at the recess floor (own material).
  const zc=nose[0]-depth+.005,yc=(nose[2]+nose[3])/2,hub=portBuf.p.length/3;
  portBuf.p.push(0,yc,zc);portBuf.uv.push(.5,.5);
  for(let k=0;k<=faces;k++){const a=k/faces*Math.PI*2;portBuf.p.push(Math.cos(a)*pw*.93,yc+Math.sin(a)*ph*.93,zc);portBuf.uv.push(.5+Math.cos(a)/2,.5+Math.sin(a)/2);}
  for(let k=0;k<faces;k++)portBuf.ix.push(hub,hub+2+k,hub+1+k);
}
function weldedMesh(name,scene,buf){
  const data=new VertexData();data.positions=buf.p;data.uvs=buf.uv;data.indices=buf.ix;data.normals=[];
  VertexData.ComputeNormals(buf.p,buf.ix,data.normals);
  // Weld normals of coincident vertices (UV seams, tube tips) so no shading crease shows there.
  const sums=new Map(),keys=[];
  for(let i=0;i<buf.p.length;i+=3){
    const key=Math.round(buf.p[i]*1e4)+','+Math.round(buf.p[i+1]*1e4)+','+Math.round(buf.p[i+2]*1e4),n=sums.get(key)??[0,0,0];
    for(let c=0;c<3;c++)n[c]+=data.normals[i+c];sums.set(key,n);keys.push(key);
  }
  keys.forEach((key,v)=>{const n=unit(sums.get(key));for(let c=0;c<3;c++)data.normals[3*v+c]=n[c];});
  const mesh=new Mesh(name,scene);data.applyToMesh(mesh);return mesh;
}

export function createShadowFighter(scene,name='Shadow fighter'){
  const root=new TransformNode(name,scene),buf={p:[],uv:[],ix:[]},portBuf={p:[],uv:[],ix:[]},{skin,port}=materials(scene);
  body(buf,portBuf);
  for(const rows of Object.values(fighterTubes))for(const mirror of [false,true])tube(buf,rows,mirror);
  const hull=weldedMesh(name+' skin',scene,buf);hull.material=skin;hull.parent=root;hull.isPickable=true;
  const disc=weldedMesh(name+' weapon port',scene,portBuf);disc.material=port;disc.parent=root;disc.isPickable=false;
  // Shadow hulls carry no drive plumes, thrusters or braking jets.
  root.metadata={driveSockets:[],maneuverBanks:[],brakeSockets:[]};
  return root;
}
