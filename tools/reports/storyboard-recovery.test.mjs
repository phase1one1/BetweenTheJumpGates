import test from 'node:test';
import assert from 'node:assert/strict';
import {definitions} from '../../packages/sim/mission-autoplay-support.mjs';
import {recoverFromNpcDefeat} from '../../packages/sim/combat-strike.mjs';
import {pilotDefeatTiming} from '../../packages/sim/pilot-defeat.mjs';
import {createRecorder,playStoryboardRun} from './storyboard/run.mjs';
import {nodeMeasure} from './storyboard/analysis.mjs';

const mission=definitions.find(d=>d.id==='ch3-severed-dreams');
function fly(start,trace,maxFlownSeconds=pilotDefeatTiming.recovery+1){
  const def={...mission,start};
  return playStoryboardRun(def,{definitions:definitions.map(d=>d.id===def.id?def:d),
    forced:{cutter:'disable'},maxFlownSeconds,trace,rngSeed:42});
}
function defeat({pilot,region,systemId}){
  pilot.hull=0;
  recoverFromNpcDefeat(region.get(systemId),pilot);
}

test('a station defense keeps running through real recovery, with the first ship loss recorded',()=>{
  let first,waiting=false,returned=false;
  const result=fly('secede',ctx=>{
    const {pilot,run}=ctx;
    if(!first){first=run.id;defeat(ctx);return;}
    assert.equal(run.id,first);
    if(pilot.trainingRecoverySeconds>0)waiting=true;
    else if(!pilot.docked&&pilot.hull>0&&run.elapsed>pilotDefeatTiming.recovery)returned=true;
  });
  assert.ok(waiting&&returned);
  assert.match(result.error,/secede still active/);
  const [rec]=result.nodes;
  assert.equal(rec.lossSeconds.length,1);
  assert.equal(rec.pilotMin,0);
  assert.ok(!rec.fallback&&!rec.teleported&&!rec.lost);
  const measure=nodeMeasure(result,rec);
  assert.equal(measure.recoveries,1);
  assert.ok(measure.firstLossSeconds<pilotDefeatTiming.recovery);
});

test('a grid lost during recovery never gets another attempt',()=>{
  const result=fly('secede',ctx=>{
    if(!ctx.t)return defeat(ctx);
    const {groups,grid,until}=mission.nodes.secede.objective;
    // The mission waits for the evacuation even if the grid has already fallen.
    (ctx.run.eventTimes??={})[ctx.run.node+':'+until.eventFired]=ctx.run.elapsed;
    (ctx.run.defenseDamage??={})[groups[0]]={gridLoss:grid.capacity};
  });
  assert.equal(result.nodes.length,1);
  assert.equal(result.nodes[0].exit,'defenseFailed',JSON.stringify([result.error,result.nodes[0].outcome,result.nodes[0].seconds]));
  assert.ok(!result.nodes[0].recoveries);
});

test('a string of losses ends the measurement even if the grid is still intact',()=>{
  const result=fly('secede',ctx=>{
    if(!ctx.pilot.trainingRecoverySeconds&&!ctx.pilot.docked)defeat(ctx);
  },pilotDefeatTiming.recovery*3);
  assert.match(result.error,/pilot was destroyed at secede/);
  const [rec]=result.nodes;
  assert.ok(rec.recoveries>0&&rec.recoveries<3);
  assert.equal(rec.lossSeconds.length,rec.recoveries+1);
});

test('ordinary combat still stops on the first loss',()=>{
  const result=fly('transfer',defeat);
  assert.match(result.error,/pilot was destroyed at disable/);
  assert.ok(result.flownSeconds<pilotDefeatTiming.recovery);
});

test('a second flown objective has its own clock and shows repeated progress',()=>{
  const recorder=createRecorder(null,{id:'ace',hull:10},{}),world={traffic:[],impacts:[]};
  for(const [id,duration] of [['first',12],['second',1]]){
    recorder.setNode(id,[]);
    recorder.sample({},0,{objectives:[{progress:'Hold position'}]},world);
    recorder.finish(duration);
  }
  const bucket=recorder.buckets.find(row=>row.node==='second');
  assert.equal(bucket.from,0);
  assert.ok(bucket.lines.includes('objective: Hold position'));
});
