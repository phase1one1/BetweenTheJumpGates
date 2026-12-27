// The automatic rules of the mission review. Each takes finished flights (tools/playtest/mission-run.mjs) and the mission's definition and
// returns {id, title, chances, blocks:[{step, kind, saw}], notes:[…]}. No rule knows a mission: what a step is comes from its definition.
// `kind` names the sort of finding. How often each sort was right decides whether it blocks at all (ledger.mjs), so call the rules through `applyRules` there.
import {spoken} from './packet-text.mjs';
import {exitOf,exitsOf,isFlown,leavesOf,mechanicsOf,paceOf,reachOf,signatureOf} from '../playtest/mechanics.mjs';
import {instructionIn} from '../playtest/instruction.mjs';
import {neighboursBefore} from './orders.mjs';
import {mistakeIn} from '../playtest/mistakes.mjs';
import {explains} from '../playtest/verdict.mjs';

const round=value=>Math.round(value*10)/10,PASSIVE=new Set(['watches','waits','holds a place','scans','escorts']),MOVES=new Set(['rides','flies to']),BUSY=new Set(['fights','chases','boards']);
const overlap=(row,from,to)=>Math.max(0,Math.min(row.at+row.seconds,to)-Math.max(row.at,from));
const flights=runs=>runs.filter(run=>run.steps);
const tries=run=>run.player==='fighter'||run.player==='newcomer';
const title=(definition,id)=>definition.nodes[id]?.title??id;

/** One flight, step by step, in seconds: how long, how much of it was travel, fighting, nothing to do. */
export function measure(run,definition){
  return run.steps.flatMap((step,i)=>{
    const node=definition.nodes[step.node],next=run.steps[i+1],to=next?.at??run.seconds;if(!node||!isFlown(node)||step.status!=='active')return [];
    const hands=(run.hands??[]).filter(row=>overlap(row,step.at,to)>0),sum=kinds=>hands.filter(row=>kinds.has(row.what)).reduce((n,row)=>n+overlap(row,step.at,to),0);
    // What the pilot could do had been done at `reached`; from there on the step ends by itself, or by staying put.
    const from=Math.max(step.at,run.watch?.reached?.[step.node]??(leafHasPlace(node)?to:step.at)),ready=hands.filter(row=>BUSY.has(row.what)).reduce((n,row)=>n+overlap(row,from,to),0);
    let quiet=0,longest=0;for(const row of hands){const share=overlap(row,step.at,to);quiet=PASSIVE.has(row.what)?quiet+share:0;longest=Math.max(longest,quiet);}
    let leg=0,ride=0;for(const row of hands){const share=overlap(row,step.at,to);leg=MOVES.has(row.what)?leg+share:0;ride=Math.max(ride,leg);}
    return [{node:step.node,at:step.at,title:node.title,seconds:round(to-step.at),reach:round(from-step.at),waited:round(Math.max(0,to-from-ready)),busy:round(sum(BUSY)),still:round(longest),travel:round(ride),
      // What he did here caught up with him at once: the next step went wrong before anybody could have lost it from the start.
      soonLost:step.ended==='done'&&next?.ended==='failed'&&(run.steps[i+2]?.at??run.seconds)-next.at<20,
      ended:step.ended,idle:!!run.idleFrom&&run.idleFrom<=step.at+5,pause:(run.pauses??[]).find(row=>row.at>=step.at-1&&row.at<to),mistake:mistakeIn(run,step.at,to),to}];
  });
}
/** The pilot touched nothing for the whole step. */
const handsOffFrom=row=>!!(row.pause&&row.pause.at<=row.at+3&&row.to<=row.pause.to+.5||row.idle&&row.run.player==='idle');
const leafHasPlace=node=>{const leaf=node.objective?.objectives?.[0]??node.objective;return !!(leaf.position||leaf.group&&leaf.type==='scan'||leaf.cover);};
/** The step asks for enemies to be shot at. A pilot who watches there leaves his work undone: that is his fault and not the mission's. */
const asksToFight=node=>leavesOf(node.objective).some(leaf=>['destroy','down','disable','defend'].includes(leaf.type));
const waiverOf=(waivers,mission,step)=>waivers.find(row=>row.mission===mission&&row.step===step&&row.words?.trim());

