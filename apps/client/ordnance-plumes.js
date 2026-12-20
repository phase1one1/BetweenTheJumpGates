import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

// Shared, bounded world-space billboards. A turning missile leaves its old exhaust behind.
export function createOrdnancePlumes(scene) {
  const capacity=768, particles=[], positions=new Float32Array(capacity*12),colors=new Float32Array(capacity*16);
  const pulseWakeDrift=14;
  const texture=new DynamicTexture('ion vapor',{width:32,height:32},scene,false);
  const ctx=texture.getContext(),g=ctx.createRadialGradient(16,16,0,16,16,16);
  g.addColorStop(0,'#fff');g.addColorStop(.3,'rgba(255,255,255,.82)');g.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,32,32);texture.hasAlpha=true;texture.update();
  const material=new StandardMaterial('exhaust and barrel debris',scene);
  material.disableLighting=true;material.emissiveColor=Color3.White();material.diffuseTexture=texture;
  material.useAlphaFromDiffuseTexture=true;material.disableDepthWrite=true;material.backFaceCulling=false;
  const mesh=new Mesh('ordnance particles',scene),data=new VertexData();
  data.positions=positions;data.colors=colors;data.indices=[];data.uvs=[];
  for(let i=0;i<capacity;i++){
    const n=4*i;data.indices.push(n,n+1,n+2,n,n+2,n+3);data.uvs.push(0,0,1,0,1,1,0,1);
  }
  data.applyToMesh(mesh,true);mesh.material=material;mesh.hasVertexAlpha=true;mesh.alwaysSelectAsActiveMesh=true;mesh.isPickable=false;
  let lastCount=0;
  const pulseColors=new Map();
  function emit(x,y,z,vx,vy,vz,life,size,spark,ion=false,tint,span){
    if(particles.length<capacity)particles.push({x,y,z,vx,vy,vz,life,size,spark,ion,tint,span,age:0});
  }
  return {
    muzzle(point){
      const axis=new Vector3(point.direction.x,point.direction.y,point.direction.z);
      const right=Vector3.Cross(Math.abs(axis.y)>.95 ? Vector3.Right() : Vector3.Up(),axis).normalize();
      const up=Vector3.Cross(axis,right);
      // An expanding blue-white vapor collar precedes the warm sabot fragments.
      // Every puff originates at the firing ship's muzzle and moves in world space.
      for(let i=0;i<32;i++){
        const angle=i*Math.PI/16,radial=right.scale(Math.cos(angle)).addInPlace(up.scale(Math.sin(angle)));
        const velocity=axis.scale(16).addInPlace(radial.scale(22));
        emit(point.x+axis.x+radial.x*.55,point.y+axis.y+radial.y*.55,point.z+axis.z+radial.z*.55,
          velocity.x,velocity.y,velocity.z,.22,.34,true,true);
      }
      // The plasma follows the slug out of the bore. It cools before the
      // slower, expanding collar and hot barrel fragments disperse.
      for(let i=0;i<7;i++){
        const distance=1+i*.7, speed=42+i*4;
        emit(point.x+axis.x*distance,point.y+axis.y*distance,point.z+axis.z*distance,
          axis.x*speed,axis.y*speed,axis.z*speed,.11+i*.007,.87-i*.09,true,true);
      }
      emit(point.x+axis.x,point.y+axis.y,point.z+axis.z,axis.x*8,axis.y*8,axis.z*8,.13,2.2,true,true);
      for(let i=0;i<12;i++){
        const {x,y,z}=point.direction,velocity=14+Math.random()*34,spread=()=>28*(Math.random()-.5);
        emit(point.x,point.y,point.z,x*velocity+spread(),y*velocity+spread(),z*velocity+spread(),.15+Math.random()*.22,.14+Math.random()*.22,true);
      }
    },
    boltTrail(previous,current,weapon){
      if(!weapon)return;
      const dx=current.x-previous.x,dy=current.y-previous.y,dz=current.z-previous.z;
      const distance=Math.hypot(dx,dy,dz),spacing=Math.max(4,weapon.radius*3);
      if(distance<spacing)return;
      if(distance<weapon.speed*.20){
        if(!pulseColors.has(weapon.color))pulseColors.set(weapon.color,Color3.FromHexString(weapon.color??'#ffc579'));
        const tint=pulseColors.get(weapon.color);
        const count=Math.min(12,Math.ceil(distance/spacing));
        const span=distance/count*1.4,drift=pulseWakeDrift/distance;
        for(let i=0;i<count;i++){
          const t=(i+.5)/count;
          emit(previous.x+dx*t,previous.y+dy*t,previous.z+dz*t,dx*drift,dy*drift,dz*drift,
            .085,weapon.radius*.44,true,false,tint,span);
        }
      }
      previous.copyFrom(current);
    },
    trail(previous,current){
      const dx=current.x-previous.x,dy=current.y-previous.y,dz=current.z-previous.z,dist=Math.hypot(dx,dy,dz);
      if(dist<2.5)return;
      // After a delayed snapshot, resume at the observed missile. Keeping its
      // stale anchor would suppress every later puff for the rest of the flight.
      if(dist>280){Object.assign(previous,{x:current.x,y:current.y,z:current.z});return;}
      const count=Math.ceil(dist/2.5);
      for(let i=0;i<count;i++){
        const t=(i+.5)/count;
        const x=previous.x+t*dx,y=previous.y+t*dy,z=previous.z+t*dz;
        // A narrow luminous motor core travels back through the wider cooling
        // plume, whose particles remain where the missile made its turn.
        if(i%2===0)emit(x,y,z,-dx/dist*24,-dy/dist*24,-dz/dist*24,.09,.83,true,true);
        emit(x,y,z,4*(Math.random()-.5),4*(Math.random()-.5),4*(Math.random()-.5),.35+Math.random()*.13,1+Math.random()*.5,false);
      }
      Object.assign(previous,{x:current.x,y:current.y,z:current.z});
    },
    frame(dt,camera){
      if(!particles.length && !lastCount)return;
      const right=camera.getDirection(Vector3.Right()),up=camera.getDirection(Vector3.Up());
      let live=0;
      for(const p of particles){
        p.age+=dt;if(p.age>=p.life)continue;
        p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;particles[live]=p;
        const t=p.age/p.life,r=p.size*(p.spark?1-t*.4:1+t*2.8);
        const streak=p.spark&&!p.ion;
        let sideX=0,sideY=0,sideZ=0;
        if(p.tint){
          // Keep the wake along the bolt path as the camera banks or looks down the barrel.
          const dx=camera.position.x-p.x,dy=camera.position.y-p.y,dz=camera.position.z-p.z;
          sideX=dy*p.vz-dz*p.vy;sideY=dz*p.vx-dx*p.vz;sideZ=dx*p.vy-dy*p.vx;
          const norm=Math.hypot(sideX,sideY,sideZ);
          if(norm>1e-6){sideX/=norm;sideY/=norm;sideZ/=norm;}
          else{sideX=right.x;sideY=right.y;sideZ=right.z;}
        }
        for(let i=0;i<4;i++){
          const x=(i===1 || i===2)?r:-r,y=i>=2?r:-r,j=live*4+i;
          const tail=streak&&i<2?-.035*(1-t):0;
          positions[j*3]=p.x+x*right.x+y*up.x+tail*p.vx;positions[j*3+1]=p.y+x*right.y+y*up.y+tail*p.vy;positions[j*3+2]=p.z+x*right.z+y*up.z+tail*p.vz;
          colors[j*4]=p.ion ? .63-.3*t : p.spark ? 1 : 1-.55*t;
          colors[j*4+1]=p.ion ? .94-.17*t : p.spark ? .88-t*.45 : .88-.22*t;
          colors[j*4+2]=p.ion ? 1 : p.spark ? .46-t*.4 : .66+.34*t;
          colors[j*4+3]=(1-t)*(p.spark ? 1 : .60);
          if(p.tint){
            const along=(i>=2?1:-1)*p.span/pulseWakeDrift;
            positions[j*3]=p.x+x*sideX+along*p.vx;
            positions[j*3+1]=p.y+x*sideY+along*p.vy;
            positions[j*3+2]=p.z+x*sideZ+along*p.vz;
            colors[j*4]=p.tint.r;colors[j*4+1]=p.tint.g;colors[j*4+2]=p.tint.b;
            colors[j*4+3]=.50*(1-t)**2;
          }
        }
        live++;
      }
      particles.length=live;
      if(live<lastCount)colors.fill(0,live*16,lastCount*16);
      lastCount=live;mesh.setEnabled(live>0);
      mesh.updateVerticesData('position',positions);mesh.updateVerticesData('color',colors);
    },
  };
}
