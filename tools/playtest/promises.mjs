// What the game promises for later, and what came of it. A promise is an answer whose words speak of later, that leaves a mark on someone, or
// that records something a later scene reads. A payoff is the later line, scene, ship or door. Three kinds of evidence, never mixed:
// `flown` (it stood on the screen of a pilot who flew there with that past), `walked` (the server sent it to a pilot with that past; the
// flying was skipped) and `never` (in no campaign, with the number of campaigns that passed the place it should have come).
import {readFileSync,readdirSync} from 'node:fs';
import {missionReads,missionWrites} from '../reports/storyboard/flags.mjs';
import {contactPrograms} from '../../packages/sim/contact-confidence.mjs';
import * as word from '../../content/systems/venue-word.mjs';

const sim=new URL('../../packages/sim/',import.meta.url),engine=readdirSync(sim).filter(file=>/\.mjs$/.test(file)&&!/test|support|walk/.test(file)).map(file=>readFileSync(new URL(file,sim),'utf8')).join('\n');
const gossip=JSON.stringify([word.venueWord,word.primers,word.reactions]),quoted=key=>[`'${key}'`,`"${key}"`];
/** Read by something that is not a mission: the engine names the flag, or the talk in the bars does. */
export const namedElsewhere=key=>quoted(key).some(text=>engine.includes(text)||gossip.includes(text));
export const talkedOf=id=>gossip.includes(`"${id}"`);
/** Someone whose confidence buys something: the mark moves it, and it opens their work and favours. */
export const contactPays=id=>Object.hasOwn(contactPrograms,id);

export const plain=text=>(text??'').replace(/[\W_]+/g,'').toLowerCase();
const keyOf=row=>row.kind==='flag'?'flag:'+row.flag+'='+JSON.stringify(row.equals??row.value):'remembers:'+row.id+'='+row.remember;
const later=/\b(one day|some ?day|later|will (remember|come back|pay|want|call|know)|won’t forget|not forget|might pay|owes? you|next time|from now on|keeps? your name|has your name|knows what to offer|can(?: still)? bargain)\b/i;
// A promise of money or a hold over somebody. A later line of talk does not keep it.
const money=/\b(?:might|may|will|could|can(?: still)?)\b[^.]{0,25}\b(?:pay|bargain|sell|trade)\b/i;
const live=definitions=>definitions.filter(row=>!row.retired&&!row.contract);

