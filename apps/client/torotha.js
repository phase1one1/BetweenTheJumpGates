import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {FresnelParameters} from '@babylonjs/core/Materials/fresnelParameters.js';
import {canvasTexture,tileWave} from './hull-canvas.js';
import {stepped} from './build-queue.js';

// Minbari Torotha-class assault frigate, built from the reference images (2026-12-04).
// The Torotha is a Babylon 5 Wars design: no CGI exists. References (private study copies,
// docs/reviews/evidence/ship-refs/torotha/):
//   mini-top-01  two painted AoG miniatures (BW-218) seen from above, 416x410. The left one is a near-true plan view
//                (403 px nose to tail point after rotating its axis level); the right one is rolled, showing the
//                starboard flank, the flank scales and the near pod's shape. Plan shape authority.
//   mini-01      four unpainted AoG miniatures (FA-2210), black and white, 3q from above: flank scales read as ribs,
//                tail prongs lie roughly in the hull's plane.
// s = fraction of length from the nose (0) to the tail point (1); game length 74 m (the existing envelope).
//
//  feature                    reference (left mini, plan)       measured (px of 403)          ratio of L
//  overall length             nose .. central tail spike        403                           1.000 = 74 m
//  forward hull max width     incl. flank scales, s .30         110                           .27 (core hull .23)
//  waist (neck)               s .45                             60                            .15
//  span across tail pods      s .80 .. .90                      123                           .30
//  tail pod line              pod centres, s .62 .. .91         +-52 px at .65, +-56 at .90  .13 .. .14 off centre
//  tail pod length / diameter s .60 .. .915 / 12 px              --                            .31 L / .03 L
//  notch between pod & spike  black gap apex                    s .76                         .76
//  blade leading edge         spine s .46 -> pod root s .63     concave sweep                  --
//  central bulb / spike       top-01: bulb s .77 .. .90, .094 L wide at .85, with a short lobe each side (+-.035 L,
//                             tips at s .88); spike .92 .. 1
//  flank scales               3-4 ovals per side, s .22 .. .44, each tilted outboard going aft (~25 deg)
//  nose flank tines           top-01 runs at s .10 .. .20, .076 .. .094 L off centre; ridge on the upper flank
//  pod tip blade (polish)     mini-01 flame-like licks: last 15 % of each pod (s .886 .. .936) a flat leaf blade
//                             .0102 L half-width (1.5 m wide), .0042 L half-thick; bent 20 deg aft by the tip (inferred)
// Inferred: the height and the tip curl. No side view exists; the 3q miniature shows a flattened ovoid forward hull and a slim spine.
// Height is .142 L at the hull's widest station (the fan 3D-print model of the miniature measures 500 x 141 x 71 mm,
// i.e. height .142 L, width .28 L, which agrees with the plan width above). The tail blades and the pods' forward
// two thirds lie in the hull's mid plane; the pods' tip curl height is fitted to mini-01, not measured; the forward hull is fuller above than below (dome, mini-01). The scales below the
// mid plane mirror the upper ones (mini-01 shows ribs on the lower flank; the plan view cannot show them).
// Colour: canon Minbari blue-grey with a pearly violet rim, the Tinashi/Sharlin finish (the painted miniature's
// saturated violet-blue is a hobby paint scheme). The miniatures show no markings and no lit ports.
const L=74, Z=s=>L/2-L*s, TILE=5.5;
const lerpTable=(table,x)=>{if(x<=table[0][0])return table[0][1];
  for(let i=1;i<table.length;i++)if(x<=table[i][0]){const [x0,y0]=table[i-1],[x1,y1]=table[i];return y0+(y1-y0)*(x-x0)/(x1-x0);}
  return table.at(-1)[1];};
// Main body half-width and half-height (fractions of L) from the nose through the neck and spine to the tail point.
const BODY_W=[[0,0],[.004,.014],[.012,.024],[.025,.034],[.05,.048],[.075,.057],[.1,.064],[.15,.073],[.2,.083],[.25,.098],
  [.3,.108],[.34,.106],[.38,.096],[.42,.083],[.45,.074],[.5,.064],[.55,.055],[.6,.05],[.68,.045],[.74,.04],[.77,.037],
  [.8,.042],[.83,.047],[.86,.047],[.88,.04],[.9,.024],[.92,.017],[.95,.014],[.98,.01],[.995,.006],[1,0]];
