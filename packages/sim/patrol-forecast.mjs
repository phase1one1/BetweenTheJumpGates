import {systemStance} from './npc-engagement.mjs';
import {activeBelligerents} from './faction-war.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';
import {systemNames} from './galaxy-sortie.mjs';

// Public systems only. The occupation changes the navy, not the native population.
// Resolve once per forecast so a just-changed year or surrender also reaches the
// course planner before the next region tick stamps every world's war state.
export function patrolForecast(region,account){
  const graph=region.missionGraph,out={};
  const belligerents=activeBelligerents(graph?.year??2258,graph?.flags,region.get('epsilon')?.shadowWar);
  for(const id of Object.keys(systemNames)){
    const world=region.get(id);
    if(!world)continue;
    const {authorityFaction,occupation}=resolveSystemAuthority(id,{belligerents});
    const context=world.belligerents===belligerents?world:
      {systemId:id,belligerents,borderRank:world.borderRank,storyClash:world.storyClash};
    const row=systemStance(context,authorityFaction,account);
    if(row.stance!=='neutral'||row.reason||occupation)out[id]={...row,...(occupation&&{occupier:authorityFaction})};
  }
  return out;
}
