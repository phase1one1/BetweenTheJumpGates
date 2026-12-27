// Does the game still accept its own content? The same checks the server makes when it starts, in a second or two. Run it after every edit
// under content/, wording included: a spoken line over 300 characters keeps the server from starting (it happened on 2026-12-26).
//   node tools/reports/check-content.mjs     exit 1 when anything is refused. Linux Node, as in scripts/test.mjs.
import {validateAllContent} from '../../packages/sim/content-validation.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateCanonVoices} from '../../packages/sim/canon-speakers.mjs';
const problems=validateAllContent().filter(problem=>problem.severity!=='warning');
// Who may speak, where and in which year: the server refuses to start on a wrong one.
try{validateCanonVoices(missionDefinitions);}catch(error){problems.push({file:'content/missions',path:'voices',message:error.message});}
for(const {file,path,message} of problems)console.log(`REFUSED ${file} ${path}: ${message}`);
console.log(problems.length?`${problems.length} problem(s): the game will not start or will leave this out`:'content accepted');
process.exit(problems.length?1:0);