const BODY_H=[[0,0],[.004,.011],[.012,.019],[.025,.027],[.05,.037],[.1,.048],[.15,.055],[.2,.062],[.25,.068],[.3,.071],
  [.35,.067],[.4,.058],[.45,.048],[.5,.039],[.6,.033],[.72,.031],[.77,.034],[.81,.04],[.84,.042],[.87,.036],[.9,.024],
  [.92,.017],[.95,.013],[.98,.009],[.995,.005],[1,0]];
// Monotone cubic (Fritsch-Carlson) through the measured stations: no slope breaks at the stations, so the loft has
// no shading rings, and no overshoot between them.
function smoothTable(table){
  const n=table.length,x=table.map(r=>r[0]),y=table.map(r=>r[1]),d=[];
  for(let i=0;i<n-1;i++)d.push((y[i+1]-y[i])/(x[i+1]-x[i]));
  const m=y.map((_,i)=>i===0?d[0]:i===n-1?d[n-2]:d[i-1]*d[i]<=0?0:(d[i-1]+d[i])/2);
  for(let i=0;i<n-1;i++){if(d[i]===0){m[i]=m[i+1]=0;continue;}
    const al=m[i]/d[i],be=m[i+1]/d[i],h=Math.hypot(al,be);if(h>3){m[i]=3*al/h*d[i];m[i+1]=3*be/h*d[i];}}
  return s=>{if(s<=x[0])return y[0];if(s>=x[n-1])return y[n-1];
    let i=0;while(s>x[i+1])i++;const h=x[i+1]-x[i],u=(s-x[i])/h,u2=u*u,u3=u2*u;
    return (2*u3-3*u2+1)*y[i]+(u3-2*u2+u)*h*m[i]+(-2*u3+3*u2)*y[i+1]+(u3-u2)*h*m[i+1];};
}
const smoothW=smoothTable(BODY_W),smoothH=smoothTable(BODY_H);
const bodyW=s=>L*smoothW(s), bodyH=s=>L*smoothH(s);
// The forward hull is domed: more volume above the mid plane than below it.
const dome=s=>s<.5?.1*Math.sin(Math.PI*Math.min(1,s/.45)):0;
const EXP=2.25;
// Point on the body at station s and angle th (0 = starboard, PI/2 = top).
function bodyPoint(s,th){
  const c=Math.cos(th),d=Math.sin(th),e=2/EXP,w=bodyW(s),h=bodyH(s),k=d>0?1+dome(s):1-dome(s)*.6;
  return [Math.max(w,.001)*Math.sign(c)*Math.abs(c)**e,Math.max(h,.001)*k*Math.sign(d)*Math.abs(d)**e,Z(s)];
}

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};

