import {prizeChampions} from '../../packages/sim/prize-champions.mjs';
import {trafficSeed} from '../../packages/sim/npc-pilots.mjs';
import {flyingFor,hostileSide} from './champion-contact.mjs';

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
  freighter:[
    'Traffic gave me this slot and I mean to use every second of it.',
    'Thirty crossings on this run. I know which tug’s on shift by its wake.',
    'Folks at both ends are waiting on this load. Fly safe, pilot.',
  ],
  civilian:[
    'Traffic gave me this slot and I mean to use every second of it.',
    'You’re on my scope, pilot. Pass on whichever side you like.',
  ],
};
// The captain of a warship speaks for a navy, whether it is at peace with the pilot or not.
const navies={
  earth:['EarthForce warship on patrol. State your business, or hold your course.','This lane is under EarthForce watch, pilot. Keep your distance.'],
  narn:['You are looking at a warship of the Narn Regime. Look for as long as you like. Then move on.','We have fought better pilots than you today. Pass, and be grateful.'],
  centauri:['You address a captain of the Centauri Republic. Do try to sound impressed.','An Imperial warship has the lane, my friend. The lane is quite happy about it.'],
  minbari:['You approach a ship of the Minbari. Approach with respect.','We have seen you, pilot. We saw you some time ago.'],
  drazi:['Drazi ship. Drazi lane. You pass quickly.','Big guns. Good crew. You want trouble, go find it somewhere else.'],
  ranger:['A Ranger ship, pilot. We are not here for you. We hope that stays true.'],
};
navies.rangers=navies.ranger;
// Who is speaking decides what they say: a navy, a thief, a freighter with a load aboard, or anybody else with a registration. A power that has
// no lines here (the Shadows, the Vorlons) says nothing.
function linesFor(ship){
  if(ship.navyShip||hostileSide(ship))return navies[ship.fleetFaction??ship.faction];
  return ship.legalRole==='civilian'&&ship.kind==='freighter'?lines.freighter:lines[ship.legalRole];
}

export function championGreeting(ship){
  if(ship.disabled || ship.destroyed || ship.withdrawal || ship.hull===0)return;
  const named=prizeChampions[ship.championKey];
  if(named && ship.hp>0 && ship.boardingState==='active')return ship.captain&&ship.captain!==named.captain?{...named,captain:ship.captain}:named;// a stored ship keeps its captain's name
  if(ship.captainTier!=='champion' || !ship.captain || ship.captain==='Unknown' || ship.phase==='departing')return;
  const options=linesFor(ship);
  if(options)return {captain:ship.captain,hail:options[trafficSeed(ship.id)%options.length]};
}

// Only the displayed captain is acknowledged; other arrivals remain eligible
// when higher-priority radio traffic and the current greeting have cleared.
// A captain of the navy whose mission this pilot flies keeps the lines for strangers to themselves.
export function nextChampionGreeting(groups,heard,account){
  for(const contacts of groups)for(const ship of contacts??[]){
    if(heard.has(ship.id)||flyingFor(account,ship))continue;
    const greeting=championGreeting(ship);
    if(greeting)return {ship,greeting};
  }
}
