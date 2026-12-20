import {approachVelocity,automaticHelm} from './automatic-helm.mjs';
import {avoidanceGoal} from './gate-staging.mjs';

export const interceptCruise=pilot=>Math.min(165,Math.max(20,(pilot.speedLimit||175)*.8));

export function interceptHelm(pilot,stage){
  const goal=stage.detour??avoidanceGoal(pilot,stage.target,stage.obstacles);
  const delta={x:goal.x-pilot.x,y:goal.y-pilot.y,z:goal.z-pilot.z};
  const length=Math.hypot(delta.x,delta.y,delta.z)||1;
  return automaticHelm(pilot,{velocity:approachVelocity(pilot,goal,
    {cruise:interceptCruise(pilot),deceleration:30,response:1}),
    facing:{x:delta.x/length,y:delta.y/length,z:delta.z/length},assisted:true});
}
