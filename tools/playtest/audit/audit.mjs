// What the game shows and lets a player do, against what the test pilot notices and does. The left side is read from the client's code each time,
// so that a new HUD element, key or part of the view shows up here as a row nobody has filled in. The judgement is in rows.json.
// node tools/playtest/audit/audit.mjs [folders with runs, for how often] [--out file.md]
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const client=new URL('../../../apps/client/',import.meta.url),read=name=>readFileSync(new URL(name,client),'utf8');
const files=readdirSync(client).filter(name=>/\.m?js$/.test(name)&&!/\.test\./.test(name)),all=(text,pattern)=>[...text.matchAll(pattern)].map(m=>m[1]);
const PILOT=['hands','mission-player','errands','screen','seat'].map(name=>readFileSync(new URL(`../${name}.mjs`,import.meta.url),'utf8')).join('\n');
// Panels made by scripts that are seen in port or in a menu; the flight ones count.
const FLIGHT_MADE=['championContact','flightRadio','hyperOverlay','beatLayer','beatPointer','flightObserve','leaveReplay','replayFollowNotice','missionResult','departureCatch','patrolChoice','payWithdrawal','psiDeals','psiNotice','psiFine','flightLaw','lawBanner','prizeOffer','tradeRequestPopup','tradeRequestPopupTitle','tradeRequestPopupBody','traitCueLine','traitStrip','traitFlash','openCommsLog','commsLog','campaignReplayDebrief','campaignReplayInterrupted'];
const PORT_MADE=/^(volume|soundtrack|bl-reason|campaign|commsLogTitle|eq-|trade|player|mount|choice-|findMission|ship-slot|standing-|outfit|ammo|savingIndicator|service-|shipping|social|soundCredits)/;

/** Everything the client has, by kind. */
export function clientLists(){
  const html=read('index.html'),hud=html.slice(html.indexOf('<section id="hud"'),html.indexOf('<section id="port"'));
  const made=[...new Set(files.flatMap(name=>all(read(name),/\.id\s*=\s*'([\w-]+)'/g)))].filter(id=>!html.includes(`id="${id}"`));
  const main=read('main.js'),keys=new Set(files.flatMap(name=>all(read(name),/'((?:Key[A-Z]|Digit\d|Arrow\w+|Space|Tab|Escape|Comma|Period|Slash|Quote|Semicolon|Backquote|Equal|Minus|Bracket\w+|Backspace|Enter|Shift(?:Left|Right)|Control\w+|Home|End|Page\w+))'/g)));
  return {information:[...new Set([...all(hud,/ id="([^"]+)"/g).filter(id=>id!=='hud'),...made.filter(id=>!PORT_MADE.test(id)||FLIGHT_MADE.includes(id))])],
    scene:[...new Set(all(read('scene.js'),/from '\.\/([\w-]+)\.m?js'/g))],
    sound:[...new Set(all(main,/audio\??\.(\w+)\(/g))],
    controls:[...keys],
    port:[...new Set(all(read('port-desk.js'),/(?:entries\.push\(|news=)\['(\w+)'/g))]};
}
/** Items of the client in no row, and rows about things the client no longer has. */
export function unfilled(rows=JSON.parse(readFileSync(new URL('rows.json',import.meta.url),'utf8')),lists=clientLists()){
  const missing={},gone={};
  for(const [kind,items] of Object.entries(lists)){
    const told=new Set(rows[kind].flatMap(row=>row[1]));
    missing[kind]=items.filter(item=>!told.has(item));gone[kind]=[...told].filter(item=>!items.includes(item)&&!/^(steer|fire \d)$/.test(item));
  }
  return {missing,gone};
}
/** How many runs pressed each key and showed each part of the screen. */
export function used(folders){
  const keys={},areas={};let runs=0,told=0;
  const visit=where=>{for(const entry of readdirSync(where,{withFileTypes:true})){const path=where+'/'+entry.name;
    if(entry.isDirectory()){visit(path);continue;}
    if(!entry.name.endsWith('.json'))continue;
    let run;try{run=JSON.parse(readFileSync(path,'utf8'));}catch{continue;}
    if(!run.tape)continue;runs++;
    const seen=new Set(run.tape.map(([,kind,value])=>kind==='down'||kind==='press'?String(value).replace('Shift+',''):kind==='fire'?'fire '+value:kind==='steer'?'steer':null).filter(Boolean));
    for(const key of seen)keys[key]=(keys[key]??0)+1;
    if(run.said){told++;for(const area of new Set(run.said.map(row=>row.area)))areas[area]=(areas[area]??0)+1;}
  }};
  for(const folder of folders)if(existsSync(folder))visit(folder);
  return {runs,told,keys,areas};
}
export function auditPage(folders=[]){
  const rows=JSON.parse(readFileSync(new URL('rows.json',import.meta.url),'utf8')),lists=clientLists(),{missing,gone}=unfilled(rows,lists),count=used(folders),most=(items,from)=>Math.max(0,...items.map(item=>from[item]??0));
  const share=(n,of)=>of?Math.round(100*n/of)+' %':'',out=[];
  out.push('# What the test pilot notices and does, against what the game offers a player','',rows.about,'');
  for(const [kind,title] of [['information','On the screen'],['scene','In the 3D view'],['sound','Sounds'],['controls','Keys and mouse'],['port','In port']]){
    out.push(`## ${title}`,'',kind==='controls'||kind==='port'?'| What | Does it | Runs that used it | Where it matters | Note |\n| --- | --- | --- | --- | --- |':'| What | Notices | Acts on it | Runs that showed it | Where it matters | Note |\n| --- | --- | --- | --- | --- | --- |');
    for(const [name,items,see,act,matters,note] of rows[kind]){
      const named=items.some(item=>PILOT.includes(`'${item}'`));
      const doubt=kind==='information'&&(see==='no'&&named)?' (Check: the pilot’s code names one of these.)':'';
      out.push(kind==='controls'?`| ${name} | ${act} | ${share(most(items,count.keys),count.runs)} | ${matters} | ${note} |`:kind==='port'?`| ${name} | ${act} |  | ${matters} | ${note} |`:`| ${name} | ${see} | ${act} | ${kind==='information'?share(most(items,count.areas),count.told):''} | ${matters} | ${note}${doubt} |`);
    }
    if(missing[kind]?.length)out.push('',`**Not filled in (${missing[kind].length}):** ${missing[kind].join(', ')}`);
    if(gone[kind]?.length)out.push('',`In the table and no longer in the client: ${gone[kind].join(', ')}`);
    out.push('');
  }
  out.push(count.runs?`Keys are counted over ${count.runs} runs, parts of the screen over the ${count.told} runs that kept what was shown (words only: a mark, a bar or a picture without words counts as 0 %).`:'No runs were given, so nothing is counted.');
  return out.join('\n')+'\n';
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
  const args=process.argv.slice(2),at=args.indexOf('--out'),out=at<0?null:args.splice(at,2)[1],page=auditPage(args);
  if(out)writeFileSync(out,page);else console.log(page);
}
