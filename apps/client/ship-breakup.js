import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {BoundingInfo} from '@babylonjs/core/Culling/boundingInfo.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {visualBlastRadius} from '../../packages/sim/ship-blast.mjs';
import {REACTOR_FIRE_LIFE,REACTOR_SPARKS_PER_LOBE,reactorFireballs,wreckRandom} from '../../packages/sim/wreck-fireballs.mjs';
import {CAPITAL_LIFE,createCapitalBreakup} from './capital-breakup.js';
import {createShortShipBreakup,shortBreakupLife} from './short-ship-breakup.js';

const clamp=value=>Math.max(0,Math.min(1,value));

// Pack each spray into a single draw. Its particles have independent paths and
// lifetimes, sampled from event time so joining midway shows the same breakup.
function ejecta(root,count,radius,random,material,stretch=1) {
  const scene=root.getScene(),mesh=new Mesh('incandescent hull splinters',scene);
  const points=new Float32Array(count*12),colors=new Float32Array(count*16),indices=[],particles=[];
  for(let i=0;i<count;i++){
    const z=random()*2-1,angle=random()*2*Math.PI,r=Math.sqrt(1-z*z);
    const dir=new Vector3(r*Math.cos(angle),z,r*Math.sin(angle));
    const side=Vector3.Cross(dir,Vector3.Up()).normalize();
    particles.push({dir,side,reach:.18+.65*random(),width:.0013+.0035*random(),tail:.028+.102*random(),
      start:(.03+random()*.25)*stretch,life:(.62+random()*1.12)*stretch,spin:(random()-.5)*9});
    const n=i*4;indices.push(n,n+1,n+2,n,n+2,n+3);
    colors.set([1,1,.82,1, 1,.72,.28,1, .62,.13,.025,.1, 1,.49,.19,.95],i*16);
  }
  const data=new VertexData();data.positions=points;data.indices=indices;data.colors=colors;
  data.normals=new Float32Array(points.length);data.applyToMesh(mesh,true);
  const limit=new Vector3(radius,radius,radius);
  mesh.setBoundingInfo(new BoundingInfo(limit.negate(),limit));
  mesh.parent=root;mesh.material=material;mesh.isPickable=false;mesh.hasVertexAlpha=true;
  return age=>{
    let live=false;
    for(let i=0;i<count;i++){
      const p=particles[i],t=(age-p.start)/p.life,j=i*12;
      if(t<0||t>=1){points.fill(0,j,j+12);continue;}
      live=true;
      const d=radius*(.015+p.reach*t*(1.45-.45*t)),w=radius*p.width*(1-t)*(.6+.4*Math.cos(t*p.spin));
      const length=radius*p.tail*(1-t)**2,{dir,side}=p;
      // The oldest splinters coast as embers rather than vanishing at full heat.
      const fade=(1-t)**1.55,c=i*16,green=.11+.89*(1-t)**2;
      colors[c+1]=green;colors[c+2]=.82*green*green;
      colors[c+5]=.72*green;colors[c+6]=.28*green*green;
      colors[c+13]=.49*green;colors[c+14]=.19*green*green;
      colors[c+3]=fade;colors[c+7]=fade*.92;
      colors[c+11]=fade*.025;colors[c+15]=fade*.74;
      for(let k=0;k<4;k++){
        const along=d+(k===0?length*.16:k===2?-length:0),across=k===1?w:k===3?-w:0;
        points[j+k*3]=dir.x*along+side.x*across;
        points[j+k*3+1]=dir.y*along+side.y*across;
        points[j+k*3+2]=dir.z*along+side.z*across;
      }
    }
    mesh.setEnabled(live);
    if(live){mesh.updateVerticesData('position',points);mesh.updateVerticesData('color',colors);}
  };
}

