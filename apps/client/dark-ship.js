import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture as hullCanvas} from './hull-canvas.js';
import {darkShipBody,darkShipTubes,darkShipSpine} from '../../packages/sim/dark-ship.mjs';

// Dark ship (chapter 5 visual item C6): a ribbed, organic-angular warship in bone grey and black that shares the Shadow family's
// spines and claws without being one. The shape lives in packages/sim/dark-ship.mjs (the collision boxes read it too); this module
// lofts it into one mesh: a body with raised ribs, four swept blades, two forward claws, a beak horn and a dorsal spine as tapered
// elliptical tubes. One material (a painted bone-and-black plating texture), one mesh, no running lights, no drive plumes.
const RIB=3.4,TILE=RIB*4,TEX=512,FACES=14;// texture repeat (m); rib spacing along the body (m)

function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
const finishes=new WeakMap();
function skin(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const random=seeded(5);
  const diffuse=hullCanvas(scene,'dark ship plating',TEX,TEX,ctx=>{
    ctx.fillStyle='#0e0e11';ctx.fillRect(0,0,TEX,TEX);
    // Rib bands: the texture repeats every four ribs, a bone band centred on each rib crest (v = 0 at the stern), black between.
    for(let j=0;j<=4;j++){
      const y=j*TEX/4,grad=ctx.createLinearGradient(0,y-46,0,y+46);
      grad.addColorStop(0,'rgba(100,96,88,0)');grad.addColorStop(.5,'rgba(112,108,98,1)');grad.addColorStop(1,'rgba(100,96,88,0)');
      ctx.fillStyle=grad;ctx.fillRect(0,y-46,TEX,92);
    }
    // Bone scales on the bands and dark flecks between them.
    for(let i=0;i<120;i++){
      const x=random()*TEX,y=random()*TEX,w=4+random()*10,h=4+random()*10,shade=54+random()*50|0;
      ctx.fillStyle='rgb('+shade+','+(shade-4)+','+(shade-12)+')';
      for(const ox of [-TEX,0,TEX])for(const oy of [-TEX,0,TEX]){
        ctx.beginPath();ctx.ellipse(x+ox,y+oy,w,h,0,0,Math.PI*2);ctx.fill();
      }
    }
    ctx.strokeStyle='rgba(8,8,10,.9)';ctx.lineWidth=2;
    for(let i=0;i<260;i++){
      const x=random()*TEX,y=random()*TEX,l=20+random()*60;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(random()-.5)*10,y+l);ctx.stroke();
    }
  },true);
  const m=new StandardMaterial('dark ship plating',scene);
  m.diffuseTexture=diffuse;m.diffuseColor=Color3.White();
  m.specularColor=Color3.FromHexString('#3a3a3a');m.specularPower=24;
  m.emissiveColor=Color3.FromHexString('#0b0b0d');// keeps the black side readable against space
  finishes.set(scene,m);return m;
}

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a)||1;return a.map(x=>x/n);};
// Catmull-Rom through every component of the rows, `steps` samples per span; radii never go negative.
function smooth(rows,steps){
  const out=[],at=i=>rows[Math.max(0,Math.min(rows.length-1,i))];
  for(let i=0;i<rows.length-1;i++)for(let s=0;s<steps;s++){
    const t=s/steps,p0=at(i-1),p1=at(i),p2=at(i+1),p3=at(i+2);
    out.push(p1.map((_,k)=>Math.max(k>2?0:-Infinity,.5*(2*p1[k]+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t))));
  }
  out.push(rows.at(-1));return out;
}
// Append rings of FACES+1 points (the last repeats the first for the UV seam) as a closed tube with end caps, wound outward.
function addRings(buf,rings,capA,capB){
  const base=buf.p.length/3,stride=FACES+1;
  for(const ring of rings)for(const q of ring){buf.p.push(q[0],q[1],q[2]);buf.uv.push(q[3],q[4]);}
  for(let i=1;i<rings.length;i++)for(let k=1;k<=FACES;k++){const j=base+i*stride+k;buf.ix.push(j-stride-1,j-1,j,j-stride-1,j,j-stride);}
  for(const [r,c] of [[0,capA],[rings.length-1,capB]]){
    const hub=buf.p.length/3;buf.p.push(c[0],c[1],c[2]);buf.uv.push(rings[r][0][3],rings[r][0][4]);
    for(let k=0;k<FACES;k++){const a=base+r*stride+k,b=a+1;if(r)buf.ix.push(hub,a,b);else buf.ix.push(hub,b,a);}
  }
}
// Fix winding per piece: the widest ring's computed normal must point away from its centre; flip the whole piece otherwise.
function orient(buf,from){
  const ix=buf.ix.slice(from),p=buf.p;
  let cx=0,cy=0,cz=0,n=0;for(const v of ix){cx+=p[3*v];cy+=p[3*v+1];cz+=p[3*v+2];n++;}
  cx/=n;cy/=n;cz/=n;
  let score=0;
  for(let i=0;i<ix.length;i+=3){
    const a=[ix[i],ix[i+1],ix[i+2]].map(v=>[p[3*v],p[3*v+1],p[3*v+2]]),nrm=cross(sub(a[1],a[0]),sub(a[2],a[0]));
    const mid=[(a[0][0]+a[1][0]+a[2][0])/3-cx,(a[0][1]+a[1][1]+a[2][1])/3-cy,(a[0][2]+a[1][2]+a[2][2])/3-cz];
    score+=nrm[0]*mid[0]+nrm[1]*mid[1]+nrm[2]*mid[2];
  }
  if(score<0)for(let i=from;i<buf.ix.length;i+=3){const t=buf.ix[i+1];buf.ix[i+1]=buf.ix[i+2];buf.ix[i+2]=t;}
}

