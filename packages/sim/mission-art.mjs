// Mission art (docs/plans/mission-art-plan.md section 6). The manifest content/missions/mission-art.json maps a mission to its briefing
// plate, its branch outcome plates, the pictures of single docked scenes and the failure kind of each failure ending. It lives outside the mission definitions, so adding art
// never changes a mission version, a mission hash or a save. Pure helpers: the manifest is always passed in.
const MAX_ALIAS_DEPTH=4;
const FAILURE_PREFIX='failure:';
const CONTRACT_PREFIX='contract:';

// The manifest entry of a mission, following `alias` (the whole entry) a few steps. null when the mission has no art.
export function artEntry(manifest,missionId){
  let entry=manifest?.missions?.[missionId];
  for(let depth=0;entry?.alias&&depth<MAX_ALIAS_DEPTH;depth++)entry=manifest.missions[entry.alias];
  return entry&&!entry.alias?entry:null;
}
// A generated contract's template ('intercept', 'convoy', ...) from its definition id ('contract-intercept-<port>-<epoch>'), else ''.
export const contractTemplateOf=id=>/^contract-([a-z]+)-/.exec(String(id))?.[1]??'';
// The plate for a contract template, following `{alias}` rows; '' when it has none.
export function contractArtFile(manifest,template){
  let row=manifest?.contracts?.[template];
  for(let depth=0;row&&typeof row==='object'&&depth<MAX_ALIAS_DEPTH;depth++)row=manifest.contracts[row.alias];
  return typeof row==='string'?row:'';
}
// The terminals of an outcome row: `terminal` is one '<node>/<choice>' or a list of them (several routes, one plate). `formerTerminal` is an
// ending of an older version, for runs that were already under way when the mission changed.
export const outcomeTerminals=row=>[].concat(row?.terminal??[]);
// The briefing plate path (relative to apps/client/mission-art/), or ''. `briefAlias` borrows another mission's plate.
export function briefArtFile(manifest,missionId){
  const entry=manifest?.missions?.[missionId];
  if(entry?.briefAlias)return artEntry(manifest,entry.briefAlias)?.brief??'';
  return artEntry(manifest,missionId)?.brief??'';
}
// The picture of one docked scene (the manifest's `scenes`, by mission and node), or ''.
export const sceneArtFile=(manifest,missionId,nodeId)=>manifest?.scenes?.[missionId]?.[nodeId]??'';
// A run's choices as `<nodeId>/<choiceId>` pairs, oldest first. history holds {node} entries (entering a node) and {choice} entries
// (a choice taken at the node entered last), so a choice's node is the last node entry before it.
export function choicePairs(history){
  const pairs=[];let node=null;
  for(const row of history??[]){
    if(row?.node)node=row.node;
    else if(row?.choice&&node)pairs.push(node+'/'+row.choice);
  }
  return pairs;
}
// What art a finished run earns: an outcome id (success), 'failure:<kind>' (a mapped failure ending), or null (no art). The ending is the
// last choice taken; the first outcome whose terminal matches and whose `chose` pairs are all in the history wins.
export function missionArtOutcome(manifest,missionId,run){
  if(!run||(run.stage!=='success'&&run.stage!=='failure'))return null;
  const entry=artEntry(manifest,missionId);
  // A generated contract has no entry of its own: its result shows the template's plate (a failure too).
  if(!entry){const template=contractTemplateOf(missionId);return contractArtFile(manifest,template)?CONTRACT_PREFIX+template:null;}
  const pairs=choicePairs(run.history),last=pairs.at(-1);
  if(!last)return null;
  if(run.stage==='failure'){
    // A shared ending can have a different plate when this run recorded a specific event.
    // The campaign's current flags may describe a different flight, especially during replay.
    const match=entry.failureEvents?.[last];
    const fired=match&&run.receipts?.includes(run.id+':'+match.node+':event:'+match.event);
    const kind=fired?match.kind:entry.failures?.[last];
    return kind?FAILURE_PREFIX+kind:null;
  }
  const outcome=(entry.outcomes??[]).find(row=>(outcomeTerminals(row).includes(last)||row.formerTerminal===last)&&(row.chose??[]).every(pair=>pairs.includes(pair))&&(!row.choseAny?.length||row.choseAny.some(pair=>pairs.includes(pair))));
  return outcome?.file?outcome.id:null;// `file: null`: no picture shows this ending yet
}
// The plate path for a stored `result.art` code, or ''. Failure codes use the chapter's failure plate catalog.
export function resultArtFile(manifest,missionId,art){
  if(typeof art!=='string'||!art)return '';
  if(art.startsWith(CONTRACT_PREFIX))return contractTemplateOf(missionId)===art.slice(CONTRACT_PREFIX.length)?contractArtFile(manifest,art.slice(CONTRACT_PREFIX.length)):'';
  const entry=artEntry(manifest,missionId);
  if(!entry)return '';
  if(art.startsWith(FAILURE_PREFIX))return manifest.failurePlates?.[entry.chapter]?.[art.slice(FAILURE_PREFIX.length)]??'';
  return (entry.outcomes??[]).find(row=>row.id===art)?.file??'';
}
