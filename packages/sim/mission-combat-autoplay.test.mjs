// Mission combat autoplay. Every mission with an escort, destroy or disable objective is played from accept to success, and at each
// such node the scripted pilot FLIES: it starts from where a player would realistically be (the previous objective's position, the
// port it launched from, or the jump gate), steers and fires through the real controls against the real combat model, and the node
// must end in success with the protected ships alive. Nothing is marked destroyed or disabled. The flying lives in
// mission-combat-flight.mjs (shared with tools/reports/mission-difficulty.mjs).
//
// Two passes:
//  1. Winnability: the combat bot (combat-bot.mjs) in the starter Meridian. It tracks targets at the ship's own turn limits, an upper
//     bound on human aim, so a mission this bot cannot win with a starter ship is flagged as unwinnable and listed in `unwinnable` below
//     with the reason, never silently skipped.
//  2. Difficulty (mission design plan 9a): every story fight of a definition that declares `chapter` is flown by the human model with aim
//     assist on (aim-assist-eval.mjs) over DIFFICULTY_SEEDS seeds, in the chapter's benchmark ship (benchmarkFit), and checked against the
//     chapter's band (win rate, median hull left, median time to kill).
import test from 'node:test';
import assert from 'node:assert/strict';
import {playedDefinitions as definitions,wholeSuite} from './mission-autoplay-support.mjs';
import {combatLeaves,playFlown,measureDifficulty,bandProblems,benchmarkFit,difficultyBands,STARTER_LOADOUT,pct} from './mission-combat-flight.mjs';
import {loadoutName} from './benchmark-loadouts.mjs';

const combatDefinitions=definitions.filter(definition=>Object.values(definition.nodes).some(node=>combatLeaves(node).length));
if(combatDefinitions.some(m=>m.id==='ch4-endgame'))
  test.todo('Endgame gate pilot won 0/2 Mars escorts in the v14 storyboard, leaving grid balance from the gate unmeasured');
// 10 seeds for routine runs (owner 2026-11-27: halves the slowest sim file); set DIFFICULTY_SEEDS=20 to settle a borderline band.
const DIFFICULTY_SEEDS=Number(process.env.DIFFICULTY_SEEDS??10);

// Missions the bot cannot win, with the cause. Empty when every combat mission is winnable.
// A todo still runs, so the day the mission (or the bot) is fixed the test starts passing and the entry can go.
const unwinnable=new Map([
  ['ch4-into-the-fire','screen runs out of its 200 s with a flight leader left, hull untouched: the plain bot shoots the nearest ship. The player model won 1 of 3 (2026-12-25), as on the card (average 1 of 6). Owner playtest pending'],
  ['ch4-darkness-light','the plain bot never marks a destroyer, and the fleet can only hurt a marked one (line): it dies after 52 s. The player model marks and wins 3 of 3 with 53 to 72 % left at the lowest (2026-12-25)'],
  ['ch3-severed-dreams','the plain bot never backs off: it is destroyed 163 s into secede (43 s in the starter ship). The game gives a replacement ship there (the storyboard flies that and wins); this check counts any loss as a failure. The player model won 8 of 10 (2026-12-25)'],
  ['convoy-zagros:gate','two lane raiders against the starter Meridian from the gate: the bot loses within 10 s. It only won before Caravan round 8 because at tick 88 it clipped the low-slung bow disc of a passing ambient cargo freighter (Outer Marker, 38 shield damage), which threw it onto a winning line; with the disc raised to match the model there is no bump. Won from the staging point (54 % left). Awaiting a balance decision'],
]);

test('the combat sweep finds the missions with escort, destroy or disable objectives',wholeSuite,()=>{
  assert.ok(combatDefinitions.length>=12,'found '+combatDefinitions.length);
  for(const id of ['ch2-coming-of-shadows','ch4-into-the-fire','convoy-zagros','ch1-firing-line','ch1-mind-war'])assert.ok(combatDefinitions.some(d=>d.id===id),id+' should be a combat mission');
});

