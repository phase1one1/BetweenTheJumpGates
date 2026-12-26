import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot,setInput} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {coverOf,coverPoint,keelOf} from './mission-cover.mjs';
import {flyUnderCover} from './cover-pilot.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {testBrief} from './test-brief.mjs';
import {scanReadout} from '../../apps/client/mission-roles.mjs';

// Hiding against a big moving ship while a customs hunter looks for the carrier: two real Centauri warships under way on a real route, a
// real cutter, and a pilot who flies with the real controls.
const DT=1/30,SPEED=45,cover={group:'column',within:120,below:true,maxDrift:30},finish=[1400,200,1800];
const definition={id:'cover-trial',version:1,brief:testBrief,kind:'campaign',title:'Cover trial',contact:{name:'Captain',role:'Dispatcher',systemId:'centauri_prime',portId:'centauri_prime-port'},premise:'Carry a parcel.',stakes:'A scan can find it.',requirements:{},start:'work',rewards:{credits:10},
  nodes:{work:{title:'Carry the parcel',text:'Hide beneath the column.',timeout:400,
    objective:{type:'smuggle',cargo:'parcel',systemId:'centauri_prime',position:finish,radius:900,until:{eventFired:'turn'},mustAvoidDetection:true,detectorGroup:'hunter',detectionRadius:500,scanSeconds:16,pursueOnActivation:true,scannerLabel:'guard cutter',cover},
    enter:[{type:'cargo',id:'parcel',name:'Undeclared parcel',quantity:0,contraband:true},
      {type:'spawn',group:'hunter',systemId:'centauri_prime',position:[3500,-300,-2500],ships:[{hullId:'sentri',name:'Guard cutter',role:'customs-checkpoint',faction:'centauri',invulnerable:true}],hostile:false},
      {type:'spawn',group:'column',systemId:'centauri_prime',position:[-5600,600,1500],formation:'line',ships:[{hullId:'octurion',name:'Centauri battleship',role:'column',faction:'centauri',count:2,invulnerable:true}],hostile:false,
        route:{destination:[1600,350,1500],speed:SPEED,independent:true}}],
    events:[{id:'turn',trigger:{kind:'range',group:'column',of:'gate',distance:2200},after:0,effects:[{type:'reroute',group:'column',destination:[-2000,3500,-9000],speed:SPEED}]}],
    hails:[{id:'question',speaker:'Guard cutter',text:'Who are you?',systemId:'centauri_prime',trigger:{kind:'scanning',group:'hunter',share:.3}},
      {id:'hidden',speaker:'Passenger',text:'They have lost us.',systemId:'centauri_prime',trigger:{kind:'covered',group:'column'}}],
    onSuccess:'success',onFailure:'failure'}}};

function scene({at=[-3100,-600,2900],extra=[],change=()=>{}}={}){
  const region=createRegion(),world=region.get('centauri_prime'),defs=[structuredClone(definition)];change(defs[0]);
  world.traffic=[];world.ambientTraffic=[];world.targets=[];world.raiders=[];
  const pilots=['p',...extra].map(id=>{addPilot(world,id,'Pilot '+id);const pilot=world.pilots.get(id);Object.assign(pilot,{docked:true,portId:'centauri_prime-port',legalId:'seat:'+id});return pilot;});
  initializeMissionSystem(region,defs);
  assert.ok(missionOrder(region,pilots[0],{action:'accept',missionId:definition.id},defs),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1),pilot=pilots[0];
  for(const [index,each] of pilots.entries())Object.assign(each,{docked:false,portId:null,x:at[0]+index*120,y:at[1],z:at[2],yaw:Math.PI,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0});
  let seq=0;
  const column=()=>findMissionEntities(region,run,'column'),hunter=()=>findMissionEntities(region,run,'hunter')[0];
  const send=(id,cmd)=>setInput(world,id,{seq:++seq,...cmd});
  const step=()=>{advanceMissionSystem(region,DT,defs);tickRegion(region,DT);};
  const view=(who=pilot)=>missionSystemView(region,who,defs,{run,raw:true}).active;
  return {region,world,pilots,pilot,run,defs,column,hunter,send,step,view,hails:(who=pilot)=>missionHailsFor(region,who).map(hail=>hail.id.split(':').at(-1))};
}
const hide=(s,{seconds=30,until=()=>false,each=()=>{}}={})=>{
  for(let t=0;t<seconds&&s.run.stage==='active';t+=DT){s.send('p',flyUnderCover(s.pilot,s.column()[0],cover,DT));s.step();each(t);if(until())return t;}
  return seconds;
};
const wait=(s,seconds,each=()=>{})=>{for(let t=0;t<seconds&&s.run.stage==='active';t+=DT){s.send('p',{thrust:0,brake:true});s.step();each(t);}};

