// Mission storyboard (tools/reports/mission-storyboard.mjs): card parsing and the PASS/FAIL logic, the geometry facts (synthetic and for one
// real mission) and one quick real run through the real entry points. Relations only, no tuning numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parseExperienceBlock,evaluateExperience,cardSummary} from './storyboard/card.mjs';
import {geometryFacts,SENSOR_RANGE,hullWeapon} from './storyboard/geometry.mjs';
import {runMission} from './storyboard/analysis.mjs';
import {renderStoryboard,renderIndex} from './storyboard/render.mjs';
import {definitions} from '../../packages/sim/mission-autoplay-support.mjs';
import {circles,playStoryboardRun,nodeKind,createRecorder} from './storyboard/run.mjs';

test('a staged fighter disabled on the release tick counts as a hostile',()=>{
  const ship={id:'wing',name:'Fighter',missionEntity:true,missionHostile:false,hull:10};
  const world={traffic:[ship],impacts:[]},pilot={id:'captain',hull:10};
  const recorder=createRecorder(null,pilot,{});
  recorder.sample({},0,null,world);
  Object.assign(ship,{missionHostile:true,disabled:true,hull:2});
  world.impacts.push({id:'shot',layer:'hull',targetId:ship.id,ownerId:pilot.id});
  recorder.sample({},1,null,world);
  assert.equal(recorder.tally.disables.player,1);
});
test('a ship the script ends long after a stray shot is not laid at the shooter’s door; a fresh hit still is',()=>{
  const end=(gap,extra={})=>{
    const ship={id:'ward',name:'Night Scale',missionEntity:true,missionGroup:'ward',missionHostile:false,hull:90},world={traffic:[ship],impacts:[]},recorder=createRecorder(null,{id:'captain',hull:10},{});
    recorder.sample({},0,null,world);
    world.impacts.push({id:'shot',layer:'hull',targetId:ship.id,ownerId:'captain'});ship.hull=85;recorder.sample({},1,null,world);
    Object.assign(ship,{hull:0,destroyed:true,...extra});recorder.sample({},1+gap,null,world);recorder.finish?.();
    return recorder.tally.downed.ward;
  };
  assert.equal(end(30).player,0);assert.equal(end(30).unknown,1);
  assert.equal(end(.1).player,1);assert.equal(end(30,{finisherId:'captain'}).player,1,'the engine’s own record of who finished a ship comes first');
});
import {externalReads,missionReads,seedLabel} from './storyboard/flags.mjs';
import {parseThreadsBlock} from './storyboard/card.mjs';
import {analyseThreads,renderThreads,readThreadCards} from './storyboard/threads.mjs';
import {nodeMeasure,runWarnings,groupScore,agencyRows,variantRngSeed,BASE_RNG_SEED} from './storyboard/analysis.mjs';
import {missionDefinitions as authored} from '../../content/missions/index.mjs';
import {chapterFit,pilotRows,knownGapsOf} from './storyboard/pilots.mjs';
import {MERIDIAN_REFIT} from '../../packages/sim/benchmark-loadouts.mjs';
import {legacyMissionIds,isStrict} from './storyboard/card.mjs';
import {arcProfile,compareProfiles,escalation} from './storyboard/arcs.mjs';
import {forkRows,threadsFlagRead} from './storyboard/forks.mjs';
import {readCard} from './storyboard/card.mjs';
const root=fileURLToPath(new URL('../..',import.meta.url));

test('the independent Zagros arc exposes its experience and story threads alongside chapter cards',()=>{
  const arc=authored.find(d=>d.id==='convoy-zagros'),chapter=authored.find(d=>d.id==='ch2-geometry');
  const card=readCard(root,arc);
  assert.equal(card.block.missionId,arc.id);
  assert.deepEqual(Object.keys(card.block.nodes).sort(),Object.keys(arc.nodes).sort());
  assert.equal(readCard(root,chapter).block.missionId,chapter.id);
  assert.equal(readThreadCards(root,[arc])[0].threads.memorableMoment,card.threads.memorableMoment);
});

const fixture=readFileSync(fileURLToPath(new URL('./storyboard/fixtures/sample-card.md',import.meta.url)),'utf8');
const measure=(over={})=>({outcome:'success',seconds:30,firstContactSeconds:5,deadAirSeconds:2,hostiles:2,kills:{player:2,friendly:0,hostile:0,unknown:0},disables:{player:0,friendly:0,hostile:0,unknown:0},...over});

