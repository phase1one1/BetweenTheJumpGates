import {allSystemNames} from './galaxy-sortie.mjs';
import {storyFor,isSensitive} from './encounter-stories.mjs';
import {seasonSupply} from './encounter-seasons.mjs';
import {civilianIncident} from './civilian-incidents.mjs';

function location(world){
  const name=allSystemNames[world?.systemId];
  return name?' near '+name:'';
}

function shipName(event){
  const name=event?.rescue?.shipName;
  if(typeof name==='string'&&name&&name!==event.freighterId&&name!==event.id)return name.slice(0,48);
}

export function rescueDispatch(world,event,pilot,delivery){
  const story=storyFor(event?.theme?.id);
  const [headline,body]=(delivery?story?.delivery:undefined)??story?.safe??
    ['Freighter brought clear','A civilian freighter reached safety after calling for help.'];
  const patrol=delivery?'':' Patrol coverage has increased.';
  if(isSensitive(event?.theme?.id))return {headline,body:body+patrol};
  const name=String(pilot?.name||'An independent pilot').slice(0,32);
  const ship=shipName(event)??'the ship';
  return {headline,body:body+' '+name+' assisted '+ship+location(world)+'.'+patrol};
}

export function lossDispatch(world,event){
  const civilian=civilianIncident(event.theme);
  if(civilian)return {headline:civilian.title+' contact lost',body:'Traffic Control closed the contact after losing the transmission.'};
  const story=storyFor(event?.theme?.id);
  const [headline,body]=story?.loss??['Freighter lost',''];
  const patrol=seasonSupply(event.theme)?'':' Patrol coverage has fallen.';
  if(isSensitive(event?.theme?.id))return {headline,body:body+patrol};
  const ship=shipName(event)??'A civilian freighter';
  return {headline,body:ship+' was lost'+location(world)+'.'+(body?' '+body:'')+patrol};
}
