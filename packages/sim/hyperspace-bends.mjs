import content from '../../content/systems/hyperspace.json' with {type:'json'};

// The angled route (owner idea 2026-11-27, contract section 20.13). The beam turns toward the next system at each waypoint orb with
// the bearing that leg has on the star chart, scaled down and capped so it is always flyable. It is a pure picture of the route:
// the sim flies in the straight lane frame (lateral offsets from the beam, forward progress in milli-LU), so trip times, lock,
// storms are untouched. Everything that draws the lane maps lane coordinates through `createBendMap`, and the
// camera frame rotates with the beam's heading, so the autopilot (which holds the beam) simply follows the bends.
export const bendRules=content.lane.bend;
const clamp=(value,lo,hi)=>Math.min(hi,Math.max(lo,value));
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
const smooth=t=>{const k=clamp(t,0,1);return k*k*(3-2*k);};

// Bearing of b from a on the chart, radians clockwise from "up" (chart y grows downward, like the screen).
export const chartBearing=(a,b)=>Math.atan2(b.x-a.x,-(b.y-a.y));

// The turn at every route node, radians, + = right (clockwise on the chart seen from above). The origin and the destination do not
// turn. `positionOf(systemId)` returns the chart {x,y}; a system without a position makes no turn.
export function routeTurns(route,positionOf,rules=bendRules) {
  const limit=rules.maxDeg*Math.PI/180;
  return route.map((id,i)=>{
    if(i===0 || i===route.length-1)return 0;
    const a=positionOf(route[i-1]),b=positionOf(id),c=positionOf(route[i+1]);
    if(!a || !b || !c)return 0;
    return clamp(wrap(chartBearing(b,c)-chartBearing(a,b))*rules.scale,-limit,limit);
  });
}

// The bent beam. `nodesM` are the route nodes along the lane (metres or any unit, = arc length), `turns` the turn at each, `windowM`
// how far either side of a node the turn is spread. Lane coordinates (x right, y up, z along the beam) map to the drawn frame by
// place(x,y,z); heading(z) is the beam's yaw there (+ = toward +x) and centre(z) the beam point. An empty or all-zero turn list
// gives the identity map.
export function createBendMap(nodesM,turns,windowM) {
  const active=turns.some(turn=>Math.abs(turn)>1e-6);
  const spans=nodesM.map((at,i)=>{
    const before=i>0?at-nodesM[i-1]:Infinity,after=i<nodesM.length-1?nodesM[i+1]-at:Infinity;
    return Math.max(1,Math.min(windowM,before*.45,after*.45));
  });
  const heading=active?z=>{
    let yaw=0;
    for(let i=0;i<turns.length;i++)if(turns[i])yaw+=turns[i]*smooth((z-nodesM[i]+spans[i])/(2*spans[i]));
    return yaw;
  }:()=>0;
  // The centre line, tabulated by arc length (step metres); beyond the table it continues straight at the last heading.
  const end=(nodesM.at(-1) ?? 0)+windowM*2,step=Math.max(6,end/6000);
  const cx=[0],cz=[0];
  for(let s=0;s<end && active;s+=step){
    const mid=heading(s+step/2);
    cx.push(cx.at(-1)+Math.sin(mid)*step);cz.push(cz.at(-1)+Math.cos(mid)*step);
  }
  function centre(z) {
    if(!active || z<=0)return {x:0,z};
    const at=z/step,i=Math.floor(at);
    if(i>=cx.length-1){const h=heading(z),extra=z-(cx.length-1)*step;return {x:cx.at(-1)+Math.sin(h)*extra,z:cz.at(-1)+Math.cos(h)*extra};}
    const k=at-i;
    return {x:cx[i]+(cx[i+1]-cx[i])*k,z:cz[i]+(cz[i+1]-cz[i])*k};
  }
  function place(x,y,z) {
    if(!active)return {x,y,z};
    const h=heading(z),c=centre(z);
    return {x:c.x+x*Math.cos(h),y,z:c.z-x*Math.sin(h)};
  }
  return {active,heading,centre,place,step,totalTurn:turns.reduce((sum,turn)=>sum+turn,0)};
}
