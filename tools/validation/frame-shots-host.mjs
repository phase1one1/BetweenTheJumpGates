// Staging host for frame-shots-edge.mjs (Linux Node in WSL): one fixture mission with an event for each kind of framed story shot, and one with a
// quake in a room. Accepted through the real missionOrder and run by the real engine; nothing here fakes a result.
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {definition,spawn,at,AT} from '../../packages/sim/fleet-battle-fixture.mjs';

let run=null;
const gate=[0,0,0];
const elapsed=(id,after,effects,beat,extra={})=>({id,after,trigger:{kind:'elapsed'},effects,...(beat&&{beat:{line:null,...beat}}),...extra});
const line=(speaker,text)=>({speaker,text});
const flight=()=>({title:'Shots',text:'Watch.',instruction:'Hold here.',enter:[
  spawn('column',at(-1500,200,2600),[{hullId:'omega',name:'Earthforce destroyer',count:7}],{hostile:false,formation:'line'}),
  spawn('flagship',at(700,60,1200),[{hullId:'white-star',name:'Ivanova White Star',invulnerable:true}],{hostile:false}),
  spawn('leaver',at(-900,-150,900),[{hullId:'white-star',name:'White Star',count:3}],{hostile:false}),
  spawn('gunship',at(700,300,3600),[{hullId:'omega-hybrid',name:'Earthforce destroyer',invulnerable:true}],{hostile:true,attackGroup:'flagship',hold:true})],
  events:[
    elapsed('column',4,[{type:'maneuver',group:'column',destination:at(-9000,200,-6000),speed:120}],{camera:'frame',focus:'column',seconds:9}),
    elapsed('place',17,[],{camera:'frame',systemId:'sol',position:gate,radius:260,seconds:6}),
    elapsed('leave',27,[],{camera:'frame',focus:'leaver',from:'behind',seconds:10}),
    elapsed('leave-go',29,[{type:'jumpOut',group:'leaver'}]),
    elapsed('hit',41,[{type:'cripple',group:'flagship',by:'gunship',underway:true}],{camera:'frame',focus:'flagship',from:'side',seconds:7}),
    elapsed('named',52,[],{camera:'frame',focus:'flagship',with:['gunship'],from:'front',label:true,seconds:8,line:line('Marcus, fleet channel','The Commander is down. I have the conn. Keep those fighters off us.')}),
    elapsed('turned',64,[],{focus:'flagship',label:true,seconds:7,line:line('Marcus, fleet channel','Jump drives on. Stay on my wing.')})],
  objective:{type:'wait',seconds:300},onSuccess:'success',onFailure:'failure'});
const quake=()=>({title:'The third quake today',at:{systemId:'epsilon',portId:'station'},text:'The mess shakes. Coffee walks across the table.',shake:{after:3,seconds:2,strength:.8},
  objective:{type:'choice'},choices:[{id:'go',label:'Go on',consequence:'Nothing happens.',next:'fly',effects:[]}]});
const quakeFlight=()=>({title:'In flight',text:'Hold.',shake:{after:3,seconds:2.5,strength:.9,systemId:'sol'},objective:{type:'wait',seconds:120},onSuccess:'success',onFailure:'failure'});

await serveStaging({
  view:h=>run&&h.region?{node:run.node,elapsed:Math.round(run.elapsed*10)/10,receipts:run.receipts.filter(id=>id.includes(':event:')).map(id=>id.split(':').at(-1))}:null,
  commands:{
    stage(cmd,h){
      const site=h.region.get('sol').sites.find(entry=>entry.kind==='gate');gate.splice(0,3,site.x,site.y,site.z);
      const pilot=h.pilotOf(),base=definition(cmd.scenario==='quake'?quake():flight()),def=cmd.scenario==='quake'?{...base,nodes:{...base.nodes,fly:quakeFlight()}}:base,state=h.region.missionGraph;
      h.place(pilot,'epsilon',[0,0,0],{portId:'station'});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:def.id,offerRevision:state.worldRevision},[...missionDefinitions,def]))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);
      Object.assign(pilot,{hull:99999,maxHull:99999,shield:99999,maxShield:99999});
      if(cmd.scenario!=='quake')h.place(pilot,'sol',[AT[0],AT[1],AT[2]-300]);
      return 'staged';
    },
    fly(cmd,h){// answer the scene, then the same mission in flight
      const pilot=h.pilotOf();
      if(!missionOrder(h.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},missionDefinitions))throw Error('refused: '+h.region.missionGraph.notice);
      h.place(pilot,'sol',[AT[0],AT[1],AT[2]-300]);return run.node;
    },
    report(){return 'report';},
  },
});
