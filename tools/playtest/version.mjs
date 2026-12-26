// Which harness made a result: a short hash of the files here as they stand, uncommitted edits included. What only reads finished results
// (pages, verdicts, report) and the tests are left out, so that writing a verdict does not throw a night's runs away.
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';

const here=new URL('./',import.meta.url),readers=/^(mission-pages|fork-pages|mission-verdicts|log-times|report|prove|known-gaps|agency|agency-report|campaign|compare|changes|revisions|promises|payoff-walk|walks|payoff-report|campaign-pages|trust)\.|\.test\.mjs$/;
export function harnessHash(folder=here){
  const hash=createHash('sha1');
  for(const name of readdirSync(folder).sort())if(/\.(mjs|json)$/.test(name)&&!readers.test(name))hash.update(name+'\n'+readFileSync(new URL(name,folder),'utf8').replaceAll('\r\n','\n'));
  return hash.digest('hex').slice(0,6);
}
/** Stops a run whose harness is not the one it was planned with: somebody edited it in the middle of a sweep. */
export function sameHarness(job){
  if(!job.label||job.label.endsWith('-'+harnessHash()))return job.label;
  console.error(`The harness changed since this run was planned (${job.label}, now ${harnessHash()}). Start the sweep again.`);process.exit(3);
}
/** The labels in a set of results. More than one means that they cannot be read together. */
export const labelsOf=rows=>[...new Set(rows.map(row=>row.label??'no label'))].map(label=>({label,runs:rows.filter(row=>(row.label??'no label')===label).length}));
