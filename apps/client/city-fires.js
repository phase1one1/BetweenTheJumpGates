// A burning city seen from orbit (body-strike-view.js, a `bombard` strike with `city`): fires lying on the ground around one place, thick in the
// middle and thinner outside, in three groups that flicker apart, under a dim red glow. Its smoke trails
// off downwind over the ground, grey against the dark land and several times as wide as the fires, so the place shows from orbit by day. Built on first use, disposed
// with the view; only the smoke moves.
import {seeded} from './body-strike-layout.js';
import {puffTexture} from './palace-smoke.js';
const FIRES=180,GROUPS=3,SPREAD=.055;// the city's half width, in planet radii
// The trail, in planet radii: how far it reaches, half its width at the city and at its end. DRIFT is the share of the way a puff goes in a second.
const PUFFS=130,TRAIL=.62,WIDE=[.045,.2],DRIFT=.0016,WIND=.6;// WIND: its bearing over the ground

export function createCityFires(B,scene,{centre,radius}){
  let parts=[],textures=[],key='',smoke=null;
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
  // One mesh of puffs lying on the ground. A puff leaves the fires, spreads, rises a little and thins out; then it starts again.
  function buildSmoke(city){
    const random=seeded(90),{up,side,ahead}=frame(city),puffs=Array.from({length:PUFFS},(_,i)=>({start:i/PUFFS,off:random()+random()-1,turn:random()*Math.PI*2,size:.8+.5*random(),shade:.8+.4*random()}));
    const wind=side.scale(Math.cos(WIND)).add(ahead.scale(Math.sin(WIND))),across=B.Vector3.Cross(up,wind);
    const mesh=new B.Mesh('city smoke',scene),data=new B.VertexData(),positions=new Float32Array(PUFFS*12),colors=new Float32Array(PUFFS*16),uvs=[],indices=[];
    for(let i=0;i<PUFFS;i++){uvs.push(0,0,1,0,1,1,0,1);indices.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3);}
    Object.assign(data,{positions,indices,uvs,colors});data.applyToMesh(mesh,true);
    const texture=puffTexture(scene),mat=new B.StandardMaterial('city smoke',scene);textures.push(texture);
    Object.assign(mat,{disableLighting:true,diffuseColor:B.Color3.Black(),specularColor:B.Color3.Black(),emissiveColor:B.Color3.White(),diffuseTexture:texture,useAlphaFromDiffuseTexture:true,disableDepthWrite:true,backFaceCulling:false});
    mesh.material=mat;mesh.hasVertexAlpha=true;mesh.alwaysSelectAsActiveMesh=true;mesh.alphaIndex=4;// under the fires
    const move=seconds=>{
      puffs.forEach(({start,off,turn,size,shade},i)=>{
        const age=(start+seconds*DRIFT)%1,wide=WIDE[0]+(WIDE[1]-WIDE[0])*age**.8,out=TRAIL*age,drift=.05*Math.sin(out*9)*age;
        const way=up.add(wind.scale(out)).add(across.scale(off*wide*.6+drift)).normalize(),lift=radius*(1.007+.016*age**.7),half=radius*wide*.75*size;
        const u=B.Vector3.Cross(way,wind).normalize(),v=B.Vector3.Cross(way,u),c=Math.cos(turn)*half,s=Math.sin(turn)*half;
        [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([a,b],k)=>{
          const x=a*c-b*s,y=a*s+b*c,o=i*12+k*3,q=i*16+k*4,hot=Math.max(0,1-age*9);
          positions[o]=centre.x+way.x*lift+u.x*x+v.x*y;positions[o+1]=centre.y+way.y*lift+u.y*x+v.y*y;positions[o+2]=centre.z+way.z*lift+u.z*x+v.z*y;
          colors[q]=(.34+.16*hot)*shade;colors[q+1]=(.315-.09*hot)*shade;colors[q+2]=(.3-.15*hot)*shade;colors[q+3]=Math.min(1,age*14)*.74*(1-age)**1.05;
        });
      });
      mesh.updateVerticesData('position',positions);mesh.updateVerticesData('color',colors);
    };
    move(0);return {mesh,move};
  }
  function build(city){
    const random=seeded(5422262),{up}=frame(city);
    const haze=patch(up,radius*SPREAD*2.1,1.004);haze.material=glow('city haze',[[0,'rgba(255,90,24,.55)'],[.5,'rgba(190,44,10,.25)'],[1,'rgba(120,20,0,0)']]);
    const flame=glow('city fire',[[0,'rgba(255,236,180,1)'],[.3,'rgba(255,150,50,.9)'],[1,'rgba(255,70,10,0)']]);
    const groups=Array.from({length:GROUPS},()=>[]);
    for(let i=0;i<FIRES;i++)groups[i%GROUPS].push(patch(pointNear(city,random),radius*(.0014+.0045*random()*random()*random()),1.006));
    parts=[haze,...groups.map(list=>{const mesh=B.Mesh.MergeMeshes(list,true,true);mesh.material=flame;return mesh;})];
    for(const mesh of parts){mesh.isPickable=false;mesh.alphaIndex=6;}
    smoke=buildSmoke(city);smoke.mesh.isPickable=false;
  }
  function clear(){smoke?.mesh.dispose(false,true);smoke=null;for(const mesh of parts)mesh.dispose(false,true);for(const texture of textures)texture.dispose();parts=[];textures=[];key='';}
  return {
    pointNear,
    sync(city,seconds,reduced=false){
      const wanted=city?city.join():'';
      if(wanted!==key){clear();if(city)build(city);key=wanted;}
      smoke?.move(reduced?0:seconds);
      parts.forEach((mesh,i)=>{mesh.visibility=reduced?.9:i?.8+.2*Math.sin(seconds*(3.1+i*1.7)+i*2):.9;});
    },
    dispose:clear,
  };
}
