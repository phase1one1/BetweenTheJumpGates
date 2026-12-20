import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot,setInput} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {PURSUIT_SPEED,PURSUIT_START_FACTOR,PURSUIT_STOP_FACTOR,PURSUIT_SECONDS} from './mission-detection.mjs';
import {trackNose} from './combat-bot.mjs';
import {testBrief} from './test-brief.mjs';
import {scanReadout} from '../../apps/client/mission-roles.mjs';

// Customs inspection cutter pursuit. Geometry of the real "Comms down" run at Riftwatch: the cutter sits on the direct lane at
// (200, 80, 1500), the port at z 592, the jump gate at z 3259, scan radius 420 m. A scripted pilot flies the real controls.
const DT=1/30;
const definition={id:'chase-trial',version:1,brief:testBrief,kind:'campaign',title:'Chase trial',contact:{name:'Captain',role:'Dispatcher',systemId:'riftwatch',portId:'riftwatch-port'},premise:'Carry a parcel.',stakes:'A scan can find it.',requirements:{},start:'work',rewards:{credits:5},
  nodes:{work:{title:'Carry the parcel',text:'Carry it past the cutter.',
    objective:{type:'smuggle',cargo:'parcel',systemId:'riftwatch',portId:'riftwatch-port',mustAvoidDetection:true,detectorGroup:'customs',detectionRadius:420,scannerLabel:'inspection cutter'},
    enter:[{type:'cargo',id:'parcel',name:'Undeclared parcel',quantity:1,contraband:true},
      {type:'spawn',group:'customs',systemId:'riftwatch',position:[200,80,1500],ships:[{hullId:'starfury',name:'Riftwatch inspection cutter',role:'customs-checkpoint',faction:'civilian',stock:0,credits:0}],hostile:false}],
    onSuccess:'success',onFailure:'failure'}}};

function scene({at=[150,0,3000],heading=Math.PI,speed=140}={}){
  const region=createRegion(),world=region.get('riftwatch');
  world.traffic=[];world.ambientTraffic=[];world.targets=[];
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');Object.assign(pilot,{docked:true,portId:'riftwatch-port',legalId:'seat:p'});
  const defs=[definition];initializeMissionSystem(region,defs);
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id},defs),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1),cutter=findMissionEntities(region,run,'customs')[0];
  Object.assign(pilot,{docked:false,portId:null,x:at[0],y:at[1],z:at[2],yaw:heading,pitch:0,roll:0,vx:Math.sin(heading)*speed,vy:0,vz:Math.cos(heading)*speed,speed});
  let seq=0,tap=false;
  const fly=(point,{thrust=1,brake=false,interact=false}={})=>{
    if(point)trackNose(pilot,point,DT);
    tap=!tap;
    setInput(world,'p',{seq:++seq,thrust,brake,interact:interact&&tap});
  };
  const step=()=>{advanceMissionSystem(region,DT,defs);tickRegion(region,DT);};
  const gap=()=>Math.hypot(pilot.x-cutter.x,pilot.y-cutter.y,pilot.z-cutter.z);
  const held=()=>pilot.account.missionCargo;
  return {region,world,pilot,run,cutter,fly,step,gap,held,defs,state:()=>run.stage};
}

// A sensible pilot: swing wide of the cutter on the way in, keep moving, slow only for the berth, dock.
function sensibleRun(s,{wide=2000}={}){
  const port={x:150,y:0,z:592},route=[{x:150-wide,y:0,z:2300},{x:150-wide,y:0,z:1100},{x:150+250,y:0,z:700}];
  let leg=0,closest=Infinity,pursued=false,seconds=0;
  for(let t=0;t<120;t+=DT){
    seconds=t;
    const p=s.pilot,target=leg<route.length?route[leg]:port;
    if(leg<route.length&&Math.hypot(p.x-target.x,p.z-target.z)<260)leg++;
    const toPort=Math.hypot(p.x-port.x,p.y-port.y,p.z-port.z);
    const slow=leg>=route.length&&toPort<900;
    s.fly(leg<route.length?target:port,{thrust:slow?(p.speed>45?0:.3):1,brake:slow&&p.speed>45,interact:toPort<470&&p.speed<=48});
    s.step();
    closest=Math.min(closest,s.gap());pursued=pursued||!!s.cutter.missionPursuit?.active;
    if(s.run.stage!=='active'||p.docked)break;
  }
  return {closest,pursued,seconds,docked:s.pilot.docked,stage:s.run.stage,detected:!!s.held()?.detected};
}

