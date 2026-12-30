// The work lights a port always burns (`floods` and `markers` of content/systems/station-lights.json). A flood is a lamp on the hull and the
// pool of light it throws on the plating: no scene light, a term in the shader of the station's own materials, at most MAX_FLOODS of them.
// A line of markers is only lamps, and a pier is what they stand on. All of it of a port are two meshes: the glasses, and glows that keep a least size on the screen.
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {LIGHT_COLORS,MAX_FLOODS,standingLights} from '../../packages/sim/station-lights.mjs';

const pools=new WeakMap();// scene -> {at, color}: the floods of the port that stands there now
function poolsOf(scene){
  let pool=pools.get(scene);
  if(!pool){pool={at:new Float32Array(MAX_FLOODS*4),color:new Float32Array(MAX_FLOODS*4)};pools.set(scene,pool);}
  return pool;
}
const METAL=[.07,.08,.09],STRUT=[.17,.175,.18];
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);

class StationFloods extends MaterialPluginBase{
  constructor(material){
    super(material,'station floods',195,{STATIONFLOODS:false});
    this.registerForExtraEvents=true;this._enable(true);this.doNotSerialize=true;
  }
  getClassName(){return 'StationFloods';}
  prepareDefines(defines){defines.STATIONFLOODS=true;}
  getUniforms(){return {externalUniforms:['floodAt','floodColor']};}
  hardBindForSubMesh(buffer,scene,engine,subMesh){
    const {at,color}=poolsOf(scene);
    subMesh.effect?.setArray4('floodAt',at);subMesh.effect?.setArray4('floodColor',color);
  }
  getCustomCode(type){
    return type==='fragment'?{
      CUSTOM_FRAGMENT_DEFINITIONS:`uniform vec4 floodAt[${MAX_FLOODS}]; uniform vec4 floodColor[${MAX_FLOODS}];`,
      // The light falls off to nothing at the reach of the lamp (floodAt.w is 1 / reach squared), and plating that faces away stays dark.
      CUSTOM_FRAGMENT_BEFORE_FOG:`
  vec3 flooded=vec3(0.);
  for(int i=0;i<${MAX_FLOODS};i++){
    vec3 toLamp=floodAt[i].xyz-vPositionW;float d2=dot(toLamp,toLamp),left=1.-d2*floodAt[i].w;
    if(floodColor[i].w>0.&&left>0.)flooded+=floodColor[i].rgb*left*left*max(0.,dot(normalW,toLamp)*inversesqrt(max(.01,d2)));
  }
  color.rgb+=baseColor.rgb*diffuseColor*flooded;`}:null;
  }
}
const takesFloods=material=>material?.getClassName?.()==='StandardMaterial'&&!material.disableLighting&&!material.pluginManager?.getPlugin('station floods');

function glowTexture(scene){
  const texture=new DynamicTexture('station lamp glow',{width:64,height:64},scene,true),ctx=texture.getContext(),gradient=ctx.createRadialGradient(32,32,0,32,32,32);
  for(const [stop,alpha] of [[0,1],[.1,.8],[.26,.26],[.55,.06],[1,0]])gradient.addColorStop(stop,'rgba(255,255,255,'+alpha+')');
  ctx.clearRect(0,0,64,64);ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);texture.update();texture.hasAlpha=true;return texture;
}
const flat=(scene,name)=>{const mat=new StandardMaterial(name,scene);mat.disableLighting=true;mat.diffuseColor=Color3.Black();mat.specularColor=Color3.Black();mat.emissiveColor=Color3.White();return mat;};

