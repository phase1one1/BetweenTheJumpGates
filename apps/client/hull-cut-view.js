// A craft that cuts its way into a hull (traffic field `cutting`, 0 to 1, from the maneuver field `cuts`): a hard flame at its nose, sparks that run
// out over the plating, and a white-hot cut around it that the flame draws and that closes its circle just as the count runs out. Where one got through, a hole stays behind
// with an edge that cools from white to a dull red. The holes are only a picture and live here: the counter of the mission is what counts.
//   sync(state,seconds) after the ships are placed, frame(seconds,reduced) each frame, dispose().
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {seeded} from './body-strike-layout.js';

const MAX_CUTS=6,MAX_HOLES=8,SPARKS=26,STEPS=64,RING=[6.9,8.3],COOL=75;// metres; seconds until the edge is down to its last glow
const clamp=value=>Math.max(0,Math.min(1,value));
/** Colour of cut metal, `heat` 1 white-hot to 0 dull red. */
export const cutColor=heat=>[.42+.58*clamp(heat*2.2),.07+.83*clamp(heat*1.25-.1),.02+.78*clamp(heat*1.6-.75)];
/** How hot the edge of a hole still is, `age` seconds after the craft broke through. Never quite cold. */
export const holeHeat=age=>.16+.84*Math.exp(-3*Math.max(0,age)/COOL);
const reach=new Map();
/** From the middle of a hull to the foremost point of it, metres. */
export function noseOf(hullId){
  if(!reach.has(hullId))reach.set(hullId,Math.max(0,...(shipBoxes({hullId})??[]).map(box=>box.z+box.hz)));
  return reach.get(hullId);
}

