// Fires and venting along a badly damaged warship. The hull fraction in the published row decides how many burn and how
// large they are; the sites sit on the drawn plating, starting at the ship's own hit marks. Puffs go into the shared pool.
// Budgets: MAX_SHIPS nearest burning ships, MAX_FIRES sites each, one surface probe a frame in the whole scene.
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {shipBlastProfile} from '../../packages/sim/ship-blast.mjs';
import {wreckRandom} from '../../packages/sim/wreck-fireballs.mjs';
import {MAX_FIRES,burnsLikeSteel,fireScale,firesAlight,shownDamage,ventPuff} from './capital-damage.mjs';

// Past DETAIL metres a fire is a few pixels wide: three puffs and no smoke look the same.
const REACH=4000,DETAIL=1600,TIERS={high:{ships:6,fires:MAX_FIRES,puffs:7,smoke:4},medium:{ships:3,fires:5,puffs:4,smoke:0}};
const hash=id=>{let h=2166136261;for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const notPlating=/exhaust|plume|jet|flash|scorch|coolant|beacon|strobe|shield/i;

const sizes=new Map();
function burningRadius(hullId){
  if(!sizes.has(hullId)){
    const {radius,blastClass}=burnsLikeSteel(hullId)?shipBlastProfile({hullId}):{};
    sizes.set(hullId,blastClass==='capital'?radius:0);
  }
  return sizes.get(hullId);
}

/** True once a ship that could burn is in the system, damaged or not: the pool and its shaders are ready before the first fire. */
export const hasBurningHull=state=>(state.traffic??[]).some(row=>burningRadius(row.hullId)>0);

// Aim points spread along the keel, on alternating sides and the back of the ship. Real hits come first.
export function fireLayout(id,hullId,scars=[]){
  const random=wreckRandom(hash(id)),boxes=[...shipBoxes({hullId})].sort((a,b)=>a.z-b.z);
  const sites=scars.slice(-3).map(({point})=>({aim:point,from:point}));
  const order=[4,1,7,3,6,0,8,2,5];
  for(const k of order){
    if(sites.length>=MAX_FIRES)break;
    const box=boxes[Math.min(boxes.length-1,Math.floor((k+.2+.6*random())/9*boxes.length))],side=random()<.5?-1:1,high=.15+.8*random();
    const aim=[box.x,box.y,box.z+(random()-.5)*box.hz];
    sites.push({aim,from:[aim[0]+side*(1-high*.6)*200,aim[1]+high*200,aim[2]]});
  }
  return sites.map(site=>({...site,phase:random(),rate:.75+.4*random(),size:.75+.5*random(),angle:random()*6.3}));
}

export function createCapitalFires(scene,findHull,pool){
  const burning=new Map();
  let rows=[];
  const point=new Vector3(),normal=new Vector3(),aft=new Vector3(),puff={};
  function sync(state){
    rows=[];
    for(const row of state.traffic??[]){
      const damage=shownDamage(row);
      if(firesAlight(damage)&&burningRadius(row.hullId))rows.push({id:row.id,hullId:row.hullId,scars:row.hullScars,damage});
    }
    // A ship in its reactor warning has left the traffic list.
    for(const hit of state.impacts??[])if(Number.isFinite(hit.detonateTick)&&!hit.detonated&&!hit.playerDefeat&&burningRadius(hit.hullId))
      rows.push({id:hit.targetId,hullId:hit.hullId,damage:1});
    const live=new Set(rows.map(row=>row.id));
    for(const id of burning.keys())if(!live.has(id))burning.delete(id);
  }
  // Move a site from its aim line onto the plating that is actually drawn.
  function probe(ship,site){
    site.placed=true;
    const world=ship.root.computeWorldMatrix(true);
    const center=Vector3.TransformCoordinates(Vector3.FromArray(site.aim),world);
    let from=Vector3.TransformCoordinates(Vector3.FromArray(site.from),world);
    if(site.aim===site.from){// a hit mark: come in from outside, toward the keel
      Vector3.TransformCoordinatesFromFloatsToRef(0,0,site.aim[2],world,center);
      from=center.add(from.subtract(center).normalize().scaleInPlace(ship.radius));
    }
    const direction=center.subtract(from),length=direction.length();
    if(!(length>.1))return;
    direction.scaleInPlace(1/length);
    const plating=ship.root.getChildMeshes(false).filter(m=>m.isEnabled()&&m.isVisible&&m.getTotalVertices()>0&&!m.material?.disableDepthWrite&&!notPlating.test(m.name));
    const hit=new Ray(from,direction,length*1.3).intersectsMeshes(plating).sort((a,b)=>a.distance-b.distance)[0];
    if(!hit?.pickedPoint)return;
    const face=hit.getNormal(true,true)??direction.negate();
    if(Vector3.Dot(face,direction)>0)face.negateInPlace();
    const inverse=Matrix.Invert(world);
    site.at=Vector3.TransformCoordinates(hit.pickedPoint,inverse);
    site.normal=Vector3.TransformNormal(face.subtractInPlace(direction.scale(.5)).normalize(),inverse).normalize();
    // The jet leans aft and a little aside, so a row of fires never stands up like candles.
    site.normal.z-=.55;site.normal.x+=.5*Math.cos(site.angle);site.normal.normalize();
  }
  function draw(ship,row,tier,now,distance){
    const {root,radius}=ship,world=root.getWorldMatrix(),count=Math.min(firesAlight(row.damage,tier.fires),ship.sites.length);
    const puffs=distance>DETAIL?3:tier.puffs,smoke=distance>DETAIL?0:tier.smoke;
    const scale=radius*.04*fireScale(row.damage);
    Vector3.TransformNormalFromFloatsToRef(0,0,-1,world,aft);
    for(let i=0;i<count;i++){
      const site=ship.sites[i];if(!site.at)continue;
      site.lit??=now;
      // A new fire bursts out, then settles. Deep damage makes single fires surge now and then.
      const fresh=Math.min(1,(now-site.lit)/.5),burst=1+.9*Math.max(0,1-(now-site.lit)/1.2);
      const surge=row.damage>.7?Math.max(0,Math.sin(now*.9+site.phase*40))**18:0;
      const size=scale*site.size*fresh*burst*(1+.7*surge);
      Vector3.TransformNormalToRef(site.normal,world,normal);
      Vector3.TransformCoordinatesToRef(site.at,world,point);
      const {x,y,z}=point,flicker=.85+.15*Math.sin(now*11+i*2.1);
      // The burnt-through hole stays white-hot under the flame.
      pool.glow(x+normal.x*size*.3,y+normal.y*size*.3,z+normal.z*size*.3,size*2.6,0,1,.42,.12,.5*flicker*fresh);
      for(let j=0;j<puffs;j++){
        const t=(now*site.rate+site.phase+j/puffs)%1;
        ventPuff(t,puff);
        const far=size*3.1*puff.reach,sway=size*.7*Math.sin(site.angle+j*2.4+now*.7)*puff.reach,back=far*.9*puff.reach;
        pool.fire(x+normal.x*far+normal.z*sway+aft.x*back,y+normal.y*far+sway*.4+aft.y*back,z+normal.z*far-normal.x*sway+aft.z*back,
          size*puff.size,site.angle+j*1.9+t*1.4,puff.r,puff.g,puff.b,puff.a*flicker*fresh);
      }
      for(let j=0;j<smoke;j++){
        const t=(now*site.rate*.32+site.phase+j/smoke)%1,far=size*(2+4*t),back=size*11*t;
        pool.smoke(x+normal.x*far+aft.x*back,y+normal.y*far+aft.y*back+size*t,z+normal.z*far+aft.z*back,
          size*(.9+2.6*t),site.angle+j,.085,.075,.07,.5*Math.min(1,t*5)*(1-t)*fresh);
      }
    }
  }
  function frame(now,quality){
    const tier=TIERS[quality],eye=scene.activeCamera?.globalPosition;
    if(!tier||!eye||!rows.length)return;
    const near=[];
    for(const row of rows){
      const root=findHull(row.id);
      if(!root||root.isDisposed()||root.metadata?.pendingHull||root.metadata?.farHidden)continue;
      const distance=Vector3.Distance(root.position,eye);
      if(distance<REACH)near.push({row,root,distance});
    }
    near.sort((a,b)=>a.distance-b.distance);near.length=Math.min(near.length,tier.ships);
    let probed=false;
    for(const {row,root,distance} of near){
      let ship=burning.get(row.id);
      if(ship?.root!==root)burning.set(row.id,ship={root,radius:burningRadius(row.hullId),sites:fireLayout(row.id,row.hullId,row.scars)});
      const count=Math.min(firesAlight(row.damage,tier.fires),ship.sites.length);
      if(!probed){
        const next=ship.sites.slice(0,count).find(site=>!site.placed);
        if(next&&root.isEnabled()){probe(ship,next);probed=true;}
      }
      draw(ship,row,tier,now,distance);
    }
  }
  return {sync,frame,reset(){burning.clear();rows=[];},stats:()=>({burning:burning.size})};
}
