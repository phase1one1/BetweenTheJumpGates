#!/usr/bin/env node
// Many mission measurements in one process (the sim is loaded once, about 2-3 s on /mnt/c).
//   node tools/reports/measure-missions.mjs <id,id> [--node id] [--ships a,b] [--seeds n] [--pilot skill | --human aimer] [--focus] [--no-charge-travel] [--details] [--json out]
// --details needs --node. Reports all-seed pressure medians and outcomes, preserving per-seed flights in --json.
// Without --node every flown node of each mission is measured by full replays (measureDifficulty, human model only: method 'replay').
// With --node the mission is played once to that node and each seed flies it from a copy (measureNode: method 'node'); --pilot flies the
// player model of that skill. --focus ticks only the systems that can touch the fight (regional.mjs focusSystems). Run with the Linux Node
// (WSL), like the tests.
import {writeFileSync} from 'node:fs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {measureDifficulty,STARTER_LOADOUT,HUMAN_AIMER,pct} from '../../packages/sim/mission-combat-flight.mjs';
import {measureNode,NODE_ROW_CAVEAT} from '../../packages/sim/mission-measure.mjs';
import {AIMERS} from '../../packages/sim/aim-assist-eval.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {SKILLS} from '../../packages/sim/pilot-model.mjs';

const usage='usage: measure-missions.mjs <id,id> [--node id] [--ships a,b] [--seeds n] [--pilot skill | --human aimer] [--focus] [--no-charge-travel] [--details] [--json out]';
const fail=message=>{console.error(message+'\n'+usage);process.exit(2);};
const args=process.argv.slice(2),valued=new Set(['--node','--ships','--seeds','--pilot','--human','--json']);
const flag=name=>{const at=args.indexOf(name);if(at<0)return undefined;const value=args[at+1];if(value===undefined||value.startsWith('--'))fail(name+' needs a value');return value;};
for(const arg of args)if(arg.startsWith('--')&&!valued.has(arg)&&arg!=='--focus'&&arg!=='--no-charge-travel'&&arg!=='--details')fail('unknown option '+arg);
const ids=(args[0]&&!args[0].startsWith('--')?args[0]:'').split(',').filter(Boolean);
if(!ids.length)fail('no mission ids');
const nodeId=flag('--node'),ships=(flag('--ships')??STARTER_LOADOUT).split(',').filter(Boolean),seedText=flag('--seeds')??'6',seeds=Number(seedText);
const skill=flag('--pilot'),humanAimer=flag('--human'),aimer=humanAimer??HUMAN_AIMER,focus=args.includes('--focus'),chargeTravel=!args.includes('--no-charge-travel'),out=flag('--json');
if(!/^\d+$/.test(seedText)||seeds<1||seeds>500)fail('--seeds must be a whole number from 1 to 500');
if(!ships.length)fail('--ships needs at least one loadout');
for(const ship of ships)if(!describeLoadout(ship))fail('unknown ship loadout '+ship);
if(!Object.hasOwn(AIMERS,aimer))fail('unknown --human aimer '+aimer+' (one of '+Object.keys(AIMERS).join(', ')+')');
if(skill&&humanAimer)fail('--pilot and --human are alternatives');
if(skill&&!Object.hasOwn(SKILLS,skill))fail('unknown --pilot skill '+skill+' (one of '+Object.keys(SKILLS).join(', ')+')');
if(skill&&!nodeId)fail('--pilot needs --node (full replays fly the human model)');
const details=args.includes('--details');
if(details&&!nodeId)fail('--details needs --node');

