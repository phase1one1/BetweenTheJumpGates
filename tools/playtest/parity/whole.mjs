// Was a logged fight a whole one? The log closes a fight after ten quiet seconds, so one battle can be several lines, and the later ones begin
// with ships that are already shot up, which the log does not say. Others may have shot at them too. Such a fight cannot be put on again.
import {createRegion} from '../../../packages/sim/regional.mjs';
import {applyMissionEffect,findMissionEntities} from '../../../packages/sim/mission-scenarios.mjs';

const known=new Map();
/** Hull, armor and shield of a fresh enemy, as the game makes it. */
export function toughness({hull,tier,faction}){
  const key=[hull,tier,faction].join();if(known.has(key))return known.get(key);
  const region=createRegion(),run={id:'whole',stage:'active',title:'',members:[],groups:{},receipts:[]};region.get('epsilon').traffic=[];
  applyMissionEffect(region,{},run,{type:'spawn',group:'one',systemId:'epsilon',position:[0,0,9000],hostile:true,ships:[{hullId:hull,...(tier&&{tier}),...(faction&&{faction})}]},'one');
  const ship=findMissionEntities(region,run,'one')[0],sum=ship?ship.hull+(ship.armor??0)+(ship.shield??0):NaN;known.set(key,sum);return sum;
}
/** Kills that took less than this share of what the ships can take were not all this person's work. Shields came to some hulls later: about a tenth. */
export const OWN=.8;
export function brokenOff(row,all){
  const dealt=Object.values(row.weapons).reduce((sum,gun)=>sum+gun.damage,0),needed=row.enemies.reduce((sum,enemy)=>sum+(enemy.killed?enemy.killed*toughness(enemy):0),0);
  if(needed&&dealt<needed*OWN)return 'its enemies were shot up already, or by others too';
  const from=Date.parse(row.time)/1000-row.seconds-10; // a fight closes ten seconds after its last shot
  const before=all.some(other=>other!==row&&other.ship===row.ship&&Date.parse(other.time)/1000<=from+12&&Date.parse(other.time)/1000>from-90&&other.enemies.some(enemy=>enemy.killed<enemy.count&&row.enemies.some(one=>one.hull===enemy.hull)));
  return before?'it goes on from the fight before it':null;
}
