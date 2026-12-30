import {describePilotFit} from '../../packages/sim/flight-content.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import {tungstenId,oreSalePrice} from '../../packages/sim/mining.mjs';
import {commodityRows} from '../../packages/sim/commodity-market.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {hostilesInSensorRange} from './music/music-director.mjs';
import {Color3} from '@babylonjs/core/Maths/math.color.js';

// The bright mineral chunks a broken asteroid leaves behind (outer-asteroid-view.js draws the asteroids).
export function createMiningScenery(scene) {
 const chunks=new Map(),shards=new Map();
 let contacts=[];
 const facets={};
 for(const [id,name,color] of [['ore','Iron-bearing fracture','#c59d69'],[tungstenId,'Tungsten fracture','#9acadd']]){
   const material=new StandardMaterial(name,scene);material.diffuseColor=Color3.FromHexString(color);
   material.emissiveColor=material.diffuseColor.scale(.24);material.specularColor=Color3.FromHexString('#b7c1cb');
   facets[id]=material;
 }
 return {chunks,contacts:()=>contacts,
   sync(state){
     contacts=[];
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
     const dt=Math.max(0,Math.min(.2,age));
     for(const [id,piece] of shards){
       const m=chunks.get(id),phase=m.uniqueId;
       m.position.set(piece.x+piece.vx*dt,piece.y+piece.vy*dt,piece.z+piece.vz*dt);
       m.rotation.set(.35*clock+phase, .21*clock+phase*.3,.15*clock);
     }
   }};
}

// Whether the course panel offers ore: not while a mission wants something else of the pilot in this system. A rock he has selected and a job that
// wants ore count as wanting it; without either, the mining panel in the flight actions still has everything.
// A step that asks him to wait, that has an alert, a dead radio or ships to guard keeps the panel clear wherever its marker is.
export function oreWanted(state,selected){
 const step=state.missionSystem?.active;
 if(selected || !step || step.joined===false || step.status!=='active')return true;
 if(step.alert || step.radio?.dead || step.guard?.ids?.length || step.objectiveType==='wait')return false;
 if(step.systemId!==state.systemId)return true;
 return !!step.objectives?.some(row=>row.objectiveType==='supply' && (!row.commodityId || row.commodityId===tungstenId));
}

export function createMiningHud(send,plot) {
 const panel=document.createElement('div'), status=document.createElement('p'),assay=document.createElement('p');
 const waypoint=document.createElement('button'),extract=document.createElement('button'),market=document.createElement('button');
 let veinId,buyer,cutId;
 extract.textContent='Cut asteroid';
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
   const distance=Math.round(aim ? Math.max(0,distanceTo(aim)-(piece?0:aim.radius)) : vein.distance??0);
   const tool=(describePilotFit(pilot)?.miningYield || 1)===2?'Industrial cutter':'Utility cutter';
   const capacity=pilot.cargoCapacity-occupiedHold(pilot.account);
   const sellNow=buyer && ore+tungsten>0 && (capacity<=0 || (!aim && !vein.reserve));
   courseId=sellNow?buyer.id:veinId;
   waypoint.textContent=piece?'Plot '+piece.oreName.toLowerCase()+' chunk':selected?'Plot selected asteroid':vein.tungsten || vein.prospect?'Plot tungsten-bearing asteroid':vein.contact?'Plot nearby ore asteroid':'Plot surveyed outer asteroid';
   waypoint.disabled=!veinId;
   course.textContent=sellNow?market.textContent:waypoint.textContent;
   if(!oreWanted(state,selected) || !aim && !vein.nearby && !sellNow || !selected && hostilesInSensorRange(state,pilot))course.hidden=report.hidden=true;// no mining tips in a fight, unless a rock is selected
   const slowEnough=cutId ? Math.hypot((pilot.vx??0)-(selected.vx??0),(pilot.vy??0)-(selected.vy??0),(pilot.vz??0)-(selected.vz??0))<=30 : vein.slowEnough;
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
