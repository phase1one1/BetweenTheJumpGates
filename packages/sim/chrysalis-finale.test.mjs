// The last hour at Io and the way home, flown from the gates; the legs before them use real entry points but are not flown here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {addPilot,interactionPoint,withinSiteRange} from './flight.mjs';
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
/** Flies the marker from the Io gate to the crates. */
function flyToCrates(c){
  throughGate(c,'sol');
  for(let i=0;i<30*120&&c.run.node==='io';i++){const [x,y,z]=view(c).position;c.driver.step([[c.pilot,c.bot.step(c.pilot,{goal:{x,y,z},dt:DT})]]);}
  assert.equal(c.run.node,'crates','the marker leads from the gate to the crates');
}
/** Staged, on the mission clock alone: the crates and the loss are sat out and the unmarked ship counts as driven off. */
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

test('Io: holding the scan decides what the pilot has, the ship is lost either way, and each voice has its moment',()=>{
  for(const [hold,scan] of [[0,undefined],[18,'stamp'],[60,'code']]){
    const c=start('hide'),flags=c.region.missionGraph.flags;
    throughGate(c,'sol');
    assert.ok(['wayfarer','epsilon'].every(id=>regionalState(c.region,c.pilot.id).routes.some(route=>route.destination===id)),'one jump out, one jump home');
    flyToCrates(c);
    assert.equal(view(c).sky,'io');
    const crates=()=>findMissionEntities(c.region,c.run,'io-crates').filter(ship=>ship.hull>0),liner=findMissionEntities(c.region,c.run,'earthforce-one')[0];
    let met=false,held=0,seconds=0,lossAt=null,lastVoice=null,farewell=null,shown=null;const heard=new Set();
    // Any crate will do, not only the one the marker names.
    const near=scan==='stamp'?crates().at(-1):crates()[0];
    for(let i=0;i<30*200&&!(c.run.node==='home'&&c.run.elapsed>8)&&!(scan==='stamp'&&c.run.node==='midnight');i++){
      const gap=Math.hypot(near.x-c.pilot.x,near.y-c.pilot.y,near.z-c.pilot.z),scanning=c.run.node==='crates'&&held<hold;
      // Scan: close in and stop. Otherwise turn back for the gate, as Escort One asks.
      const goal=scanning?gap>330&&near:c.run.node==='crates'&&gap<900&&c.region.get('sol').gate,input=goal?{...c.bot.step(c.pilot,{goal,dt:DT}),fire:false}:still;
      if(c.run.node==='clear'&&c.run.elapsed>5)for(const ship of findMissionEntities(c.region,c.run,'io-cleaners')){met=true;ship.hull=0;ship.destroyed=true;}// stopped as fast as anyone could
      c.driver.step([[c.pilot,input]]);seconds+=DT;c.pilot.hull=c.pilot.maxHull;
      if(scanning&&gap<=450)held+=DT;
      if(lossAt===null&&(liner.destroyed||liner.hull<=0))lossAt=seconds;
      shown??=missionBeatsFor(c.region,c.pilot).find(beat=>beat.camera==='impact')??null;
      for(const line of missionHailsFor(c.region,c.pilot))if(!heard.has(line.id)){heard.add(line.id);if(line.id.includes(':burst:'))lastVoice=seconds;if(/the way it happened/.test(line.text))farewell=seconds;}
    }
    assert.equal(flags['ch1.ioScan'],scan,'held '+hold+' s');
    if(scan==='stamp')continue;// the loss is the same scene: seen with nothing and with everything
    assert.ok(lossAt!==null,'Earthforce One is lost, whatever the pilot did');
    assert.ok(shown&&shown.focus.entityIds.includes(String(liner.id)),'the view turns to her');
    assert.equal([...heard].filter(id=>id.includes(':burst:')).length,6,'every pilot and Station Io are heard');
    // The box empties by the wall clock, which a test outruns: count mission seconds instead.
    assert.ok(farewell-lastVoice>hailVisibleMs/1000,'the farewell comes when the voices after the loss are off the screen');
    assert.ok(met,'somebody comes for the crates');
    const escorts=findMissionEntities(c.region,c.run,'io-escort');assert.equal(escorts.filter(ship=>!ship.missionRetiring).length,4,'her escort is still with her when Escort One says so');
  }
});

test('the starter comes home from Io to a cutter that really pursues',()=>{
  const c=start('hide'),cutter=approach(c);assert.ok(cutter&&cutter.missionRole==='avoid');
  place(c.region,c.pilot,'epsilon',{position:[cutter.x+600,cutter.y,cutter.z]});
  for(let i=0;i<30*5;i++)c.driver.step([[c.pilot,still]]);
  assert.ok(cutter.missionPursuit?.active,'the scanner really pursues');
  assert.ok(c.run.hailReceipts.some(id=>id.endsWith(':customs-order')));
});

test('turning Rusk in waives the scan; the unmarked ship at Io knows who has the record',()=>{
  const c=start('turnover');sitOutIo(c);
  for(let i=0;i<30*4;i++)c.driver.step([[c.pilot,still]]);
  assert.ok(missionHailsFor(c.region,c.pilot).some(line=>/courier from the statement/.test(line.text)));
  const ships=findMissionEntities(c.region,c.run,'io-cleaners');assert.equal(ships.length,1);assert.ok(ships.every(ship=>ship.missionHostile));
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
