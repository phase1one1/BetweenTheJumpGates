// The last hour at Io and the way home, flown from the gates; the legs before them use real entry points but are not flown here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {addPilot,confirmRecovery,interactionPoint,withinSiteRange} from './flight.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {regionalState} from './regional.mjs';
import {missionBeatsFor} from './mission-beats.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {hailVisibleMs} from './mission-hail-post.mjs';
import {keptPagesOf} from './kept-pages.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {newRegion,place,prepare} from './mission-autoplay-support.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {createBot,steerToward} from './combat-bot.mjs';
import {gateLocal,gatePoint,gateYaw} from './gate-frame.mjs';
import {landmarkPoint} from './mission-routes.mjs';
import {applyHit,recoverFromNpcDefeat} from './combat-strike.mjs';
import {hullBound} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {sceneSpeaker} from './departure-catch.mjs';

const definition=missionDefinitions.find(d=>d.id==='ch1-chrysalis'),DT=1/30;
function start(choice,coop=false){
  const region=newRegion(),world=region.get('epsilon');addPilot(world,'ace','Ace','meridian-courier');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';prepare(region,definition,pilot);region.missionGraph.year=2258;
  if(coop){addPilot(world,'wing','Wing','meridian-courier');world.pilots.get('wing').legalId='seat:wing';}
  place(region,pilot,'epsilon',{portId:'station'});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},missionDefinitions),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1);
  advanceMissionSystem(region,DT,missionDefinitions);assert.equal(run.node,'jammed');
  const choose=id=>assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:id},missionDefinitions),region.missionGraph.notice);
  choose('go');place(region,pilot,'wayfarer',{portId:'wayfarer-port'});advanceMissionSystem(region,DT,missionDefinitions);assert.equal(run.node,'rusk');
  choose(choice);assert.equal(run.node,'io');
  const wing=coop?world.pilots.get('wing'):null;
  return {region,world,pilot,wing,run,choose,driver:createFlightDriver(region,missionDefinitions,wing?[pilot,wing]:[pilot]),bot:createBot({tracking:false})};
}
// The pilot comes out just inside a system's gate, facing in: points follow the gate's own frame, whichever way it faces.
function throughGate(c,systemId){
  const gate=c.region.get(systemId).gate,inside=gatePoint(gate,0,0,-23);place(c.region,c.pilot,systemId,{position:[inside.x,inside.y,inside.z]});Object.assign(c.pilot,{yaw:gateYaw(gate,Math.PI),pitch:0,speed:0});
}
const still={thrust:0,brake:true};
const gapTo=(pilot,at)=>Math.hypot(pilot.x-at.x,pilot.y-at.y,pilot.z-at.z);
/** One tick of flying to the marked thing: at full speed on the way, and under `limit` m/s (when there is one) near it. */
function towardMarker(c,limit=Infinity){
  const active=view(c),ship=active.targetId&&c.region.get('sol').traffic.find(row=>row.id===active.targetId),goal=ship??(active.position&&{x:active.position[0],y:active.position[1],z:active.position[2]});
  if(!goal)return still;
  const input={...c.bot.step(c.pilot,{goal,dt:DT}),fire:false},near=gapTo(c.pilot,goal)<280+Math.max(0,c.pilot.speed-limit)*1.5;
  return near&&c.pilot.speed>limit-8?{...input,thrust:0,brake:c.pilot.speed>limit-4}:near&&Number.isFinite(limit)?{...input,thrust:.4,brake:false}:{...input,thrust:1,brake:false};
}
/** Flies the marker from the Io gate to the crates. */
function flyToCrates(c){
  throughGate(c,'sol');
  for(let i=0;i<30*120&&c.run.node==='io';i++){const [x,y,z]=view(c).position;c.driver.step([[c.pilot,c.bot.step(c.pilot,{goal:{x,y,z},dt:DT})]]);}
  assert.equal(c.run.node,'crates','the marker leads from the gate to the crates');
}
/** Staged, on the mission clock alone: the crates, the loss and the search are sat out. */
function sitOutIo(c){
  place(c.region,c.pilot,'sol',{position:c.run.definitionSnapshot.nodes.io.objective.position});
  for(let i=0;i<600&&c.run.node!=='clear';i++)advanceMissionSystem(c.region,.5,missionDefinitions);
  assert.equal(c.run.node,'clear');
}
/** Then the pilot comes home through the gate. */
function home(c){
  sitOutIo(c);
  for(const ship of findMissionEntities(c.region,c.run,'io-cleaners'))ship.disabled=true;
  advanceMissionSystem(c.region,DT,missionDefinitions);
  assert.equal(c.run.node,c.region.missionGraph.flags['ch1.ruskHidden']?'home':'homeHunted');
  throughGate(c,'epsilon');
}
const view=c=>missionSystemView(c.region,c.pilot,missionDefinitions,{run:c.run,raw:true}).active;
// The late wingmate arrives 1.5 km to the left of the gate's axis, a little inside it.
function placeWing(c){const at=gatePoint(c.world.gate,-1500,50,-322);place(c.region,c.wing,'epsilon',{position:[at.x,at.y,at.z]});}
function approach(c){
  home(c);assert.equal(c.run.node,'home');
  assert.equal(view(c).objectiveType,'smuggle');assert.equal(missionNavigationObjective(view(c)).systemId,'epsilon','the station has a navigation marker');
  c.driver.step([[c.pilot,still]]);
  return findMissionEntities(c.region,c.run,'customs-cutter')[0];
}