test('parses the json experience block and ignores other text',()=>{
  const block=parseExperienceBlock(fixture);
  assert.equal(block.missionId,'ch1-firing-line');
  assert.deepEqual(block.nodes.trader.firstContactSeconds,[0,60]);
  assert.equal(parseExperienceBlock('no block here'),null);
  assert.ok(parseExperienceBlock('```json experience\n{broken\n```').error);
});

test('expectations: PASS, FAIL and SKIP per node and field',()=>{
  const block=parseExperienceBlock(fixture);
  const good={trader:{solo:[measure()],nofire:[measure({outcome:'failure'})]}};
  const rows=evaluateExperience(block,good,'ch1-firing-line');
  const level=(nodeId,field)=>rows.find(row=>row.nodeId===nodeId&&row.field===field).level;
  for(const field of ['withoutPlayer','withPlayer','firstContactSeconds','threatOwner'])assert.equal(level('trader',field),'PASS',field);
  assert.equal(level('elsewhere','withPlayer'),'SKIP','a node no run reached is skipped, not failed');
  assert.match(cardSummary(rows),/pass/);
  // Each field fails when the measure breaks it.
  const bad={trader:{solo:[measure({outcome:'failure',firstContactSeconds:90,deadAirSeconds:45,seconds:500,kills:{player:0,friendly:3,hostile:0,unknown:0}})],nofire:[measure({outcome:'success'})]}};
  const failed=evaluateExperience(block,bad,'ch1-firing-line');
  for(const field of ['withoutPlayer','withPlayer','firstContactSeconds','threatOwner'])assert.equal(failed.find(row=>row.nodeId==='trader'&&row.field===field).level,'FAIL',field);
  // null window means no contact expected; any contact fails it.
  const none=evaluateExperience({nodes:{n:{firstContactSeconds:null}}},{n:{solo:[measure({firstContactSeconds:12})],nofire:[]}});
  assert.equal(none[0].level,'FAIL');
  assert.equal(evaluateExperience({nodes:{n:{firstContactSeconds:null}}},{n:{solo:[measure({firstContactSeconds:null})],nofire:[]}})[0].level,'PASS');
  assert.equal(evaluateExperience(null,{}),null,'no card');
});

test('geometry: a friendly inside sensor range of a hostile that attacks the ward is flagged, one outside is not',()=>{
  const snapshot=friendlyAt=>({nodeId:'n',player:{x:0,y:0,z:0,docked:false,cruise:300,how:'continuing'},marker:{x:0,y:0,z:1000},groups:[
    {group:'ward',hullId:'cargo',count:1,hostile:false,ward:true,invulnerable:false,position:[0,0,1000],attackGroup:null,route:null},
    {group:'raiders',hullId:'salt-jackal',count:2,hostile:true,ward:false,invulnerable:false,position:[0,0,2400],attackGroup:'ward',route:null},
    {group:'navy',hullId:'starfury',count:1,hostile:false,ward:false,invulnerable:true,position:[0,0,2400+friendlyAt],attackGroup:null,route:null}]});
  const inside=geometryFacts(snapshot(SENSOR_RANGE-500)),outside=geometryFacts(snapshot(SENSOR_RANGE+500));
  assert.ok(inside.flags.some(text=>/navy starts inside sensor range/.test(text)));
  assert.ok(!outside.flags.some(text=>/navy starts inside sensor range/.test(text)));
  // The raiders start 1400 m from the ward and the player is 1000 m from it: the player is closer, so no race flag.
  assert.ok(!inside.flags.some(text=>/closer to its target/.test(text)));
  const far=geometryFacts({...snapshot(0),player:{x:0,y:0,z:-5000,docked:false,cruise:300}});
  assert.ok(far.flags.some(text=>/closer to its target/.test(text)),'a hostile nearer its target than the player is flagged');
  assert.ok(hullWeapon('salt-jackal').range>0&&hullWeapon('cargo')===null);
});

// One quick run of a real mission through the real mission system: ch1-firing-line escorts Kettle Lamp past two raiders with an invulnerable Starfury.
const definition=definitions.find(row=>row.id==='ch1-firing-line');
const summary=runMission(definition,{definitions,quick:true});

