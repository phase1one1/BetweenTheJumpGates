// The field a broken planet leaves (a `shatter` strike, body-strike.mjs), as solid scenery. The client draws it from shatter-layout.mjs; this file puts
// the same slabs of crust and the same stones into the collision step, the collision warning, the shots and the planet's own shell.
//   brokenField(world,id)       the field as that pilot sees it (`id`), or as ships and shots meet it (no id); null where the planet is whole
//   debrisBodies(world,id,at,reach)  what is solid within reach: every stone as a sphere, and the crust as one body with a `crust`
//   crustSweep(...)             a hull against the crust, for collision-contact.mjs
//   fieldWall(...)              how far a shot gets
//   debrisShare(field,point)    how thick the dust and splinters are there, 0..1 (debris-harm.mjs makes it hurt)
// A `world` is a system of the server, where syncBrokenPlanet has put the fields of this tick, or a client's snapshot, which carries `bodyStrikes` and
// `bodyShattered`. Nothing is saved: everything follows from the strike's age and its wound. The crust is made of parts, the 16 pieces and the slabs torn
// loose at their edges, and each has its real shape, not boxes: a point is inside a piece when it lies between the piece's outer face and its underside
// and on its side of the cracks, and inside a slab when it is nearer to the slab's middle than the slab's skin.
import {SHATTER_SECONDS,shatteredBody,shatterFor} from './body-strike.mjs';
import {BREAK,PIECES,THICKNESS,chunkDistance,chunkScale,clamp,coreSize,crustDepth,ease,edgeLean,fieldTurn,layoutChunks,layoutSlabs,pieceCourses,pieceOf,piecePose,pieceSites,settled,shatterAt,slabScale,slabShape,turnBy,unit,walkCrust} from './shatter-layout.mjs';
import {hullBound,hullPoints,pointsAt} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {primaryBody,systemBodies} from './system-bodies.mjs';

const TOUCH=.3;// metres at which a hull counts as touching the crust
const SAFE=.4;// the cracks wander: a piece can be this much nearer than its side says
const CORE_LUMPS=.1;// the bumps of the molten core stand this far out of it, once it has sunk clear of the crust
const DEFAULT_WOUND=[.3,.9,-.3];// where nothing says where the beam came from (as body-strike-view.js draws it)

