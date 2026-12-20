// The failure cinematic (packages/sim/body-strike.mjs kind 'glass', chapter 4.4): every living platform burns the planet's face, and scorch
// spreads under the beams. Input from the pilot's own snapshot: a strike row {id, kind:'glass', age, froms:[[x,y,z],...]} (age in seconds, at
// most 16). Beams grow in over 2 s; scorch discs appear one by one and widen, so by the end the lit side is pocked and glowing. Never a lasting
// change: when the row is gone every mesh is hidden. Built once on first use, disposed with the body-strike view. Cosmetic only.
const BEAMS=6,SCORCH=36,SECONDS=16;
const clamp=value=>Math.max(0,Math.min(1,value));
function seeded(seed){let s=seed>>>0;return()=>{s=(s+0x6d2b79f5)>>>0;let t=Math.imul(s^(s>>>15),s|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}

export function createGlassStrikeView(B,scene,{body,onShake}){
  const centre=new B.Vector3(body.x,body.y,body.z),radius=body.radius;
  const materials=[],textures=[],meshes=[];
  let beams=null,scorch=null,shook=false;
  function material(name,color){
    const mat=new B.StandardMaterial(name,scene);
    mat.disableLighting=true;mat.diffuseColor=B.Color3.Black();mat.emissiveColor=B.Color3.FromHexString(color);mat.backFaceCulling=false;mat.disableDepthWrite=true;
    mat.alphaMode=B.Engine.ALPHA_ADD;materials.push(mat);return mat;
  }
  function build(){
    const beamMaterial=material('glass beam','#ffd9a0');
    const texture=new B.DynamicTexture('glass scorch',{width:64,height:64},scene,true),ctx=texture.getContext(),gradient=ctx.createRadialGradient(32,32,0,32,32,32);
    gradient.addColorStop(0,'rgba(255,230,170,1)');gradient.addColorStop(.35,'rgba(255,120,40,.7)');gradient.addColorStop(1,'rgba(120,20,0,0)');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);texture.update();texture.hasAlpha=true;textures.push(texture);
    const scorchMaterial=material('glass scorch','#ffffff');scorchMaterial.emissiveTexture=texture;scorchMaterial.opacityTexture=texture;scorchMaterial.emissiveColor=B.Color3.Black();
    beams=Array.from({length:BEAMS},()=>{
      const mesh=B.MeshBuilder.CreateBox('glass beam',{width:1,height:1,depth:1},scene);mesh.material=beamMaterial;mesh.isPickable=false;mesh.setEnabled(false);meshes.push(mesh);return mesh;
    });
    scorch=Array.from({length:SCORCH},()=>{
      const disc=B.MeshBuilder.CreateDisc('glass scorch',{radius:1,tessellation:16,sideOrientation:B.Mesh.DOUBLESIDE},scene);
      disc.material=scorchMaterial;disc.isPickable=false;disc.setEnabled(false);meshes.push(disc);return disc;
    });
  }
  function hide(){if(beams){for(const mesh of beams)mesh.setEnabled(false);for(const disc of scorch)disc.setEnabled(false);}shook=false;}
  const from=new B.Vector3(),aim=new B.Vector3(),normal=new B.Vector3();
  return {
    // Returns true while a glass strike is drawn (the caller leaves the globe as it is).
    sync(strikes,seconds,reduced=false){
      const strike=strikes.find(row=>row.kind==='glass');
      if(!strike){hide();return false;}
      if(!beams)build();
      const age=Math.min(SECONDS,strike.age),ships=strike.froms??(strike.from?[strike.from]:[]);
      const random=seeded(2261);
      // Scorch points cluster round the point facing the first ship and spread as the strike goes on.
      const lead=ships[0]?new B.Vector3(ships[0][0],ships[0][1],ships[0][2]).subtract(centre).normalize():new B.Vector3(0,1,0);
      const tangent=Math.abs(lead.y)>.9?new B.Vector3(1,0,0):new B.Vector3(0,1,0),u=B.Vector3.Cross(lead,tangent).normalize(),v=B.Vector3.Cross(lead,u);
      const points=scorch.map((disc,i)=>{
        const born=i/SCORCH*(SECONDS-3)+random()*1.5,spread=.15+.55*(i/SCORCH),angle=random()*Math.PI*2,r=Math.sqrt(random())*spread;
        normal.copyFrom(lead).addInPlace(u.scale(Math.cos(angle)*r)).addInPlace(v.scale(Math.sin(angle)*r)).normalize();
        return {disc,born,direction:normal.clone(),size:radius*(.03+random()*.05)};
      });
      for(const {disc,born,direction,size} of points){
        const t=clamp((age-born)/2.5);
        if(t<=0){disc.setEnabled(false);continue;}
        disc.position.copyFrom(centre.add(direction.scale(radius*1.003)));disc.lookAt(disc.position.add(direction));
        disc.scaling.setAll(size*(.5+t*(reduced?.8:1.6)));disc.visibility=.5+.5*t;disc.setEnabled(true);
      }
      const grow=clamp(age/2);
      beams.forEach((mesh,i)=>{
        const ship=ships[i];
        if(!ship){mesh.setEnabled(false);return;}
        from.set(ship[0],ship[1],ship[2]);
        const dir=from.subtract(centre).normalize();
        aim.copyFrom(dir).addInPlace(u.scale((i-ships.length/2)*.05)).normalize();
        const target=centre.add(aim.scale(radius*1.002)),span=B.Vector3.Distance(from,target);
        mesh.position.copyFrom(from.add(target).scale(.5));mesh.scaling.set(radius*.006*grow,radius*.006*grow,span);mesh.lookAt(target);
        mesh.visibility=(.35+.4*Math.sin(seconds*9+i))*grow+.25*grow;mesh.setEnabled(span>1);
      });
      if(!shook&&age<1.5){shook=true;onShake?.(.35);}
      return true;
    },
    state:()=>({built:!!beams,beams:beams?beams.filter(mesh=>mesh.isEnabled()).length:0,scorch:scorch?scorch.filter(disc=>disc.isEnabled()).length:0}),
    dispose(){
      for(const mesh of meshes)mesh.dispose(false,false);for(const mat of materials)mat.dispose(false,true);for(const texture of textures)texture.dispose();
      meshes.length=0;materials.length=0;textures.length=0;beams=scorch=null;shook=false;
    },
  };
}
