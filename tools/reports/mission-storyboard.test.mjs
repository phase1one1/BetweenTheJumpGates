// Mission storyboard (tools/reports/mission-storyboard.mjs): can each path be finished, which lines are never heard, the threads, arcs and forks
// reports, and one quick real run through the real entry points. Relations only, no tuning numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parseExperienceBlock,parseThreadsBlock,readCard} from './storyboard/card.mjs';
import {runMission,endOf} from './storyboard/analysis.mjs';
import {renderStoryboard,renderIndex} from './storyboard/render.mjs';
import {definitions} from '../../packages/sim/mission-autoplay-support.mjs';
import {circles,playStoryboardRun,nodeKind} from './storyboard/run.mjs';
import {externalReads,missionReads,seedLabel} from './storyboard/flags.mjs';
import {analyseThreads,renderThreads,readThreadCards} from './storyboard/threads.mjs';
import {missionDefinitions as authored} from '../../content/missions/index.mjs';
import {arcProfile,compareProfiles,escalation} from './storyboard/arcs.mjs';
import {forkRows,threadsFlagRead} from './storyboard/forks.mjs';
const root=fileURLToPath(new URL('../..',import.meta.url));

test('the card of the independent Zagros arc is read alongside chapter cards',()=>{
  const arc=authored.find(d=>d.id==='convoy-zagros'),chapter=authored.find(d=>d.id==='ch2-geometry');
  const card=readCard(root,arc);
  assert.equal(card.block.missionId,arc.id);
  assert.equal(readCard(root,chapter).block.missionId,chapter.id);
  assert.equal(readThreadCards(root,[arc])[0].threads.memorableMoment,card.threads.memorableMoment);
});

test('parses the json experience block and ignores other text',()=>{
  assert.deepEqual(parseExperienceBlock('# Card\r\n\r\n```json experience\r\n{"missionId":"x","repeats":{"line":"why"}}\r\n```\r\nmore').repeats,{line:'why'});
  assert.equal(parseExperienceBlock('no block here'),null);
  assert.ok(parseExperienceBlock('```json experience\n{broken\n```').error);
});

