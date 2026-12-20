import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {scaleHullGeometry} from './hull-scale.mjs';

// Original editable mesh, interpreted from the reference views listed in
// docs/reviews/white-star.md (2026-11-26 rebuild: pearl hull, swept arched wings,
// wingtip pods with aft drives, leaf tail blades). +Z bow, 60 m before the
// shared spatial scale is applied to geometry, mounts and collision boxes.
const surfaces=new WeakMap();
const size=512;
// Periodic over the texture so lofts can wrap their UVs a whole number of times.
function marking(x,y){
  const u=x*Math.PI*2/size,v=y*Math.PI*2/size;
  const warp=Math.sin(2*u+3*v)+.6*Math.sin(4*v-3*u+1.3);
  const a=Math.sin(3*u+2*v+warp*1.7)+.7*Math.sin(5*u-4*v+warp*1.2+.6)+.45*Math.sin(9*u+7*v+warp*2.1);
  const b=.28*Math.sin(11*u-8*v+warp*2.6)+.14*Math.sin(15*v+13*u+warp*1.9);
  return a+b;
}
function finishes(scene){
  if(surfaces.has(scene))return surfaces.get(scene);
  // Pearl-silver base with flowing violet and blue organic markings. Generated in
  // code; no pixels or textures from the reference artwork are incorporated.
  const skin=new DynamicTexture('White Star pearl and violet growth',size,scene,true);
  const ctx=skin.getContext(),image=ctx.createImageData(size,size);
  const smooth=(a,b,t)=>{const k=Math.max(0,Math.min(1,(t-a)/(b-a)));return k*k*(3-2*k);};
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const f=marking(x,y);
    const mark=smooth(.12,.4,f);            // violet island
    const core=smooth(.75,1.4,f);          // deeper heart of the island
    const rim=Math.exp(-((f-.16)**2)/.01); // thin blue edge where pearl meets violet
    const grain=4*Math.sin(x*1.9+y*.7)*Math.sin(y*1.3-x*.4);
    const sheen=10*Math.sin((x+y)*Math.PI/size*4);
    let r=226+sheen+grain,g=228+sheen+grain,bl=238+sheen*.6+grain;
    r+=(112-r)*mark;g+=(78-g)*mark;bl+=(214-bl)*mark;
    r+=(74-r)*core*.75;g+=(46-g)*core*.75;bl+=(168-bl)*core*.75;
    r+=(120-r)*rim*.55*(1-core);g+=(150-g)*rim*.55*(1-core);bl+=(250-bl)*rim*.55*(1-core);
    const i=(x+y*size)*4;
    image.data[i]=r;image.data[i+1]=g;image.data[i+2]=bl;image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);skin.update(false);
  skin.wrapU=skin.wrapV=DynamicTexture.WRAP_ADDRESSMODE;
  skin.anisotropicFilteringLevel=4;
  const material=(name,hex)=>{
    const m=new StandardMaterial('White Star '+name,scene);
    m.diffuseColor=Color3.FromHexString(hex);m.specularColor=new Color3(.2,.2,.24);m.specularPower=40;
    return m;
  };
  const pearl=material('pearl hull with violet growth','#ffffff');pearl.diffuseTexture=skin;
  pearl.specularColor=new Color3(.42,.42,.5);pearl.specularPower=56;
  // Dark, slightly glossy recesses: gills, eye sockets, head slot, slit windows and barrels.
  const dark=material('dark recesses, gills and barrels','#1c1a26');dark.specularColor=new Color3(.34,.34,.42);dark.specularPower=72;
  const light=material('pale running light','#f4eccf');light.emissiveColor=new Color3(.55,.52,.4);
  const emitter=material('green neutron aperture','#9be38c');emitter.emissiveColor=new Color3(.25,.55,.15);
  const drive=material('violet white drive throats','#d8d4ff');drive.emissiveColor=new Color3(.62,.6,.95);
  const result={pearl,dark,light,emitter,drive};surfaces.set(scene,result);return result;
}