test('the definition is valid, and a bad cover or an open end without a radius is refused',()=>{
  assert.doesNotThrow(()=>validateMissionDefinitions([definition]));
  for(const spoil of [item=>{item.cover.within=5;},item=>{item.cover.group='nobody';},item=>{item.cover.shape='box';},item=>{delete item.radius;},item=>{item.portId='centauri_prime-port';},item=>{item.scanSeconds=40;},item=>{delete item.detectorGroup;}]){
    const bad=structuredClone(definition);spoil(bad.nodes.work.objective);
    assert.throws(()=>validateMissionDefinitions([bad]));
  }
});

test('a pilot flies in under a battleship under way and holds there for two minutes without touching it',()=>{
  const s=scene(),full=s.pilot.hull+s.pilot.armor+s.pilot.shield;
  const joined=hide(s,{seconds:60,until:()=>s.view().detection?.cover?.covered});
  assert.ok(joined<45,'under cover within 45 s, was '+joined.toFixed(0));
  let covered=0,ticks=0,travelled=s.column()[0].x,progress=0;
  hide(s,{seconds:100,each:()=>{ticks++;progress=Math.max(progress,s.run.scanProgress??0);if(coverOf(s.region,s.run,cover,s.pilot,s.world)?.covered)covered++;}});
  assert.equal(s.view().detection?.cover,undefined,'after the turn the readout no longer sends the pilot under cover');
  assert.ok(s.column()[0].x-travelled>3000,'the ship really moved');
  assert.ok(covered/ticks>.97,'stays covered '+(100*covered/ticks).toFixed(0)+' %');
  assert.equal(s.pilot.hull+s.pilot.armor+s.pilot.shield,full,'no contact with the hull');
  assert.equal(s.run.stage,'active');assert.ok(progress<1,'nothing scans a hidden ship');
});

test('the hunter closes on a pilot in the open, asks its question before the scan is over, and loses a pilot who hides',()=>{
  const s=scene({at:[-3400,150,1800]});// beside the column's course, so cover is close when the question comes
  let asked=false;
  for(let t=0;t<60&&!asked;t+=DT){s.send('p',{thrust:0,brake:true});s.step();asked=s.hails().includes('question');}
  assert.ok(asked&&s.run.stage==='active'&&!s.pilot.account.missionCargo.detected,'questions come first');
  assert.match(scanReadout(s.view().detection).text,/SEEN/);
  hide(s,{seconds:45,until:()=>s.view()?.detection?.cover?.covered});
  assert.equal(s.run.stage,'active','a pilot who goes at once is not caught on the way');
  assert.ok(s.view().detection.cover.covered);s.step();assert.ok(s.hails().includes('hidden'));
  hide(s,{seconds:3});
  assert.equal(s.run.scanProgress,0);assert.equal(s.hunter().status,'Searching');assert.equal(s.view().detection.pursuing,false);
  assert.match(scanReadout(s.view().detection).text,/^HIDDEN/);
});

test('an idle pilot is found and the run fails',()=>{
  const s=scene();wait(s,90);
  assert.equal(s.run.stage,'failure');
});