test('Io: the pairs of crates the pilot scans decide what he has, the ship is lost either way, and each voice has its moment',()=>{
  for(const [pairs,scan] of [[0,undefined],[2,'stamp'],[3,'code']]){
    const c=start('hide'),flags=c.region.missionGraph.flags;
    throughGate(c,'sol');
    assert.ok(['wayfarer','epsilon'].every(id=>regionalState(c.region,c.pilot.id).routes.some(route=>route.destination===id)),'one jump out, one jump home');
    flyToCrates(c);
    assert.equal(view(c).sky,'io');
    const liner=findMissionEntities(c.region,c.run,'earthforce-one')[0],read=()=>c.run.definitionSnapshot.nodes.crates.objective.objectives.filter(item=>c.run.eventTimes?.['crates:'+item.group]!==undefined).length;
    let met=false,seconds=0,lossAt=null,lossGap=null,lastVoice=null,farewell=null,shown=null,done=0,searched=0;const heard=new Set(),panel=new Set(),after=new Set();
    for(let i=0;i<30*260&&!(c.run.node==='home'&&c.run.elapsed>12)&&!(scan==='stamp'&&c.run.node==='midnight');i++){
      if(c.run.node==='crates')done=read();
      if(c.run.node==='wreckage')searched=c.run.elapsed;
      if(c.run.node==='midnight'&&i%15===0){const row=view(c);(c.run.eventTimes?.['midnight:loss']===undefined?panel:after).add(row.objectives[0].line);assert.equal(row.area,undefined,'he is sent there, so he is not told to go back');}
      // With all the pairs he wants, he waits for Escort One's minute to run out; with none he does not follow the marker anywhere.
      const input=!pairs?still:c.run.node==='crates'?(done<pairs?towardMarker(c,80):still):['midnight','wreckage'].includes(c.run.node)?towardMarker(c):still;
      if(c.run.node==='clear'&&c.run.elapsed>5)for(const ship of findMissionEntities(c.region,c.run,'io-cleaners')){met=true;ship.hull=0;ship.destroyed=true;}// stopped as fast as anyone could
      c.driver.step([[c.pilot,input]]);seconds+=DT;c.pilot.hull=c.pilot.maxHull;
      if(lossAt===null&&(liner.destroyed||liner.hull<=0)){lossAt=seconds;lossGap=gapTo(c.pilot,liner);}
      shown??=missionBeatsFor(c.region,c.pilot).find(beat=>beat.camera==='impact')??null;
      for(const line of missionHailsFor(c.region,c.pilot))if(!heard.has(line.id)){heard.add(line.id);if(line.id.includes(':burst:'))lastVoice=seconds;if(/the way it happened/.test(line.text))farewell=seconds;}
    }
    assert.equal(flags['ch1.ioScan'],scan,pairs+' pairs scanned');
    if(scan==='stamp')continue;// the loss is the same scene: seen with nothing and with everything
    assert.ok(lossAt!==null,'Earthforce One is lost, whatever the pilot did');
    if(pairs)assert.ok(searched<30,'three pieces to fly past: '+searched.toFixed(0)+' s');
    if(pairs)assert.ok(lossGap<1200&&lossGap>150,'he was on his way to her, and close enough to see: '+Math.round(lossGap)+' m');
    assert.deepEqual([[...panel],[...after].at(-1)],[['Fly to Earthforce One'],'Stand by'],'the panel says what to do, and stops when she is lost');
    assert.ok(shown&&shown.focus.entityIds.includes(String(liner.id)),'the view turns to her');
    assert.equal([...heard].filter(id=>id.includes(':burst:')).length,6,'every pilot and Station Io are heard');
    // The box empties by the wall clock, which a test outruns: count mission seconds instead.
    assert.ok(farewell-lastVoice>hailVisibleMs/1000,'the farewell comes when the voices after the loss are off the screen');
    assert.ok(met,'somebody comes for the crates');
    const escorts=findMissionEntities(c.region,c.run,'io-escort');assert.equal(escorts.filter(ship=>!ship.missionRetiring).length,4,'her escort is still with her when Escort One says so');
  }
});

