// Demolition charges going off in series along a station (timetable: packages/sim/station-charges.mjs; pieces: station-breakup-view.js).
// Each charge: a pinpoint flash, a jet of fire and sparks straight out of the plating, a few plates thrown clear, then a glow at the hole. The
// fire is short, as it is in vacuum. Behind the last charge of a ring the section flashes from inside, comes free, and its torn edge cools.
// Everything drawn follows from the row's age alone, so all viewers see the same and a late joiner sees the right moment.
// Pools: one fire pool (fire-pool.js), SPARKS spray meshes, PLATES tumbling plates in one draw, two edge ribbons a cut, two lights. Nothing
// is made while the charges go off. release() disposes all of it.
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {PointLight} from '@babylonjs/core/Lights/pointLight.js';
import {chargeSchedule} from '../../packages/sim/station-charges.mjs';
import {createFirePool} from './fire-pool.js';

export const SPARKS=12,PLATES=280;
const PROFILE=48,EDGE_LIFE=16,PLATE_LIFE=12,GOLD=[1,.9,.62];
const clamp=value=>Math.max(0,Math.min(1,value));
const out=t=>1-Math.exp(-4*t);
// A fixed random number for a charge, so the spray is the same on every screen.
const pick=(a,b)=>{const n=Math.sin(a*127.1+b*311.7+7.3)*43758.5453;return n-Math.floor(n);};

