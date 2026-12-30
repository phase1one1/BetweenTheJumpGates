import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {makeStationBuilder} from './station-kit.js';
import {createMasonry} from './site-masonry.js';
import {createPalaceSmoke} from './palace-smoke.js';
import {glowSpot,ground,groundSheet,plan,siteLevel,spot,step} from './site-kit.js';
import {seeded} from './body-strike-layout.js';
import {stepped,stepsOf} from './build-queue.js';

// A landing site that is a town in districts (packages/sim/ground-districts.mjs): each district is one mesh for each state it has been seen in,
// built when it is first needed, so a district can lie in ruins beside one that has been rebuilt. The style says what the town is:
//   {name, area, districts, houses, haze, sheet(scene) => {wall, light, cells}, house(M, row, broken, mended, cells), landmarks(M, districtId, state, cells),
//    always(M, cells), occupied?(M, cells), paintGround(c, area), paintDetail?(c, district, state), colors:{street, dust, lamp}, roads, fade:[near, far], shade,
//    distant?(M, row, broken, mended, cells): a house in a few faces, for a town seen from afar (city-level.mjs)}
// `burning` draws the ruins with embers in the streets and smoke over them.
const shapeOf=state=>state==='burning'?'ruined':state,litState=state=>state==='whole'||state==='repaired';