test('Io: the crates can be scanned in any order, and each pair counts its own seconds',()=>{
  const c=start('hide'),flags=c.region.missionGraph.flags,said=text=>(c.run.hailEvents??[]).some(line=>line.text.includes(text));
  place(c.region,c.pilot,'sol',{position:c.run.definitionSnapshot.nodes.io.objective.position});advanceMissionSystem(c.region,DT,missionDefinitions);
  const beside=(group,seconds)=>{const [crate]=findMissionEntities(c.region,c.run,group);place(c.region,c.pilot,'sol',{position:[crate.x+150,crate.y,crate.z]});c.pilot.speed=0;for(let i=0;i<seconds*10;i++)advanceMissionSystem(c.region,.1,missionDefinitions);};
  beside('io-crates-out',7);
  assert.equal(flags['ch1.ioScan'],'stamp','the pair farthest out, scanned first, gives the stamp');assert.ok(!said('Second pair'),'one pair is one pair');
  beside('io-crates-near',3);assert.ok(!said('Second pair'));beside('io-crates-near',4);assert.ok(said('Second pair'));assert.equal(flags['ch1.ioScan'],'stamp');
  beside('io-crates-far',7);assert.ok(said('Third pair'));assert.equal(flags['ch1.ioScan'],'code');assert.equal(c.run.node,'midnight','all three end the step');
});

test('the starter comes home from Io to a cutter that really pursues',()=>{
  const c=start('hide'),cutter=approach(c);assert.ok(cutter&&cutter.missionRole==='avoid');
  place(c.region,c.pilot,'epsilon',{position:[cutter.x+600,cutter.y,cutter.z]});
  for(let i=0;i<30*5;i++)c.driver.step([[c.pilot,still]]);
  assert.ok(cutter.missionPursuit?.active,'the scanner really pursues');
  // Its call to heave to is the only order: a second one told the pilot to keep clear in the same breath.
  const orders=(c.run.hailEvents??[]).filter(line=>line.speaker==='Earth customs cutter');
  assert.ok(orders.length&&orders.every(line=>/heave to|closing on our scan range/.test(line.text)),orders.map(line=>line.text).join(' | '));
});

