import {describePilotFit} from '../../packages/sim/flight-content.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import {asteroidAssay,miningDefinition,tungstenId,veinRocks,oreSalePrice} from '../../packages/sim/mining.mjs';
import {commodityRows} from '../../packages/sim/commodity-market.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {asteroidBreakupField} from './asteroid-breakup.js';

export function createMiningScenery(scene) {
 const root=new TransformNode('Spur asteroid cluster',scene);
 const rocks=new Map(),chunks=new Map(),shards=new Map();
 const breakup=asteroidBreakupField(scene),intact=new Set();
 let contacts=[],rockSystem;
 const rock=new StandardMaterial('asteroid iron rock',scene);rock.specularColor=Color3.FromHexString('#262726');
 rock.diffuseTexture=new Texture(new URL('./terrain/basalt.jpg',import.meta.url).href,scene);
 rock.diffuseColor=Color3.FromHexString('#cabfaf');
 const ore=new StandardMaterial('exposed ore seam',scene);ore.diffuseColor=Color3.FromHexString('#785837');ore.specularColor=Color3.FromHexString('#201912');ore.emissiveColor=Color3.FromHexString('#160e06');
 for(const [i,[x,y,z,size]] of veinRocks.entries()) {
   const holder=new TransformNode('ore-rock-'+i,scene);holder.position.set(x,y,z);holder.parent=root;rocks.set(holder.name,holder);
   const m=MeshBuilder.CreatePolyhedron('ore asteroid '+i,{type:i%3,size},scene);m.rotation.set(i*.5,i*.8,i*.3);m.scaling.set(1,.7,1.15);m.material=rock;m.parent=holder;m.isPickable=false;
 }
 const richSeam=new TransformNode('High-yield seam',scene);richSeam.parent=rocks.get(miningDefinition.richRockId);
 const gold=new StandardMaterial('High-yield mineral',scene);
 gold.diffuseColor=Color3.FromHexString('#eda949');gold.emissiveColor=Color3.FromHexString('#85501d');
 const radius=veinRocks.find((_,i)=>'ore-rock-'+i===miningDefinition.richRockId)[3];
 for(let i=0;i<12;i++){
   const angle=i*Math.PI/6;
   const shard=MeshBuilder.CreatePolyhedron('Gold seam outcrop',{type:1,size:radius*.26},scene);
   shard.position.set(Math.sin(angle)*radius,Math.cos(angle)*radius*.24,Math.cos(angle)*radius*1.12);
   shard.rotation.y=angle;shard.scaling.set(1.6,.65,.95);shard.material=gold;shard.parent=richSeam;shard.isPickable=false;
 }
 for(const [i,rockDef] of veinRocks.entries())for(const side of [-1,1]){
   const size=rockDef[3],m=MeshBuilder.CreatePolyhedron('ore seam',{type:1,size:size*.13},scene);
   m.position.set(size*.18,size*.16,size*.9*side);m.scaling.set(1.5,.5,.7);m.material=ore;m.parent=rocks.get('ore-rock-'+i);m.isPickable=false;
 }
 const facets={};
 for(const [id,name,color] of [['ore','Iron-bearing fracture','#c59d69'],[tungstenId,'Tungsten fracture','#9acadd']]){
   const material=new StandardMaterial(name,scene);material.diffuseColor=Color3.FromHexString(color);
   material.emissiveColor=material.diffuseColor.scale(.24);material.specularColor=Color3.FromHexString('#b7c1cb');
   facets[id]=material;
 }
 root.setEnabled(false);
 return {rocks,chunks,contacts:()=>contacts,
   sync(state){
     const site=state.hyper?undefined:state.sites?.find(s=>s.id==='spur-vein'); // no asteroids in hyperspace
     breakup.syncSystem(site?state.systemId:undefined);
     if(rockSystem!==state.systemId || !site)intact.clear();
     rockSystem=state.systemId;
     root.setEnabled(!!site);contacts=[];
     if(site){
       root.position.set(site.x,site.y,site.z);
       for(const [i,[x,y,z,radius]] of veinRocks.entries()){
         const id='ore-rock-'+i,body={id,radius,x:site.x+x,y:site.y+y,z:site.z+z,oreRock:true};
         const assay=asteroidAssay(body),integrity=state.mining?.fractures?.[id]?.integrity??assay.maxIntegrity;
         if(integrity===0 && intact.has(id))breakup.add(body,rock);
         if(integrity>0)intact.add(id);else intact.delete(id);
         rocks.get(id).setEnabled(integrity>0);
         if(integrity>0)contacts.push({key:'vein:'+id,group:'vein',entity:{...body,...assay,name:assay.oreName+' asteroid',integrity},label:'Asteroid'});
       }
     }
     const seen=new Set();
     for(const piece of state.mining?.chunks??[]){
       const id=piece.id;seen.add(id);
       let hull=chunks.get(id);
       if(!hull){
         hull=MeshBuilder.CreatePolyhedron(id,{type:1,size:piece.radius},scene);
         hull.scaling.set(1.1,.76,.91);hull.material=facets[piece.oreType]??facets.ore;hull.isPickable=false;
         const normals=hull.getVerticesData('normal'),colors=[];
         for(let i=0;i<normals.length;i+=3){
           const tone=.28+.72*Math.max(0,normals[i]*.43+normals[i+1]*.65-normals[i+2]*.49);
           colors.push(tone,tone,tone,1);
         }
         hull.setVerticesData('color',colors);
         const face=MeshBuilder.CreatePolyhedron('Exposed mineral face',{type:1,size:piece.radius*.73},scene);
         face.parent=hull;face.position.set(piece.radius*.49,piece.radius*.19,piece.radius*.14);
         face.scaling.set(.55,1.15,1.04);face.material=facets[piece.oreType]??facets.ore;face.isPickable=false;
         chunks.set(id,hull);
       }
       hull.position.set(piece.x,piece.y,piece.z);shards.set(id,piece);
       contacts.push({key:'chunks:'+id,group:'chunks',entity:{...piece,name:piece.oreName+' chunk'},label:'Mineral chunk'});
     }
     for(const [id,hull] of chunks)if(!seen.has(id)){hull.dispose();chunks.delete(id);shards.delete(id);}
   },
   frame(age,clock){
     breakup.frame();
     const dt=Math.max(0,Math.min(.2,age));
     for(const [id,piece] of shards){
       const m=chunks.get(id),phase=m.uniqueId;
       m.position.set(piece.x+piece.vx*dt,piece.y+piece.vy*dt,piece.z+piece.vz*dt);
       m.rotation.set(.35*clock+phase, .21*clock+phase*.3,.15*clock);
     }
   }};
}