/** 1. The limits on time. `log`: the owner's own flights of this version ([{nodes:[{nodeId,seconds}]}]). */
export function budgets({definition,runs,log=[],limits,waivers=[]}){
  const ends=endsOf({definition,runs}),rows=[],blocks=[],notes=[],waived=[],{all}=reachOf(definition),measured=flights(runs).flatMap(run=>measure(run,definition).map(row=>({...row,run})));
  for(const id of all){
    const node=definition.nodes[id];if(!isFlown(node))continue;
    const seen=measured.filter(row=>row.node===id&&row.ended!=='open'),own=log.flatMap(row=>row.nodes??[]).filter(row=>row.nodeId===id&&row.seconds>0),pace=paceOf(node);
    // A pilot who is told to do nothing is slow on purpose: used only where nobody else has been.
    const trying=seen.filter(row=>tries(row.run)&&row.ended!=='failed'),clean=trying.filter(row=>!row.mistake),good=clean.length?clean:trying,from=good.length?good:seen.filter(row=>tries(row.run)).length?seen.filter(row=>tries(row.run)):seen;
    const most=field=>from.length?Math.max(...from.map(row=>row[field])):null,ownSeconds=own.length?Math.max(...own.map(row=>row.seconds)):null;
    if(!from.length&&ownSeconds===null){
      rows.push({id,title:node.title,pace,measured:'nobody'});
      // `beyond` says it where several came and none got through.
      if(!nobodyDid(ends.get(id)))blocks.push({step:id,kind:'not flown',saw:`“${node.title}”: nobody has flown it${measured.some(row=>row.node===id)?' to its end':''}, so nothing about it is known.`});
      continue;}
    const reach=from.length?Math.min(...from.map(row=>row.reach)):0,busy=from.length?Math.min(...from.map(row=>row.busy)):0,after=ownSeconds===null?null:Math.max(0,ownSeconds-reach-busy);
    // An idle pilot says how long a step lasts, and nothing about how much there is to do in it.
    const active=from.some(row=>tries(row.run)),own1=active?most('waited'):null,own2=active?most('still'):null;
    // Who lets go of the controls loses it: then the clock only says how long the pilot has to keep at it. Long stretches with nothing to do still count.
    const demands=seen.some(row=>handsOffFrom(row)&&(row.ended==='failed'||row.soonLost))&&!seen.some(row=>handsOffFrom(row)&&row.ended==='done'&&!row.soonLost);
    const waits=pace==='pilot'||demands&&pace==='clock'?0:Math.max(own1??0,after??0),still=Math.max(own2??0,pace==='pilot'?0:after??0);
    if(!active&&after===null)notes.push(`“${node.title}”: only a pilot told to do nothing has been there, so waiting and stillness are not measured.`);
    const row={id,title:node.title,pace,seconds:most('seconds'),owner:ownSeconds,waited:round(waits),still:round(still),travel:most('travel'),measured:active?'pilot':from.length?'idle pilot':'log'};rows.push(row);
    const by=after!==null&&after>=(own1??0)?'the owner':'the test pilot',saw=[];
    if(pace==='clock'&&waits>limits.waitSeconds)saw.push(['wait',`${by} waited ${Math.round(waits)} s for a clock (limit ${limits.waitSeconds} s)`]);
    if(pace==='hold'&&waits>limits.holdSeconds)saw.push(['hold',`${by} had to stay still or stay put for ${Math.round(waits)} s (limit ${limits.holdSeconds} s)`]);
    // The same seconds are not told twice.
    if(!saw.length&&still>limits.noInputSeconds&&!asksToFight(node))saw.push(['nothing to do',`nothing was asked of the pilot for ${Math.round(still)} s (limit ${limits.noInputSeconds} s)`]);
    if(row.travel>limits.travelSeconds)saw.push(['travel',`${Math.round(row.travel)} s of travel without a break (limit ${limits.travelSeconds} s)`]);
    if(!saw.length)continue;
    for(const [kind,words] of saw){const pass=waiverOf(waivers,definition.id,id),slip=from.every(row=>row.mistake)&&from[0]?.mistake,line=`“${node.title}”: ${words}.${slip?` The test pilot itself went wrong here (it ${slip.saw}): look at that first.`:''}`;
    if(pass)waived.push({step:id,kind,saw:line,words:pass.words});else blocks.push({step:id,kind,saw:line});}
  }
  return {id:'budgets',title:'No long waits',chances:rows.length,blocks,notes,waived,rows};
}