test('the readout says what is missing: too far, not beneath, or not at its speed',()=>{
  const s=scene(),ship=s.column()[0],boxes=shipBoxes(ship);wait(s,2);
  const put=(dx,dy,dz,speed=ship.speed)=>{const angle=Math.atan2(ship.vx,ship.vz);Object.assign(s.pilot,{x:ship.x+dx,y:ship.y+dy,z:ship.z+dz,vx:Math.sin(angle)*speed,vy:0,vz:Math.cos(angle)*speed,speed});return s.view().detection.cover;};
  const under=coverPoint(ship,cover);
  assert.equal(put(0,under.y-ship.y,0).covered,true);
  assert.equal(put(0,keelOf(boxes)-300,0).reason,'far');
  assert.equal(put(0,60,0).reason,'above');
  const fast=put(0,under.y-ship.y,0,SPEED+90);assert.equal(fast.reason,'drift');assert.equal(fast.speed,Math.round(ship.speed));
  assert.match(scanReadout(s.view().detection).text,/slow/i);
});

test('the marker leads to the ship to hide under, then to the way out; the open end closes only after the turn, with the cargo aboard',()=>{
  const s=scene();
  assert.ok(s.column().some(ship=>ship.id===s.view().targetId),'the marker is on a ship of the column');assert.equal(s.view().position,undefined);
  let early=false;
  hide(s,{seconds:220,until:()=>{const turned=(s.run.firedEvents??s.run.eventReceipts??[]).length>0||s.view()?.position;if(!turned&&s.run.stage!=='active')early=true;return !!turned;}});
  assert.equal(early,false);
  if(s.run.stage==='active')assert.deepEqual(s.view().position,finish);
  for(let t=0;t<40&&s.run.stage==='active';t+=DT){const [x,y,z]=finish;s.send('p',flyUnderCover(s.pilot,{x,y,z,vx:0,vy:0,vz:0,hullId:'octurion'},{within:0},DT));s.step();}
  assert.equal(s.run.stage,'success');
});

test('two pilots: only the carrier is hunted, the wingman may leave, and the run goes on',()=>{
  const s=scene({extra:['q']}),[p,q]=s.pilots;
  assert.ok(missionOrder(s.region,q,{action:'join',runId:s.run.id},s.defs),s.region.missionGraph.notice);
  hide(s,{seconds:45,until:()=>s.view().detection?.cover?.covered});
  assert.equal(s.view(q).detection,undefined,'the wingman has no scan readout');
  assert.ok(s.view(q).targetId,'but the same marker');
  assert.ok(missionOrder(s.region,q,{action:'leave',runId:s.run.id},s.defs),s.region.missionGraph.notice);
  hide(s,{seconds:5});
  assert.equal(s.run.stage,'active');assert.ok(s.view(p).detection.cover.covered);
});

// Search passes (mission-sweep.mjs): the same trial, with an end under cover instead of a place to fly to.
const sweeping=def=>{const node=def.nodes.work,item=node.objective;delete item.position;delete item.radius;
  item.until={eventFired:'over'};item.cover={group:'column',within:120,below:true,sweeps:{at:[4,14],seconds:6}};
  node.events=[{id:'in',after:0,trigger:{kind:'covered',group:'column'},effects:[]},{id:'over',after:90,trigger:{kind:'elapsed',since:'flight'},effects:[]}];};