test('turning Rusk in waives the scan; the unmarked ship at Io knows who has the record',()=>{
  const c=start('turnover');sitOutIo(c);
  for(let i=0;i<30*4;i++)c.driver.step([[c.pilot,still]]);
  assert.ok(missionHailsFor(c.region,c.pilot).some(line=>/courier from the statement/.test(line.text)));
  const ships=findMissionEntities(c.region,c.run,'io-cleaners');assert.equal(ships.length,2);assert.ok(ships.every(ship=>ship.missionHostile));
  // Running for the gate is an answer too: the lane home is still open, and reaching Babylon 5 ends the fight.
  assert.ok(regionalState(c.region,c.pilot.id).routes.some(route=>route.destination==='epsilon'));
  throughGate(c,'epsilon');for(let i=0;i<30;i++)c.driver.step([[c.pilot,still]]);
  assert.equal(c.run.node,'homeHunted');assert.equal(view(c).objectiveType,'deliver');
  const cutter=findMissionEntities(c.region,c.run,'customs-cutter')[0];
  place(c.region,c.pilot,'epsilon',{position:[cutter.x+150,cutter.y,cutter.z]});for(let i=0;i<30*12;i++)c.driver.step([[c.pilot,still]]);
  assert.ok(!cutter.missionPursuit?.active&&!c.pilot.account.missionCargo.detected,'the cleared courier is not scanned');
  assert.ok(c.run.hailReceipts.some(id=>id.endsWith(':customs-cleared')));
  place(c.region,c.pilot,'epsilon',{portId:'station'});advanceMissionSystem(c.region,DT,missionDefinitions);assert.equal(c.run.node,'bar');
});

test('losing the record at Io still ends the night',()=>{
  const c=start('turnover');home(c);delete c.pilot.account.missionCargo;advanceMissionSystem(c.region,DT,missionDefinitions);assert.equal(c.run.node,'seized');
  assert.ok(!view(c).voices.some(v=>v.speaker==='Tomas Rusk'),'Earthforce has him');
});

test('Ivanova reads the ship’s log, says what the scan is worth, and the pilot keeps the page',()=>{
  for(const [scan,said,entry] of [[undefined,/No scan/,/No scan completed/],['stamp',/same shift/,/Customs stamp/],['code',/tells me somebody had one/,/Earthforce code/]]){
    const c=start('turnover');home(c);
    c.region.missionGraph.flags['ch1.ioScan']=scan;
    place(c.region,c.pilot,'epsilon',{portId:'station'});advanceMissionSystem(c.region,DT,missionDefinitions);c.choose('command');advanceMissionSystem(c.region,DT,missionDefinitions);
    assert.equal(view(c).voices.length,2);assert.match(view(c).voices[0].text,said);assert.match(view(c).voices[1].text,/holding the man who stamped this/);
    const page=keptPagesOf(c.pilot.account).find(row=>row.id==='ch1-io-log');assert.ok(page);assert.match(page.entries.join('\n'),entry);
  }
});

test('the jump out of Tau Ceti says why the way home changed',()=>{
  for(const [choice,heard,other] of [['turnover','statement-read','rusk-sick-note'],['hide','rusk-sick-note','statement-read']]){
    const c=start(choice);place(c.region,c.pilot,'wayfarer',{position:[0,0,0]});for(let i=0;i<30;i++)c.driver.step([[c.pilot,{thrust:0,brake:true}]]);
    const ids=(c.run.hailEvents??[]).map(row=>row.speaker+' '+row.text).join('\n');
    assert.match(ids,choice==='turnover'?/Rusk’s statement went up the chain/:/My shift sheet says I went home sick/,heard);
    assert.doesNotMatch(ids,choice==='hide'?/Rusk’s statement went up the chain/:/My shift sheet says I went home sick/,other);
  }
});