// Drawing it takes a few hundred milliseconds, so both the site and each new state of it are made in steps (build-queue.js); the state
// before stays in view until the new one is whole.
export const createCitySite=stepped(function*(scene,material,style){
  const root=new TransformNode(style.name,scene),{area,districts,houses}=style;root.setEnabled(false);
  const sheet=style.sheet(scene),{cells}=sheet;
  yield;
  yield* stepsOf(houses); // laid out once, and kept
  // `fill` stands for light from the sky: the sun is low over most sites, and roofs and streets would be black without it.
  const textured=(name,wall,light)=>{const m=material(style.name+' '+name,style.shade??'#b4b0ac',style.fill??'#2c2a28','#050505');m.diffuseTexture=wall;if(light)m.emissiveTexture=light;return m;};
  const stone=textured('buildings',sheet.wall,sheet.light);sheet.light.level=1.25;
  const land=textured('ground',null);land.useAlphaFromDiffuseTexture=true;land.zOffset=-1;land.disableDepthWrite=true;
  const glow=material(style.name+' lights','#000000','#000000','#000000');glow.disableLighting=true;glow.alphaMode=Constants.ALPHA_ADD;glow.alpha=.999;glow.disableDepthWrite=true;glow.zOffset=-2;
  const G=makeStationBuilder(scene);groundSheet(G,root,land,area,1.2,48);groundSheet(G,root,glow,area,1.6,48);
  for(const mesh of G.build()){mesh.name=mesh.material.name;mesh.alphaIndex=mesh.material===land?1:2;}
  yield;
  const masonry=draw=>{const M=createMasonry(scene,root,stone);draw(M);return M;};
  const never=mesh=>{mesh?.setEnabled(false);return mesh;};// until show()
  const always=[...root.getChildMeshes(),masonry(M=>style.always(M,cells)).build(style.name+' landing pad')];
  yield;
  const built=new Map();// 'district|shape' -> mesh
  const broken=(row,k=7919)=>{const v=Math.sin(row.x*12.9898+row.z*78.233+k)*43758.5453;return v-Math.floor(v);};
  function* mesh(id,shape,far){
    const key=id+'|'+shape+(far?'|far':''),house=far?style.distant:style.house;
    if(built.has(key))return;
    const M=createMasonry(scene,root,stone);let count=0;
    for(const row of houses())if(row.district===id){
      if(++count%60===0)yield;
      const t=(.84+.3*row.tone)*(1-style.haze*step(260,620,Math.hypot(row.x,row.z)));M.paint(t*1.03,t,t*.97);house(M,row,shape==='ruined'?broken(row):0,shape==='repaired'&&broken(row)>.24,cells);
    }
    yield;
    M.paint(1);style.landmarks(M,id,shape,cells);
    yield;
    built.set(key,never(M.build(style.name+' '+key)));
    yield;
  }
  let occupiedMesh,smoke,smokeRoot,current,states={},textures=[],level='near';
  // Only the meshes of the present distance are drawn. Both are built together, so that nothing is built during the approach.
  function show(){
    for(const [key,entry] of built)entry?.setEnabled(level!=='hidden'&&shown.has(key)&&(!style.distant||key.endsWith('|far')===(level==='far')));
    for(const entry of always)entry?.setEnabled(level!=='hidden');
    occupiedMesh?.setEnabled(level!=='hidden'&&current?.startsWith('occupied'));smokeRoot?.setEnabled(level!=='hidden');
  }
  let shown=new Set();const follow=siteLevel(scene,root,style.fade[1],next=>{level=next;show();});
  // The painted ground and its lights for `states`; `occupied`: no cooking fires.
  function* paint(states,occupied,name){
    const ink=plan(scene,style.name+' ground',area,2048),{c}=ink,random=seeded(411);
    style.paintGround(c,area);
    yield;
    const lane=h=>{const s=Math.sin(h.turn),k=Math.cos(h.turn),a=h.width/2+2,b=h.depth/2+3.4;return [[h.x-a*k+b*s,h.z+a*s+b*k],[h.x+a*k+b*s,h.z-a*s+b*k]];};
    const dust=glowSpot(style.colors.dust);for(const h of houses())spot(c,dust,h.x,h.z,22,.4);
    c.lineCap=c.lineJoin='round';c.strokeStyle=style.colors.street;c.lineWidth=3.6;for(const h of houses()){const [a,b]=lane(h);c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();}
    style.paintRoads(c,name,states);
    yield;
    const soot=glowSpot('14,10,9');
    let count=0;
    for(const h of houses()){
      if(++count%400===0)yield;
      const state=states[h.district],down=!litState(state)&&broken(h)>.24;
      c.fillStyle=style.shadow??'rgba(20,12,12,.34)';c.save();c.translate(h.x,h.z);c.rotate(-h.turn);c.fillRect(-h.width/2-.8,-h.depth/2-.8,h.width+1.6,h.depth+1.6);c.restore();
      if(!down)c.fillRect(h.x-h.width*.5,h.z-h.depth/2-h.height*1.1,h.width,h.height*.8);
      else for(let i=0;i<5;i++){c.fillStyle=random()>.5?'rgba(226,178,146,.55)':'rgba(44,28,24,.5)';c.fillRect(h.x+(random()-.5)*h.width*2.1,h.z+(random()-.5)*h.depth*2.1,1+2.6*random(),1+2.6*random());}
    }
    for(const d of districts){
      yield;
      if(!litState(states[d.id])){
        // Craters and soot where the strikes came down.
        for(let i=0;i<9;i++){const a=random()*6.283,r=d.radius*Math.sqrt(random()),x=d.x+r*Math.cos(a),z=d.z+r*Math.sin(a),size=4+7*random();for(let k=0;k<3;k++)spot(c,soot,x,z,size*3.2,.8);
          c.fillStyle='#120d0c';c.beginPath();c.arc(x,z,size*.75,0,7);c.fill();c.strokeStyle='rgba(168,130,104,.55)';c.lineWidth=size*.18;c.beginPath();c.arc(x,z,size*.86,0,7);c.stroke();}
      }
      style.paintDetail?.(c,d,states[d.id]);
    }
    c.globalCompositeOperation='destination-in';const [near,far]=style.fade,edge=c.createRadialGradient(0,0,near,0,0,far);edge.addColorStop(0,'#000');edge.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=edge;c.fillRect(-4000,-4000,8000,8000);c.globalCompositeOperation='source-over';
    yield;
    ink.texture.hasAlpha=true;ink.done();
    yield;
    // Light on the ground: lamps where people live, embers where it burns.
    const night=plan(scene,style.name+' lights',area,2048),g=night.c,lamp=glowSpot(style.colors.lamp),red=glowSpot('255,72,16'),hot=glowSpot('255,150,58'),half=area.span/2;
    g.fillStyle='#000';g.fillRect(area.x-half,area.z-half,area.span,area.span);g.globalCompositeOperation='lighter';
    for(const h of houses()){
      const state=states[h.district];
      if(litState(state)){spot(g,lamp,h.x,h.z,20,.13);if(random()>.25)spot(g,lamp,...lane(h)[1],4,.55+.4*random());}
      else if(state==='burning'){if(broken(h,3)>.3){spot(g,red,h.x,h.z,24,.3);if(random()>.4)spot(g,hot,h.x+(random()-.5)*12,h.z+(random()-.5)*12,5+8*random(),.7);}}
      else if(!occupied&&broken(h,5)>.965)spot(g,hot,...lane(h)[1],5,.8);// a cooking fire
    }
    style.paintLamps?.(g,lamp,id=>litState(states[id]));
    yield;
    night.done();
    return [ink.texture,night.texture];
  }
  function smoulder(){
    smoke?.dispose();smoke=undefined;
    const burning=districts.filter(d=>states[d.id]==='burning');
    if(!burning.length)return;
    smokeRoot??=Object.assign(new TransformNode(style.name+' smoke',scene),{parent:root});
    const random=seeded(77);
    smoke=createPalaceSmoke(scene,smokeRoot,burning.flatMap(d=>[0,1,2].map(i=>{const a=random()*6.283,r=i*d.radius*.42,x=d.x+r*Math.cos(a),z=d.z+r*Math.sin(a);return {x,y:ground(x,z,3).at[1],z,size:d.radius*(i?.2:.32)};})));
  }
  const stateKey=(look,rows)=>(look??'')+'|'+districts.map(d=>rows?.find(row=>row.id===d.id)?.state??'whole').join();
  return {
    root,label:style.name,
    // `look` and `rows` {id, state} come with the pilot's snapshot (ground-look.mjs); without rows every district is whole.
    dressed:(look,rows)=>stateKey(look,rows)===current,
    /** Build what this state needs, then show it in the last step. */
    *dress(look,rows){
      const next=stateKey(look,rows),[name,row]=next.split('|'),list=row.split(','),after=Object.fromEntries(districts.map((d,i)=>[d.id,list[i]])),keys=new Set();
      for(const d of districts)for(const far of style.distant?[false,true]:[false]){const shape=shapeOf(after[d.id]);yield* mesh(d.id,shape,far);keys.add(d.id+'|'+shape+(far?'|far':''));}
      if(look==='occupied'&&style.occupied&&!occupiedMesh)occupiedMesh=never(masonry(M=>style.occupied(M,cells)).build(style.name+' guard posts'));
      const painted=yield* paint(after,name.startsWith('occupied'),name);
      yield;
      for(const texture of textures)texture.dispose();
      textures=painted;[land.diffuseTexture,glow.emissiveTexture]=painted;
      current=next;states=after;shown=keys;
      smoulder();show();
    },
    place(pose){
      root.setEnabled(!!pose);if(!pose)return;
      root.position.set(pose.x,pose.y,pose.z);root.rotation.set(-pose.pitch,pose.yaw,0);
    },
    frame(seconds){
      if(!root.isEnabled())return;
      if(follow()==='hidden'||!smoke)return;
      glow.emissiveTexture.level=.9+.07*Math.sin(seconds*3.1)+.05*Math.sin(seconds*7.7+1);smoke.frame(seconds,scene.activeCamera);
    },
  };
});
