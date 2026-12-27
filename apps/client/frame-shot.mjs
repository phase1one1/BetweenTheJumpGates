// The camera of a framed story shot (a beat with `camera:'frame'`, packages/sim/mission-beats.mjs): it stands off a group of ships, one ship or a
// place so that all of it is in the picture, at the size its own hulls ask for. Pure, so the framing is tested without a scene.
// - The side it looks from is chosen once, from the way the ships point when the shot begins, so a turn or a departure is seen and not followed.
// - A ship that leaves or is lost stays in the picture where it was last seen: the camera is still there when the last one has gone.
// - A side whose view a planet would block is passed over for the next one.
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z}),plus=(a,b,k)=>({x:a.x+b.x*k,y:a.y+b.y*k,z:a.z+b.z*k});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,length=a=>Math.hypot(a.x,a.y,a.z);
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const unit=a=>{const n=length(a)||1;return {x:a.x/n,y:a.y/n,z:a.z/n};};
const WORLD={x:0,y:1,z:0};
// How much of the half-width and half-height the subject may fill: the bars take the rest, and the radio box the top while somebody speaks.
const FILL={side:.74,up:.64,down:.64},FILL_TALK={side:.74,up:.42,down:.76};
const NEAR=12,EASE=.45;// m kept free before the nearest hull; s in which the picture settles after a ship joins it
const SIDES={behind:{turn:155,lift:27},front:{turn:28,lift:14},side:{turn:90,lift:12},above:{turn:180,lift:66}};// degrees from the heading, and above the level

/** From the subject to the camera. `heading` is level or nearly so; `turn` counts from it. */
function sideOf({turn,lift},heading){
  const level=unit({x:heading.x,y:0,z:heading.z}),t=turn*Math.PI/180,l=lift*Math.PI/180;
  return {x:(level.x*Math.cos(t)+level.z*Math.sin(t))*Math.cos(l),y:Math.sin(l),z:(level.z*Math.cos(t)-level.x*Math.sin(t))*Math.cos(l)};
}
/** Where the camera stands and looks for these spheres [{x,y,z,r}] seen from direction `side`. `talk`: a line is on the screen. */
export function fitFrame(spheres,side,{aspect=16/9,fov=.88,talk=false}={}){
  const low={x:Infinity,y:Infinity,z:Infinity},high={x:-Infinity,y:-Infinity,z:-Infinity};
  for(const s of spheres)for(const k of ['x','y','z']){low[k]=Math.min(low[k],s[k]-s.r);high[k]=Math.max(high[k],s[k]+s.r);}
  const aim={x:(low.x+high.x)/2,y:(low.y+high.y)/2,z:(low.z+high.z)/2};
  const into={x:-side.x,y:-side.y,z:-side.z},right=unit(cross(Math.abs(into.y)>.99?{x:0,y:0,z:1}:WORLD,into)),up=cross(into,right);
  const tan=Math.tan(fov/2),fill=talk?FILL_TALK:FILL;
  // Seen along `into`, how far each side plane of the narrowed picture must move out to clear every sphere. The camera stands midway between
  // opposite planes, so the subject sits in the middle although its near ships look larger.
  const axis=(across,more,less)=>{
    let above=-Infinity,below=-Infinity;
    for(const s of spheres){
      const p=sub(s,aim),a=dot(p,across),depth=dot(p,into);
      above=Math.max(above,a+s.r*Math.hypot(1,more)-depth*more);below=Math.max(below,s.r*Math.hypot(1,less)-depth*less-a);
    }
    return {distance:(above+below)/(more+less),middle:distance=>(above-below+distance*(less-more))/2};
  };
  const x=axis(right,tan*aspect*fill.side,tan*aspect*fill.side),y=axis(up,tan*fill.up,tan*fill.down);
  const distance=Math.max(x.distance,y.distance,...spheres.map(s=>s.r+NEAR-dot(sub(s,aim),into)));
  return {aim:plus(plus(aim,right,x.middle(distance)),up,y.middle(distance)),distance};
}
const blocked=(eye,aim,bodies)=>bodies.some(body=>{
  if(!(body.radius>0))return false;
  const ray=sub(aim,eye),t=Math.max(0,Math.min(1,dot(sub(body,eye),ray)/(dot(ray,ray)||1)));
  return length(sub(plus(eye,ray,t),body))<body.radius*1.01;
});

export function createFrameShot(){
  let state=null;
  return {
    reset(){state=null;},
    // ships: the ones on screen now [{id,x,y,z,r,yaw,extra?:[{x,y,z,r}]}] (`extra`: a jump point or gate they pass); place: {x,y,z,r} or undefined;
    // focus: where to look while no ship has been drawn yet.
    frame({id,ships,place,focus,from='behind',pilot,bodies=[],aspect,fov,talk,dt=0}){
      if(state?.id!==id)state={id,seen:new Map(),lag:null,count:0};
      for(const ship of ships)state.seen.set(ship.id,{parts:[{x:ship.x,y:ship.y,z:ship.z,r:ship.r},...ship.extra??[]]});
      const spheres=[...[...state.seen.values()].flatMap(entry=>entry.parts),...(place?[place]:[])];
      const waiting=!spheres.length;
      if(waiting){if(!focus)return null;spheres.push({...focus,r:150});}
      const lens={aspect,fov,talk};
      if(!state.side||state.waiting&&!waiting){
        // The mean heading; ships that point every way fall back to the first one, a place to the pilot's side of it.
        let heading=ships.reduce((sum,ship)=>({x:sum.x+Math.sin(ship.yaw||0),y:0,z:sum.z+Math.cos(ship.yaw||0)}),{x:0,y:0,z:0});
        if(ships.length&&length(heading)<ships.length*.3)heading={x:Math.sin(ships[0].yaw||0),y:0,z:Math.cos(ships[0].yaw||0)};
        if(!ships.length&&pilot)heading=sub(place??focus,pilot);
        if(Math.hypot(heading.x,heading.z)<1e-3)heading={x:0,y:0,z:1};
        const first=typeof from==='object'&&from?unit({x:from[0],y:from[1],z:from[2]}):sideOf(SIDES[from]??SIDES.behind,heading);
        const others=[...Object.values(SIDES).flatMap(side=>[side,{...side,turn:-side.turn}]),{turn:180,lift:-30},{turn:0,lift:-30}].map(side=>sideOf(side,heading));
        state.side=[first,...others].find(side=>{const fit=fitFrame(spheres,side,lens);return !blocked(plus(fit.aim,side,fit.distance),fit.aim,bodies);})??first;
      }
      const fit=fitFrame(spheres,state.side,lens);
      // A ship that joins the picture moves it smoothly; everything else is followed exactly, so nothing slides out of it.
      const count=spheres.length;
      if(state.last&&!state.waiting&&count!==state.count)state.lag={aim:sub(state.last.aim,fit.aim),distance:state.last.distance-fit.distance};
      if(state.lag){
        const keep=Math.exp(-Math.max(0,dt)/EASE);
        state.lag={aim:plus({x:0,y:0,z:0},state.lag.aim,keep),distance:state.lag.distance*keep};
        fit.aim=plus(fit.aim,state.lag.aim,1);fit.distance+=state.lag.distance;
      }
      state.count=count;state.waiting=waiting;state.last={aim:fit.aim,distance:fit.distance};
      return {eye:plus(fit.aim,state.side,fit.distance),aim:fit.aim};
    },
  };
}
