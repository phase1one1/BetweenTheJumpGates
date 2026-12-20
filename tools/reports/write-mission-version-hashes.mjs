// Writes packages/sim/fixtures/mission-version-hashes.json: {version, hash} of every authored mission definition (review ENG-7).
//
//   node tools/reports/write-mission-version-hashes.mjs [--init]
//
// Run it after you bump a mission's `version`. It refuses to record a definition whose content changed while its version did not
// (that is the mistake the check exists to catch). --init skips that refusal for a first run or a deliberate full reset.
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {legacyMissionDefinitions as missionDefinitions} from '../../content/missions/index.mjs'; // as authored: the coop policy adds 1 to version at load
import {missionVersionHashes} from '../../packages/sim/mission-version-hashes.mjs';

const target=fileURLToPath(new URL('../../packages/sim/fixtures/mission-version-hashes.json',import.meta.url));
const next=missionVersionHashes(missionDefinitions);
if(!process.argv.includes('--init')&&existsSync(target)){
  const old=JSON.parse(readFileSync(target,'utf8')),stale=[];
  for(const [id,now] of Object.entries(next))if(old[id]&&old[id].hash!==now.hash&&old[id].version===now.version)stale.push(id);
  if(stale.length){console.error('Bump the version of these changed missions first, then rerun:\n  '+stale.join('\n  '));process.exit(1);}
}
mkdirSync(dirname(target),{recursive:true});
writeFileSync(target,JSON.stringify(next,null,1)+'\n');
console.log(`wrote ${Object.keys(next).length} mission hashes to packages/sim/fixtures/mission-version-hashes.json`);
