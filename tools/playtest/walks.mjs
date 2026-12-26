// Every mission of this version, walked to its end without a flight: node tools/playtest/walks.mjs out.json [mission,mission]
// Three campaigns through the real server room: one that always answers for order, one for ambition, and one that loses whatever can be lost.
// They show what a flight that goes wrong hides: every answer, every later scene, what is said, and what is paid. changes.mjs compares two.
import {writeFileSync} from 'node:fs';
import {clock} from './browser.mjs';
import {openRoom} from './room.mjs';
import {nextMission,walk} from './past.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {missionSystemView} from '../../packages/sim/mission-system.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const wanted=process.argv[3]?.split(','),out={};
for(const [name,who,lose] of [['for order','order'],['for ambition','ambition'],['and loses','order',()=>true]]){
  const room=await openRoom({seed:1,clock,save:true}),link=room.connect({name:'Newcomer',loadoutId:'meridian-courier'},()=>{}),id=link.sessionId,skip=new Set();
  for(let i=0;i<80;i++){
    const next=nextMission(room.region,id,who,skip);if(!next)break;
    skip.add(next.id);
    const run={status:'unfinished',steps:[],sent:[],said:[],errors:[],choices:[],result:null,seconds:0,deaths:0,threatSeconds:0,quietLongest:0};
    const onStep=active=>{run.steps.push({title:active.nodeTitle??active.next,status:'active',text:active.text??''});run.sent.push(...(active.voices??[]),...(Object.values(next.nodes).find(node=>node.title===active.nodeTitle&&(node.text??'').slice(0,40)===(active.text??'').slice(0,40))?.hails??[]).filter(hail=>hail.text));
      const offered=(active.actions??[]).filter(row=>row.action==='choose'&&row.enabled).map(row=>row.label);if(offered.length)run.choices.push({offered});};
    const held=structuredClone(locate(room.region,id).pilots.get(id).account.missionLicenses??{});
    try{
      const done=walk(room.region,id,who,next,{onStep,...(lose&&{lose})});
      run.status=done.status;run.steps.push({title:'The end',status:done.status});const {account}=locate(room.region,id).pilots.get(id),holds=account.missionLicenses??{};run.result={...account.missionResult};run.paid=done.credits;
      // The result screen can promise what the account never gets.
      run.gained=Object.entries(holds).filter(([vendor,level])=>level!==held[vendor]).map(([vendor,level])=>vendor+' '+level).sort();
      if(done.status==='success')for(const {vendor,level} of run.result.licenses??[])if((holds[vendor]??0)<level)run.errors.push(`the ${vendor} licence on the result screen is not in the account`);
      const card=missionSystemView(room.region,locate(room.region,id).pilots.get(id),missionDefinitions)?.active;if(card?.objectiveType==='complete'&&card.next)run.sent.push({speaker:'Mission card at the end',text:card.next});
    }catch(error){run.crashed=error.message.slice(0,200);}
    if(!wanted||wanted.includes(next.id))(out[next.id]??={})[name]=run;
    if(run.crashed&&next.kind==='campaign')break;
  }
  link.leave();
}
writeFileSync(process.argv[2],JSON.stringify(out));
process.exit(0);
