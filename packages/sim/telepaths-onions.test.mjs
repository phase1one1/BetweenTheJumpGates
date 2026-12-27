import assert from 'node:assert/strict';
import {test} from 'node:test';
import {telepathsRun} from './telepaths-support.mjs';
import {missionBeatsFor} from './mission-beats.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {landmarkPoint} from './mission-routes.mjs';
import {locate} from './regional.mjs';

// 5.1 A Tragedy of Telepaths, the way in and the night at the lock, flown with the real controls. The run and the chase are in chapter5.test.mjs.
const beside=(across,along)=>{const [x,y,z]=landmarkPoint('epsilon','gate',{across,along});return {systemId:'epsilon',x,y,z};};
// From the gate to the berth, by way of a point or straight. Returns the closest any fighter came and the fullest the meter was.
function carry(s,via){
  let near=Infinity,peak=0;
  const t=s.until(()=>s.run().node!=='brown',45,()=>{
    if(via&&Math.hypot(s.pilot.x-via.x,s.pilot.z-via.z)<350)via=null;
    s.fly(s.pilot,{via:via??undefined});
    const scan=s.view()?.detection;if(scan){near=Math.min(near,scan.distance);peak=Math.max(peak,scan.progress);assert.equal(scan.meter,'They can hear you');}
    if(Math.hypot(s.pilot.x,s.pilot.y,s.pilot.z+110)<260)s.dock('epsilon','station');
  });
  return {t,near,peak};
}

test('the crate knocks, somebody in it speaks, and a captain who goes wide of the fighters is never heard',()=>{
  const s=telepathsRun({fit:'meridian-courier'});s.to('brown');
  assert.equal(s.flags()['ch5.crateHeard'],false);
  s.until(()=>false,6);assert.ok(!s.heard().has('knock'),'nothing knocks while the ship is in its berth');
  s.launch(s.pilot);s.until(()=>false,12);
  assert.ok(s.heard().has('knock')&&s.heard().has('sera-new'),'heard on the way out of Mokafa, where no ship of the mission is');
  assert.ok(!s.heard().has('jory')&&!s.heard().has('sera-again'));
  s.arrive('epsilon');const {t,near,peak}=carry(s,beside(1500,-1700));
  assert.ok(t!==null);assert.ok(near>500&&peak===0,'closest '+near);
  assert.equal(s.run().node,'byron');assert.equal(s.flags()['ch5.crateHeard'],false);
  for(const id of ['omega','round-sera','clear-sera'])assert.ok(s.heard().has(id),id);
  assert.ok(!s.heard().has('frightened')&&!s.heard().has('pursue'));
});

test('straight down the lane, or parked on it, the crate is heard: Lochley answers, nothing fails and no offence is recorded',()=>{
  for(const parked of [false,true]){
    const s=telepathsRun({fit:'meridian-courier'});s.to('brown');s.arrive('epsilon');
    if(parked)assert.ok(s.until(()=>s.flags()['ch5.crateHeard'],100,()=>s.send(s.pilot,{brake:true}))!==null,'the sweep finds a ship that waits');
    else carry(s);
    assert.equal(s.flags()['ch5.crateHeard'],true,parked?'parked':'straight');
    for(const id of ['frightened','loud-sera','scan-complete'])assert.ok(s.heard().has(id),id);
    assert.match(s.heard().get('scan-complete').text,/all we wanted to know/);assert.equal(s.heard().get('scan-complete').speaker,'Black Omega Flight');
    assert.ok(!s.heard().has('clear-sera'),'nobody says they have stopped listening');
    assert.equal(s.pilot.account.localHeat?.epsilon??0,0);assert.ok(!s.pilot.account.lawNotice?.includes('scan'));
    if(parked){s.until(()=>false,7,()=>s.send(s.pilot,{brake:true}));assert.ok(s.heard().has('form'),'Lochley has a form');s.dock('epsilon','station');}
    assert.equal(s.run().node,'byron');assert.equal(s.run().stage,'active');
  }
});

