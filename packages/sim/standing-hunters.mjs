// Who comes after a pilot whose standing with a faction is low, how often, and what they say (spec 17.12 "Standing hunts").
// Rules and words only: bounty-hunters.mjs launches, flies and recalls the ships, the same as every other hunter.
import {fleetFits,npcShipCount,shipBudgetFor} from './faction-fleet.mjs';
import {hullFor} from './route-battle-fleet.mjs';
import {factionNames} from './fleet-roster.mjs';
import {standingOf} from './faction-standing.mjs';
import {liveMissionTraffic} from './encounter-locations.mjs';
import {isGeneratedMission} from './pull.mjs';
import {worldGraph} from './consequences.mjs';
import {worldRegions} from './world-region.mjs';
import {safeSpace} from './space-law.mjs';

export const standingHuntSeconds=100;
export const huntSettleSeconds=90;   // flying time after a launch, an arrival, a call or a fight before a hunt can start
export const huntReach=15000;        // m: a hunt starts only this close to a gate or a port, so even the slowest ship can get there
export const huntRollSeconds=30;     // open-space seconds between two rolls once the gap is over
const minute=60;
// Weakest first. `gap` is flying time from the end of one hunt to the first roll for the next, `chance` is per roll.
export const huntBands=Object.freeze([
  {id:'pair',atMost:-10,price:100,gap:25*minute,chance:.05,crews:['standard','standard']},
  {id:'flight',atMost:-30,price:175,gap:20*minute,chance:.06,crews:['veteran','standard','standard']},
  {id:'cruiser',atMost:-60,price:400,gap:15*minute,chance:.07,warships:['cruiser'],fighters:3},
  {id:'fleet',atMost:-90,price:0,gap:15*minute,chance:.1,warships:['capital','cruiser'],fighters:4},
].map(Object.freeze));
export const longestHuntGap=Math.max(...huntBands.map(band=>band.gap));
export const huntBand=value=>huntBands.findLast(band=>value<=band.atMost)??null;

// The Rangers send nobody: they do not hunt people over a grudge.
// `hull` leads the hired pair or flight and escorts the warships; `wing` flies beside a hired leader (default `hull`); `warship` replaces the navy table for a sender without a navy.
const senders={
  earth:{hull:'starfury',hired:'EarthForce contractor'},
  narn:{hull:'frazi',wing:'salt-jackal',hired:'Narn hunter'},
  centauri:{hull:'sentri',hired:'House captain'},
  minbari:{hull:'nial',hired:'Minbari warrior'},
  drazi:{hull:'salt-jackal',hired:'Drazi hire'},
  civilian:{hull:'starfury',hired:'Bounty pilot',warship:'artemis',fleet:'Shippers’ hired'},
};
export const huntSenders=Object.freeze(Object.keys(senders));