// ---- What does not depend on the age: one layout for each wound and size of planet ------------------------------------------------------------------
const layouts=new Map();
function layoutOf(wound,R){
  const key=wound.join()+':'+R;
  let made=layouts.get(key);
  if(made)return made;
  const sites=pieceSites(wound),courses=pieceCourses(sites,wound),middles=courses.map(course=>course.away.map(v=>v*(1-THICKNESS/2))),bounds=new Array(PIECES).fill(0),edges=sites.map(()=>[]);
  // How far a piece reaches from its middle: over directions spread evenly on the globe.
  for(let i=0,n=6000;i<n;i++){
    const y=1-2*(i+.5)/n,s=Math.sqrt(1-y*y),d=[s*Math.cos(i*2.399963),y,s*Math.sin(i*2.399963)],piece=pieceOf(sites,d),m=middles[piece];
    const far=Math.hypot(d[0]-m[0],d[1]-m[1],d[2]-m[2]);
    if(far>bounds[piece])bounds[piece]=far;
    edges[piece].push(d);
  }
  const steps=walkCrust(sites);let seams;for(let step=steps.next();;step=steps.next())if(step.done){seams=step.value;break;}
  const slabs=layoutSlabs(seams,unit(wound)).map(slab=>({...slab,shape:slabShape(slab)}));
  const mean=courses.reduce((sum,course)=>sum+course.far,0)/PIECES;
  made={wound,sites,courses,middles,bounds:bounds.map(far=>far+.04),mean,chunks:layoutChunks(R),slabs,gaps:sites.map(a=>sites.map(b=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])))};
  made.shapes=[...sites.map((_,i)=>(x,y,z)=>pieceGap(made,i,x,y,z)),...slabs.map(slab=>slabGap(slab.shape))];
  const rest=posesAt(made,settled(),Infinity);
  made.reach=Math.max(...edges.flatMap((list,i)=>list.map(d=>{const p=turnBy(rest[i].q,d);return Math.hypot(p[0]+rest[i].p[0],p[1]+rest[i].p[1],p[2]+rest[i].p[2]);})),...rest.slice(PIECES).map(slab=>Math.hypot(...slab.at)+slab.far))+.01;
  if(layouts.size>=8)layouts.delete(layouts.keys().next().value);
  layouts.set(key,made);return made;
}
// Where every part is: {q (a turn), back (its inverse), p (radii), scale, at (its middle), far (how far it reaches from there)}.
function posesAt(layout,state,since){
  const half=fieldTurn(since)/2,s=Math.sin(half),c=Math.cos(half),spin=[0,s,0,c],scale=slabScale(state.pieces);
  const pose=(p,q,middle,far,size)=>{
    const turned=[c*q[0]+s*q[2],c*q[1]+s*q[3],c*q[2]-s*q[0],c*q[3]-s*q[1]],off=turnBy(spin,p),at=middle?turnBy(turned,middle).map((v,k)=>v+off[k]):off;// the whole field's turn about y, then the part's own
    return {q:turned,back:[-turned[0],-turned[1],-turned[2],turned[3]],p:off,scale:size,at,far};
  };
  return [...layout.courses.map((course,i)=>{const {p,q}=piecePose(course,state);return pose(p,q,layout.middles[i],layout.bounds[i],1);}),
    ...layout.slabs.map(slab=>{
      const turn=slab.turn*state.pieces/2,k=Math.sin(turn);
      return pose(slab.from.map((v,i)=>v+slab.way[i]*slab.far*state.pieces),[slab.axis[0]*k,slab.axis[1]*k,slab.axis[2]*k,Math.cos(turn)],null,slab.size*1.17*scale,scale);
    })];
}
function stonesAt(layout,R,state,since,centre,id){
  const grown=ease(state.pieces),turn=fieldTurn(since),c=Math.cos(turn),s=Math.sin(turn);
  return layout.chunks.map((chunk,i)=>{
    const d=chunkDistance(chunk,grown,R),x=chunk.dx*d,z=chunk.dz*d;
    return {id:id+'-stone-'+i,name:'Debris',sphere:true,debris:true,x:centre.x+c*x+s*z,y:centre.y+chunk.dy*d,z:centre.z+c*z-s*x,radius:chunkScale(chunk,grown)};
  });
}
function build(systemId,wound,state,since){
  const body=primaryBody(systemId),R=body.radius,layout=layoutOf(wound,R),id='broken-'+systemId,poses=posesAt(layout,state,since);
  return {id,systemId,x:body.x,y:body.y,z:body.z,R,layout,since,gone:state.pieces,poses,stones:stonesAt(layout,R,state,since,body,id),core:coreSize(state.pieces)*(1+CORE_LUMPS*clamp(state.pieces/.3))*R};
}
const rests=new Map();
/** The field that stays. One object for each wound, so asking again costs nothing. */
function restingField(systemId,wound){
  const key=systemId+':'+wound.join();
  if(!rests.has(key)){if(rests.size>=8)rests.delete(rests.keys().next().value);rests.set(key,build(systemId,wound,settled(),Infinity));}
  return rests.get(key);
}
/** The field at an age of the strike, or null while the planet still holds together. */
export function fieldAt(systemId,{age,charge,wound}){
  const since=age-charge-BREAK;
  if(since<0)return null;
  return since>=SHATTER_SECONDS-BREAK?restingField(systemId,wound):build(systemId,wound,shatterAt(age,charge),since);
}

