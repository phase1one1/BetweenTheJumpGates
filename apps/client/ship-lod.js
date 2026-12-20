// Ship distance LOD (docs/plans/ship-render-performance-plan.md step 2). Shared geometry pipeline with optional paint zones.
//   near   the full model, untouched.
//   middle two draw calls: one vertex-coloured mesh (each material's average colour, small parts dropped) and one small emissive mesh.
//          Generated once per hull key from the first ship of that hull; every ship gets clones that share the geometry and the two
//          shared materials, so a ship leaving disposes only its own mesh objects.
//   far    not drawn (layer mask off, the ship stays enabled for radar, targeting and picking); the HUD marker stands in.
// The level follows screen coverage (ship-lod-math.mjs), not distance, with hysteresis. Only NPC traffic and targets are tracked:
// the player's ship, other pilots, the target view, the title scene and the render tool never call this and keep full detail.
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {copyStaticMesh} from './hull-templates.js';
import {distantPaint} from './ship-lod-paint.mjs';
import {LOD,screenCoverage,nextLevel,partsOf,keepParts,isGlowMaterial} from './ship-lod-math.mjs';
import {lodTextureColour} from './ship-lod-colours.mjs';

const effectName=/(plume|exhaust|jet|beam|shot|impact|flash|haze|shield|scorch|vapor|smoke|particles|halo|trail|aura|plasma|decal|muzzle)/i;

const rgb=c=>c?[c.r??0,c.g??0,c.b??0]:[0,0,0];
const times=(a,b)=>[a[0]*b[0],a[1]*b[1],a[2]*b[2]];