test('real mission: geometry facts agree with the content and the flags follow the distances',()=>{
  const facts=summary.geometry.find(row=>row.nodeId==='trader');
  assert.ok(facts,'the escort node has geometry');
  const entry=Object.fromEntries(facts.groups.map(group=>[group.group,group]));
  assert.ok(entry.kettle.ward&&entry.kettle.systemId==='epsilon');
  assert.equal(entry['low-ember'].systemId,'new_harbor');
  assert.ok(!entry['lane-jackals']&&!entry['garibaldi-fury'],'the ambush is absent at node entry');
  // The two groups spawn together after rendezvous. Compare their authored
  // positions without assuming a fixed pilot position when the event fires.
  const ambush=definition.nodes.trader.events.find(event=>event.id==='ambush');
  assert.equal(ambush.following,'rendezvous');
  const arrivals=ambush.effects.filter(effect=>effect.type==='spawn').map(effect=>({
    ...effect,hullId:effect.ships[0].hullId,invulnerable:effect.ships.some(ship=>ship.invulnerable)
  }));
  assert.ok(arrivals.every(group=>group.systemId===entry.kettle.systemId));
  const wave=geometryFacts({nodeId:'trader',flown:false,groups:[entry.kettle,...arrivals]});
  const groups=Object.fromEntries(wave.groups.map(group=>[group.group,group]));
  assert.ok(groups['lane-jackals'].hostile&&groups['garibaldi-fury'].invulnerable);
  assert.equal(wave.pairs.length,6);
  const d=(a,b)=>Math.hypot(...a.position.map((v,i)=>v-b.position[i]));
  const hostileToFriend=d(groups['lane-jackals'],groups['garibaldi-fury']);
  assert.equal(wave.flags.some(text=>/garibaldi-fury starts inside sensor range/.test(text)),hostileToFriend<=SENSOR_RANGE);
  assert.ok(wave.lines.some(line=>/Salvaged particle cannon/.test(line)),'hostile weapon named');
});