// ---- Which field a pilot, a ship or a shot meets ----------------------------------------------------------------------------------------------------
const fields=new WeakMap();// world -> {own: Map(pilot id -> field|null), shared}
const open=world=>!!world&&!world.combatSpace&&!world.hyper;
function ofSnapshot(view){
  const strike=view.bodyStrikes?.find(row=>row.kind==='shatter');
  if(strike)return strike.wound?fieldAt(view.systemId,strike):null;
  return view.bodyShattered?restingField(view.systemId,view.bodyShattered.wound??DEFAULT_WOUND):null;
}
export function brokenField(world,id){
  if(!open(world))return null;
  let held=fields.get(world);
  if(!held){
    if(!world.bodyStrikes&&!world.bodyShattered)return null;
    fields.set(world,held={own:new Map(),shared:ofSnapshot(world)});
  }
  return id!==undefined&&held.own.has(id)?held.own.get(id):held.shared;
}
/** Before the step of a system: the fields its pilots see at this moment. A strike under way is what ships and shots meet, whoever watches. */
export function syncBrokenPlanet(region,world){
  const before=fields.get(world),strikes=open(world)?shatterFor(region,world):[],flagged=open(world)&&shatteredBody(region,world.systemId);
  if(!strikes.length&&!flagged){if(before)fields.delete(world);return;}
  const rest=flagged?restingField(world.systemId,flagged.wound??DEFAULT_WOUND):null,own=new Map();
  const drawn=strikes.map(strike=>({members:strike.members,field:follow(fieldAt(world.systemId,strike),before)}));
  for(const pilot of world.pilots.values()){
    const mine=drawn.find(row=>row.members.has(pilot.legalId||pilot.id));
    own.set(pilot.id,mine?mine.field:rest);
  }
  fields.set(world,{own,shared:drawn.length?drawn[0].field:rest});
}
// Where the pieces were a step ago, so that a slab on its way out strikes a ship and does not swallow it.
function follow(field,before){
  if(!field||field.since===Infinity)return field;
  const last=[before?.shared,...(before?.own.values()??[])].find(old=>old&&old!==field&&old.layout===field.layout&&old.since<field.since&&field.since-old.since<.5);
  if(last)field.before={poses:last.poses};
  else if(field.since<.2)field.before={poses:build(field.systemId,field.layout.wound,shatterAt(BREAK,0),0).poses};
  if(last)for(const [i,stone] of field.stones.entries()){const old=last.stones[i];stone.before={x:old.x,y:old.y,z:old.z};}
  return field;
}

// The planet's own body where it is broken: what is left of it is the molten core. `field`: the ball round all of its pieces, which ships fly round.
function bodiesOf(field,key,radius,extra){
  return field[key]??=Object.freeze(systemBodies(field.systemId).map(body=>body.primary?Object.freeze({...body,radius,...extra}):body));
}
/** The solid globes of a system as a pilot (or, without an id, a ship) meets them. */
export const solidBodies=(world,id)=>{const field=brokenField(world,id);return field?bodiesOf(field,'solid',field.core):systemBodies(world?.systemId);};
/** The same, as ships steer round them. */
export const steeringBodies=(world,id)=>{const field=brokenField(world,id);return field?bodiesOf(field,'steer',field.layout.reach*field.R,{field:true}):systemBodies(world?.systemId);};

export function debrisBodies(world,id,at,reach){
  const field=brokenField(world,id);
  if(!field)return [];
  const x=at.x-field.x,y=at.y-field.y,z=at.z-field.z,R=field.R,limit=field.layout.reach*R+reach;
  if(!(x*x+y*y+z*z<limit*limit))return [];
  const found=[],pieces=[];
  for(let i=0;i<field.poses.length;i++){
    const {at:m,far:size}=field.poses[i],far=size*R+reach;
    if((m[0]*R-x)**2+(m[1]*R-y)**2+(m[2]*R-z)**2<far*far)pieces.push(i);
  }
  if(pieces.length)found.push({id:field.id,name:'Planet crust',debris:true,x:field.x,y:field.y,z:field.z,radius:field.layout.reach*R,crust:{field,pieces}});
  for(const stone of field.stones){
    const far=stone.radius+reach,dx=stone.x-at.x,dy=stone.y-at.y,dz=stone.z-at.z;
    if(dx*dx+dy*dy+dz*dz<far*far)found.push(stone);
  }
  return found;
}

