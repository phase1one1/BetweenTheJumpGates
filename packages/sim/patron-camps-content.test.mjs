// Patron-camp contract (AGENTS.md principle 3; content/consequences/patron-camps.json; audit docs/reviews/fork-pull-audit-20261128.md).
// Pull is marked by canon camp: Shadow camp is ambition, Vorlon camp is order, neither camp takes either. Every rule reads the real
// authored missions, so a new fork must be classified in patron-camps.json before it can ship.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import patronCamps from '../../content/consequences/patron-camps.json' with {type:'json'};
import {missionDefinitions} from '../../content/missions/index.mjs';
import {rememberOf} from './consequences.mjs';

const {actors}=patronCamps.camps,forks=patronCamps.forks;
const opposite={shadow:'vorlon',vorlon:'shadow'};
const nodesOf=mission=>mission.graph?.nodes??mission.nodes??{};

// Every authored choice with a pull: {key,mission,pull,choice}.
const authored=[];
for(const mission of missionDefinitions)for(const [nodeId,node] of Object.entries(nodesOf(mission)))for(const choice of node.choices??[])
  if(choice.pull)authored.push({key:`${mission.id}/${nodeId}/${choice.id}`,mission,nodeId,pull:choice.pull,choice});

const report=(title,lines)=>assert.deepEqual(lines,[],`${title}:\n  ${lines.join('\n  ')}`);

// The camp a contact stands in for a mission, or undefined: the actor's years must cover the mission's canon year (when it has one).
function campOfContact(contactId,year){
  for(const [id,actor] of Object.entries(actors)){
    if(!actor.contacts.includes(contactId))continue;
    if(year!==undefined&&(year<actor.years[0]||year>actor.years[1]))continue;
    return {actor:id,camp:actor.camp};
  }
  return undefined;
}

// Camp signals an option sends through its effects: a positive remember on a camp contact favours that camp, a negative remember the
// other camp; psiHeat below zero (the Corps learns where a telepath is) favours Shadow.
function signals(entry){
  const year=entry.mission.canon?.year,found=[];
  for(const effect of entry.choice.effects??[]){
    if(effect.type==='contact'){
      const mark=rememberOf(effect),hit=mark&&campOfContact(effect.contactId,year);
      if(hit)found.push({camp:mark==='+'?hit.camp:opposite[hit.camp],why:`remember('${effect.contactId}','${mark}') (${hit.actor}, ${hit.camp} camp)`});
    }else if(effect.type==='psiHeat'&&effect.amount<0)found.push({camp:'shadow',why:`psiHeat ${effect.amount} (the Corps learns where a telepath is)`});
  }
  return found;
}

test('every authored choice with a pull is classified, and every classified key exists', () => {
  assert.ok(authored.length>=40,'the walk found the authored forks');
  const keys=new Set(authored.map(entry=>entry.key));
  report('authored choices missing from patron-camps.json forks',authored.filter(entry=>!forks[entry.key]).map(entry=>entry.key));
  report('patron-camps.json forks with no authored choice',Object.keys(forks).filter(key=>!keys.has(key)));
});

test('camp shadow needs ambition, camp vorlon needs order, camp none takes either', () => {
  const bad=[];
  for(const entry of authored){
    const fork=forks[entry.key];if(!fork)continue;
    if(fork.camp==='shadow'&&entry.pull!=='ambition')bad.push(`${entry.key}: serves ${fork.serves} (Shadow camp) but pull is '${entry.pull}', it must be 'ambition' (◆)`);
    if(fork.camp==='vorlon'&&entry.pull!=='order')bad.push(`${entry.key}: serves ${fork.serves} (Vorlon camp) but pull is '${entry.pull}', it must be 'order' (◇)`);
  }
  report('pull contradicts the canon camp the option serves',bad);
});

test('an option never gives its pull side the other camp\'s canon contact a favourable mark', () => {
  const bad=[];
  for(const entry of authored){
    const wrongCamp=entry.pull==='order'?'shadow':'vorlon';
    for(const signal of signals(entry))if(signal.camp===wrongCamp)
      bad.push(`${entry.key}: pull '${entry.pull}' (${entry.pull==='order'?'◇':'◆'}) but its effects favour the ${wrongCamp} camp through ${signal.why}`);
  }
  report('effects contradict the pull',bad);
});

test('no fork has every option in one camp', () => {
  const byFork=new Map();
  for(const entry of authored){const id=entry.key.slice(0,entry.key.lastIndexOf('/'));(byFork.get(id)??byFork.set(id,[]).get(id)).push(forks[entry.key]?.camp);}
  const bad=[...byFork].filter(([,camps])=>camps.length>1&&camps[0]!=='none'&&camps.every(camp=>camp===camps[0])).map(([id,camps])=>`${id}: every option is in the ${camps[0]} camp`);
  report('forks that do not set one camp against the other or against neither',bad);
});

test('the camp registry holds together', () => {
  assert.ok(Object.keys(actors).length>0);
  for(const [key,fork] of Object.entries(forks)){
    if(fork.serves==='none')assert.equal(fork.camp,'none',key);
    else assert.equal(actors[fork.serves]?.camp,fork.camp,`${key}: serves '${fork.serves}'`);
  }
});