test('real mission: both policies ran, the agency table reads them and the storyboard renders every section',()=>{
  assert.equal(summary.paths.length,1);
  const path=summary.paths[0];
  assert.ok(path.result.nodes.some(rec=>rec.flown&&rec.nodeId==='trader'),'the escort node was flown');
  assert.ok(path.nofire.trader,'a no-fire run exists for the hostile node');
  const row=summary.agency.find(entry=>entry.nodeId==='trader');
  assert.ok(row.solo&&row.nofire);
  // The player-does-not-matter flag is exactly the no-fire success (or NPC kills dominating).
  assert.equal(row.flags.some(text=>/does not matter/.test(text)),row.nofire.outcome==='success'||(row.total>0&&row.friendly*2>=row.total));
  assert.ok(summary.measures.trader.nofire[0].wards&&Object.keys(summary.measures.trader.nofire[0].wards).length>0,'ward health measured');
  const rendered=renderStoryboard(summary,null);
  for(const heading of ['## 1. Geometry facts','## 2. Timelines','## 3. Agency check','## 4. Playscript','## 5. Expectations'])assert.ok(rendered.markdown.includes(heading),heading);
  assert.match(rendered.markdown,/no design card/);
  assert.ok(rendered.markdown.length<40000,'storyboard stays under 40 KB');
  assert.ok(['PASS','WARN','FAIL'].includes(rendered.status));
  // With a card, the expectations section prints one line per node and field.
  const withCard=renderStoryboard(summary,{path:'fixture',block:parseExperienceBlock(fixture)});
  assert.match(withCard.markdown,/- (PASS|FAIL) `trader` withoutPlayer:/);
  assert.match(withCard.markdown,/- SKIP `elsewhere` withPlayer:/);
  assert.match(renderIndex([{id:definition.id,status:rendered.status,reasons:rendered.reasons,paths:1,skipped:0,card:'no design card',wallMs:1000}]),/ch1-firing-line/);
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

test('jump time: a flown leg through the gates records travel, and dead air leaves it out',()=>{
  const result=playStoryboardRun(chrysalis,{definitions,maxFlownSeconds:900});
  const legs=result.nodes.filter(rec=>rec.flown&&rec.leg);
  assert.ok(legs.length>0,'the travel and dock legs are flown');
  const jumped=legs.filter(rec=>rec.travelSeconds>1);
  assert.ok(jumped.length>0,'at least one leg crossed a gate');
  assert.ok(result.travelSeconds>0);
  for(const rec of jumped){
    const m=nodeMeasure(result,rec),plain=result.tracker.nodes.find(node=>node.nodeId===rec.nodeId);
    assert.ok(m.deadAirSeconds<=Math.max(0,plain.seconds-rec.travelSeconds)+1,rec.nodeId+': dead air '+m.deadAirSeconds+' s cannot exceed the time outside jumps');
    assert.ok(m.deadAirSeconds<=plain.deadAirSeconds,rec.nodeId+': leaving jumps out never adds dead air');
  }
  assert.ok(runWarnings(result).every(text=>!/dead air/.test(text)||result.quiet.warnings.includes(text)),'dead-air warnings come from the quiet tracker');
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

// ---- friendly-helper flag --------------------------------------------------------------------------------------------------------
test('friendly helper: an invulnerable support ship with no kills is a note; one that scores kills stays a flag',()=>{
  const snapshot={nodeId:'n',flown:true,player:{x:0,y:0,z:0,docked:false,cruise:300,how:'continuing'},marker:{x:0,y:0,z:1000},groups:[
    {group:'ward',hullId:'cargo',count:1,hostile:false,ward:true,invulnerable:false,position:[0,0,1000],attackGroup:null,route:null},
    {group:'raiders',hullId:'salt-jackal',count:2,hostile:true,ward:false,invulnerable:false,position:[0,0,2400],attackGroup:'ward',route:null},
    {group:'navy',hullId:'starfury',count:1,hostile:false,ward:false,invulnerable:true,position:[0,0,3400],attackGroup:null,route:null}]};
  const facts=geometryFacts(snapshot);
  assert.ok(facts.helpers.some(row=>row.group==='navy'&&row.invulnerable));
  const fake=byGroup=>({definition:{id:'fx',version:1,title:'fx',contact:{systemId:'epsilon',portId:'station'},premise:'',nodes:{n:{objective:{type:'escort'}}}},
    paths:[],skipped:[],geometry:[facts],agency:[],firedHails:new Set(),wallMs:0,measures:{n:{solo:[measure({byGroup})],nofire:[]}}});
  assert.equal(groupScore(fake({navy:{kills:1,disables:0}}).measures,'n','navy'),1);
  const quiet=renderStoryboard(fake({}),null),busy=renderStoryboard(fake({navy:{kills:2,disables:1}}),null);
  assert.match(quiet.markdown,/- NOTE \[n\] navy starts inside sensor range.*Downgraded/);
  assert.ok(!quiet.reasons.some(text=>/navy starts inside/.test(text)),'the note does not warn');
  assert.match(busy.markdown,/\*\*FLAG\*\* \[n\] navy starts inside sensor range.*scored 3 kills and disables/);
  assert.equal(busy.status,'WARN');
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

// ---- seed variants: a fight verdict is not one sample -----------------------------------------------------------------------------
const fightMeasure=(outcome,extra={})=>({nodeId:'fight',policy:'solo',outcome,lost:false,hostiles:2,kills:{},disables:{},wards:{ward:{min:outcome==='success'?35:0}},seconds:100,deadAirSeconds:5,firstContactSeconds:3,path:'P1',...extra});
const withVariants=(outcomes)=>({fight:{solo:[fightMeasure('failure')],nofire:[],variants:[{pathId:'P1',runs:outcomes.map((outcome,index)=>({...fightMeasure(outcome),variant:index+1}))}]}});
test('variants: a fight lost in every seed variant is unwinnable, a mixed result is a knife edge, no replay keeps the old text',()=>{
  const [all]=agencyRows(withVariants(['failure','failure','failure']));
  assert.ok(all.flags.some(text=>/^unwinnable/.test(text)&&/3 of 3 seed variants/.test(text)),all.flags.join('|'));
  const [mixed]=agencyRows(withVariants(['failure','success','failure']));
  assert.ok(mixed.flags.some(text=>/^knife edge/.test(text)&&/won 1 of 3/.test(text)),mixed.flags.join('|'));
  assert.ok(!mixed.flags.some(text=>/^unwinnable/.test(text)));
  const [none]=agencyRows({fight:{solo:[fightMeasure('failure')],nofire:[]}});
  assert.ok(none.flags.some(text=>/^unwinnable: the solo pilot failed the node in 1 of 1 runs$/.test(text)));
  // Rendered: unwinnable is a FAIL, a knife edge a WARN with the variant line.
  const fixtureDefinition=definitions.find(row=>row.id==='ch1-firing-line');
  const base={definition:fixtureDefinition,paths:[],skipped:[],geometry:[],firedHails:new Set(),flagsSet:new Map(),wallMs:0};
  const render=outcomes=>{const measures=withVariants(outcomes);return renderStoryboard({...base,measures,agency:agencyRows(measures)},null);};
  assert.equal(render(['failure','failure']).status,'FAIL');
  const warned=render(['success','failure']);
  assert.equal(warned.status,'WARN');
  assert.ok(warned.markdown.includes('Seed variants, node `fight` (path P1): won 1 of 2; ward lowest health 0-35%'),warned.markdown.slice(-600));
});
test('variants: a card limit missed on the base seed is a WARN when a variant meets it, a FAIL when none does',()=>{
  const block={nodes:{fight:{wardFloor:.3}}};
  const run=wardFinal=>fightMeasure('success',{wardFinal});
  const rows=variantRuns=>evaluateExperience(block,{fight:{solo:[run(29)],nofire:[],variants:[{pathId:'P1',runs:variantRuns.map(run)}]}},undefined);
  const [warn]=rows([60,20]);
  assert.equal(warn.level,'WARN');assert.match(warn.text,/1 of 2 seed variants/);
  assert.equal(rows([10,20])[0].level,'FAIL');
  assert.equal(evaluateExperience(block,{fight:{solo:[run(29)],nofire:[]}},undefined)[0].level,'FAIL');
  assert.equal(evaluateExperience(block,{fight:{solo:[run(50)],nofire:[],variants:[]}},undefined)[0].level,'PASS');
});
test('variants: seeds are deterministic and differ from the base seed',()=>{
  const seeds=[1,2,3,4,5].map(variantRngSeed);
  assert.equal(new Set([BASE_RNG_SEED,...seeds]).size,6);
  assert.deepEqual(seeds,[1,2,3,4,5].map(variantRngSeed));
});

test('agency: a card that expects success without firing (an outrun job) drops the "player does not matter" flag, other nodes keep it',()=>{
  const measures={chase:{solo:[fightMeasure('success',{nodeId:'chase'})],nofire:[fightMeasure('success',{nodeId:'chase',policy:'nofire'})]}};
  const [plain]=agencyRows(measures);
  assert.ok(plain.flags.some(text=>/^player does not matter: the node succeeds/.test(text)),plain.flags.join('|'));
  const [carded]=agencyRows(measures,new Set(['chase']));
  assert.ok(!carded.flags.some(text=>/does not matter/.test(text)),carded.flags.join('|'));
  const [other]=agencyRows(measures,new Set(['elsewhere']));
  assert.ok(other.flags.some(text=>/does not matter/.test(text)));
});
// ---- second pilot, strict rules, new card fields, escalation and forks (2026-12-11) -----------------------------------------------

test('chapter fit: chapters 1 to 3 fly the chapter\'s first realistic ship, 4 and 5 the White Star, no chapter the Meridian',()=>{
  assert.deepEqual(chapterFit(1),{loadout:null,rank:0},'chapter 1 is the starter Meridian');
  assert.deepEqual(chapterFit(3),{loadout:'frazi-retrofit',rank:0});
  assert.deepEqual(chapterFit(2),{loadout:MERIDIAN_REFIT,rank:0});
  assert.deepEqual(chapterFit(5),{loadout:'white-star-ranger',rank:3});
  assert.deepEqual(chapterFit(undefined),{loadout:null,rank:0});
});

const humanRow=(win,runs=3)=>({runs,win,left:win?.6:null,ttk:win?40:null,fought:true});
const firing=definitions.find(row=>row.id==='ch1-firing-line');
const pilotSummary=(soloOutcome,staging,gate)=>{
  const measures={trader:{solo:[fightMeasure(soloOutcome,{nodeId:'trader'})],nofire:[fightMeasure('failure',{nodeId:'trader',policy:'nofire'})]}};
  return {definition:firing,paths:[],skipped:[],geometry:[],firedHails:new Set(),flagsSet:new Map(),wallMs:0,measures,agency:agencyRows(measures),
    human:{loadout:'meridian-courier',rank:0,seeds:3,aimer:'two',errors:[],wallMs:0,nodes:{trader:{staging,gate}}}};
};
const firingCard=nodes=>({path:'fixture',block:{missionId:'ch1-firing-line',nodes}});
test('bots disagree: solo wins but the human model wins under 30% from a start, or the reverse; a WARN and never a reason to stop a merge, a known gap is a note',()=>{
  const low=pilotSummary('success',humanRow(1),humanRow(0));
  const [row]=pilotRows(firing,low.measures,low.human);
  assert.match(row.flag,/^bots disagree at trader: the solo bot won 1 of 1 runs, the human model won 0% from the gate/);
  assert.equal(pilotRows(firing,low.measures,{...low.human,nodes:{trader:{staging:humanRow(2/3),gate:humanRow(1/3)}}})[0].flag,null,'33% and 67% agree with a solo win');
  const reverse=pilotSummary('failure',humanRow(1),humanRow(2/3));
  assert.match(pilotRows(firing,reverse.measures,reverse.human)[0].flag,/solo bot failed 1 of 1 runs, the human model won 100% from the staging/);
  assert.equal(pilotRows(firing,low.measures,{...low.human,nodes:{trader:{staging:{...humanRow(0),fought:false}}}})[0].flag,null,'a node with no live hostile is no fight');
  const card=firingCard({trader:{withPlayer:'success'}});
  const strict=renderStoryboard(low,card,{strict:true}),legacy=renderStoryboard(low,card,{strict:false});
  assert.equal(strict.status,'WARN');assert.ok(strict.reasons.some(text=>/^bots disagree at trader/.test(text)));
  assert.equal(legacy.status,'WARN');
  assert.match(strict.markdown,/## 3c\. Second pilot \(human model\)/);
  assert.match(strict.markdown,/\| trader \| won 1 run\(s\) \| 100% \(3 of 3\) \| 0% \(0 of 3\) \|/);
  const gap=renderStoryboard(low,firingCard({trader:{withPlayer:'success',knownGap:'waits for a better pilot model'}}),{strict:true});
  assert.ok(!gap.reasons.some(text=>/bots disagree/.test(text)),'a known gap does not count');
  assert.match(gap.markdown,/- NOTE bots disagree at trader.*Known gap \(card\): waits for a better pilot model/);
  assert.deepEqual(knownGapsOf({nodes:{a:{knownGap:'x'},b:{}}}),{a:'x'});
  assert.match(renderStoryboard({...low,human:null},card).markdown,/Not measured/);
});

test('strict rules: the legacy list names authored missions; a missing card is a FAIL in strict mode and a WARN otherwise',()=>{
  const legacy=legacyMissionIds(),ids=new Set(authored.map(row=>row.id));
  assert.ok(legacy.size>=40);
  for(const id of legacy)assert.ok(ids.has(id),id+' is an authored mission');
  assert.equal(isStrict('ch1-firing-line',{legacy}),false);
  assert.equal(isStrict('ch1-firing-line',{legacy,strict:true}),true);
  assert.equal(isStrict('a-new-mission',{legacy}),true);
  const plain=pilotSummary('success',humanRow(1),humanRow(1));
  const strict=renderStoryboard(plain,null,{strict:true}),legacyRun=renderStoryboard(plain,null);
  assert.equal(strict.status,'FAIL');assert.ok(strict.reasons.some(text=>/^no design card .*a new mission needs one/.test(text)));
  assert.equal(legacyRun.status,'WARN');assert.ok(legacyRun.reasons.some(text=>/^no design card/.test(text)));
  assert.equal(renderStoryboard(plain,firingCard({trader:{withPlayer:'success'}}),{strict:true}).status,'PASS','a card and agreeing pilots pass');
});

test('card fields: a time limit in a card counts for nothing; wardFloor at node success and objectiveDownedBy player',()=>{
  const at=(field,value,over)=>evaluateExperience({nodes:{n:{[field]:value}}},{n:{solo:[measure(over)],nofire:[]}})[0];
  for(const field of ['minSeconds','maxSeconds','maxDeadAirSeconds'])assert.equal(at(field,1),undefined);
  assert.equal(at('wardFloor',.5,{wardFinal:62}).level,'PASS');
  assert.equal(at('wardFloor',.5,{wardFinal:35}).level,'FAIL');
  assert.equal(at('wardFloor',.5,{wardFinal:10,outcome:'failure'}).level,'SKIP','a failed node is withPlayer\'s business');
  assert.equal(at('wardFloor',.5,{wardFinal:null}).level,'SKIP','no ward');
  const downed=(player,friendly)=>({objectiveGroups:['raiders'],downed:{raiders:{player,friendly,hostile:0,unknown:0},ward:{player:0,friendly:0,hostile:1,unknown:0}}});
  assert.equal(at('objectiveDownedBy','player',downed(2,0)).level,'PASS');
  const npc=at('objectiveDownedBy','player',downed(1,1));
  assert.equal(npc.level,'FAIL');assert.match(npc.text,/downed 1 of 2 objective ships \(raiders\); 1 by NPCs/);
  assert.equal(at('objectiveDownedBy','player',downed(0,0)).level,'FAIL','nothing downed is not the player\'s doing');
  assert.equal(at('objectiveDownedBy','player',{objectiveGroups:[]}).level,'SKIP','an escort node has no objective group');
  // A knife edge on the ward floor prints the spread in percent.
  const variants=evaluateExperience({nodes:{n:{wardFloor:.5}}},{n:{solo:[measure({wardFinal:30})],nofire:[],variants:[{pathId:'P1',runs:[measure({wardFinal:70}),measure({wardFinal:20})]}]}})[0];
  assert.equal(variants.level,'WARN');assert.match(variants.text,/20-70% over the variants/);
});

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
  const rendered=renderStoryboard({...pilotSummary('success',humanRow(1),humanRow(1)),definition:{...firing,kind:'arc',requirements:{completed:['arc-a']}}},null,{escalation:escalation([a,same]).get('arc-b')});
  assert.match(rendered.markdown,/## 7\. Escalation[\s\S]*\*\*WARN\*\* does not escalate/);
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

// Real content through the real entry points: 1.1's escort measured by the human model too (one seed per start), and the recorder's downs.
const firingHuman=runMission(firing,{definitions,quick:true,humanSeeds:1});
test('real mission: the human model measures 1.1\'s escort from the staging point and the gate, and the solo run records downs and the pilot\'s health',()=>{
  const trader=firingHuman.human.nodes.trader;
  assert.ok(trader?.staging&&trader?.gate,JSON.stringify(firingHuman.human));
  for(const row of [trader.staging,trader.gate])assert.ok(row.runs===1&&row.win>=0&&row.win<=1);
  const [row]=pilotRows(firing,firingHuman.measures,firingHuman.human);
  assert.equal(row.nodeId,'trader');assert.equal(row.reached,true);
  const solo=firingHuman.measures.trader.solo[0],kills=Object.values(solo.kills).reduce((a,b)=>a+b,0)+Object.values(solo.disables).reduce((a,b)=>a+b,0);
  const downs=Object.values(solo.downed['lane-jackals']??{}).reduce((a,b)=>a+b,0);
  assert.ok(downs<=solo.hostiles&&(kills===0||downs>0),'downs '+downs+', kills and disables '+kills);
  assert.ok(solo.pilotMin>0&&solo.pilotMin<=100);
  assert.ok(Number.isFinite(solo.wardFinal),'the escorted ward has a final health');
  assert.ok(arcProfile(firingHuman).fights>=1);
  const rendered=renderStoryboard(firingHuman,readCard(root,firing),{strict:false});
  for(const heading of ['## 3c. Second pilot','## 7. Escalation','## 8. Forks','## What this decides'])assert.ok(rendered.markdown.includes(heading),heading);
  assert.match(rendered.markdown,/Not an arc sequel/);
});

test('the pilot brakes out of a circle round the marker, and never while it hides beneath a ship',()=>{
  const fly=hiding=>{const rec={};return Array.from({length:60},(_,i)=>circles(rec,{goal:'here',gap:1000,facing:1.5,t:i*.25,hiding})).some(Boolean);};
  assert.equal(fly(false),true);assert.equal(fly(true),false);
  const rec={};assert.ok(!Array.from({length:60},(_,i)=>circles(rec,{goal:'here',gap:5000-i*30,facing:1.5,t:i*.25})).some(Boolean),'a pilot who gains on it');
});