test('Rusk reaches Ketra Voss only if he reaches the station, and Ivanova asks about him either way',()=>{
  // Personal rewards are staged on the member and paid when the mission settles.
  const downBelow=c=>JSON.stringify(c.run.members.find(m=>m.id===c.pilot.legalId).consequences??[]).includes('downBelow');
  const home=start('hide');approach(home);assert.ok(!downBelow(home),'not while he is still in the hold');
  place(home.region,home.pilot,'epsilon',{portId:'station'});advanceMissionSystem(home.region,DT,missionDefinitions);
  assert.equal(home.run.node,'bar');assert.ok(downBelow(home));
  const caught=start('hide');approach(caught);delete caught.pilot.account.missionCargo;advanceMissionSystem(caught.region,DT,missionDefinitions);
  assert.equal(caught.run.node,'seized');assert.ok(!downBelow(caught));
  // A lost record still tells the night: Garibaldi, the oath, and what became of the man in the hold.
  assert.deepEqual(view(caught).voices.map(v=>v.speaker),['Susan Ivanova, Babylon 5 C&C','ISN, open band','Tomas Rusk']);
  assert.match(view(home).voices.find(v=>/Rusk/.test(v.text)).text,/Down Below/,'he is seen leaving the ship');
  home.choose('command');assert.deepEqual(view(home).voices.map(v=>v.speaker),['Ivanova','Ivanova']);assert.match(view(home).voices[1].text,/went home sick/);
});

test('a late wingmate can join, while the cutter tracks and scans the actual record carrier',()=>{
  const c=start('hide',true),cutter=approach(c);
  for(let i=0;i<30*11;i++)c.driver.step([[c.pilot,still]]);// Rusk leaves the radio to the news first
  place(c.region,c.pilot,'epsilon',{position:[cutter.x+600,cutter.y,cutter.z]});placeWing(c);
  assert.ok(missionOrder(c.region,c.wing,{action:'helpAndTrack',runId:c.run.id,runRevision:c.run.revision},missionDefinitions));
  for(let i=0;i<30*70&&c.run.node==='home';i++)c.driver.step([[c.pilot,{thrust:0,brake:true}],[c.wing,{thrust:0,brake:true}]]);
  assert.equal(c.run.node,'seized','an idle carrier is actually scanned');
  assert.equal(c.run.cargo['rusk-record'].carrier,c.pilot.legalId);assert.equal(c.region.missionGraph.flags['ch1.ruskHidden'],true);
  assert.ok((c.run.hailEvents??[]).some(line=>/that’s a customs cutter/.test(line.text)),'Rusk radios the wing before seizure if he is aboard');
  assert.ok(cutter.missionPursuit?.started);assert.ok(c.run.members.some(m=>m.id===c.wing.legalId));
});

for(const coop of [false,true])test('a starter can fly a wide detour to the station'+(coop?' with a late wingmate':''),()=>{
  const c=start('hide',coop),cutter=approach(c),detourAt=landmarkPoint('epsilon','station',{across:4000,up:80,along:-1800}),detour={x:detourAt[0],y:detourAt[1],z:detourAt[2]},detourDepth=gateLocal(c.world.gate,detour).z+900,port=c.world.sites.find(s=>s.id==='station'),berth=interactionPoint(port);
  if(coop){placeWing(c);assert.ok(missionOrder(c.region,c.wing,{action:'helpAndTrack',runId:c.run.id,runRevision:c.run.revision},missionDefinitions));}
  let detoured=false,pursuit=false,closest=Infinity,ketra=false;
  for(let i=0;i<30*120&&c.run.node==='home';i++){
    const p=c.pilot;closest=Math.min(closest,Math.hypot(p.x-cutter.x,p.y-cutter.y,p.z-cutter.z));pursuit ||= !!cutter.missionPursuit?.active;
    if(!detoured&&gateLocal(c.world.gate,p).z<detourDepth)detoured=true;
    const goal=detoured?berth:detour,aim=steerToward(p,goal),inRange=withinSiteRange(p,port);
    const command={turn:aim.turn,look:aim.look,thrust:inRange?0:1,brake:inRange};
    if(inRange&&p.speed<35)command.interact=true;
    c.driver.step([[p,command]]);ketra||=(c.run.hailEvents??[]).some(line=>/Ketra Voss/.test(line.text));
  }
  assert.ok(ketra,'Rusk says who will take him in');
  assert.equal(c.run.node,'bar','wide route returns safely: '+JSON.stringify({detoured,pursuit,closest:Math.round(closest),node:c.run.node,position:[c.pilot.x,c.pilot.y,c.pilot.z],speed:c.pilot.speed}));
  assert.ok(detoured&&pursuit,'the pilot flew the detour and was pursued: '+JSON.stringify({detoured,pursuit,detourDepth:Math.round(detourDepth),end:Math.round(gateLocal(c.world.gate,c.pilot).z)}));assert.ok(c.pilot.docked);if(coop)assert.ok(c.run.members.some(m=>m.id===c.wing.legalId));
});

