// One shared, bounded emissive mesh paints local glow around active nozzles.
// No light or material is allocated per ship or per thruster.
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';

export const PROPULSION_WASH_LIMIT=16;
const BLUE=[.25,.62,1];
const DISTANT_LIMIT=6;
const SLOTS=PROPULSION_WASH_LIMIT+DISTANT_LIMIT;
const SIDES=8,VERTICES=SIDES+1,MAX_DISTANCE=300;
// One virtual light for the most visible main drive bank. Nearby hulls
// sample the same source without adding any Babylon lights or draws.
const driveBanks=new WeakMap();
export function driveBank(scene){return driveBanks.get(scene);}
const CIRCLE=Array.from({length:SIDES},(_,i)=>[Math.cos(i*2*Math.PI/SIDES),Math.sin(i*2*Math.PI/SIDES)]);
export function createPropulsionWash(scene){
  const positions=new Float32Array(SLOTS*VERTICES*3),colors=new Float32Array(SLOTS*VERTICES*4);
  const mesh=new Mesh('pooled propulsion wash',scene),data=new VertexData(),indices=[];
  for(let slot=0;slot<SLOTS;slot++)for(let i=0;i<SIDES;i++)indices.push(slot*VERTICES,slot*VERTICES+1+i,slot*VERTICES+1+(i+1)%SIDES);
  data.positions=positions;data.colors=colors;data.indices=indices;data.applyToMesh(mesh,true);
  const material=new StandardMaterial('propulsion reflected glow',scene);
  material.emissiveColor=Color3.White();material.disableLighting=true;material.disableDepthWrite=true;material.backFaceCulling=false;material.alphaMode=Constants.ALPHA_ADD;
  mesh.material=material;mesh.hasVertexAlpha=true;mesh.isPickable=false;mesh.alwaysSelectAsActiveMesh=true;mesh.setEnabled(false);
  const center=new Vector3(),u=new Vector3(),v=new Vector3(),camera=new Vector3(),eye=new Vector3(),bankAnchor=new Vector3();
  const bank={position:new Vector3(),radius:0,strength:0,tint:BLUE};
  driveBanks.set(scene,bank);
  let best=0,source=null,side=0,nozzles=0;
  let count=0,previous=0,limit=PROPULSION_WASH_LIMIT;
  let distantCount=0,previousDistant=0,distantLimit=DISTANT_LIMIT;
  return {
    begin(position,quality='high'){
      best=0;source=null;bank.strength=0;bank.radius=0;
      count=0;camera.copyFrom(position);limit=quality==='low'?4:quality==='medium'?8:PROPULSION_WASH_LIMIT;
      distantCount=0;distantLimit=quality==='low'?2:quality==='medium'?4:DISTANT_LIMIT;
    },
    submit(root,spot,level,hot=false,tint=BLUE){
      // Wash is pooled across ships and cannot use one hull's clip plane. Its
      // actual plume and cowling keep drawing up to the mouth.
      if(root?.vortexCut || root?.gateCut)return;
      if(count>=limit||!root||root.isDisposed()||!root.isEnabled()||!(level>.015)||!Number.isFinite(level)||!spot||!(spot.diameter>0)||!Number.isFinite(spot.x)||!Number.isFinite(spot.y)||!Number.isFinite(spot.z)||!Number.isFinite(spot.diameter))return;
      const matrix=root.getWorldMatrix();
      Vector3.TransformCoordinatesFromFloatsToRef(spot.x,spot.y,spot.z,matrix,center);
      const distanceSq=Vector3.DistanceSquared(center,camera);
      if(distanceSq>MAX_DISTANCE*MAX_DISTANCE)return;
      Vector3.TransformNormalFromFloatsToRef(spot.ux,spot.uy,spot.uz,matrix,u);
      const high=limit===PROPULSION_WASH_LIMIT;
      if(high && spot.sign){
        const power=Math.min(1.3,level*(hot?1.3:1))*(1-distanceSq/(MAX_DISTANCE*MAX_DISTANCE));
        const score=power*Math.min(4,spot.diameter)/(400+distanceSq);
        // Sample just behind the metal lip. Widely spaced nacelles do not
        // pool their light into an empty spot between the engines.
        Vector3.TransformCoordinatesFromFloatsToRef(spot.x,spot.y,spot.z+spot.sign*spot.diameter*1.2,matrix,v);
        const sameBank=source===root && side===spot.sign && Vector3.DistanceSquared(v,bankAnchor)<(bank.radius*.65)**2;
        const preferred=!sameBank && score>best;
        if(preferred){
          source=root;side=spot.sign;best=score;nozzles=0;
          bankAnchor.copyFrom(v);
          bank.position.setAll(0);
          bank.radius=Math.min(60,14+spot.diameter*10);
          bank.strength=power;
          bank.tint=tint;
        }
        if(sameBank || preferred){
          bank.position.addInPlace(v);nozzles++;
        }
      }
      Vector3.TransformNormalFromFloatsToRef(spot.vx,spot.vy,spot.vz,matrix,v);
      const radius=spot.diameter*(high?(hot?1.36:1.16):.95),alpha=Math.min(.23,level*(high?.20:.15)*(hot?1.16:1));
      const slot=count++,base=slot*VERTICES;
      for(let i=0;i<VERTICES;i++){
        const s=i?CIRCLE[i-1][0]*radius:0,t=i?CIRCLE[i-1][1]*radius:0,vi=base+i;
        positions[vi*3]=center.x+u.x*s+v.x*t;positions[vi*3+1]=center.y+u.y*s+v.y*t;positions[vi*3+2]=center.z+u.z*s+v.z*t;
        colors[vi*4]=tint[0];colors[vi*4+1]=tint[1];colors[vi*4+2]=tint[2];colors[vi*4+3]=i?0:alpha;
      }
    },
    submitDistant(root,x,y,z,diameter,ax,ay,az,level,pixel,weight,tint=BLUE){
      if(distantCount>=distantLimit || root.gateCut || root.vortexCut || !root.isEnabled() || !(pixel>0&&weight>0&&level>.07))return;
      const matrix=root.computeWorldMatrix(true);
      Vector3.TransformCoordinatesFromFloatsToRef(x,y,z,matrix,center);
      Vector3.TransformNormalFromFloatsToRef(ax,ay,az,matrix,v);
      v.normalize();
      const width=Math.min(8,Math.max(diameter*.6,pixel*(.44+.34*level)));
      const length=Math.min(34,Math.max(diameter*3,pixel*(1.3+2.1*level)));
      camera.subtractToRef(center,eye);
      Vector3.CrossToRef(v,eye,u);
      // End-on exhaust still shows a small glowing cross-section at the nozzle.
      if(u.lengthSquared()<eye.lengthSquared()*.025){
        Vector3.CrossToRef(v,Math.abs(v.y)>.9?Vector3.RightReadOnly:Vector3.UpReadOnly,u);
        Vector3.CrossToRef(u,v,v);
        v.normalize().scaleInPlace(width);
      }else v.scaleInPlace(length*.5);
      u.normalize().scaleInPlace(width);
      const alpha=Math.min(.8,.27+.66*level)*weight;
      const slot=PROPULSION_WASH_LIMIT+distantCount++,base=slot*VERTICES;
      for(let i=0;i<VERTICES;i++){
        const s=i?CIRCLE[i-1][0]:0,t=i?CIRCLE[i-1][1]+1:.45,vi=base+i;
        positions[vi*3]=center.x+u.x*s+v.x*t;positions[vi*3+1]=center.y+u.y*s+v.y*t;positions[vi*3+2]=center.z+u.z*s+v.z*t;
        colors[vi*4]=tint[0];colors[vi*4+1]=tint[1];colors[vi*4+2]=tint[2];colors[vi*4+3]=i?0:alpha;
      }
    },
    end(){
      if(source)bank.position.scaleInPlace(1/nozzles);
      source=null;
      if(count<previous)colors.fill(0,count*VERTICES*4,previous*VERTICES*4);
      if(distantCount<previousDistant)colors.fill(0,(PROPULSION_WASH_LIMIT+distantCount)*VERTICES*4,(PROPULSION_WASH_LIMIT+previousDistant)*VERTICES*4);
      if(count||previous||distantCount||previousDistant){mesh.updateVerticesData('position',positions);mesh.updateVerticesData('color',colors);}
      previous=count;previousDistant=distantCount;mesh.setEnabled(count+distantCount>0);
    },
    get distantRoom(){return distantCount<distantLimit;},
    get stats(){return {active:count,allocated:PROPULSION_WASH_LIMIT,distant:distantCount};},
    dispose(){driveBanks.delete(scene);mesh.dispose();material.dispose();}
  };
}
