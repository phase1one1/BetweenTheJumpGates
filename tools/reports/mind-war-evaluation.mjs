// Usage: node tools/reports/mind-war-evaluation.mjs [register|unregistered] [survive|lost] [solo|coop] > trace.json
import {evaluateMindWar} from '../../packages/sim/mind-war-evaluation.mjs';
import {serializeMissionTrace} from '../../packages/sim/mission-evaluator.mjs';
const [choice='register',outcome='survive',crew='coop']=process.argv.slice(2);
if(!['register','unregistered'].includes(choice)||!['survive','lost'].includes(outcome)||!['solo','coop'].includes(crew)){
  process.stderr.write('Usage: node tools/reports/mind-war-evaluation.mjs [register|unregistered] [survive|lost] [solo|coop]\n');
  process.exitCode=1;
}else process.stdout.write(serializeMissionTrace(evaluateMindWar({choice,survives:outcome==='survive',coop:crew==='coop'}))+'\n');
