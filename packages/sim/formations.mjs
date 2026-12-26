// Fleet formations: a shape, spacing scaled by hull class, and slots in the route frame.
// A slot is {x,y,t}: x metres to the right of the leader, y above it, t ahead of it (negative = astern).
// Spacing is measured, not guessed: every neighbour pair keeps its centres at least `clearanceFactor` times the sum of the two
// hulls' bounding radii apart (plus a margin for station-keeping drift), so two ships never read as one and never overlap.
import {shipBoxes} from './ship-boxes.mjs';
import {hullExtents} from './compound-sweep.mjs';
import {isCapitalHull,hullSpatialScale} from './capital-hulls.mjs';

export const clearanceFactor=1.5, driftMargin=60;
export const cruiseSpacingScale=1.4, cruiseWanderCap=65;
export const formationShapes=Object.freeze(['wedge','line','echelon','screen']);
export const fighterHulls=new Set(['starfury','psi-starfury','thunderbolt','shadow-fighter','frazi','sentri','nial','gallery-scout','gallery-breacher']);
const mediumHulls=new Set(['hyperion','tloth','vorchan','tinashi','white-star','octurion-escort','gallery-carrier']);
const freighterHulls=new Set(['cargo','bulk-freighter']);

// Members can bank or turn independently, so allow the full swept radius.
export function hullRadius(hullId){
  return Math.max(1,hullExtents(shipBoxes({hullId})).radius);
}
// Half-width only (what the spacing check in the plan quotes).
export function hullHalfWidth(hullId){
  return Math.max(1,hullExtents(shipBoxes({hullId})).x);
}

export function hullClass(hullId){
  if(fighterHulls.has(hullId))return 'fighter';
  if(isCapitalHull(hullId))return 'capital';
  if(freighterHulls.has(hullId))return 'freighter';
  return mediumHulls.has(hullId)?'cruiser':'frigate';
}
// Centre-to-centre distance a class of hull keeps from its neighbours in cruise, in metres. Fighters 150-250 m by wave seed.
export function classSpacing(hullId,seed=0){
  switch(hullClass(hullId)){
    case 'fighter':return 150+seed%101;
    case 'frigate':return 300+seed%121;
    case 'cruiser':return 380+seed%141;
    case 'freighter':return 260+seed%101;
    default:return 480+seed%161;
  }
}
// A scripted line is placed once, without the continuous cruise wander.
// Preserve its authored spacing for unchanged hulls if every pair clears
// the 3D turn envelope. Enlarged and cruising groups keep the full margin.
function authoredRadius(id){
  return Math.max(1,...shipBoxes({hullId:id}).map(b=>Math.max(Math.abs(b.x)+b.hx,Math.abs(b.z)+b.hz)));
}

// A freighter is screened by its escorts; a flagship sometimes sails inside a screen; everything else picks a flying shape.
export function chooseShape(hullIds,seed=0){
  const lead=hullIds[0];
  if(freighterHulls.has(lead) || hullIds.length>2 && hullClass(lead)==='capital' && seed%3===0)return 'screen';
  return ['wedge','line','echelon','wedge'][seed%4];
}

