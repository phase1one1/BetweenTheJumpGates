// The payoff report: node tools/playtest/payoff-report.mjs <campaign folder> <report.md>. See promises.mjs for what counts as what.
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {deadKeys,payoffSites,plain,promisesOf,tally} from './promises.mjs';

const [folder,out]=process.argv.slice(2),read=file=>JSON.parse(readFileSync(file,'utf8')),titles=new Map(missionDefinitions.map(row=>[row.id,row.title]));
const characters=readdirSync(folder,{withFileTypes:true}).filter(row=>row.isDirectory()&&existsSync(join(folder,row.name,'state.json'))).map(row=>({...read(join(folder,row.name,'state.json')),folder:join(folder,row.name)}));
// A flown campaign, as its pilot saw it.
const flown=characters.map(({character,done,folder})=>({name:character,missions:done.filter(row=>row.how==='flown').map(row=>{const run=read(join(folder,row.result));
  return {mission:run.mission,nodes:new Set(run.nodes),words:plain([...run.said.map(line=>line.text),...run.steps.flatMap(step=>[step.words??''])].join(' ')),offered:new Set(run.choices.flatMap(choice=>choice.offered.map(plain))),groups:new Set(),flags:run.start.flags,answers:run.choices.map(choice=>choice.node+'/'+choice.id),version:run.version};})}));
const book=existsSync(join(folder,'walks.json'))?read(join(folder,'walks.json')):{campaigns:[]};
const walked=book.campaigns.map(({name,missions})=>({name,missions:missions.map(row=>({...row,nodes:new Set(row.nodes),offered:new Set(row.offered.map(plain)),groups:new Set(row.groups),answers:row.choices}))}));
const sites=payoffSites(missionDefinitions),promises=promisesOf(missionDefinitions,sites),dead=deadKeys(missionDefinitions,sites),seen=tally(sites,flown),given=tally(sites,walked);
const buried=site=>site.keys.length&&site.keys.every(key=>dead.has(key)),inFlight=site=>/^hail|^encounter/.test(site.where),clean=text=>String(text??'').replaceAll('|','/').replace(/\s+/g,' ').trim(),short=(text,size=130)=>{const words=clean(text);return words.length>size?words.slice(0,size).replace(/\s\S*$/,'')+' …':words;};
const name=id=>titles.get(id)??id,what=site=>({line:`${site.speaker?site.speaker+': ':''}“${short(site.text)}”`,answer:`the answer “${short(site.text)}”`,road:`the scene “${short(site.text)}”`,ship:`the ships “${site.text}”`,gear:'the mission’s piece of equipment',offer:'the offer of the mission',event:site.where})[site.kind];
function evidence(site){
  const a=seen.get(site.id),b=given.get(site.id);
  if(buried(site))return '**can never come**: nothing in the game leaves this mark any more';
  if(a.shown)return 'seen on screen ('+a.by.join(', ')+')';
  if(['offer','gear','event'].includes(site.kind))return 'not checked: it has no words of its own';
  if(b.shown)return `given to ${b.shown} of ${b.passed} walked campaigns; not flown past with this mark`;
  if(inFlight(site))return a.passed?`not heard by the ${a.passed} pilots who flew there`:'said in flight; nobody has flown there';
  if(a.held+b.held)return `**never came** to ${a.held+b.held} campaigns that passed the place with this mark`;
  return b.passed+a.passed?`not known: none of the ${b.passed+a.passed} campaigns that passed had this mark`:'nobody has been there yet';
}
const lines=[],say=(...rows)=>lines.push(...rows),table=(head,rows)=>say('| '+head.join(' | ')+' |','|'+head.map(()=>'---').join('|')+'|',...rows.map(row=>'| '+row.join(' | ')+' |'),'');
const never=sites.filter(site=>!buried(site)&&['line','answer','road'].includes(site.kind)&&!inFlight(site)&&!seen.get(site.id).shown&&!given.get(site.id).shown),came=never.filter(site=>seen.get(site.id).held+given.get(site.id).held),unknown=never.filter(site=>!came.includes(site)&&seen.get(site.id).passed+given.get(site.id).passed);
const empty=promises.filter(row=>row.says&&!row.sites.some(site=>!buried(site))&&!row.beside.length),nothing=promises.filter(row=>!row.says&&!row.sites.some(site=>!buried(site))&&!row.beside.length);
const flownCount=flown.reduce((sum,row)=>sum+row.missions.length,0),shown=sites.filter(site=>seen.get(site.id).shown).length,walkedOnly=sites.filter(site=>!seen.get(site.id).shown&&given.get(site.id).shown).length;
say('# What came of your choices','',`Every answer that leaves something behind, and what a later mission showed because of it. Made by \`node scripts/playtest.mjs payoffs\`, version ${characters[0]?.label??'not flown'}.`,'',
  '## How to read it','',
  `- **Seen on screen**: a test pilot flew the campaign with one save and read the words there. ${characters.map(row=>`*${row.character}* flew ${row.done.filter(one=>one.how==='flown').length} missions${row.over?'':', and has not reached the end of the campaign'}`).join(', ')||'Nobody has flown yet'}.`,
  `- **Given**: ${walked.length} more campaigns were played through the game’s own orders with answers and lost fights drawn at random, without the flying. The game chose the line for that pilot; nobody read it on a screen.`,
  '- **Never came**: pilots passed the place with the mark it asks for, and the line, answer or scene came to none of them.',
  '- **Not known**: nobody who passed had the mark. Most of these marks come from something done in flight, which needs a flown campaign; a few need a rare mix of answers.','- This says what appears. It does not say whether it is good.','',
  '## In short','',`- ${promises.length} answers leave something behind or speak of later. ${sites.length} places in later missions read what an earlier one left.`,`- ${shown} of those places were seen on screen, ${walkedOnly} more were given to a walked pilot, ${sites.filter(buried).length} can never come, ${came.length} never came, ${unknown.length} are not known.`,
  `- ${empty.length} answers promise something in words, and no later mission, person or place reads what they leave.`,`- ${nothing.length} more answers leave a mark that nothing reads. They promise nothing in their text, though the card may say that someone will remember.`,'');