// ---- The shape of a part ---------------------------------------------------------------------------------------------------------------------------
// Below 0 inside, above 0 outside, in planet radii. Exact at every face; along the wandering cracks its size is off by up to 1/SAFE away from them.
function pieceGap(layout,piece,x,y,z){
  const r=Math.sqrt(x*x+y*y+z*z),rough=Math.max(r-1,1-THICKNESS*1.08-r);
  if(rough>.06||r<1e-6)return rough;
  const dx=x/r,dy=y/r,dz=z/r,d=[dx,dy,dz],depth=crustDepth(d),faces=Math.max(r-1,1-depth-r);
  if(faces>.06)return faces;
  // shatter-layout.mjs wander, without its arrays
  const wx=dx+.085*Math.sin(5.1*dy+1.3)+.05*Math.sin(11.7*dz+.4)+.024*Math.sin(27*dy+19*dz),wy=dy+.085*Math.sin(4.7*dz+2.1)+.05*Math.sin(12.9*dx+1.9)+.024*Math.sin(25*dz+21*dx),
    wz=dz+.085*Math.sin(5.6*dx+.7)+.05*Math.sin(10.9*dy+2.8)+.024*Math.sin(29*dx+17*dy);
  const {sites}=layout,gaps=layout.gaps[piece],own=sites[piece],mine=wx*own[0]+wy*own[1]+wz*own[2];
  let side=-9;
  for(let j=0;j<sites.length;j++){
    if(j===piece)continue;
    const s=sites[j],k=(wx*s[0]+wy*s[1]+wz*s[2]-mine)/gaps[j];
    if(k>side)side=k;
  }
  side+=edgeLean(piece,d,clamp((1-r)/depth))*Math.hypot(dx-own[0],dy-own[1],dz-own[2]);
  return Math.max(faces,side*r);
}
function slabGap({axes:[a,b,c],stretch:[l,m,n],reach}){
  const thin=Math.min(l,m,n),dir=[0,0,0];
  return (x,y,z)=>{
    const u=(a[0]*x+a[1]*y+a[2]*z)/l,v=(b[0]*x+b[1]*y+b[2]*z)/m,w=(c[0]*x+c[1]*y+c[2]*z)/n,far=Math.sqrt(u*u+v*v+w*w);
    if(far>1.5)return (far-1.17)*thin;
    if(far<1e-6)return -thin/2;
    dir[0]=u/far;dir[1]=v/far;dir[2]=w/far;return (far-reach(dir))*thin;
  };
}
function slope(gap,[x,y,z]){
  const h=.0008,g=[gap(x+h,y,z)-gap(x-h,y,z),gap(x,y+h,z)-gap(x,y-h,z),gap(x,y,z+h)-gap(x,y,z-h)].map(v=>v/(2*h));
  const size=Math.hypot(...g);
  return size>.05?{size,way:g.map(v=>v/size)}:{size:1,way:unit([x,y,z])};
}
// From the field's frame (metres from the planet's centre) into a piece's own (radii), and back.
const into=(pose,x,y,z,R)=>{const v=turnBy(pose.back,[x/R-pose.p[0],y/R-pose.p[1],z/R-pose.p[2]]);if(pose.scale!==1){v[0]/=pose.scale;v[1]/=pose.scale;v[2]/=pose.scale;}return v;};
const outOf=(pose,v,R)=>turnBy(pose.q,v).map((k,i)=>(k*pose.scale+pose.p[i])*R);

/** Metres from a point near the crust to its surface, below 0 inside it, for tests and tools. `part`: of that part alone (the pieces first, then the slabs). */
export function crustGap(field,point,part){
  let least=Infinity;
  for(let i=0;i<field.poses.length;i++){
    if(part!==undefined&&i!==part)continue;
    const v=into(field.poses[i],point.x-field.x,point.y-field.y,point.z-field.z,field.R),shape=field.layout.shapes[i],gap=shape(...v)/Math.min(slope(shape,v).size,1/SAFE)*field.poses[i].scale;
    if(gap<least)least=gap;
  }
  return least*field.R;
}

/**
 * A hull against the crust, over one step: {time, normal, depth} like the other sweeps, and `carry`, how far the slab itself moved in the step (metres).
 * The hull is the points of its boxes' faces (hullPoints); each is walked through the piece's own frame, which moves with the piece.
 */
