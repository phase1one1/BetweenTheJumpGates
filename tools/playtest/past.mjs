// Pilots with a past. A character answers every question its own way; the campaign run carries its account, ship, standing and choices from
// mission to mission in a real save. The missions before the one that is flown can be walked instead: the same offers, answers, effects and
// receipts through the real mission orders, without the flying. No flag is ever set by hand.
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addFittedPilot,loadoutName} from '../../packages/sim/benchmark-loadouts.mjs';
import {place,prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {walkMission} from '../../packages/sim/mission-walk.mjs';
import {missionSystemView} from '../../packages/sim/mission-system.mjs';
import {apartLibrary} from '../../packages/sim/apart-flight.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {createWorld} from '../../packages/sim/flight.mjs';
import {combatSystems} from '../../packages/sim/loadout-swap.mjs';
import {describeLoadout,resolvePilotLoadout} from '../../packages/sim/flight-content.mjs';
import {chapterOf,shipFor} from './mission-start.mjs';

/** `pull`: the mark of the answers it gives. `sides`: whether it takes work beside the story. `breaks`: whether it goes back on a compact.
 * `late`: the ship it flies from chapter 4 on, when that is not the chapter's own. */
export const CHARACTERS={
  order:{says:'serves order: always ◇, and signs with Kosh',pull:()=>'order',sides:true},
  ambition:{says:'serves ambition: always ◆, and signs with the Shadows',pull:()=>'ambition',sides:true},
  // Turns with the mission, not with the question, so that one mission still reads as one person.
  mixed:{says:'mixed: ◇ in one mission, ◆ in the next, and only the story, no side work',pull:id=>storyIds.indexOf(id)%2?'ambition':'order',sides:false,breaks:true},
};
const storyIds=missionDefinitions.map(row=>row.id);
/** The answer this character gives: the first with its mark, otherwise the first. */
export const answerOf=(character,definition,choices)=>choices.find(choice=>choice.pull===CHARACTERS[character].pull(definition.id))??null;
/** The labels a player of the screen looks for, for every scene of the mission. */
export const preferOf=(character,definition)=>Object.values(definition.nodes).map(node=>answerOf(character,definition,node.choices??[])?.label).filter(Boolean);

const pilotOf=(region,id)=>locate(region,id).pilots.get(id);
/** Every story, side and compact mission the game offers this pilot now or names as closed: [{id,eligible,why}]. */
export const offersFor=(region,id)=>missionSystemView(region,pilotOf(region,id),missionDefinitions).offers.map(row=>({id:row.id,eligible:row.eligible,why:row.eligible?'':row.blockedReason}));
/** Whether this pilot can start the mission now: from its offer, or from the Journal when it stands apart from the campaign. */
export const opened=(region,id,wanted)=>offersFor(region,id).some(row=>row.id===wanted&&row.eligible)||apartLibrary(region,pilotOf(region,id),missionDefinitions).some(row=>row.missionId===wanted);
// “Buy 4 units of Medical supplies (about 180 cr …)”: a person who cannot pay for the errand leaves it for later.
const costs=definition=>Math.max(0,...[...JSON.stringify(definition.brief??'').matchAll(/about ([\d,]+) cr/g)].map(row=>+row[1].replace(',','')));
/** The gossip cases that somebody must have solved to be offered this mission: [{id, is}]. The test pilots solve none. */
export function casesOf(definition){
  const walk=test=>!test||test.not?[]:test.all?test.all.flatMap(walk):test.any?walk(test.any[0]):test.case?[test.case]:[];
  return walk(definition.requirements?.when);
}
export const sayCase=row=>`the gossip case “${row.id}” is ${row.is} beforehand, not played`;
/** Whether this pilot can start the mission once its cases are solved. Then they are, set as the game's own tests set them; otherwise nothing changes. */
function openedByCase(region,id,definition){
  const cases=casesOf(definition),{account}=pilotOf(region,id);if(!cases.length)return false;
  const before=structuredClone(account.word),{year}=region.missionGraph;prepare(region,{requirements:{when:{all:cases.map(row=>({case:row}))}}},pilotOf(region,id));region.missionGraph.year=year;
  if(opened(region,id,definition.id))return true;
  if(before===undefined)delete account.word;else account.word=before;return false;
}
/** What this character does next: the story's first mission, then side work before story work, because the story closes it. Null when the
 * game has nothing more for it. */
export function nextMission(region,id,character,skip=new Set()){
  const {sides,breaks}=CHARACTERS[character],byId=new Map(missionDefinitions.map(row=>[row.id,row]));
  const {credits}=pilotOf(region,id).account,begun=region.missionGraph.resolved.length>0;
  const open=offersFor(region,id).filter(row=>row.eligible&&!skip.has(row.id)).map(row=>byId.get(row.id)).filter(row=>row&&(row.kind==='campaign'||(row.kind==='compact'?breaks||!/-break$/.test(row.id):sides)));
  return begun&&open.find(row=>row.kind!=='campaign'&&costs(row)<=credits)||(open.find(row=>row.kind==='campaign')??open[0]??null);
}
/** Walks one mission as this character. Returns how it ended, and whose compact it holds after it. */
export function walk(region,id,character,definition,{pick=(row,node,choices)=>answerOf(character,row,choices),onStep,lose}={}){
  const pilot=pilotOf(region,id),credits=pilot.account.credits,done=walkMission(region,pilot,definition,{pick,onStep,lose});
  if(done.error)throw Error(`${definition.id} cannot be walked as ${character}: ${done.error}`);
  const run=done.run();let node=run.definitionSnapshot.start;const answers=[];for(const row of run.history){if(row.node)node=row.node;if(row.choice)answers.push(node+'/'+row.choice);}
  return {mission:definition.id,how:'walked',status:run.stage,answers,credits:pilotOf(region,id).account.credits-credits,compact:pilotOf(region,id).account.patrons?.compact??null};
}
/** The history of this character up to a mission (not included), or as far as the game lets it go. Throws when that mission never comes. */
export function walkTo(region,id,character,wanted){
  const story=[],subject=missionDefinitions.find(row=>row.id===wanted);
  for(let i=0;i<80;i++){
    const next=nextMission(region,id,character,new Set(story.map(row=>row.mission))),open=wanted&&(opened(region,id,wanted)||openedByCase(region,id,subject));
    // It first does what this character would do before: side work, a compact, the earlier story.
    if(open&&(!next||next.id===wanted||next.kind==='campaign'))return story;
    if(!next)break;
    // Offered only while the next mission is under way (it needs something that mission does, and closes when it ends): stop there, with that mission open.
    const during=wanted&&JSON.stringify(subject.requirements?.when??{}).includes(`{"not":{"resolved":"${next.id}"}}`),reached=Symbol();
    try{story.push(walk(region,id,character,next,during?{onStep:()=>{if(opened(region,id,wanted))throw reached;}}:undefined));}
    catch(error){if(error!==reached)throw error;story.push({mission:next.id,how:'walked',status:'active'});return story;}
  }
  if(wanted)throw Object.assign(Error(`${character} is never offered ${wanted}: ${offersFor(region,id).find(row=>row.id===wanted)?.why??'not listed after '+(story.at(-1)?.mission??'the start')}`),{story});
  return story;
}

/** The compact that a character holds at the end of a history of `walkTo`, as the tests of a mission write it: [{compact:'vorlon'}], or nothing. */
export const compactOf=story=>{const side=story.findLast(row=>row.compact!==undefined)?.compact;return side?[{compact:side}]:[];};

/** Berths the pilot at the mission's contact in the ship of the chapter, whole and loaded. Buying ships and flying between two jobs are not
 * played: this is the one thing done for the pilot, and the page says so. */
export function berth(region,id,definition){
  const pilot=pilotOf(region,id),account=pilot.account,{loadout,rank}=shipFor(definition),before=pilot.loadoutId;
  if(loadout!==before){
    // The same fit, built by the real yard orders for a pilot of the same rank, then handed over with its shipyard record.
    const yard=createWorld('epsilon'),builder='yard-'+chapterOf(definition);addFittedPilot(yard,builder,'Yard',loadout,rank?{combat:rank}:undefined);
    const {id:_,name,account:theirs,legalId,x,y,z,...ship}=yard.pilots.get(builder);
    // The old ship leaves with what is bolted to it; the new one brings its own pieces.
    const bolted=row=>JSON.stringify([row.activeRetrofit,row.hardwareMounts,row.installedItemId]),old=bolted(account),fresh=bolted(theirs);
    account.items=[...(account.items??[]).filter(item=>!old.includes(`"${item.id}"`)),...structuredClone((theirs.items??[]).filter(item=>fresh.includes(`"${item.id}"`)))];
    Object.assign(pilot,ship);
    for(const key of ['activeRetrofit','hardwareMounts','installedItemId'])if(theirs[key]===undefined)delete account[key];else account[key]=structuredClone(theirs[key]);
    if(theirs.training)account.training=structuredClone(theirs.training);
    account.activeShipId=(account.activeShipId??'ship-'+(pilot.legalId||id))+'-chapter-'+chapterOf(definition);account.activeShipGeneration=(account.activeShipGeneration??0)+1;
    if(account.activeRetrofit)account.activeRetrofit.shipId=account.activeShipId;
    if(!resolvePilotLoadout(pilot))throw Error('The ship for '+definition.id+' does not hold together: '+loadout);
  }else Object.assign(pilot,combatSystems(describeLoadout(pilot.loadoutId,account.training?.ranks),account));
  const {systemId,portId}=definition.offer??definition.contact;place(region,pilot,systemId,{portId});
  return {systemId,portId,year:region.missionGraph.year,resolved:[...region.missionGraph.resolved],credits:account.credits,ship:loadoutName(loadout),...(loadout!==before&&{newShip:true}),
    compact:account.patrons?.compact??null,pull:{...account.pull}};
}
