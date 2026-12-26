// A burning city seen from orbit (body-strike-view.js, a `bombard` strike with `city`): fires lying on the ground around one place, thick in the
// middle and thinner outside, in three groups that flicker apart, under a dim red glow. Built on first use, moved never, disposed with the view.
import {seeded} from './body-strike-layout.js';
const FIRES=180,GROUPS=3,SPREAD=.055;// the city's half width, in planet radii

export function createCityFires(B,scene,{centre,radius}){
  let parts=[],textures=[],key='';
  const frame=city=>{
    const up=new B.Vector3(...city).normalize(),side=B.Vector3.Cross(Math.abs(up.y)>.9?new B.Vector3(1,0,0):new B.Vector3(0,1,0),up).normalize();
    return {up,side,ahead:B.Vector3.Cross(up,side)};
  };
  // A direction near the city, most often close to its middle.
  function pointNear(city,random){
    const {up,side,ahead}=frame(city),out=SPREAD*random(),turn=random()*Math.PI*2;
    return up.add(side.scale(Math.cos(turn)*out)).add(ahead.scale(Math.sin(turn)*out*.8)).normalize();
  }
  function glow(name,stops){
    const texture=new B.DynamicTexture(name,{width:64,height:64},scene,true),ctx=texture.getContext(),gradient=ctx.createRadialGradient(32,32,0,32,32,32);
    for(const [at,color] of stops)gradient.addColorStop(at,color);
    ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);texture.update();texture.hasAlpha=true;textures.push(texture);
    const mat=new B.StandardMaterial(name,scene);
    Object.assign(mat,{disableLighting:true,diffuseColor:B.Color3.Black(),emissiveColor:B.Color3.Black(),emissiveTexture:texture,opacityTexture:texture,backFaceCulling:false,disableDepthWrite:true,alphaMode:B.Engine.ALPHA_ADD});
    return mat;
  }
  // A disc flat on the ground.
  function patch(direction,size,lift){
    const mesh=B.MeshBuilder.CreateDisc('city fire',{radius:size,tessellation:12,sideOrientation:B.Mesh.DOUBLESIDE},scene);
    mesh.position.copyFrom(centre.add(direction.scale(radius*lift)));mesh.lookAt(centre);return mesh;
  }
  function build(city){
    const random=seeded(5422262),{up}=frame(city);
    const haze=patch(up,radius*SPREAD*2.1,1.004);haze.material=glow('city haze',[[0,'rgba(255,90,24,.55)'],[.5,'rgba(190,44,10,.25)'],[1,'rgba(120,20,0,0)']]);
    const flame=glow('city fire',[[0,'rgba(255,236,180,1)'],[.3,'rgba(255,150,50,.9)'],[1,'rgba(255,70,10,0)']]);
    const groups=Array.from({length:GROUPS},()=>[]);
    for(let i=0;i<FIRES;i++)groups[i%GROUPS].push(patch(pointNear(city,random),radius*(.0014+.0045*random()*random()*random()),1.006));
    parts=[haze,...groups.map(list=>{const mesh=B.Mesh.MergeMeshes(list,true,true);mesh.material=flame;return mesh;})];
    for(const mesh of parts)mesh.isPickable=false;
  }
  function clear(){for(const mesh of parts)mesh.dispose(false,true);for(const texture of textures)texture.dispose();parts=[];textures=[];key='';}
  return {
    pointNear,
    sync(city,seconds,reduced=false){
      const wanted=city?city.join():'';
      if(wanted!==key){clear();if(city)build(city);key=wanted;}
      parts.forEach((mesh,i)=>{mesh.visibility=reduced?.9:i?.8+.2*Math.sin(seconds*(3.1+i*1.7)+i*2):.9;});
    },
    dispose:clear,
  };
}
