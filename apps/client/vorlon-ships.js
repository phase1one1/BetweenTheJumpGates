import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {planetKillerDesignFocus,planetKillerPoint,planetKillerScale,planetKillerStretch} from '../../packages/sim/vorlon-ships.mjs';

// Original procedural meshes for the canon Vorlon fighter, transport and planet-killer, interpreted from the reference
// pictures listed in docs/reviews/evidence/vorlon-ships/README.md. No pixels from the references are used: every texture
// is generated in code. Hull-local metres, +Z bow. Collision proxies and muzzles live in packages/sim/vorlon-ships.mjs.

const TAU=Math.PI*2;
const finishesByScene=new WeakMap();
const size=256;
// Periodic value noise on the texture square, so lofts can wrap their UVs a whole number of times.
function lattice(seed,n){
  const values=[];let s=seed;
  for(let i=0;i<n*n;i++){s=(Math.imul(s^(s>>>15),2246822519)+374761393)>>>0;values.push(s/4294967296);}
  return (x,y)=>{
    const fx=x*n/size,fy=y*n/size,ix=Math.floor(fx),iy=Math.floor(fy),tx=fx-ix,ty=fy-iy;
    const at=(a,b)=>values[((b%n+n)%n)*n+((a%n+n)%n)];
    const sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty);
    return (at(ix,iy)*(1-sx)+at(ix+1,iy)*sx)*(1-sy)+(at(ix,iy+1)*(1-sx)+at(ix+1,iy+1)*sx)*sy;
  };
}
function paint(scene,name,pixel){
  const texture=new DynamicTexture(name,size,scene,true),ctx=texture.getContext(),image=ctx.createImageData(size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const [r,g,b]=pixel(x,y),i=(x+y*size)*4;
    image.data[i]=r;image.data[i+1]=g;image.data[i+2]=b;image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);texture.update(false);
  texture.wrapU=texture.wrapV=DynamicTexture.WRAP_ADDRESSMODE;texture.anisotropicFilteringLevel=4;
  return texture;
}
function finishes(scene){
  if(finishesByScene.has(scene))return finishesByScene.get(scene);
  const coarse=lattice(17,8),medium=lattice(41,16),fine=lattice(73,32),grain=lattice(5,64);
  const mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,t)=>{const k=Math.max(0,Math.min(1,(t-a)/(b-a)));return k*k*(3-2*k);};
  // Vorlon skin (coordinator review: match the canon screen frames, not fan renders): an organic green-yellow with soft,
  // skin-like darker green mottling that fades at its edges, faint pale veining and fine grain. No hard-edged camouflage.
  const vein=lattice(97,12);
  const skinTexture=paint(scene,'Vorlon organic skin',(x,y)=>{
    const f=.55*coarse(x,y)+.3*medium(x,y)+.15*fine(x,y);
    const dark=smooth(.44,.66,f),light=smooth(.36,.2,f),g=(grain(x,y)-.5)*12;
    const v=Math.exp(-(((vein(x,y)-.5)/.025)**2))*.5;
    const r=mix(mix(176,214,light),58,dark)+g,gr=mix(mix(196,224,light),82,dark)+g,b=mix(mix(58,92,light),26,dark)+g*.5;
    return [mix(r,226,v),mix(gr,236,v),mix(b,150,v)];
  });
  // Speckled glow for petal linings, sails and the planet-killer's core seam (blue-white, darker flecks).
  const speckle=(base,deep)=>(x,y)=>{
    const f=.55*medium(x,y)+.45*grain(x,y),t=smooth(.38,.62,f);
    return [mix(deep[0],base[0],t),mix(deep[1],base[1],t),mix(deep[2],base[2],t)];
  };
  const liningTexture=paint(scene,'Vorlon petal lining',speckle([90,140,255],[14,40,210]));
  const sailTexture=paint(scene,'Vorlon sail',(x,y)=>{
    const f=.5*coarse(x+90,y)+.3*medium(x,y+40)+.2*fine(x,y),dark=smooth(.5,.58,f),light=smooth(.32,.24,f);
    return [mix(mix(52,104,light),14,dark),mix(mix(72,130,light),18,dark),mix(mix(168,206,light),56,dark)];
  });
  // The weapon-charge frame (Falling Toward Apotheosis) shows the seam as a pale yellow-green speckled glow.
  const seamTexture=paint(scene,'Vorlon core seam',speckle([236,250,190],[96,128,40]));
  const material=(name,{texture,diffuse='#ffffff',emissive,specular=.4,power=48}={})=>{
    const m=new StandardMaterial('Vorlon '+name,scene);
    m.diffuseColor=Color3.FromHexString(diffuse);if(texture)m.diffuseTexture=texture;
    m.specularColor=new Color3(specular,specular,specular*.9);m.specularPower=power;
    if(emissive){m.emissiveColor=Color3.FromHexString(emissive);if(texture)m.emissiveTexture=texture;}
    return m;
  };
  const result={
    skin:material('mottled hull',{texture:skinTexture,specular:.5,power:56}),
    // The planet-killer reads darker and greener at its scale (reference frames from The Summoning / Falling Toward Apotheosis).
    deepSkin:material('deep mottled hull',{texture:skinTexture,diffuse:'#7f8c5c',specular:.3,power:40}),
    dark:material('dark recess',{diffuse:'#141a0c',specular:.3,power:70}),
    lining:material('glowing petal lining',{texture:liningTexture,diffuse:'#4a6cff',emissive:'#6f8cff',specular:.2}),
    // Dusky, darker blue sails (the flight frame), only faintly self-lit.
    sail:material('sail',{texture:sailTexture,diffuse:'#a8b4d8',emissive:'#1c2850',specular:.25}),
    seam:material('core seam',{texture:seamTexture,diffuse:'#a0b070',emissive:'#f4ffcc',specular:.1}),
    drive:material('drive glow',{diffuse:'#fff8d6',emissive:'#fff2c0',specular:0}),
    focus:material('weapon focus',{diffuse:'#fffbe0',emissive:'#fffbe0',specular:0}),
    // The fighter's drive ring glows green-yellow in the canon frame.
    greenGlow:material('green drive glow',{diffuse:'#d8f070',emissive:'#c8ea60',specular:0}),
  };
  finishesByScene.set(scene,result);return result;
}

