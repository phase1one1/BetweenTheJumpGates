// A wall of debris that comes up a lane (packages/sim/debris-front.mjs, snapshot row `debrisFront`): the belt's rocks as thin instances, with
// billows of dust between them. The rock glows from inside, so that nobody takes it for the belt. All of it is built when the row first arrives, before
// the front moves; from then on only one root moves. The first of the rock is the front itself, which the panel measures from. When the step is over
// the wall stays where it is until the dust has settled, or the pilot leaves the system.
//   sync(row,seconds,systemId) with the row or null, frame(seconds,reduced) each frame, dispose().
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {buildRock,createBeltRockMaterial,rockProfileCount} from './outer-asteroid-view.js';
import {seeded} from './body-strike-layout.js';
import {FRONT_DEPTH,FRONT_LINGER} from '../../packages/sim/scenery-rules.mjs';

const ROCKS=1100,KINDS=3,DUST=30,DEPTH=FRONT_DEPTH,LINGER=FRONT_LINGER,SETTLE=12;// the sim hurts whoever is in the wall as far and as long as it is drawn; SETTLE: seconds in which its dust goes
const WIDE=3000;// a front of this radius has rocks of ordinary size; a wider one has bigger ones, so that it is a wall as well
export function createDebrisFrontView(B,scene){
  let kit,row,at=0,home,over;
  // One soft-edged billow: small puffs heaped together, thickest in the middle.
  function billow(){
    const texture=new B.DynamicTexture('debris billow',{width:256,height:256},scene,true),ctx=texture.getContext(),random=seeded(7);
    ctx.clearRect(0,0,256,256);
    for(let i=0;i<70;i++){
      const turn=random()*Math.PI*2,out=random()**.7*78,size=22+random()*26,x=128+Math.cos(turn)*out,y=128+Math.sin(turn)*out,puff=ctx.createRadialGradient(x,y,0,x,y,size);
      puff.addColorStop(0,'rgba(255,255,255,.2)');puff.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=puff;ctx.fillRect(x-size,y-size,size*2,size*2);
    }
    texture.update();texture.hasAlpha=true;return texture;
  }
  function build(next){
    const root=new B.TransformNode('debris front',scene),random=seeded(41),wide=Math.min(3,Math.max(1,next.radius/WIDE)),rock=createBeltRockMaterial(scene),meshes=[],dust=[];
    // As thick at its edge as in its middle, since a pilot can meet it anywhere; more rocks close to the front, and the big ones further back.
    const spots=Array.from({length:ROCKS},()=>{const back=random()**1.6,turn=random()*Math.PI*2,out=Math.sqrt(random())*next.radius;return {x:Math.cos(turn)*out,y:Math.sin(turn)*out,z:-back*DEPTH,size:8+random()**3*(40+120*back),turn:random()*6.28,tip:random()*6.28};});
    rock.emissiveColor=B.Color3.FromHexString('#5a2410');
    for(const spot of spots){spot.size*=wide;spot.z-=spot.size;}
    for(let kind=0;kind<KINDS;kind++){
      const mine=spots.filter((_,i)=>i%KINDS===kind),mesh=buildRock(scene,(kind*2)%rockProfileCount,false,rock),data=new Float32Array(mine.length*16);
      mine.forEach((spot,i)=>B.Matrix.Compose(new B.Vector3(spot.size,spot.size,spot.size),B.Quaternion.RotationYawPitchRoll(spot.turn,spot.tip,0),new B.Vector3(spot.x,spot.y,spot.z)).copyToArray(data,i*16));
      mesh.isVisible=true;mesh.parent=root;mesh.thinInstanceSetBuffer('matrix',data,16,true);mesh.thinInstanceRefreshBoundingInfo(true);meshes.push(mesh);
    }
    const cloud=new B.StandardMaterial('debris dust',scene);cloud.disableLighting=true;cloud.diffuseColor=B.Color3.Black();cloud.specularColor=B.Color3.Black();
    cloud.emissiveColor=B.Color3.FromHexString('#7d5138');cloud.opacityTexture=billow();cloud.disableDepthWrite=true;cloud.backFaceCulling=false;
    for(let i=0;i<DUST;i++){
      const puff=B.MeshBuilder.CreatePlane('debris dust',{size:1},scene),turn=random()*Math.PI*2,out=Math.sqrt((i+random())/DUST)*next.radius;
      puff.material=cloud;puff.billboardMode=B.Mesh.BILLBOARDMODE_ALL;puff.isPickable=false;puff.setEnabled(false);
      const size=next.radius*(.35+random()*.4);
      puff.scaling.setAll(size);
      // Not a child of the turned root: a picture that faces the camera has to hang free.
      dust.push(Object.assign(puff,{spot:new B.Vector3(Math.cos(turn)*out,Math.sin(turn)*out,-size*.35-random()*DEPTH*.7)}));
    }
    root.rotationQuaternion=new B.Quaternion();
    return {id:next.id,root,meshes,dust,rock,cloud};
  }
  function drop(){
    if(!kit)return;
    for(const mesh of [...kit.meshes,...kit.dust])mesh.dispose();
    kit.rock.dispose(false,true);kit.cloud.dispose(false,true);kit.root.dispose();kit=undefined;
  }
  return {
    active:()=>!!kit,
    sync(next,seconds,systemId){
      if(kit&&(home!==systemId||next&&kit.id!==next.id))drop();
      if(!next){
        if(!kit)row=null;
        else if(!(row?.gone>0)||over!==undefined&&seconds-over>LINGER)drop();
        else over??=seconds;
        return;
      }
      row=next;at=seconds;home=systemId;over=undefined;
      kit??=build(row);
      B.Quaternion.RotationYawPitchRollToRef(Math.atan2(row.dir[0],row.dir[2]),-Math.asin(Math.max(-1,Math.min(1,row.dir[1]))),0,kit.root.rotationQuaternion);// its z axis is the way it goes
    },
    frame(seconds,reduced){
      if(!kit||!row)return;
      const shown=row.gone>0,gone=Math.min(row.long,row.gone+(shown&&over===undefined?row.speed*Math.min(.35,seconds-at):0)),settled=over===undefined?1:Math.max(0,1-(seconds-over)/SETTLE),eye=scene.activeCamera?.globalPosition;
      kit.root.setEnabled(shown);for(const puff of kit.dust)puff.setEnabled(shown&&settled>0);
      if(!shown){
        // The shaders are made ready while it waits, so nothing is compiled as the front begins to move.
        kit.ready||=[[kit.rock,kit.meshes[0]],[kit.cloud,kit.dust[0]]].every(([mat,mesh])=>mat.isReadyForSubMesh(mesh,mesh.subMeshes[0],mat===kit.rock));
        return;
      }
      kit.root.position.set(row.from[0]+row.dir[0]*gone,row.from[1]+row.dir[1]*gone,row.from[2]+row.dir[2]*gone);
      // The dust thins out round a camera that is in it, so the pilot still sees the way out.
      for(const [i,puff] of kit.dust.entries()){
        puff.spot.rotateByQuaternionToRef(kit.root.rotationQuaternion,puff.position);puff.position.addInPlace(kit.root.position);
        const near=eye?B.Vector3.Distance(eye,puff.position)/puff.scaling.x:1;
        puff.visibility=.8*settled*Math.max(0,Math.min(1,(near-.25)*1.6))*(reduced?1:1+.12*Math.sin(seconds*.4+i));
      }
    },
    dispose:drop,
  };
}
