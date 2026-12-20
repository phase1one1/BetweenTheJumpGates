import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';

// Small procedural kit shared by the techno-mage transport and the Sun-Hawk models (2026-11-27).
// Every triangle is wound against an explicit outward direction, so shells are closed and outward facing under
// back-face culling (the White Star once rendered see-through from inverted lofts). Babylon computes a normal as
// (p0-p1)x(p2-p1), so a triangle whose standard cross product points inward is the front face.
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];

export function material(scene,label,hex,{spec=.2,power=32,emissive,texture,alpha}={}){
  const m=new StandardMaterial(label,scene);
  m.diffuseColor=Color3.FromHexString(hex);m.specularColor=new Color3(spec,spec,spec);m.specularPower=power;
  if(emissive)m.emissiveColor=Array.isArray(emissive)?new Color3(...emissive):Color3.FromHexString(emissive);
  if(texture)m.diffuseTexture=texture;
  if(alpha!==undefined)m.alpha=alpha;
  return m;
}

// A mesh builder that collects triangles; `tri(a,b,c,out)` orients the triangle so its front faces `out`.
export function shell(){
  const p=[],uv=[],ix=[];
  const api={
    tri(a,b,c,out,uva=[0,0],uvb=[1,0],uvc=[0,1]){
      const base=p.length/3,cr=cross(sub(b,a),sub(c,a));
      p.push(...a,...b,...c);uv.push(...uva,...uvb,...uvc);
      ix.push(...(dot(cr,out)>0?[base,base+2,base+1]:[base,base+1,base+2]));
      return api;
    },
    quad(a,b,c,d,out,uvs=[[0,0],[1,0],[1,1],[0,1]]){api.tri(a,b,c,out,uvs[0],uvs[1],uvs[2]);return api.tri(a,c,d,out,uvs[0],uvs[2],uvs[3]);},
    // Flat-faceted closed polyhedron from faces (each a convex vertex list), oriented away from `centre`.
    faces(list,centre){
      for(const face of list){
        const fc=[0,1,2].map(k=>face.reduce((s,v)=>s+v[k],0)/face.length),out=sub(fc,centre);
        const n=cross(sub(face[1],face[0]),sub(face[2],face[0])),planar=dot(n,out)<0?n.map(v=>-v):n;
        const ax=Math.abs(planar[0]),ay=Math.abs(planar[1]),az=Math.abs(planar[2]);
        const uvOf=v=>ay>=ax&&ay>=az?[v[0]/8,v[2]/8]:ax>=az?[v[2]/8,v[1]/8]:[v[0]/8,v[1]/8];
        for(let i=1;i<face.length-1;i++)api.tri(face[0],face[i],face[i+1],planar,uvOf(face[0]),uvOf(face[i]),uvOf(face[i+1]));
      }
      return api;
    },
    mesh(scene,label,smooth=false){
      const data=new VertexData();data.positions=[...p];data.indices=[...ix];data.uvs=[...uv];data.normals=[];
      VertexData.ComputeNormals(data.positions,data.indices,data.normals);
      const mesh=new Mesh(label,scene);data.applyToMesh(mesh);
      return mesh;
    },
  };
  return api;
}

// Ring of `sides` points for station [z, halfWidth, halfHeight, y=0, x=0], starting at the top (+Y) and turning
// toward +X. phase rotates the start by a fraction of one side (0.5 puts a flat face on top).
export function ring([z,w,h,y=0,x=0],sides,phase=0){
  return Array.from({length:sides},(_,k)=>{const a=(k+phase)*2*Math.PI/sides;return [x+Math.sin(a)*w,y+Math.cos(a)*h,z];});
}