test('the cutter does not move while the carrier is beyond its hunting range (about 2.7 km)',()=>{
  const s=scene({at:[150,0,1500+Math.round(420*PURSUIT_START_FACTOR)+600],speed:0}),post={x:s.cutter.x,z:s.cutter.z};
  assert.ok(420*PURSUIT_START_FACTOR>=2500&&420*PURSUIT_START_FACTOR<=3000,'the hunting range is about 2.5-3 km');
  for(let i=0;i<150;i++){s.fly(null,{thrust:0,brake:true});s.step();}
  assert.ok(Math.hypot(s.cutter.x-post.x,s.cutter.z-post.z)<1,'it stays at its post');
  assert.ok(!s.cutter.missionPursuit?.active);
});

test('it hunts from about 2.7 km after a short notice, below the pilot\'s top speed, with a hail and a pursuing readout',()=>{
  const s=scene({at:[150,80,1500+Math.round(420*PURSUIT_START_FACTOR)-100],speed:0});
  s.pilot.speed=0;
  let top=0;
  for(let i=0;i<30*1;i++){s.fly(null,{thrust:0,brake:true});s.step();}
  assert.ok(!s.cutter.missionPursuit?.active,'it does not turn at once: a short notice');
  for(let i=0;i<30*2;i++){s.fly(null,{thrust:0,brake:true});s.step();top=Math.max(top,s.cutter.speed);}
  assert.ok(s.cutter.missionPursuit.active,'it is pursuing after the notice time');
  assert.ok(top>PURSUIT_SPEED*.9&&top<=PURSUIT_SPEED+1,'it flies at about '+PURSUIT_SPEED+' m/s, measured '+top.toFixed(0));
  assert.ok(PURSUIT_SPEED<.85*298&&PURSUIT_SPEED>.8*298,'about 82 percent of the Meridian top speed');
  const view=missionSystemView(s.region,s.pilot,s.defs).active.detection;
  assert.equal(view.pursuing,true);
  assert.match(scanReadout(view).text,/PURSUING YOU/);
  assert.equal(scanReadout(view).state,'pursuing');
  const hails=missionHailsFor(s.region,s.pilot).filter(h=>/heave to/.test(h.text));
  assert.equal(hails.length,1,'one short hail when it turns');
  for(let i=0;i<90;i++){s.fly(null,{thrust:0,brake:true});s.step();}
  assert.equal(missionHailsFor(s.region,s.pilot).filter(h=>/heave to/.test(h.text)).length,1,'the hail is not repeated while it keeps chasing');
});

test('a pilot who idles inside the chase range is run down and scanned',()=>{
  const s=scene({at:[150,80,1500+800],speed:0});
  let scanned=null;
  for(let t=0;t<40&&!scanned;t+=DT){s.fly(null,{thrust:0,brake:true});s.step();if(s.held()?.detected||s.run.stage==='failure')scanned=t;}
  assert.ok(scanned!==null,'the idle pilot was scanned');
  assert.equal(s.run.stage,'failure');
});

test('a pilot who flies straight past the cutter on the direct lane is caught',()=>{
  const s=scene();
  const port={x:150,y:0,z:592};let t=0;
  for(;t<60&&s.run.stage==='active'&&!s.pilot.docked;t+=DT){
    const toPort=Math.hypot(s.pilot.x-port.x,s.pilot.z-port.z),slow=toPort<1150; // the ships fly faster since 2026-11-27, so the berth approach starts braking earlier
    s.fly(port,{thrust:slow?(s.pilot.speed>45?0:.3):1,brake:slow&&s.pilot.speed>45,interact:toPort<470&&s.pilot.speed<=48});s.step();
  }
  assert.equal(s.run.stage,'failure','direct flight through the ring is scanned (docked '+s.pilot.docked+' at '+t.toFixed(0)+' s)');
});

