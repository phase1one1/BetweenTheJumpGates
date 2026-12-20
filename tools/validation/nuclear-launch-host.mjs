// Disposable staging host: real fitted player fire and a real occupation-raid NPC launch.
import {serveStaging} from './lib/host.mjs';
import {fireMount,createDrone} from '../../packages/sim/flight-combat.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {stampWorldWar} from '../../packages/sim/faction-war.mjs';
import {requestOccupationClash} from '../../packages/sim/fleet-ops.mjs';
import {tick} from '../../packages/sim/flight.mjs';
import {nuclearLaunchesFor} from '../../packages/sim/nuclear-launch-events.mjs';
const pilots=h=>[...h.region.values()].flatMap(w=>[...w.pilots.values()]);
const byId=(h,id)=>{const p=pilots(h).find(x=>x.id===id);if(!p)throw Error('Missing staged pilot');return p;};
await serveStaging({commands:{
  seats(cmd,h){return pilots(h).map(p=>({id:p.id,name:p.name}));},
  setup(cmd,h){
    const shooter=byId(h,cmd.shooter),near=byId(h,cmd.near),far=byId(h,cmd.far);
    h.place(shooter,'narn',[4500,0,4500],{portId:'narn-port'});shooter.account.credits=1000;
    serviceOrder(shooter,{id:9001,action:'buyOutfit',outfitId:'heavyLauncher'},h.worldOf(shooter));
    serviceOrder(shooter,{id:9002,action:'rearm',quantity:2},h.worldOf(shooter));
    h.place(shooter,'narn',[4500,0,4500]);h.place(near,'narn',[5500,0,4500]);h.place(far,'narn',[11000,0,4500]);
    const world=h.worldOf(shooter);world.targets=[createDrone('nuclear-target','Target',4500,0,4900,150,10)];
    if(describeLoadout(shooter.loadoutId).secondary.id!=='heavyGuided')throw Error('Anvil fit failed');
    return 'ready';
  },
  player(cmd,h){
    const p=byId(h,cmd.shooter),world=h.worldOf(p),weapon=describeLoadout(p.loadoutId).secondary;
    p.capacitor=100;fireMount(world,p,'secondary',weapon.lockSeconds/2);fireMount(world,p,'secondary',weapon.lockSeconds/2);
    if(!world.shots.some(s=>s.ownerId===p.id&&s.weaponId==='heavyGuided'))throw Error('Player launch failed');
    return 'launched';
  },
  npc(cmd,h){
    const p=byId(h,cmd.near);h.place(p,'narn',[0,0,0]);const world=h.worldOf(p);
    world.pilots.delete(cmd.shooter);world.pilots.delete(cmd.far);
    // Reset only this disposable fixture's background traffic; use the real authored raid placement.
    world.fleetWaves=[];world.clash=undefined;world.traffic=[];world.ambientTraffic=[];world.raiders=[];world.targets=[];
    stampWorldWar(world,2260,{},false);
    const result=requestOccupationClash(world,'centauri-narn-occupation',{position:[2600,200,1800],axis:Math.PI/2});
    if(result!==true)throw Error('Raid admission failed: '+result);
    const raider=world.fleetWaves.find(w=>w.clashId!==undefined&&w.faction==='narn')?.members[0];
    if(!raider)throw Error('Raid did not start');
    for(let i=0;i<1200;i++){
      Object.assign(p,{x:raider.x+500,y:raider.y+100,z:raider.z,velocity:0,vx:0,vy:0,vz:0,speed:0});
      tick(world,1/30);
      if(nuclearLaunchesFor(world,p).some(e=>world.shots.some(s=>s.id===e.id&&s.ownerId===raider.id)))return 'resistance launch';
    }
    throw Error('Resistance launch did not occur');
  },
}});
