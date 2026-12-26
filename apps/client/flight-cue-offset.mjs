// Offset a cue caption only; the marker stays at its original projected position.
// `caption` and `groups` use viewport coordinates. A null result preserves the
// existing placement.
export function captionOffset(caption,groups,viewport,{gap=5,topInset=0}={}){
 if(!caption || !(groups?.length||topInset))return null;
 const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
 if(caption.top>=topInset && !groups.some(g=>overlaps(caption,g)))return null;
 const w=caption.right-caption.left,h=caption.bottom-caption.top;
 const left=Math.max(0,Math.min(caption.left,Math.max(0,viewport.width-w)));
 let top=caption.top;
 for(let i=0;i<=groups.length;i++){
   const box={left,right:left+w,top,bottom:top+h};const hit=groups.filter(g=>overlaps(box,g));
   if(!hit.length)break;
   const next=Math.min(...hit.map(g=>g.top))-h-gap;
   if(next>=top)break;top=next;
 }
 top=Math.max(topInset,Math.min(top,Math.max(0,viewport.height-h)));
 return {x:left-caption.left,y:top-caption.top};
}

// Keep captions clear of the HUD and earlier names. Walk the four cardinal
// directions from the clamped position, skipping the full extent of each
// obstruction. Bound the work even if an entire fleet projects to one point.
export function placeCaption(box,obstacles,viewport,{margin=16,gap=5,topInset=0}={}){
 const w=box.right-box.left,h=box.bottom-box.top;
 const minY=Math.max(margin,topInset);
 const maxX=Math.max(margin,viewport.width-margin-w),maxY=Math.max(minY,viewport.height-margin-h);
 const x=Math.max(margin,Math.min(box.left,maxX)),y=Math.max(minY,Math.min(box.top,maxY));
 const hit=(l,t)=>obstacles.find(o=>l<o.right&&l+w>o.left&&t<o.bottom&&t+h>o.top);
 let left=x,top=y,best=Infinity;
 const first=hit(x,y);
 if(first){
  for(let direction=0;direction<4;direction++){
   let l=x,t=y,o=first;
   for(let i=0;i<12;i++){
    if(direction===0)t=o.top-h-gap;
    else if(direction===1)t=o.bottom+gap;
    else if(direction===2)l=o.left-w-gap;
    else l=o.right+gap;
    const distance=Math.abs(t-y)+Math.abs(l-x);
    if(distance>=best||l<margin||t<minY||l>maxX||t>maxY)break;
    o=hit(l,t);
    if(!o){left=l;top=t;best=distance;break;}
   }
  }
 }
 return {x:left-box.left,y:top-box.top,box:{left,top,right:left+w,bottom:top+h}};
}

// Would a caption centred under `at` cover an obstacle? Its size is estimated from the monospace caption font (flight.css), so the answer
// does not depend on which form the element is showing now.
export function crowded(at,text,obstacles,{charWidth=6.2,maxWidth=225,lineHeight=16}={}){
 const full=text.length*charWidth+14,width=Math.min(full,maxWidth),height=Math.ceil(full/maxWidth)*lineHeight+5;
 const box={left:at.x-width/2,top:at.y,right:at.x+width/2,bottom:at.y+height};
 return obstacles.some(o=>box.left<o.right&&box.right>o.left&&box.top<o.bottom&&box.bottom>o.top);
}

// Off-screen cue as one unit: slide the edge arrow along the safe-area border (the screen ring and the usual inset ring, both below
// `topInset`) to the nearest spot where the arrow and its caption (on the inward side, `gap` px away) both clear every obstacle, then
// return the arrow position and the caption's top-left. `wanted` is the arrow's ideal edge point; `size` the caption's {w,h}.
// Returns null when no free spot exists (the caller keeps the plain clamp).
export function placeEdgeCue(wanted,size,obstacles,viewport,{topInset=0,insets=[16,104],arrow=26,gap=4,step=8}={}){
 const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
 const inside=b=>b.left>=8&&b.top>=Math.max(8,topInset)&&b.right<=viewport.width-8&&b.bottom<=viewport.height-8;
 const h=arrow/2;let best=null;
 for(const inset of insets){
  const L=inset,R=viewport.width-inset,T=Math.max(inset,topInset+h+2),B=viewport.height-inset;
  if(R<=L||B<=T)continue;
  const spots=[];
  for(let x=L;x<=R;x+=step){spots.push({x,y:T,side:'top'},{x,y:B,side:'bottom'});}
  for(let y=T;y<=B;y+=step){spots.push({x:L,y,side:'left'},{x:R,y,side:'right'});}
  for(const s of spots){
   const a={left:s.x-h,right:s.x+h,top:s.y-h,bottom:s.y+h};
   const cap=s.side==='left'?{left:a.right+gap,top:s.y-size.h/2}:s.side==='right'?{left:a.left-gap-size.w,top:s.y-size.h/2}
    :s.side==='top'?{left:s.x-size.w/2,top:a.bottom+gap}:{left:s.x-size.w/2,top:a.top-gap-size.h};
   cap.left=Math.max(8,Math.min(cap.left,viewport.width-8-size.w));
   const c={left:cap.left,top:cap.top,right:cap.left+size.w,bottom:cap.top+size.h};
   if(!inside(a)||!inside(c)||obstacles.some(o=>overlaps(a,o)||overlaps(c,o)))continue;
   const cost=Math.hypot(s.x-wanted.x,s.y-wanted.y);
   if(!best||cost<best.cost)best={cost,x:s.x,y:s.y,caption:{left:c.left,top:c.top},box:{left:Math.min(a.left,c.left),top:Math.min(a.top,c.top),right:Math.max(a.right,c.right),bottom:Math.max(a.bottom,c.bottom)}};
  }
 }
 return best;
}
