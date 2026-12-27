// Which harness made a result: a short hash of the files that a flight reads, as they stand, uncommitted edits included. What only reads finished results
// (pages, verdicts, report) and the tests are left out, so that writing a verdict does not throw a night's runs away.
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync} from 'node:fs';

/** What a flight reads outside this folder's top level. A test holds the list against the imports (mission.test.mjs). */
const ELSEWHERE=['parity/fights.mjs','parity/ship.mjs','parity/split.mjs','parity/whole.mjs','../review/limits.json'];
const here=new URL('./',import.meta.url),readers=/^(mission-pages|fork-pages|mission-verdicts|log-times|report|prove|known-gaps|agency|agency-report|campaign|compare|changes|revisions|promises|payoff-walk|walks|payoff-report|campaign-pages|trust)\.|\.test\.mjs$/;
/** A copy of the harness that was fitted to another game (revisions.mjs copyOf) has other files, and is the same harness all the same: it carries the
 * hash of the one it was made from in this file. */
export const STAMP='made-from.txt';
export const hashedFiles=(folder=here)=>[...readdirSync(folder).sort().filter(name=>/\.(mjs|json)$/.test(name)&&!readers.test(name)),...ELSEWHERE.filter(name=>existsSync(new URL(name,folder)))];
export function harnessHash(folder=here){
  const stamp=new URL(STAMP,folder);if(existsSync(stamp))return readFileSync(stamp,'utf8').trim();
  const hash=createHash('sha1');
  for(const name of hashedFiles(folder))hash.update(name+'\n'+readFileSync(new URL(name,folder),'utf8').replaceAll('\r\n','\n'));
  return hash.digest('hex').slice(0,6);
}
/** Stops a run whose harness is not the one it was planned with: somebody edited it in the middle of a sweep. */
export function sameHarness(job){
  if(!job.label||job.label.endsWith('-'+harnessHash()))return job.label;
  console.error(`The harness changed since this run was planned (${job.label}, now ${harnessHash()}). Start the sweep again.`);process.exit(3);
}
/** The labels in a set of results. More than one means that they cannot be read together. */
export const labelsOf=rows=>[...new Set(rows.map(row=>row.label??'no label'))].map(label=>({label,runs:rows.filter(row=>(row.label??'no label')===label).length}));