/** 2. The same mechanic in a mission that can be played right before this one. `cardOf(id)`: the experience block of a mission's card. */
export function repeats({definition,definitions,cardOf}){
  const blocks=[],notes=[],reasons=cardOf(definition.id)?.repeats??{},steps=row=>reachOf(row).all.filter(id=>isFlown(row.nodes[id])).map(id=>({id,signature:signatureOf(row.nodes[id])})).filter(step=>step.signature);
  const mine=steps(definition),before=neighboursBefore(definition.id,definitions).map(id=>definitions.find(row=>row.id===id)).filter(Boolean);
  for(const step of mine){
    const found=before.flatMap(row=>steps(row).filter(other=>other.signature===step.signature).map(other=>`“${title(row,other.id)}” in ${row.id}`));if(!found.length)continue;
    const saw=`“${title(definition,step.id)}” asks the player to ${step.signature}, as ${[...new Set(found)].join(' and ')} does, which can be played right before it`;
    if(reasons[step.id]?.trim())notes.push(saw+'. The card gives the reason: '+reasons[step.id]);else blocks.push({step:step.id,kind:'repeat',saw:saw+'. The card gives no reason.'});
  }
  return {id:'repeats',title:'No mechanic twice in a row without a reason',chances:mine.length,blocks,notes,before:before.map(row=>row.id)};
}

