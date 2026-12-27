// On the way or not: what the words of the transit line mean, on the screens of the real client and beside the room's own word for it.
import assert from 'node:assert/strict';
import test from 'node:test';
import {openSeat} from './seat.mjs';
import {createMissionPlayer,readingTime} from './mission-player.mjs';
import {board,missionById,readyFor} from './mission-start.mjs';
import {playSession,randomFrom} from './session.mjs';
import {inTransit} from './screen.mjs';
import {routeStatusText} from '../../apps/client/route-hud.mjs';

const says=text=>inTransit({line:area=>area==='transitNotice'?text:''});
test('the words of the line: on the way, or there and still being told so',()=>{
  const course={destinationName:'Narn'},pilot=stage=>({gateStage:stage});
  assert.ok(says(routeStatusText(course,pilot({staged:true}))));assert.ok(says(routeStatusText(course,pilot({}))));assert.ok(!says(routeStatusText({...course,auto:false},pilot(null))),'a course that he has paused leaves him where he is');
  for(const text of ['On the beacon lane.','Staged · pylons charging.','Jump point open · accelerating into the vortex.','Emerging from the gate · controls return shortly.','Next waypoint · Tau Ceti','Arriving at Sol · 2 of 2 · ETA 14 s','Passing Tau Ceti · 1 of 2 · ETA 40 s'])assert.ok(says(text),text);
  for(const text of ['','Course complete · arrived in Epsilon Eridani.','Arrived in Sol.','Autopilot released · you have the helm.','Course set','Course paused · Shift+X to jump'])assert.ok(!says(text),text);
});
test('a scene takes the time of its words, with an end to it',()=>{
  assert.ok(readingTime(20)<readingTime(120));assert.ok(readingTime(120)<readingTime(200));assert.equal(readingTime(2000),readingTime(5000));
});
test('a flight through a gate: the line and the room agree, and a wait after the arrival is a wait',async()=>{
  const wanted=missionById('side-kindness'),seat=await openSeat({seed:1,board:board(wanted)}),{definition}=readyFor(wanted,seat.truth);
  const player=createMissionPlayer('fighter',randomFrom(38),{title:definition.title,by:(definition.offer??definition.contact)?.by,skims:true}),over={};
  const odd=new Map();let rode=0,stayed=0,wrong=0,waited=0,lingers=0,from;
  await playSession({seat,player,checks:[],seconds:400,onLook({screen,truth}){
    const own=truth.state.pilots.find(row=>row.id===truth.pilotId),run=truth.region.missionGraph.runs.at(-1),riding=!!(own.jump||truth.state.jump||own.gateStage);
    if(screen.view==='flight'){if(riding)rode++;else stayed++;if(inTransit(screen)!==riding){wrong++;const key=riding+' '+screen.line('transitNotice');odd.set(key,(odd.get(key)??0)+1);}if(!riding&&screen.line('transitNotice'))lingers++;}
    if(run?.definitionId===definition.id&&run.node==='dark'){from??=seat.time;waited=seat.time-from;}
    if(run?.node==='berth'||player.done)throw over;
  }}).catch(error=>{if(error!==over)throw error;});
  assert.ok(rode>20&&stayed>120,`rode ${rode}, stayed ${stayed}`);assert.ok(lingers>50,'the arrival stands on the line long after it');
  // The screen is a moment behind the room at each change.
  assert.ok(wrong<=(rode+stayed)*.02,`${wrong} of ${rode+stayed} looks differ: ${JSON.stringify([...odd])}`);assert.ok(waited>30,'he waited '+waited);
});
