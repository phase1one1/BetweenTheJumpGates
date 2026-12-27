// The mission field `patrolPost:{systemId,position}`: while a run of that mission is active, the standing patrols of that system circle this
// point instead of the port (fleet-ops.mjs), so that they stay out of a staged scene. They fly there and back. Nothing is saved: the run's own
// definition says it, and a run from before the field has none.
import {worldRegions} from './world-region.mjs';
export function patrolPostProblem(post){
  if(!post||typeof post!=='object'||Array.isArray(post)||Object.keys(post).some(key=>!['systemId','position'].includes(key))||typeof post.systemId!=='string')return 'patrolPost needs a systemId and a position';
  return Array.isArray(post.position)&&post.position.length===3&&post.position.every(value=>Number.isFinite(value)&&Math.abs(value)<=20000)?null:'patrolPost needs a position of three numbers up to 20000';
}
export function patrolPost(world){
  const run=worldRegions.get(world)?.missionGraph?.runs?.find(run=>run.stage==='active'&&run.definitionSnapshot?.patrolPost?.systemId===world.systemId);
  if(!run)return null;
  const [x,y,z]=run.definitionSnapshot.patrolPost.position;
  return {x,y,z};
}