// {p} is the pilot and {n} the price. Voices: docs/canon/voice-library.md, "Factions". At most 300 characters (the comms log's limit).
const hails={
  earth:{
    hired:'{p}, EarthForce hired us to stop you. {n} credits and we turn around. Or get to a gate or a port. We can’t touch you there. If you want this to end, fly relief work for Babylon 5.',
    cruiser:'{p}, this is an EarthForce cruiser. You’re listed as an enemy of the Earth Alliance. Pay a {n} credit penalty and we’ll stand down, or get to a gate or a port. Relief work for Babylon 5 gets you off the list.',
    fleet:'{p}, this is an EarthForce battle group. Our orders are to destroy your ship, and you can’t pay us to leave. Get to a gate or a port. Our warships stay out of Babylon 5, and relief work there is your way back.'},
  narn:{
    hired:'{p}. Narn families paid us to find you. We do not forget what you did to our people. Pay {n} credits and we go home. Or reach a gate or a port, if you can. Fly relief work for Babylon 5 and the debt gets smaller.',
    cruiser:'{p}. This is a Narn warship. You made yourself our enemy. Pay {n} credits for the harm you did, or try to reach a gate or a port. We will count relief work for Babylon 5 in your favor.',
    fleet:'{p}. A Narn fleet has come for you. We do not want your money. Run for a gate or a port. We will not follow you to Babylon 5. Do relief work there, or we will come again.'},
  centauri:{
    hired:'My dear {p}, a noble house you have offended has asked me to end your career. I regret it deeply. {n} credits would satisfy its honor. So would a gate or a port, if you reach one. Relief work for Babylon 5 mends such quarrels.',
    cruiser:'{p}, you have the honor of addressing a warship of the Centauri Republic. You have wronged us too often. Kindly pay a fine of {n} credits, or find a gate or a port quickly. Relief work for Babylon 5 may yet improve your name.',
    fleet:'{p}, the Republic has sent a fleet, which is more than you deserve. We will accept no payment. A gate or a port would shelter you. We shall not trouble you at Babylon 5, where relief work might still save your name.'},
  minbari:{
    hired:'{p}. You have wronged our people, and my clan has sent me to answer it. Give {n} credits to those you harmed and honor is met. If you reach a gate or a port, I will not follow. Relief work for Babylon 5 would restore your name.',
    cruiser:'{p}. This is a warship of the Minbari Federation. You have been named an enemy of our people. Give {n} credits to those you harmed, or reach a gate or a port, and we will withdraw. Relief work for Babylon 5 would restore your name.',
    fleet:'{p}. This fleet was sent because of you. No payment can answer for what you have done. A gate or a port will shelter you. We will not come to Babylon 5. Relief work there would begin to restore your name.'},
  drazi:{
    hired:'You are {p}. Drazi paid us to stop you. Pay {n} credits, we stop. Reach gate or port, we stop. Do relief work for Babylon 5, Drazi stop paying.',
    cruiser:'{p}. This is Drazi warship. You are enemy of Drazi. Pay {n} credits and we go home. Or reach gate or port. Relief work for Babylon 5 makes Drazi less angry.',
    fleet:'{p}. Drazi sent a fleet. There is no price. Reach gate or port, or fight all of us. Drazi fleet does not go to Babylon 5. Do relief work there.'},
  civilian:{
    hired:'{p}, the shippers and the dock union put a bounty on you. You cost their people work. {n} credits and we drop it. Get to a gate or a port and we drop it too. Relief work for Babylon 5 would put you right with them.',
    cruiser:'{p}, the shippers and the dock union hired this cruiser to stop you. Crews won’t fly while you’re out here. Pay {n} credits, or get to a gate or a port. Relief work for Babylon 5 would put you right with them.',
    fleet:'{p}, the shippers and the dock union pooled their money for these warships, and you can’t outbid them. Get to a gate or a port. We won’t come to Babylon 5, and relief work there is your way back.'},
};
export function huntHail(faction,band,name){
  const text=hails[faction][band.warships?band.id:'hired'];
  return text.replace('{p}',name).replace('{n}',band.price);
}
// The ways out that cost nothing. A hunter that is hailed always gives them.
export const huntEscapes='We turn back when you reach a gate or a port, or if you stay alive for 100 seconds.';

// The mission result that last lowered this standing, when the pilot's own history still holds it.
export function huntCause(account,faction){
  const row=(Array.isArray(account.missionResults)?account.missionResults:[])
    .findLast(result=>result?.title&&result.reputation?.some?.(change=>change?.faction===faction&&change.amount<0));
  return row?' Last cause on record: '+row.title+'.':'';
}

// [{hullId,tier,name,warship}] for the whole group, leader first.
export function huntRoster(world,faction,band,random){
  const sender=senders[faction];
  const fighter=(tier,hullId,owner)=>({hullId,tier,name:owner+' · '+fleetFits[hullId].name});
  if(!band.warships)return band.crews.map((tier,i)=>fighter(tier,i===0?sender.hull:sender.wing??sender.hull,sender.hired));
  const fleet=sender.fleet??factionNames[faction];
  return [...band.warships.map((role,i)=>{
    const hullId=sender.warship??hullFor(faction,role,random,world.campaignYear);
    return {hullId,tier:i===0?'veteran':'standard',warship:true,name:fleet+' '+fleetFits[hullId].name};
  }),...Array.from({length:band.fighters},()=>fighter('standard',sender.hull,fleet+' escort'))];
}
export const huntSize=band=>band.crews?.length??band.warships.length+band.fighters;
export const huntFits=(world,band)=>npcShipCount(world,{includeIncoming:true})+huntSize(band)<=shipBudgetFor(world.systemId,world.warLevel);

const keyOf=pilot=>pilot.legalId||pilot.id;
// The opening missions are behind a pilot who has finished one, and behind everyone once the first campaign year is over.
const pastOpening=(world,pilot)=>world.campaignYear>2258||!!pilot.account.missionReceipts?.some(receipt=>receipt?.outcome==='success');
// Story participants are left alone throughout their active story run. This also protects required berths and scripted scenes
// before their approach begins. A hunt under way ends as soon as this is false.
export function standingHuntAllowed(world,pilot,faction){
  const account=pilot.account;
  if(world.systemId==='epsilon'||worldRegions.get(world)?.trainingReplay||pilot.disabled||pilot.destroyed||pilot.hyper||safeSpace(world,pilot)||
    account.missionSide?.faction===faction||account.contractSide?.faction===faction)return false;
  return !worldGraph(world)?.runs?.some(run=>run.stage==='active'&&run.definitionSnapshot&&!isGeneratedMission(run.definitionSnapshot)&&run.members?.some(m=>m.id===keyOf(pilot)));
}
export const standingHuntContinues=(world,pilot,faction)=>huntSenders.includes(faction)&&!!huntBand(standingOf(pilot.account,faction))&&
  standingHuntAllowed(world,pilot,faction);