// Lofted solid through stations along Z. smooth=true shares normals around each ring (round hulls); otherwise the
// faces stay flat (faceted hulls). The ends are capped. uScale/vScale tile a texture around and along the loft.
export function loft(scene,label,stations,{sides=16,phase=0,smooth=true,uScale=1,vLength=20}={}){
  const rings=stations.map(s=>ring(s,sides,phase));
  const p=[],uv=[],ix=[];
  const centreOf=s=>[s[4]??0,s[3]??0,s[0]];
  const along=stations.map((s,i)=>i?Math.abs(s[0]-stations[i-1][0]):0).map((d,i,all)=>all.slice(0,i+1).reduce((a,b)=>a+b,0));
  const push=(v,u,w)=>{p.push(...v);uv.push(u,w);return p.length/3-1;};
  const orient=(a,b,c,out)=>{const cr=cross(sub(p.slice(b*3,b*3+3),p.slice(a*3,a*3+3)),sub(p.slice(c*3,c*3+3),p.slice(a*3,a*3+3)));
    ix.push(...(dot(cr,out)>0?[a,c,b]:[a,b,c]));};
  if(smooth){
    const idx=rings.map((r,i)=>[...r,r[0]].map((v,k)=>push(v,k/sides*uScale,along[i]/vLength)));
    for(let i=1;i<rings.length;i++)for(let k=0;k<sides;k++){
      const a=idx[i-1][k],b=idx[i-1][k+1],c=idx[i][k+1],d=idx[i][k];
      const mid=[0,1,2].map(n=>(p[a*3+n]+p[c*3+n])/2),axis=centreOf(stations[i]).map((v,n)=>(v+centreOf(stations[i-1])[n])/2);
      const out=sub(mid,axis);out[2]=0;
      orient(a,b,c,out);orient(a,c,d,out);
    }
  }else{
    for(let i=1;i<rings.length;i++)for(let k=0;k<sides;k++){
      const q=[rings[i-1][k],rings[i-1][(k+1)%sides],rings[i][(k+1)%sides],rings[i][k]];
      const u0=k/sides*uScale,u1=(k+1)/sides*uScale,v0=along[i-1]/vLength,v1=along[i]/vLength;
      const id=[push(q[0],u0,v0),push(q[1],u1,v0),push(q[2],u1,v1),push(q[3],u0,v1)];
      const mid=q.reduce((s,v)=>s.map((x,n)=>x+v[n]/4),[0,0,0]),axis=centreOf(stations[i]).map((v,n)=>(v+centreOf(stations[i-1])[n])/2);
      const out=sub(mid,axis);out[2]=0;
      orient(id[0],id[1],id[2],out);orient(id[0],id[2],id[3],out);
    }
  }
  // End caps, facing out along the loft.
  for(const [i,sign] of [[0,Math.sign(stations[0][0]-stations[1][0])],[rings.length-1,Math.sign(stations.at(-1)[0]-stations.at(-2)[0])]]){
    const r=rings[i];if(stations[i][1]<.02&&stations[i][2]<.02)continue;
    const c=push(centreOf(stations[i]),.5,.5),ids=r.map(v=>push(v,.5+(v[0]-centreOf(stations[i])[0])/40,.5+(v[1]-centreOf(stations[i])[1])/40));
    for(let k=0;k<sides;k++)orient(c,ids[k],ids[(k+1)%sides],[0,0,sign]);
  }
  const data=new VertexData();data.positions=p;data.indices=ix;data.uvs=uv;data.normals=[];
  VertexData.ComputeNormals(p,ix,data.normals);
  const mesh=new Mesh(label,scene);data.applyToMesh(mesh);return mesh;
}

// Straight tapered rod between two points with an n-sided section, as a closed solid.
export function rod(scene,label,a,b,r0,r1=r0,sides=8){
  const d=sub(b,a),len=Math.hypot(...d),f=d.map(v=>v/len);
  const ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0];
  let u=cross(f,ref);const ul=Math.hypot(...u);u=u.map(v=>v/ul);const w=cross(f,u);
  const ringAt=(c,r)=>Array.from({length:sides},(_,k)=>{const t=k*2*Math.PI/sides;return c.map((v,n)=>v+(u[n]*Math.cos(t)+w[n]*Math.sin(t))*r);});
  const A=ringAt(a,r0),B=ringAt(b,r1),centre=a.map((v,n)=>(v+b[n])/2);
  const s=shell(),faces=[A.slice().reverse(),B];
  for(let k=0;k<sides;k++)faces.push([A[k],A[(k+1)%sides],B[(k+1)%sides],B[k]]);
  return s.faces(faces,centre).mesh(scene,label);
}