test('the two fighters keep crossing the lane, back and forth, for a captain who hangs back',()=>{
  const s=telepathsRun();s.to('brown');s.arrive('epsilon');
  const at=beside(0,-1700),[wide]=[beside(1000,-1700)],length=Math.hypot(wide.x-at.x,wide.z-at.z),across=ship=>((ship.x-at.x)*(wide.x-at.x)+(ship.z-at.z)*(wide.z-at.z))/length;
  let left=0,right=0;
  s.until(()=>false,120,()=>{Object.assign(s.pilot,{x:at.x,y:1100,z:at.z,vx:0,vy:0,vz:0,speed:0});
    const ships=s.ships('listeners');assert.equal(ships.length,2,'nobody leaves');const x=across(ships[0]);left=Math.min(left,x);right=Math.max(right,x);},.1);
  assert.ok(left<-250&&right>250&&left>-500&&right<500,'never so far that the lane is out of their hearing: '+left.toFixed()+' to '+right.toFixed());
});

test('the fastest ship, straight down the lane, is noticed too',()=>{
  const s=telepathsRun();s.to('brown');s.arrive('epsilon');const {near,peak}=carry(s);
  assert.ok(near<500&&peak>.25,near+' '+peak);assert.ok(s.heard().has('frightened'));assert.equal(s.run().node,'byron');
});

test('who is in the crate: Sera again, Sera for the first time, or Jory when she is with the Corps or her ferry was lost',()=>{
  const cases=[[{flags:{'side.sera':'fled'},completed:['side-missing']},'sera-again','sera'],[{},'sera-new','sera'],[{flags:{'side.sera':'lawful'},completed:['side-missing']},'jory','jory'],
    [{flags:{'side.sera':'fled'},resolved:['side-missing']},'jory','jory']];
  for(const [setup,line,who] of cases){
    const s=telepathsRun(setup);if(setup.resolved)s.region.missionGraph.completed=s.region.missionGraph.completed.filter(id=>id!=='side-missing');
    s.to('brown');s.launch(s.pilot);s.until(()=>false,11);
    assert.deepEqual([...s.heard().keys()].filter(id=>['sera-again','sera-new','jory'].includes(id)),[line]);
    s.to('lock');s.until(()=>s.heard().has('good-one-'+who),20,()=>{},.1);assert.ok(s.heard().has('good-one-'+who));
    s.to(who==='jory'?'cadet':'runaway');
  }
});