export function createShipBreakup(scene,hit,materials,findHull,hooks){
  const random=wreckRandom(hit.id);
  const radius=visualBlastRadius(hit);
  const hull=hit.radius;
  const root=new TransformNode('reactor breach '+hit.id,scene);
  root.metadata={flameAge:0,flameStyle:hit.id&3};
  root.position.set(hit.x,hit.y,hit.z);
  function billboard(name,material){
    const mesh=MeshBuilder.CreatePlane(name,{size:2},scene);mesh.material=material;
    mesh.parent=root;mesh.billboardMode=Mesh.BILLBOARDMODE_ALL;mesh.isPickable=false;
    return mesh;
  }
  const front=billboard('blast pressure front',materials.blastRing);
  const flare=billboard('reactor flare',materials.flash);
  const boxes=shipBoxes(hit),orientation=Quaternion.RotationYawPitchRoll(hit.yaw??0,-(hit.pitch??0),-(hit.roll??0));
  const fireballs=reactorFireballs(boxes,hit.blastClass,random).map(p=>{
    const vent=Vector3.FromArray(p.vent);
    vent.rotateByQuaternionToRef(orientation,vent);
    return {...p,m:billboard('venting reactor plasma',materials.fire),vent,dir:Vector3.FromArray(p.dir)};
  });
  const sparks=ejecta(root,fireballs.length*REACTOR_SPARKS_PER_LOBE,radius,random,materials.warm);
  // Capitals keep their long set-piece death. Short hull sections accompany
  // the existing pressure front, plasma jets and sparks on smaller ships.
  const capital=hit.blastClass==='capital'?createCapitalBreakup(scene,root,hit,{boxes,orientation,random,materials,findHull,onShake:hooks?.onShake,wrecks:hooks?.wrecks,fires:hooks?.fires}):null;
  const streaks=capital?ejecta(root,90,hull*2.6,random,materials.warm,4.5):null;
  const drift=new Vector3(hit.vx??0,hit.vy??0,hit.vz??0);
  let short,captured=false,flashFinished=false;
  return {root,life:capital?CAPITAL_LIFE:REACTOR_FIRE_LIFE,
    done:capital?age=>capital.done(age):undefined,
    captureHull(budget){
      if(capital||captured)return;
      captured=true;
      short=createShortShipBreakup(scene,root,hit,findHull?.(hit.targetId),random,budget);
      if(short)return shortBreakupLife(hit.blastClass);
    },
    dispose(){capital?.dispose();short?.dispose();root.dispose();},frame(age){
    root.metadata.flameAge=age;
    short?.frame(age);
    if(capital){
      root.position.copyFrom(drift).scaleInPlace(Math.max(0,age)).addInPlaceFromFloats(hit.x,hit.y,hit.z);
      capital.frame(age);
      if(age>=CAPITAL_LIFE)return;// only lasting wreckage is left, every spark is out
      streaks(age);
    }
    if(!capital&&age>=REACTOR_FIRE_LIFE){
      if(!flashFinished){
        flashFinished=true;
        front.setEnabled(false);flare.setEnabled(false);sparks(-1);
        for(const p of fireballs)p.m.setEnabled(false);
      }
      return;
    }
    if(age<0){
      // A scattering of hot ruptures builds to a continuous glare. These stay
      // on the hull rather than flashing the entire screen.
      const heat=clamp(1+age/3);
      flare.setEnabled(!capital);front.setEnabled(false);
      flare.scaling.setAll(hull*(.28+heat*.8));flare.visibility=.15+.48*heat;
      for(const [i,p] of fireballs.entries()){
        const pulse=(.5+.5*Math.sin(age*6.6+p.angle))**2;
        p.m.setEnabled(i<3);
        if(i>=3)continue;
        p.m.rotation.z=p.angle;
        p.m.position.copyFrom(p.vent);
        p.m.scaling.setAll(hull*(.12+.27*pulse+.27*heat));
        p.m.visibility=.3+.6*pulse;
      }
      sparks(-1);return;
    }
    // The blue-white flash and hot gold jets peak first. The thinner pressure
    // front expands to the damage radius while cooler red gases trail it.
    const wave=clamp(age/.84);
    front.setEnabled(wave<1&&!capital);front.scaling.setAll(radius*(.02+.98*wave));
    front.visibility=.34*(1-wave**1.2);
    flare.setEnabled(age<.62&&!capital);
    flare.scaling.setAll(radius*(.08+.34*(1-Math.exp(-age*12))));
    flare.visibility=(1-clamp(age/.62))**2;
    for(const p of fireballs){
      const t=(age-p.delay)/p.life;
      p.m.setEnabled(t>=0&&t<1);
      if(t<0||t>=1)continue;
      // The ruptured compartment is the source. Separated lobes still trace
      // the wreck's attitude after the initial flare has faded.
      p.m.position.copyFrom(p.dir).scaleInPlace(radius*p.travel*(1-Math.exp(-3*t))).addInPlace(p.vent);
      const expansion=radius*p.size*(.12+1.37*(1-Math.exp(-6*t)));
      p.m.scaling.set(expansion*(1.41-.51*t),expansion*(.57+.55*t),expansion);
      p.m.visibility=(1-t)**1.08;
      p.m.rotation.z=p.angle+t*.75;
    }
    sparks(age);
  }};
}