function tube(buf,rows,mirror){
  const path=smooth(rows,3),rings=[];let run=0;
  path.forEach((q,i)=>{
    const prev=path[Math.max(0,i-1)],t=unit(sub(path[Math.min(path.length-1,i+1)],prev));
    if(i)run+=Math.hypot(...sub(q,path[i-1]));
    let side=unit(cross(t,[0,1,0]));if(Math.hypot(...side)<.5)side=[1,0,0];
    let up=unit(cross(side,t));if(up[1]<0)up=up.map(x=>-x);
    const [x,y,z,rl,rv]=q,around=1.5,ring=[];// constant U round the tube: no swirl where it tapers to a point
    for(let k=0;k<=FACES;k++){
      const a=k/FACES*Math.PI*2,c=Math.cos(a)*rl,s=Math.sin(a)*rv;
      ring.push([(x+side[0]*c+up[0]*s)*(mirror?-1:1),y+side[1]*c+up[1]*s,z+side[2]*c+up[2]*s,k/FACES*around,run/TILE]);
    }
    rings.push(ring);
  });
  const from=buf.ix.length;
  const cap=q=>[q[0]*(mirror?-1:1),q[1],q[2]];
  addRings(buf,rings,cap(path[0]),cap(path.at(-1)));
  orient(buf,from);
}
// The body: elliptical sections along the stations, with raised ribs (a rib every RIB metres, strongest on the swelling middle).
function body(buf){
  const rows=smooth(darkShipBody.map(([z,w,b,t])=>[z,w,b,t]),4),rings=[];let run=0;
  rows.forEach(([z,w,b,t],i)=>{
    if(i)run+=Math.abs(z-rows[i-1][0]);
    const yc=(b+t)/2,h=(t-b)/2,ring=[],rib=Math.pow(.5+.5*Math.cos((z+34)*2*Math.PI/RIB),4),size=Math.min(1,w/3);
    const swell=1+.2*rib*size;
    for(let k=0;k<=FACES*2;k++){
      const a=k/(FACES*2)*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
      // A flatter, angular section: squared-off shoulders read as plating rather than a round tube.
      const e=.7,sx=Math.sign(c)*Math.abs(c)**e,sy=Math.sign(s)*Math.abs(s)**e;
      ring.push([sx*w*swell,yc+sy*h*swell,z,k/(FACES*2)*2,run/TILE]);
    }
    rings.push(ring);
  });
  const faces=FACES*2,base=buf.p.length/3,stride=faces+1,from=buf.ix.length;
  for(const ring of rings)for(const q of ring){buf.p.push(q[0],q[1],q[2]);buf.uv.push(q[3],q[4]);}
  for(let i=1;i<rings.length;i++)for(let k=1;k<=faces;k++){const j=base+i*stride+k;buf.ix.push(j-stride-1,j-1,j,j-stride-1,j,j-stride);}
  orient(buf,from);
}

export function createDarkShip(scene,name='Dark ship'){
  const root=new TransformNode(name,scene),buf={p:[],uv:[],ix:[]};
  body(buf);
  for(const rows of Object.values(darkShipTubes))for(const mirror of [false,true])tube(buf,rows,mirror);
  tube(buf,darkShipSpine,false);
  const data=new VertexData();data.positions=buf.p;data.uvs=buf.uv;data.indices=buf.ix;data.normals=[];
  VertexData.ComputeNormals(buf.p,buf.ix,data.normals);
  const mesh=new Mesh(name+' hull',scene);data.applyToMesh(mesh);
  mesh.material=skin(scene);mesh.parent=root;mesh.isPickable=true;
  // No running lights, drive plumes or braking jets (a dark ship shows nothing it does not have to).
  root.metadata={driveSockets:[],maneuverBanks:[],brakeSockets:[]};
  return root;
}
