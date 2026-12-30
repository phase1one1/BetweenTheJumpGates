// The anchor table records deck positions as fractions of the hull silhouette
// or metre offsets. Keep those positions independent of the diagram's slots.
import {projectOffset} from './ship-view-layout.mjs';
import {auxiliaryReactorSlot} from '../../packages/sim/systems-stock.mjs';

export const SILHOUETTE={top:6,bottom:94,halfWidthScale:44,minHalfWidth:5,maxHalfWidth:38,fallbackHalfWidth:12};
export const SLOT_BOX={halfWidth:6.5,halfHeight:6.5};
export const SYSTEM_BOX={halfWidth:9.5,halfHeight:8};
// The diagram's top right corner belongs to Reload all, whether or not it is showing, so no slot jumps when it comes and goes.
export const RELOAD_CORNER={left:78,bottom:13};
const columns={left:10,right:90};
const ROW_YS=[10,26,42,58,74,90];

const finite=value=>Number.isFinite(value);
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));

export function silhouette(frame) {
  const valid=Array.isArray(frame)&&frame.length>=5&&frame.every(finite)&&frame[4]>0&&frame[3]>0;
  const {top,bottom}=SILHOUETTE;
  if(!valid)return {top,bottom,halfWidth:SILHOUETTE.fallbackHalfWidth,fallback:true};
  return {top,bottom,fallback:false,
    halfWidth:clamp(SILHOUETTE.halfWidthScale*frame[3]/frame[4],SILHOUETTE.minHalfWidth,SILHOUETTE.maxHalfWidth)};
}

/** Anchor point on the hull for one slot, or undefined when the table has no entry for it. */
export function anchorFor(table,hullId,frame,id) {
  const spec=table?.hulls?.[hullId]?.[id]??table?.defaults?.[table?.aliases?.[id]??id];
  if(!spec)return;
  const shape=silhouette(frame);
  if(Array.isArray(spec.offset)&&spec.offset.length===3&&spec.offset.every(finite)&&!shape.fallback){
    const point=projectOffset(frame,spec.offset);
    return {x:clamp(point.x,2,98),y:clamp(point.y,2,98),side:spec.side};
  }
  const u=clamp(finite(spec.u)?spec.u:.5,0,1),lat=clamp(finite(spec.lat)?spec.lat:0,-1,1);
  return {x:clamp(50+lat*shape.halfWidth,2,98),y:shape.top+(shape.bottom-shape.top)*u,side:spec.side};
}

function segmentInBox(leader,box,{halfWidth,halfHeight}){
  const left=box.x-halfWidth,right=box.x+halfWidth,top=box.y-halfHeight,bottom=box.y+halfHeight;
  let t0=0,t1=1;const dx=leader.to.x-leader.from.x,dy=leader.to.y-leader.from.y;
  for(const [p,q] of [[-dx,leader.from.x-left],[dx,right-leader.from.x],[-dy,leader.from.y-top],[dy,bottom-leader.from.y]]){
    if(p===0){if(q<0)return;continue;}
    const r=q/p;
    if(p<0){if(r>t1)return;t0=Math.max(t0,r);}else{if(r<t0)return;t1=Math.min(t1,r);}
  }
  if(t1-t0>1e-9)return [t0,t1];
}

/** True when the segment passes through the slot box centred at (x,y). */
export function leaderHitsBox(leader,box,dimensions=SLOT_BOX){
  return Boolean(segmentInBox(leader,box,dimensions));
}

/** Keep the leader straight while leaving clear intervals around buttons and captions. */
export function visibleLeaderSegments(slot,slots){
  const leader={from:slot,to:{x:slot.anchorX,y:slot.anchorY}};
  const dx=leader.to.x-slot.x,dy=leader.to.y-slot.y;
  if(Math.hypot(dx,dy)<1)return [];
  const blocked=slots.map(other=>segmentInBox(leader,other,other.side?SYSTEM_BOX:SLOT_BOX)).filter(Boolean);
  blocked.sort((a,b)=>a[0]-b[0]);
  const visible=[];
  const point=t=>({x:slot.x+t*dx,y:slot.y+t*dy});
  let start=0;
  for(const [from,to] of blocked){
    if(from>start)visible.push({from:point(start),to:point(from)});
    start=Math.max(start,to);
  }
  if(start<1)visible.push({from:point(start),to:point(1)});
  return visible;
}