/** Sits out the crates, with nothing scanned; Escort One then sends him across. */
function acrossToHer(c){
  place(c.region,c.pilot,'sol',{position:c.run.definitionSnapshot.nodes.io.objective.position});
  for(let i=0;i<400&&['io','crates'].includes(c.run.node);i++)advanceMissionSystem(c.region,.5,missionDefinitions);
  assert.equal(c.run.node,'midnight');
}
const steps=(c,seconds,input=()=>still)=>{for(let i=0;i<seconds*30;i++)c.driver.step([[c.pilot,input()]]);};
const fired=(c,id)=>c.run.eventTimes?.[id]!==undefined;
const losesShip=c=>{c.pilot.shield=c.pilot.armor=0;c.pilot.hull=0;recoverFromNpcDefeat(c.region.get('sol'),c.pilot);};
/** The defeat screen, the button on it, and a new ship. */
function newShip(c){
  steps(c,6);assert.ok(confirmRecovery(c.region.get('sol'),c.pilot.id,c.pilot.account.shipGeneration));steps(c,1);
}
const destroyer=c=>c.region.get('sol').fleetWaves.find(wave=>wave.id==='patrol-sol-0')?.members.find(ship=>/Omega/.test(ship.name));

test('Io: bumping the Earthforce destroyer on the way draws a warning, not her guns',()=>{
  const c=start('hide');acrossToHer(c);
  steps(c,1);const omega=destroyer(c);assert.ok(omega,'the patrol’s Omega flies here');
  // He comes at her flank, is thrown off, and touches her again while still beside her.
  let bumps=0,last;const side=hullBound(shipBoxes(omega));
  for(let round=0;round<2;round++){
    for(let i=0;i<30*2.5;i++){Object.assign(c.pilot,{x:omega.x,y:omega.y+side*1.1,z:omega.z,vx:0,vy:0,vz:0,speed:0});c.driver.step([[c.pilot,still]]);}
    Object.assign(c.pilot,{yaw:0,pitch:-Math.PI/2,roll:0,vx:0,vy:-90,vz:0,speed:90});
    for(let i=0;i<30*6&&bumps<=round;i++){c.driver.step([[c.pilot,{thrust:1}]]);if(c.pilot.lastCollision?.name===omega.name&&c.pilot.lastCollision.damage>0&&c.pilot.lastCollision.tick!==last){last=c.pilot.lastCollision.tick;bumps++;}}
  }
  assert.ok(bumps>=2,'he bumped her twice: '+bumps);
  assert.notEqual(omega.aggressor,c.pilot.id);assert.ok(c.pilot.hull>0);
});

