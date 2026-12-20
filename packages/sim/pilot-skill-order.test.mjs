// Skill ordering of the player model in real mission fights (playFlown, pilot: path): over 8 seeds, win rate and median health left
// (a loss counts as 0) satisfy novice <= average <= skilled, in one chapter 1 and one chapter 3 fight. Slow (minutes); run on its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {playFlown,STARTER_LOADOUT} from './mission-combat-flight.mjs';
import {median} from './pilot-bench.mjs';

const SEEDS=8;
function measure(missionId,nodeId,skill){
  const definition=missionDefinitions.find(mission=>mission.id===missionId),rows=[];
  for(let seed=1;seed<=SEEDS;seed++){
    const flight=playFlown(definition,{definitions:missionDefinitions,loadout:STARTER_LOADOUT,pilot:{skill,seed}}).flights.find(entry=>entry.nodeId===nodeId);
    rows.push(flight?.won?flight.fraction:-1);// -1: lost (or never reached)
  }
  return {win:rows.filter(left=>left>=0).length/SEEDS,left:median(rows.map(left=>Math.max(0,left)))};
}
test('a run for the gate (ranger-long-watch hold): no tier times out chasing pursuers',{timeout:1800000},()=>{
  const definition=missionDefinitions.find(mission=>mission.id==='ranger-long-watch'),limit=(definition.nodes.hold.timeout??240)+20;
  for(const skill of ['novice','average','skilled'])for(const seed of [1,2,3]){
    const flight=playFlown(definition,{definitions:missionDefinitions,loadout:'white-star-ranger',pilot:{skill,seed}}).flights.find(entry=>entry.nodeId==='hold');
    assert.ok(flight,skill+' seed '+seed+' flew the hold node');
    console.log('[pilot-skill-order] hold '+skill+' '+seed+' '+(flight.won?'won':'lost')+' '+flight.left+' '+Math.round(flight.seconds)+' s');
    assert.ok(flight.won||flight.lost,skill+' seed '+seed+' neither won nor died: '+Math.round(flight.seconds)+' s of '+limit);
  }
});
for(const [missionId,nodeId] of [['ch1-firing-line','trader'],['ch3-severed-dreams','disable']]){
  test('skills are ordered in '+missionId+' '+nodeId,{timeout:1800000},()=>{
    const [novice,average,skilled]=['novice','average','skilled'].map(skill=>measure(missionId,nodeId,skill));
    const text=JSON.stringify({novice,average,skilled});
    assert.ok(novice.win<=average.win&&average.win<=skilled.win,'win '+text);
    assert.ok(novice.left<=average.left&&average.left<=skilled.left,'left '+text);
  });
}
