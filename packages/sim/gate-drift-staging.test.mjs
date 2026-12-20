import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,plotCourse,requestJump,tickRegion} from './regional.mjs';
import {setInput,stepPilotMotion} from './flight.mjs';
import {stagingHelm} from './gate-staging.mjs';

const step=1/30;
const idleInput={thrust:0,strafe:0,lift:0,brake:false,turn:0,look:0,roll:0,fire:false,kinetic:false,interact:false,drift:false,power:''};

function setup(id='ship') {
  const region=createRegion(),source=region.get('epsilon');
  joinRegion(region,id,id);
  const ship=source.pilots.get(id);
  return {region,source,ship};
}

// Fly one staging with the pilot's own setting `assist`, sending it every tick as the client does.
function fly({assist,start,velocity,yaw=0,seconds=70}) {
  const {region,source,ship}=setup();
  Object.assign(ship,{x:source.gate.x+start[0],y:source.gate.y+start[1],z:source.gate.z+start[2],yaw,pitch:0,roll:0,
    vx:velocity[0],vy:velocity[1],vz:velocity[2],speed:Math.hypot(...velocity)});
  let seq=1;
  setInput(source,'ship',{seq:seq++,flightAssist:assist});
  requestJump(source,'ship',{destination:'new_harbor'});
  const slot=ship.gateStage.target;
  let time=0,near=false,farAfterNear=0,closest=Infinity,begun=null,maxSpeed=0;
  while(time<seconds && !ship.jump) {
    setInput(source,'ship',{seq:seq++,flightAssist:assist});
    tickRegion(region,step);time+=step;
    if(ship.jump){begun=time;break;}
    const distance=Math.hypot(ship.x-slot.x,ship.y-slot.y,ship.z-slot.z);
    closest=Math.min(closest,distance);
    if(distance<100)near=true;
    else if(near)farAfterNear=Math.max(farAfterNear,distance);
    maxSpeed=Math.max(maxSpeed,ship.speed);
  }
  return {ship,slot,begun,time,closest,farAfterNear,assist:ship.flightAssist,source,region};
}

const cases={
  sideways300:{start:[0,0,-1800],velocity:[300,0,0]},
  sidewaysLeft:{start:[400,0,-1500],velocity:[-250,0,0]},
  offsetBehind:{start:[-900,200,-600],velocity:[0,0,200],yaw:1.2},
  wrongWay:{start:[0,0,-900],velocity:[0,0,-200],yaw:3},
  above:{start:[200,700,-1200],velocity:[100,-120,60],yaw:-1},
  fastOblique:{start:[-1200,-300,-3000],velocity:[200,40,250],yaw:.4},
};

test('drift mode: staging from several angles and speeds reaches the slot without orbiting, in bounded time',()=>{
  for(const [name,spec] of Object.entries(cases)) {
    const run=fly({assist:false,...spec});
    assert.ok(run.begun,name+' staged and began the jump within 70 s ('+run.time.toFixed(1)+' s, closest '+run.closest.toFixed(0)+' m)');
    assert.ok(run.begun<60,name+' in bounded time ('+run.begun.toFixed(1)+' s)');
    assert.ok(run.farAfterNear<260,name+' did not overshoot back out after arriving ('+run.farAfterNear.toFixed(0)+' m)');
  }
});

test('drift mode: the pilot\'s own flight assist setting is untouched while the autopilot flies and afterwards',()=>{
  const run=fly({assist:false,...cases.sideways300});
  assert.ok(run.begun);
  assert.equal(run.ship.flightAssist,false,'still in drift after staging');
  // Held through the whole staging: sample a fresh run each few ticks.
  const {region,source,ship}=setup();
  Object.assign(ship,{x:source.gate.x+0,y:source.gate.y,z:source.gate.z-1800,vx:300,vy:0,vz:0,speed:300,yaw:0});
  setInput(source,'ship',{seq:1,flightAssist:false});
  requestJump(source,'ship',{destination:'new_harbor'});
  for(let i=0;i<150;i++){setInput(source,'ship',{seq:2+i,flightAssist:false});tickRegion(region,step);assert.equal(ship.flightAssist,false,'setting kept at tick '+i);}
  assert.equal(ship.gateHelm.autoAssist,true,'the helm engages assist for itself');
  // Cancelling returns plain drift physics: sideways speed is kept.
  setInput(source,'ship',{seq:999,strafe:1,flightAssist:false});
  tickRegion(region,step);
  assert.equal(ship.gateStage,null);
  assert.equal(ship.gateHelm,undefined);
  assert.equal(ship.flightAssist,false);
});

test('the staging helm output carries the assist request, and stepPilotMotion honours it with flight assist off',()=>{
  const {ship}=setup();
  Object.assign(ship,{vx:200,vy:0,vz:0,speed:200,yaw:0,pitch:0,roll:0,flightAssist:false});
  const helm=stagingHelm(ship,{x:0,y:0,z:2000},undefined,undefined);
  assert.equal(helm.autoAssist,true);
  ship.input={...idleInput,thrust:0};
  const drift={...ship,input:{...idleInput}};
  for(let i=0;i<30;i++){stepPilotMotion(drift,step);}
  assert.ok(Math.abs(drift.vx)>190,'plain drift keeps its sideways velocity');
  const assisted={...ship,input:{...idleInput,autoAssist:true}};
  for(let i=0;i<30;i++){stepPilotMotion(assisted,step);}
  assert.ok(Math.abs(assisted.vx)<60,'the autopilot assist bleeds it off ('+assisted.vx.toFixed(1)+')');
  assert.equal(assisted.flightAssist,false,'without touching the pilot setting');
});

test('on a diagonal approach the staging helm moves on all three axes while turning and rolling',()=>{
  const {ship}=setup();
  Object.assign(ship,{x:12000,y:6000,z:10000,yaw:0,pitch:0,roll:.4,flightAssist:false});
  const target={x:12200,y:6300,z:10600};
  const helm=stagingHelm(ship,target);
  assert.ok(helm.thrust>0&&helm.strafe>0&&helm.lift>0,'the climb uses forward, lateral and vertical thrust');
  assert.ok(helm.turn>0&&helm.look>0&&helm.roll<0,'the climbing turn also levels the bank');
  ship.input={...idleInput,...helm};
  stepPilotMotion(ship,step);
  assert.ok(ship.x>12000&&ship.y>6000&&ship.z>10000,'the fitted drive moves diagonally before the nose has aligned');
  assert.equal(ship.flightAssist,false,'the gate helm preserves the saved handling preference');
});