test('Io: a pilot who dies before the loss still sees it, unharmed, hears the voices, and has the record',()=>{
  const c=start('hide');acrossToHer(c);steps(c,1);losesShip(c);
  const liner=findMissionEntities(c.region,c.run,'earthforce-one')[0];
  steps(c,30);assert.ok(!c.pilot.account.lawNotice);newShip(c);assert.match(c.pilot.account.lawNotice??'',/with your mission cargo/);steps(c,30);assert.ok(c.pilot.docked);
  assert.equal(c.run.node,'midnight');assert.ok(!fired(c,'midnight:loss')&&liner.hull>0,'she waits for him');
  place(c.region,c.pilot,'sol',{position:c.run.definitionSnapshot.nodes.io.objective.position});
  let hurt=0,shot=false;
  for(let i=0;i<30*40&&c.run.node==='midnight';i++){
    c.driver.step([[c.pilot,still]]);
    if(missionBeatsFor(c.region,c.pilot).some(beat=>beat.camera==='impact')&&c.run.elapsed-c.run.eventTimes['midnight:loss']<7){
      shot=true;const before=c.pilot.hull+c.pilot.armor+c.pilot.shield;
      applyHit(c.pilot,{damage:500,damageType:'particle',fullRange:900,range:1000,endDamage:1},10,null,{world:c.region.get('sol'),attackerId:'patrol'});
      hurt+=before-(c.pilot.hull+c.pilot.armor+c.pilot.shield);
    }
  }
  assert.ok(shot&&hurt===0,'nothing touches him during the shot');
  assert.equal(c.run.node,'wreckage');assert.ok((c.run.hailEvents??[]).some(line=>/came from inside her/.test(line.text)));
  assert.ok(!c.run.cargo['rusk-record'].lost);
  for(let i=0;i<600&&c.run.node!=='clear';i++)advanceMissionSystem(c.region,.5,missionDefinitions);
  for(const ship of findMissionEntities(c.region,c.run,'io-cleaners'))ship.disabled=true;
  steps(c,1);assert.equal(c.run.node,'home','the record is still aboard');throughGate(c,'epsilon');steps(c,1);assert.equal(c.run.node,'home');
});

test('Io: a pilot who dies between the loss and the voices hears them when he flies again; one who leaves strands nothing',()=>{
  const c=start('hide');acrossToHer(c);
  for(let i=0;i<30*40&&!fired(c,'midnight:loss');i++)c.driver.step([[c.pilot,still]]);
  losesShip(c);steps(c,20);newShip(c);assert.ok(!fired(c,'midnight:voices'));
  place(c.region,c.pilot,'sol',{position:c.run.definitionSnapshot.nodes.io.objective.position});steps(c,3);assert.ok(fired(c,'midnight:voices'));
  const gone=start('hide');acrossToHer(gone);place(gone.region,gone.pilot,'wayfarer',{portId:'wayfarer-port'});
  for(let i=0;i<200&&gone.run.node==='midnight';i++)advanceMissionSystem(gone.region,.5,missionDefinitions);
  assert.notEqual(gone.run.node,'midnight');
});

test('the last fight: the order and the gate say Babylon 5, a lost ship loses the record at once, and trying again gives it back',()=>{
  const c=start('hide');sitOutIo(c);steps(c,1);
  assert.ok(view(c).objectives.some(row=>row.line==='Jump to Babylon 5'&&row.place==='Babylon 5'));assert.equal(view(c).jumpTo,'epsilon');
  losesShip(c);steps(c,1);
  assert.equal(c.run.node,'seized');const lost=view(c);
  assert.equal(sceneSpeaker(lost).name,'Susan Ivanova');
  assert.ok(c.run.history.some(row=>/customs record was lost with your ship/.test(JSON.stringify(row))),'and says why');
  assert.ok(lost.actions.some(action=>action.id==='retry'));
  assert.ok(missionOrder(c.region,c.pilot,{action:'retryStep',runId:c.run.id,runRevision:c.run.revision},missionDefinitions),c.region.missionGraph.notice);
  newShip(c);assert.equal(c.run.node,'clear');assert.ok(!c.run.cargo['rusk-record'].lost);
  throughGate(c,'epsilon');steps(c,1);assert.equal(c.run.node,'home');
});

test('a record that customs scanned can be tried again',()=>{
  const c=start('hide');approach(c);c.pilot.account.missionCargo.detected=true;advanceMissionSystem(c.region,DT,missionDefinitions);assert.equal(c.run.node,'seized');
  assert.ok(missionOrder(c.region,c.pilot,{action:'retryStep',runId:c.run.id,runRevision:c.run.revision},missionDefinitions),c.region.missionGraph.notice);
  steps(c,1);assert.equal(c.run.node,'home');
});