test('a pilot who swings wide, keeps moving and docks is not scanned, and the chase ends on docking',()=>{
  const s=scene();
  const result=sensibleRun(s);

  assert.ok(result.docked,'docked: '+JSON.stringify(result));
  assert.equal(result.detected,false,JSON.stringify(result));
  for(let i=0;i<30*10;i++){s.step();}
  assert.equal(s.run.stage,'success','the delivery completes: '+s.run.stage);
  assert.ok(!s.cutter.missionPursuit.active,'pursuit has ended');
});

test('the chase gives up when the carrier outruns it or after its time limit, goes home, and rests before it can turn again',()=>{
  const reach=Math.round(420*PURSUIT_STOP_FACTOR);
  const s=scene({at:[150,0,1500+reach-300],speed:298,heading:0});
  const pursuit=()=>s.cutter.missionPursuit;
  // Pursuit is under way (the notice time is covered above); the carrier now runs straight away at full speed.
  for(let i=0;i<3;i++){s.fly({x:150,y:0,z:12000},{thrust:1});s.step();}
  Object.assign(pursuit(),{active:true,started:true,seconds:0});
  let gaveUp=null;
  for(let t=0;t<40&&gaveUp===null;t+=DT){s.fly({x:150,y:0,z:12000},{thrust:1});s.step();if(!pursuit().active)gaveUp=t;}
  assert.ok(gaveUp!==null&&gaveUp<30,'it stopped chasing once the carrier was past '+PURSUIT_STOP_FACTOR+' times the range ('+gaveUp+' s)');
  assert.ok(pursuit().cooldown>0,'and rests before it can turn again');
  const away=()=>Math.hypot(s.cutter.x-pursuit().home.x,s.cutter.z-pursuit().home.z),before=away();
  for(let i=0;i<30*6;i++){s.fly({x:6000,y:0,z:2400},{thrust:0,brake:true});s.step();}
  assert.ok(away()<before-300,'it is heading back to its post ('+before.toFixed(0)+' m away, now '+away().toFixed(0)+')');
  // The time limit: a pursuit already 89.5 s old ends within a second even with the carrier close.
  assert.equal(PURSUIT_SECONDS,90);
  const t2=scene({at:[150,0,1500+2000],speed:0,heading:0});
  Object.assign(t2.cutter.missionPursuit??={home:{x:t2.cutter.x,y:t2.cutter.y,z:t2.cutter.z}},{active:true,started:true,seconds:89.5,cooldown:0});
  for(let i=0;i<45;i++){t2.fly(null,{thrust:0,brake:true});t2.step();}
  assert.ok(!t2.cutter.missionPursuit.active,'time limit reached');
});

test('a wide, fast route still docks unscanned while the cutter hunts; a tight one past the cutter is the danger',t=>{
  const rows=[];
  for(const wide of [4500,3000,2000,1100,700]){
    const r=sensibleRun(scene(),{wide});rows.push(wide+' m detour: '+(r.docked?'docked':'scanned')+' (closest '+Math.round(r.closest)+' m)');
    if(wide>=2000)assert.ok(r.docked&&r.stage!=='failure'&&r.pursued,'detour '+wide+' m: '+JSON.stringify(r));
    else assert.ok(r.stage==='failure'||r.docked,'diagnostic row');
  }
  t.diagnostic(rows.join(' | '));
  assert.equal(sensibleRun(scene(),{wide:1100}).stage,'failure','a 1.1 km detour is still inside the cutter\'s reach');
});

test('a fast pass through the scan ring is caught: the cutter turns early and the pass is scanned',()=>{
  const s=scene({at:[150,0,3300],heading:Math.PI,speed:298});
  let pursued=false,scanned=false;
  for(let t=0;t<40&&s.run.stage==='active';t+=DT){
    s.fly({x:s.cutter.x+60,y:s.cutter.y,z:s.cutter.z},{thrust:1});s.step();
    pursued=pursued||!!s.cutter.missionPursuit?.active;scanned=scanned||!!s.held()?.detected;
  }
  assert.ok(pursued,'it turned to hunt before the pass');
  assert.equal(s.run.stage,'failure','the pass through the ring was scanned (cargo seized)');
});
