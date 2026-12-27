// The chapter order sheet: every order a player can take, what an optional mission holds that a later one leans on, one line for each step,
// and the whole story text in play order, for a reader to judge. The sheet itself judges nothing.
//   node tools/review/sheet.mjs <chapter> <out folder>
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {ownerFlights} from './owner-log.mjs';
import {folderOf,results} from './places.mjs';
import {ordersOf,neighboursBefore} from './orders.mjs';
import {exitsOf,isFlown,lineOf,paceOf,reachOf,signatureOf} from '../playtest/mechanics.mjs';

const strings=item=>typeof item==='string'?[item]:Array.isArray(item)?item.flatMap(strings):item&&typeof item==='object'?Object.values(item).flatMap(strings):[];
const flat=text=>String(text??'').replace(/\s*\n+\s*/g,' ').trim();
/** Play order: down each way on, the ways for when it went wrong last. */
export function inPlayOrder(definition){
  const seen=[],walk=id=>{const node=definition.nodes[id];if(!node||seen.includes(id))return;seen.push(id);const {done,failed}=exitsOf(node);[...done,...failed].forEach(walk);};
  walk(definition.start);return seen;
}
const flagsSet=definition=>new Set(JSON.stringify(definition).match(/"type":"flag","key":"[^"]+"/g)?.map(row=>/"key":"([^"]+)"/.exec(row)[1])??[]);
const flagsRead=definition=>new Set([...JSON.stringify(definition).matchAll(/"flag":"([^"]+)","equals"/g)].map(row=>row[1]));
/** What later missions lean on that only an optional mission tells: [{optional, by, what}]. */
export function plotInOptional(chapter,definitions){
  const {orders}=ordersOf(chapter,definitions),later=definitions.filter(row=>row.kind==='campaign'&&row.chapter>=chapter),main=definitions.filter(row=>row.kind==='campaign'),rows=[];
  // A main mission that some order leaves out is optional too.
  const skipped=new Set(orders.flatMap(row=>row.left)),here=definitions.filter(row=>row.chapter===chapter&&!row.contract),optional=here.filter(row=>row.kind!=='campaign'||skipped.has(row.id));
  for(const row of optional){
    const sets=flagsSet(row);
    for(const other of later){if(other.id===row.id)continue;const read=flagsRead(other),flags=[...sets].filter(flag=>read.has(flag));
      const text=strings(Object.values(other.nodes).flatMap(node=>[node.text,node.hails,node.voices,node.choices])).join(' ');
      // People and ships that this mission is the first to name, and the other mission names too.
      const story=strings(Object.values(row.nodes).flatMap(node=>[node.text])).join(' '),names=[...new Set(story.match(/(?<![.!?“”:] |^)\b[A-Z][\p{L}’]{3,}(?: [A-Z][\p{L}’]+)*/gu)??[])].filter(name=>!/’(?:d|ll|re|ve|t|m)$/.test(name)&&(name.includes(' ')||!new RegExp('(?<![\\p{L}])'+name[0].toLowerCase()+name.slice(1)+'(?![\\p{L}])','u').test(story+' '+text))).filter(name=>new RegExp('(?<![\\p{L}])'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}])','u').test(text)&&!main.some(one=>one.id!==other.id&&one.id!==row.id&&one.chapter<=chapter&&JSON.stringify(one.nodes).includes(name)));
      if(flags.length||names.length)rows.push({optional:row.id,by:other.id,flags,names:names.slice(0,8)});}
  }
  return {rows,optional:optional.map(row=>row.id)};
}
/** Seconds of a step: from the owner's log, else from the flights kept from an earlier review, else unknown. */
function secondsOf(definition){
  const out={},add=(id,value,who)=>{if(Number.isFinite(value))out[id]={value:Math.round(value),who};};
  const file=join(folderOf(definition.id),'review.json');
  if(existsSync(file))for(const row of JSON.parse(readFileSync(file,'utf8')).rules?.find(row=>row.id==='budgets')?.rows??[])add(row.id,row.seconds,'test pilot');
  for(const run of ownerFlights(definition).rows)for(const node of run.nodes??[])add(node.nodeId,Math.max(node.seconds,out[node.nodeId]?.who==='owner'?out[node.nodeId].value:0),'owner');
  return out;
}
const PACE={clock:'ends by a clock',hold:'ends by staying still or staying put',pilot:'ends when the pilot has done it'};
// ---- What a step says and shows, as the player gets it: radio on arrival and in flight with its cause, what appears and what happens on screen. ----
const quoted=value=>typeof value==='string'?value:JSON.stringify(value);
/** A condition in words: "if ch1.rusk is hidden". */
export function conditionOf(when){
  if(!when)return '';
  if(when.not)return 'not '+conditionOf(when.not);
  for(const [key,word] of [['any',' or '],['all',' and ']])if(Array.isArray(when[key]))return '('+when[key].map(conditionOf).join(word)+')';
  if(when.flag)return when.flag+(when.equals!==undefined?' is '+quoted(when.equals):' is set');
  return Object.entries(when).map(([key,value])=>key+' '+quoted(value)).join(', ');
}
const onlyIf=when=>when?' (only if '+conditionOf(when)+')':'';
function groupNames(definition){
  const out={};
  for(const node of Object.values(definition.nodes))for(const effect of [...node.enter??[],...(node.events??[]).flatMap(event=>event.effects??[])])
    if(effect.type==='spawn')out[effect.group]??=(effect.ships??[]).map(ship=>(ship.count>1?ship.count+' × ':'')+(ship.name??ship.hullId)).join(', ');
  return out;
}
// Only what a player can see. Orders to ships that fly on as before (release, retarget, count …) are left out.
function seen(effect,names,trigger){
  const who=names[effect.group]||effect.group;
  switch(effect.type){
    case 'spawn':return 'Appears: '+names[effect.group]+(effect.hostile?' (hostile)':'')+(effect.role?' ['+effect.role+']':'');
    case 'scriptedStrike':return 'On screen: '+who+(effect.kind==='internal'?' blows up from inside':' is hit and destroyed');
    case 'scriptedCollision':return 'On screen: '+(names[trigger?.group]||'a ship')+' rams '+(names[trigger?.of]||'another ship');
    case 'stationBreakup':return 'On screen: the station breaks up in a row of explosions';
    case 'jumpOut':return 'On screen: '+(effect.groups??[effect.group]).map(id=>names[id]||id).join(' and ')+' jumps away';
    case 'cripple':return 'On screen: '+who+' is damaged and drifts';
    case 'unmask':return 'On screen: '+who+' shows itself';
    case 'ceaseFire':return 'On screen: '+(effect.groups?effect.groups.map(id=>names[id]||id).join(', '):'both sides')+' stop firing';
    case 'bombard':return 'On screen: '+who+' fires on the ground or a station';
    case 'bodyStrike':return 'On screen: weapon fire strikes the planet'+(effect.city?' and its city':'');
    case 'asteroidBlast':return 'On screen: an asteroid is blown apart';
    case 'chargeBeam':return 'On screen: '+who+' charges its main gun';
    case 'stationFire':return 'On screen: the station’s guns fire';
    case 'stationLights':return 'On screen: the station’s lights change';
    case 'year':return 'The year turns.';
    default:return '';
  }
}
const causeOf=event=>{
  const {trigger={}}=event,about=trigger.group??trigger.groupId??trigger.objective??'',kind=trigger.kind;
  const start=event.following?'after “'+event.following+'”':kind==='elapsed'?'':kind+(about?' '+about:'');
  return [start,event.after?event.after+' s'+(start?' later':' in'):''].filter(Boolean).join(', ');
};
/** Every line of a step a player can hear, read or see, in the order the mission file gives it. */
export function stepLines(definition,step,names=groupNames(definition)){
  const node=definition.nodes[step],out=[],say=(cause,row,when)=>out.push('- Radio'+(cause?' ['+cause+']':'')+', '+(row.speaker??'a voice')+onlyIf(when)+': '+flat(row.text));
  if(node.alert)out.push('- Warning on the panel: '+flat(typeof node.alert==='string'?node.alert:strings(node.alert).join(' ')));
  if(node.timeout)out.push('- Time limit: '+node.timeout+' s'+(node.clockFrom?' from '+quoted(node.clockFrom):'')+'.');
  if(node.optional?.label)out.push('- Extra task: '+flat(node.optional.label));
  for(const effect of node.enter??[]){const line=seen(effect,names);if(line)out.push('- '+line+onlyIf(effect.when));}
  for(const voice of node.voices??[])out.push('- '+(voice.speaker??'A voice')+onlyIf(voice.when)+': '+flat(voice.text));
  for(const hail of node.hails??[]){const kind=hail.trigger?.kind;say(kind==='presence'?'on arrival in '+hail.systemId:[kind,hail.trigger?.group].filter(Boolean).join(' '),hail,hail.when);}
  for(const event of node.events??[]){
    const cause=causeOf(event);
    for(const effect of event.effects??[]){const line=seen(effect,names,event.trigger);if(line)out.push('- '+line+(cause?' ['+cause+']':'')+onlyIf(event.when));
      if(effect.type==='hailBurst')for(const row of effect.lines??[])say(cause,row,event.when);}
    if(event.beat)out.push('- The camera turns to '+(names[event.beat.focus]||event.beat.focus||'the scene')+' for '+(event.beat.seconds??'a few')+' s'+(cause?' ['+cause+']':'')+(event.beat.line?': '+flat(strings(event.beat.line).join(' ')):''));
    if(event.hail)say(cause,event.hail,event.when);
  }
  for(const choice of node.choices??[]){
    out.push('- Answer “'+flat(choice.label)+'”'+onlyIf(choice.when)+' → '+(choice.next==='success'||choice.next==='failure'?'mission ends, '+choice.next:definition.nodes[choice.next]?.title??choice.next)+(choice.consequence?'. Shown before choosing: '+flat(choice.consequence):''));
    if(choice.epilogue)out.push('  - Ending: '+flat(choice.epilogue));
    for(const row of choice.epilogues??[])out.push('  - Ending'+onlyIf(row.when)+': '+flat(row.text??row.epilogue));
  }
  return out;
}
export function sheetOf(chapter,all=missionDefinitions){
  const definitions=all.filter(row=>!row.retired);// kept for stored runs only: no player is offered one
  const {main,sides,orders,cut}=ordersOf(chapter,definitions),lines=[],byId=new Map(definitions.map(row=>[row.id,row])),name=id=>byId.get(id)?.title+' ('+id+')';
  lines.push(`# Chapter ${chapter}: orders, steps and story`,'',`Made by \`node scripts/mission-review.mjs --chapter ${chapter}\`. It lists; it does not judge. A reader who wrote none of it answers the questions at the end.`,'');
  lines.push('## Every order a player can take','',`${orders.length}${cut?' or more':''} orders of the ${main.length} main missions. Each line leaves out what the player can miss.`,'');
  orders.forEach((row,i)=>lines.push(`${i+1}. ${row.order.join(' → ')}${row.left.length?`  (never played: ${row.left.join(', ')})`:''}`));
  lines.push('','Side missions, and where they fit:','');
  for(const id of sides){const spots=orders.filter(row=>row.sides[id]);lines.push(`- ${name(id)}: ${spots.length?'from after '+[...new Set(spots.map(row=>row.order[row.sides[id][0]-1]??'the start'))].join(' or ')+' until before '+[...new Set(spots.map(row=>row.order[row.sides[id][1]]??'the end'))].join(' or '):'not open in any order of this chapter by its main missions alone'}. Needs: \`${JSON.stringify(byId.get(id).requirements??{})}\``);}
  const {rows,optional}=plotInOptional(chapter,definitions);
  lines.push('','## Plot that sits in missions a player can miss','',`Missions a player can miss: ${optional.join(', ')||'none'}.`,'');
  for(const row of rows)lines.push(`- ${row.by} uses what ${row.optional} tells${row.names.length?': '+row.names.join(', '):''}${row.flags.length?'; it reads '+row.flags.join(', '):''}.`);
  if(!rows.length)lines.push('- Nothing found by name or flag. The reader looks for what this cannot see.');
  const ids=[...new Set([...orders.reduce((a,b)=>b.order.length>a.order.length?b:a,orders[0]).order,...main,...sides])];
  lines.push('','## Steps','','| Mission | Step | The player | What follows | Seconds | Kind of step |','| --- | --- | --- | --- | --- | --- |');
  for(const id of ids){const definition=byId.get(id),seconds=secondsOf(definition),after=new Set(reachOf(definition).afterFailure);
    for(const step of inPlayOrder(definition)){const node=definition.nodes[step];if(!isFlown(node))continue;const {verb,consequence}=lineOf(definition,step),time=seconds[step];
      lines.push(`| ${id} | ${node.title??step}${after.has(step)?' (after a failure)':''} | ${verb} | ${consequence} | ${time?time.value+' ('+time.who+')':'not measured'} | ${signatureOf(node)||'common'}; ${PACE[paceOf(node)]} |`);}}
  lines.push('','## The story, in play order','','“[…]” is what sets a line off, “only if” is what an earlier choice or event decided: no player gets every line. Lines that wait for a different cause can come in another order than here.','');
  for(const id of ids){
    const definition=byId.get(id),names=groupNames(definition);lines.push(`### ${definition.title} (${id})`,'',`Can come right after: ${neighboursBefore(id,definitions).join(', ')||'the start'}.`,'');
    if(definition.brief)lines.push('Offer: '+flat(strings(definition.brief).join(' ')),'');
    for(const step of inPlayOrder(definition)){const node=definition.nodes[step];
      lines.push(`**${node.title??step}**${node.instruction?' · '+flat(node.instruction):''}`,'');if(node.text)lines.push(flat(node.text),'');
      lines.push(...stepLines(definition,step,names));
      lines.push('');}
  }
  lines.push('## For the reader','','You wrote none of this. Read it in each order above, then answer:','','1. Tell the story in five sentences for each order. Where does it jump, repeat itself or come out of order?','2. Which mission leans on something a player may never have seen?','3. In each step, what does the player decide or do that changes what happens? Name the steps where the answer is nothing.','4. Which two steps next to each other are the same thing again?','5. In the biggest scene of each mission, what is the player for?','6. Which lines say nothing, or say it in words the speaker would not use?','','End with **build it** or **send it back**, and what has to change.','');
  return lines.join('\n');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const chapter=+process.argv[2],out=resolve(process.argv[3]??results);mkdirSync(out,{recursive:true});
  const text=sheetOf(chapter),file=join(out,`chapter-${chapter}.md`);writeFileSync(file,text);console.log(`${file}: ${text.split('\n').length} lines, about ${Math.round(text.length/4000)} thousand tokens.`);
}