// ---------- geometry ----------
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(...a)||1;return mul(a,1/l);};
// Catmull-Rom resampling of station rows (numbers), `steps` samples per span.
function smooth(rows,steps=4){
  const out=[];
  for(let n=0;n<rows.length-1;n++)for(let s=0;s<steps;s++){
    const t=s/steps,p0=rows[Math.max(0,n-1)],p1=rows[n],p2=rows[n+1],p3=rows[Math.min(rows.length-1,n+2)];
    out.push(p1.map((_,k)=>.5*(2*p1[k]+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t)));
  }
  out.push(rows.at(-1));return out;
}

// `pattern` is the mottle repeat in metres (a smaller ship gets a finer mottle, as in the references).
function createBuilder(scene,name,pattern=12){
  const materials=finishes(scene),parts=new Map();
  // Emit one closed mesh. Faces are wound outward by the sign of the enclosed volume, so culling never shows a far wall.
  function emit(label,positions,uvs,groups){
    if(api.transform)for(let i=0;i<positions.length;i+=3)positions.splice(i,3,...api.transform(positions.slice(i,i+3)));
    let volume=0;
    const all=groups.flatMap(g=>g.indices);
    for(let i=0;i<all.length;i+=3){
      const a=positions.slice(all[i]*3,all[i]*3+3),b=positions.slice(all[i+1]*3,all[i+1]*3+3),c=positions.slice(all[i+2]*3,all[i+2]*3+3);
      volume+=dot(a,cross(b,c));
    }
    for(const {role,indices} of groups){
      if(!indices.length)continue;
      // Babylon's left-handed front faces: a positive signed volume here means the faces point inward.
      const ix=volume>0?[...indices].reverse():indices;
      const data=new VertexData();data.positions=positions;data.uvs=uvs;data.indices=ix;data.normals=[];
      VertexData.ComputeNormals(positions,ix,data.normals);
      const mesh=new Mesh(name+' '+label,scene);data.applyToMesh(mesh);mesh.isPickable=false;
      // Review aid (tools/validation/vorlon-model-review.mjs): one material per part label, so a culling fault is named.
      const key=globalThis.vorlonReviewByLabel?role+': '+label:role;
      mesh.material=globalThis.vorlonReviewByLabel?(scene.getMaterialByName('Vorlon '+key)??materials[role].clone('Vorlon '+key)):materials[role];
      if(!parts.has(key))parts.set(key,[]);parts.get(key).push(mesh);
    }
  }
  // Connect rings (equal point counts, closed loops) into a tube with fan caps at both ends.
  function rings(label,list,role,{tile=pattern,caps=true}={}){
    const n=list[0].length,positions=[],uvs=[],indices=[];
    let along=0;
    const girth=Math.max(...list.map(r=>r.reduce((s,p,i)=>s+Math.hypot(...sub(p,r[(i+1)%n])),0)));
    const wraps=Math.max(1,Math.round(girth/tile));
    list.forEach((ring,r)=>{
      if(r)along+=Math.hypot(...sub(centroid(ring),centroid(list[r-1])));
      // Around the ring the texture follows true arc length, so steep flanks are not striped by squeezed UVs.
      const lengths=[0];for(let k=1;k<=n;k++)lengths.push(lengths[k-1]+Math.hypot(...sub(ring[k%n],ring[k-1])));
      for(let k=0;k<=n;k++){positions.push(...ring[k%n]);uvs.push(along/tile,lengths[k]/(lengths[n]||1)*wraps);}
    });
    for(let r=1;r<list.length;r++)for(let k=0;k<n;k++){
      const a=(r-1)*(n+1)+k,b=r*(n+1)+k;indices.push(a,b,a+1,a+1,b,b+1);
    }
    if(caps)for(const r of [0,list.length-1]){
      const c=positions.length/3;positions.push(...centroid(list[r]));uvs.push(along/tile*(r?1:0),0);
      // The two end caps wind opposite ways, so the closed tube is consistently oriented before emit() turns it outward.
      for(let k=0;k<n;k++)if(r)indices.push(c,r*(n+1)+k+1,r*(n+1)+k);else indices.push(c,k,k+1);
    }
    emit(label,positions,uvs,[{role,indices}]);
  }
  const centroid=ring=>mul(ring.reduce((s,p)=>add(s,p),[0,0,0]),1/ring.length);
  // Elliptical stations along +Z: [z, half-width, half-height, y, x]. `theta` rotates the ring frame about the z axis,
  // so a station [z, tangential half-width, radial half-height, radial distance] can sit on a radial spoke.
  function loft(label,stations,role,{segments=16,steps=4,theta,tile}={}){
    const frame=theta===undefined?null:{r:[Math.cos(theta),Math.sin(theta),0],t:[-Math.sin(theta),Math.cos(theta),0]};
    rings(label,smooth(stations,steps).map(([z,w,h,y=0,x=0])=>Array.from({length:segments},(_,k)=>{
      const a=-Math.PI/2+k*TAU/segments,c=Math.cos(a)*Math.max(.01,w),s=Math.sin(a)*Math.max(.01,h);
      if(!frame)return [x+c,y+s,z];
      // Here y is the radial distance along the spoke and x a tangential offset.
      return [frame.r[0]*(y+s)+frame.t[0]*(x+c),frame.r[1]*(y+s)+frame.t[1]*(x+c),z];
    })),role,{tile});
  }
  // Tube along a 3D path of [x,y,z,radius] control points, with parallel-transported frames.
  function tube(label,points,role,{sides=10,steps=4,tile}={}){
    const path=smooth(points,steps);
    let normal=null;
    const list=path.map((p,i)=>{
      const tangent=unit(sub(path[Math.min(path.length-1,i+1)],path[Math.max(0,i-1)]));
      if(!normal){const ref=Math.abs(tangent[1])<.9?[0,1,0]:[1,0,0];normal=unit(cross(cross(tangent,ref),tangent));}
      else normal=unit(sub(normal,mul(tangent,dot(normal,tangent))));
      const binormal=cross(tangent,normal),r=Math.max(.008,p[3]);
      return Array.from({length:sides},(_,k)=>{const a=k*TAU/sides;return add(p.slice(0,3),add(mul(normal,Math.cos(a)*r),mul(binormal,Math.sin(a)*r)));});
    });
    rings(label,list,role,{tile});
  }
  // Closed slab around a mid-surface mid(u,v) (u,v in [0,1]) with thickness(u,v). The face nearer the z axis can take
  // its own finish (petal and sail linings); the far face and the rim take `role`.
  function slab(label,mid,thickness,role,{nu=12,nv=8,inner=role,tile=pattern}={}){
    const grid=[],positions=[],uvs=[];
    for(let i=0;i<=nu;i++){grid.push([]);for(let j=0;j<=nv;j++)grid[i].push(mid(i/nu,j/nv));}
    const normalAt=(i,j)=>unit(cross(sub(grid[Math.min(nu,i+1)][j],grid[Math.max(0,i-1)][j]),sub(grid[i][Math.min(nv,j+1)],grid[i][Math.max(0,j-1)])));
    const faces=[[],[]];
    // Texture repeats by true surface length, so the mottle is not stretched along long petals and sails.
    const mj=Math.round(nv/2),lengthU=grid.slice(1).reduce((s,row,i)=>s+Math.hypot(...sub(row[mj],grid[i][mj])),0);
    const lengthV=Math.max(...grid.map(row=>row.slice(1).reduce((s,p,j)=>s+Math.hypot(...sub(p,row[j])),0)));
    for(const side of [1,-1]){
      for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){
        const t=Math.max(.01,thickness(i/nu,j/nv))/2;
        positions.push(...add(grid[i][j],mul(normalAt(i,j),side*t)));uvs.push(i/nu*lengthU/tile,j/nv*lengthV/tile);
      }
    }
    const at=(s,i,j)=>s*(nu+1)*(nv+1)+i*(nv+1)+j;
    for(const s of [0,1])for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
      const q=[at(s,i,j),at(s,i+1,j),at(s,i+1,j+1),at(s,i,j+1)];
      faces[s].push(...(s?[q[0],q[2],q[1],q[0],q[3],q[2]]:[q[0],q[1],q[2],q[0],q[2],q[3]]));
    }
    const rim=[],edge=[];
    for(let i=0;i<nu;i++)edge.push([i,0]);for(let j=0;j<nv;j++)edge.push([nu,j]);
    for(let i=nu;i>0;i--)edge.push([i,nv]);for(let j=nv;j>0;j--)edge.push([0,j]);
    for(let e=0;e<edge.length;e++){
      const [i,j]=edge[e],[i2,j2]=edge[(e+1)%edge.length];
      rim.push(at(0,i,j),at(1,i,j),at(1,i2,j2),at(0,i,j),at(1,i2,j2),at(0,i2,j2));
    }
    // Which face is nearer the axis: compare the mean radial distance of the two sheets.
    const radial=s=>{let sum=0;for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){const p=positions.slice(at(s,i,j)*3,at(s,i,j)*3+3);sum+=Math.hypot(p[0],p[1]);}return sum;};
    const near=radial(0)<radial(1)?0:1;
    emit(label,positions,uvs,[{role:inner,indices:faces[near]},{role,indices:[...faces[1-near],...rim]}]);
  }
  function lens(label,role,center,r,depth=.08,ry=r){loft(label,[[center[2]-depth,r,ry,center[1],center[0]],[center[2],r,ry,center[1],center[0]]],role,{segments:16,steps:1});}
  function finish(root){
    for(const [role,meshes] of parts){
      const merged=Mesh.MergeMeshes(meshes,true,true);merged.name=name+' '+role;merged.parent=root;merged.isPickable=false;
    }
  }
  // `transform` (optional) maps every emitted vertex; set it to rescale a group of parts.
  const api={loft,tube,slab,lens,finish,rings,transform:null};
  return api;
}