// A story mission is flown in the ship its chapter is measured in (owner: never judge a later chapter in the starter ship); the others in the starter.
const shipFor=definition=>definition.chapter>1?benchmarkFit(definition.chapter):{};
for(const definition of combatDefinitions){
  test('flown combat reaches success with protected ships alive: '+definition.id,{todo:unwinnable.get(definition.id)},t=>{
    const result=playFlown(definition,shipFor(definition));
    if(result.error&&/accept refused/.test(result.error))return t.skip('needs personal or world state autoplay does not build: '+result.error);
    const summary=result.flights.map(f=>f.nodeId+' '+f.seconds.toFixed(0)+' s, '+f.left+' left').join(', ');
    assert.equal(result.error,undefined,definition.id+': '+result.error+' (flown: '+summary+')');
    assert.equal(result.run().stage,'success',definition.id+' ended as '+result.run().stage+' (flown: '+summary+')');
    for(const flight of result.flights)for(const [id,fraction] of Object.entries(flight.watched))
      assert.ok(fraction>.999,'ward '+id+' was already damaged ('+(fraction*100).toFixed(0)+'%) when the escort reached it, at '+flight.nodeId);
    t.diagnostic('flown nodes: '+summary);
  });
}

// The owner's report: the Narn transport was disabled before the escort arrived. Escort missions are also flown in from the jump
// gate, however far that is from the wards, so a fight that waits for the escort is exercised everywhere.
const escortDefinitions=combatDefinitions.filter(definition=>Object.values(definition.nodes).some(node=>combatLeaves(node).some(item=>item.type==='escort')));
for(const definition of escortDefinitions){
  test('escort arriving from the jump gate keeps the ward alive: '+definition.id,{todo:unwinnable.get(definition.id+':gate')},t=>{
    const result=playFlown(definition,{fromGate:true,...shipFor(definition)});
    if(result.error&&/accept refused/.test(result.error)){t.skip('the mission was refused: '+result.error);return;}
    const summary=result.flights.map(f=>f.nodeId+' '+f.seconds.toFixed(0)+' s, '+f.left+' left').join(', ');
    assert.equal(result.error,undefined,definition.id+': '+result.error+' (flown: '+summary+')');
    for(const flight of result.flights)for(const [id,fraction] of Object.entries(flight.watched))
      assert.ok(fraction>.999,'ward '+id+' was already damaged when the escort reached it, at '+flight.nodeId);
    t.diagnostic('gate-flown nodes: '+summary);
  });
}