test('sweeps and an end under cover are checked: times in order, a covered trigger only where there is cover',()=>{
  const good=structuredClone(definition);sweeping(good);assert.doesNotThrow(()=>validateMissionDefinitions([good]));
  for(const spoil of [node=>{node.objective.cover.sweeps.at=[14,4];},node=>{node.objective.cover.sweeps.at=[4,9];},node=>{node.objective.cover.sweeps.seconds=1;},node=>{node.objective.cover.sweeps.beam=true;},
    node=>{delete node.objective.until;},node=>{node.objective.radius=900;},node=>{node.events[0].trigger.group='hunter';}]){
    const bad=structuredClone(good);spoil(bad.nodes.work);assert.throws(()=>validateMissionDefinitions([bad]),spoil.toString());
  }
});
test('in a pass the hunter flies the length of the ship beside it, a hidden pilot is not seen, and the step ends where the pilot is',()=>{
  const s=scene({at:[-3400,-150,1800],change:def=>{sweeping(def);def.nodes.work.events[1].after=62;}});
  let fired=false;const in_=()=>s.run.receipts.some(id=>id.endsWith(':event:in'));
  hide(s,{seconds:45,until:in_});assert.ok(in_(),'the carrier is covered');
  // From here the clock says when the passes come: set it so that the hunter has caught up first.
  const along=()=>{const ship=s.column()[0],h=s.hunter(),yaw=ship.yaw,dx=h.x-ship.x,dz=h.z-ship.z;return {along:Math.sin(yaw)*dx+Math.cos(yaw)*dz,across:Math.abs(Math.cos(yaw)*dx-Math.sin(yaw)*dz),under:ship.y-h.y,clear:Math.hypot(h.x-s.pilot.x,h.y-s.pilot.y,h.z-s.pilot.z)};};
  s.run.flightElapsed=0;hide(s,{seconds:40,until:()=>{s.run.flightElapsed=Math.min(s.run.flightElapsed,3);return Math.abs(along().along)<600&&along().across<300;}});s.run.flightElapsed=3.9;
  const seen=[];let lit=0,peak=0;
  hide(s,{seconds:6,each:()=>{const cover=s.view()?.detection?.cover;peak=Math.max(peak,s.run.scanProgress??0);if(cover?.sweep){lit++;assert.deepEqual(cover.sweep.by,[s.hunter().id]);if(lit>2)assert.equal(s.hunter().status,'Sweeping with search lights');seen.push(along());}fired||=in_();}});
  assert.ok(lit>150,'the lights are on for the pass: '+lit+' ticks');assert.equal(peak,0,'nobody hidden is scanned');
  assert.ok(Math.max(...seen.map(row=>row.along))-Math.min(...seen.map(row=>row.along))>250,'from one end of the ship to the other');
  const past=seen.slice(60);assert.ok(past.every(row=>row.across<420&&row.clear>60),'beside her, clear of the pilot');
  assert.ok(past.filter(row=>Math.abs(row.along)<188).every(row=>row.under>21),'and below her keel, so the light runs along her belly');
  hide(s,{seconds:70});assert.equal(s.run.stage,'success','no place to fly to: it ends under cover');
});
test('out of cover in a pass a scan runs twice as fast',()=>{
  const rate=clock=>{const s=scene({at:[-3400,150,1800],change:sweeping});for(let t=0;t<60&&!(s.run.scanProgress>0);t+=DT){s.send('p',{thrust:0,brake:true});s.step();}
    s.run.flightElapsed=clock;const before=s.run.scanProgress;for(let i=0;i<30;i++){s.send('p',{thrust:0,brake:true});s.step();}return s.run.scanProgress-before;};
  assert.ok(Math.abs(rate(4)/rate(30)-2)<.1);
});
test('a hunter given a late start stays where it is until its time, then gives chase; a wrong time is refused',()=>{
  const s=scene({at:[-3400,150,1800],change:def=>{def.nodes.work.objective.pursueOnActivation=8;}}),post={x:s.hunter().x,y:s.hunter().y,z:s.hunter().z};
  const moved=()=>Math.hypot(s.hunter().x-post.x,s.hunter().y-post.y,s.hunter().z-post.z);
  wait(s,7);assert.ok(moved()<1,'waits: '+moved());assert.ok(!s.view().detection.pursuing);
  wait(s,5);assert.ok(moved()>300,'then flies: '+moved());assert.ok(s.view().detection.pursuing);
  for(const bad of [0,.5,61,'8',false]){const def=structuredClone(definition);def.nodes.work.objective.pursueOnActivation=bad;assert.throws(()=>validateMissionDefinitions([def]),String(bad));}
});