const rows=[];
for(const id of ids){
  const definition=missionDefinitions.find(entry=>entry.id===id);
  if(!definition){rows.push({mission:id,error:'unknown mission'});continue;}
  for(const loadout of ships){
    const started=performance.now();
    const measured=nodeId?[measureNode(definition,nodeId,{loadout,seeds,aimer,focus,details,chargeTravel:chargeTravel&&!!skill,...(skill&&{pilot:{skill}})})]
      :measureDifficulty(definition,{loadout,seeds,aimer,focus}).map(row=>({...row,method:'replay',focus}));
    const wall=(performance.now()-started)/1000;
    for(const {flights,lefts,...row} of measured)rows.push({mission:id,ship:loadout,...row,...(details&&out&&{flights}),wall:+wall.toFixed(1)});
  }
}
const cell=(text,width)=>String(text).padEnd(width);
console.log(cell('mission',22)+cell('node',14)+cell('ship',22)+cell('method',13)+cell('runs',6)+cell('win',6)+cell('left',6)+cell('clear s',9)+cell('trip s',8)+'wall s');
for(const row of rows)console.log(cell(row.mission,22)+cell(row.nodeId??'-',14)+cell(row.ship??'-',22)+cell(row.method?row.method+(row.focus?'+focus':''):'-',13)+(row.error?row.error:
  cell(row.runs,6)+cell(pct(row.win),6)+cell(pct(row.left),6)+cell(row.ttk==null?'n/a':row.ttk.toFixed(0),9)+cell(row.chargedSeconds===undefined?'-':row.chargedSeconds.toFixed(0),8)+row.wall+(row.method==='node'?'  capture seed '+row.captureSeed+' (tries '+row.captureTries+')':'')));
const clearMeaning='clear s (JSON ttk) measures the first observed lull with no live hostiles on winning flights. Later waves can still arrive.';
console.log(clearMeaning);
for(const row of rows)if(row.pressureMedians){
  const p=row.pressureMedians;
  console.log('  '+row.mission+' '+row.nodeId+' '+row.ship+' flights',row.outcomes,'pilot losses',row.pilotLosses,'node outcomes',row.nodeOutcomes,'ceasefire violations',row.ceasefireViolations);
  if(row.afterLoss)console.log('  watched after pilot loss',row.afterLoss.watched,'resolved during observation',row.afterLoss.resolved);
  console.log('  medians over all seeds: '+p.targetedSeconds+' s targeted in '+p.end+' s, '+p.directed+' directed, '+p.contacts+' contacts, '+p.misses+' misses, '+p.pending+' unresolved, '+p.damageReceived+' mission damage taken, '+p.longestFireGap+' s longest fire gap'+(p.inZoneSeconds===undefined?'':', '+p.inZoneSeconds+' s on defense, '+p.qualifyingDamage+' qualifying damage dealt'));
}
if(rows.some(row=>row.method==='node'))console.log(NODE_ROW_CAVEAT);
for(const row of rows)if(row.legs?.length)console.log('  '+row.mission+' '+row.nodeId+' trip legs (charged on the mission clock): '+row.legs.map(leg=>leg.from+' > '+leg.to+' '+leg.metres+' m '+leg.seconds.toFixed(0)+' s').join('; '));
const pressureNotes=[
  'Flight wins and pressure stop at pilot loss. Detailed model rows observe up to 240 more seconds without confirming recovery. Node outcomes include that interval. Pending means the node is still active.',
  'Closest range in meters excludes held, retreating and ceased contacts. Marked and unmasked count distinct ships designated by this pilot. Lowest allied strength and peak ward strain are fractions observed during flight.',
  'The total covers the flown node, including approach and quiet tail. Group waves collect ships first observed in the same tick. Times are seconds from flight start.',
  'Targeting counts time selected by mission NPCs before range and occlusion checks. Overlapping attackers count once per tick.',
  'Directed fire counts discharges aimed at this pilot. Each sustained beam counts once. Misses include interceptions and scenery. Pending shots remain unresolved.',
  'Longest fire gap includes the opening and tail. Ceasefire violations count new discharges aimed at the pilot by ships flagged missionCeased.',
  'Damage received sums recorded shield, armor and hull losses from mission ships. Other damage is separate. Qualifying damage is the pilot’s accepted defense damage before caps.'
];
if(out)writeFileSync(out,JSON.stringify({seeds,focus,pilot:skill?{skill}:{human:aimer},clearMeaning,...(details&&{pressureNotes}),rows},null,1));