/** Gives the model's materials the floods' shader, when the port has floods. Changes no light. */
export function takeFloods(root,portId){
  if(standingLights(portId).floods.length)for(const mesh of root.getChildMeshes(false))if(takesFloods(mesh.material))new StationFloods(mesh.material);
}
/** Lights the station `root` stands for (its children are the model). `frame`: the node in which the marker of the port is the origin and the axes are the system's. */
export function mountStationFloods(scene,root,portId,frame){
  const {floods,lamps,piers}=standingLights(portId),pool=poolsOf(scene);
  pool.color.fill(0);
  if(!lamps.length)return null;
  takeFloods(root,portId);
  const lampRoot=new TransformNode('station lamps',scene);lampRoot.parent=frame;
  const n=lamps.length,positions=new Float32Array(n*12),glass={positions:[],indices:[],colors:[]},glow={indices:[],uvs:[],colors:[]};
  // A box of eight corners in one flat colour.
  const block=(corner,color)=>{
    const base=glass.positions.length/3;
    for(let k=0;k<8;k++){glass.positions.push(...corner(k&1?1:-1,k&2?1:-1,k&4?1:-1));glass.colors.push(...color,1);}
    for(const [a,b,c,d] of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])glass.indices.push(base+a,base+b,base+c,base+a,base+c,base+d);
  };
  // A bar from one point to another; `across` is half its width to the side, `up` half its height, `aside` how far it stands off the line.
  const bar=(from,to,across,up,color,aside=0,lower=0)=>{
    const way=Vector3.FromArray(to).subtract(Vector3.FromArray(from)).normalize(),side=Vector3.Cross(way,Math.abs(way.y)>.9?Vector3.Right():Vector3.Up()).normalize().asArray(),lift=Vector3.Cross(Vector3.FromArray(side),way).asArray();
    block((x,y,z)=>[0,1,2].map(k=>(z<0?from:to)[k]+side[k]*(x*across+aside)+lift[k]*(y*up-lower)),color);
  };
  for(const {from,to,width} of piers){
    bar(from,to,width/2,.3,[.15,.155,.16]);
    for(const s of [-1,1])bar(from,to,.35,.8,[.3,.28,.22],s*width/2);
    bar(from,to,width*.18,.9,METAL,0,1.6);
  }
  lamps.forEach(({at,mount,color,size},i)=>{
    const tint=rgb(LIGHT_COLORS[color]),h=size/2;
    block((x,y,z)=>[at[0]+x*h,at[1]+y*h*.7,at[2]+z*h],tint.map(value=>value+(1-value)*.6));
    if(mount){
      bar(mount,at,.3,.3,STRUT);
      block((x,y,z)=>[at[0]+x*h*1.25,at[1]+h*(1.05+y*.35),at[2]+z*h*1.25],METAL);// its hood
    }
    glow.indices.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3);glow.uvs.push(0,0,1,0,1,1,0,1);for(let k=0;k<4;k++)glow.colors.push(...tint,1);
  });
  const glassMaterial=flat(scene,'station lamp glass'),glowMaterial=flat(scene,'station lamp glow'),texture=glowTexture(scene);
  glassMaterial.backFaceCulling=false;
  Object.assign(glowMaterial,{opacityTexture:texture,alphaMode:Constants.ALPHA_ADD,disableDepthWrite:true,backFaceCulling:false});
  const lens=new Mesh('station lamp glasses',scene),halo=new Mesh('station lamp glows',scene);
  Object.assign(new VertexData(),glass).applyToMesh(lens);
  Object.assign(new VertexData(),{positions,...glow}).applyToMesh(halo,true);
  lens.material=glassMaterial;halo.material=glowMaterial;halo.alwaysSelectAsActiveMesh=true;
  for(const mesh of [lens,halo]){mesh.parent=lampRoot;mesh.isPickable=false;}
  const world=new Vector3(),eye=new Vector3(),right=new Vector3(),up=new Vector3(),inverse=new Matrix();
  return {
    // Once a frame: the pools follow the station, the glows face the camera.
    frame(camera){
      const matrix=lampRoot.computeWorldMatrix(true);
      floods.forEach(({at,color,reach,strength},i)=>{
        Vector3.TransformCoordinatesFromFloatsToRef(...at,matrix,world);
        pool.at.set([world.x,world.y,world.z,1/(reach*reach)],i*4);pool.color.set([...rgb(LIGHT_COLORS[color]).map(value=>value*strength),1],i*4);
      });
      if(!camera)return;
      matrix.invertToRef(inverse);
      Vector3.TransformCoordinatesToRef(camera.globalPosition,inverse,eye);
      const view=camera.getWorldMatrix();
      Vector3.TransformNormalFromFloatsToRef(1,0,0,view,right);Vector3.TransformNormalToRef(right,inverse,right);
      Vector3.TransformNormalFromFloatsToRef(0,1,0,view,up);Vector3.TransformNormalToRef(up,inverse,up);
      lamps.forEach(({at,size,glow:spread},i)=>{
        const away=Math.hypot(at[0]-eye.x,at[1]-eye.y,at[2]-eye.z),h=Math.max(size*spread,away*.0032),lift=Math.min(2,away*.3)/Math.max(1,away);
        const x=at[0]+(eye.x-at[0])*lift,y=at[1]+(eye.y-at[1])*lift,z=at[2]+(eye.z-at[2])*lift;
        [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([a,b],k)=>positions.set([x+(right.x*a+up.x*b)*h,y+(right.y*a+up.y*b)*h,z+(right.z*a+up.z*b)*h],i*12+k*3));
      });
      halo.updateVerticesData('position',positions);
    },
    dispose(){
      pool.color.fill(0);lampRoot.dispose(false,false);texture.dispose();glassMaterial.dispose(false,false);glowMaterial.dispose(false,false);
    },
  };
}
