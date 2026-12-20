import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,requestJump,tickRegion} from './regional.mjs';
import {setInput} from './flight.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {hullBound} from './compound-sweep.mjs';

const step=1/30;
const at=(gate,x,y,z)=>[gate.x+x,gate.y+y,gate.z+z];

function route(source,id,from,to,hullId='cargo') {
  const [fx,fy,fz]=from,[tx,ty,tz]=to;
  const craft={id,name:'Traffic '+id,kind:'freighter',hullId,x:fx,y:fy,z:fz,from:{x:fx,y:fy,z:fz},to:{x:tx,y:ty,z:tz},progress:0,
    yaw:Math.atan2(tx-fx,tz-fz),pitch:0,status:'En route',arrivalStatus:'Docked'};
  source.traffic.push(craft);
  return craft;
}

// A station launch with the autopilot, hands off, while freighters cross the staging area `crossings` times.
function launch(crossings) {
  const region=createRegion(),source=region.get('epsilon'),gate=source.gate;
  joinRegion(region,'ship','ship');
  const ship=source.pilots.get('ship');
  Object.assign(ship,{x:-18,y:61,z:35,yaw:-.01,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,docked:false,portId:null});
  setInput(source,'ship',{seq:1,flightAssist:true});
  requestJump(source,'ship',{destination:'new_harbor'});
  const slot=ship.gateStage.target;
  let seq=2,time=0,since=source.tick,contacts=0,closest=Infinity;
  const yaws=[];
  const pending=crossings.map((delay,index)=>({index,at:delay-5}));
  while(time<70 && ship.gateStage && !ship.jump) {
    // A freighter is put on a 1800 m route across the slot row that brings its middle to the slot 5 s after it appears.
    for(const entry of pending.filter(e=>e.at<=time)) {
      pending.splice(pending.indexOf(entry),1);
      const length=1800,shift=length*5/11;
      route(source,'cross'+entry.index,[slot.x-shift,slot.y,slot.z+8*entry.index],[slot.x-shift+length,slot.y,slot.z+8*entry.index]);
    }
    setInput(source,'ship',{seq:seq++,flightAssist:true});
    tickRegion(region,step);time+=step;
    if(ship.lastCollision && ship.lastCollision.tick>since){contacts++;since=ship.lastCollision.tick;}
    for(const craft of source.traffic)closest=Math.min(closest,Math.hypot(craft.x-ship.x,craft.y-ship.y,craft.z-ship.z)-hullBound(shipBoxes(craft))-hullBound(shipBoxes(ship)));
    if(Math.hypot(ship.x-slot.x,ship.y-slot.y,ship.z-slot.z)<150)yaws.push(ship.yaw);
  }
  return {time,jumped:!!ship.jump,contacts,closest,yaws};
}

// `late` puts two freighters straight through the ship while it sits on the slot, so it has to dodge as well as wait.
test('freighters crossing the staging slot are waited out: staged in about 30 s, no contact, no spinning near the slot',()=>{
  for(const [name,crossings,limit] of [['one',[12],30],['two',[13,19],30],['a',[14],30],['b',[13],30]]) {
    const run=launch(crossings);
    assert.ok(run.jumped,name+' staged and began the jump ('+run.time.toFixed(1)+' s)');
    assert.ok(run.time<limit,name+' staged in '+run.time.toFixed(1)+' s');
    assert.equal(run.contacts,0,name+': no hull contact');
    assert.ok(run.closest>0,name+': clear of every hull ('+run.closest.toFixed(0)+' m)');
    // Near the slot the nose may turn to dodge, but it does not spin round while waiting.
    const swing=Math.max(...run.yaws)-Math.min(...run.yaws);
    assert.ok(swing<.5,name+': heading swing near the slot '+swing.toFixed(2)+' rad');
  }
});

// The station's own traffic crosses the staging area; these world ages were measured at 44 to 69 s before the wait
// (a ship that dodged each craft swung wide and round), 31 to 36 s after.
test('station launches at busy world ages stage in under 40 s with the station traffic',()=>{
  for(const age of [36,39,42,54]) {
    const region=createRegion(),source=region.get('epsilon');
    joinRegion(region,'ship','ship');
    const ship=source.pilots.get('ship');
    for(let i=0;i<30*age;i++)tickRegion(region,step);
    Object.assign(ship,{x:-18,y:61,z:35,yaw:-.01,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,docked:false,portId:null});
    setInput(source,'ship',{seq:1,flightAssist:true});
    requestJump(source,'ship',{destination:'new_harbor'});
    let seq=2,time=0;
    while(time<80 && ship.gateStage && !ship.jump){setInput(source,'ship',{seq:seq++,flightAssist:true});tickRegion(region,step);time+=step;}
    assert.ok(ship.jump,'age '+age+' staged');
    assert.ok(time<40,'age '+age+' staged in '+time.toFixed(1)+' s');
  }
});