// ---- how a path ends -----------------------------------------------------------------------------------------------------------------
const firing=definitions.find(row=>row.id==='ch1-firing-line');
const ended=(over={},rec={})=>({outcome:'success',choices:[],nodes:[{nodeId:'trader',flown:true,viaSuccess:true,hostiles:2,...rec}],...over});
const summaryOf=(result,over={})=>({definition:firing,paths:[{id:'P1',key:'',seed:{},result,end:endOf(result),tries:6,nofire:{}}],skipped:[],geometry:[],firedHails:new Set(Object.entries(firing.nodes).flatMap(([id,node])=>(node.hails??[]).map(hail=>id+':'+hail.id))),flagsSet:new Map(),wallMs:0,...over});
test('how a run ended: the mission not going on is told apart from a pilot who lost and from a harness that gave up',()=>{
  assert.equal(endOf(ended()).kind,'finished');
  assert.deepEqual(endOf(ended({},{viaSuccess:false})),{kind:'lost',at:['trader'],why:null});
  for(const cause of ['pilot','harness'])assert.equal(endOf(ended({error:'gave up',cause})).kind,'cut short');
  assert.equal(endOf(ended({error:'no choice could be taken',cause:'mission'})).kind,'stuck');
});
test('only a path the mission itself stops is a FAIL; a lost fight is a note about what was not heard, and a finished path passes',()=>{
  const status=result=>renderStoryboard(summaryOf(result),null);
  assert.equal(status(ended()).status,'PASS',JSON.stringify(status(ended()).reasons));
  const stuck=status(ended({error:'node trader still active after 500 s of flying',cause:'mission'}));
  assert.equal(stuck.status,'FAIL');assert.match(stuck.reasons[0],/P1 can't be finished in each of 6 tries/);
  const lost=status(ended({},{viaSuccess:false})),destroyed=status(ended({error:'the pilot was destroyed at trader',cause:'pilot'}));
  for(const row of [lost,destroyed])assert.equal(row.status,'WARN');
  assert.match(lost.markdown,/no judgement of the fight/);
});
test('a beat that had to happen and did not is a FAIL, and a hail nobody heard is a WARN',()=>{
  const beat=severity=>renderStoryboard(summaryOf({...ended(),tracker:{unfiredBeats:[{node:'trader',id:'ambush',severity,text:'unfired event trader/ambush'}]}}),null).status;
  assert.equal(beat('failure'),'FAIL');assert.equal(beat('warning'),'WARN');
  const deaf=renderStoryboard(summaryOf(ended(),{firedHails:new Set()}),null);
  assert.equal(deaf.status,'WARN');assert.ok(deaf.reasons.includes('an authored hail on a flown node never fired'));
});

// One quick run of a real mission through the real mission system: ch1-firing-line escorts Kettle Lamp past two raiders with an invulnerable Starfury.
const summary=runMission(firing,{definitions,quick:true});
test('real mission: the path is flown, the pilot who never fires is met too, and the storyboard renders every section',()=>{
  assert.equal(summary.paths.length,1);
  const [path]=summary.paths,rec=path.result.nodes.find(row=>row.nodeId==='trader');
  assert.ok(rec.flown&&rec.hostiles>0,'the escort node was flown');
  assert.ok(rec.pilotMin>0&&rec.pilotMin<=100&&Object.keys(rec.wards).length>0,'health for the arcs report');
  assert.ok(path.nofire.trader,'a no-fire run exists for the hostile node');
  assert.ok(['finished','lost','cut short','stuck'].includes(path.end.kind));assert.equal(path.tries,1,'quick: one try');
  assert.ok(arcProfile(summary).fights>=1);
  const rendered=renderStoryboard(summary,readCard(root,firing));
  for(const heading of ['## 1. Can each path be finished?','## 2. Beats that did not happen','## 3. Playscript','## 4. Seeds, flags and secret','## 5. Escalation','## 6. Forks'])assert.ok(rendered.markdown.includes(heading),heading);
  assert.match(rendered.markdown,/Not an arc sequel/);
  assert.ok(rendered.markdown.length<40000,'storyboard stays under 40 KB');
  // scripts/test.mjs reads this line of the index.
  assert.match(renderIndex([{id:firing.id,status:rendered.status,reasons:rendered.reasons,paths:1,skipped:0,wallMs:1000}]),/^- \*\*(PASS|WARN|FAIL)\*\* \[ch1-firing-line\]/m);
});

// ---- flags carried between missions ----------------------------------------------------------------------------------------------
const chrysalis=definitions.find(row=>row.id==='ch1-chrysalis');

test('static flags: 1.3 reads ch1.mordenPending, which 1.2 sets, so it is a seed with the value true',()=>{
  const rows=externalReads(chrysalis,definitions),morden=rows.find(row=>row.key==='flag:ch1.mordenPending');
  assert.ok(morden,'the Morden flag is an external read');
  assert.ok(morden.values.includes(true)&&morden.writers.includes('ch1-mind-war')&&morden.nodes.includes('opening'));
  assert.equal(morden.text,false,'an opening branch is a route read, not text');
  assert.ok(!rows.some(row=>row.key==='flag:ch1.mordenAnswer'),'a flag only this mission sets and nothing earlier writes is not a seed');
  assert.equal(seedLabel({'flag:ch1.mordenPending':true}),'ch1.mordenPending=true');
  assert.ok(missionReads(chrysalis).some(row=>row.flag==='ch1.mordenPending'&&row.where.startsWith('opening branch')));
});

test('flag seeding: the seeded run meets the Morden scene in 1.3 and the unseeded run does not (legs teleported for speed)',()=>{
  const fast={definitions,maxFlownSeconds:1};
  const plain=playStoryboardRun(chrysalis,fast),seeded=playStoryboardRun(chrysalis,{...fast,seed:{'flag:ch1.mordenPending':true}});
  assert.ok(!plain.nodes.some(rec=>rec.nodeId==='question'),'no Morden scene without the 1.2 flag');
  assert.ok(seeded.choices.some(choice=>choice.nodeId==='question'),'the seeded run reaches and answers Morden');
  assert.deepEqual(seeded.seed,{'flag:ch1.mordenPending':true});
  assert.ok(Object.hasOwn(seeded.flagsSet,'ch1.mordenAnswer'),'the answer flag is recorded as set by the path');
  assert.ok(seeded.nodes.some(rec=>rec.fallback),'a leg past the flown-time budget falls back to teleport with a note');
});

// ---- story threads -----------------------------------------------------------------------------------------------------------------
const threadsFixture=readFileSync(fileURLToPath(new URL('./storyboard/fixtures/threads-card.md',import.meta.url)),'utf8');
const flagEffect=(key,value=true)=>({type:'flag',key,value});
const fx=[
  {id:'fx-one',nodes:{a:{objective:{type:'choice'},branches:[{when:{flag:'fx.before',equals:true},next:'b'}],choices:[{id:'pay',next:'b',effects:[flagEffect('fx.paid'),flagEffect('fx.later'),flagEffect('fx.orphan')]}]},
    b:{objective:{type:'travel'},events:[{id:'wreck',trigger:{kind:'proximity',group:'wreck',distance:600},effects:[flagEffect('secret.fx.wreck')]}]}}},
  {id:'fx-two',nodes:{a:{objective:{type:'choice'},voices:[{speaker:'Fixer',text:'Paid.',when:{flag:'fx.paid',equals:true}}],choices:[{id:'go',next:'success',when:{flag:'fx.missing',equals:true}}]}}}
];

test('threads: the parser reads the json threads block and ignores the experience block',()=>{
  const block=parseThreadsBlock(threadsFixture);
  assert.equal(block.missionId,'fx-one');
  assert.equal(block.plants.length,3);
  assert.equal(block.secret.flag,'secret.fx.wreck');
  assert.equal(parseThreadsBlock('nothing'),null);
  assert.ok(parseThreadsBlock('```json threads\n{broken\n```').error);
});

test('threads: setups never paid off warn unless planned for chapter 4 or 5; payoffs with no setup fail; the secret is checked',()=>{
  const analysis=analyseThreads(fx,[{missionId:'fx-one',path:'fixture',threads:parseThreadsBlock(threadsFixture)}]);
  const level=flag=>analysis.neverPaid.find(row=>row.flag===flag)?.level;
  assert.equal(level('fx.orphan'),'WARN');
  assert.equal(level('fx.later'),'NOTE','a payoff planned for chapter 4 is a note');
  assert.equal(level('fx.paid'),undefined,'a voice line reads fx.paid');
  assert.ok(analysis.noSetup.some(row=>row.flag==='fx.missing'),'a flag read but never set fails');
  assert.ok(analysis.noSetup.some(row=>row.flag==='fx.before'));
  const card=analysis.cards[0];
  assert.ok(card.secret.proximity,'the secret flag is set by a proximity encounter event');
  assert.ok(card.problems.some(text=>/fx.before is not set by fx-zero/.test(text)));
  assert.equal(card.moment,'The beacon answers in a voice you know.');
  const rendered=renderThreads(analysis,{secretsFound:new Map([['secret.fx.wreck',[]]])});
  assert.equal(rendered.status,'FAIL');
  for(const text of ['## Payoffs with no setup (FAIL)','## Setups never paid off','**FAIL** `fx.missing`','**NOTE** `fx.later`','Not found by the bot'])assert.ok(rendered.markdown.includes(text),text);
});

test('threads on real content: the Morden flag is set in 1.2 and read in 1.3, and is neither unpaid nor unset',()=>{
  const analysis=analyseThreads(authored,[]);
  const morden=analysis.flags.get('ch1.mordenPending');
  assert.ok(morden.sets.some(row=>row.missionId==='ch1-mind-war')&&morden.reads.some(row=>row.missionId==='ch1-chrysalis'));
  assert.ok(!analysis.noSetup.some(row=>row.flag==='ch1.mordenPending')&&!analysis.neverPaid.some(row=>row.flag==='ch1.mordenPending'));
  assert.ok(analysis.flags.size>analysis.noSetup.length+analysis.neverPaid.length,'most flags are both set and read');
  assert.ok(renderThreads(analysis).markdown.includes('| `ch1.mordenPending` |'));
});

// ---- node kinds: a harmless set piece does not turn a travel leg into a fight -------------------------------------------------------
test('node kinds: a set-piece spawn on a travel leg is a flight leg; stealth and combat objectives are not',()=>{
  const setPiece={type:'spawn',group:'liner',systemId:'epsilon',position:[0,0,0],hostile:false,ships:[{hullId:'cargo',name:'Liner',role:'set-piece',invulnerable:true}]};
  assert.equal(nodeKind({enter:[setPiece],objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'}}),'leg');
  assert.equal(nodeKind({enter:[setPiece],objective:{type:'travel',systemId:'epsilon',position:[0,0,0]}}),'leg');
  assert.equal(nodeKind({objective:{type:'smuggle',cargo:'c',systemId:'epsilon',portId:'station',mustAvoidDetection:true}}),'stealth');
  assert.equal(nodeKind({objective:{type:'smuggle',cargo:'c',systemId:'epsilon',position:[0,0,0],radius:300,mustAvoidDetection:true}}),'leg','a run that ends in open space is flown');
  assert.equal(nodeKind({enter:[{...setPiece,hostile:true}],objective:{type:'destroy',group:'liner',systemId:'epsilon'}}),'fight');
  assert.equal(nodeKind({objective:{type:'wait',seconds:5}}),'plain');
  assert.equal(nodeKind(chrysalis.nodes.fetch),'leg','1.3 fetch is a leg');
});

test('a wait node of any length holds until it advances, and a node whose success and failure lead to the same place passes through',()=>{
  // The pier's standoff is a 60 s hold; with legs teleported for speed a long hold used to stop the run there.
  const pier=structuredClone(authored.find(item=>item.id==='side-pier'));pier.start='standoff';
  const held=playStoryboardRun(pier,{definitions:[...definitions.filter(item=>item.id!==pier.id),pier],maxFlownSeconds:1});
  assert.ok(pier.nodes.standoff.objective.seconds>30);assert.ok(!/standoff did not complete/.test(held.error??''),held.error);
  assert.ok(held.nodes.some(rec=>rec.nodeId==='vote'),'the run gets past the hold to the vote');
  // 5.4's descent escort (it replaced Objects at Rest's escort) with onFailure equal to onSuccess: a completed escort is a success, not a failure.
  const rest=structuredClone(authored.find(item=>item.id==='ch5-fall'));rest.start='descent';rest.nodes.descent.onFailure=rest.nodes.descent.onSuccess;rest.nodes.descent.enter=[rest.nodes.approach.enter.find(e=>e.group==='flagship'),...rest.nodes.descent.enter];// the flagship spawns in 'approach': bring it to the escort
  const through=playStoryboardRun(rest,{definitions:[...definitions.filter(item=>item.id!==rest.id),rest],maxFlownSeconds:300});
  const escort=through.nodes.find(rec=>rec.nodeId==='descent');
  assert.ok(escort,'the escort node was played');assert.equal(escort.outcome,'success');assert.ok(escort.viaSuccess,'counted as passing through');
});

test('a scan node is flown to its target and held until the scan completes, and a teleported scan is held too',()=>{
  const scan={id:'scan-trial',version:1,brief:{job:'Scan a wreck.',success:'The scan completes.',failure:'The scan is broken off.',risks:[],recommend:'Any ship'},kind:'campaign',title:'A scan',contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A wreck lies out there.',stakes:'The scan data.',requirements:{},start:'look',rewards:{credits:50},nodes:{
    look:{title:'Look',text:'Wait for the wreck.',objective:{type:'wait',seconds:2},enter:[{type:'spawn',group:'wreck',systemId:'epsilon',position:[2500,0,2500],ships:[{hullId:'frazi',name:'Wreck',role:'freighter',disabled:true}],hostile:false}],onSuccess:'scan',onFailure:'failure',timeout:60},
    scan:{title:'Scan',text:'Scan the wreck.',objective:{type:'scan',group:'wreck',systemId:'epsilon',radius:400,duration:12,maxSpeed:30},onSuccess:'success',onFailure:'failure',timeout:300}}};
  assert.equal(nodeKind(scan.nodes.scan),'leg','a scan with nothing spawned in its own node is still flown');
  const defs=[...definitions.filter(item=>item.id!==scan.id),scan];
  const flown=playStoryboardRun(scan,{definitions:defs,maxFlownSeconds:400});
  assert.equal(flown.error,undefined);assert.equal(flown.outcome,'success');
  const rec=flown.nodes.find(row=>row.nodeId==='scan');assert.ok(rec.flown&&rec.seconds>=12,'the scan took its duration, flown ('+rec.seconds+' s)');
  // Flown-time budget used up: the node is teleported, and the hold still lets the scan finish.
  const teleported=playStoryboardRun(scan,{definitions:defs,maxFlownSeconds:0});
  assert.equal(teleported.error,undefined);assert.equal(teleported.outcome,'success');
});

// ---- escalation and forks -------------------------------------------------------------------------------------------------------------
const profileSummary=(id,{kind='arc',completed=[],fights})=>({definition:{id,kind,requirements:{completed},nodes:Object.fromEntries(fights.map((f,i)=>['f'+i,{enter:[{type:'spawn',hostile:true,ships:[{hullId:'salt-jackal',tier:f.tier??'standard',count:f.hostiles}]}]}]))},
  geometry:fights.map((f,i)=>({nodeId:'f'+i,groups:[{hostile:true,durability:100,count:f.hostiles}]})),
  paths:[{result:{nodes:fights.map((f,i)=>({nodeId:'f'+i,flown:true,hostiles:f.hostiles,pilotMin:f.pilot??80,wards:{w:{min:f.ward??60}}}))}}]});
test('escalation: a sequel must be harder on one measure and easier on none; it is skipped when the prior mission was not played',()=>{
  const a=profileSummary('arc-a',{fights:[{hostiles:2}]});
  assert.deepEqual(arcProfile(a),{hostiles:2,strength:200,tier:1,fights:1,healthLeft:60});
  const harder=profileSummary('arc-b',{completed:['arc-a'],fights:[{hostiles:2},{hostiles:2}]});
  const same=profileSummary('arc-b',{completed:['arc-a'],fights:[{hostiles:2}]});
  const mixed=profileSummary('arc-b',{completed:['arc-a'],fights:[{hostiles:3,tier:'green',ward:90}]});
  assert.equal(escalation([a,harder]).get('arc-b')[0].flag,null);
  assert.match(escalation([a,same]).get('arc-b')[0].flag,/^does not escalate: arc-b is not harder than arc-a on any measure/);
  assert.match(escalation([a,mixed]).get('arc-b')[0].flag,/harder on hostile ships, hostile strength.* but easier on mean hostile tier, lowest pilot or ward health/);
  assert.match(escalation([harder]).get('arc-b')[0].skipped,/arc-a was not storyboarded in this invocation/);
  assert.match(escalation([profileSummary('arc-a',{kind:'side',fights:[{hostiles:1}]}),harder]).get('arc-b')[0].skipped,/not an arc/);
  assert.equal(compareProfiles({hostiles:1,strength:100,tier:1,fights:1,healthLeft:50},{hostiles:1,strength:100,tier:1,fights:1,healthLeft:47}).rows.at(-1).verdict,'same','health within 5 points is noise');
  const rendered=renderStoryboard({...summaryOf(ended()),definition:{...firing,kind:'arc',requirements:{completed:['arc-a']}}},null,{escalation:escalation([a,same]).get('arc-b')});
  assert.match(rendered.markdown,/## 5\. Escalation[\s\S]*\*\*WARN\*\* does not escalate/);
  assert.ok(rendered.reasons.some(text=>/^does not escalate/.test(text)));
});

test('forks: options to the same next node that differ only in unread flags play the same; a read flag, an effect or another next node is distinct',()=>{
  const node=choices=>({id:'fx',nodes:{fork:{objective:{type:'choice'},choices}}});
  const choice=(id,next,effects=[],pull='order')=>({id,label:id,next,pull,effects});
  const flagOn=(key,value)=>({type:'flag',key,value});
  const same=forkRows(node([choice('a','x',[flagOn('fx.k','a')]),choice('b','x',[flagOn('fx.k','b')],'ambition')]),{flagRead:()=>false});
  assert.equal(same[0].pairs[0].verdict,'same');assert.match(same[0].flags[0],/^fork options play the same at fork: `a` and `b` both go to `x`.*`fx.k`.*never read \(only the pull differs\)/);
  assert.equal(forkRows(node([choice('a','x',[flagOn('fx.k','a')]),choice('b','x',[flagOn('fx.k','b')])]),{flagRead:key=>key==='fx.k'})[0].pairs[0].verdict,'distinct');
  assert.equal(forkRows(node([choice('a','x',[{type:'credits',amount:400}]),choice('b','x')]),{flagRead:()=>false})[0].pairs[0].verdict,'distinct');
  assert.equal(forkRows(node([choice('a','x'),choice('b','y')]),{flagRead:()=>false})[0].pairs[0].verdict,'distinct');
  // Real content: Quiet Cargo's whisper sends the two options to different nodes; every authored fork is checked without error.
  const read=threadsFlagRead(analyseThreads(authored,[]));
  const quiet=forkRows(authored.find(row=>row.id==='ranger-quiet-cargo'),{flagRead:read}).find(row=>row.nodeId==='whisper');
  assert.ok(quiet.pairs.every(pair=>pair.verdict==='distinct'),JSON.stringify(quiet.pairs));
  assert.ok(read('rangers.quietCargo'),'Long Watch reads the Quiet Cargo flag');
  const all=authored.flatMap(definition=>forkRows(definition,{flagRead:read}));
  assert.ok(all.length>20&&all.every(row=>row.pairs.length>=1));
});

test('the pilot brakes out of a circle round the marker, and never while it hides beneath a ship',()=>{
  const fly=hiding=>{const rec={};return Array.from({length:60},(_,i)=>circles(rec,{goal:'here',gap:1000,facing:1.5,t:i*.25,hiding})).some(Boolean);};
  assert.equal(fly(false),true);assert.equal(fly(true),false);
  const rec={};assert.ok(!Array.from({length:60},(_,i)=>circles(rec,{goal:'here',gap:5000-i*30,facing:1.5,t:i*.25})).some(Boolean),'a pilot who gains on it');
});
