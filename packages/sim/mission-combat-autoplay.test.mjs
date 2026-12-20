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
//     assist on (aim-assist-eval.mjs) over DIFFICULTY_SEEDS seeds, in the chapter's expected ships and in the starter Meridian, and checked
//     against the chapter's band (win rate, median hull left, median time to kill) and the Meridian floor (winnable with 40 % left).
import test from 'node:test';
import assert from 'node:assert/strict';
import {playedDefinitions as definitions,wholeSuite} from './mission-autoplay-support.mjs';
import {combatLeaves,playFlown,measureDifficulty,bandProblems,meridianFloorProblems,chapterShips,difficultyBands,STARTER_LOADOUT,pct} from './mission-combat-flight.mjs';

const combatDefinitions=definitions.filter(definition=>Object.values(definition.nodes).some(node=>combatLeaves(node).length));
if(combatDefinitions.some(m=>m.id==='ch4-endgame'))
  test.todo('Endgame gate pilot won 0/2 Mars escorts in the v14 storyboard, leaving grid balance from the gate unmeasured');
// 10 seeds for routine runs (owner 2026-11-27: halves the slowest sim file); set DIFFICULTY_SEEDS=20 to settle a borderline band.
const DIFFICULTY_SEEDS=Number(process.env.DIFFICULTY_SEEDS??10);

// Missions the bot cannot win, with the cause. Empty when every combat mission is winnable.
// A todo still runs, so the day the mission (or the bot) is fixed the test starts passing and the entry can go.
const unwinnable=new Map([
  ['side-missing','single-seed flown run in the starter Meridian dies at ferry after 15 s; not a spike: the Meridian rows swing between win 50% and 100% with hull left 36-76% (marginal Meridian floor, see the difficulty todo), the stronger ships win at 90-100%'],
  ['convoy-zagros:gate','two lane raiders against the starter Meridian from the gate: the bot loses within 10 s. It only won before Caravan round 8 because at tick 88 it clipped the low-slung bow disc of a passing ambient cargo freighter (Outer Marker, 38 shield damage), which threw it onto a winning line; with the disc raised to match the model there is no bump. Won from the staging point (54 % left). Awaiting a balance decision'],
]);

test('the combat sweep finds the missions with escort, destroy or disable objectives',wholeSuite,()=>{
  assert.ok(combatDefinitions.length>=12,'found '+combatDefinitions.length);
  for(const id of ['ch2-coming-of-shadows','ch4-into-the-fire','convoy-zagros','ch1-firing-line','ch1-mind-war'])assert.ok(combatDefinitions.some(d=>d.id===id),id+' should be a combat mission');
});