// ---- 2. difficulty of the story fights against the chapter bands (plan 9a) -------------------------------------------------------
const storyFights=combatDefinitions.filter(definition=>definition.chapter!==undefined);
// A todo still runs: the day a row is in band the test passes and its entry can go. Key: id|loadoutName|start.
// Chapter 2 in the owner's refitted Meridian (benchmark-loadouts.mjs), measured 2026-12-24 at 10 seeds. This pilot pulls only the primary
// trigger, so the ship fights with its starter laser and never fires its coilgun; every loss looked at is the ward's, not the pilot's. The player
// model (pilot-model.mjs), which uses both triggers, is quoted beside it. Difficulty waits for the owner's playtest.
const refitTodo=(human,player)=>'todo: chapter 2 band in the refitted Meridian, '+human+' at 10 seeds; the player model at average skill wins '+player;
const bandTodo=new Map([
  ['ch2-geometry|meridian-refit|staging',refitTodo('win 0%: it stands and fights three hunters that are replaced, and died 45 to 80 s into the old 165 s bait (about 60 s since 2026-12-25, not measured again)','the bait 3/3 with 75 to 97% left')],
  ['ch2-geometry|meridian-refit|gate',refitTodo('win 0%: it stands and fights three hunters that are replaced, and died 45 to 80 s into the old 165 s bait (about 60 s since 2026-12-25, not measured again)','the bait 3/3 with 75 to 97% left')],
  ['ch2-coming-of-shadows|meridian-refit|staging',refitTodo('win 50% with 96% hull left','6/10')],
  ['ch2-coming-of-shadows|meridian-refit|gate',refitTodo('win 100% with 100% hull left','7/10')],
  ['ch2-twilight|meridian-refit|staging',refitTodo('win 0% (the cruiser is crippled)','4/10')],
  ['ch2-twilight|meridian-refit|gate',refitTodo('win 0% (the cruiser is crippled)','7/10')],
]);
// Escorts at full hull speed on longer routes (measured 2026-12-19, 3 seeds): the perfect-aim pilot brings every ward in at 100%, but the human
// model cannot beat the raiders before the ward is lost. Difficulty waits for the owner's playtest.
for(const start of ['gate','staging'])bandTodo.set('ch1-firing-line|meridian-courier|'+start,'todo: longer escort route, human model win 0% at 3 seeds (the perfect-aim pilot wins with the ward at 100%)');
for(const [start,win] of [['gate',67],['staging',33]])bandTodo.set('ch1-mind-war|meridian-courier|'+start,'todo: longer escort route, human model win '+win+'% at 3 seeds (the perfect-aim pilot wins with the ward at 100%)');
// Chapter 3 (measured 2026-11-27 at 10 seeds): every hostile that has no ward to attack orbits the pilot at about 170 m, and the harness
// pilot cannot track it, so those fights read 0% in every ship (severed-dreams disable/destroy, ship-of-tears intercept, shadow-dancing
// breakout). The ward fights read 50% (severed-dreams secede, frazi) or 100% with little hull lost (shadow-dancing rescue, too easy).
// The content is tuned for human play; the numbers wait for a pilot model that can fight an orbiting target.
// 2026-11-28 (spec 7.3): fighters now strafe from a 400-600 m standoff instead of orbiting at 170 m, and strength scales damage. Severed-dreams
// disable (Meridian 80% / 56-66% left), secede (frazi 90-100%) and shadow-dancing rescue (Meridian 80% / 59%) are now measurable and mostly in
// band; the rows still listed miss the band because the human model overkills a disable-only target in the strong ships (win 0%), ship-of-tears
// is a three-on-one disable fight (Meridian 10% / 18% left), or the rescue still differs between ships (Aurora 40%, Flyer 94% left).
const ch3Todo='todo: chapter 3 band, a disable-only fight the human model overkills in the strong ships (0% win), ship-of-tears three-on-one, or a rescue that is easy in one ship and hard in another';
for(const id of ['ch3-severed-dreams','ch3-ship-of-tears','ch3-shadow-dancing'])for(const start of ['gate','staging'])bandTodo.set(id+'|frazi-retrofit|'+start,ch3Todo);
for(const start of ['gate','staging'])bandTodo.set('ch3-ship-of-tears|frazi-retrofit|'+start,'todo: the flown combat bot can disable but cannot approach and board the courier');
// Ranger arc (measured 2026-12-11, 6 seeds): both escorts opt out of navy help (sideHelp 'holds'), so the pilot must kill the Salt Jackals
// alone, and the human model barely marks them (Quiet Cargo: one raider untouched, the other half its armour, while the unarmoured transport
// is disabled in 30-40 s). Quiet Cargo raid: win 0-33% in every ship. Long Watch screen (2 standard corsairs): win 0% (Meridian, Aurora,
// Flyer), Frazi 0-17% with time to kill 256 s. The storyboard's tracking bot wins both (raid 97%, screen and hold in every path) and loses
// both without firing. A tougher transport (toughness 2) put the raid in reach (Meridian 100%) but then it succeeded without the pilot firing.
// The rows wait for a pilot model that can fight attackers diving on a ward (the chapter 4 screen row above), and the owner's playtest.
const rangerTodo='todo: the flown human pilot cannot kill the Salt Jackals diving on the ward without navy help (Quiet Cargo raid 0-33%, Long Watch screen 0-17%); owner playtest pending';
for(const start of ['gate','staging'])bandTodo.set('ranger-quiet-cargo|frazi-retrofit|'+start,rangerTodo);
// The Long Watch v3 (2026-12-11): no ward; `hold` is a run for the gate (escapeLeg in mission-combat-flight.mjs) past two green corsairs on the
// gate approach. Measured at 3 seeds from the rendezvous: Frazi and Aurora win 100% with 100% hull left (too easy on hull), Flyer 67% / 58%
// left (two runs out of time while it fights). Standard corsairs there: 0% in all three; green corsairs launched behind the pilot: escaped
// untouched by pressing jump at once. The `hunt` path is not measured here (the sweep takes the first choice). Retune after the owner's playtest.
const longWatchTodo='todo: The Long Watch run for the gate is out of band (Frazi and Aurora 100% win, 100% hull left; Flyer 67%); owner playtest pending';
for(const start of ['gate','staging'])bandTodo.set('ranger-long-watch|frazi-retrofit|'+start,longWatchTodo);
// 4.4's line is won by marking destroyers for the fleet, which this pilot never does; the player model wins 3 of 3 (2026-12-25).
for(const start of ['gate','staging'])bandTodo.set('ch4-darkness-light|white-star-ranger|'+start,'todo: this pilot never marks a destroyer; the player model wins 3/3');
for(const start of ['gate','staging']){
  bandTodo.set('ch4-into-the-fire|white-star-ranger|'+start,'todo: screen, see the unwinnable list; owner playtest pending');
  bandTodo.set('ch5-fall|white-star-ranger|'+start,'todo: line, wins 30 to 50%; owner playtest pending');
}
// Measured 2026-12-25 at 10 seeds. Both are out of band on the easy side for this pilot, and nothing is tuned from a bot.
for(const start of ['gate','staging']){
  bandTodo.set('side-proxima|white-star-ranger|'+start,'todo: win 100% with 80% hull left; owner playtest pending');
  bandTodo.set('ch5-movements|white-star-ranger|'+start,'todo: win 70 to 90% with 82 to 87% hull left; owner playtest pending');
}
test('every chapter that has landed has story fights to measure',wholeSuite,()=>{
  assert.ok(storyFights.some(definition=>definition.chapter===1),'chapter 1 has story fights');
  assert.ok(storyFights.some(definition=>definition.chapter===2),'chapter 2 has story fights');
});
for(const definition of storyFights){
  const band=difficultyBands[definition.chapter],{loadout,rank}=benchmarkFit(definition.chapter);
  for(const fromGate of [false,true])
    test('difficulty in band ('+DIFFICULTY_SEEDS+' seeds, human aim, assist on): '+definition.id+' in '+loadoutName(loadout)+' from the '+(fromGate?'gate':'staging point'),{todo:bandTodo.get(definition.id+'|'+loadoutName(loadout)+'|'+(fromGate?'gate':'staging'))},t=>{
      const rows=measureDifficulty(definition,{loadout,rank,seeds:DIFFICULTY_SEEDS,fromGate});
      assert.ok(rows.length,'the mission has measured fights');
      for(const row of rows){
        t.diagnostic(row.nodeId+': win '+pct(row.win)+', hull left '+pct(row.left)+', time to kill '+(row.ttk===null?'n/a (the objective completes first)':row.ttk.toFixed(0)+' s'));
        // A node with no hostile in it (boarding a drifting shuttle) is no fight: no band applies to it.
        const problems=row.fought?bandProblems(row,band):[];
        assert.deepEqual(problems,[],definition.id+'/'+row.nodeId+' in '+loadoutName(loadout));
      }
    });
}
