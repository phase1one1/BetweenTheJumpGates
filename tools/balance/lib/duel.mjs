// Matrix A: a duel in an open arena (system 'epsilon', no traffic): the pilot's ship (the default loadout or an outfitter variant fit id)
// against enemy hulls from the fleet table (packages/sim/faction-fleet.mjs fleetFits) at full strength, spawned 1900 m ahead, as in aim-assist-eval.mjs.
// spec: {ship (loadout or fit id), enemy (hull id), tier (the enemy crew tier, default standard), enemies=1 (a 2v1 when 2), wing=false (a second pilot of the same fit flown by a second
// model joins the player), kind, limit, calibration, secondary, topUp=false, path='step'}. `topUp` is a measurement harness option, never gameplay:
//   true      every tick the pilot and every enemy get their hull, armour and shield back, so the fight runs for the whole `limit` and a hit rate
//             can be measured over a fixed firing window instead of ending when the first target dies;
//   'targets' the enemies are refilled every tick, the pilot only once its health falls under half: the model still sees the hits it takes
//             (fight() reads its own health for stress, attention and fight-or-run), and never dies inside the window.
// `path` ('step' or 'fight') is the controller path of a model kind (lib/controller.mjs); 'fight' is the one mission measurements fly.
// Returns one flat run record; `reactor` is the mean reactor allocation over the run (pilot.allocation, as the combat telemetry logs it).
import {createRegion,tickRegion} from '../../../packages/sim/regional.mjs';
import {addPilot,setInput} from '../../../packages/sim/flight.mjs';
import {applyMissionEffect,findMissionEntities} from '../../../packages/sim/mission-scenarios.mjs';
import {botAlive} from '../../../packages/sim/combat-bot.mjs';
import {rng} from '../../../packages/sim/aim-assist-eval.mjs';
import {createController} from './controller.mjs';
import {createProbe} from './probe.mjs';

const DT=1/30;
/**
 * Where the duel is flown (2026-12-12). It used to start at the system origin facing +z, with Epsilon III (radius 3,800 m, surface about
 * 3,600 m from the origin) straight behind the enemy: shots that missed the fighter struck the planet, and the combat telemetry counts any
 * impact of a weapon as a hit (layer 'structure'), so model hit rates were mostly planet hits. ARENA is on the far side of the origin from the
 * planet (over 17 km from its surface and 6 km inside the chart boundary), clear of the longest missile's opening reach.
 */
