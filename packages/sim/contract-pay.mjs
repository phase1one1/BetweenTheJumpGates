// The one pay rule for generated contracts (owner 2026-12-19): a job pays for the minutes it takes, times how dangerous the work and the
// area are. Combat work is then scaled by the pilot's level (combat-rank-scaling.mjs), which is 1 at level 0.
import {shipSpeedScale} from './ship-speed.mjs';
import {PAY_EXPONENT} from './ship-threat.mjs';

export const CREDITS_PER_MINUTE=38;
/** Minutes allowed for each part of a job, besides flying. */
export const allowance={start:.75,jump:.75,fight:2,dock:.5,look:.75,mineUnit:.35};
const CRUISE=200*shipSpeedScale*60;// metres a working pilot covers in a minute
/** What the work itself is worth against plain flying. A favour is the rare good payer, a strike is a fight against a navy, an operation is three fights that have to be won in a row. */
const premium={intercept:1,strike:1.4,convoy:1,recovery:1.4,delivery:1,observation:1.2,supply:1,favour:3.2,operation:1.25,defence:1.1};
/** Combat pay never falls below what the board paid before the time rule: [flat, per gate jump]. */
const combatFloor={intercept:[110,20],strike:[150,25],convoy:[90,30],recovery:[165,0],favour:[330,0],operation:[420,20],defence:[120,20]};
/** What one saved freighter adds at level 0 (it is scaled like the pay). */
export const SURVIVOR_CREDITS=30;
/** What one building that still stands adds at the end of a defence. */
export const BUILDING_CREDITS=40;

/** Fleet battles: the least a real contribution pays, and the most one battle pays. */
export const BATTLE_PAY_MIN=40,BATTLE_PAY_MAX=330;

/** Minutes a job takes. `metres` is flown at cruising speed, `escortMetres` at `escortPace` (m/s), `waitSeconds` is stood still; the rest are counts. */
export function expectedMinutes({metres=0,escortMetres=0,escortPace=1,waitSeconds=0,jumps=0,fights=0,docks=0,looks=0,mined=0}){
  const minutes=allowance.start+metres/CRUISE+escortMetres/(escortPace*60)+waitSeconds/60+jumps*allowance.jump+fights*allowance.fight
    +docks*allowance.dock+looks*allowance.look+mined*allowance.mineUnit;
  return Math.round(minutes*10)/10;
}
const round5=value=>Math.round(value/5)*5;
/** Danger of the area: the war level and piracy averaged over the systems the job touches. */
const danger=({war=0,piracy=0})=>1+.3*war+.02*piracy;
/** What a pilot who helped in a fleet battle is paid: an intercept's price for one fight, scaled by the share of the threat they beat.
 *  `beaten` counts that threat in standard light raiders, the unit intercept pay is measured in. */
export function battlePay({beaten=0,war=0}={}){
  const fight=contractPay('intercept',{minutes:expectedMinutes({fights:1}),war});
  return Math.min(BATTLE_PAY_MAX,Math.max(BATTLE_PAY_MIN,round5(fight*(beaten<1?Math.max(0,beaten):Math.pow(beaten,PAY_EXPONENT)))));
}
/** Credits at level 0. `goods` ({cost, dearest}) is what a supply order costs its pilot; `base` is a price set elsewhere (emergency relief). */
export function contractPay(template,{minutes=0,jumps=0,war=0,piracy=0,frontier=false,goods,base}={}){
  const bonus=frontier?15:0,area=danger({war,piracy});
  if(base!==undefined)return round5(base*area)+bonus;
  const time=minutes*CREDITS_PER_MINUTE*premium[template],[flat,perJump]=combatFloor[template]??[0,0];
  if(!goods)return round5(Math.max(time,flat+perJump*jumps)*area)+bonus;
  // Supply: the goods at the nearest seller plus the time. Whichever seller in reach the pilot picks, at least a third of the time is still paid.
  return Math.ceil(Math.max(goods.cost+time*area,goods.dearest+time/3)/5)*5+bonus;
}