/** The faction that would send a hunt now: the lowest standing among those that may. */
export function huntSender(world,pilot){
  let sender=null,lowest=0;
  for(const faction of huntSenders){
    const value=standingOf(pilot.account,faction);
    if(value<lowest&&standingHuntContinues(world,pilot,faction)){lowest=value;sender=faction;}
  }
  return sender;
}

const living=ship=>!ship.destroyed&&!ship.disabled&&!ship.withdrawal;
const ships=world=>[world.traffic,world.ambientTraffic,world.raiders,world.targets,...(world.fleetWaves??[]).map(wave=>wave.members)];
// Anything else that already asks for this pilot's attention: a call, a battle, mission ships, an attacker or a boarding.
function occupied(world,pilot){
  if(world.frontierEncounter||world.storyClash||world.customsBusySeconds>0||['live','abstract'].includes(world.clash?.phase)||liveMissionTraffic(world))return true;
  return ships(world).some(list=>list?.some(ship=>ship.aggressor===pilot.id&&living(ship)||
    ship.boardingState==='boarding'&&ship.boardingPilotId===pilot.id));
}
// A navy that hunts from −60 also attacks on sight. Its warships wait until none of its patrols is close enough to join in.
const patrolNear=(world,pilot,faction)=>ships(world).some(list=>list?.some(ship=>(ship.fleetFaction??ship.faction)===faction&&living(ship)&&
  ['patrol','escort'].includes(ship.kind)&&Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<5000));

// Seconds since the last launch, arrival, call or fight, and open-space seconds towards the next roll. Not saved: a restart
// only starts the short settling time again. The gap itself is saved (account.bountyChecks.standing).
const watches=new WeakMap();
const nearRefuge=(world,pilot)=>world.sites.some(site=>(site.kind==='gate'||site.kind==='port')&&
  Math.hypot(site.x-pilot.x,site.y-pilot.y,site.z-pilot.z)<=huntReach);
const watchOf=(world,pilot)=>{
  let watch=watches.get(pilot);
  if(watch?.world!==world)watches.set(pilot,watch={world,settled:0,exposed:0});
  return watch;
};
const storedGap=account=>{const left=account.bountyChecks?.standing;return Number.isFinite(left)&&left>0?left:0;};

/** Count one pilot's flying time. `hunted` while a standing hunt is after this pilot: the whole gap starts again when it ends. */
export function tickHuntClock(world,pilot,dt,hunted){
  const account=pilot.account,watch=watchOf(world,pilot);
  if(pilot.docked||pilot.jump||pilot.trainingRecoverySeconds>0){watch.settled=0;return;}
  const band=huntBand(Math.min(0,...huntSenders.map(faction=>standingOf(account,faction)))),left=storedGap(account);
  // A pilot who falls into a lower band waits no longer than that band's own gap.
  const next=hunted?band?.gap??left:Math.max(0,Math.min(left,band?.gap??left)-dt);
  if(next!==left||hunted)(account.bountyChecks??={}).standing=next;
  watch.settled=hunted||occupied(world,pilot)?0:watch.settled+dt;
}
/** {faction,band} when a hunt should start for this pilot now, else null. Rolls at most once per `huntRollSeconds` in open space. */
export function dueHunt(world,pilot,dt,random){
  const watch=watchOf(world,pilot);
  if(storedGap(pilot.account)>0||watch.settled<huntSettleSeconds||!pastOpening(world,pilot)||!nearRefuge(world,pilot))return null;
  const faction=huntSender(world,pilot);
  if(!faction)return null;
  const band=huntBand(standingOf(pilot.account,faction));
  watch.exposed=Math.min(huntRollSeconds,watch.exposed+dt);
  // Wait for room, never send part of a group. The roll keeps until there is some.
  if(watch.exposed<huntRollSeconds||!huntFits(world,band)||band.warships&&patrolNear(world,pilot,faction))return null;
  watch.exposed=0;
  return random()<band.chance?{faction,band}:null;
}