const ring=[[-.87,.5],[.87,.5],[0,-1],[0,1],[-.87,-.5],[.87,-.5],[-1,0],[1,0]];
// Slots for a list of hull ids (leader first). Pure and deterministic in (hullIds, shape, seed).
// `sides` (optional) is the side, -1 or +1, each ship passes the gate on; slots keep to it.
export function formationSlots(hullIds,shape=chooseShape(hullIds,0),seed=0,sides=null,cruise=false,authored=false){
  const slots=[{x:0,y:0,t:0}];
  if(hullIds.length<2)return slots;
  const fixed=authored&&!cruise&&shape==='line'&&hullIds.every(id=>hullSpatialScale(id)===1);
  const measure=fixed?authoredRadius:hullRadius;
  const gapBetween=(a,b,seed)=>Math.max(classSpacing(b,seed),clearanceFactor*(measure(a)+measure(b))+driftMargin);
  if(shape==='screen'){
    // Escorts ring the leader (a freighter in the middle, or a flagship): flanks forward, stern guard, then a wider outer ring.
    const radius=Math.max(...hullIds.slice(1).map(h=>gapBetween(hullIds[0],h,seed)))*1.15;
    for(let n=0;n<hullIds.length-1;n++){
      const [ux,ut]=ring[n%ring.length],scale=1+Math.floor(n/ring.length)*.9,side=sides?.[n+1];
      // A ship keeps the side of the formation it passes the gate on, so slots never cross the leader on the way out.
      slots.push({x:(side && ux ? side*Math.abs(ux) : ux)*radius*scale,y:((n%3)-1)*radius*.08,t:ut*radius*scale});
    }
    return finishSlots(hullIds,slots,cruise);
  }
  const flip=seed%2?-1:1,prev={1:hullIds[0],'-1':hullIds[0]},reach={1:0,'-1':0};
  for(let n=0;n<hullIds.length-1;n++){
    const hull=hullIds[n+1];
    const side=sides?.[n+1] || (n%2?-1:1)*flip,rank=Math.floor(n/2)+1;
    // Line abreast flies level; a wedge sweeps both wings back evenly; an echelon trails one wing much further than the other.
    const angle=shape==='line'?0:shape==='echelon'?(side>0?.25:.95):.6;
    reach[side]+=gapBetween(prev[side],hull,seed);prev[side]=hull;
    slots.push({x:side*reach[side]*Math.cos(angle),y:((rank%3)-1)*reach[side]*.07,t:-reach[side]*Math.sin(angle)});
  }
  if(fixed&&slotClearance(hullIds,slots)>=1)return slots;
  return finishSlots(hullIds,slots,cruise);
}
const finishSlots=(hulls,slots,cruise)=>relax(hulls,cruise?slots.map(({x,y,t})=>({x:x*cruiseSpacingScale,y:y*cruiseSpacingScale,t:t*cruiseSpacingScale})):slots,cruise?2*cruiseWanderCap:driftMargin);
const requiredGap=(a,b,margin)=>clearanceFactor*(hullRadius(a)+hullRadius(b))+margin;
// Scale the whole formation about its leader until every pair, not just neighbours, keeps its required distance.
function relax(hullIds,slots,margin){
  let scale=1;
  for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++){
    const gap=Math.hypot(slots[i].x-slots[j].x,slots[i].y-slots[j].y,slots[i].t-slots[j].t);
    scale=Math.max(scale,requiredGap(hullIds[i],hullIds[j],margin)/Math.max(1,gap));
  }
  return scale===1?slots:slots.map(({x,y,t})=>({x:x*scale,y:y*scale,t:t*scale}));
}

// Seed once per member; the two unit vectors cap bias plus motion at 65 m.
export function cruiseMotionProfile(seed){
  let state=seed>>>0;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const unit=()=>{const z=2*random()-1,a=2*Math.PI*random(),r=Math.sqrt(1-z*z);return [r*Math.cos(a),z,r*Math.sin(a)];};
  return {bias:unit(),motion:unit(),phase:random()*2*Math.PI,rate:.065+random()*.035};
}
export function cruiseMotion(profile,time,slotX=0,gateX=0){
  const oscillation=Math.sin(profile.phase+time*profile.rate);
  let [x,y,t]=profile.bias.map((v,i)=>20*v+45*profile.motion[i]*oscillation);
  const side=Math.sign(slotX)||Math.sign(gateX);
  if(side)x=side*Math.max(-Math.abs(slotX),side*x);
  return {x,y,t};
}

// Closest approach between any two slots, as a ratio of the 1.5 x combined bounding radii the plan requires. >=1 passes.
export function slotClearance(hullIds,slots){
  let worst=Infinity;
  for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++){
    const gap=Math.hypot(slots[i].x-slots[j].x,slots[i].y-slots[j].y,slots[i].t-slots[j].t);
    worst=Math.min(worst,gap/(clearanceFactor*(hullRadius(hullIds[i])+hullRadius(hullIds[j]))));
  }
  return worst;
}
// Width of the formation (largest lateral reach), used to size patrol loops.
export const formationWidth=slots=>Math.max(0,...slots.map(slot=>Math.hypot(slot.x,slot.t)));
