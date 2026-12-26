// The underside of a ship that hides the pilot (packages/sim/mission-cover.mjs). A hull seen from beneath, by night, is a black shape; here its belly
// takes a faint light of its own, green while the pilot is hidden and blue while not, so the ship itself is the place to stay under. The search
// lights of a pass (search-lights-view.js) fall on it too: their pools travel along the hull.
//   createCoverView(B,scene,{resolve, beams}) -> {set(cover), update(elapsed), dispose()}   beams(): [{from, aim}] now lit, at most 2
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {BEAM_LENGTH,BEAM_RADIUS} from './search-lights-view.js';

const HIDDEN=[.07,.27,.15],OPEN=[.1,.21,.39];
// Effects, detail stand-ins and running lights are not the hull.
const notHull=/plume|flame|jet|wash|glow|shield|scorch|spark|trail|beacon|strobe|light|^lod /i;
const LIFT=.3;// metres off the plating, so the two never fight for a pixel

const vertexSource=`precision highp float;
attribute vec3 position;attribute vec3 normal;uniform mat4 world;uniform mat4 viewProjection;varying vec3 vAt;varying vec3 vNormal;varying float vDown;
void main(){vec4 at=world*vec4(position,1.);vAt=at.xyz;vNormal=normalize(mat3(world)*normal);vDown=-normal.y;gl_Position=viewProjection*at;}`;
const fragmentSource=`precision highp float;
varying vec3 vAt;varying vec3 vNormal;varying float vDown;uniform vec3 tint;uniform vec3 eye;uniform float shape[2];uniform vec4 fromA;uniform vec3 aimA;uniform vec4 fromB;uniform vec3 aimB;
float pool(vec4 from,vec3 aim){
  vec3 to=vAt-from.xyz;float along=dot(to,aim);if(from.w<=0.||along<=0.)return 0.;
  float wide=2.+along*shape[1]/shape[0]*1.5,off=length(to-aim*along);
  return from.w*(1.-smoothstep(.25,1.,off/wide))*(1.-smoothstep(.55,1.15,along/shape[0]))*(.45+.55*max(0.,-dot(vNormal,aim)));
}
void main(){
  vec3 view=normalize(eye-vAt);float belly=smoothstep(-.15,.7,vDown),rim=pow(1.-abs(dot(view,vNormal)),2.);
  vec3 light=tint*belly*(.34+.75*rim)+vec3(.95,1.,1.15)*(pool(fromA,aimA)+pool(fromB,aimB))*.85;
  gl_FragColor=vec4(light,1.);
}`;

// The hull as one mesh in its root's own frame: [positions, normals, indices], or null when it has none yet.
function hullShape(B,root){
  const positions=[],normals=[],indices=[],back=B.Matrix.Invert(root.computeWorldMatrix(true)),p=new B.Vector3(),n=new B.Vector3();
  for(const mesh of root.getChildMeshes(false)){
    if(notHull.test(mesh.name)||!mesh.isEnabled()||!mesh.isVisible||mesh.material&&mesh.material.alpha<1)continue;
    const at=mesh.getVerticesData('position'),facing=mesh.getVerticesData('normal'),order=mesh.getIndices();if(!at||!facing||!order)continue;
    const local=mesh.computeWorldMatrix(true).multiply(back),base=positions.length/3,flip=local.determinant()<0;
    for(let i=0;i<at.length;i+=3){
      B.Vector3.TransformCoordinatesFromFloatsToRef(at[i],at[i+1],at[i+2],local,p);B.Vector3.TransformNormalFromFloatsToRef(facing[i],facing[i+1],facing[i+2],local,n);n.normalize();
      positions.push(p.x+n.x*LIFT,p.y+n.y*LIFT,p.z+n.z*LIFT);normals.push(n.x,n.y,n.z);
    }
    for(let i=0;i<order.length;i+=3)indices.push(base+order[i],base+order[i+(flip?2:1)],base+order[i+(flip?1:2)]);
  }
  return indices.length?{positions,normals,indices}:null;
}
export function createCoverView(B,scene,{resolve,beams=()=>[]}){
  let spec,skin,key,at=0;const tint=new B.Vector3(),goal=new B.Vector3(),none={x:0,y:0,z:0,w:0};
  const clear=()=>{if(!skin)return;const {material}=skin;skin.dispose();material?.dispose();skin=null;key=null;};
  function build(root){
    clear();const shape=hullShape(B,root);if(!shape)return;
    skin=new B.Mesh('cover belly',scene);Object.assign(new B.VertexData(),shape).applyToMesh(skin);
    const material=new ShaderMaterial('cover belly light',scene,{vertexSource,fragmentSource},{attributes:['position','normal'],
      uniforms:['world','viewProjection','tint','eye','shape','fromA','aimA','fromB','aimB'],needAlphaBlending:true});
    material.alphaMode=Constants.ALPHA_ONEONE;material.disableDepthWrite=true;material.backFaceCulling=false;
    material.setFloats('shape',[BEAM_LENGTH,BEAM_RADIUS]);
    skin.material=material;skin.isPickable=false;skin.parent=root;tint.set(0,0,0);
  }
  return {
    set(next){spec=next||undefined;},
    update(elapsed){
      const dt=Math.max(0,Math.min(.1,elapsed-at));at=elapsed;
      const root=spec&&resolve(spec.entityId);
      if(!root||!root.isEnabled()){skin?.setEnabled(false);return;}
      if(key!==spec.entityId||skin?.isDisposed()){build(root);if(!skin)return;key=spec.entityId;}
      skin.setEnabled(true);
      const colour=spec.covered?HIDDEN:OPEN,pulse=spec.covered?1:1+.25*Math.sin(elapsed*3);goal.set(colour[0]*pulse,colour[1]*pulse,colour[2]*pulse);
      B.Vector3.LerpToRef(tint,goal,Math.min(1,dt*5),tint);
      const {material}=skin,lit=beams();
      material.setVector3('tint',tint);material.setVector3('eye',scene.activeCamera?.globalPosition??B.Vector3.Zero());
      for(const [i,name] of ['A','B'].entries()){const {x,y,z}=lit[i]?.from??none;material.setVector4('from'+name,{x,y,z,w:lit[i]?1:0});material.setVector3('aim'+name,lit[i]?.aim??none);}
    },
    dispose:clear
  };
}