/** The names of the ships that the mission brings in on nobody's side but the player's. A stray shot of theirs is no attack. */
function friendsIn(definition){
  const names=new Map(),walk=value=>{if(!value||typeof value!=='object')return;if(value.type==='spawn')for(const ship of value.ships??[])names.set(ship.name,(names.get(ship.name)??true)&&!value.hostile);for(const child of Object.values(value))walk(child);};walk(definition.nodes);
  return new Set([...names].filter(([,friend])=>friend).map(([name])=>name));
}
/** The planet in this step only burns, from before: the game's strike of the kind “burning” is fires without any shots (packages/sim/body-strike.mjs). */
function onlyBurns(node){
  const kinds=[],walk=value=>{if(!value||typeof value!=='object')return;if(value.type==='bodyStrike')kinds.push(value.kind);for(const child of Object.values(value))walk(child);};walk(node);
  return kinds.length>0&&kinds.every(kind=>kind==='burning');
}
/** 3. Who is doing what, from the world recorded in the flights. */
export function world({definition,runs,limits}){
  const list=flights(runs).filter(run=>run.watch),blocks=[],notes=[],friends=friendsIn(definition),merge=new Map(),held=new Set(),specks=new Set(),away=new Set();
  const add=(key,step,seconds,saw)=>{const was=merge.get(key);if(!was||seconds>was.seconds)merge.set(key,{step,kind:key.startsWith('still')?'hangs still':'unseen shooter',seconds,saw});};
  for(const run of list){
    // Ships of one step that hang still together are one fault.
    const shots=run.watch.shots.filter(row=>row.kind!=='strikes the planet'||!onlyBurns(definition.nodes[row.step])),hung=run.watch.still.filter(row=>row.seconds>=limits.stillFleetSeconds),
      // Three ships and more that hang there together show sooner than one.
      most=row=>hung.filter(other=>other.step===row.step&&(other.seen??Infinity)>=limits.stillFleetSeconds).length>=3?limits.stillFleetSeconds:limits.stillShipSeconds,all=hung.filter(row=>row.seconds>=most(row)),guns=new Set(shots.filter(row=>['falls from above','strikes the planet'].includes(row.kind)).map(row=>row.step));
    // Ships the mission holds back have a reason to hang there: a ceasefire, a standoff. Not while something is being bombarded.
    // Nor when they are the ones the pilot is told to fight.
    const foes=row=>leavesOf(definition.nodes[row.step]?.objective).some(leaf=>['destroy','down','disable'].includes(leaf.type)&&row.id?.split(':').at(-2)===leaf.group),under=row=>{const fire=run.watch.bombed?.[row.step];return !!fire&&!onlyBurns(definition.nodes[row.step])&&Math.min(fire.until,row.at+row.seconds)-Math.max(fire.at,row.at)>=0;},
      excused=row=>row.held&&!guns.has(row.step)&&!under(row)&&!foes(row),seen=row=>row.seen===undefined||row.seen>=most(row),still=all.filter(row=>!excused(row)&&seen(row));
    for(const row of all)if(!excused(row)&&!seen(row))away.add(`“${title(definition,row.step)}”: ${row.name}, ${Math.round(row.seconds)} s`);
    for(const step of new Set(all.filter(excused).map(row=>row.step)))held.add(step);
    for(const step of new Set(still.map(row=>row.step))){const rows=still.filter(row=>row.step===step),names=[...new Set(rows.map(row=>row.name))],most=Math.max(...rows.map(row=>row.seconds));
      add('still|'+step,step,rows.length*1e4+most,`“${title(definition,step)}”: ${rows.length} armed ship${rows.length>1?'s':''} in the battle neither moved nor fired for up to ${Math.round(most)} s (${names.slice(0,6).join(', ')}${names.length>6?' and '+(names.length-6)+' more':''}).`);}
    for(const row of shots){
      if(row.kind==='unseen'&&!(row.hits==='the player'||row.hits?.endsWith('the player protects')&&!friends.has(row.by))){specks.add(`“${title(definition,row.step)}”: ${row.by}`);continue;}
      const where=`“${title(definition,row.step)}”`,what=row.kind==='falls from above'?'Fire that falls from above':row.kind==='strikes the planet'?'A strike on the planet':'Shots';
      add('shot|'+row.kind+'|'+row.by+'|'+row.step,row.step,row.shots,row.by==='nobody'||row.kind==='nobody'?`${where}: ${what.toLowerCase()} came from nobody: no ship in the world fired (${row.shots} times${row.kind==='nobody'&&row.by!=='nobody'?', marked “'+row.by+'”':''}).`
        :`${where}: ${what.toLowerCase()} came from the ${row.by}, ${round(row.metres/1000)} km away and ${row.pixels} pixels wide at its largest (${row.shots} times)${row.hits?', and hit '+row.hits:''}.`);
    }
  }
  for(const step of held)notes.push(`“${title(definition,step)}”: ships that the mission holds back hang still while there is shooting. A reader should say whether the reason shows.`);
  if(away.size)notes.push(`Ships that hung still in a battle where the pilot did not look: ${[...away].slice(0,4).join('; ')}.`);
  if(specks.size)notes.push(`Fights far away, with shooters too small to see, that hit nothing of the player's: ${[...specks].slice(0,4).join('; ')}.`);
  // A detector that nobody, however careless, ever wakes.
  const detectors=new Map();for(const run of list)for(const [step,row] of Object.entries(run.watch.detectors)){const all=detectors.get(step)??detectors.set(step,{name:row.name,most:0,closest:Infinity,seconds:0,runs:0}).get(step);all.runs++;all.careless||=!tries(run);all.most=Math.max(all.most,row.most);all.noticed||=row.noticed;all.closest=Math.min(all.closest,row.closest??Infinity);all.seconds=Math.max(all.seconds,row.seconds);}
  // One who tries keeps out of its way, and proves nothing.
  for(const [step,row] of detectors)if(!row.noticed&&row.most<=0&&row.careless)blocks.push({step,kind:'sleeping scanner',saw:`“${title(definition,step)}”: the ${row.name??'scanner'} never noticed anybody in ${row.runs} flight${row.runs>1?'s':''}, an idle and a careless pilot among them. It came no nearer than ${Number.isFinite(row.closest)?round(row.closest/1000)+' km':'it began'}.`});
  blocks.push(...[...merge.values()].map(({step,kind,saw})=>({step,kind,saw})));
  return {id:'world',title:'Everything on the screen is done by somebody',chances:list.length?reachedSteps(list).size:0,blocks,notes,detectors:[...detectors].map(([step,row])=>({step,...row}))};
}
const reachedSteps=runs=>new Set(runs.flatMap(run=>run.steps.map(step=>step.node)));

