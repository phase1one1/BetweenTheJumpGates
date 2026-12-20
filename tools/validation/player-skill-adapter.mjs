import {pointCombatHelm} from './campaign-combat-helm.mjs';
import {createSkillController,profiles} from './player-skill.mjs';
// Only the caller supplies observations; this adapter sends ordinary controls.
export function createSkillAdapter(profile,seed,overrides={}){
 const base=typeof profile==='string'?profiles[profile]:profile;
 if(!base)throw Error('unknown skill profile');
 const controller=createSkillController({...base,...overrides},seed);let held=false;
 return {async step(page,now,observation){
  const result=controller.step(now,observation);
  if(result.ready){const {pilot,weapon}=observation, distance=1000;
   const c=Math.cos(result.pitch),aim={x:pilot.x+distance*Math.sin(result.yaw)*c,y:pilot.y+distance*Math.sin(result.pitch),z:pilot.z+distance*Math.cos(result.yaw)*c,vx:pilot.vx,vy:pilot.vy,vz:pilot.vz};
   await pointCombatHelm(page,pilot,aim,weapon,{lead:false,gain:4});}
  if((result.fire===true)!==held){held=result.fire===true;await page.keyboard[held?'down':'up']('Space');}
  return result;
 },async release(page){held=false;await page.keyboard.up('Space');}};
}
