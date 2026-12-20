// Deterministic time-to-kill measurement for the raider interceptor, driven by
// the real simulation tick (guns, cooldowns, capacitor, shields, armour, hull).
//
//   node tools/validation/combat-ttk.mjs
//
// Both ships are pinned in place after every tick so the numbers isolate damage
// output and durability from flying skill. They are therefore best-case
// "every shot lands" figures for the player, and an at-range stationary-target
// figure (with the NPC's seeded accuracy roll) for the raider.
import {pathToFileURL} from 'node:url';
import {addPilot,createWorld,setInput,tick} from '../../packages/sim/flight.mjs';
import {launchRaider} from '../../packages/sim/raider-encounters.mjs';
import {contactDistance} from '../../packages/sim/flight-combat.mjs';
import {weapons} from '../../packages/sim/flight-content.mjs';

const dt=1/30;
const origin={x:0,y:6000,z:0};

function stage(loadoutId,range,raiderId){
  const world=createWorld();
  addPilot(world,'p','Pilot',loadoutId);
  world.targets=[];world.traffic=[];world.ambientTraffic=[];
  const pilot=world.pilots.get('p');
  Object.assign(pilot,origin,{yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0});
  launchRaider(world,pilot);
  const raider=world.raiders[0];
  if(raiderId)raider.id=raiderId;
  const place=()=>{
    Object.assign(pilot,origin,{yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0});
    Object.assign(raider,{x:origin.x,y:origin.y,z:origin.z+range,yaw:Math.PI,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0});
  };
  place();
  return {world,pilot,raider,place};
}

// Seconds of continuous fire for the player to destroy a raider interceptor.
export function playerKillsRaider(loadoutId='meridian-courier',{range=300,limit=60}={}){
  const {world,pilot,raider,place}=stage(loadoutId,range);
  raider.aggressor=null;raider.responseDelay=1e9;raider.alertSeconds=0;
  let seq=0;
  for(let step=1;step<=limit/dt;step++){
    setInput(world,'p',{seq:++seq,fire:true});
    tick(world,dt);
    place();
    if(raider.hull<=0 || raider.destroyed || raider.disabled)return +(step*dt).toFixed(2);
  }
  return Infinity;
}

// Seconds for one raider to defeat a stationary player, from the raider's first shot opportunity.
export function raiderKillsPlayer(loadoutId='meridian-courier',{range=300,seed='interceptor-1',limit=120}={}){
  const {world,pilot,raider,place}=stage(loadoutId,range,seed);
  raider.responseDelay=0;
  let seq=0;
  for(let step=1;step<=limit/dt;step++){
    setInput(world,'p',{seq:++seq});
    tick(world,dt);
    place();
    raider.aggressor='p';
    if(pilot.hull<=0 || pilot.trainingRecoverySeconds>0)return +(step*dt).toFixed(2);
  }
  return Infinity;
}

// Fraction of shots that connect when the aim error is uniform over a disc of
// the given angular radius, for one weapon/target configuration. Deterministic
// polar grid; the target is a Starfury hull side-on to the shooter.
export function hitFraction({radius,shieldVolume,shield,range,errorDegrees,rings=40,spokes=48}){
  const target={id:'t',hullId:'starfury',x:0,y:0,z:range,yaw:0.9,pitch:0.1,roll:0.4,shield,hull:65,maxHull:65};
  let hits=0,total=0;
  for(let i=0;i<rings;i++)for(let j=0;j<spokes;j++){
    const error=errorDegrees*Math.PI/180*Math.sqrt((i+.5)/rings),angle=2*Math.PI*(j+.5)/spokes;
    const yaw=error*Math.cos(angle),pitch=error*Math.sin(angle);
    const axis={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:Math.cos(yaw)*Math.cos(pitch)};
    total++;
    if(Number.isFinite(contactDistance({x:0,y:0,z:0},axis,target,range*1.5,radius,undefined,shieldVolume)))hits++;
  }
  return hits/total;
}

export function hitRates(){
  const rows=[];
  for(const range of [300,800])for(const errorDegrees of [0.5,1,2]){
    const row={range,errorDegrees};
    // Compare the historical hull-box round with the live pilot radius.
    row.rapierBefore=+hitFraction({radius:1.2,shieldVolume:false,shield:16,range,errorDegrees}).toFixed(3);
    row.rapierAfterShieldUp=+hitFraction({radius:weapons.rapier.playerRadius,shieldVolume:true,shield:56,range,errorDegrees}).toFixed(3);
    row.rapierAfterShieldDown=+hitFraction({radius:weapons.rapier.playerRadius,shieldVolume:true,shield:0,range,errorDegrees}).toFixed(3);
    rows.push(row);
  }
  return rows;
}

export function measure({loadouts=['meridian-courier','kestrel-interceptor','meridian-rapier','kestrel-talon']}={}){
  const seeds=['interceptor-1','interceptor-2','interceptor-3','interceptor-4','interceptor-5','interceptor-6'];
  const kill={},killed={};
  for(const id of loadouts)kill[id]=playerKillsRaider(id);
  for(const id of ['meridian-courier','kestrel-interceptor']){
    const times=seeds.map(seed=>raiderKillsPlayer(id,{seed}));
    killed[id]={times,mean:+(times.reduce((a,b)=>a+b,0)/times.length).toFixed(2)};
  }
  return {playerKillsRaider:kill,raiderKillsPlayer:killed};
}

if(import.meta.url===pathToFileURL(process.argv[1] ?? '').href){
  console.log(JSON.stringify(measure()));
  console.log(JSON.stringify(hitRates()));
}