export function createHullCutView(B,scene,{shipModel,glowTexture,material}){
  const cuts=new Map(),holes=new Map();let kit,system,rows=[];
  function materials(){
    if(kit)return kit;
    const vertex=(name,add)=>Object.assign(material(name,'#ffffff',add),{backFaceCulling:false});
    kit={core:material('hull cut core','#ffffff',false),hot:vertex('hull cut metal',false),dark:material('hull hole','#030405',false),soot:Object.assign(material('hull hole soot','#060505',false),{opacityTexture:glowTexture(),disableDepthWrite:true}),spark:Object.assign(vertex('hull cut sparks',true),{opacityTexture:glowTexture()}),
      flame:Object.assign(material('hull cut flame','#cfe4ff'),{opacityTexture:glowTexture()}),pool:Object.assign(material('hull cut light','#ff9a4a'),{opacityTexture:glowTexture()})};
    return kit;
  }
  const mesh=(name,mat,root)=>{const made=new B.Mesh(name,scene);made.material=mat;made.parent=root;made.isPickable=false;return made;};
  // A ring lying on the hull (the local z axis points out of it), painted by the angle around it.
  function ring(name,[from,to],mat,root){
    const made=mesh(name,mat,root),positions=[],indices=[];
    for(let i=0;i<=STEPS;i++){const a=i/STEPS*Math.PI*2+Math.PI/2,ragged=1+.045*Math.sin(a*5+1)+.03*Math.sin(a*11)+.02*Math.sin(a*17+2);for(const r of [from,to])positions.push(Math.cos(a)*r*ragged,Math.sin(a)*r*ragged,0);}
    for(let i=0;i<STEPS;i++)indices.push(i*2,i*2+1,i*2+3,i*2,i*2+3,i*2+2);
    const data=new B.VertexData();Object.assign(data,{positions,indices,colors:new Array((STEPS+1)*8).fill(1)});data.applyToMesh(made,true);return made;
  }
  const disc=(name,radius,mat,root)=>{const made=B.MeshBuilder.CreateDisc(name,{radius,tessellation:STEPS},scene);made.material=mat;made.parent=root;made.isPickable=false;return made;};
  const place=(root,at,out)=>{root.position.copyFrom(at);root.lookAt(at.add(out));};
  function buildCut(){
    const m=materials(),root=new B.TransformNode('hull cut',scene),pool=disc('hull cut light',30,m.pool,root),line=ring('hull cut line',RING,m.hot,root),flame=disc('hull cut flame',1,m.flame,root),core=disc('hull cut core',1,m.core,root),sparks=mesh('hull cut sparks',m.spark,root);
    pool.position.z=.6;line.position.z=.9;flame.billboardMode=core.billboardMode=B.Mesh.BILLBOARDMODE_ALL;
    const indices=[],uvs=[];for(let i=0;i<SPARKS;i++){indices.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3);uvs.push(0,0,1,0,1,1,0,1);}
    const data=new B.VertexData();Object.assign(data,{positions:new Float32Array(SPARKS*12),indices,uvs,colors:new Float32Array(SPARKS*16)});data.applyToMesh(sparks,true);
    sparks.hasVertexAlpha=true;sparks.alwaysSelectAsActiveMesh=true;
    const random=seeded(417+cuts.size);
    return {root,pool,line,flame,core,sparks,positions:new Float32Array(SPARKS*12),colors:new Float32Array(SPARKS*16),rows:Array.from({length:SPARKS},()=>({turn:random()*Math.PI*2,rate:1.1+random()*1.6,start:random(),far:16+random()*24,rise:.12+random()*.5}))};
  }
  function buildHole(at,out,since){
    const m=materials(),root=new B.TransformNode('hull hole',scene),dark=disc('hull hole',RING[0]+.4,m.dark,root),edge=ring('hull hole edge',[RING[0]-.4,RING[1]-.1],m.hot,root),pool=disc('hull hole light',26,m.pool,root);
    const soot=disc('hull hole soot',24,m.soot,root);
    soot.position.z=.5;pool.position.z=.6;dark.position.z=.75;edge.position.z=.95;place(root,at,out);
    return {root,edge,pool,since};
  }
  const dropCut=id=>{cuts.get(id)?.root.dispose(false,false);cuts.delete(id);},dropHole=id=>{holes.get(id)?.root.dispose(false,false);holes.delete(id);};
  const paint=(made,color)=>{const colors=[];for(let i=0;i<=STEPS;i++)for(const rim of [0,1])colors.push(...color(i/STEPS,rim),1);made.updateVerticesData('color',colors);};
  // Where the drawn plating is ahead of a craft and how it slopes, looked up when it starts to cut (and again if it is moved). The craft is sent
  // to the hull it collides with, and the drawn one can lie some metres proud of that or behind it. Without plating the nose is the place.
  function plating(model,hullId){
    const nose=noseOf(hullId),world=model.computeWorldMatrix(true),from=model.getAbsolutePosition().clone(),mine=new Set(model.getChildMeshes(false)),r=RING[1];
    const [right,up,ahead]=[[1,0,0],[0,1,0],[0,0,1]].map(axis=>B.Vector3.TransformNormal(new B.Vector3(...axis),world).normalize());
    const plates=scene.meshes.filter(mesh=>mesh.isEnabled()&&mesh.getTotalVertices()>0&&!mine.has(mesh)&&!mesh.material?.disableLighting);
    const depth=(x,y)=>Math.min(Infinity,...new Ray(from.add(right.scale(x)).add(up.scale(y)),ahead,nose+14).intersectsMeshes(plates).map(hit=>hit.distance).filter(distance=>distance>nose-7));
    const slope=(one,other)=>Number.isFinite(one-other)&&Math.abs(one-other)<r?(one-other)/(2*r):0;
    const middle=depth(0,0),rim=[depth(r,0),depth(-r,0),depth(0,r),depth(0,-r)],known=rim.filter(Number.isFinite),mean=known.reduce((sum,value)=>sum+value,0)/known.length;
    const deep=known.length===4?Math.min(middle,mean):Number.isFinite(middle)?middle:nose;
    return {from,at:from.add(ahead.scale(deep)),out:right.scale(slope(rim[0],rim[1])).add(up.scale(slope(rim[2],rim[3]))).subtract(ahead).normalize()};
  }
  return {
    sync(state,seconds){
      if(system!==state.systemId){for(const id of [...cuts.keys()])dropCut(id);for(const id of [...holes.keys()])dropHole(id);system=state.systemId;}
      rows=(state.traffic??[]).filter(row=>row.cutting>=0&&shipModel(row.id)).slice(0,MAX_CUTS);
      for(const id of [...cuts.keys()])if(!rows.some(row=>row.id===id&&row.cutting<1))dropCut(id);
      for(const row of rows){
        if(row.cutting<1){if(!cuts.has(row.id))cuts.set(row.id,buildCut());continue;}
        if(holes.has(row.id))continue;
        while(holes.size>=MAX_HOLES)dropHole(holes.keys().next().value);
        const {at,out}=plating(shipModel(row.id),row.hullId);holes.set(row.id,buildHole(at,out,seconds));
      }
    },
    active:()=>cuts.size>0||holes.size>0,
    frame(seconds,reduced){
      const eye=scene.activeCamera?.globalPosition;
      for(const row of rows){
        const cut=cuts.get(row.id),model=shipModel(row.id);if(!cut||!model||model.isDisposed())continue;
        if(!cut.skin||B.Vector3.DistanceSquared(cut.skin.from,model.getAbsolutePosition())>1)cut.skin=plating(model,row.hullId);
        const {at,out}=cut.skin,flicker=reduced?1:.82+.18*Math.sin(seconds*41)*Math.sin(seconds*27+1),away=eye?B.Vector3.Distance(eye,at):500;
        place(cut.root,at,out);
        cut.pool.visibility=flicker;
        // The flame stands where the cut has come to, and keeps a least size on the screen, so the craft can be found from the other end of the station.
        const angle=row.cutting*Math.PI*2+Math.PI/2,middle=(RING[0]+RING[1])/2;
        cut.flame.position.set(Math.cos(angle)*middle,Math.sin(angle)*middle,3);cut.flame.scaling.setAll(Math.max(22,away*.055)*(.8+.2*flicker));cut.flame.visibility=flicker;
        cut.core.position.copyFrom(cut.flame.position);cut.core.scaling.setAll(Math.max(1.5,away*.0045)*(.85+.15*flicker));
        cut.sparks.position.set(Math.cos(angle)*middle,Math.sin(angle)*middle,.4);
        // White where the flame stands now, cooling behind it; the hull ahead of it is whole.
        paint(cut.line,part=>part>row.cutting?[.035,.037,.04]:cutColor(.35+.65*Math.exp(-6*(row.cutting-part))));// the rest of the circle is only marked out
        const {positions,colors}=cut;
        cut.rows.forEach(({turn,rate,start,far,rise},i)=>{
          const age=reduced?start:(start+seconds*rate)%1,run=1.5+far*age,tail=run-far*.16*(1-age)-1,x=Math.cos(turn),y=Math.sin(turn),wide=.7*(1-age*.6),light=(1-age)**1.4;
          [[tail,-wide],[run,-wide],[run,wide],[tail,wide]].forEach(([r,w],k)=>{
            positions.set([x*r-y*w,y*r+x*w,1+rise*r],i*12+k*3);colors.set([1,.62+.3*light,.24+.5*light,light],i*16+k*4);});
        });
        cut.sparks.updateVerticesData('position',positions);cut.sparks.updateVerticesData('color',colors);
      }
      for(const hole of holes.values()){
        const heat=holeHeat(seconds-hole.since);
        if(Math.abs(heat-(hole.heat??9))<.004)continue;
        hole.heat=heat;hole.pool.visibility=.8*heat;paint(hole.edge,(part,rim)=>cutColor(heat*(.84+.16*Math.sin(part*25))*(rim?.3:1)).map(value=>value*(rim?.45:1)));// hot at the lip, cold where it meets the hull
      }
    },
    dispose(){
      for(const id of [...cuts.keys()])dropCut(id);for(const id of [...holes.keys()])dropHole(id);
      if(kit)for(const mat of Object.values(kit))mat.dispose(false,false);kit=undefined;rows=[];
    },
  };
}
