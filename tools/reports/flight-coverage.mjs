#!/usr/bin/env node
// What the mission flight harness flies, shortcuts or ignores (packages/sim/mission-flight-coverage.mjs), and where it disagrees with the engine.
//   node tools/reports/flight-coverage.mjs [--all]     (Linux Node, like the tests; --all also lists the shortcuts)
import {missionDefinitions} from '../../content/missions/index.mjs';
import {FLIGHT_COVERAGE,STATUSES,coverageSummary,coverageProblems} from '../../packages/sim/mission-flight-coverage.mjs';

const {counts,byCategory,unhandled}=coverageSummary();
console.log('flight coverage: '+STATUSES.map(status=>counts[status]+' '+status).join(', '));
for(const [category,row] of Object.entries(byCategory))console.log('  '+category.padEnd(16)+STATUSES.map(status=>status+' '+row[status]).join('  '));
console.log('\nunhandled ('+unhandled.length+'):');
for(const row of unhandled)console.log('  '+(row.category+' '+row.key).padEnd(34)+row.reason);
if(process.argv.includes('--all')){
  console.log('\nshortcuts:');
  for(const [category,table] of Object.entries(FLIGHT_COVERAGE))for(const [key,row] of Object.entries(table))if(row.status==='shortcut')console.log('  '+(category+' '+key).padEnd(34)+row.reason);
}
const problems=coverageProblems(missionDefinitions);
console.log('\nagainst the engine: '+(problems.length?problems.length+' problem(s)':'no problems'));
for(const line of problems)console.log('  '+line);
process.exit(problems.length?1:0);
