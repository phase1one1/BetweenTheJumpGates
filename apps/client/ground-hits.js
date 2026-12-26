// Where fire from orbit comes down (body-strike-view.js): the snapshot's impacts with `ground: true` (combat-strike.mjs groundImpact), whichever ship
// fired them. Each hit is one flash on the ground; what burns afterwards is the place's own look (ground-looks.json, or a strike of the
// kind `burning`). The simulation keeps an impact for a fraction of a second, so the flashes live here, in a fixed pool built on the first hit and
// disposed with the view.
export const GROUND_HITS=Object.freeze({flashes:12,flashSeconds:1.3,flashRadius:150});

// Which impacts are new: ids already drawn are forgotten once the snapshot no longer holds them.
export function newGroundHits(impacts,seen){
  const hits=(impacts??[]).filter(hit=>hit.ground&&[hit.x,hit.y,hit.z].every(Number.isFinite)),fresh=hits.filter(hit=>!seen.has(hit.id));
  seen.clear();for(const hit of hits)seen.add(hit.id);
  return fresh;
}

export function createGroundHits(B,scene,{centre}){
  const seen=new Set();let flashes=[],materials=[],textures=[],next=0;
  function glow(name,stops){
    const texture=new B.DynamicTexture(name,{width:128,height:128},scene,true),ctx=texture.getContext(),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
    for(const [at,color] of stops)gradient.addColorStop(at,color);
    ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);texture.update();texture.hasAlpha=true;textures.push(texture);
    const material=new B.StandardMaterial(name,scene);
    Object.assign(material,{disableLighting:true,diffuseColor:B.Color3.Black(),emissiveColor:B.Color3.Black(),emissiveTexture:texture,opacityTexture:texture,backFaceCulling:false,disableDepthWrite:true,
      alphaMode:B.Engine.ALPHA_ADD});
    materials.push(material);return material;
  }
  function board(name,material){
    const mesh=B.MeshBuilder.CreatePlane(name,{size:2},scene);
    Object.assign(mesh,{material,billboardMode:B.Mesh.BILLBOARDMODE_ALL,isPickable:false});mesh.setEnabled(false);return mesh;
  }
  function build(){
    const blast=glow('ground flash',[[0,'rgba(255,255,244,1)'],[.18,'rgba(255,214,140,.95)'],[.5,'rgba(255,110,34,.42)'],[1,'rgba(200,40,8,0)']]);
    flashes=Array.from({length:GROUND_HITS.flashes},()=>({mesh:board('ground flash',blast),at:-Infinity}));
  }
  const upAt=point=>point.subtract(centre).normalize();
  return {
    sync(impacts,seconds,reduced=false){
      const fresh=newGroundHits(impacts,seen);
      if(fresh.length&&!flashes.length)build();
      for(const hit of fresh){
        const point=new B.Vector3(hit.x,hit.y,hit.z),up=upAt(point);
        const flash=flashes[next++%flashes.length];
        flash.at=seconds;flash.mesh.position.copyFrom(point.add(up.scale(14)));
      }
      for(const {mesh,at} of flashes){
        const p=(seconds-at)/GROUND_HITS.flashSeconds,on=p>=0&&p<1;mesh.setEnabled(on);if(!on)continue;
        mesh.scaling.setAll(GROUND_HITS.flashRadius*(.35+.65*Math.sqrt(p)));mesh.visibility=(1-p)*(reduced?.45:1);
      }
    },
    state:()=>({flashing:flashes.filter(flash=>flash.mesh.isEnabled()).length}),
    dispose(){
      for(const {mesh} of flashes)mesh.dispose();
      for(const material of materials)material.dispose();for(const texture of textures)texture.dispose();
      flashes=[];materials=[];textures=[];seen.clear();
    },
  };
}