for(const definition of combatDefinitions){
  test('flown combat reaches success with protected ships alive: '+definition.id,{todo:unwinnable.get(definition.id)},t=>{
    const result=playFlown(definition);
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
    const result=playFlown(definition,{fromGate:true});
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
// Chapter 2 rows still outside the band after the P5 retune (general levers only: attacker count, spawn distance, a sturdier ward).
// Every one is too easy for the stronger ship (no losses in 20 seeds, or little hull lost); the Meridian floor holds everywhere.
// A todo still runs: the day a row is in band the test passes and its entry can go. Key: id|loadout|start.
const tooEasy='todo: chapter 2 band, the expected ship wins every seed or keeps over 80% hull; retune with the weapon balance pass';
const bandTodo=new Map([
  ['ch2-coming-of-shadows|frontier-hauler|gate',tooEasy],['ch2-coming-of-shadows|kestrel-interceptor|gate',tooEasy],
  ['ch2-twilight|kestrel-interceptor|gate',tooEasy],['ch2-twilight|kestrel-interceptor|staging',tooEasy],
  ['ch2-twilight|frontier-hauler|gate',tooEasy],['ch2-twilight|frontier-hauler|staging',tooEasy],
  ['side-missing|kestrel-interceptor|gate',tooEasy],['side-missing|kestrel-interceptor|staging',tooEasy],['side-missing|frontier-hauler|staging',tooEasy],['side-missing|frontier-hauler|gate',tooEasy],
  ['side-missing|meridian-courier|staging','todo: Meridian floor, median hull left 39% against the 40% floor from the anchorage (win 90%); marginal'],
  ['side-body|kestrel-interceptor|gate','Two retrievers, Kestrel gate 1/2. Recheck over the full band.'],
  ['side-body|kestrel-interceptor|staging','Two retrievers, Kestrel staging 0/2 despite 3/3 scripted wins. Check approach timing.'],
  // Re-measured at 10 seeds after the harness input-seq fix: still outside the floor/band, so listed rather than retuned blind.
  ['ch2-geometry|meridian-courier|gate','todo: Meridian floor, win 40% (hull left 88%) at 10 seeds; the convoy escort loses the ward in the other seeds'],
  ['ch2-geometry|meridian-courier|staging','todo: Meridian floor, win 40% (hull left 88%) at 10 seeds; the convoy escort loses the ward in the other seeds'],
  ['ch2-coming-of-shadows|kestrel-interceptor|staging','todo: chapter 2 band, win 40% (hull left 85%) at 10 seeds in the Kestrel; retune with the weapon balance pass'],
  ['side-missing|meridian-courier|gate','todo: Meridian floor, win 50% (hull left 61%) at 10 seeds from the gate; marginal'],
  // 2026-11-28, after escort wards wait for the pilot and pilot fire passes through wards: raised attacker strength once per mission
  // (geometry scouts .7 to .85, shadows raiders .45/.6 to .55/.7, side-body retrievers .35 to .45); the rows below stayed outside the band.
  ['ch2-geometry|kestrel-interceptor|staging','todo: chapter 2 band after one strength raise (.85): win 100%, hull left 89% at 10 seeds; retune with the weapon balance pass'],
  ['ch2-geometry|kestrel-interceptor|gate','todo: chapter 2 band after one strength raise (.85): win 100%, hull left 89% at 10 seeds; retune with the weapon balance pass'],
  ['ch2-geometry|frontier-hauler|staging','todo: chapter 2 band after one strength raise (.85): win 100% (hull left 77%) at 10 seeds; retune with the weapon balance pass'],
  ['ch2-geometry|frontier-hauler|gate','todo: chapter 2 band after one strength raise (.85): win 100% (hull left 77%) at 10 seeds; retune with the weapon balance pass'],
  ['ch2-coming-of-shadows|frontier-hauler|staging','todo: chapter 2 band after one strength raise (.55/.7): win 100%, hull left 83% at 10 seeds; retune with the weapon balance pass'],
  ['side-body|frontier-hauler|staging','todo: chapter 2 band after one strength raise (.45): win 100%, hull left 87% at 10 seeds; retune with the weapon balance pass'],
  ['side-body|frontier-hauler|gate','todo: chapter 2 band after one strength raise (.45): win 90%, hull left 91% at 10 seeds; retune with the weapon balance pass'],
]);
// Escorts at full hull speed on longer routes (measured 2026-12-19, 3 seeds): the perfect-aim pilot brings every ward in at 100%, but the human
// model cannot beat the raiders before the ward is lost. Difficulty waits for the owner's playtest; these replace the older 2.1 numbers above.
for(const start of ['gate','staging'])bandTodo.set('ch1-firing-line|meridian-courier|'+start,'todo: longer escort route, human model win 0% at 3 seeds (the perfect-aim pilot wins with the ward at 100%)');
for(const [start,win] of [['gate',67],['staging',33]])bandTodo.set('ch1-mind-war|meridian-courier|'+start,'todo: longer escort route, human model win '+win+'% at 3 seeds (the perfect-aim pilot wins with the ward at 100%)');
for(const loadout of ['kestrel-interceptor','frontier-hauler','meridian-courier'])for(const start of ['gate','staging'])bandTodo.set('ch2-geometry|'+loadout+'|'+start,'todo: longer escort route, human model win 0% at 3 seeds (the perfect-aim pilot wins with the ward at 100%)');
// Chapter 3 (measured 2026-11-27 at 10 seeds): every hostile that has no ward to attack orbits the pilot at about 170 m, and the harness
// pilot cannot track it, so those fights read 0% in every ship (severed-dreams disable/destroy, ship-of-tears intercept, shadow-dancing
// breakout). The ward fights read 50% (severed-dreams secede, frazi) or 100% with little hull lost (shadow-dancing rescue, too easy).
// The content is tuned for human play; the numbers wait for a pilot model that can fight an orbiting target.
// 2026-11-28 (spec 7.3): fighters now strafe from a 400-600 m standoff instead of orbiting at 170 m, and strength scales damage. Severed-dreams
// disable (Meridian 80% / 56-66% left), secede (frazi 90-100%) and shadow-dancing rescue (Meridian 80% / 59%) are now measurable and mostly in
// band; the rows still listed miss the band because the human model overkills a disable-only target in the strong ships (win 0%), ship-of-tears
// is a three-on-one disable fight (Meridian 10% / 18% left), or the rescue still differs between ships (Aurora 40%, Flyer 94% left).
const ch3Todo='todo: chapter 3 band, a disable-only fight the human model overkills in the strong ships (0% win), ship-of-tears three-on-one, or a rescue that is easy in one ship and hard in another';
for(const id of ['ch3-severed-dreams','ch3-ship-of-tears','ch3-shadow-dancing'])for(const loadout of ['frazi-retrofit','flyer-retrofit','aurora-standard','meridian-courier'])for(const start of ['gate','staging'])bandTodo.set(id+'|'+loadout+'|'+start,ch3Todo);
for(const loadout of ['frazi-retrofit','flyer-retrofit','aurora-standard','meridian-courier'])for(const start of ['gate','staging'])bandTodo.set('ch3-ship-of-tears|'+loadout+'|'+start,'todo: the flown combat bot can disable but cannot approach and board the courier');
// Ranger arc (measured 2026-12-11, 6 seeds): both escorts opt out of navy help (sideHelp 'holds'), so the pilot must kill the Salt Jackals
// alone, and the human model barely marks them (Quiet Cargo: one raider untouched, the other half its armour, while the unarmoured transport
// is disabled in 30-40 s). Quiet Cargo raid: win 0-33% in every ship. Long Watch screen (2 standard corsairs): win 0% (Meridian, Aurora,
// Flyer), Frazi 0-17% with time to kill 256 s. The storyboard's tracking bot wins both (raid 97%, screen and hold in every path) and loses
// both without firing. A tougher transport (toughness 2) put the raid in reach (Meridian 100%) but then it succeeded without the pilot firing.
// The rows wait for a pilot model that can fight attackers diving on a ward (the chapter 4 screen row above), and the owner's playtest.
const rangerTodo='todo: the flown human pilot cannot kill the Salt Jackals diving on the ward without navy help (Quiet Cargo raid 0-33%, Long Watch screen 0-17%); owner playtest pending';
for(const loadout of ['frazi-retrofit','flyer-retrofit','aurora-standard','meridian-courier'])for(const start of ['gate','staging'])bandTodo.set('ranger-quiet-cargo|'+loadout+'|'+start,rangerTodo);
// The Long Watch v3 (2026-12-11): no ward; `hold` is a run for the gate (escapeLeg in mission-combat-flight.mjs) past two green corsairs on the
// gate approach. Measured at 3 seeds from the rendezvous: Frazi and Aurora win 100% with 100% hull left (too easy on hull), Flyer 67% / 58%
// left (two runs out of time while it fights). Standard corsairs there: 0% in all three; green corsairs launched behind the pilot: escaped
// untouched by pressing jump at once. The `hunt` path is not measured here (the sweep takes the first choice). Retune after the owner's playtest.
const longWatchTodo='todo: The Long Watch run for the gate is out of band (Frazi and Aurora 100% win, 100% hull left; Flyer 67%); owner playtest pending';
for(const loadout of ['frazi-retrofit','flyer-retrofit','aurora-standard','meridian-courier'])for(const start of ['gate','staging'])bandTodo.set('ranger-long-watch|'+loadout+'|'+start,longWatchTodo);
test('every chapter that has landed has story fights to measure',wholeSuite,()=>{
  assert.ok(storyFights.some(definition=>definition.chapter===1),'chapter 1 has story fights');
  assert.ok(storyFights.some(definition=>definition.chapter===2),'chapter 2 has story fights');
});
for(const definition of storyFights){
  const band=difficultyBands[definition.chapter],ships=[...new Set([...chapterShips[definition.chapter],STARTER_LOADOUT])];
  for(const loadout of ships)for(const fromGate of [false,true])
    test('difficulty in band ('+DIFFICULTY_SEEDS+' seeds, human aim, assist on): '+definition.id+' in '+loadout+' from the '+(fromGate?'gate':'staging point'),{todo:bandTodo.get(definition.id+'|'+loadout+'|'+(fromGate?'gate':'staging'))},t=>{
      const rows=measureDifficulty(definition,{loadout,seeds:DIFFICULTY_SEEDS,fromGate});
      assert.ok(rows.length,'the mission has measured fights');
      for(const row of rows){
        t.diagnostic(row.nodeId+': win '+pct(row.win)+', hull left '+pct(row.left)+', time to kill '+(row.ttk===null?'n/a (the objective completes first)':row.ttk.toFixed(0)+' s'));
        // A node with no hostile in it (boarding a drifting shuttle) is no fight: only the Meridian floor (winnable) applies to it.
        const problems=[...(row.fought&&chapterShips[definition.chapter].includes(loadout)?bandProblems(row,band):[]),...(loadout===STARTER_LOADOUT?meridianFloorProblems(row):[])];
        assert.deepEqual(problems,[],definition.id+'/'+row.nodeId+' in '+loadout);
      }
    });
}
