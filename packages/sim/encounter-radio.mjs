import {systemNames} from './galaxy-sortie.mjs';
import {stableHash} from './departure-catch.mjs';
import {storyFor} from './encounter-stories.mjs';

function transmission(event){
  const pairs=storyFor(event.theme?.id)?.radio;
  if(pairs?.length)return pairs[(stableHash(event.id)>>>12)%pairs.length];
}

export function rescueOpening(world,event){
  const opening=transmission(event)?.[0];
  if(!opening)return;
  const system=event.systemId??world.systemId;
  const place=Object.hasOwn(systemNames,system)?systemNames[system]:undefined;
  const relay=event.relay?event.relay+' relaying. ':'';
  return relay+(place?place+' traffic. ':'')+opening;
}

export const rescueThanks=event=>transmission(event)?.[1];