test('the night at the lock: every line, then the lights, and nobody comes, whether the captain holds, wanders off or never flies there',()=>{
  const lights=s=>s.view().stationLights??s.run().stationLights;
  const lamp=s=>s.run().stationLights.find(row=>row.key==='station/outer-lock-lamp'),row=s=>s.run().stationLights.find(entry=>entry.key==='station/outer-lock-windows');
  const s=telepathsRun({choices:{byron:'terms'}});s.to('lockRun');
  assert.ok(lights(s));assert.equal(lamp(s).color,'amber');assert.ok(row(s).lit);
  s.until(()=>false,20);assert.equal(s.run().node,'lockRun','a captain still in the berth is waited for');
  s.launch(s.pilot);
  assert.ok(s.until(()=>s.run().node==='lock',90,()=>s.fly(s.pilot))!==null,'flies round the hull to the lock by the marker');
  assert.ok(s.heard().has('first'));assert.ok(s.pilot.hull===s.pilot.maxHull,'without touching it');
  const fast=s.until(()=>s.run().node!=='lock',90,()=>s.fly(s.pilot,{hold:0}));assert.ok(fast<60,'a ship that was there first hears the rest of it at the lock: '+fast);
  for(const id of ['trip','good-one-sera','family','back','fuel','promise'])assert.ok(s.heard().has(id),id);
  assert.equal(s.run().node,'silence');s.step();assert.equal(lamp(s).color,'red');assert.ok(!row(s).lit&&row(s).play?.kind==='sweep');
  // Beside the lock and inside docking range: nobody is told to dock, nothing is on the radio and there is no marker, until Lochley speaks.
  const seen=s.view();assert.equal(seen.music,'silent');assert.ok(!seen.position&&!seen.siteId&&!/dock/i.test(JSON.stringify([seen.next,seen.objectives,seen.text])));
  const shown=()=>missionHailsFor(s.region,s.pilot).filter(hail=>hail.expiresAt>0&&!hail.logOnly);
  assert.ok(missionHailsFor(s.region,s.pilot).some(hail=>hail.id.endsWith(':promise')&&hail.expiresAt===0),'Byron’s last line leaves the screen');
  const said=()=>s.run().receipts.some(id=>id.endsWith(':silence:event:close'));
  const quiet=s.until(said,20,()=>{assert.deepEqual(shown(),[]);s.send(s.pilot,{brake:true});});
  assert.ok(quiet>13&&quiet<15,'silent for '+quiet);assert.equal(s.run().node,'silence');
  assert.ok(missionBeatsFor(s.region,s.pilot).some(beat=>beat.hold&&beat.focus.x<100),'the eye is on the lamp and the windows, not on the empty place the ship holds');
  const read=s.until(()=>s.run().node!=='silence',20,()=>s.send(s.pilot,{brake:true}));
  assert.ok(read>4,'her line is read before the step asks for the dock: '+read);assert.equal(s.run().node,'lockHome');assert.ok(s.heard().has('close'));assert.ok(shown().at(-1).id.endsWith(':close'));
  s.until(()=>false,14,()=>s.send(s.pilot,{brake:true}));assert.ok(s.heard().has('bays'));
  s.dock('epsilon','station');assert.equal(s.run().node,'runaway');
  // Whoever takes longer has heard Zack and Sera on the way, once each, and waits for less than fifty seconds.
  const slow=telepathsRun({choices:{byron:'terms'}});slow.to('lockRun');slow.launch(slow.pilot);slow.until(()=>false,22,()=>slow.send(slow.pilot,{brake:true}));
  assert.ok(slow.heard().has('trip')&&slow.heard().has('good-one-sera'));slow.to('lock');
  const short=slow.until(()=>slow.run().node!=='lock',90,()=>{},.1);assert.ok(short>40&&short<50,'waits '+short);
  assert.ok(!slow.run().receipts.some(id=>/:lock:event:(trip|good-one-sera)$/.test(id)),'nothing is said twice');
  // A captain who never comes: after 150 seconds in the air the same night happens without them.
  const away=telepathsRun({choices:{byron:'terms'}});away.to('lockRun');away.launch(away.pilot);
  const waited=away.until(()=>away.run().node==='lock',170,()=>away.send(away.pilot,{brake:true}),.1);
  assert.ok(waited>140&&waited<160,'after '+waited);
  assert.ok(away.until(()=>away.run().node==='lockHome',100,()=>away.send(away.pilot,{brake:true}),.1)!==null);assert.ok(away.heard().has('promise'));
});

test('a captain who has docked again before the lights go out is not held up by the silence',()=>{
  const s=telepathsRun();s.to('lock');s.dock('epsilon','station');
  assert.ok(s.until(()=>s.run().node==='runaway',100,()=>{},.1)!==null);
});

test('a crate lost on the way ends the job, and the stowaway is found',()=>{
  const s=telepathsRun();s.to('brown');s.arrive('epsilon');
  delete s.pilot.account.missionCargo;s.until(()=>s.run().node==='hungry',2);
  assert.equal(s.run().node,'hungry');s.choose('report');assert.equal(s.run().stage,'failure');
  assert.match(s.run().epilogue,/found the stowaway alive/);
});

test('two pilots: the wingman can leave in the middle of the night, come back, and the run goes on',()=>{
  const s=telepathsRun({extra:['q']}),[p,q]=s.pilots;s.to('lock');
  s.until(()=>false,12,()=>{},.1);assert.ok(s.heard(q).has('trip'));
  // The link drops, and comes back a few seconds later: the next line reaches both again.
  s.region.missionOnline=new Set(['seat:p']);s.until(()=>false,6,()=>{},.1);
  s.region.missionOnline=new Set(['seat:p','seat:q']);
  s.until(()=>s.heard(q).has('back'),20,()=>{},.1);assert.ok(s.heard(q).has('back')&&s.heard(p).has('back'));
  assert.ok(s.order({action:'leave'},q),s.region.missionGraph.notice);
  assert.ok(s.until(()=>s.run().node==='lockHome',55,()=>{},.1)!==null);
  s.dock('epsilon','station',p);assert.equal(s.run().node,'runaway');assert.equal(locate(s.region,'p').systemId,'epsilon');
});