function chooseRows(rows,count){
  if(!count)return [[]];
  return rows.slice(0,rows.length-count+1).flatMap((row,index)=>
    chooseRows(rows.slice(index+1),count-1).map(rest=>[row,...rest]));
}

function columnPlans(slots,rows,pairedId,pairedRow){
  const match=pairedRow!==undefined&&slots.find(slot=>slot.id===pairedId);
  const others=slots.filter(slot=>slot!==match).sort((a,b)=>a.anchorY-b.anchorY);
  return chooseRows(rows.filter(row=>row!==pairedRow),others.length).map(ys=>{
    const entries=others.map((slot,index)=>({id:slot.id,y:ys[index],anchorY:slot.anchorY}));
    if(match)entries.push({id:match.id,y:pairedRow,anchorY:match.anchorY});
    const cost=entries.reduce((sum,slot)=>sum+(slot.y-slot.anchorY)**2,0);
    return {entries,cost};
  });
}

/** Lay out systems in two balanced columns, choosing shared rows nearest their anchors. */
export function placeInternals({table,hullId,frame,ids}) {
  const shape=silhouette(frame);
  const reactorPair=ids.includes('reactor')&&ids.includes(auxiliaryReactorSlot);
  let unknown=0;
  const slots=ids.map(id=>{
    let anchor=anchorFor(table,hullId,frame,id),fallback=false;
    if(!anchor){
      const k=unknown++;
      anchor={x:50,y:shape.top+(shape.bottom-shape.top)*clamp(.3+.12*k,.15,.9),side:k%2?'right':'left'};fallback=true;
    }
    const paired=reactorPair&&(id==='reactor'||id===auxiliaryReactorSlot);
    const side=paired?(id==='reactor'?'right':'left'):anchor.side??(anchor.x>50?'right':'left');
    return {id,anchorX:anchor.x,anchorY:anchor.y,side,fallback,paired};
  });
  const left=slots.filter(slot=>slot.side==='left'),right=slots.filter(slot=>slot.side==='right');
  const [fuller,other]=left.length>right.length?[left,right]:[right,left];
  const candidates=fuller.filter(slot=>!slot.paired).sort((a,b)=>Math.abs(a.anchorX-50)-Math.abs(b.anchorX-50));
  for(const slot of candidates.slice(0,Math.floor((fuller.length-other.length)/2))){
    fuller.splice(fuller.indexOf(slot),1);
    slot.side=slot.side==='left'?'right':'left';
    other.push(slot);
  }
  const count=Math.max(left.length,right.length);
  let rows=count<=ROW_YS.length?ROW_YS:Array.from({length:count},(_,i)=>10+80*i/(count-1));
  // The right column starts under the corner; one too full for the rows left there is squeezed, both columns alike.
  const top=RELOAD_CORNER.bottom+SYSTEM_BOX.halfHeight;
  let clear=rows.filter(y=>y>=top);
  if(right.length>clear.length)rows=clear=Array.from({length:count},(_,i)=>top+(ROW_YS.at(-1)-top)*i/(count-1));
  let placement=[],aligned=-1,best=Infinity;
  for(const pairedRow of reactorPair?clear:[undefined]){
    const port=columnPlans(left,rows,auxiliaryReactorSlot,pairedRow);
    const starboard=columnPlans(right,clear,'reactor',pairedRow);
    for(const a of port)for(const b of starboard){
      const shared=a.entries.filter(slot=>b.entries.some(other=>other.y===slot.y)).length;
      const cost=a.cost+b.cost;
      if(shared>aligned||shared===aligned&&cost<best){
        aligned=shared;
        best=cost;
        placement=[...a.entries,...b.entries];
      }
    }
  }
  return slots.map(slot=>({...slot,x:columns[slot.side],y:placement.find(entry=>entry.id===slot.id).y}));
}
