// The flight harness's coverage table against the engine and real content (2026-12-12): an engine change that adds something the harness does
// not classify fails here by name, and so does a row for something the engine dropped.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {FLIGHT_COVERAGE,STATUSES,engineFeatureKeys,coverageProblems,coverageSummary} from './mission-flight-coverage.mjs';
import {OBJECTIVE_TASKS} from './mission-combat-flight.mjs';
import {objectiveTypes} from './mission-graph.mjs';

test('every engine objective type, option and kind is classified, and no row names something the engine dropped',()=>{
  assert.deepEqual(coverageProblems(missionDefinitions),[]);
});

test('the engine lists are read (not empty), so the check above cannot pass by finding nothing',()=>{
  const engine=engineFeatureKeys(missionDefinitions);
  for(const [category,minimum] of Object.entries({objective:15,objectiveField:20,predicate:8,trigger:8,spawn:20,ship:15,route:8,node:20,effect:20,reward:10}))
    assert.ok(engine[category].size>=minimum,category+' read '+engine[category].size+' keys');
  assert.ok(engine.predicate.has('battleBelow')&&engine.predicate.has('groupDeparted'),'real content failWhen kinds are read');
});

test('an unknown key or a stale row is reported by name',()=>{
  const engine=engineFeatureKeys(missionDefinitions);
  const extra=structuredClone(missionDefinitions.find(entry=>JSON.stringify(entry.nodes).includes('"failWhen"')));
  const nodeId=Object.keys(extra.nodes).find(id=>extra.nodes[id].failWhen);
  extra.nodes[nodeId].failWhen={madeUpPredicate:'x'};
  assert.ok(coverageProblems([extra]).some(line=>line.includes('predicate "madeUpPredicate"')));
  assert.ok(engine.objective.has('travel'));
  assert.ok(!Object.hasOwn(FLIGHT_COVERAGE.objective,'teleport'));
});

test('objective rows agree with OBJECTIVE_TASKS (fight types are flown or shortcut, never engine-only)',()=>{
  for(const type of objectiveTypes){
    assert.ok(Object.hasOwn(OBJECTIVE_TASKS,type),type+' has a flight task');
    assert.ok(['flown','shortcut','unhandled'].includes(FLIGHT_COVERAGE.objective[type].status),type+' has a pilot-facing status');
  }
});

test('the summary counts every row once and lists the unhandled gaps',()=>{
  const {counts,unhandled}=coverageSummary();
  const total=Object.values(FLIGHT_COVERAGE).reduce((sum,table)=>sum+Object.keys(table).length,0);
  assert.equal(STATUSES.reduce((sum,status)=>sum+counts[status],0),total);
  assert.equal(unhandled.length,counts.unhandled);
  assert.ok(unhandled.every(row=>row.reason));
});