// ---------- Vorlon fighter (22 m) ----------
// Radially symmetric: a closed bud of four scooped petals (dorsal, ventral, port, starboard) with glowing linings, four
// long ridged bulges between them, a body that tapers aft to an open drive nozzle, and four trailing tentacles that fork
// at their tips.
export function createVorlonFighter(scene,name='Vorlon fighter'){
  const root=new TransformNode(name,scene),g=createBuilder(scene,name,3.5);
  // Round 3: a fatter, blunter bud (diameter about half the body length, as in the references) over a body that
  // tapers to a visible open nozzle; shorter petals whose aft tips flare well clear of the body.
  // Round 7: the nose between the petal lips is a dark, shadowed recess (the skin's mottle pinched to a star there).
  // Round 9 (canon screen frame, coordinator review): the body is only about 45 % of the 22 m length and slimmer; the
  // tentacles are long thin whips. The bud and body are authored at the earlier size and scaled into place here.
  // Owner decision 2026-11-28: like the transport, the fighter flies tentacles first. It is authored bud-forward (+z) and
  // turned end for end about the vertical axis (flip) as each part is emitted, so the tentacles lead and the bud is the stern.
  const flip=([x,y,z])=>[-x,y,-z];
  g.transform=([x,y,z])=>flip([x*.62,y*.62,z*.68+2.5]);
  g.loft('nose recess',[[8.95,.05,.05],[8.75,.9,.9]],'dark',{segments:24});
  g.loft('body',[[8.75,.9,.9],[8.1,1.6,1.6],[7.3,1.95,1.95],[5.5,2.35,2.35],[3.5,2.5,2.5],[1,2.3,2.3],
    [-1.5,1.95,1.95],[-3.5,1.55,1.55],[-5,1.25,1.25],[-5.45,1.25,1.25]],'skin',{segments:24});
  // Drive nozzle: a raised lip round a recessed glowing throat.
  g.loft('nozzle lip',[[-4.6,1.36,1.36],[-5.2,1.38,1.38],[-5.55,1.3,1.3]],'skin',{segments:24,steps:2});
  // Round 10: the drive ring glows green round its outside too (the lit collar in the canon frame).
  g.loft('drive collar glow',[[-4.95,1.41,1.41],[-5.4,1.4,1.4]],'greenGlow',{segments:24,steps:1});
  g.loft('drive recess',[[-5.552,1.08,1.08],[-5.565,1.08,1.08]],'dark',{segments:24,steps:1});
  g.loft('drive throat',[[-5.565,.8,.8],[-5.575,.8,.8]],'greenGlow',{segments:24,steps:1});
  // Petal profiles along u (bow 0 to stern 1): distance from the axis, half-width, thickness.
  // Round 4: narrower petals (about 55 degrees of arc each) leave open grooves over the ridge bulges, and each petal's
  // blunt front lobe stands clear of the nose so its glowing lining shows, as in the references.
  // Round 5: a little wider again (narrow grooves only) and a fuller, blunter front.
  // Round 6: the front lip curls slightly outward so the glowing lining shows at each petal tip.
  const petal=table([[0,1.75,.8,.18],[.05,2.0,1.3,.34],[.1,2.35,1.68,.44],[.3,2.95,1.9,.55],[.55,3.05,1.45,.5],[.78,3.25,.72,.34],[1,3.75,.05,.08]]);
  for(let p=0;p<4;p++){
    const theta=p*Math.PI/2,r=[Math.cos(theta),Math.sin(theta),0],t=[-Math.sin(theta),Math.cos(theta),0];
    // Petal mid-surface: u runs bow to stern, v across the petal. Scooped: the edges curl in toward the body.
    const zAt=u=>8.9-u*9.9;
    g.slab('petal',(u,v)=>{
      const [rad,half]=petal(u),s=v*2-1;
      return add(mul(r,rad-.5*half*s*s),add(mul(t,half*s),[0,0,zAt(u)-.6*s*s*(1-u)**4]));
    },(u,v)=>petal(u)[2]*Math.sqrt(Math.max(0,1-(v*2-1)**2))+.03,'skin',{nu:24,nv:10,inner:'lining'});
    // Ridged bulge between petals, ending aft in a spike that lifts off the body.
    const q=theta+Math.PI/4;
    g.loft('ridge bulge',[[7.6,.08,.06,1.6],[6.8,.55,.4,2.1],[4.8,.72,.55,2.45],[2.4,.68,.52,2.35],[0,.55,.45,2.1],
      [-1.8,.36,.32,1.9],[-3.0,.16,.16,2.05],[-3.8,.03,.03,2.4]],'skin',{segments:12,theta:q});
  }
  g.transform=flip;
  // Round 8 (canon screen frame): each tentacle leaves the aft body under its bulge, bows outward in a wide arc, then
  // curves back in so all four meet at the glowing drive point astern. Round 9: long, thin whips.
  for(let p=0;p<4;p++){
    const q=Math.PI/4+p*Math.PI/2,bow=p%2?1:1.18;
    const at=(z,rad,side,radius)=>[...add(mul([Math.cos(q),Math.sin(q),0],rad*bow),mul([-Math.sin(q),Math.cos(q),0],side)).slice(0,2),z,radius];
    g.tube('tentacle',[at(1.6,1.1,0,.3),at(.2,1.5,0,.26),at(-1.8,2.3,.1,.2),at(-4.2,2.95,.2,.16),at(-6.8,3.1,0,.13),at(-9.2,2.6,-.15,.1),
      at(-11.2,1.6,-.1,.08),at(-12.6,.6,0,.05),at(-13.15,.18,0,.03)],'skin',{sides:8});
  }
  // A thin glowing channel runs from the drive ring along the axis to the drive point (the canon frame's bright line).
  g.loft('drive channel',[[-1.3,.08,.08],[-7,.06,.06],[-13,.08,.08]],'greenGlow',{segments:8,steps:2});
  g.loft('drive point',[[-12.75,.02,.02],[-13.0,.42,.42],[-13.35,.5,.5],[-13.7,.42,.42],[-13.95,.02,.02]],'focus',{segments:12,steps:2});
  g.finish(root);
  // Tentacles lead, so the exhaust is at the bud (the stern, nose tip at z -8.6); the brakes fire from the forward body.
  root.metadata={driveSockets:[[0,0,-8.9,.6]],brakeSockets:[[-1,0,1.2,.25],[1,0,1.2,.25]],
    maneuverBanks:[[-1.75,0,-4,.3],[1.75,0,-4,.3],[0,1.75,-4,.3],[0,-1.75,-4,.3]]};
  return root;
}

