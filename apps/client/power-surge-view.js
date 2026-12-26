import {POWER_SURGE} from '../../packages/sim/power-surge.mjs';

const names={engines:'Engine',defenses:'Shield',weapons:'Weapon'};
/** What the reactor block says: the channel surging and its seconds, the wait, or that a surge is ready. */
export function powerSurgeText(pilot){
  const surge=pilot?.powerSurge;
  if(!(surge?.cooldown>0))return {state:'ready',text:'Surge ready'};
  if(surge.remaining>0)return {state:'active',channel:surge.channel,text:names[surge.channel]+' surge +'+Math.round(POWER_SURGE.bonus*100)+'% · '+Math.ceil(surge.remaining)+' s'};
  return {state:'wait',text:'Surge in '+Math.ceil(surge.cooldown)+' s'};
}
/** One line under the reactor bars, and a lit bar on the channel that is surging. */
export function createPowerSurgeView(parent,gauges){
  const line=document.createElement('div');line.className='power-surge';
  line.title='Turn the reactor toward engines, shields or weapons for a short surge there.';
  parent.append(line);
  return {update(pilot){
    const view=powerSurgeText(pilot);
    if(line.textContent!==view.text)line.textContent=view.text;
    if(line.dataset.state!==view.state)line.dataset.state=view.state;
    for(const {key,row} of gauges)if(names[key])row.toggleAttribute('data-surge',view.state==='active'&&view.channel===key);
  }};
}