export function createMiningHud(send,plot) {
 const panel=document.createElement('div'), status=document.createElement('p'),assay=document.createElement('p');
 const waypoint=document.createElement('button'),extract=document.createElement('button'),market=document.createElement('button');
 let veinId,buyer,cutId;
 waypoint.textContent='Plot asteroid vein';extract.textContent='Cut asteroid';
 waypoint.onclick=()=>plot(veinId);extract.onclick=()=>send(cutId);
 market.onclick=()=>plot(buyer.id);
 panel.append(waypoint,extract,market,status,assay);document.querySelector('#activityControls').append(panel);
 const course=document.querySelector('#oreCourse'),report=document.querySelector('#oreReadout');
 let courseId;
 course.onclick=()=>plot(courseId);
 return (state,pilot,selected)=>{
   const vein=state.mining;panel.hidden=!vein || pilot.docked;
   course.hidden=report.hidden=panel.hidden;
   if(!vein)return;
   const distanceTo=point=>Math.hypot(pilot.x-point.x,pilot.y-point.y,pilot.z-point.z);
   const closestPiece=vein.chunks?.reduce((a,b)=>!a || distanceTo(b)<distanceTo(a)?b:a,null);
   const piece=selected?.rockId?selected:!selected && closestPiece;
   const aim=piece || selected;
   cutId=selected?.oreRock?selected.id:undefined;
   veinId=aim?.id || vein.prospect?.id || vein.id;
   const ore=pilot.account.ore || 0, tungsten=pilot.account.commodityCargo?.[tungstenId] || 0;
   const premium=tungsten>0 || (!ore && (aim?.oreType===tungstenId || vein.tungsten));
   const standardBid=site=>premium ? commodityRows(site.id).find(row=>row.id===tungstenId)?.sell || 0 : oreSalePrice(portById.get(site.id));
   buyer=state.sites.filter(site=>site.kind==='port' && standardBid(site)>0)
     .sort((a,b)=>standardBid(b)-standardBid(a) ||
       Math.hypot(a.x-pilot.x,a.y-pilot.y,a.z-pilot.z)-Math.hypot(b.x-pilot.x,b.y-pilot.y,b.z-pilot.z))[0];
   market.hidden=!buyer || ore+tungsten===0;
   if(!market.hidden) market.textContent='Plot '+buyer.name.split(' · ')[0]+(tungsten?' · sell concentrate':' · sell ore');
   const site=state.sites.find(s=>s.id===vein.id);
   const distance=Math.round(aim ? Math.max(0,distanceTo(aim)-(piece?0:aim.radius)) : vein.outer ? vein.distance??0 :
     site ? Math.min(...veinRocks.filter((_,i)=>vein.fractures?.['ore-rock-'+i]?.integrity!==0)
       .map(([x,y,z,radius])=>Math.max(0,Math.hypot(pilot.x-site.x-x,pilot.y-site.y-y,pilot.z-site.z-z)-radius))) : 0);
   const tool=(describePilotFit(pilot)?.miningYield || 1)===2?'Industrial cutter':'Utility cutter';
   const capacity=pilot.cargoCapacity-occupiedHold(pilot.account);
   const sellNow=buyer && ore+tungsten>0 && (capacity<=0 || (!aim && !vein.reserve));
   courseId=sellNow?buyer.id:veinId;
   waypoint.textContent=piece?'Plot '+piece.oreName.toLowerCase()+' chunk':selected?'Plot selected asteroid':vein.tungsten || vein.prospect?'Plot tungsten-bearing asteroid':vein.contact?'Plot nearby ore asteroid':vein.outer?'Plot surveyed outer asteroid':'Plot asteroid vein';
   waypoint.disabled=!veinId;
   course.textContent=sellNow?market.textContent:waypoint.textContent;
   if(vein.outer && !aim && !vein.nearby && !sellNow)course.hidden=report.hidden=true;
   const slowEnough=cutId ? Math.hypot((pilot.vx??0)-(selected.vx??0),(pilot.vy??0)-(selected.vy??0),(pilot.vz??0)-(selected.vz??0))<=30 : vein.outer?vein.slowEnough:pilot.speed<=30;
   const instruction=capacity<=0?'Hold full. Sell cargo at a trading post.':piece?'Fly through the mineral chunk to load it.':
     !selected && !vein.reserve?'Deposit exhausted. Search the outer belt for another asteroid.':'Shoot the asteroid until it fractures, then fly through the chunks.';
   course.disabled=!courseId;
   extract.hidden=!!piece;
   extract.disabled=(!selected && !vein.reserve) || distance>vein.range || !slowEnough || !!vein.cooldownSeconds;
   const range=distance<1000 ? distance+' m' : (distance/1000).toFixed(1)+' km';
   const aboard=ore+' ore'+(tungsten?' + '+tungsten+' concentrate':'')+' aboard';
   const cutterHint=vein.cooldownSeconds?'Cutter ready in '+vein.cooldownSeconds+' s.':tool+' range '+vein.range+' m. Match drift to within 30 m/s.';
   status.textContent=instruction+' '+(piece?piece.units+' crate'+(piece.units===1?'':'s')+' · '+range+'.':cutterHint)+' '+capacity+' hold units free.';
   const deposit=aim?.oreName || (vein.tungsten?'Tungsten concentrate':'Bulk ore');
   assay.textContent=deposit+' · '+aboard+(buyer?' · '+(premium?'Concentrate':'Bulk ore')+' sells for '+standardBid(buyer)+' cr per crate at '+buyer.name.split(' · ')[0]: '');
   report.textContent=instruction+' · '+aboard;
 };
}
