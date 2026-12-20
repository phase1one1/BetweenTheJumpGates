// Weapon bench (matrix 'bench'): measuring rigs, not fights. A rig may reset the target between ticks (sustained DPS); it never changes the pilot,
// the weapons or the combat model, and the pilot is the player model flying through the real controls.
//   ttk:     time to kill a standard fighter (starfury) held at a range band by the model (close 350 m, medium 900 m, long 1800 m), with the
//            shots and missile rounds spent per kill. The target is passive (it does not fight back), so this is the weapon, not the duel.
//   sustain: 30 s of fire at a target whose health is restored every tick (damage is counted before the restore), at the medium band, so the
//            capacitor, cooldowns and reactor limit the damage rate as in a long fight. dps = damage dealt / 30 s, also split first 5 s / rest.
// Lock time against a jinking target, and the intercept rate of enemy point defence, come from the duels (probe.combat.locks / .missiles).
import {createRegion,tickRegion} from '../../../packages/sim/regional.mjs';
import {addPilot,setInput} from '../../../packages/sim/flight.mjs';
import {applyMissionEffect,findMissionEntities} from '../../../packages/sim/mission-scenarios.mjs';
import {botAlive} from '../../../packages/sim/combat-bot.mjs';
import {rng} from '../../../packages/sim/aim-assist-eval.mjs';
import {createController} from './controller.mjs';
import {createProbe} from './probe.mjs';

const DT=1/30;
export const bands={close:350,medium:900,long:1800};
export function runBench(spec,seed){
  const random=rng(seed*6151+5),realRandom=Math.random;
  Math.random=random;
  try{
    const region=createRegion(),world=region.get('epsilon');
    world.traffic=[];world.ambientTraffic=[];world.targets=[];
    addPilot(world,'p','Pilot',spec.ship);
    const pilot=world.pilots.get('p'),range=bands[spec.band??'medium'];
    Object.assign(pilot,{x:0,y:0,z:0,docked:false,portId:null,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:100,speed:100,legalId:'seat:p'});
    const run={id:'bench',stage:'active',title:'Bench',members:[{id:'p'}],groups:{},receipts:[]};
    applyMissionEffect(region,{},run,{type:'spawn',group:'t0',systemId:'epsilon',position:[(random()-.5)*40,(random()-.5)*40,range+(random()-.5)*60],ships:[{hullId:spec.enemy??'starfury',name:'t0',count:1}],hostile:false},'t0');
    const target=findMissionEntities(region,run,'t0')[0];
    const controller=createController({kind:spec.kind??'average',loadout:spec.ship,random,calibration:spec.calibration,model:{preferredRange:range}});
    const probe=createProbe(pilot),sustain=spec.type==='sustain',limit=sustain?30:spec.limit??60,full=target.maxHull+target.maxArmor+target.maxShield;
    let seq=0,t=0,dealt=0,early=0,last=full;
    for(;t<limit;t+=DT){
      if(!sustain&&!botAlive(target))break;
      if(pilot.hull<=0)break;
      setInput(world,'p',{seq:++seq,...controller.step(pilot,{near:[target],t,dt:DT})});
      tickRegion(region,DT);
      probe.sample(region,t,DT);
      if(sustain){
        const now=target.hull+target.armor+target.shield,drop=Math.max(0,last-now);dealt+=drop;if(t<5)early+=drop;
        Object.assign(target,{hull:target.maxHull,armor:target.maxArmor,shield:target.maxShield,destroyed:false});last=full;
      }
    }
    const summary=probe.summary();
    const killed=!sustain&&!botAlive(target);
    const rounds=Object.values(summary.fired??{}).reduce((a,b)=>a+b,0),missileRounds=Object.values(summary.ammoSpent??{}).reduce((a,b)=>a+b,0);
    return {...summary,kind:spec.type,band:spec.band??'medium',killed,seconds:t,ttk:killed?t:null,shotsPerKill:killed?rounds:null,missileRoundsPerKill:killed?missileRounds:null,
      dps:sustain?dealt/30:null,dpsFirst5:sustain?early/5:null,dpsAfter:sustain?(dealt-early)/25:null,seed};
  }finally{Math.random=realRandom;}
}