export function createStationCharges(B,scene,{row,frame,levels,drawn,shared,shipMeshes}){
  const {origin,u,low,step,reach,across}=frame,schedule=chargeSchedule(row),seams=row.levels-1;
  const pool=createFirePool(scene,shared.tiles()),owned=[pool];
  const own=item=>{owned.push(item);return item;};
  const material=(name,make)=>{const m=own(new B.StandardMaterial(name,scene));make(m);return m;};
  const v=(x=0,y=0,z=0)=>new B.Vector3(x,y,z),scratch=v(),spin=new B.Quaternion(),size=v(),matrix=new B.Matrix();

  // Where the plating is: rays from outside toward the axis, a few a frame while the windows go out. `hit` keeps the distance from the axis.
  const jobs=[],rings=Array.from({length:seams},(_,seam)=>{
    const ring={seam,radius:[],done:false,centre:u.scale(low+step*(seam+1))};
    for(let i=0;i<PROFILE;i++)jobs.push({ring,i,at:ring.centre,angle:i/PROFILE*Math.PI*2});
    return ring;
  });
  const charges=schedule.charges.map((charge,id)=>({...charge,id,dir:across(charge.angle,1),centre:u.scale(low+step*charge.along)}));
  for(const charge of charges)if(charge.kind==='spine')jobs.push({charge,at:charge.centre,angle:charge.angle});
  // The last charge vents through the plating all round its section.
  const vents=Array.from({length:14},(_,i)=>({dir:across(i*2.4,1),centre:u.scale(low+step*(row.levels-1+.12+.76*pick(i,3))),angle:i*2.4}));
  for(const vent of vents)jobs.push({charge:vent,at:vent.centre,angle:vent.angle});
  const ray=new Ray(v(),v(),reach*2.4),targets=drawn.filter(mesh=>mesh.getTotalVertices?.()>0);
  function measure({ring,i,charge,at,angle}){
    const dir=across(angle,1);
    ray.direction.copyFrom(dir).scaleInPlace(-1);ray.origin.copyFrom(origin).addInPlace(at).addInPlace(dir.scale(reach*1.5));
    const radii=ray.intersectsMeshes(targets).map(found=>reach*1.5-found.distance).filter(r=>r>reach*.03).sort((a,b)=>b-a);
    if(ring)ring.radius[i]=radii;else charge.radii=radii;
  }
  const middle=list=>{const sorted=list.filter(Number.isFinite).sort((a,b)=>a-b);return sorted[sorted.length>>1];};
  // Wide fittings (solar panels, booms) are not the hull: take the outermost plating that is near the ring's usual size.
  const settle=(radii,usual)=>radii?.find(r=>r<=usual*1.45)??usual;
  let ready=false;
  function finishMeasuring(){
    ready=true;
    let last=reach*.3;
    for(const ring of rings){
      ring.usual=middle(ring.radius.map(list=>list?.at(0)))??last;last=ring.usual;
      ring.radius=ring.radius.map(list=>settle(list,ring.usual));
      ring.edges=[0,1].map(side=>edge(ring,side));
    }
    for(const charge of charges){
      const ring=rings[charge.seam];
      if(charge.kind==='last'){charge.point=charge.centre.clone();continue;}
      const r=charge.kind==='ring'?ring.radius[Math.round(((charge.angle/(Math.PI*2))%1+1)%1*PROFILE)%PROFILE]:settle(charge.radii,ring.usual);
      charge.point=charge.centre.add(charge.dir.scale(r));
    }
    for(const vent of vents)vent.point=vent.centre.add(vent.dir.scale(settle(vent.radii,rings.at(-1).usual)));
  }
  // One side of a cut: a ragged glowing strip that rides on its section.
  const heat=rings.map((ring,i)=>material('station cut heat '+i,m=>{m.disableLighting=true;m.diffuseColor=B.Color3.Black();m.specularColor=B.Color3.Black();
    m.emissiveColor=B.Color3.Black();m.alphaMode=B.Engine.ALPHA_ADD;m.backFaceCulling=false;m.disableDepthWrite=true;m.alpha=.999;}));
  function edge(ring,side){
    const inner=[],outer=[],sign=side?1:-1;
    for(let i=0;i<=PROFILE;i++){
      const k=i%PROFILE,dir=across(k/PROFILE*Math.PI*2,1),at=ring.centre.add(dir.scale(ring.radius[k]*1.006));
      inner.push(at.add(u.scale(sign*step*.002)));outer.push(at.add(u.scale(sign*step*(.012+.05*pick(k*3+side,ring.seam)**2))));
    }
    const mesh=B.MeshBuilder.CreateRibbon('station cut edge',{pathArray:[inner,outer],sideOrientation:B.Mesh.DOUBLESIDE},scene);
    // Hot at the cut, nothing where the plating is whole.
    const colors=new Float32Array(mesh.getTotalVertices()*4),half=PROFILE+1;
    for(let i=0;i<colors.length/4;i++){const hot=Math.floor(i/half)%2===0;colors.set(hot?[1,1,1,1]:[1,.3,.05,0],i*4);}
    mesh.setVerticesData('color',colors);mesh.hasVertexAlpha=true;mesh.material=heat[ring.seam];mesh.isPickable=false;mesh.setEnabled(false);
    mesh.parent=levels[ring.seam+side].holder;
    return own(mesh);
  }

  const streak=material('station charge sparks',m=>{m.disableLighting=true;m.emissiveColor=B.Color3.FromHexString('#ffc46b');m.backFaceCulling=false;m.alphaMode=B.Engine.ALPHA_ADD;m.disableDepthWrite=true;});
  const sprays=Array.from({length:SPARKS},(_,i)=>{const mesh=own(shared.sparks(scene,20,i+1,false));mesh.material=streak;mesh.isPickable=false;mesh.setEnabled(false);mesh.rotationQuaternion=new B.Quaternion();return mesh;});
  const plate=own(B.MeshBuilder.CreateBox('station plates',{width:1,height:1.5,depth:.12},scene));
  plate.material=material('station plate',m=>{m.diffuseColor=B.Color3.FromHexString('#4a4b54');m.specularColor=B.Color3.FromHexString('#14151a');m.emissiveColor=B.Color3.FromHexString('#060609');});
  plate.isPickable=false;plate.alwaysSelectAsActiveMesh=true;
  const matrices=new Float32Array(PLATES*16);
  plate.thinInstanceSetBuffer('matrix',matrices,16,false);plate.thinInstanceCount=0;plate.setEnabled(false);
  // One light on the station, one faint one on the ships that are watching. They are made with the pieces, so no shader is built mid-scene.
  const light=(name,meshes,range)=>{const l=own(new PointLight(name,origin.clone(),scene));l.diffuse=new B.Color3(1,.76,.45);l.specular=new B.Color3(.5,.4,.25);l.range=range;l.intensity=0;l.includedOnlyMeshes=meshes;return l;};
  const hullLight=light('station charge light',levels.flatMap(level=>level.meshes),Math.max(step*1.6,reach*1.8));
  const ships=shipMeshes(),shipLight=ships.length?light('station charge light on ships',ships,step*row.levels*2.2):null;

  // Plates of one blast. Each keeps drifting: nothing slows it down.
  let count=0;
  function throwPlates(point,dir,age,seed,number,speed,scale){
    const fade=clamp((PLATE_LIFE-age)/3);
    for(let i=0;i<number&&count<PLATES;i++){
      const wide=across(pick(seed,i)*Math.PI*2,1),fast=speed*(.35+pick(seed,i+20)),move=age*fast;
      scratch.copyFrom(origin).addInPlace(point).addInPlaceFromFloats(
        (dir.x+wide.x*.5+u.x*(pick(seed,i+40)-.5))*move,(dir.y+wide.y*.5+u.y*(pick(seed,i+40)-.5))*move,(dir.z+wide.z*.5+u.z*(pick(seed,i+40)-.5))*move);
      B.Quaternion.RotationYawPitchRollToRef(age*(pick(seed,i+60)*3-1.5)+i,age*(pick(seed,i+80)*2.4-1.2),i*1.7,spin);
      size.setAll(scale*(.5+pick(seed,i+100))*fade);
      B.Matrix.ComposeToRef(size,spin,scratch,matrix);matrix.copyToArray(matrices,count*16);count++;
    }
  }
  const north=v(0,1,0),turn=v();
  function aim(mesh,dir){
    // Stretch the round spray along `dir`; the plating hides the half that points inward.
    B.Vector3.CrossToRef(north,dir,turn);const w=1+B.Vector3.Dot(north,dir);
    if(w<1e-4)mesh.rotationQuaternion.set(1,0,0,0);else mesh.rotationQuaternion.set(turn.x,turn.y,turn.z,w).normalize();
  }
  function jet(point,dir,t,seed,length,strength){
    const life=.6;if(t<0||t>=life)return;
    const k=t/life,fade=(1-k)**1.6*strength;
    for(let i=0;i<6;i++){
      const far=length*(.06+.19*i)*out(k*1.5),wide=length*(.1+.045*i)*(.5+1.1*out(k)),lean=(pick(seed,i+7)-.5)*far*.24;
      scratch.copyFrom(origin).addInPlace(point);
      const heatAt=clamp(1-k*1.3-i*.1);
      pool.fire(scratch.x+dir.x*far+u.x*lean,scratch.y+dir.y*far+u.y*lean,scratch.z+dir.z*far+u.z*lean,wide,seed+i*1.9+t*2,1,.52+.44*heatAt,.16+.62*heatAt*heatAt,fade*(1-i*.11));
    }
  }
  const windows=new Array(row.levels).fill(0),stats={live:0,plates:0};

  return {
    schedule,windows,width:i=>rings[Math.min(i,rings.length-1)].usual??reach,stats:()=>({...stats,...pool.stats()}),
    // Measure plating for about `budget` milliseconds.
    prepare(budget=3){
      if(ready)return;
      const until=performance.now()+budget;
      while(jobs.length&&performance.now()<until)measure(jobs.pop());
      if(!jobs.length)finishMeasuring();
    },
    // `soft`: reduced motion. The same charges at the same times, with dimmer flashes.
    frame(age,soft){
      if(!ready&&age>=schedule.first-.1){while(jobs.length)measure(jobs.pop());finishMeasuring();}
      windows.fill(0);pool.begin();count=0;stats.live=0;
      for(const mesh of sprays)mesh.setEnabled(false);
      let glare=0;
      const eye=scene.activeCamera?.globalPosition;
      if(ready&&age>=schedule.first){
        const dim=soft?.5:1,unit=charge=>Math.max(rings[charge.seam].usual,reach*.42);// a charge on a thin mast is no smaller than it reads from the rows
        for(const charge of charges){
          const t=age-charge.at;if(t<0||t>PLATE_LIFE)continue;
          const big=charge.kind==='last',base=unit(charge),reachOut=base*(charge.kind==='spine'?.62:.95);
          if(t<2)stats.live++;
          if(big){
            // The heavy one: a flash inside the whole last section, fire from every side of it, and a wide field of plates.
            const swell=t<.07?t/.07:Math.exp(-(t-.07)*1.9);
            scratch.copyFrom(origin).addInPlace(charge.point);
            if(t<2.4){pool.glow(scratch.x,scratch.y,scratch.z,base*3*(.6+.4*out(t*2)),0,1,.72,.36,.95*swell*dim);pool.glow(scratch.x,scratch.y,scratch.z,base*1.5,0,1,.95,.8,swell*dim);}
            for(const [i,vent] of vents.entries())jet(vent.point,vent.dir,t-.04*pick(i,9),i+500,base*.8,1);
            for(let i=0;i<5;i++)if(t<2){const mesh=sprays[(charge.id+i)%SPARKS],vent=vents[i*2];mesh.setEnabled(true);mesh.position.copyFrom(origin).addInPlace(vent.point);aim(mesh,vent.dir);const s=base*1.5*out(t*.9);mesh.scaling.set(s*.7,s*1.5,s*.7);mesh.visibility=(1-t/2)**1.5;}
            for(const [i,vent] of vents.entries())throwPlates(vent.point,vent.dir,t,i+900,4,base*.2,base*.062);
            windows[row.levels-1]=Math.max(windows[row.levels-1],Math.exp(-t*1.7)*dim);
            if(swell>glare){glare=swell;hullLight.position.copyFrom(scratch);hullLight.intensity=6*swell*dim;if(shipLight){shipLight.position.copyFrom(scratch);shipLight.intensity=.8*swell*dim;}}
            continue;
          }
          const x=origin.x+charge.point.x+charge.dir.x*base*.03,y=origin.y+charge.point.y+charge.dir.y*base*.03,z=origin.z+charge.point.z+charge.dir.z*base*.03;
          // Glows stand a little nearer the viewer than the plating, so the hull does not cut them in half.
          const ex=(eye?.x??x)-x,ey=(eye?.y??y)-y,ez=(eye?.z??z)-z,near=base*.22/(Math.hypot(ex,ey,ez)||1),gx=x+ex*near,gy=y+ey*near,gz=z+ez*near;
          // Pinpoint, then gone: a hard white-gold point with a small halo.
          const flash=t<.035?t/.035:Math.exp(-(t-.035)*8);
          if(t<.5){pool.glow(gx,gy,gz,base*.17,0,1,.98,.9,Math.min(1,flash*1.4)*dim);pool.glow(gx,gy,gz,base*.66*(.7+.6*out(t*3)),0,...GOLD,.9*flash*dim);}
          jet(charge.point,charge.dir,t-.02,charge.id,reachOut,1);
          const spray=sprays[charge.id%SPARKS];
          if(t<1.1){spray.setEnabled(true);spray.position.set(x,y,z);aim(spray,charge.dir);const s=base*.9*out(t*1.1);spray.scaling.set(s*.5,s*1.4,s*.5);spray.visibility=(1-t/1.1)**1.4;}
          throwPlates(charge.point,charge.dir,t,charge.id,charge.kind==='ring'?4:3,base*.17,base*.062);
          // The hole stays hot for a moment. After its section parts, the torn edge takes over.
          if(t<2.8)pool.glow(gx,gy,gz,base*(.17+.03*Math.sin(t*9+charge.id)),0,1,.45,.12,.95*(1-t/2.8)**1.3);
          if(flash>glare){glare=flash;hullLight.position.set(x+charge.dir.x*base*.35,y+charge.dir.y*base*.35,z+charge.dir.z*base*.35);hullLight.intensity=3*flash*dim;if(shipLight){shipLight.position.copyFrom(hullLight.position);shipLight.intensity=.22*flash*dim;}}
        }
        for(const ring of rings){
          const freed=schedule.parts[ring.seam]-.12,t=age-freed;
          if(t>=0&&t<1.6){
            // From inside: the section behind the cut lights up through its windows and its open end.
            const inside=(t<.06?t/.06:Math.exp(-(t-.06)*4))*dim,next=ring.centre;
            windows[ring.seam]=Math.max(windows[ring.seam],inside);windows[ring.seam+1]=Math.max(windows[ring.seam+1],inside*.35);
            pool.glow(origin.x+next.x,origin.y+next.y,origin.z+next.z,Math.max(ring.usual,reach*.3)*1.5,0,1,.7,.32,.95*inside);
            if(inside>glare){glare=inside;hullLight.position.copyFrom(origin).addInPlace(next);hullLight.intensity=2*inside;if(shipLight){shipLight.position.copyFrom(hullLight.position);shipLight.intensity=.4*inside;}}
          }
          const cool=clamp(1-t/EDGE_LIFE),on=t>=0&&cool>0;
          for(const mesh of ring.edges)mesh.setEnabled(on);
          if(on)heat[ring.seam].emissiveColor.set(1.35*cool**1.3,.62*cool**2.6,.2*cool**5);
        }
      }
      if(!glare){hullLight.intensity=0;if(shipLight)shipLight.intensity=0;}
      pool.end();stats.plates=count;
      plate.setEnabled(count>0);plate.thinInstanceCount=count;if(count)plate.thinInstanceBufferUpdated('matrix');
    },
    release(){
      // Lights first, then meshes, then materials: nothing is left to draw with a released material.
      for(const item of owned.reverse())item.dispose(false,false);
      owned.length=0;
    },
  };
}
