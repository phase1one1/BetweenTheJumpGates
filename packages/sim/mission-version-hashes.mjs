// Content hash of each authored mission definition (code review ENG-7). A definition whose content changed must carry a new
// `version`; packages/sim/fixtures/mission-version-hashes.json records {version, hash} per id and
// consequences-content.test.mjs compares against it. Regenerate with `node tools/reports/write-mission-version-hashes.mjs`
// AFTER bumping the version. Generated contracts are not hashed: they are built per seed from contract types, not authored.
import {createHash} from 'node:crypto';

// Canonical JSON: object keys sorted, undefined dropped. Line endings in source files cannot change it.
export function canonicalJson(value){
  if(Array.isArray(value))return '['+value.map(item=>canonicalJson(item===undefined?null:item)).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().filter(key=>value[key]!==undefined).map(key=>JSON.stringify(key)+':'+canonicalJson(value[key])).join(',')+'}';
  if(typeof value==='function'||typeof value==='symbol')throw new Error('mission definitions must be plain data');
  return JSON.stringify(value)??'null';
}

export const missionHash=definition=>createHash('sha256').update(canonicalJson(definition)).digest('hex').slice(0,16);

export function missionVersionHashes(definitions){
  return Object.fromEntries(definitions.map(definition=>[definition.id,{version:definition.version,hash:missionHash(definition)}]).sort(([a],[b])=>a<b?-1:a>b?1:0));
}

// Compares current definitions with the committed fixture; returns a list of plain-language problems (empty when in step).
export function missionVersionProblems(definitions,fixture){
  const current=missionVersionHashes(definitions),problems=[],regenerate='run `node tools/reports/write-mission-version-hashes.mjs`';
  for(const [id,now] of Object.entries(current)){
    const pinned=fixture[id];
    if(!pinned){problems.push(`${id} is new: ${regenerate}`);continue;}
    if(now.hash!==pinned.hash&&now.version===pinned.version)problems.push(`${id} changed but is still version ${now.version}: bump its version, then ${regenerate}`);
    else if(now.version<pinned.version)problems.push(`${id} version went down (${pinned.version} -> ${now.version})`);
    else if(now.version!==pinned.version||now.hash!==pinned.hash)problems.push(`${id} is at version ${now.version} but the fixture has ${pinned.version}: ${regenerate}`);
  }
  for(const id of Object.keys(fixture))if(!current[id])problems.push(`${id} is in the fixture but no longer authored: ${regenerate}`);
  return problems;
}