const finishes=new WeakMap();
function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
// Smooth Minbari shell, no plate seams and no ribbing: soft, low-frequency pearly mottling (wrapped sine sums with
// integer frequencies 1..4 per 5.5 m tile, so it tiles at constant scale). The same field drives colour and normals.
const FIELD=256;
function mottleField(seed){
  const r=seeded(seed),terms=Array.from({length:9},(_,i)=>{
    const a=1+Math.floor(r()*4),b=Math.floor(r()*5)-2,p=r()*6.3;
    return [a,b,tileWave(FIELD,p),tileWave(FIELD,p*1.7),1/(1+i*.35)];
  });
  const f=new Float32Array(FIELD*FIELD);let lo=Infinity,hi=-Infinity;
  for(let y=0;y<FIELD;y++)for(let x=0;x<FIELD;x++){
    let h=0;
    for(const [a,b,wave,swapped,k] of terms)h+=k*wave(a*x+b*y)+.5*k*swapped(b*x+a*y);
    f[y*FIELD+x]=h;lo=Math.min(lo,h);hi=Math.max(hi,h);
  }
  for(let i=0;i<f.length;i++)f[i]=(f[i]-lo)/(hi-lo);
  return f;
}
const fields=new Map();
const fieldFor=seed=>{if(!fields.has(seed))fields.set(seed,mottleField(seed));return fields.get(seed);};
function shell([r0,g0,b0],depth,seed){
  return (ctx,W,H)=>{
    const img=ctx.createImageData(W,H),f=fieldFor(seed);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const k=1-depth*f[(y%FIELD)*FIELD+(x%FIELD)],i=(y*W+x)*4;
      img.data[i]=Math.min(255,r0*k);img.data[i+1]=Math.min(255,g0*k);img.data[i+2]=Math.min(255,b0*k);img.data[i+3]=255;
    }
    ctx.putImageData(img,0,0);
  };
}
function shellNormals(seed,strength){
  return (ctx,W,H)=>{
    const img=ctx.createImageData(W,H),f=fieldFor(seed),at=(x,y)=>f[((y+FIELD)%FIELD)*FIELD+(x+FIELD)%FIELD];
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const dx=(at(x-1,y)-at(x+1,y))*strength,dy=(at(x,y+1)-at(x,y-1))*strength,l=Math.hypot(dx,dy,1),i=(y*W+x)*4;
      img.data[i]=128+127*dx/l;img.data[i+1]=128+127*dy/l;img.data[i+2]=128+127/l;img.data[i+3]=255;
    }
    ctx.putImageData(img,0,0);
  };
}
function torothaFinishes(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const mat=(label,{tex,bump,color,spec=.2,power=32,emissive,rim}={})=>{
    const m=new StandardMaterial(label,scene);
    if(tex)m.diffuseTexture=tex;if(color)m.diffuseColor=Color3.FromHexString(color);
    if(bump)m.bumpTexture=bump;
    m.specularColor=Color3.FromHexString('#8fa6d8').scale(spec);m.specularPower=power;
    if(emissive)m.emissiveColor=Color3.FromHexString(emissive);
    // Pearly sheen: a violet-to-pale-blue rim at grazing angles (Minbari crystal look).
    if(rim){const f=new FresnelParameters();f.leftColor=Color3.FromHexString(rim);f.rightColor=Color3.Black();f.bias=.12;f.power=2.2;
      m.emissiveFresnelParameters=f;}
    m.backFaceCulling=false;
    return m;
  };
  const bump=(seed,k)=>canvasTexture(scene,'Torotha shell normals '+seed,256,256,shellNormals(seed,k),true);
  const materials={
    hull:mat('Torotha blue shell',{tex:canvasTexture(scene,'Torotha shell',256,256,shell([64,118,178],.07,23),true),
      bump:bump(23,.2),spec:.42,power:36,emissive:'#040a1c',rim:'#3c3380'}),
    // Tail blades: a shade lighter, as the fin blades of the Tinashi.
    blade:mat('Torotha tail blades',{tex:canvasTexture(scene,'Torotha blade shell',256,256,shell([60,124,196],.09,37),true),
      bump:bump(37,.2),spec:.45,power:40,emissive:'#06102a',rim:'#6f6fd0'}),
    // Flank scales: pearly, lighter than the shell so they read (mini-top-01 highlights them).
    scales:mat('Torotha pearl scales',{tex:canvasTexture(scene,'Torotha scale shell',128,128,shell([98,146,204],.12,41),true),
      spec:.6,power:48,emissive:'#0a1230',rim:'#8c8ce0'}),
    // Nose tines: a deeper blue-violet than the shell so the slim rods read against it.
    tines:mat('Torotha violet tines',{color:'#3d5a98',spec:.3,power:40,emissive:'#040a1c',rim:'#3a2f7a'}),
  };
  finishes.set(scene,materials);return materials;
}

