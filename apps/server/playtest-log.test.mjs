import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,existsSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPlaytestLog,playtestLogPath} from './playtest-log.mjs';
import {createExperienceTracker} from '../../packages/sim/mission-experience.mjs';
import {playFlown,combatLeaves} from '../../packages/sim/mission-combat-flight.mjs';
import {definitions} from '../../packages/sim/mission-autoplay-support.mjs';

// A stub tracker stands in for the sim one so the logger's own behaviour (throttle, finish detection, failure handling) is tested alone.
function stubTracker(){
  const calls={sample:0,close:0};
  const entry={runId:'mission-1-demo',missionId:'demo',version:3,outcome:'success',warnings:['n1: 40 s of dead air'],
    nodes:[{nodeId:'n1',seconds:61.2,outcome:'success',stalledSeconds:0,worstStall:0,joinSeconds:4,deadAirSeconds:40,firstContactSeconds:null,unmarked:false,distanceToObjective:null,hostKey:'SECRET'}]};
  return {calls,sample(){calls.sample++;},report:()=>[entry],close(){calls.close++;return calls.close===1;},forget(){}};
}
const fresh=()=>mkdtempSync(join(tmpdir(),'b5-playtest-'));

test('one JSON line per finished run, sampled about once a second',()=>{
  const dir=fresh();
  try{
    const tracker=stubTracker(),env={B5_PLAYTEST_DIR:dir},log=createPlaytestLog({env,tracker,now:()=>new Date('2026-11-28T10:00:00Z')});
    const region={missionGraph:{runs:[{id:'mission-1-demo',stage:'active'}]}};
    for(let i=0;i<30;i++)log.tick(region,1/30);
    assert.equal(tracker.calls.sample,1,'30 ticks of 1/30 s sample once');
    assert.equal(existsSync(playtestLogPath(env)),false,'active run writes nothing');
    region.missionGraph.runs[0].stage='success';
    for(let i=0;i<30;i++)log.tick(region,1/30);
    for(let i=0;i<90;i++)log.tick(region,1/30);
    const lines=readFileSync(playtestLogPath(env),'utf8').trim().split('\n');
    assert.equal(lines.length,1,'a run is logged once');
    const line=JSON.parse(lines[0]);
    assert.equal(line.save,'temporary');assert.equal(line.missionId,'demo');assert.equal(line.version,3);assert.equal(line.outcome,'success');
    assert.equal(line.totalSeconds,61.2);assert.equal(line.nodes[0].deadAirSeconds,40);assert.deepEqual(line.warnings,['n1: 40 s of dead air']);
    assert.ok(!JSON.stringify(line).includes('SECRET'),'unlisted node fields are not copied');
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('save name picks the file, B5_PLAYTEST_LOG=0 turns it off, a failing write never throws',()=>{
  assert.match(playtestLogPath({B5_DEV_SAVE:'my save/../x'}),/my_save____x\.jsonl$/);
  assert.match(playtestLogPath({}),/temporary\.jsonl$/);
  const off=createPlaytestLog({env:{B5_PLAYTEST_LOG:'0'}});
  assert.equal(off.enabled,false);off.tick({},1);
  const dir=fresh();
  try{
    const blocker=join(dir,'blocked');writeFileSync(blocker,'a file where the folder should be');
    const warnings=[],log=createPlaytestLog({env:{B5_PLAYTEST_DIR:join(blocker,'sub')},tracker:stubTracker(),warn:message=>warnings.push(message)});
    const region={missionGraph:{runs:[{id:'mission-1-demo',stage:'failure'}]}};
    assert.doesNotThrow(()=>{for(let i=0;i<5;i++)log.tick(region,1);});
    assert.equal(warnings.length,1,'at most one warning per session');
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('combat telemetry: a flown fight writes one {kind:combat} line with per-weapon shots, locks and no ids',{timeout:180000},async()=>{
  const {watchRegion}=await import('../../tools/balance/lib/hook.mjs');
  const dir=fresh();
  try{
    const env={B5_PLAYTEST_DIR:dir,B5_DEV_SAVE:'telemetry-test'},log=createPlaytestLog({env,tracker:stubTracker(),now:()=>new Date('2026-11-28T10:00:00Z')});
    const definition=definitions.find(entry=>entry.id==='contract-strike-ragesh-port-0')??definitions.find(entry=>Object.values(entry.nodes).some(node=>combatLeaves(node).some(item=>item.type==='destroy')));
    let last=null;
    watchRegion((region,world)=>{if(world.pilots.has('ace')){last=region;log.tick(region,1/30);}},()=>playFlown(definition,{loadout:'frazi-retrofit',pilot:{skill:'average',seed:3}}));
    for(let i=0;i<400;i++)log.tick(last,1/30);// 13 s of quiet closes the fight
    const lines=readFileSync(playtestLogPath(env),'utf8').trim().split('\n').map(text=>JSON.parse(text)).filter(line=>line.kind==='combat');
    assert.ok(lines.length>=1);
    const fight=lines[0];
    assert.equal(fight.ship,'frazi-retrofit');
    assert.ok(Object.keys(fight.weapons).length>=1&&Object.values(fight.weapons).every(row=>row.fired>=0&&row.hit<=row.fired));
    assert.ok('locks' in fight&&'missiles' in fight&&'taken' in fight&&'reactor' in fight);
    assert.ok(!JSON.stringify(fight).includes('"ace"'),'no pilot id in the line');
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('real tracker: close() records run and node outcomes on a flown mission',{timeout:240000},()=>{
  const definition=definitions.find(entry=>Object.values(entry.nodes).some(node=>combatLeaves(node).some(item=>item.type==='escort')));
  const nodeId=Object.entries(definition.nodes).find(([,node])=>combatLeaves(node).some(item=>item.type==='escort'))[0];
  const tracker=createExperienceTracker({definitions});
  const result=playFlown(definition,{definitions,path:{tracker,via:nodeId,rank:0}});
  const run=result.run(),id=tracker.report().at(-1).runId;
  assert.equal(tracker.report().at(-1).outcome,null,'open until closed');
  assert.equal(tracker.close(id,run),true);assert.equal(tracker.close(id,run),false,'closing twice is a no-op');
  const report=tracker.report().at(-1);
  assert.ok(['success','failure','abandoned'].includes(report.outcome));
  assert.equal(report.version,definition.version);
  assert.ok(report.nodes.length>0&&report.nodes.every(node=>typeof node.outcome==='string'));
  tracker.forget(id);assert.equal(tracker.report().length,0);
});
