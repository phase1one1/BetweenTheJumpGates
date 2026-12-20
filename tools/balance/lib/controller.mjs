// The scripted pilot used by every balance matrix. Kinds:
//  - 'average' | 'novice' | 'skilled': the player model (packages/sim/pilot-model.mjs). It fires secondaries through the real lock, jinks,
//    keeps a weapon range, backs off and manages the reactor. Average is the headline; calibration (tools/balance/pilot-calibration.json) tunes it.
//    `path` picks how the model is flown:
//      'step'  (default, the older bench path): model.step() against the nearest hostile.
//      'fight' (what mission measurements use): model.fight() exactly as fly() in packages/sim/mission-combat-flight.mjs flies it on the
//              `pilot:` path: begin(0) once, then every tick fight({pilot,world,hostiles,wards,goal,escape,t,dt,aimOf,soft}) with every live
//              hostile and the line of fire of clearAim; a held trigger for a friend in the line drops fire and kinetic (fly()'s keeper.hold),
//              and a disable target near the disable line only gets a short burst.
//  - 'human': the older human model of aim-assist-eval.mjs (primary only; the secondary trigger is pulled with it when `secondary` is set).
//  - 'bot': the combat bot at the ship's own turn limits (an upper bound on aim).
// Between fights every kind steers to the objective marker (`goal`).
import {createBot} from '../../../packages/sim/combat-bot.mjs';
import {describeLoadout} from '../../../packages/sim/flight-content.mjs';
import {AIMERS,createHumanPilot} from '../../../packages/sim/aim-assist-eval.mjs';
import {pilotModel,SKILLS} from '../../../packages/sim/pilot-model.mjs';
import {clearAim,friendlyShips} from '../../../packages/sim/mission-combat-flight.mjs';

export const isModelKind=kind=>!!SKILLS[kind];
export const PATHS=Object.freeze(['step','fight']);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export function createController({kind='human',loadout,random,aimer='two',secondary=false,calibration=null,model:modelOptions={},path='step'}){
  if(!PATHS.includes(path))throw new Error('unknown controller path '+path+' (step, fight)');
  const fit=describeLoadout(loadout),mount=fit.primary;
  const bot=createBot();
  if(isModelKind(kind)){
    const model=pilotModel({skill:kind,random,calibration,...modelOptions});
    if(path==='fight'){
      model.begin(0);// as fly(): model?.begin?.(0) before the node's first tick
      return {
        fit,model,path,
        /** near: every live hostile (fly() hands the model all of them); world: the pilot's world; wards, goal, escape as in fly(). */
        step(pilot,{near=[],world,wards=[],goal=null,escape=false,soft=()=>false,t=0,dt=1/30}){
          const friends=friendlyShips(world,pilot),aims=new Map(near.map(ship=>[ship.id,clearAim(pilot,ship,friends)]));
          const decision=model.fight({pilot,world,hostiles:near,wards,goal,escape,t,dt,aimOf:ship=>aims.get(ship.id)??{target:ship,blocked:false},soft});
          let cmd=decision.holding?{...decision.cmd,fire:false,kinetic:false}:decision.cmd;
          const chosen=decision.target;
          if(chosen&&soft(chosen)&&chosen.shield<=0&&chosen.armor<=0&&chosen.hull<=chosen.maxHull*.2)cmd={...cmd,fire:t%1<.1&&cmd.fire,kinetic:false};
          return cmd;
        }
      };
    }
    return {
      fit,model,path,
      step(pilot,{near=[],goal=null,soft=()=>false,t=0,dt=1/30}){
        const nearest=[...near].sort((a,b)=>dist(a,pilot)-dist(b,pilot))[0];
        return nearest?model.step(pilot,nearest,t,dt,{soft}):bot.step(pilot,{hostiles:[],goal,hold:450,dt});
      }
    };
  }
  const human=kind==='human'?createHumanPilot({aimer:AIMERS[aimer],assist:true,random,mount,trigger:'fire'}):null,second=fit.weaponGroups.secondary??[];
  const secondaryRange=second.length?Math.min(2500,Math.max(...second.map(w=>w.range??0))*.9):0;
  return {
    fit,
    /** near: hostiles to fight now; goal: marker point; soft(ship): true for a disable target. Returns the control input. */
    step(pilot,{near=[],goal=null,soft=()=>false,t=0,dt=1/30}){
      const nearest=[...near].sort((a,b)=>dist(a,pilot)-dist(b,pilot))[0];
      let cmd;
      if(nearest&&human){
        cmd=human.step(pilot,nearest,t,dt);
        if(soft(nearest)&&nearest.shield<=0&&nearest.armor<=0&&nearest.hull<=nearest.maxHull*.2)cmd={...cmd,fire:t%1<.1&&cmd.fire};
      }else cmd=bot.step(pilot,{hostiles:near,goal,hold:450,dt,soft});
      if(secondary&&nearest&&cmd.fire&&!soft(nearest)&&dist(nearest,pilot)<secondaryRange)cmd={...cmd,kinetic:true};
      return cmd;
    }
  };
}
