// Writes down what the server sent and what the hands did during a flight, so that the same flight can be shown in the real client
// (tools/review/player). `places`: every berth the pilot came in to land at, with a moment of the approach to show it from.
import {mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {portById} from '../../packages/sim/port-services.mjs';

const CHUNK=10; // seconds in a file
// `lead`: for a flight that begins in the middle (scene.mjs). Until `begin`, only the last `lead` seconds are kept, and what still counts of the time
// before them: the newest message of each kind and the keys that are down. The recording then opens with those seconds.
export function createRecorder(folder,{lead=0}={}){
  rmSync(folder,{recursive:true,force:true});mkdirSync(folder,{recursive:true});
  let rows=[],chunk=0,link,clock;const places=[];let approach=[],berthed=true;
  const flush=until=>{while((chunk+1)*CHUNK<=until){const at=rows.findIndex(row=>row[0]>=(chunk+1)*CHUNK),mine=at<0?rows.splice(0):rows.splice(0,at);writeFileSync(join(folder,chunk+++'.json'),JSON.stringify(mine));}};
  let holding=lead>0,zero=0,floor=0;const newest=new Map(),down=new Set();let stick=null,looks=null,trigger=new Set();
  const settle=([,type,message])=>{
    if(type!=='act'){if(type!=='comms')newest.set(type,message);return;} // a line of chat is said once
    const [act,argument]=message;if(act==='down')down.add(argument);else if(act==='up')down.delete(argument);else if(act==='fire')trigger.add(argument);else if(act==='cease')trigger.delete(argument);else if(act==='steer')stick=argument;else if(act==='looks')looks=argument;
  };
  const add=(time,type,message)=>{
    const row=[Math.round((time-zero)*1000)/1000,type,JSON.parse(JSON.stringify(message??null))];
    if(!holding)flush(row[0]);rows.push(row);if(holding)while(rows[0][0]<time-lead)settle(rows.shift());
  };
  return {
    joined(id,now){link={sessionId:id};clock=now;},
    /** The pilot stands somewhere else now, without having flown there: nothing of the time before is shown. */
    cut(time){for(const row of rows.splice(0))settle(row);newest.delete('state');floor=time;},
    /** The recording begins. `time`: seconds since the seat was opened. Returns how many seconds of the time before it holds. */
    begin(time,now){
      const act=(name,argument)=>[0,'act',[name,argument]];zero=Math.max(floor,time-lead);holding=false;clock=now-(time-zero)*1000;
      rows=[...[...newest].map(([type,message])=>[0,type,message]),...(looks===null?[]:[act('looks',looks)]),...(stick?[act('steer',stick)]:[]),...[...down].map(code=>act('down',code)),...[...trigger].map(button=>act('fire',button)),
        ...rows.map(([at,...rest])=>[Math.max(0,Math.round((at-zero)*1000)/1000),...rest])];
      return Math.round((time-zero)*10)/10;
    },
    message:add,act:(time,act,argument)=>add(time,'act',[act,argument]),
    look({time,state,pilotId}){
      const me=state.pilots.find(row=>row.id===pilotId);if(!me)return;
      if(!me.docked){berthed=false;if(!me.jump){if(approach[0]?.state.systemId!==state.systemId)approach=[];approach.push({time,state,x:me.x,y:me.y,z:me.z});if(approach.length>600)approach.splice(0,300);}return;}
      if(berthed)return;berthed=true;if(!approach.length||places.length>=12)return;
      const at={x:me.x,y:me.y,z:me.z},far=row=>Math.hypot(row.x-at.x,row.y-at.y,row.z-at.z),from=approach.reduce((best,row)=>Math.abs(far(row)-1500)<Math.abs(far(best)-1500)?row:best);
      places.push({name:portById.get(me.portId)?.name??'A place to land',at,from:{x:from.x,y:from.y,z:from.z},state:JSON.parse(JSON.stringify(from.state))});approach=[];
    },
    close(seconds,more){
      add(zero+seconds,'act',['looks',5]);flush(seconds);writeFileSync(join(folder,chunk+++'.json'),JSON.stringify(rows));
      writeFileSync(join(folder,'info.json'),JSON.stringify({clock,link,seconds,chunks:chunk,chunkSeconds:CHUNK,...more}));writeFileSync(join(folder,'places.json'),JSON.stringify(places));
    },
  };
}