// Stations [d,halfWidth,halfHeight,y,x]. Catmull-Rom interpolation between stations gives
// compound curvature. With axis 'x' a station is [x,halfChord,halfThickness,y,zCentre]
// and the loft runs spanwise, which is how the wings and arches are built.
export function createWhiteStar(scene,name='White Star'){
  const root=new TransformNode(name,scene),materials=finishes(scene),parts=new Map();
  // Drive sockets: central aft throat and the two wingtip pod throats (pod tails glow, as in the
  // reference rear view). Brake and manoeuvre sockets sit on the head and on the swept wings.
  root.metadata={driveSockets:[[0,-.75,-18.8,1.15],[-14,-.78,-5.9,.95],[14,-.78,-5.9,.95]],
    brakeSockets:[[-1.6,-.4,26,.45],[1.6,-.4,26,.45]],
    maneuverBanks:[[-2.15,.75,18.5,.6],[2.15,.75,18.5,.6],[-9.4,.25,-2.2,.62],[9.4,.25,-2.2,.62]]};
  function skin(label,stations,role='pearl',{axis='z',side=1,segments=18,caps=true,steps=5,tile=15}={}){
    const rings=[];
    for(let n=0;n<stations.length-1;n++)for(let step=0;step<steps;step++){
      const t=step/steps,p0=stations[Math.max(0,n-1)],p1=stations[n],p2=stations[n+1],p3=stations[Math.min(stations.length-1,n+2)];
      rings.push(p1.map((_,k)=>.5*((2*p1[k])+(-p0[k]+p2[k])*t+
        (2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t)));
    }
    rings.push(stations.at(-1));
    // Wrap the periodic skin a whole number of times around the widest section.
    const girth=Math.max(...rings.map(([,w,h])=>Math.PI*(Math.abs(w)+Math.abs(h))));
    const wraps=Math.max(1,Math.round(girth/tile));
    const p=[],uv=[],ix=[];let along=0;
    for(let r=0;r<rings.length;r++){
      const [d,w,h,y=0,x=0]=rings[r];
      if(r)along+=Math.hypot(d-rings[r-1][0],y-(rings[r-1][3]??0),x-(rings[r-1][4]??0));
      for(let k=0;k<=segments;k++){
        // Start at the underside so the single UV seam faces down.
        const a=-Math.PI/2+k*Math.PI*2/segments,c=Math.cos(a),s=Math.sin(a);
        const xx=axis==='x'?side*d:x+c*Math.max(.012,w),zz=axis==='x'?x+c*Math.max(.012,w):d;
        const yy=y+s*Math.max(.012,h);
        p.push(xx,yy,zz);uv.push(along/tile+(axis==='x'?.37:0)+(side<0?.5:0),k/segments*wraps);
        if(r&&k){const j=r*(segments+1)+k;ix.push(j-segments-2,j-1,j,j-segments-2,j,j-segments-1);}
      }
    }
    if(caps)for(const row of [0,rings.length-1])for(let k=1;k<segments-1;k++){
      const j=row*(segments+1);if(row)ix.push(j,j+k+1,j+k);else ix.push(j,j+k,j+k+1);
    }
    // Outward-facing winding: the fore-aft lofts (and the +X wing) come out inside-out from the ring
    // order above, which showed the far inner wall (a see-through hull) from behind with culling on.
    if(axis==='z'||side===1)ix.reverse();
    const data=new VertexData();data.positions=p;data.indices=ix;data.uvs=uv;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);
    const mesh=new Mesh(label,scene);data.applyToMesh(mesh);mesh.material=materials[role];mesh.isPickable=false;
    if(!parts.has(role))parts.set(role,[]);parts.get(role).push(mesh);return mesh;
  }
  const lens=(label,role,[x,y,z],r,depth=.06,ry=r)=>skin(label,[[z-depth,r,ry,y,x],[z,r,ry,y,x]],role,{segments:12,steps:1});

  // Long slender keel: down-curving beak, a tall bulbous cranial head that swells above and
  // behind the bow, pinched neck, broad mid body that carries the wing roots, then a taper to the
  // central drive between the tail blades.
  skin('central keel',[[30,.03,.03,-.82,0],[29.3,.3,.26,-.74,0],[28,.66,.55,-.55,0],[26.2,1.18,1.0,-.12,0],
    [23.8,2.15,1.85,.72,0],[21,2.45,2.3,1.1,0],[18.4,2.3,2.15,1.05,0],[16.2,1.6,1.5,.66,0],[13,1.3,1.1,.42,0],[7,1.95,1.35,.38,0],[2,2.45,1.5,.35,0],
    [-3,2.55,1.5,.25,0],[-8,2.25,1.32,.1,0],[-12.5,1.65,.98,-.1,0],[-16.5,1.05,.78,-.4,0],[-18.9,.62,.6,-.72,0]],
    'pearl',{segments:22});
  // Cranial lobe: the head swells above and behind the beak, as in the reference profile.
  skin('cranial dome',[[25.8,.1,.08,.9,0],[24.2,1.25,.95,1.75,0],[21.8,1.85,1.4,2.15,0],[19.2,1.9,1.38,2.1,0],
    [16.6,1.4,1.0,1.7,0],[14.2,.35,.25,1.3,0]],'pearl',{segments:22});
  // Raised crest: rises from the brow of the cranial head, runs back over the bridge and flows
  // into the thin dorsal spine.
  skin('dorsal bridge crest',[[23.2,.05,.05,3.25,0],[21.6,.3,.35,3.42,0],[19.6,.38,.45,3.55,0],[17.5,.36,.42,3.25,0],
    [14.5,.45,.48,2.5,0],[11.5,.68,.66,2.4,0],[8.5,.88,.92,2.62,0],[6,.92,.98,2.85,0],
    [2.5,.68,.72,2.55,0],[-1,.3,.32,1.95,0],[-3.5,.05,.05,1.5,0]],'pearl',{segments:16});
  skin('dorsal spine fin',[[3,.06,.08,2.9,0],[-1,.16,.7,3.05,0],[-5,.14,.85,3.25,0],[-9,.08,.5,3.55,0],[-12,.02,.04,3.8,0]],
    'pearl',{segments:10});
  // Head face: no glazing. Two dark oval eye sockets either side of a dark face plate, a thin pale
  // running light between them, and a dark slot with pale cross-ribs along the top of the head.
  skin('face plate',[[25.1,.2,.32,.6,0],[25.75,.26,.36,.58,0],[26.25,.14,.2,.48,0]],'dark',{segments:12});
  skin('running light',[[-.78,.06,.035,1.16,25.62],[0,.07,.04,1.2,25.78],[.78,.06,.035,1.16,25.62]],'light',{axis:'x',side:1,segments:8,steps:1});
  skin('head top slot',[[26.5,.05,.04,.72,0],[25.6,.15,.08,1.42,0],[24.6,.17,.09,2.28,0],[23.6,.15,.08,2.92,0],[22.6,.05,.04,3.28,0]],'dark',{segments:10});
  for(const [z,y] of [[25.4,1.62],[24.5,2.36],[23.6,2.96]])
    skin('head slot rib',[[-.24,.06,.05,y+.04,z],[.24,.06,.05,y+.04,z]],'pearl',{axis:'x',side:1,segments:8,steps:1});
  // Ventral keel blade under the wing roots; the optional ventral turret seats on its edge.
  skin('ventral keel blade',[[13,.06,.06,-.75,0],[8,.42,.75,-1.55,0],[3,.55,1.15,-2.2,0],[-2,.5,1.2,-2.25,0],
    [-7,.3,.85,-1.85,0],[-11,.04,.05,-1.1,0]],'pearl',{segments:12});
  // Chin projector for the main neutron beam (muzzle [0,-1,29.8]).
  skin('ventral neutron projector',[[23.5,.1,.1,-.55,0],[25.5,.48,.36,-.78,0],[28.2,.34,.26,-.95,0],[29.75,.2,.15,-1,0]],'dark',{segments:12});
  lens('neutron aperture','emitter',[0,-1,29.82],.19,.06,.14);
  lens('central drive throat','drive',[0,-.75,-18.8],.5,.08,.42);

  for(const side of [-1,1]){
    const X=v=>side*v;
    // Wing height falls from the root to the pod: seen from astern the two wings form one
    // continuous crescent arch over the drives, as in the reference rear view.
    const archY=x=>1.5-2.3*Math.pow(Math.max(0,(x-1.4)/12),2.1);
    // Broad swept membrane. Its root is aft on the body and it sweeps out and forward to the pod.
    // The root is sunk into the hull (extra inboard station, root centre lowered) so no flat end or
    // edge shows where the wing meets the body; the wing blends back to the arch by x=4.
    if(side===1){
      // One loft straight across the centreline (both wings are a single mirrored mesh), so there is
      // no joint, cap or overlapping surface where the halves meet on top of the body.
      const half=[[1.5,5.6,.62,archY(1.5)-.25,-8.4],[4,5.1,.54,archY(4),-6.5],[7,4.5,.46,archY(7),-3.6],
        [9.5,3.7,.38,archY(9.5),-1.0],[11.8,2.7,.33,archY(11.8),1.4],[13.4,1.9,.3,archY(13.4),2.9]];
      // A single centre station (symmetric, so the spline is level there) avoids a sharp V crease.
      skin('swept crescent wing',[...[...half].reverse().map(([d,...r])=>[-d,...r]),[0,5.2,.6,1.05,-8.8],...half],
        'pearl',{axis:'x',side:1,segments:14,steps:5});
    }
    // Thin forward arch; the open window between it and the crescent shows space through the wing.
    skin('forward wing arch',[[1.3,1,.36,archY(1.3)+.05,9.9],[4,.8,.3,archY(4),9.3],[7,.68,.27,archY(7),8.3],
      [10,.64,.27,archY(10),6.9],[12.9,.72,.3,archY(12.9),5.6]],'pearl',{axis:'x',side,segments:12});
    // Wingtip pod: blunt gun nose forward, swelling body, open aft drive throat.
    skin('wingtip pod',[[7.4,.05,.05,-.42,X(14)],[6.9,.42,.4,-.48,X(14)],[5,.7,.66,-.6,X(14)],[1,.85,.8,-.7,X(14)],
      [-3,.78,.74,-.76,X(14)],[-5.85,.56,.54,-.78,X(14)]],'pearl',{segments:16,caps:false});
    lens('wingtip drive throat','drive',[X(14),-.78,-5.88],.53,.05,.5);
    // Long blade tail running aft of the pod, outboard and up, so the plume stays clear of it.
    skin('wingtip tail blade',[[-1.5,.1,.3,-.12,X(14.3)],[-5,.12,.36,-.04,X(14.42)],[-9,.08,.22,.02,X(14.48)],[-12.6,.02,.03,.06,X(14.5)]],
      'pearl',{segments:10});
    skin('wingtip ventral fin',[[2.5,.08,.08,-1.25,X(13.95)],[-.5,.1,.5,-1.62,X(13.95)],[-4,.07,.34,-1.55,X(13.95)],[-6.6,.02,.03,-1.3,X(13.95)]],
      'pearl',{segments:10});
    // Fusion emitter barrel on top of the pod nose (wing pulse muzzle [±14,-.2,7]).
    skin('pod emitter barrel',[[3.5,.2,.17,-.22,X(14)],[6.95,.15,.13,-.2,X(14)]],'dark',{segments:10});
    lens('pod emitter lens','emitter',[X(14),-.2,7.02],.11,.04);
    // Aft tail blades: thin vertical leaves that droop below the keel and close to a point.
    skin('aft tail blade',[[-9,.14,.3,.2,X(2)],[-12.5,.3,1.75,-.45,X(2.5)],[-16.5,.34,2.75,-1.3,X(2.85)],
      [-20.5,.28,2.45,-1.55,X(3.05)],[-24.5,.18,1.45,-1.05,X(3.12)],[-28.3,.06,.38,-.35,X(3.08)],[-30,.01,.01,-.1,X(3.05)]],
      'pearl',{segments:12});
    // Small dorsal horns curving out and up from the aft body (the upper spines in the rear view).
    skin('dorsal horn',[[-2.5,.12,.22,1.05,X(1.5)],[-6.5,.13,.24,1.85,X(2.9)],[-10.5,.08,.15,2.7,X(4.3)],[-13.8,.02,.03,3.2,X(5.2)]],
      'pearl',{segments:10});
    // Cranial gill beds with pale ribs and the forward fusion emitters above them ([±2,2.4,22]).
    skin('eye socket',[[24.7,.14,.1,1.06,X(1.02)],[25.2,.4,.24,1.04,X(1.06)],[25.65,.33,.2,.98,X(.96)],[25.85,.1,.06,.94,X(.88)]],'dark',{segments:14});
    skin('upper slit window',[[23.6,.04,.04,2.1,X(1.4)],[22.2,.09,.11,2.42,X(1.8)],[20.2,.09,.11,2.5,X(1.9)],[18.2,.08,.1,2.36,X(1.78)],[16.9,.03,.03,2.1,X(1.38)]],'dark',{segments:10});
    skin('head gill bed',[[16.8,.08,.2,.75,X(1.8)],[19,.18,.62,1.0,X(2.33)],[22,.17,.58,.9,X(2.3)],[25,.06,.14,.35,X(1.6)]],'dark',{segments:10});
    for(let i=0;i<4;i++){
      const z=18+i*1.2,w=[2.36,2.45,2.43,2.3][i];
      skin('head gill rib',[[z,.2,.6,.98,X(w)],[z+.2,.2,.6,.98,X(w)]],'pearl',{segments:8,steps:1});
    }
    skin('forward emitter housing',[[19.6,.12,.12,2.5,X(1.5)],[20.9,.24,.2,2.25,X(1.85)],[22.35,.18,.15,2.38,X(2)]],'dark',{segments:10});
    lens('forward emitter lens','emitter',[X(2),2.36,22.37],.12,.04);
    skin('lateral sensor stripe',[[5.5,.06,.08,.45,X(2.3)],[8,.08,.11,.55,X(2.05)],[11,.04,.07,.62,X(1.5)]],'emitter',{segments:8});
  }
  for(const [role,meshes] of parts){
    const merged=Mesh.MergeMeshes(meshes,true,true);merged.name=name+' '+role;merged.parent=root;merged.isPickable=false;
  }
  return scaleHullGeometry(root,'white-star');
}