export function crustSweep(ship0,ship,body0,body){
  const {field,pieces}=body.crust,{R,layout}=field,groups=hullPoints(shipBoxes(ship)),still=body0===body||!field.before;
  const centers=groups.map(group=>group.center),starts=pointsAt(centers,ship0),ends=ship0===ship?starts:pointsAt(centers,ship),turned=new Map();
  const pointsOf=(i,pose)=>pointsAt(groups[i].points,pose);
  let rows=[],travel=0;
  for(const piece of pieces){
    // Everything below is in the part's own size: `size` metres to one of its lengths.
    const now=field.poses[piece],was=still?now:field.before.poses[piece],size=R*now.scale,gapOf=layout.shapes[piece];
    const c0=into(was,ship0.x-field.x,ship0.y-field.y,ship0.z-field.z,R),c1=into(now,ship.x-field.x,ship.y-field.y,ship.z-field.z,R);
    const gone=Math.hypot(c1[0]-c0[0],c1[1]-c0[1],c1[2]-c0[2]);
    if(gapOf(...c0)*SAFE>gone+hullBound(shipBoxes(ship))/size)continue;
    const from=p=>into(was,ship0.x-field.x+p[0],ship0.y-field.y+p[1],ship0.z-field.z+p[2],R),to=p=>into(now,ship.x-field.x+p[0],ship.y-field.y+p[1],ship.z-field.z+p[2],R),rest=ship0===ship&&still;
    for(let g=0;g<groups.length;g++){
      const c=from(starts[g]),e=rest?c:to(ends[g]);
      // Only the boxes that can touch in this step; twice the way of a middle covers what a turn adds to a corner.
      if(gapOf(c[0],c[1],c[2])*SAFE>2*Math.hypot(e[0]-c[0],e[1]-c[1],e[2]-c[2])+(groups[g].radius*1.5+TOUCH)/size)continue;
      let pair=turned.get(g);
      if(!pair){const start=pointsOf(g,ship0);turned.set(g,pair=[start,ship0===ship?start:pointsOf(g,ship)]);}
      for(let i=0;i<pair[0].length;i++){
        const a=from(pair[0][i]),b=rest?a:to(pair[1][i]),by=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],long=Math.hypot(by[0],by[1],by[2])*size;
        if(long>travel)travel=long;
        rows.push({piece,gapOf,size,a,by,long});
      }
    }
  }
  if(!rows.length)return null;
  let time=0;
  for(let step=0;step<48;step++){
    let least=Infinity,deepest=null;
    rows=rows.filter(row=>{
      const {gapOf,a,by}=row,gap=gapOf(a[0]+by[0]*time,a[1]+by[1]*time,a[2]+by[2]*time)*row.size;
      if(gap<least){least=gap;deepest=row;}
      return gap*SAFE<=row.long*(1-time)+TOUCH;
    });
    if(least<=TOUCH){
      const {piece,gapOf,a,by}=deepest,at=a.map((v,k)=>v+by[k]*time),{size,way}=slope(gapOf,at),now=field.poses[piece],here=outOf(now,at,R);
      const carry=still?null:outOf(field.before.poses[piece],at,R).map((v,k)=>here[k]-v);
      return {time,normal:turnBy(now.q,way),depth:Math.max(0,-least/Math.max(size,SAFE)),...(carry&&{carry})};
    }
    if(time>=1||!rows.length||!travel)return null;
    time=Math.min(1,time+Math.max(least*SAFE,TOUCH)/travel);
  }
  return null;
}

/** Metres along the unit `axis` from `from` until something solid of the field is in the way, or null within `limit`. */
export function fieldWall(world,from,axis,limit,id){
  const field=brokenField(world,id);
  if(!field)return null;
  const {R,layout}=field,x=from.x-field.x,y=from.y-field.y,z=from.z-field.z,reach=layout.reach*R,mid=-(x*axis.x+y*axis.y+z*axis.z);
  // Where the line runs through a ball: [in, out], or null.
  const through=(cx,cy,cz,radius)=>{
    const ox=x-cx,oy=y-cy,oz=z-cz,b=ox*axis.x+oy*axis.y+oz*axis.z,c=ox*ox+oy*oy+oz*oz-radius*radius,q=b*b-c;
    if(q<0)return null;
    const root=Math.sqrt(q),near=Math.max(0,-b-root),far=Math.min(limit,-b+root);
    return far<near?null:[near,far];
  };
  if(!Number.isFinite(mid)||!through(0,0,0,reach))return null;
  let hit=Infinity;
  for(const stone of field.stones){const run=through(stone.x-field.x,stone.y-field.y,stone.z-field.z,stone.radius);if(run&&run[0]<hit)hit=run[0];}
  for(let i=0;i<field.poses.length;i++){
    const pose=field.poses[i],run=through(pose.at[0]*R,pose.at[1]*R,pose.at[2]*R,pose.far*R);
    if(!run||run[0]>=hit)continue;
    const a=into(pose,x,y,z,R),size=R*pose.scale,shape=layout.shapes[i],way=turnBy(pose.back,[axis.x/size,axis.y/size,axis.z/size]);
    for(let at=run[0],step=0;step<400;step++){
      const gap=shape(a[0]+way[0]*at,a[1]+way[1]*at,a[2]+way[2]*at)*size;
      if(gap<=TOUCH){if(at<hit)hit=at;break;}
      if(at>=run[1])break;
      at=Math.min(run[1],at+Math.max(gap*SAFE,1));
    }
  }
  return hit<=limit?hit:null;
}

/** How thick the debris is round a point, 0..1: nothing beyond the outer faces of the slabs, all of it from the middle of them inward. */
export function debrisShare(field,point){
  if(!field)return 0;
  const edge=1+field.layout.mean*field.gone,r=Math.hypot(point.x-field.x,point.y-field.y,point.z-field.z)/field.R;
  return clamp((edge-r)/(THICKNESS/2));
}