// Lost and won lead to the same next step, and the step says what losing it is (5.0, the windows of the station).
const lostAlike=node=>!!node?.failWhen&&!!node.onFailure&&node.onFailure===node.onSuccess;
/** 3b. A step that ends the same way for a pilot whose hands were off the controls. */
export function handsOff({definition,runs,log=[],limits}){
  const found=new Map(),alike=new Set();let chances=0;
  for(const run of flights(runs))for(const row of measure(run,definition)){
    // Off from the start of the step: one who asked for the jump first and then let go has done his part.
    const still=handsOffFrom({...row,run});if(row.pause||row.idle)chances++;
    if(!still||row.ended!=='done'||row.soonLost||row.seconds<limits.stepSeconds)continue;
    const mechanics=mechanicsOf(definition.nodes[row.node]);if(mechanics.length&&mechanics.every(tag=>['fly to','land'].includes(tag)))continue; // carried there by the autopilot
    if(lostAlike(definition.nodes[row.node])){alike.add(row.node);continue;}// the flight can't tell which it was
    if(!found.has(row.node)||found.get(row.node)>row.seconds)found.set(row.node,row.seconds);
  }
  const blocks=[...found].map(([step,seconds])=>({step,kind:'idle pilot does it',saw:`“${title(definition,step)}” ended well after ${Math.round(seconds)} s for a pilot who touched nothing. The player has no part in it.`}));
  // A step that only a clock ends and that cannot go wrong needs no such flight: it ends the same way for everybody.
  const lasted=new Map();for(const run of flights(runs))for(const row of measure(run,definition))lasted.set(row.node,Math.max(lasted.get(row.node)??0,row.seconds));
  for(const row of log.flatMap(run=>run.nodes??[]))if(definition.nodes[row.nodeId])lasted.set(row.nodeId,Math.max(lasted.get(row.nodeId)??0,row.seconds));
  for(const [step,seconds] of lasted){const node=definition.nodes[step];if(!isFlown(node))continue;chances++;
    if(!found.has(step)&&paceOf(node)==='clock'&&!exitsOf(node).failed.length&&!lostAlike(node)&&seconds>=limits.stepSeconds)blocks.push({step,kind:'cannot go wrong',saw:`“${title(definition,step)}”: a clock ends it after ${Math.round(seconds)} s, and it cannot go wrong. It ends the same way whatever the player does.`});}
  return {id:'hands-off',title:'What the player does changes what happens',chances,notes:[...alike].map(step=>`“${title(definition,step)}” goes on the same way when it is lost, so a flight can't show whether an idle pilot lost it. Its lost condition says that he can.`),blocks};
}

/** 4. The panel tells the player what to do. */
export function instruction({definition,runs}){
  const said=new Map();for(const run of flights(runs))for(const step of run.steps)if(step.node&&step.told!==undefined&&isFlown(definition.nodes[step.node])){const was=said.get(step.node);if(!was||!instructionIn(was))said.set(step.node,step.told);}
  const contrary=new Map();for(const run of flights(runs))for(const step of run.steps)if(step.node&&step.contrary)contrary.set(step.node,step.contrary);
  return {id:'instruction',title:'The panel says what to do',chances:said.size,notes:[],blocks:[...[...contrary].map(([step,line])=>({step,kind:'says to move',saw:`“${title(definition,step)}”: the player has to keep still, and the screen never says so. It says “${line}”.`})),...[...said].filter(([step,text])=>!instructionIn(text)&&!instructionIn(definition.nodes[step]?.title)).map(([step,text])=>({step,kind:'no instruction',saw:`“${title(definition,step)}”: the panel says only “${text.replace(/\n/g,' · ').slice(0,140)}”.`}))]};
}

