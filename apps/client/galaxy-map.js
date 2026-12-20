import {neighbors,systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';
import {restrictedRecords,restrictedChartOffsets} from '../../packages/sim/compact-routes.mjs';
import {influenceColors} from './influence-chart.mjs';
import {standingMarker} from './standing-overlay.mjs';

const width=900,height=560;
export const stanceColors={friendly:'#4fe08a',neutral:'#4f9bff',hostile:'#ff4f4f'};// shared with the legend in star-chart.css
const anchors={neutral:[.46,.47],earth:[.22,.57],centauri:[.76,.24],narn:[.78,.64],minbari:[.39,.18],drazi:[.25,.83],league:[.55,.82],frontier:[.88,.62]};
export function arrange() {
  const nodes=Object.keys(neighbors).map((id,i)=>{
    const c=anchors[systemProfiles[id].culture] || anchors.neutral;
    return {id,x:width*c[0]+Math.sin(i*2.4)*32,y:height*c[1]+Math.cos(i*2.4)*23,ax:width*c[0],ay:height*c[1]};
  });
  const by=new Map(nodes.map(n=>[n.id,n]));
  for(let i=0;i<120;i++) {
    for(const n of nodes) {
      let dx=(n.ax-n.x)*.018,dy=(n.ay-n.y)*.018;
      for(const m of nodes) if(m!==n){
        const x=n.x-m.x,y=n.y-m.y,dist=Math.max(1,Math.hypot(x,y));
        const pressure=780/(dist*dist);dx+=x/dist*pressure;dy+=y/dist*pressure;
      }
      for(const key of neighbors[n.id]) {
        const m=by.get(key),x=m.x-n.x,y=m.y-n.y,len=Math.max(1,Math.hypot(x,y));
        const pull=(len-76)*.011;dx+=x/len*pull;dy+=y/len*pull;
      }
      n.x=Math.min(width-28,Math.max(26,n.x+dx));n.y=Math.min(height-17,Math.max(19,n.y+dy));
    }
  }
  return by;
}
// Chart positions of the restricted systems: each is its road's origin plus the offset in compact-routes.mjs (chains resolve in road order).
export function restrictedPlacement(publicNodes) {
  const placed=new Map();
  for(const [from,id] of restrictedRecords) {
    const origin=publicNodes.get(from)??placed.get(from),offset=restrictedChartOffsets[id];
    if(origin&&offset)placed.set(id,{id,x:origin.x+offset[0],y:origin.y+offset[1]});
  }
  return placed;
}
export function createMap(canvas,select) {
  const publicNodes=arrange();let stances={},nodes,current,selected,path,names,routes,objective,hover,chartLinks,visited;
  let friends=[],chipHits=[],dispatchHits=[],marks=new Map(),personal;
  let screenWidth=width,screenHeight=height,zoom=1,panX=0,panY=0,drag,suppressClick=false;
  const publicPoints=[...publicNodes.values()];
  const bounds={minX:Math.min(...publicPoints.map(n=>n.x)),maxX:Math.max(...publicPoints.map(n=>n.x)),
    minY:Math.min(...publicPoints.map(n=>n.y)),maxY:Math.max(...publicPoints.map(n=>n.y))};
  function position(n) {
    const margin=screenWidth<500?22:48;
    const x=(n.x-bounds.minX)/(bounds.maxX-bounds.minX)*(screenWidth-2*margin)+margin;
    const y=(n.y-bounds.minY)/(bounds.maxY-bounds.minY)*(screenHeight-2*margin)+margin;
    return {x:(x-screenWidth/2)*zoom+screenWidth/2+panX,y:(y-screenHeight/2)*zoom+screenHeight/2+panY};
  }
  function changeZoom(value) {
    const next=Math.max(1,Math.min(3,value)),factor=next/zoom;
    const center=nodes?.get(selected);
    if(center && next>zoom) {
      const point=position(center);
      panX=panX*factor+(screenWidth/2-point.x)*(factor-1);
      panY=panY*factor+(screenHeight/2-point.y)*(factor-1);
    } else {panX*=factor;panY*=factor;}
    zoom=next;if(zoom===1)panX=panY=0;
    document.getElementById('atlasZoomOut').disabled=zoom===1;
    document.getElementById('atlasZoomIn').disabled=zoom===3;
    draw();
  }
  document.getElementById('atlasZoomIn').onclick=()=>changeZoom(zoom+.5);
  document.getElementById('atlasZoomOut').onclick=()=>changeZoom(zoom-.5);
  document.getElementById('atlasFit').onclick=()=>changeZoom(1);
  const ctx=canvas.getContext('2d');
    new ResizeObserver(()=>{if(canvas.clientWidth && canvas.clientHeight)draw();}).observe(canvas);
  function draw(){
    if(!nodes || !canvas.clientWidth || !canvas.clientHeight)return;
    screenWidth=canvas.clientWidth;screenHeight=canvas.clientHeight;
    const width=screenWidth,height=screenHeight,dpr=Math.min(devicePixelRatio || 1,2);
    if(canvas.width!==Math.round(width*dpr) || canvas.height!==Math.round(height*dpr)) {
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const glow=ctx.createRadialGradient(width*.47,height*.5,0,width*.47,height*.5,width*.75);
    glow.addColorStop(0,'#17323f');glow.addColorStop(.55,'#0d202e');glow.addColorStop(1,'#08121d');
    ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
    const projected=new Map([...nodes].map(([id,n])=>[id,position(n)]));
    for(let i=0;i<Math.round(width*height/1200);i++){
      ctx.fillStyle=i%4?'#293943':'#4a5a63';ctx.fillRect((103+i*113)%width,(51+i*i*7)%height,1,1);
    }
    const markers=new Map();
    if(personal)for(const [id,{x,y}] of projected){
      const marker=standingMarker(id,stances[id],personal);
      if(!marker)continue;
      markers.set(id,marker);
      const radius=Math.max(17,Math.min(42,screenWidth/29))*Math.sqrt(zoom);
      const halo=ctx.createRadialGradient(x,y,0,x,y,radius);
      halo.addColorStop(0,marker.color+'a0');halo.addColorStop(1,marker.color+'00');
      ctx.fillStyle=halo;ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
    }
    function link(a,b,color,w){if(!a || !b)return;ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
    for(const id of publicNodes.keys())for(const next of neighbors[id])if(next>id)link(projected.get(id),projected.get(next),'#344954',1);
    for(const r of routes)link(projected.get(current),projected.get(r.destination),'#56747e',1);
    for(const {from,to} of chartLinks)link(projected.get(from),projected.get(to),'#56747e',1);
    for(let i=1;i<path.length;i++)link(projected.get(path[i-1]),projected.get(path[i]),stances[path[i]]?.stance==='hostile'?'#ff796f':'#efbd72',2.6);
    dispatchHits=[];
    for(const [id,n] of projected){
      const special=[current,selected,hover].includes(id);
      const authority=stances[id]?.occupier??systemProfiles[id]?.culture;
      ctx.fillStyle=id===current?'#81eaef':id===selected?'#ffd083':influenceColors[authority]||systemProfiles[id]?.backdrop||'#c1bde2';
      ctx.beginPath();ctx.arc(n.x,n.y,special?5:3.5,0,2*Math.PI);ctx.fill();
      // Outline for how this system's navy treats the pilot: green friendly, blue neutral, red hostile (also written in the dossier).
      ctx.strokeStyle=stanceColors[stances[id]?.stance] || stanceColors.neutral;ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(n.x,n.y,special?7:5.5,0,2*Math.PI);ctx.stroke();
      if(special || visited.has(id)){ctx.strokeStyle=special?ctx.fillStyle:'#d7e6e7';ctx.lineWidth=1;ctx.beginPath();ctx.arc(n.x,n.y,10,0,2*Math.PI);ctx.stroke();}
      // Compact mark: a gold diamond around the end of a held compact's road (the legend names it "Compact road").
      if(marks.has(id)){ctx.strokeStyle='#efbd72';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(n.x,n.y-13);ctx.lineTo(n.x+13,n.y);ctx.lineTo(n.x,n.y+13);ctx.lineTo(n.x-13,n.y);ctx.closePath();ctx.stroke();}
      if(stances[id]?.supplies?.length){
        const x=n.x+10,y=n.y-10,r=5;
        ctx.beginPath();
        ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();
        ctx.strokeStyle='#07131d';ctx.lineWidth=3;ctx.stroke();
        ctx.fillStyle='#ffd083';ctx.fill();
        dispatchHits.push({x,y,r,id});
      }
    }
    const target=projected.get(objective);
    // Keep the tracked marker outside the system rings, including at home.
    let arrowBounds;
    if(target) {
      const {x,y}=target,side=y<37?1:-1;
      const arrow=[[0,10],[-8,21],[-3,21],[-3,31],[3,31],[3,21],[8,21]];
      ctx.beginPath();
      arrow.forEach(([dx,dy],i)=>i?ctx.lineTo(x+dx,y+side*dy):ctx.moveTo(x+dx,y+side*dy));
      ctx.closePath();ctx.strokeStyle='#220d14';ctx.lineWidth=3;ctx.stroke();
      ctx.fillStyle='#79f5ad';ctx.fill();
      arrowBounds={x:x-9,y:y+(side<0?-32:9),w:18,h:23};
    }
    const updates=Object.keys(stances).filter(id=>stances[id].supplies?.length||stances[id].changes||stances[id].report?.raiders||stances[id].report?.battle);
    const priority=[...new Set([hover,selected,objective,current,...marks.keys(),...path,...updates])].filter(id=>projected.has(id));
    const labeled=[...new Set([...priority,...(width>520 || zoom>1?projected.keys():visited)])].filter(id=>projected.has(id));
    const occupied=[...projected.keys()].map(id=>{
      const {x,y}=projected.get(id),r=id===objective?12:8;
      return {x:x-r,y:y-r,w:2*r,h:2*r};
    });
    occupied.push(...dispatchHits.map(({x,y,r})=>({x:x-r,y:y-r,w:2*r,h:2*r})));
    if(arrowBounds)occupied.push(arrowBounds);
    ctx.font='600 11px system-ui';
    // Friendly pilots (owner 2026-11-29): one green chip per pilot beside its system, placed before the system labels so they claim space first.
    chipHits=[];canvas.chipHits=chipHits; // exposed for browser checks
    for(const chip of friends) {
      const at=projected.get(chip.systemId);
      if(!at || at.x<0 || at.y<0 || at.x>width || at.y>height)continue;
      let label=chip.callsign+' · '+chip.text;
      const room=Math.max(80,width-8);
      while(label.length>8 && ctx.measureText(label).width+10>room)label=label.slice(0,-2).trimEnd()+'…';
      const w=ctx.measureText(label).width+10,h=16,gap=12;
      const spots=[[at.x+gap,at.y-h/2],[at.x-gap-w,at.y-h/2],[at.x-w/2,at.y+gap],[at.x-w/2,at.y-h-gap],
        [at.x-w/2,at.y+gap+h+2],[at.x-w/2,at.y-h*2-gap-2],[at.x-w/2,at.y+gap+2*(h+2)],[at.x-w/2,at.y-h*3-gap-4]];
      const fit=left=>({x:Math.min(width-w-2,Math.max(2,left[0])),y:Math.min(height-h-2,Math.max(2,left[1])),w,h});
      const rect=spots.map(fit).find(r=>occupied.every(o=>r.x+r.w+1<=o.x || r.x>=o.x+o.w+1 || r.y+r.h+1<=o.y || r.y>=o.y+o.h+1)) ?? fit(spots[2]);
      occupied.push(rect);chipHits.push({...rect,systemId:chip.systemId});
      ctx.strokeStyle='#4fe08a99';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(at.x,at.y);ctx.lineTo(rect.x+rect.w/2,rect.y+rect.h/2);ctx.stroke();
      ctx.fillStyle='#0c3a22';ctx.fillRect(rect.x,rect.y,w,h);
      ctx.strokeStyle='#4fe08a';ctx.strokeRect(rect.x+.5,rect.y+.5,w-1,h-1);
      ctx.fillStyle='#d4ffe2';ctx.fillText(label,rect.x+5,rect.y+11.5);
    }
    for(const id of labeled) {
      const {x,y}=projected.get(id),updated=updates.includes(id),label=(updated&&!stances[id]?.supplies?.length?'◆ ':'')+(names[id] || id)+(markers.has(id)?' '+markers.get(id).score:'');
      if(x<0 || y<0 || x>width || y>height)continue;
      const w=ctx.measureText(label).width+4,h=13,offset=id===objective?14:10;
      const positions=[
        [x+offset,y+7],[x-offset-w,y+7],[x+offset,y-h-7],[x-offset-w,y-h-7],
        [x-w/2,y+15],[x-w/2,y-h-15],[x-w/2,y+30],[x-w/2,y-h-30],
      ];
      const bounds=positions.map(([left,top])=>({
        x:Math.min(width-w-2,Math.max(2,left)),
        y:Math.min(height-h-2,Math.max(2,top)),w,h,
      })).find(rect=>occupied.every(other=>
        rect.x+rect.w+2<=other.x || rect.x>=other.x+other.w+2 ||
        rect.y+rect.h+2<=other.y || rect.y>=other.y+other.h+2));
      if(!bounds)continue;
      occupied.push(bounds);
      ctx.fillStyle='#07131deb';ctx.fillRect(bounds.x,bounds.y,w,h);
      ctx.fillStyle=updated?'#ffd083':priority.includes(id)?'#ffffff':'#bed2da';ctx.fillText(label,bounds.x+2,bounds.y+10);
    }
  }
  function pick(e) {
    const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    const chip=chipHits.find(c=>x>=c.x && x<=c.x+c.w && y>=c.y && y<=c.y+c.h);
    if(chip)return chip.systemId;
    const dispatch=dispatchHits.find(point=>Math.abs(x-point.x)+Math.abs(y-point.y)<=point.r);
    if(dispatch)return dispatch.id;
    let best=13,id;for(const n of nodes.values()) {const p=position(n),d=Math.hypot(x-p.x,y-p.y);if(d<best){best=d;id=n.id;}}
    return id;
  }
  canvas.onpointerdown=e=>{
    if(zoom<=1 || e.button!==0)return;
    drag={x:e.clientX,y:e.clientY,dx:panX,dy:panY};canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointerup=canvas.onpointercancel=()=>{drag=undefined;};
  canvas.onpointermove=e=>{
    if(drag) {const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(dx,dy)>4){suppressClick=true;panX=drag.dx+dx;panY=drag.dy+dy;draw();}
      return;
    }
    const next=pick(e);if(hover!==next){hover=next;draw();}};
  canvas.onpointerleave=()=>{hover=undefined;draw();};
  canvas.onclick=e=>{if(suppressClick){suppressClick=false;return;}const id=pick(e);if(id)select(id);};
  return (origin,dest,itinerary,labels,exits,missionSystem,links,visitedSystems,navyStance={},friendChips=[],compactMarks=new Map(),account=null)=>{
    personal=account;
    marks=compactMarks;visited=visitedSystems;objective=missionSystem;stances=navyStance;friends=friendChips;
    current=origin;selected=dest;path=itinerary;names=labels;routes=exits;chartLinks=links;nodes=new Map(publicNodes);
    const roads=restrictedPlacement(publicNodes);
    for(const id of Object.keys(labels))if(!nodes.has(id)) {
      // A restricted system sits on a short spur off its road's origin; only a system with no chart position falls into the edge column.
      if(roads.has(id)){nodes.set(id,roads.get(id));continue;}
      const k=nodes.size-publicNodes.size;nodes.set(id,{id,x:bounds.maxX-8,y:bounds.minY+18+k*40});
    }
    draw();
  };
}