/** Every place that shows something because of an earlier mission: [{id,mission,node,where,kind,text,speaker,keys}]. */
export function payoffSites(definitions){
  const rows=[],writers=new Map();
  for(const definition of definitions)for(const row of missionWrites(definition))(writers.get(row.kind+(row.flag??row.id))??writers.set(row.kind+(row.flag??row.id),new Set()).get(row.kind+(row.flag??row.id))).add(definition.id);
  for(const definition of live(definitions)){
    const sites=new Map();
    for(const read of missionReads(definition)){
      const from=writers.get(read.kind+(read.flag??read.id))??new Set();
      if(from.size===1&&from.has(definition.id))continue; // settled inside this mission
      const at=read.nodeId+'|'+read.where,site=sites.get(at)??sites.set(at,{id:definition.id+'|'+at,mission:definition.id,node:read.nodeId,where:read.where,keys:[]}).get(at);
      if(!site.keys.includes(keyOf(read)))site.keys.push(keyOf(read));
    }
    for(const site of sites.values()){
      const node=definition.nodes[site.node],voice=/^voice (\d+)/.exec(site.where),hail=/^hail (.+)/.exec(site.where),choice=/^choice (\S+)$/.exec(site.where),spawn=/^spawn (.+)/.exec(site.where),branch=/branch to (.+)/.exec(site.where);
      const line=voice?node.voices[voice[1]-1]:hail?node.hails.find(row=>row.id===hail[1]):null;
      Object.assign(site,line?{kind:'line',text:line.text??line.line??line.hail?.text??'',speaker:line.speaker?.name??line.speaker??line.name??''}:choice?{kind:'answer',text:node.choices.find(row=>row.id===choice[1]).label}
        :spawn?{kind:'ship',text:spawn[1]}:branch?{kind:'road',text:definition.nodes[branch[1]]?.title??branch[1],to:branch[1]}:{kind:site.node===null?(/gear/.test(site.where)?'gear':'offer'):'event',text:site.where});
      // What the place asks for, and the roads that are tried before it.
      const road=branch&&node.branches?.findIndex(row=>row.next===branch[1]);
      site.when=line?.when??(choice?node.choices.find(row=>row.id===choice[1]).when:branch?node.branches?.[road]?.when:null)??null;site.before=branch?(node.branches??[]).slice(0,Math.max(0,road)).map(row=>row.when):[];
      rows.push(site);
    }
  }
  return rows;
}
/** Every answer that promises something: [{mission,node,id,label,says,keys,sites}]. `sites`: the payoff places its marks turn on. */
export function promisesOf(definitions,sites=payoffSites(definitions)){
  const rows=[];
  for(const definition of live(definitions))for(const [node,row] of Object.entries(definition.nodes))for(const choice of row.choices??[]){
    const keys=missionWrites({id:definition.id,nodes:{[node]:{choices:[choice]}}}).map(keyOf),says=later.exec(choice.consequence??'')?.[0]??null,mine=sites.filter(site=>site.mission!==definition.id&&site.keys.some(key=>keys.includes(key)));
    // What reads the mark outside the missions. No flight of a mission shows it, so it is named and not judged.
    const marks=missionWrites({id:definition.id,nodes:{[node]:{choices:[choice]}}}),beside=[...new Set(marks.flatMap(mark=>mark.kind==='flag'?namedElsewhere(mark.flag)?['the world or the talk in the bars reads '+mark.flag]:[]:contactPays(mark.id)?['their confidence opens or closes work ('+mark.id+')']:talkedOf(mark.id)?['the talk in the bars reads '+mark.id]:[]))];
    for(const effect of choice.effects??[])if(effect.type==='permit')beside.push('it opens a road and its rewards ('+effect.permit+')');
    if(row.choices.length>1&&(says||keys.length))rows.push({mission:definition.id,node,title:row.title,id:choice.id,label:choice.label,says:says&&choice.consequence,paid:!!says&&money.test(choice.consequence),keys,sites:mine,beside});
  }
  return rows;
}
/** Keys no living mission can leave behind: what reads them alone can never be shown. */
export function deadKeys(definitions,sites=payoffSites(definitions)){
  const written=new Set(live(definitions).flatMap(missionWrites).map(keyOf));
  return new Set(sites.flatMap(site=>site.keys).filter(key=>!written.has(key)));
}
// Three answers: true, false, or null for a term that is not about a flag (standing, a person, the year).
function met(test,flags){
  if(!test)return null;const rows=(test.all??test.any)?.map(row=>met(row,flags));
  if(test.all)return rows.includes(false)?false:rows.includes(null)?null:true;if(test.any)return rows.includes(true)?true:rows.includes(null)?null:false;
  if(test.not){const inner=met(test.not,flags);return inner===null?null:!inner;}
  return test.flag===undefined?null:JSON.stringify(flags[test.flag]??null)===JSON.stringify(test.equals??null);
}
/** Adds up campaigns: {site id: {passed, held, shown, by}}. A campaign: [{mission,nodes,words,offered,groups,flags,choices}], in story order.
 * `held`: how many of those that passed met what the place asks for, as far as flags tell; no earlier road took them first. */
export function tally(sites,campaigns){
  const found=new Map(sites.map(site=>[site.id,{passed:0,held:0,shown:0,by:[]}]));
  for(const {name,missions} of campaigns){
    const byId=new Map(missions.map(row=>[row.mission,row]));
    for(const site of sites){
      const run=byId.get(site.mission),row=found.get(site.id);if(!run||site.node!==null&&!run.nodes.has(site.node))continue;
      row.passed++;const flags={...run.flags};if(met(site.when,flags)!==false&&!site.before.some(test=>met(test,flags)))row.held++;
      const shown=site.kind==='line'?run.words.includes(plain(site.text).slice(0,90)):site.kind==='road'?run.nodes.has(site.to):site.kind==='answer'?run.offered.has(plain(site.text)):site.kind==='ship'?run.groups.has(site.text):null;
      if(shown){row.shown++;if(!row.by.includes(name))row.by.push(name);}else if(shown===null)row.unknown=true;
    }
  }
  return found;
}
