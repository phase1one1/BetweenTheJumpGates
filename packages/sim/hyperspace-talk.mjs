import company from '../../content/systems/hyperspace-company.json' with {type:'json'};
import voices from '../../content/systems/hyperspace-voices.json' with {type:'json'};
import {worldGraph} from './consequences.mjs';
import {clearRadio,readSeconds} from './hail-turns.mjs';
import {missionPilotKey} from './pilot-key.mjs';
import {unit} from './hyperspace-lane.mjs';
import {simNow} from './sim-random.mjs';

// What a pilot hears on a lane (content/systems/hyperspace-voices.json): the conversation that belongs to the mission step they fly for, or, on
// a free trip, other people's radio; and single lines from ships met on the way. The lines wait on the member (`member.radio`) and reach the
// client as ordinary hails (mission-hails.mjs), so they take turns in the hail box and stay in the comms log. A conversation stops while there is
// a fight or a warning and goes on afterwards. Nothing here is saved.
export const talkRules=company.talk;
const maxRadio=6,maxHeard=60;
const heardBy=new WeakMap();// pilot -> ids of the talks heard this session, so two trips in a row do not sound alike
const heardOf=pilot=>heardBy.get(pilot) ?? heardBy.set(pilot,new Set()).get(pilot);
function noteHeard(pilot,id){const heard=heardOf(pilot);heard.delete(id);heard.add(id);if(heard.size>maxHeard)heard.delete(heard.values().next().value);}

/** Say one line to a pilot in hyperspace. Returns the seconds it takes to read. */
export function sayOnLane(region,pilot,id,{speaker,text},{logOnly=false}={}) {
  const member=pilot?.hyper;
  if(!member || !text)return 0;
  const now=simNow(region),seconds=readSeconds(text);
  const radio=(member.radio ??= []).filter(line=>line.expiresAt>now);
  // Each line starts when the ones before it have been read, so its time on the screen counts from there.
  const ahead=logOnly?0:Math.max(0,(member.radioFree ?? 0)-now);
  if(!logOnly)member.radioFree=now+ahead+seconds*1000;
  radio.push({id:'lane:'+member.instance+':'+id,speaker,text,expiresAt:now+ahead+Math.max(7000,seconds*1000+3000),...(logOnly && {logOnly:true})});
  member.radio=radio.slice(-maxRadio);
  return seconds;
}
export const laneRadioFor=(pilot,now)=>(pilot?.hyper?.radio ?? []).filter(line=>line.expiresAt>now).map(line=>({...line}));

const yearOf=(region,home)=>(worldGraph(home) ?? region.missionGraph)?.year;
export const inYear=(row,year)=>Number.isFinite(year) && row.years.includes(year);
/** One of `rows` by the seeded draw `key`, first among those this pilot has not heard this session. */
export function pickVoice(rows,key,pilot) {
  if(!rows.length)return null;
  const heard=heardOf(pilot),fresh=rows.filter(row=>!heard.has(row.id)),list=fresh.length?fresh:rows;
  const row=list[Math.floor(unit(key)*list.length)%list.length];
  noteHeard(pilot,row.id);
  return row;
}

const runsOf=(region,pilot)=>(region.missionGraph?.runs ?? []).filter(run=>run.stage==='active' && run.members?.some(member=>member.id===missionPilotKey(pilot)));
const rideOf=(run,heard)=>voices.rides.find(ride=>ride.mission===run.definitionId && [ride.node].flat().includes(run.node) && !heard.has(ride.id+'|'+run.id));

function nextTalk(region,instance,home,pilot,member) {
  const runs=runsOf(region,pilot),heard=heardOf(pilot),count=member.talk?.count ?? 0;
  for(const run of runs) {
    const ride=rideOf(run,heard);
    if(ride){noteHeard(pilot,ride.id+'|'+run.id);return ride;}
  }
  if(runs.some(clearRadio) || unit('talk|'+instance.seed+'|'+count)>=talkRules.radioChance)return null;
  const year=yearOf(region,home);
  return pickVoice(voices.radio.filter(row=>inYear(row,year)),'radio|'+instance.seed+'|'+count,pilot);
}

/** The mission step itself speaks on this trip: it has lines for systems that the ship passes. Nobody else then talks on the way. */
export const missionSpeaks=(region,instance,pilot)=>runsOf(region,pilot).some(run=>(run.definitionSnapshot?.nodes?.[run.node]?.hails ?? [])
  .some(hail=>hail.trigger?.kind==='presence' && instance.route.slice(1,-1).includes(hail.systemId)));

/** Once a tick for each member that is flown on the lane. `busy`: a fight or a chase goes on near the pilot. */
export function stepTalk(region,instance,home,pilot,dt,{busy=false,secondsLeft=Infinity}={}) {
  const member=pilot.hyper,talk=member.talk ??= {wait:talkRules.firstSeconds,count:0,lines:null,at:0};
  if(busy || member.alert || member.skip || missionSpeaks(region,instance,pilot))return;
  talk.wait-=dt;
  if(talk.wait>0)return;
  if(!talk.lines) {
    if(secondsLeft<talkRules.minLeftSeconds)return;
    const row=nextTalk(region,instance,home,pilot,member);
    talk.count++;
    if(!row){talk.wait=talkRules.againSeconds;return;}
    talk.lines=row.lines;talk.at=0;talk.id=row.id;
  }
  const line=talk.lines[talk.at];
  talk.wait=sayOnLane(region,pilot,talk.id+':'+talk.at,line)+talkRules.gapSeconds;
  if(++talk.at>=talk.lines.length){talk.lines=null;talk.wait+=talkRules.againSeconds;}
}

/** The first words of whoever attacks on the beam (hyperspace-ambush.mjs openFight). */
export function hunterCall(region,instance,record,seats) {
  const side={raiders:'raider',shadow:'raider',centauri:'centauri',earth:'earth',unmarked:'unknown'}[record.kind];
  const row=voices.hunters.filter(line=>line.side===side && inYear(line,record.year));
  for(const {pilot} of seats) {
    const line=pickVoice(row,'hunter|'+instance.seed+'|'+record.atMilli,pilot);
    if(line)sayOnLane(region,pilot,line.id,line);
  }
}
export {voices as laneVoices};