say('## Can never come','',sites.some(buried)?'The words are written, and nothing the player can do turns them on.':'None.','');if(sites.some(buried))table(['Mission','What','Needs'],sites.filter(buried).map(site=>[name(site.mission),what(site),site.keys.join(' or ')]));
say('## Never came','',came.length?'The pilot had the mark and was there. Each is worth one look: another line always takes its place, it asks for something more, or no road leads to it.':'None.','');if(came.length)table(['Mission','What','Needs','Campaigns past it with the mark'],came.map(site=>[name(site.mission),what(site),site.keys.join(', '),seen.get(site.id).held+given.get(site.id).held]));
say('## Not known','',unknown.length?'Nobody who passed had the mark: it comes from something done in flight, or from a rare mix of answers and losses.':'None.','');if(unknown.length)table(['Mission','What','Needs'],unknown.map(site=>[name(site.mission),what(site),site.keys.join(', ')]));
say('## Promised in words, and nothing reads it','','The answer speaks of later. Nothing it leaves behind is read by a later mission, by a person’s confidence or by the talk in the bars.','');table(['Mission','Answer','What it says'],empty.map(row=>[name(row.mission),`“${clean(row.label)}”`,short(row.says,260)]));
const money=promises.filter(row=>row.paid&&row.sites.length+row.beside.length&&!row.sites.some(site=>site.kind!=='line'));
say('## Promised money, and got a remark','','The answer says that it may pay or can be traded later. What later missions have for it is a line of talk.','');table(['Mission','Answer','What it says','What comes'],money.map(row=>[name(row.mission),`“${clean(row.label)}”`,short(row.says,200),[...row.sites.map(site=>name(site.mission)+': '+what(site)),...row.beside].join('; ')]));
if(book.clashes?.length){say('## Scenes that disagree with the pilot’s own past','','Found in the walked campaigns. “To read” is a question for a reader, not a fault.','');table(['Mission','What','Campaigns'],book.clashes.map(row=>[name(row.mission),(row.read?'To read: ':'')+clean(row.saw),row.campaigns]));}
say('## Every answer, and what came of it','');
for(const id of [...new Set(promises.map(row=>row.mission))]){
  say('### '+name(id),'');
  for(const row of promises.filter(row=>row.mission===id)){
    say(`- **“${clean(row.label)}”** (${clean(row.title)})`);
    for(const site of row.sites)say(`  - ${name(site.mission)}: ${what(site)}. ${evidence(site)[0].toUpperCase()+evidence(site).slice(1)}.`);
    for(const beside of row.beside)say(`  - Beside the missions: ${beside}. Not checked on screen.`);
    if(!row.sites.length&&!row.beside.length)say('  - Nothing later reads it.');
  }
  say('');
}
writeFileSync(out,lines.join('\n').trimEnd()+'\n');
console.log(`Wrote ${out}: ${promises.length} answers, ${sites.length} places; seen on screen ${shown}, given ${walkedOnly}, can never come ${sites.filter(buried).length}, never came ${came.length}, not known ${unknown.length}, promised and empty ${empty.length}. ${flownCount} missions flown, ${walked.length} campaigns walked.`);
