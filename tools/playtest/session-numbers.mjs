// What a session was made of, as numbers an hour. They describe; they judge nothing. Compare two builds with them.
import {isCapitalHull} from '../../packages/sim/capital-hulls.mjs';

const apart=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const middle=rows=>rows.length?[...rows].sort((a,b)=>a-b)[rows.length>>1]:null;

export function sessionNumbers(){
  const calls=[],marked=new Set(),bigBattles=new Set(),reached=new Set(),systems=new Set(),quiet=[],seen=new Set();
  let standing={},hunted=0;
  let flown=0,docked=0,deaths=0,docks=0,view='',lastNews=0,lastTime=0;
  return {
    look({time,screen,changes,truth}){
      const {state}=truth,own=state.pilots.find(row=>row.id===truth.pilotId),step=time-lastTime;lastTime=time;
      if(screen.view==='flight')flown+=step;else if(screen.view==='port')docked+=step;
      if(screen.view==='port'&&view!=='port')docks++;
      if(screen.view==='dialog:recoveryReceipt'&&view!==screen.view)deaths++;
      view=screen.view;systems.add(state.systemId);
      standing=own?.account?.missionStanding??standing;
      // Ships sent after the pilot for low standing or a warrant.
      for(const ship of state.traffic??[])if(ship.bountyTargetId===truth.pilotId&&!seen.has('hunter:'+ship.id)){seen.add('hunter:'+ship.id);hunted++;}
      // A call for help, once: its story is its title.
      const help=state.distress;
      if(help?.id&&!seen.has(help.id)&&screen.line('flightRadio')){seen.add(help.id);calls.push({at:time,story:help.title??help.family??help.mode??'mayday'});}
      if(state.battleCue?.id)marked.add(state.battleCue.id);
      const world=truth.region.get(state.systemId),clash=world?.clash;
      if(own&&!own.docked&&clash?.phase==='live'&&clash.center){
        const key=state.systemId+'/'+clash.count;
        const [x,y,z]=Array.isArray(clash.center)?clash.center:[clash.center.x,clash.center.y,clash.center.z];
        if(apart(own,{x,y,z})<6000){
          reached.add(key);
          const near=[...(state.traffic??[]),...(state.targets??[])].filter(ship=>isCapitalHull(ship.hullId)&&apart(ship,{x,y,z})<8000);
          if(new Set(near.map(ship=>ship.faction)).size>1)bigBattles.add(key);
        }
      }
      // News: a call, a new line in the panel, a mark, a fight, a new view.
      if(screen.view!=='flight'||changes.some(row=>/^(flightRadio|objective|dispatch|view|combatWarning|routeStripText|targetName)$| mark$/.test(row.area))){if(time-lastNews>=30&&screen.view==='flight')quiet.push(Math.round(time-lastNews));lastNews=time;}
    },
    result(){
      const hours=lastTime/3600,rate=count=>Math.round(count/hours*100)/100,stories=new Set();let repeats=0;
      for(const call of calls){if(stories.has(call.story))repeats++;stories.add(call.story);}
      return {hours:Math.round(hours*100)/100,flyingShare:Math.round(100*flown/lastTime),dockedShare:Math.round(100*docked/lastTime),docks,systems:systems.size,deaths,hunters:hunted,standing:{...standing},
        helpCalls:calls.length,helpCallsPerHour:rate(calls.length),repeatedStories:repeats,stories:calls.map(call=>call.story),
        battlesMarkedPerHour:rate(marked.size),battlesReached:reached.size,capitalBattlesReached:bigBattles.size,
        quietSpells:quiet.length,quietMedian:middle(quiet),quietLongest:Math.max(0,...quiet)};
    },
  };
}