// ---------- Vorlon transport (131 m) ----------
// Flies tentacles first: six bundled lobes run forward into long tapering tentacles (the dorsal and ventral ones are long
// whips); astern is a swollen bulb with two eye tubes and the glowing drive throat, ringed by four blue sail petals that
// open backward past the bulb like a four-leaf clover.
export function createVorlonTransport(scene,name='Vorlon transport',{sails=true}={}){
  const root=new TransformNode(name,scene),g=createBuilder(scene,name);
  // Authored bulb-forward (+z), then turned 180 degrees about the vertical axis so the tentacles lead.
  g.transform=([x,y,z])=>[-x,y,-z];
  g.loft('head',[[61,1,1,1],[59.5,7,5.6,1.5],[56,11,9.5,1.8],[50,14.2,12.4,1.6],[43,15,13.2,1],[36,14.2,12.2,.5],
    [29,12,10.4,0],[22,10.4,9.4,0]],'skin',{segments:28,tile:16});
  // Round 10 (owner correction): the bulb is the STERN and the tentacles point forward. The hull below is authored with the
  // bulb at +z and turned end for end at the end of the build (g.transform). The old mouth at the bulb's tip is now the
  // drive throat at the stern; the hood that overhung it is gone (the petals now ring the bulb).
  g.loft('drive recess',[[59.2,5.4,4.2,0],[60.55,4.6,3.6,0]],'dark',{segments:20,steps:1});
  g.lens('drive throat','drive',[0,0,60.6],3.4,.05,2.6);
  for(const side of [-1,1]){
    // Eye tubes on the brow, angled slightly up and out, with dark open throats.
    g.tube('eye tube',[[side*5.6,9.2,43,2.9],[side*6,10.3,48,2.9],[side*6.3,11,52.6,2.6]],'skin',{sides:16,steps:2});
    g.lens('eye throat','dark',[side*6.32,11.02,52.62],2.05,.12);
  }
  // Core and six bundled lobes, each running aft into a tentacle. Dorsal and ventral tentacles are the longest.
  g.loft('core',[[30,10.5,9.8],[12,9.6,9.2],[-4,7.5,7.2],[-14,4.6,4.4],[-20,1.5,1.5]],'skin',{segments:20});
  // Round 2: the dorsal and ventral lobes run out into long thin whips; the four flank lobes end in shorter pointed fingers.
  for(let i=0;i<6;i++){
    const q=Math.PI/2+i*Math.PI/3,dir=[Math.cos(q),Math.sin(q),0],tan=[-Math.sin(q),Math.cos(q),0];
    const at=(z,rad,side,radius)=>[...add(mul(dir,rad),mul(tan,side)).slice(0,2),z,radius];
    const whip=i===0||i===3;
    g.tube('bundled lobe',whip
      ?[at(30,4.5,0,4.6),at(20,6.4,0,6),at(6,7.1,0,5.6),at(-8,7.4,.4,3.6),at(-20,8,.9,1.9),at(-34,9.4,-1.2,1.1),at(-50,10.6,-2.4,.7),at(-62,11.2,-1,.45),at(-71,11,.6,.08)]
      :[at(30,4.5,0,4.6),at(20,6.4,0,6.2),at(6,7.1,0,6),at(-6,7.2,.4,5),at(-16,7.6,.9,3.8),at(-25,8.2,-.4,2.2),at(-32,8.6,-.9,1),at(-38+(i%2)*3,8.8,-.4,.08)],'skin',{sides:12});
    // Low ridge along the top of each lobe.
    g.tube('lobe ridge',[at(26,10.6,0,.6),at(12,13,0,.9),at(-2,12.8,.3,.8),at(-14,10.6,.8,.4),at(-20,9.3,1,.05)],'skin',{sides:6});
  }
  // Round 2: the sails are radial fins on the four diagonals, centred on the head and long fore and aft, each with a notch
  // midway along its outer edge that splits it into two rounded lobes (the reference flight frame).
  // Round 5 (owner feedback): the sails are petals, not fins. They are hinged on a ring round the hull just behind the head
  // and open backward and outward like a flower blooming toward the stern, splayed 55-70 degrees from the axis. Each is a
  // broad, cupped, ruffled membrane with a notched two-lobed tip; neighbours overlap, so from ahead they read as a corolla
  // round the head and from astern as an open bloom. Alternate petals splay a little more, so overlaps layer cleanly.
  if(sails)for(let p=0;p<4;p++){
    // Round 7 (coordinator): a trumpet bell. Each petal leaves the hinge ring nearly along the hull (30 degrees off the
    // stern axis) and flares outward to about 70 degrees at its rim, averaging the owner's 45-70 degrees, so from the
    // side the sails form a V flaring aft and from astern an open bloom. The profile is integrated along the petal.
    // Round 8 (owner): the hinge ring is at the very rear of the hull, where the lobes become tentacles, and there are
    // exactly four petals with open gaps between them: narrow at the hinge, broad round lobes at the rim (at most about
    // 70 degrees of arc each), so from ahead or astern they read as a four-leaf clover. The backward cupped bell stays.
    // Round 10 (owner correction): the hinge ring sits round the bulb (the stern) and the petals flare past its end.
    const q=Math.PI/4+p*Math.PI/2,splay=p%2?.06:0,lift=0;
    // Round 12 (owner, against the flight frame): hinged at the extreme aft tip of the bulb, the petals stand out almost
    // square to the hull and lean gently FORWARD toward the bow (about 10-30 degrees), cupped so their hollow faces astern.
    // Each outer edge ends in two points with a V-shaped dip between them (a swallowtail), as each blue sail does in the
    // frame. Four petals, at most about 70 degrees of arc each, so open gaps remain between them (the clover from ahead).
    // Authored frame: bulb toward +z, bow toward -z (turned end for end at the end of the build).
    // Round 13: broader petals (wider near the hinge, as the frame's sails are), a shallower V and a slightly firmer lean.
    const lean=u=>.25+.3*u*u+splay;
    const arm=u=>{let r=0,z=0;const n=16;for(let k=0;k<n;k++){const t=(k+.5)/n*u;r+=Math.cos(lean(t))*u/n;z+=Math.sin(lean(t))*u/n;}return [r,z];};
    // u from the hinge (0) to the outer edge (1); v across the petal (0..1).
    g.slab('sail petal',(u,v)=>{
      // Round 14 (owner): broad fan-like membranes wide almost from the root, a span about the body length, two broad
      // rounded lobes with a soft dip, and a gentle ruffle with the side edges cupped toward the bow.
      const s=v*2-1,half=.66*(.72+.28*Math.pow(u,.5)),phi=q+s*half;
      // Owner approved round 14 (rounds 15-16 were reverted).
      const edge=1-.12*Math.exp(-((s/.36)**2))-.3*s**4,length=60*(1-(1-edge)*Math.pow(u,2.2)),[ar,az]=arm(u);
      const ruffle=1.6*u*u*Math.sin(s*5.5+u*4)+lift;
      const radial=6+length*ar+ruffle,z=60-length*az-6*s*s*u+1.2*u*Math.sin(s*9);
      return [Math.cos(phi)*radial,Math.sin(phi)*radial,z];
    },(u,v)=>1.1*(1-u*.6)*Math.sqrt(Math.max(.03,1-(v*2-1)**2))+.15,'sail',{nu:16,nv:18,tile:18});
  }
  g.finish(root);
  // Game frame (after the turn): tentacles forward to z +71, bulb and drive throat astern at z -61.
  root.metadata={driveSockets:[[0,0,-61,3.4]],brakeSockets:[[-7,0,26,1.2],[7,0,26,1.2]],maneuverBanks:[]};
  return root;
}