export function createShipLod(scene,camera,{setHidden,onAttach}={}){
  const entries=new Map(),templates=new Map();
  let enabled=true;
  let bodyMaterial,glowMaterial;
  const materials=()=>{
    if(!bodyMaterial){
      bodyMaterial=new StandardMaterial('ship lod body',scene);
      bodyMaterial.diffuseColor=Color3.White();bodyMaterial.specularColor=new Color3(.12,.12,.12);bodyMaterial.ambientColor=new Color3(.3,.3,.3);
      glowMaterial=new StandardMaterial('ship lod glow',scene);
      glowMaterial.diffuseColor=Color3.Black();glowMaterial.emissiveColor=Color3.White();glowMaterial.disableLighting=true;glowMaterial.specularColor=Color3.Black();
    }
    return [bodyMaterial,glowMaterial];
  };

  function describe(mesh,key){
    const material=mesh.material;
    if(!material || material.alpha<1 || material.disableDepthWrite || mesh.billboardMode || mesh.isVisible===false || effectName.test(mesh.name) || effectName.test(material.name??''))return null;
    const diffuse=rgb(material.diffuseColor??material.albedoColor??{r:1,g:1,b:1}),emissive=rgb(material.emissiveColor);
    const glow=isGlowMaterial({emissive,diffuse,name:(material.name??'')+' '+mesh.name});
    const paint=!glow && distantPaint(material.name);
    if(paint)return {glow,paint};
    const colour=glow?emissive.map(v=>Math.min(1,v)):times(diffuse,lodTextureColour(material.diffuseTexture??material.albedoTexture,key));
    return {glow,colour};
  }

  function generate(entry,middle){
    const root=middle??entry.root;
    const inverse=new Matrix(),relative=new Matrix();
    const sources=[];
    root.computeWorldMatrix(true);root.getWorldMatrix().invertToRef(inverse);
    for(const mesh of middle?.getChildMeshes(false)??entry.sources){
      if(mesh.isDisposed() || mesh.getTotalVertices()===0)continue;
      const info=describe(mesh,entry.key);
      if(!info)continue;
      // Refresh every ancestor first: the root was turned after the hull was built, so nested world matrices can be stale.
      const chain=[];for(let node=mesh;node && node!==root;node=node.parent)chain.push(node);
      for(let i=chain.length-1;i>=0;i--)chain[i].computeWorldMatrix(true);
      mesh.getWorldMatrix().multiplyToRef(inverse,relative);
      const positions=mesh.getVerticesData(VertexBuffer.PositionKind),normals=mesh.getVerticesData(VertexBuffer.NormalKind),indices=mesh.getIndices();
      if(!positions || !indices)continue;
      const colours=mesh.getVerticesData(VertexBuffer.ColorKind),stride=colours?.length===positions.length/3*4?4:3;
      const world=new Float32Array(positions.length),worldNormals=new Float32Array(positions.length);
      const point=new Vector3(),out=new Vector3();
      for(let v=0;v<positions.length;v+=3){
        point.set(positions[v],positions[v+1],positions[v+2]);Vector3.TransformCoordinatesToRef(point,relative,out);
        world[v]=out.x;world[v+1]=out.y;world[v+2]=out.z;
        if(normals){point.set(normals[v],normals[v+1],normals[v+2]);Vector3.TransformNormalToRef(point,relative,out);out.normalize();worldNormals[v]=out.x;worldNormals[v+1]=out.y;worldNormals[v+2]=out.z;}
        else worldNormals[v+1]=1;
      }
      const parts=middle?[{triangles:Array.from({length:indices.length/3},(_,i)=>i*3)}]:partsOf(world,indices);
      sources.push({...info,world,normals:worldNormals,indices,colours,stride,parts});
    }
    const diagonal=entry.radius*2;
    const build=(glow,options)=>{
      const group=sources.filter(s=>s.glow===glow);
      const all=group.flatMap(source=>source.parts.map(part=>({...part,source})));
      const kept=middle?all:keepParts(all,diagonal,options);
      if(!kept.length)return null;
      const positions=[],normals=[],colours=[],indices=[];
      for(const part of kept){
        const source=part.source,remap=new Map();
        for(const t of part.triangles)for(let k=0;k<3;k++){
          const v=source.indices[t+k];let n=remap.get(v);
          if(n===undefined){
            n=positions.length/3;remap.set(v,n);
            positions.push(source.world[v*3],source.world[v*3+1],source.world[v*3+2]);normals.push(source.normals[v*3],source.normals[v*3+1],source.normals[v*3+2]);
            if(source.paint)source.paint(colours,source.world[v*3],source.world[v*3+2],source.normals[v*3+2]);
            else {
              const own=source.colours?[source.colours[v*source.stride],source.colours[v*source.stride+1],source.colours[v*source.stride+2]]:[1,1,1];
              colours.push(source.colour[0]*own[0],source.colour[1]*own[1],source.colour[2]*own[2],1);
            }
          }
          indices.push(n);
        }
      }
      const mesh=new Mesh('ship lod '+(glow?'glow ':'body ')+entry.key,scene);
      const data=new VertexData();Object.assign(data,{positions,normals,colors:colours,indices});data.applyToMesh(mesh);
      mesh.material=materials()[glow?1:0];mesh.isPickable=true;mesh.setEnabled(false);
      return mesh;
    };
    const body=build(false,{}),glow=build(true,{fraction:0,budget:1200});
    return {meshes:[body,glow].filter(Boolean),vertices:[body,glow].reduce((n,m)=>n+(m?.getTotalVertices()??0),0)};
  }

  function request(entry){
    let template=templates.get(entry.key);
    if(template)return template;
    let middle;
    try{
      // A reduced source from the hull builder still bakes into the shared body and glow.
      middle=entry.profile?.createMiddle?.();
      template=generate(entry,middle);
    }
    catch(error){
      console.warn('Using full hull for failed ship LOD',entry.key,error);
      template={meshes:[],vertices:0};
    }
    finally{middle?.dispose();}
    templates.set(entry.key,template);
    return template;
  }

  function showMid(entry,template){
    if(!entry.mid){
      entry.mid=template.meshes.map(source=>{const copy=copyStaticMesh(source,entry.root,'lod '+source.name);copy.setEnabled(true);copy.isPickable=true;return copy;});
      onAttach?.(entry.root);
    }
    entry.hidden=entry.root.getChildMeshes(false).filter(mesh=>!entry.mid.includes(mesh) && mesh.isVisible);
    for(const mesh of entry.hidden)mesh.isVisible=false;
    for(const mesh of entry.mid)mesh.isVisible=true;
    entry.shape='mid';
  }
  function showNear(entry){
    for(const mesh of entry.hidden??[])if(!mesh.isDisposed())mesh.isVisible=true;
    entry.hidden=null;
    for(const mesh of entry.mid??[])mesh.isVisible=false;
    entry.shape='near';
  }

  return {
    /** Register a freshly built NPC hull root (call before effects, batteries and scorches add their meshes). `key` names the hull design. */
    track(root,key){
      if(entries.has(root))return;
      const {min,max}=root.getHierarchyBoundingVectors(true),radius=Vector3.Distance(min,max)/2;
      if(!(radius>0))return;
      const entry={root,key:String(key),radius,sources:root.getChildMeshes(false),profile:root.metadata?.shipLod,
        level:'near',shape:'near',mid:null,hidden:null,far:false};
      entries.set(root,entry);
      root.onDisposeObservable.addOnce(()=>entries.delete(root));
    },
    /** Per frame for one tracked root: returns 'near' | 'mid' | 'far' and applies it. Untracked roots stay at full detail. */
    update(root,{exempt=false,keepDrawn=false}={}){
      const entry=entries.get(root);
      if(!entry)return 'near';
      const p=root.position,c=camera.position,distance=Math.hypot(p.x-c.x,p.y-c.y,p.z-c.z);
      const coverage=screenCoverage(entry.radius,distance,Math.tan(camera.fov/2));
      const level=enabled==='mid' && !exempt?'mid':nextLevel(entry.level,coverage,{
        exempt:exempt || enabled===false,keepDrawn,distance,fleetSize:entries.size,midCoverage:entry.profile?.midCoverage});
      entry.level=level;
      if(level==='far'){
        if(!entry.far){entry.far=true;setHidden?.(root,true);}
        return level;
      }
      const wants=level==='mid'?request(entry):null;
      if(level==='mid' && wants.meshes.length && entry.shape!=='mid')showMid(entry,wants);
      else if(level==='near' && entry.shape!=='near')showNear(entry);
      if(entry.far){entry.far=false;setHidden?.(root,false);}
      return level==='mid' && entry.shape!=='mid'?'near':level;
    },
    levelOf:root=>entries.get(root)?.level??'near',
    /** Diagnostics: switch the whole LOD off (everything full detail) for before/after comparisons. */
    setEnabled(on){enabled=on==='mid'?'mid':!!on;},
    info:()=>[...entries.values()].map(e=>({key:e.key,radius:e.radius,level:e.level,shape:e.shape,far:e.far})),
    isNear:root=>(entries.get(root)?.shape??'near')==='near',
    stats(){
      const out={tracked:entries.size,near:0,mid:0,far:0,templates:templates.size,templateVertices:0};
      for(const entry of entries.values())out[entry.far?'far':entry.shape==='mid'?'mid':'near']++;
      for(const template of templates.values())out.templateVertices+=template.vertices;
      return out;
    },
    dispose(){
      for(const template of templates.values())for(const mesh of template.meshes)mesh.dispose();
      templates.clear();entries.clear();bodyMaterial?.dispose();glowMaterial?.dispose();bodyMaterial=glowMaterial=null;
    },
  };
}
export {LOD};
