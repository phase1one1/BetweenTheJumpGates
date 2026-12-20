import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {failureRecord,previousFailure,previousFailureImpact} from './mission-objective-failure.mjs';

const endgame=missionDefinitions.find(mission=>mission.id==='ch4-endgame');
const clone=()=>structuredClone(endgame);
const validate=mission=>validateMissionDefinitions([mission,...missionDefinitions.filter(other=>other!==endgame)]);

test('a timed node accepts a short, trimmed failure explanation and rejects malformed ones',()=>{
  const mission=clone(),grid=mission.nodes.grid;
  grid.timeoutImpact='a'.repeat(160);
  assert.doesNotThrow(()=>validate(mission));
  for(const invalid of [null,false,7,'',' ',' leading','trailing ','two\nlines','a'.repeat(161)]){
    grid.timeoutImpact=invalid;
    assert.throws(()=>validate(mission),/timeoutImpact/);
  }
  grid.timeoutImpact='The fleet had to take over.';
  delete grid.timeout;
  assert.throws(()=>validate(mission),/timeoutImpact/);
});

test('a timed loss keeps its dynamic retry reason and offers separate debrief text',()=>{
  const mission=clone(),grid=mission.nodes.grid;
  grid.timeoutImpact='The fleet had to take over.';
  const config=grid.enter.find(effect=>effect.group==='grid');
  const run={stage:'active',groups:{grid:{config}}};
  const completed=failureRecord(grid,{},run,'timeout',()=>({done:false}));
  run.history=[{node:'grid',completed},{node:'glassed'}];
  assert.match(previousFailure(run),/Centre defence platform/);
  run.stage='failure';
  assert.equal(previousFailureImpact(run,mission),grid.timeoutImpact);
  assert.equal(previousFailure(run),completed.reason);
  run.definitionSnapshot=clone();
  delete run.definitionSnapshot.nodes.grid.timeoutImpact;
  assert.equal(previousFailureImpact(run,mission),undefined,'a saved run keeps its own wording');
});

test('retries and later failures cannot inherit an earlier timeout impact',()=>{
  const mission=clone();
  mission.nodes.grid.timeoutImpact='The fleet had to take over.';
  mission.nodes.closing.timeoutImpact='The last platform remained active.';
  const grid={node:'grid',completed:{outcome:'failure',cause:'timeout',reason:'Centre sector incomplete.'}};
  const run={stage:'failure',history:[grid,{node:'glassed'},{node:'grid',completed:{outcome:'success'}}]};
  assert.equal(previousFailureImpact(run,mission),undefined);
  for(const cause of ['condition','objective','timeout']){
    run.history=[grid,{node:'closing',completed:{outcome:'failure',cause,reason:'Last threat active.'}},{node:'glassed'}];
    assert.equal(previousFailure(run),'Last threat active.');
    assert.equal(previousFailureImpact(run,mission),cause==='timeout'?mission.nodes.closing.timeoutImpact:undefined);
  }
});