/** How a step ended for every pilot who tries and came to it: Map of step to a list of 'done', 'failed' and 'open' (he was left hanging in it). One who
 * lost it by a mistake of his own does not count, unless it was out of reach before he made it; nor one who was told to let it go wrong, or whose
 * flight broke off. The same flight under two names is one. */
function endsOf({definition,runs}){
  const rows=new Map();
  for(const run of flights(runs).filter(run=>tries(run)&&!run.stopped))for(const row of measure(run,definition)){
    if(row.idle||!['done','failed','open'].includes(row.ended)||run.job?.letFail?.includes(row.node)||row.ended!=='done'&&explains(run.mistakes,row.at,row.to))continue;
    (rows.get(row.node)??rows.set(row.node,new Map()).get(row.node)).set([run.past,run.player,run.seed,row.at,row.to].join('|'),row.ended);
  }
  return new Map([...rows].map(([step,ends])=>[step,[...ends.values()]]));
}
const nobodyDid=ends=>ends?.length>1&&!ends.includes('done');
/** A step that no pilot who tries ever gets done, whether he loses it or is left hanging in it. */
export function beyond({definition,runs}){
  const rows=endsOf({definition,runs}),count=(ends,what)=>ends.filter(end=>end===what).length;
  return {id:'beyond',title:'A pilot who tries can do every step',chances:rows.size,notes:[...rows].filter(([,ends])=>ends.length===1&&ends[0]!=='done').map(([step])=>`The only test pilot who tried “${title(definition,step)}” did not finish it. One flight proves nothing.`),
    blocks:[...rows].filter(([,ends])=>nobodyDid(ends)).map(([step,ends])=>({step,kind:'nobody finished',saw:`“${title(definition,step)}”: nobody finished it. Of ${ends.length} test pilots who tried, ${count(ends,'failed')} lost it and ${count(ends,'open')} were left hanging in it. It is the mission’s fault, or something none of the pilots can do: fly it by hand before you believe either.`}))};
}
const plain=text=>text.replace(/\s+/g,' ').trim(),sceneWords=node=>plain(node.text??'');
/** 6. Nobody can read a line on the radio that another one pushes off the screen. A line that comes back counts with all its time. */
export function heard({definition,runs,limits}){
  const all=flights(runs).filter(run=>run.radio),tried=all.filter(run=>run.player==='fighter'),lost=new Map();let chances=0;
  for(const run of tried.length?tried:all){
    const lines=new Map();
    for(const [i,row] of run.radio.entries()){const text=spoken(row.text),next=run.radio[i+1],until=row.until??next?.at??run.seconds,line=lines.get(text)??lines.set(text,{at:row.at,shown:0,top:0}).get(text);line.shown+=until-row.at+(row.under??0);line.top+=until-row.at;line.by=next&&next.at-until<.5&&spoken(next.text)!==text?spoken(next.text).split(': ')[0]:undefined;}
    for(const [text,line] of lines){chances++;const said=text.split(': ').slice(1).join(': ')||text,needs=said.split(/\s+/).length/limits.wordsPerSecond;if(!line.by||line.shown>=needs&&(line.top>=1||said.split(/\s+/).length<=10||line.by===text.split(': ')[0]))continue;
      const step=run.steps.findLast(row=>row.at<=line.at)?.node,was=lost.get(text);
      // The words of a scene that waits for an answer stay until the player gives one.
      if(definition.nodes[step]?.objective?.type==='choice'&&sceneWords(definition.nodes[step]).includes(plain(said).replace(plain(definition.nodes[step].title??''),'').trim().slice(0,40)))continue;
      if(!was||line.shown<was.shown)lost.set(text,{...line,step,needs,said});}
  }
  // How fast people read is a rough number, and few lines are missed. It blocks where nobody can read the line at all: covered before he has begun
  // (it is hardly read under a newer one), or gone in half the time it needs.
  // “Talked over” is its own kind: it stood long enough, but hardly ever as the newest line, the big one.
  // Ten words are read under a newer line all the same, and somebody who goes on speaking covers only himself.
  // What a passing ship says is not part of the job: losing it costs nothing.
  const written=JSON.stringify(definition),ours=line=>written.includes(JSON.stringify(line.said.slice(0,40)).slice(1,-1));
  const blocks=[],notes=[];for(const [text,line] of lost)((line.top<1||line.shown<line.needs/2)&&ours(line)?blocks:notes).push({step:line.step,kind:line.shown>=line.needs?'talked over':'cut short',saw:`“${title(definition,line.step)}”: ${text.includes(': ')?text.split(': ')[0]+': ':''}“${line.said.slice(0,70)}${line.said.length>70?'…':''}” was ${line.shown>=line.needs?`the newest line for ${round(line.top)} s, on the screen for ${round(line.shown)} s in all,`:`on the screen for ${round(line.shown)} s`} and needs ${Math.ceil(line.needs)} s. ${line.by.slice(0,50)} came over it.`});
  return {id:'heard',title:'Every line on the radio can be read',chances,notes:notes.map(row=>row.saw),blocks};
}
/** The instruction sends the player to the marker itself, or to a marked place. A ship it names besides is not where he is sent. */
const toPlace=node=>/\bmarker\b|\bmarked [\w ’-]*\b(screen|ring|lane|place|spot|position|point|berth|dock|lock)\b/i.test(node.instruction??'');
/** 7. What the game says and marks agrees with what is there (tools/playtest/scene-watch.mjs). */
export function agrees({definition,runs,limits}){
  const list=flights(runs).filter(run=>run.scenes),blocks=[],notes=[],where=step=>'“'+title(definition,step)+'”',most=(pick,key='seconds')=>{const best=new Map();for(const run of list)for(const [step,row] of Object.entries(pick(run)))if(!best.has(step)||row[key]>best.get(step)[key])best.set(step,row);return best;};
  for(const [step,row] of most(run=>run.scenes.markers))if(row.seconds>=limits.noticeSeconds&&!toPlace(definition.nodes[step]))blocks.push({step,kind:'marker',saw:`${where(step)}: the panel sends the player to ${row.ship}, and the marker says “${row.label}”.`});
  for(const [step,row] of most(run=>run.scenes.astray??{}))if(row.seconds>=limits.noticeSeconds||row.reached)blocks.push({step,kind:'marker',saw:`${where(step)}: the panel sends the player to ${row.ship}, and that ship is ${round(row.metres/1000)} km from the marked place.`});
  for(const [step,row] of most(run=>run.scenes.rushed))if(row.seconds>=1.5&&/\b(hold|stop|still|stay|slow|beside|alongside)\b/i.test(row.told??''))blocks.push({step,kind:'hold in passing',saw:`${where(step)}: ${Math.round(row.seconds)} s of the hold were counted at up to ${row.speed} m/s. The screen says “holding position” to somebody who is flying past.`});
  const talked=new Map();for(const run of list)for(const row of run.scenes.talkers)talked.set(row.step+row.name,row);
  for(const row of talked.values())blocks.push({step:row.step,kind:'hidden and talking',saw:`${where(row.step)}: ${row.name} hides with its lights out, and says “${row.text.slice(0,70)}” on the open radio.`});
  // Said as ships act, and nobody who flew it had them in the picture. Where a pilot looks is his own affair: one who saw them is enough.
  const said=new Map();for(const run of list.filter(tries))for(const row of run.scenes.unseen){const was=said.get(row.event)??said.set(row.event,{...row,times:0,seen:false}).get(row.event);was.times++;was.seen||=row.seen;}
  for(const row of said.values())if(!row.seen)notes.push(`${where(row.step)}: ${row.by} says “${row.text.slice(0,70)}” as ships act, and in ${row.times} flight${row.times>1?'s':''} they were not in the picture.`);
  const slips=new Map();for(const run of flights(runs))for(const row of run.mistakes??[])slips.set(row.step+row.what,`${where(row.step)}: it ${row.saw}`);
  if(slips.size)notes.push('The test pilot’s own mistakes, not the mission’s: '+[...slips.values()].slice(0,5).join('; ')+'.');
  return {id:'agrees',title:'Words, markers and ships agree',chances:list.length?reachedSteps(list).size:0,blocks,notes};
}
export const RULES=[budgets,repeats,world,handsOff,instruction,beyond,heard,agrees];
