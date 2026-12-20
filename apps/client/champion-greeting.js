import {prizeChampions} from '../../packages/sim/prize-champions.mjs';
import {trafficSeed} from '../../packages/sim/npc-pilots.mjs';

const lines={
  pirate:[
    'Like the scorch marks? Last captain who tried me paid for the paint.',
    'Drop the cargo and keep your ship. Ask around. I’m good for it.',
    'Nice flying. Shame about the ship.',
  ],
  smuggler:[
    'If Customs asks, I went through the gate an hour ago.',
    'Those seals passed inspection once. Why spoil a perfect record?',
    'Escort? No thanks. My cargo’s shy.',
  ],
  civilian:[
    'Traffic gave me this slot and I mean to use every second of it.',
    'Thirty crossings on this run. I know which tug’s on shift by its wake.',
    'Folks at both ends are waiting on this load. Fly safe, pilot.',
  ],
};

export function championGreeting(ship){
  if(ship.disabled || ship.destroyed || ship.withdrawal || ship.hull===0)return;
  const named=prizeChampions[ship.championKey];
  if(named && ship.hp>0 && ship.boardingState==='active')return named;
  if(ship.captainTier!=='champion' || !ship.captain || ship.captain==='Unknown' || ship.phase==='departing')return;
  const options=lines[ship.legalRole];
  if(options)return {captain:ship.captain,hail:options[trafficSeed(ship.id)%options.length]};
}

// Only the displayed captain is acknowledged; other arrivals remain eligible
// when higher-priority radio traffic and the current greeting have cleared.
export function nextChampionGreeting(groups,heard){
  for(const contacts of groups)for(const ship of contacts??[]){
    if(heard.has(ship.id))continue;
    const greeting=championGreeting(ship);
    if(greeting)return {ship,greeting};
  }
}
