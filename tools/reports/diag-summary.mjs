// Session summary of the host's diagnostic log (apps/server/diag-log.mjs). Read-only.
//   node tools/reports/diag-summary.mjs [--save captain-v7] [--since <ISO time | last>] [--file <path>]
// Prints at most about 15 lines: counts per kind, the top 3 new error messages, the worst server tick and checkpoint, the time range.
// `--since last` reads only lines newer than the end of the previous run (kept in .tmp/diag-summary-last.json, never committed).
// Anything that looks like an invite or host key is redacted.
import {existsSync,mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../..',import.meta.url));
const LAST_FILE=join(root,'.tmp','diag-summary-last.json');

export function redact(text){
  return String(text)
    .replace(/(invite|key|token|secret|code)(["'\s:=]+)[A-Za-z0-9_\-+/=.]{8,}/gi,'$1$2[redacted]')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g,'[redacted]');
}
export function parseLines(text){
  const out=[];
  for(const line of String(text).split('\n')){if(!line.trim())continue;try{const record=JSON.parse(line);if(record&&typeof record==='object'&&record.time)out.push(record);}catch{}}
  return out;
}
/** Named logs include the preceding rotated file; explicit files remain single-file reads. */
export function readRecords(file,includeRotated=false){
  if(!includeRotated)return parseLines(readFileSync(file,'utf8'));
  const paths=[file+'.1',file];
  const identity=path=>{try{const s=statSync(path);return s.dev+':'+s.ino;}catch(error){if(error.code==='ENOENT')return null;throw error;}};
  // A rename between reads could otherwise omit the newly rotated archive and advance the cursor past it.
  for(let attempt=0;attempt<5;attempt++){
    const before=paths.map(identity);
    try{
      const records=paths.flatMap((path,i)=>before[i]===null?[]:parseLines(readFileSync(path,'utf8')));
      const after=paths.map(identity);
      if(before.every((id,i)=>id===after[i]))return records;
    }catch(error){if(error.code!=='ENOENT')throw error;}
  }
  throw new Error('Diagnostic log rotated during reading; retry the summary.');
}
const tally=(records,name)=>{const counts=new Map();for(const record of records){const key=name(record);counts.set(key,(counts.get(key)??0)+1);}return [...counts].sort((a,b)=>b[1]-a[1]);};
const list=entries=>entries.slice(0,4).map(([name,count])=>name+' x'+count).join(', ');
const worst=(records,kind)=>{let best;for(const record of records)if(record.kind===kind&&(!best||record.durationMs>best.durationMs))best=record;return best&&best.durationMs+' ms at '+best.time.slice(11,19)+(best.rooms?' ('+Object.entries(best.rooms).slice(0,3).map(([room,ms])=>room+' '+ms).join(', ')+')':best.room?' ('+best.room+')':'')+(best.phases?' [most in '+Object.entries(best.phases)[0].join(' ')+' ms]':'')+(best.systems?' [systems: '+Object.entries(best.systems).slice(0,2).map(([system,ms])=>system+' '+ms).join(', ')+']':'')+(best.gcMs>best.durationMs/3?' [clearing up memory '+best.gcMs+' ms]':'')+(best.cpuMs<best.durationMs/2?' [the PC gave it only '+best.cpuMs+' ms]':'');};

export function summarize(records){
  const by=kind=>records.filter(record=>record.kind===kind);
  const lines=[];
  if(!records.length)return ['No diagnostic records in this range.'];
  lines.push('Range: '+records[0].time+' to '+records.at(-1).time+' ('+records.length+' records)');
  const errors=by('error');
  lines.push('Errors: '+errors.length+(errors.length?' by source: '+list(tally(errors,r=>r.source??'?')):''));
  const slow=by('slow-action');if(slow.length)lines.push('Slow actions: '+slow.length+': '+list(tally(slow,r=>r.source??'?')));
  const gaps=['frame-gap','state-gap','server-tick-gap'].filter(kind=>by(kind).length).map(kind=>kind+' x'+by(kind).length+' (worst '+worst(records,kind)+')');
  lines.push('Gaps: '+(gaps.join(', ')||'none'));
  const events=['link-drop','seat-drop','seat-rejoin','client-hang','server-error','growth','churn'].filter(kind=>by(kind).length);
  lines.push('Events: '+(events.map(kind=>kind+' x'+by(kind).length).join(', ')||'none'));
  for(const record of by('growth').slice(0,3))lines.push('  growth '+(record.counter??record.source)+' '+record.start+' -> '+record.end+' in '+(record.panel||'?'));
  for(const entry of tally(by('churn'),r=>(r.source??'?')+(r.message?' ['+r.message+']':'')).slice(0,3))lines.push('  churn '+entry[0]+' x'+entry[1]);
  const messages=tally([...errors,...by('server-error')],r=>String(r.message??'').slice(0,110));
  messages.slice(0,3).forEach(([message,count],i)=>lines.push('Error '+(i+1)+': '+message+(count>1?' (x'+count+')':'')));
  lines.push('Worst server tick: '+(worst(records,'server-tick')??'none')+'; worst checkpoint: '+(worst(records,'checkpoint')??'none'));
  // Async commits (sortie-save observeCommits): slow confirmations, retries and fatal ones.
  const confirmed=by('commit-confirmed'),retries=by('commit-retry'),fatal=by('commit-fatal');
  if(confirmed.length||retries.length||fatal.length){
    let slowest;for(const record of confirmed)if(!slowest||record.ms>slowest.ms)slowest=record;
    lines.push('Commits: slow confirmations x'+confirmed.length+(slowest?' (worst '+slowest.ms+' ms, '+slowest.attempts+' sends, at '+slowest.time.slice(11,19)+')':'')+', retries x'+retries.length+', fatal x'+fatal.length);
  }
  return lines.map(redact);
}

function argsOf(argv){
  const args={save:'captain-v7',since:undefined,file:undefined};
  for(let i=0;i<argv.length;i++){
    if(argv[i]==='--save')args.save=argv[++i];else if(argv[i]==='--since')args.since=argv[++i];else if(argv[i]==='--file')args.file=argv[++i];
  }
  return args;
}
function main(){
  const args=argsOf(process.argv.slice(2));
  const file=args.file??join(process.env.B5_DIAG_DIR??join(root,'logs','diag'),String(args.save).replace(/[^A-Za-z0-9_-]/g,'_')+'.jsonl');
  if(!existsSync(file)&&!(args.file===undefined&&existsSync(file+'.1'))){console.log('No diagnostic log at '+file);return;}
  let records;
  try{records=readRecords(file,args.file===undefined);}catch(error){console.error('Could not read diagnostic log: '+error.message);process.exitCode=1;return;}
  let since=args.since;
  if(since==='last'){try{since=JSON.parse(readFileSync(LAST_FILE,'utf8'))[args.save];}catch{since=undefined;}}
  if(since){const from=Date.parse(since);if(Number.isFinite(from))records=records.filter(record=>Date.parse(record.time)>from);}
  console.log(summarize(records).join('\n'));
  if(args.since==='last'&&records.length){
    let all={};try{all=JSON.parse(readFileSync(LAST_FILE,'utf8'));}catch{}
    all[args.save]=records.at(-1).time;
    try{mkdirSync(dirname(LAST_FILE),{recursive:true});writeFileSync(LAST_FILE,JSON.stringify(all));}catch{}
  }
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])main();