export const ARENA=Object.freeze({x:3100,y:2300,z:-13300});
const gone=pilot=>pilot.hull<=0||pilot.trainingRecoverySeconds>0;
export function runDuel(spec,seed){
  const random=rng(seed*7919+13),realRandom=Math.random;
  Math.random=random;
  try{
    const region=createRegion(),world=region.get('epsilon');
    world.traffic=[];world.ambientTraffic=[];world.targets=[];
    const seat=(id,x)=>{
      addPilot(world,id,id==='p'?'Pilot':'Wing',spec.ship);
      const pilot=world.pilots.get(id);
      Object.assign(pilot,{x:ARENA.x+x,y:ARENA.y,z:ARENA.z,docked:false,portId:null,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:100,speed:100,legalId:'seat:'+id});
      return pilot;
    };
    const pilot=seat('p',0),wingPilot=spec.wing?seat('w',160):null;
    const run={id:'duel',stage:'active',title:'Duel',members:[{id:'p'},...(wingPilot?[{id:'w'}]:[])],groups:{},receipts:[]};
    const count=spec.enemies??1,enemies=[];
    for(let i=0;i<count;i++){
      const spread=count>1?(i-(count-1)/2)*220:0;
      applyMissionEffect(region,{},run,{type:'spawn',group:'bad'+i,systemId:'epsilon',position:[ARENA.x+spread+(random()-.5)*60,ARENA.y+(random()-.5)*80,ARENA.z+1900+(random()-.5)*100],
        ships:[{hullId:spec.enemy,name:'bad'+i,count:1,...(spec.strength&&spec.strength!==1?{strength:spec.strength}:{}),...(spec.tier?{tier:spec.tier}:{})}],hostile:true},'bad'+i);
      enemies.push(...findMissionEntities(region,run,'bad'+i));
    }
    const make=()=>createController({kind:spec.kind??'average',loadout:spec.ship,random,secondary:spec.secondary!==false,calibration:spec.calibration,path:spec.path??'step'});
    const controller=make(),wingController=wingPilot?make():null;
    const probe=createProbe(pilot);
    let seq=0,wingSeq=0,cause=null,t=0;
    const limit=spec.limit??180;
    const refill=ship=>{ship.hull=ship.maxHull;ship.armor=ship.maxArmor;ship.shield=ship.maxShield;};
    const low=ship=>(ship.hull+ship.armor+ship.shield)<(ship.maxHull+ship.maxArmor+ship.maxShield)*.5;
    const reactor={engines:0,defenses:0,weapons:0,ticks:0};let healthMin=1;
    for(;t<limit;t+=DT){
      if(spec.topUp==='targets'){for(const ship of [pilot,wingPilot])if(ship&&low(ship))refill(ship);for(const enemy of enemies)refill(enemy);}
      else if(spec.topUp){refill(pilot);if(wingPilot)refill(wingPilot);for(const enemy of enemies)refill(enemy);}
      const live=enemies.filter(botAlive);
      if(!live.length)break;
      if(gone(pilot)){cause='pilot destroyed';break;}
      // The mission system (which makes mission hostiles hunt a pilot) is not running in the arena: each enemy is set on a pilot as a raider is
      // once provoked (aggressor + alert), and the ordinary NPC pilot AI does the rest. With a wing the enemies split between the two pilots.
      live.forEach((enemy,index)=>{enemy.aggressor=wingPilot&&!gone(wingPilot)&&index%2?'w':'p';enemy.npcTarget=null;enemy.alertSeconds=3600;});
      setInput(world,'p',{seq:++seq,...controller.step(pilot,{near:live,world,t,dt:DT})});
      if(wingPilot&&!gone(wingPilot))setInput(world,'w',{seq:++wingSeq,...wingController.step(wingPilot,{near:live,world,t,dt:DT})});
      tickRegion(region,DT);
      probe.sample(region,t,DT);
      if(pilot.allocation){for(const key of ['engines','defenses','weapons'])reactor[key]+=pilot.allocation[key]??0;reactor.ticks++;}
      healthMin=Math.min(healthMin,(Math.max(0,pilot.hull)+Math.max(0,pilot.armor)+Math.max(0,pilot.shield))/(pilot.maxHull+pilot.maxArmor+pilot.maxShield));
    }
    const won=!enemies.some(botAlive)&&pilot.hull>0&&!gone(pilot);
    if(!won&&!cause)cause=gone(pilot)?'pilot destroyed':'timeout';
    const summary=probe.summary(),maxHealth=pilot.maxHull+pilot.maxArmor+pilot.maxShield;
    return {...summary,won,cause:won?null:cause,seconds:t,hullLeft:won?Math.max(0,pilot.hull)/pilot.maxHull:0,shieldLeft:won?pilot.shield/Math.max(1,pilot.maxShield):0,
      totalLeft:won?(pilot.hull+pilot.armor+pilot.shield)/maxHealth:0,
      ttk:won?t:null,enemyLeft:enemies.reduce((a,e)=>a+Math.max(0,e.hull+e.armor+e.shield)/(e.maxHull+e.maxArmor+e.maxShield),0)/Math.max(1,enemies.length),
      wingAlive:wingPilot?!gone(wingPilot):null,shipHealth:maxHealth,seed,healthMin,
      reactor:reactor.ticks?{engines:reactor.engines/reactor.ticks,defenses:reactor.defenses/reactor.ticks,weapons:reactor.weapons/reactor.ticks}:null};
  }finally{Math.random=realRandom;}
}
