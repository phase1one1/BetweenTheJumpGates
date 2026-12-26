// Many whole campaigns, walked with answers drawn at random: node tools/playtest/payoff-walk.mjs out.json 40
// Shows which later lines, roads and ships ever come. A line said in flight needs a flight, so it is counted as passed, not as missing.
import {writeFileSync} from 'node:fs';
import {clock} from './browser.mjs';
import {openRoom} from './room.mjs';
import {CHARACTERS,nextMission,walk} from './past.mjs';
import {plain} from './promises.mjs';
import {randomFrom} from './session.mjs';
import {worthOf} from './worth.mjs';
import {contradictions} from './agency.mjs';
import {locate} from '../../packages/sim/regional.mjs';

const [out,count]=[process.argv[2],+(process.argv[3]??40)],campaigns=[],stops=[],clashes=new Map();
for(let seed=1;seed<=count;seed++){
  const names=Object.keys(CHARACTERS),who=seed<=names.length?names[seed-1]:'random '+seed,random=randomFrom(seed*977),fixed=seed<=names.length;
  const room=await openRoom({seed,clock,save:true}),link=room.connect({name:'Newcomer',loadoutId:'meridian-courier'},()=>{}),missions=[],story=[],skip=new Set();
  while(missions.length<80){
    // A random pilot takes two side jobs in three, gives any answer the game lets it give, and loses one step in seven.
    const id=link.sessionId,next=nextMission(room.region,id,fixed?who:'order',skip);if(!next)break;
    skip.add(next.id);if(!fixed&&next.kind!=='campaign'&&random()<.34)continue;
    const seen={mission:next.id,nodes:[],texts:[],offered:[],groups:[],choices:[],flags:{...room.region.missionGraph.flags}},scenes={mission:next.id,steps:[{at:0,title:'The offer',objective:'choice',status:'active',scene:JSON.stringify([next.offer,next.contact,next.brief])}],sent:[],said:[],choices:[],worth:worthOf(next)};
    const onStep=(active,run)=>{scenes.steps.push({at:scenes.steps.length,node:run.node,title:active.nodeTitle??active.next,objective:active.objectiveType,status:'active',scene:active.text??''});scenes.sent.push(...(active.voices??[]).map(row=>({...row,step:active.next})));seen.nodes.push(run.node);seen.texts.push(active.text??'',...(active.voices??[]).map(row=>row.text));seen.offered.push(...(active.actions??[]).filter(row=>row.action==='choose'&&row.enabled).map(row=>row.label));seen.groups=Object.keys(run.groups);};
    try{const done=walk(room.region,id,who,next,{onStep,...(!fixed&&{pick:(row,node,choices)=>choices[Math.floor(random()*choices.length)],lose:()=>random()<.15})});seen.choices=done.answers;seen.status=done.status;
      scenes.result=locate(room.region,id).pilots.get(id).account.missionResult;scenes.choices=done.answers.map(row=>{const [node,choice]=row.split('/'),{label,consequence}=next.nodes[node].choices.find(one=>one.id===choice);return {node,at:scenes.steps.findLast(step=>step.node===node)?.at??0,label,offered:[],forks:2,shown:consequence??''};});}
    catch(error){stops.push({who,mission:next.id,why:error.message.slice(0,200)});if(next.kind==='campaign')break;continue;}
    seen.texts.push(room.region.missionGraph.runs.at(-1)?.epilogue??'');seen.words=plain(seen.texts.join(' '));delete seen.texts;missions.push(seen);story.push(scenes);
  }
  for(const row of contradictions(story).found){const key=row.check+row.mission+row.saw,had=clashes.get(key)??clashes.set(key,{...row,campaigns:0,by:who}).get(key);had.campaigns++;}
  campaigns.push({name:who,missions});link.leave();
}
writeFileSync(out,JSON.stringify({campaigns,stops,clashes:[...clashes.values()]}));
console.log(`${campaigns.length} campaigns walked, ${campaigns.reduce((sum,row)=>sum+row.missions.length,0)} missions, ${stops.length} stopped.`);
for(const row of clashes.values())console.log(`  ${row.campaigns}× ${row.read?'To read: ':''}${row.check}, ${row.mission}: ${row.saw}`);
for(const row of stops.slice(0,12))console.log('  '+row.who+', '+row.mission+': '+row.why);
process.exit(0);
