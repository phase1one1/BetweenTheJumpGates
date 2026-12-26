// A battle far behind the real one (node field `distantBattle`): soft flashes and thin beams at one place in the sky. A fixed pool of discs and
// boxes that keeps its distance from the camera, so no ship ever reaches it. Client only: no sound, no ship, nothing to hit.
import {BATTLE_SIDES} from '../../packages/sim/scenery-rules.mjs';

const FLASHES=22,BEAMS=10,RANGE=30000,SWEEP=1.2;
export function createDistantBattleView(B,scene,{glowTexture,material}){
  let kit,row,last=0;
  const centre=new B.Vector3(),way=new B.Vector3(),side=new B.Vector3(),up=new B.Vector3(),a=new B.Vector3(),b=new B.Vector3();
  function build(){
    const colors=['#fff1d6',...row.sides.map(id=>BATTLE_SIDES[id])],flash=colors.map(color=>Object.assign(material('distant flash',color),{opacityTexture:glowTexture()})),beam=colors.slice(1).map(color=>material('distant beam',color));
    const disc=()=>{const mesh=B.MeshBuilder.CreateDisc('distant flash',{radius:1,tessellation:18},scene);mesh.billboardMode=B.Mesh.BILLBOARDMODE_ALL;return mesh;};
    const make=(mesh,extra)=>{mesh.isPickable=false;mesh.setEnabled(false);return {mesh,at:Infinity,seconds:1,...extra};};
    kit={sides:row.sides.join(),materials:[...flash,...beam],flash,beam,flashes:Array.from({length:FLASHES},()=>make(disc())),beams:Array.from({length:BEAMS},()=>make(B.MeshBuilder.CreateBox('distant beam',{size:1},scene)))};
  }
  function clear(){if(!kit)return;for(const item of [...kit.flashes,...kit.beams])item.mesh.dispose();for(const mat of kit.materials)mat.dispose(false,false);kit=undefined;}
  const pick=n=>Math.floor(Math.random()*n);
  // A place in the battle, in radians from its middle: wider than it is high, thicker towards the middle.
  const spot=()=>{const wide=row.spread*Math.PI/360,r=Math.sqrt(-Math.log(1-Math.random()*.95))*.6,t=Math.random()*Math.PI*2;return [Math.cos(t)*r*wide,Math.sin(t)*r*wide*.4];};
  const place=([x,y],out)=>out.copyFrom(centre).addInPlace(way).addInPlace(side.scale(x*RANGE)).addInPlace(up.scale(y*RANGE));
  function start(seconds,dt,reduced){
    const rate=row.busy*(reduced?.4:1);
    if(Math.random()<dt*6*rate){
      const item=kit.flashes.find(entry=>seconds>=entry.at+entry.seconds||entry.at===Infinity);
      if(item){const big=Math.random()<.12;Object.assign(item,{at:seconds,seconds:big?2.2:.5+Math.random()*.7,size:RANGE*(big?.075:.016+Math.random()*.024),spot:spot()});item.mesh.material=kit.flash[big?0:pick(3)];}
    }
    if(Math.random()<dt*3.2*rate){
      const item=kit.beams.find(entry=>seconds>=entry.at+entry.seconds||entry.at===Infinity);
      if(item){const from=spot(),to=spot();Object.assign(item,{at:seconds,seconds:SWEEP*(.5+Math.random()*.7),from,to,turn:(Math.random()-.5)*.05});item.mesh.material=kit.beam[pick(2)];}
    }
  }
  return {
    sync(state){
      row=state.distantBattle??null;
      if(!row){clear();return;}
      if(kit&&kit.sides!==row.sides.join())clear();
      if(!kit)build();
    },
    frame(seconds,reduced){
      const dt=Math.min(.4,Math.max(0,seconds-last));last=seconds;
      const camera=scene.activeCamera;if(!row||!kit||!camera)return;
      centre.copyFrom(camera.globalPosition);way.set(...row.position).subtractInPlace(centre);
      const length=way.length();if(!(length>1))return;
      way.scaleInPlace(1/length);B.Vector3.CrossToRef(Math.abs(way.y)>.95?B.Vector3.Right():B.Vector3.Up(),way,side);side.normalize();B.Vector3.CrossToRef(way,side,up);way.scaleInPlace(RANGE);
      start(seconds,dt,reduced);
      for(const item of kit.flashes){
        const t=(seconds-item.at)/item.seconds,shown=t>=0&&t<1;item.mesh.setEnabled(shown);if(!shown)continue;
        place(item.spot,item.mesh.position);item.mesh.scaling.setAll(item.size*(.6+.6*t));item.mesh.visibility=Math.min(1,t/.08)*(1-t)**.8;
      }
      for(const item of kit.beams){
        const t=(seconds-item.at)/item.seconds,shown=t>=0&&t<1;item.mesh.setEnabled(shown);if(!shown)continue;
        place(item.from,a);place([item.to[0]+item.turn*t,item.to[1]],b);
        const span=B.Vector3.Distance(a,b);item.mesh.position.copyFrom(a).addInPlace(b).scaleInPlace(.5);item.mesh.scaling.set(RANGE*.0028,RANGE*.0028,span);item.mesh.lookAt(b);item.mesh.visibility=Math.min(1,t/.1,(1-t)/.3)*.9;
      }
    },
    dispose(){clear();},
  };
}
