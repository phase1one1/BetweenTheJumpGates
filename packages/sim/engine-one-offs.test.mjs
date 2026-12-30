import assert from 'node:assert/strict';
import test from 'node:test';
import {readdirSync,readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {missionDefinitions} from '../../content/missions/index.mjs';

// AGENTS.md, mission design principle 2 (owner 2026-12-19): engine code never checks for a particular mission, contract type or scene. It reads
// a general field that any mission can set. If this test fails on your change, add or extend such a field instead of adding a row here.
// A row is for data about missions, repairs of old saves and test harnesses, or for an older special case that nobody has replaced yet.
// `missions`: the mission ids the file may name. `contractTypes`: how many of its lines may read a contract's variant or scene.
const EXCEPTIONS={
  // Data: a table with one row per mission, with no rule of its own.
  'campaign-replay.mjs':{missions:['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows','ch2-twilight','ch3-severed-dreams','ch3-ship-of-tears','ch3-shadow-dancing'],reason:'data: the story flags each replayable mission resets; 3.3 also restores the patron compact'},
  'equipment-source-guide.mjs':{missions:['ch3-ship-of-tears','ch4-into-the-fire','ch5-movements','side-kindness','side-mars-air','side-quiet-road'],reason:'data: the guide to which mission gives which gear, kept small for the client'},
  'pilot-training-resets.mjs':{missions:['ch1-chrysalis','ch2-twilight','ch3-shadow-dancing','ch4-endgame','ch5-fall','ch5-objects-at-rest'],reason:'data: the mission that ends each chapter'},
  'service-fit.mjs':{missions:['ch2-geometry','compact-vorlon','compact-shadow'],reason:'data: where a pilot earns each service permit'},
  'white-star.mjs':{missions:['ch5-objects-at-rest','ch5-fall','ranger-long-watch'],reason:'data: the choices that earn the Ranger commission, with old saves'},
  // Repairs of old saves.
  'campaign-dispatches.mjs':{missions:['ch2-twilight'],reason:'old saves: adds the surrender dispatch to runs from before it existed'},
  'mission-system.mjs':{missions:['ch3-shadow-dancing'],contractTypes:1,reason:'old saves: repairs a retired 3.3 scene; older special case: only relief convoys can be hijacked'},
  // Test and evaluation harnesses.
  'chapter5-fixture.mjs':{missions:['ch5-fall','ch5-ragged-edge'],reason:'harness: chapter 5 test fixture'},
  'mind-war-evaluation.mjs':{missions:['ch1-mind-war'],reason:'harness: evaluates one mission'},
  'chapter4-apotheosis-support.mjs':{missions:['ch4-apotheosis'],reason:'harness: puts pilots at the scale at Ventari and flies 4.1 for its tests'},
  'convoy-flight-support.mjs':{contractTypes:1,reason:'harness: picks the convoys of the board for the convoy tests'},
  'telepaths-support.mjs':{missions:['ch5-tragedy'],reason:'harness: takes a pilot to any step of 5.1, or of the mission it is given, for the tests'},
  'movements-flight-support.mjs':{missions:['ch5-movements'],reason:'harness: takes a pilot to the yard or to Centauri Prime in 5.5 for its tests'},
  'mission-autoplay-support.mjs':{contractTypes:1,reason:'harness: picks one contract of each type to play'},
  'mission-engagement-scenarios.mjs':{missions:['ch1-chrysalis','ch3-shadow-dancing'],reason:'harness: staged fights of two missions'},
  'quiet-road-support.mjs':{missions:['ch3-severed-dreams','side-quiet-road'],reason:'harness: puts a pilot who solved the case on the quiet road for its tests'},
  'word-for-mars-support.mjs':{missions:['ch4-into-the-fire','side-mars-air','side-proxima'],reason:'harness: puts a pilot at the Mars case and its side mission for their tests'},
  'sanctuary-flight-support.mjs':{missions:['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows','ch2-twilight'],reason:'harness: flies the Sanctuary battle of 2.3 for its tests'},
  'shadow-dancing-support.mjs':{missions:['ch3-shadow-dancing'],reason:'harness: puts a pilot into the battle of 3.3 for its tests'},
  // Older special cases: replace them with a general field when you work there.
  'battle-theatres.mjs':{missions:['ch4-into-the-fire','side-proxima','ch5-movements'],reason:'older special case: the war map moves on when these missions are resolved; should read a story flag'},
  'campaign-era.mjs':{missions:['ch4-into-the-fire'],reason:'older special case: the end of the Shadow war; should read a story flag'},
  'combat-rank-scaling.mjs':{contractTypes:1,reason:'older special case: only a strike contract is flown against a navy'},
  'mission-effects.mjs':{contractTypes:1,reason:'older special case: only intercept and strike attackers run away'},
  'mission-standing-effects.mjs':{contractTypes:4,reason:'older special case: reconciliation and standing effects by contract type'},
};
// The generator builds the contract types, so it names them all.
const CONTRACT_AUTHORS=new Set(['mission-contracts.mjs']);

const here=dirname(fileURLToPath(import.meta.url));
const missionIds=new Set(missionDefinitions.map(definition=>definition.id));
// {missions: sorted ids named in quotes, contractTypes: number of lines that read a contract's type}. Comments don't count.
function oneOffs(source){
  const missions=new Set();let contractTypes=0;
  for(const line of source.split(/\r?\n/)){
    const code=line.replace(/(^|[\s;,{}()])\/\/.*$/,'$1');
    for(const [,,id] of code.matchAll(/(['"`])([a-z0-9-]+)\1/g))if(missionIds.has(id))missions.add(id);
    if(/\bcontract\??\.(variant|scene)\b|\.variant\s*[!=]==/.test(code))contractTypes++;
  }
  return {missions:[...missions].sort(),contractTypes};
}
const files=readdirSync(here).filter(name=>/\.m?js$/.test(name)&&!/\.test\.m?js$/.test(name));

test('engine code names no mission or contract type outside the exceptions',()=>{
  const found={},allowed={};
  for(const name of files){
    const {missions,contractTypes}=oneOffs(readFileSync(join(here,name),'utf8')),types=CONTRACT_AUTHORS.has(name)?0:contractTypes;
    if(missions.length||types)found[name]={missions,contractTypes:types};
  }
  for(const [name,row] of Object.entries(EXCEPTIONS))allowed[name]={missions:[...(row.missions??[])].sort(),contractTypes:row.contractTypes??0};
  // Exact on purpose: a special case that is gone leaves the list, so it can't come back unseen.
  assert.deepEqual(found,allowed,'Engine code must read a general field, not a mission or contract type (AGENTS.md, principle 2). A removed special case must leave EXCEPTIONS.');
});

test('every exception says why',()=>{
  for(const [name,row] of Object.entries(EXCEPTIONS))assert.match(row.reason??'',/^(data|old saves|harness|older special case): .{10}/,name+' needs a reason');
});

test('the check sees a one-off and ignores comments and general fields',()=>{
  assert.deepEqual(oneOffs("if(run.definitionId==='ch2-twilight')ship.hull=1;"),{missions:['ch2-twilight'],contractTypes:0});
  for(const code of ["if(definition?.contract?.scene!=='shakedown')return;","if(info.variant==='convoy')pay*=2;","const {scene}=definition,quiet=run.contract.variant;"])
    assert.equal(oneOffs(code).contractTypes,1,code);
  assert.deepEqual(oneOffs("// the 'ch2-twilight' cruiser, see contract.variant\nif(definition.rewards.perSurvivor)pay+=1;"),{missions:[],contractTypes:0});
});
