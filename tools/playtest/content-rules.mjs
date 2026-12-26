// Rules the written content must keep, checked without flying: every promise is kept by something, and every claim is true.
// Each finding names what was searched, because an effect read in an unusual way can look unread.
import {writeFileSync} from 'node:fs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionReads,missionWrites} from '../reports/storyboard/flags.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {contactPays as pays,deadKeys,namedElsewhere as named,payoffSites,promisesOf,talkedOf} from './promises.mjs';

const reads=missionDefinitions.flatMap(missionReads);
const readers={contact:new Set(reads.filter(row=>row.kind==='remembers').map(row=>row.id)),flag:new Set(reads.filter(row=>row.kind==='flag').map(row=>row.flag))};
const choices=definition=>Object.entries(definition.nodes).flatMap(([node,row])=>(row.choices??[]).map(choice=>({mission:definition.id,node,choice,all:row.choices})));
const spoken=choice=>[choice.label,choice.text,choice.consequence,choice.detail].filter(text=>typeof text==='string').join(' ');
const rules=[];
const rule=(id,title,rows,test)=>{const findings=[];for(const row of rows){const saw=test(row);if(saw)findings.push({check:id,saw,mission:row.mission??row.id});}rules.push({id,title,chances:rows.length,findings});};
const everyChoice=missionDefinitions.flatMap(choices);

// Finding 11: “will remember this” and nothing ever does.
const promise=/\b(will|won’t|won't) (remember|forget)|\bremembers? (this|that|it|you|who|how)|\bowes? you\b|\bnot forget\b/i;
const marks=row=>missionWrites({id:row.mission,nodes:{[row.node]:{choices:[row.choice]}}});
// The answer card itself says “<name> will remember” whenever an answer leaves a mark on someone (apps/client/choice-facts.js).
const promises=everyChoice.filter(row=>promise.test(spoken(row.choice))||marks(row).some(mark=>mark.kind==='remembers'));
rule('promise-kept','A choice that says someone will remember is read by something later',promises,row=>{
  const {mission,choice}=row,writes=marks(row),people=writes.filter(mark=>mark.kind==='remembers');
  const kept=writes.some(row=>row.kind==='remembers'?readers.contact.has(row.id)||pays(row.id)||talkedOf(row.id):row.kind==='flag'&&(readers.flag.has(row.flag)||named(row.flag)));
  return !kept&&`${mission}, “${choice.label}”: the screen says ${people.length?people.map(mark=>mark.id).join(', ')+' will remember':`“${promise.exec(spoken(choice))[0]}…”`}. No mission, no word in the bars and no contact’s confidence reads ${writes.map(mark=>mark.id??mark.flag).join(', ')||'anything it leaves behind'}.`;
});
// A flag nobody reads is a consequence that never comes.
const flags=[...new Map(missionDefinitions.flatMap(definition=>missionWrites(definition).filter(row=>row.kind==='flag').map(row=>[row.flag,{mission:definition.id,flag:row.flag}]))).values()];
rule('flag-read','What a mission records is read by something',flags,({mission,flag})=>!readers.flag.has(flag)&&!named(flag)&&`${mission} records “${flag}” and nothing reads it.`);
// Words written for an earlier choice that nothing in the game can make any more.
const sites=payoffSites(missionDefinitions),dead=deadKeys(missionDefinitions,sites);
rule('payoff-dead','A line about an earlier choice can still be earned',sites.filter(site=>site.keys.length),site=>site.keys.every(key=>dead.has(key))&&`${site.mission}/${site.node}, ${site.where}: “${String(site.text).slice(0,120)}” needs ${site.keys.join(' or ')}, and no mission leaves that behind.`);
// “Might pay for it one day”, and all that ever comes is a remark, or nothing.
rule('money-promised','An answer that speaks of later money leads to more than a remark',promisesOf(missionDefinitions,sites).filter(row=>row.paid),row=>!row.sites.some(site=>site.kind!=='line')&&`${row.mission}, “${row.label}”: “${row.says.slice(0,200)}” What reads it later: ${[...row.sites.map(site=>'a line in '+site.mission),...row.beside].join('; ')||'nothing'}.`);
// Two answers that do the same thing are not a choice.
const effect=({id,label,text,consequence,detail,...rest})=>JSON.stringify(rest);
rule('choice-differs','The answers to one question do different things',everyChoice.filter(row=>row.all.length>1&&row.choice===row.all[0]),({mission,node,all})=>{
  const same=all.find((row,index)=>all.findIndex(other=>effect(other)===effect(row))<index);
  return same&&`${mission}/${node}: “${same.label}” does exactly what “${all.find(row=>row!==same&&effect(row)===effect(same)).label}” does.`;
});
// Finding 4, the clock half: every mission clock runs while docked, so no text may promise flight time.
const contracts=[2258,2259,2260,2261,2262].flatMap(year=>generateMissionContracts('playtest',year,0));
const texts=value=>typeof value==='string'?[value]:value&&typeof value==='object'?Object.values(value).flatMap(texts):[];
const timed=[...missionDefinitions,...contracts].filter(definition=>Object.values(definition.nodes).some(node=>node.timer||node.timeLimit||node.deadline||/\bminutes\b/.test(JSON.stringify(node))));
const kinds=new Set();
rule('clock-words','No text promises minutes of flight time: the clock runs while docked',timed,definition=>{
  const claim=texts(definition).find(text=>/\d+ minutes? of flight time/i.test(text)),kind=definition.kind==='contract'?definition.title??definition.id:definition.id;
  if(!claim||kinds.has(kind))return false;
  kinds.add(kind);return `${kind}: “${claim.slice(0,170)}”`;
});

const result={kind:'content',checks:rules,findings:rules.flatMap(row=>row.findings)};
if(process.argv[2]&&process.argv[2]!=='-')writeFileSync(process.argv[2],JSON.stringify(result));
for(const row of rules)console.log(`content: ${row.id}: ${row.findings.length} of ${row.chances}`);
if(process.argv[2]==='-')for(const row of result.findings)console.log('  '+row.check+': '+row.saw);
