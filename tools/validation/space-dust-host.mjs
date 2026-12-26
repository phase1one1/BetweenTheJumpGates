// Staging host for space-dust-edge.mjs (Linux Node in WSL). Places the joined pilot for the speed-dust scenes; every command
// only sets starting poses and traffic. Commands: scene {name, hold, speed}, coast, clear.
import {serveStaging} from './lib/host.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';
import {giantAsteroids} from '../../packages/sim/outer-asteroids.mjs';

const keep=[];let serial=0,held=null;
setInterval(()=>{
  for(const k of keep){Object.assign(k.ship,{x:k.x,y:k.y,z:k.z,vx:0,vy:0,vz:0,speed:0,yaw:k.yaw,pitch:0});}
  if(held){const {pilot,x,y,z,yaw,speed}=held;Object.assign(pilot,{x,y,z,yaw,pitch:0,roll:0,speed,vx:Math.sin(yaw)*speed,vy:0,vz:Math.cos(yaw)*speed});}
},15).unref?.();

function spawn(world,pilot,hullId,role,[x,y,z],yaw){
  const fit=fleetFits[hullId]??{hull:120,armor:30,shield:40,name:hullId},id='dust-'+(++serial);
  const ship={id,name:fit.name??hullId,kind:role,hullId,x,y,z,yaw,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,
    hull:fit.hull*50,maxHull:fit.hull*50,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
    from:{x,y,z},to:{x,y,z},progress:0,arrivalStatus:'Holding',responseDelay:0,alertSeconds:3600,motivation:'Dust check',status:'Holding',boardable:false,
    legalRole:role==='raider'?'pirate':'civilian',faction:role==='raider'?'outlaw':'earth',stock:2,cargoStock:2,creditStock:0,...(role==='raider'&&{aggressor:pilot.id})};
  world.traffic.push(ship);keep.push({ship,x,y,z,yaw});
  return ship;
}

let info={};
function stage(h,cmd){
  const pilot=h.pilotOf();held=null;keep.length=0;
  const clearWorld=()=>{const w=h.worldOf(pilot);w.traffic=[];w.ambientTraffic=[];w.raiders=[];return w;};
  let system='riftwatch',at=[0,0,3000],yaw=0;
  if(cmd.name==='rocks'){
    h.place(pilot,'epsilon',[0,0,0]);
    const g=giantAsteroids(h.worldOf(pilot)).sort((a,b)=>Math.hypot(a.vx,a.vy,a.vz)-Math.hypot(b.vx,b.vy,b.vz))[0];
    system='epsilon';at=[g.x-g.radius*1.2-40,g.y+g.radius*.15,g.z-140];info={giantRadius:Math.round(g.radius)};
  }
  if(cmd.name==='omega')at=[72,14,2900];
  h.place(pilot,system,at,{yaw,speed:cmd.speed??0});
  pilot.hull=pilot.maxHull=1e7;pilot.shield=pilot.maxShield=1e7;
  const w=clearWorld();
  if(cmd.name==='omega')spawn(w,pilot,'omega','escort',[0,0,3060],0);
  if(cmd.name==='combat')for(const [i,[x,y,z]] of [[-60,12,3520],[75,-18,3650],[10,45,3800]].entries())spawn(w,pilot,['frazi','nial','starfury'][i],'raider',[x,y,z],Math.PI);
  if(cmd.name==='fleet'){
    const mix=['white-star','sharlin','gquan','sun-hawk','nial','frazi','shadow-vessel','vorlon-transport','shadow-fighter','vorlon-fighter'];
    const pool=mix.flatMap((id,i)=>Array([5,3,2,4,3,2,8,8,6,6][i]).fill(id));
    for(let i=0;i<75;i++){
      const dist=(i*23)%49<19?670+i*83%1120:2600+i*173%2800,az=((i*97%147)-73)*Math.PI/180,el=((i*13%39)-18)*Math.PI/180;
      spawn(w,pilot,pool[(i*17)%47],'escort',[Math.sin(az)*Math.cos(el)*dist,Math.sin(el)*dist,3000+Math.cos(az)*Math.cos(el)*dist],(i%2?1:-1)*1.25);
    }
  }
  if(cmd.hold)held={pilot,x:at[0],y:at[1],z:at[2],yaw,speed:cmd.speed??0};
}

await serveStaging({
  view:h=>{const p=h.region&&h.pilotOf();return p?{speedLimit:p.speedLimit,speed:Math.round(p.speed),hull:p.hullId,ships:h.worldOf(p)?.traffic.length,...info}:null;},
  commands:{
    scene(cmd,h){stage(h,cmd);return 'staged';},
  },
});