// ---------- Vorlon planet-killer (about 4 km) ----------
// A laterally bifurcated disc: two lens halves split by a glowing seam, an aft array of gravitic drive pods, two cupped
// petal wings curving forward from the stern, dorsal and ventral blisters, low fin ridges, spikes and sails, and four
// undulating forward tentacles (each flanked by a smaller one) that converge on the weapon focus.
export function createVorlonPlanetKiller(scene,name='Vorlon planet-killer'){
  // A broad glowing seam (the reference's dominant band) and a coarse, dark mottle.
  const root=new TransformNode(name,scene),g=createBuilder(scene,name,520);
  const R=540,L=460,gap=30,crown=80;
  // The reference hull reads long and narrow. planetKillerPoint stretches the authored disc and scales it in flight.
  g.transform=planetKillerPoint;
  const SX=planetKillerStretch.x*planetKillerScale,SZ=planetKillerStretch.z*planetKillerScale;
  const half=side=>{
    const stations=[];
    for(let i=0;i<=16;i++){
      // Round 3: the halves stay thick out toward the rim, so the side profile is a long slab split by the seam.
      const z=-L+i*(2*L)/16,f=Math.sqrt(Math.max(0,1-(z/L)**2)),w=Math.max(6,R*Math.pow(f,.85)),h=Math.max(6,crown*Math.pow(f,.55));
      stations.push([z,w,h]);
    }
    const list=stations.map(([z,w,h])=>Array.from({length:34},(_,k)=>{
      // Upper arc (k 0..24) and a flat underside (k 25..33) at the seam.
      if(k<=24){const a=Math.PI*k/24;return [Math.cos(a)*w,side*(gap+Math.sin(a)*h),z];}
      const t=(k-24)/10;return [-w+2*w*t,side*gap,z];
    }));
    return list;
  };
  g.loft('core seam',Array.from({length:13},(_,i)=>{const z=-L*.98+i*(2*L*.98)/12,f=Math.sqrt(Math.max(0,1-(z/L)**2));return [z,Math.max(4,(R-14)*Math.pow(f,.85)),gap+2];}),'seam',{segments:40,steps:2});
  for(const side of [1,-1]){
    // Lens half: built from explicit rings (upper arc plus flat seam face).
    g.rings('hull half',smoothRings(half(side)),'deepSkin');
    // Blisters, low fin ridges, spikes and a sail on each face.
    for(const [x,z,rx,ry,rz] of [[0,-140,120,46,170],[-250,70,70,30,95],[250,70,70,30,95],[0,200,80,30,90]]){
      const base=side*(gap+crown*Math.pow(Math.max(0,1-(z/L)**2),.8)*Math.pow(Math.max(0,1-(x/R)**2),.5)*.92);
      g.loft('blister',[[z-rz,2,2,base,x],[z-rz*.7,rx*.7,ry*.7,base,x],[z,rx,ry,base,x],[z+rz*.7,rx*.7,ry*.7,base,x],[z+rz,2,2,base,x]],'deepSkin',{segments:20,steps:3});
    }
    for(const x of [-300,-150,150,300])
      g.loft('fin ridge',[[-330,1,1,side*(gap+40),x],[-250,7,22,side*(gap+62),x],[0,8,30,side*(gap+78),x],[200,6,20,side*(gap+60),x],[300,1,1,side*(gap+34),x]],'deepSkin',{segments:8});
    // A few large, irregular spikes leaning aft (not a regular comb).
    for(const [x,z,lean,height] of [[-300,-150,-.4,170],[270,-250,.3,130],[70,300,.1,95]].map(([x,z,l,h])=>[x*side,z,l*side,h])){
      const base=side*(gap+crown*.55);
      g.tube('spike',[[x,base,z,20],[x+lean*40,base+side*height*.35,z-25,13],[x+lean*80,base+side*height*.72,z-60,6],[x+lean*110,base+side*height,z-95,.5]],'deepSkin',{sides:8,steps:2});
    }
    // Sail: a curved, swept fin whose chord narrows toward its tip.
    g.slab('sail fin',(u,v)=>[20*Math.sin(u*Math.PI*.8),side*(gap+crown*.7+u*190),-230+(v-.5)*240*(1-u*.8)-u*140],
      (u,v)=>12*(1-u*.75)*Math.sqrt(Math.max(.05,1-(v*2-1)**2))+1,'deepSkin',{nu:10,nv:8});
  }
  // Stern array of gravitic drive pods.
  for(const x of [-300,-150,0,150,300]){
    const big=x===0?1.25:1;
    g.loft('drive pod',[[-380,10,10,0,x],[-430,58*big,44*big,0,x],[-490,60*big,46*big,0,x],[-530,44*big,34*big,0,x],[-536,40*big,30*big,0,x]],'deepSkin',{segments:18});
    g.lens('drive aperture','drive',[x,0,-537],34*big,1,25*big);
  }
  // Cupped petal wings: from the stern, out and forward, concave toward the hull.
  for(const side of [-1,1]){
    g.slab('petal wing',(u,v)=>{
      // Round 3: lower wings (about the hull's own thickness), so they cup the disc rather than tower over it.
      const s=v*2-1,height=(45+85*Math.sin(Math.min(1,u*1.1)*Math.PI*.9))*s;
      return [side*(470+190*Math.sin(u*Math.PI*.62)-55*s*s),height,-400+u*560];
    },(u,v)=>(24*(1-u*.7))*Math.sqrt(Math.max(.03,1-(v*2-1)**2))+2,'deepSkin',{nu:16,nv:10,inner:'deepSkin'});
  }
  // Forward tentacles: dorsal and ventral pairs, each flanked by a smaller one, converging on the focus.
  const [fx,fy,fz]=planetKillerDesignFocus;
  for(const vertical of [1,-1])for(const side of [-1,1]){
    const main=(x,y)=>[[x,y,L*.62,34],[x*.92,y*1.25,L*.95,30],[x*.7+side*30,y*1.1,L*1.25,24],[x*.45-side*20,y*.8,L*1.5,17],[fx+x*.2,fy+y*.35,L*1.72,9],[fx+x*.08,fy+y*.14,fz-30,2]];
    g.tube('forward tentacle',main(side*170,vertical*42),'deepSkin',{sides:12});
    const small=(x,y)=>[[x,y,L*.55,18],[x*.95,y*1.1,L*.85,15],[x*.78-side*16,y*1.2,L*1.12,11],[x*.5,y*.9,L*1.34,6],[x*.32,y*.6,L*1.5,1]];
    g.tube('flanking tentacle',small(side*290,vertical*30),'deepSkin',{sides:10});
  }
  g.loft('weapon focus',[[fz-26,.5,.5],[fz-14,20,20],[fz,26,26],[fz+14,20,20],[fz+26,.5,.5]],'focus',{segments:16,steps:2});
  g.finish(root);
  const focus=root.getChildMeshes().find(mesh=>mesh.name.endsWith(' focus'));
  // The focus glows only while the scripted weapon charges; a set-piece enables it.
  focus?.setEnabled(false);
  root.metadata={driveSockets:[-300,-150,0,150,300].map(x=>[x*SX,0,-537*SZ,(x===0?36:28)*planetKillerScale]),brakeSockets:[],maneuverBanks:[],weaponFocus:focus??null};
  return root;
}
// Smooth (cosine-eased) lookup in a table of [u, ...values] rows.
function table(rows){
  return u=>{
    const i=Math.max(0,rows.findIndex((row,k)=>k===rows.length-1||rows[k+1][0]>=u)-0);
    const a=rows[Math.min(i,rows.length-2)],b=rows[Math.min(i+1,rows.length-1)];
    const t=b[0]===a[0]?0:Math.max(0,Math.min(1,(u-a[0])/(b[0]-a[0]))),e=(1-Math.cos(t*Math.PI))/2;
    return a.slice(1).map((v,k)=>v+(b[k+1]-v)*e);
  };
}
// Interpolate between explicit rings (point by point) for a smoother hull.
function smoothRings(list,steps=3){
  const out=[];
  for(let r=0;r<list.length-1;r++)for(let s=0;s<steps;s++){
    const t=s/steps;out.push(list[r].map((p,k)=>p.map((v,c)=>v+(list[r+1][k][c]-v)*t)));
  }
  out.push(list.at(-1));return out;
}