// The model is authored in game metres (74 m), bow toward +Z.
export const createTorotha=stepped(function*(scene,name){
  const F=torothaFinishes(scene);
  const root=new TransformNode(name,scene);
  const buckets=new Map();
  const bucket=mat=>{if(!buckets.has(mat))buckets.set(mat,{p:[],uv:[],ix:[]});return buckets.get(mat);};
  yield;
  // Smooth surface through rings of points (each ring closed, same count); the seam column is duplicated for UVs.
  // uvf(ringIndex, k/N) -> [u,v]. Faces are wound outward from each ring pair's local axis.
  function surface(mat,rings,uvf,{capStart=false,capEnd=false}={}){
    const b=bucket(mat),base=b.p.length/3,N=rings[0].length;
    rings.forEach((ring,i)=>{for(let k=0;k<=N;k++){b.p.push(...ring[k%N]);b.uv.push(...uvf(i,k/N));}});
    const V=j=>b.p.slice(j*3,j*3+3);
    const centre=ring=>ring.reduce((t,v)=>t.map((x,j)=>x+v[j]/ring.length),[0,0,0]);
    for(let i=1;i<rings.length;i++){
      const c=centre([...rings[i-1],...rings[i]]),al=unit(sub(centre(rings[i]),centre(rings[i-1])));
      for(let k=0;k<N;k++){
        const a0=base+(i-1)*(N+1)+k,a1=a0+1,b0=base+i*(N+1)+k,b1=b0+1;
        for(const [p,q,r] of [[a0,a1,b1],[a0,b1,b0]]){
          const n=cross(sub(V(q),V(p)),sub(V(r),V(p))),m=[0,1,2].map(j=>(V(p)[j]+V(q)[j]+V(r)[j])/3);
          if(Math.hypot(...n)<1e-10)continue;
          const radial=sub(m,c),rad=sub(radial,mul(al,dot(radial,al)));
          b.ix.push(...(dot(n,rad)>0?[p,r,q]:[p,q,r]));
        }
      }
    }
    for(const [i,on,sign] of [[0,capStart,-1],[rings.length-1,capEnd,1]])if(on){
      const ring=rings[i],c=centre(ring),ci=b.p.length/3;b.p.push(...c);b.uv.push(.5,.5);
      const along=mul(unit(sub(centre(rings.at(-1)),centre(rings[0]))),sign);
      for(let k=0;k<N;k++){const p=base+i*(N+1)+k,q=p+1;const n=cross(sub(V(p),c),sub(V(q),c));
        b.ix.push(...(dot(n,along)>0?[ci,q,p]:[ci,p,q]));}
    }
  }
  yield;
  // Tube along a path of points with per-point radius; rings are perpendicular to the local path direction.
  // radius may be a number or [rx, ry] for an elliptic section (rx along `side`, ry along `upHint` x tangent).
  function tube(mat,path,radii,sides,upHint=[0,1,0]){
    const rings=path.map((p,i)=>{
      const t=unit(sub(path[Math.min(i+1,path.length-1)],path[Math.max(i-1,0)]));
      let u=unit(cross(upHint,t));if(Math.hypot(...cross(upHint,t))<1e-6)u=unit(cross([1,0,0],t));
      const w=cross(t,u),[rx,ry]=Array.isArray(radii[i])?radii[i]:[radii[i],radii[i]];
      return Array.from({length:sides},(_,k)=>{const a=k*2*Math.PI/sides;
        return add(p,add(mul(u,Math.cos(a)*Math.max(rx,.001)),mul(w,Math.sin(a)*Math.max(ry,.001))));});
    });
    let run=0;const v=path.map((p,i)=>(run+=i?Math.hypot(...sub(p,path[i-1])):0));
    const around=Math.max(1,Math.round(2*Math.PI*Math.max(...radii.flat())/TILE));
    surface(mat,rings,(i,q)=>[q*around,v[i]/TILE]);
  }
  const S=[-1,1];

  yield;
  // Main body: one loft from the rounded nose through the forward hull, the neck, the spine and the central bulb to
  // the tail spike (mini-top-01 plan widths). 24 points round each superellipse section; the seam runs along the keel.
  const bodyS=[0,.002,.005,.01,.016,.025,.035,.05,.065,.08,.1,.125,.15,.175,.2,.225,.25,.275,.3,.325,.35,.375,.4,.425,
    .45,.475,.5,.55,.6,.65,.7,.74,.77,.79,.81,.83,.85,.87,.885,.9,.91,.92,.935,.95,.965,.98,.99,1];
  const SEG=24;
  const bodyRing=s=>Array.from({length:SEG},(_,k)=>bodyPoint(s,-Math.PI/2+k*2*Math.PI/SEG));
  const bodyRings=bodyS.map(bodyRing);
  const around=bodyRings.map(r=>{let p=0;for(let k=0;k<SEG;k++)p+=Math.hypot(...sub(r[(k+1)%SEG],r[k]));return Math.max(1,Math.round(p/TILE));});
  yield;
  // Seen end-on, the wrapped UVs stack the mottling into rings round the nose and tail, so both ends take a planar
  // (x, y) projection instead: the forward hull through its shoulders (s 0 .. .45, everything that shows head-on or
  // from astern round the waist), blending back to the wrapped UVs over s .45 .. .60, and the stern from s .86, blending
  // in over s .74 .. .86. The planar coordinates are spread (NOSE_SPREAD), so the mottling fades toward the poles, and
  // each blend's v counts from its own start station, so it adds no sweep of its own (blended from the absolute v,
  // it swept about 6.7 tiles across the nose face: the rings). Between s .60 and .74 the UVs are unchanged.
  const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
  const poleW=s=>s<.6?1-smooth((s-.45)/.15):smooth((s-.74)/.12);
  yield;
  // NOSE_DEPTH mixes a little of the length into the nose projection, so the shoulders seen from above don't streak.
  const NOSE_SPREAD=.5,NOSE_DEPTH=.3;
  surface('hull',bodyRings,(i,q)=>{const s=bodyS[i],w=poleW(s),k=Math.round(q*SEG)%SEG,p=bodyRings[i][k],sp=NOSE_SPREAD,A=around[i],
    s0=s<.6?.45:.86,dz=NOSE_DEPTH*Math.abs(Z(s0)-Z(s))*NOSE_SPREAD/TILE;
    return [q*A*(1-w)+(p[0]*sp/TILE+3+dz)*w,-Z(s)/TILE*(1-w)+(p[1]*sp/TILE+(s<.6?7:11)-Z(s0)/TILE+dz)*w];});
  yield;
  // Short lateral lobes beside the aft bulb, ending in small tips at s .88-.895 (top-01 stern close-up).
  for(const sx of S){
    const LOBE=[[.765,.026,.002],[.78,.029,.009],[.81,.033,.0135],[.84,.035,.014],[.865,.036,.011],[.88,.037,.006],[.895,.038,.0012]];
    tube('hull',LOBE.map(([s,x])=>[sx*L*x,0,Z(s)]),LOBE.map(([,,r])=>[L*r,L*r*.85]),12);
  }

  yield;
  // Tail pods: long cigars on lines slightly diverging aft (+-.125 L at s .62 to +-.14 L at .91), each ending in a
  // tapering tip (mini-top-01 plan). Lens-round section, 16 sides.
  const POD_R=[[.6,0],[.603,.006],[.612,.011],[.63,.015],[.67,.0175],[.72,.018],[.78,.0175],[.81,.017],[.835,.016],
    [.855,.015],[.875,.0135]];
  yield;
  // The last 15 % of each pod (s .886 .. .936) flattens into a leaf blade about 1.5 m wide and thin, a flame-like
  // lick (mini-01); [s, half-width, half-thickness] as fractions of L.
  const BLADE0=.886,BLADE1=.936;
  for(const t of [0,.1,.2,.32,.45,.58,.7,.8,.88,.94,.98,1]){
    const s=BLADE0+(BLADE1-BLADE0)*t,r0=.0124;
    const w=t<.2?r0+(.0102-r0)*t/.2:t<.7?.0102:.0102*Math.sqrt(Math.max(0,1-Math.min(1,(t-.7)/.3)**1.6));
    const h=t<.35?r0*.9+(.0042-r0*.9)*(t/.35)**.8:.0042*Math.sqrt(Math.max(0,1-((t-.35)/.65)**2));
    POD_R.push([s,w,h]);
  }
  yield;
  // The aft third sweeps up out of the mid plane and the tip curls up and aft: about .10 L (7 m) above the mid plane
  // at the tip (mini-01: all four miniatures show two flame-like tips rising at the stern's aft corners). Over the
  // blade the curl bends progressively aft, 20 degrees by the tip, so the lick trails rather than stands up.
  const podY0=s=>s<=.8?0:L*.1*((s-.8)/.136)**2.2;
  const podX=s=>L*(.125+(.14-.125)*(s-.62)/(.91-.62));
  const BEND=20*Math.PI/180;
  const podPoint=(sx,s)=>{const p=[sx*podX(s),podY0(s),Z(s)];if(s<=BLADE0)return p;
    const o=[sx*podX(BLADE0),podY0(BLADE0),Z(BLADE0)],u=(s-BLADE0)/(BLADE1-BLADE0),a=BEND*u**1.5,c=Math.cos(a),d=Math.sin(a);
    // Rotate about the blade root in the y-z plane, turning the up-and-aft tangent toward aft (-Z).
    const dy=p[1]-o[1],dz=p[2]-o[2];return [p[0],o[1]+dy*c+dz*d,o[2]+dz*c-dy*d];};
  const podY=s=>podPoint(1,s)[1];
  for(const sx of S){
    const path=POD_R.map(([s])=>podPoint(sx,s));
    tube('hull',path,POD_R.map(([,r,h])=>h==null?[L*r,L*r*.9]:[L*r,L*h]),16);
  }
  yield;
  // Tail blades: thin lens plates from inside the spine out to the pods. The leading edge sweeps concavely from the
  // neck (s .46) to the pod root (s .63); the trailing edge runs nearly straight across at the notch apex (s .74) and
  // sweeps aft into the pod in a fillet (to s .80), framing the black notch between each pod and the central spike (mini-top-01).
  const BT=[0,.15,.3,.45,.6,.75,.88,1];
  for(const sx of S){
    const rings=BT.map(t=>{
      const x=L*(.03+(.125-.03)*t),le=.455+(.635-.455)*t**1.35,te=.735+.07*t**3,half=L*(.0085-.0035*t);
      const zc=(Z(le)+Z(te))/2,hc=(Z(le)-Z(te))/2;
      return Array.from({length:12},(_,k)=>{const a=k*2*Math.PI/12,c=Math.cos(a),d=Math.sin(a);
        // Rounded leading edge, sharper trailing edge: the thickness peaks a third of the chord back.
        const z=zc+hc*c,th=half*Math.sqrt(Math.max(0,1-c*c))*(c>0?1:.75);
        return [sx*x,d*th,z];});
    });
    surface('blade',rings,(i,q)=>[q*4,L*(.03+(.125-.03)*BT[i])/TILE]);
  }

  yield;
  // Flank scales: four overlapping ovals per side on the forward hull's shoulders, s .25 .. .44; each oval's aft end
  // lies outboard of its fore end (tilted ~25 deg in plan, mini-top-01) and they wrap down the flank as ribs (mini-01).
  const SCALES=[[.24,.26,.05,.016,.016],[.295,.22,.068,.022,.021],[.355,.14,.062,.02,.019],[.41,.05,.052,.017,.016]];
  for(const sx of S)for(const [s,th0,len,wid,rise] of SCALES)for(const lift of [1,-1]){
    // One oval above and one below the mid plane; the lower ones are a little smaller (mini-01 flank ribs).
    const th=lift>0?th0*.6+.14:-(th0*.6+.06),k=lift>0?1:.85;
    const ang=sx>0?th:Math.PI-th;
    const p=bodyPoint(s,ang),pf=bodyPoint(s-.01,ang),pu=bodyPoint(s,ang+.05);
    const tAlong=unit(sub(pf,p)),tAround=unit(sub(pu,p)),n=unit(cross(tAlong,tAround));
    const out=dot(n,[p[0],p[1],0])>0?n:mul(n,-1);
    // Tilt the oval's long axis outward-aft by about 25 degrees in the tangent plane.
    const tilt=.44*(sx>0?1:-1)*(lift>0?1:-1),ax=unit(add(mul(tAlong,Math.cos(tilt)),mul(tAround,Math.sin(tilt))));
    const bx=unit(cross(out,ax)),c0=add(p,mul(out,-rise*L*.35*k));
    const steps=[-1,-.92,-.75,-.5,-.2,.15,.5,.78,.94,1];
    const rings=steps.map(t=>{const r=Math.sqrt(Math.max(0,1-t*t)),c=add(c0,mul(ax,t*len*L*k));
      return Array.from({length:12},(_,j)=>{const a=j*2*Math.PI/12;
        return add(c,add(mul(bx,Math.cos(a)*wid*L*k*Math.max(r,.02)),mul(out,Math.sin(a)*rise*L*k*Math.max(r,.02))));});});
    surface('scales',rings,(i,q)=>[q,steps[i]]);
  }

  yield;
  // Nose tines: a slim rod on each flank, rooted in the shoulder (s .22) and running forward just off the hull at
  // about .082 L from the centre line to a point at s .105, with a knob at s .135 where a short strut ties it to the
  // hull; nothing projects past the nose outline (top-01: the tine runs show at s .10 .. .20 only). A low ridge runs
  // along the upper flank, s .05 .. .20 (mini-top-01 nose close-up).
  for(const sx of S){
    const TINE=[[.23,.074],[.2,.081],[.17,.083],[.145,.082],[.135,.081],[.125,.08],[.115,.078],[.105,.075]];
    const path=TINE.map(([s,x])=>[sx*L*x,-L*.004,Z(s)]);
    const r=TINE.map(([s])=>L*(s>.19?.0058:s>.14?.0046:s>.12?.0062:s>.11?.0035:.0008));
    tube('tines',path,r,10);
    const knob=[sx*L*.081,-L*.004,Z(.135)],foot=bodyPoint(.135,sx>0?-.08:Math.PI+.08);
    tube('tines',[add(foot,[-sx*L*.006,0,0]),add(foot,mul(sub(knob,foot),.5)),knob],[L*.003,L*.0028,L*.0028],8,[0,0,1]);
    // Low ridge on the upper flank: a half-sunk rounded rib following the hull surface at .7 of the half-width.
    const rs=[.045,.06,.08,.1,.12,.14,.16,.18,.2,.215];
    const ridge=rs.map(s=>bodyPoint(s,sx>0?.62:Math.PI-.62));
    tube('scales',ridge,rs.map((s,i)=>i===0||i===rs.length-1?L*.001:L*.0038),8);
  }

  yield;
  // Sockets for drive plumes, bow braking jets and maneuvering banks (ship-effects.js), in root metres.
  const driveSockets=[[0,0,Z(1)-.3,1.4]];
  const brakeSockets=S.map(sx=>[sx*L*.03,0,Z(.012),.8]);
  const maneuverBanks=[];
  for(const sx of S)maneuverBanks.push([sx*(bodyW(.2)+.3),0,Z(.2),1],[sx*(podX(.84)+L*.016),podY(.84),Z(.84),.9]);

  yield;
  // One mesh per finish.
  for(const [mat,{p,uv,ix}] of buckets){
    const data=new VertexData();data.positions=p;data.uvs=uv;data.indices=ix;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);
    // Weld normals across duplicated seam columns and collapsed tips (same point within 3 mm), so seams don't show.
    const groups=new Map(),n=data.normals;
    for(let i=0;i<p.length/3;i++){const key=p.slice(i*3,i*3+3).map(v=>Math.round(v/.003)).join(',');
      if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);}
    for(const ids of groups.values())if(ids.length>1){
      const sum=unit(ids.reduce((t,i)=>add(t,n.slice(i*3,i*3+3)),[0,0,0]));
      for(const i of ids)n.splice(i*3,3,...sum);}
    yield;
    const mesh=new Mesh(name+' '+F[mat].name,scene);data.applyToMesh(mesh);
    mesh.material=F[mat];mesh.isPickable=false;mesh.parent=root;
  }
  root.metadata={driveSockets,maneuverBanks,brakeSockets};
  return root;
});
