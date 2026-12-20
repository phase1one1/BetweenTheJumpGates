// Fixed, bounded replays of existing tests; simulation traces are printed by the tests.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const scenarios={
  'boarding-success':{file:'packages/sim/mission-flown-boarding.test.mjs',pattern:'flown Ship of Tears boarding seed 7',trace:'boarding timeline ',milestone:'manifest recovered; onboard choice'},
  'boarding-loss':{file:'packages/sim/mission-flown-boarding.test.mjs',pattern:'flown Ship of Tears boarding seed 1',trace:'boarding timeline ',milestone:'courier lost; report at Cutter Anchorage'},
  convoy:{file:'packages/sim/mission-flown-convoy.test.mjs',pattern:'generated convoy flies continuously from berth',trace:'convoy trace ',milestone:'ward crosses and continues in destination system'},
  'boarding-coop':{file:'packages/sim/mission-flown-boarding.test.mjs',pattern:'co-op Ship of Tears boarding flight',trace:'co-op boarding trace ',milestone:'cover pilot engages the escorts and the boarding pilot recovers the manifest'},
  'convoy-coop':{file:'packages/sim/mission-flown-convoy.test.mjs',pattern:'co-op convoy gate flight',trace:'co-op convoy trace ',milestone:'wingmate leads the crossing and both pilots continue with the ward'},
};
const name=process.argv[2],scenario=Object.hasOwn(scenarios,name)?scenarios[name]:null;
if(!scenario||process.argv.length!==3){
  console.error('Usage: node tools/reports/mission-replay.mjs '+Object.keys(scenarios).join('|'));
  process.exitCode=2;
}else{
  console.log(`Replay ${name}: running ${scenario.pattern}; expected milestone: ${scenario.milestone}`);
  const result=spawnSync(process.execPath,['--test','--test-concurrency=1','--test-name-pattern',scenario.pattern,scenario.file],{
    cwd:fileURLToPath(new URL('../../',import.meta.url)),encoding:'utf8',timeout:300000,maxBuffer:4*1024*1024
  });
  if(result.stdout)process.stdout.write(result.stdout);
  if(result.stderr)process.stderr.write(result.stderr);
  if(result.error||result.status!==0){
    console.error(`Replay ${name} failed during ${scenario.pattern}: ${result.error?.message??`exit ${result.status}${result.signal?`, signal ${result.signal}`:''}`}`);
    process.exitCode=result.status||1;
  }else if(!result.stdout?.includes(scenario.trace)){
    console.error(`Replay ${name} failed: expected ${scenario.trace.trim()} output was missing; the test pattern may be stale.`);
    process.exitCode=1;
  }else console.log(`Replay ${name} passed: ${scenario.milestone}`);
}
