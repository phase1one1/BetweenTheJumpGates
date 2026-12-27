// Sleeping in Light (content/missions/last-light.mjs), the flight that stands apart, and the campaign-complete record.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {rowPlaces} from '../../content/missions/last-light.mjs';
import {createRegion,regionalState,tickRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-entities.mjs';
import {apartLibrary,prepareApartFlight,settleApartFlight} from './apart-flight.mjs';
import {replayLibrary,addReplayFollower} from './campaign-replay.mjs';
import {buildCampaignRecord,campaignFinished,campaignRecordFor,finaleOf} from './campaign-record.mjs';
import {canonSpeakersIn,canonSpeakerAvailable} from './canon-speakers.mjs';
import {noteCareer} from './pilot-career.mjs';
import {stationEffectView,MAX_LIT_SHIPS} from './station-breakup.mjs';
import {chargeSchedule,chargesProblem,SILENCE} from './station-charges.mjs';
import {nodeMusicView} from './node-presentation.mjs';
import {missionBeatsFor} from './mission-beats.mjs';
import {readSeconds} from './hail-turns.mjs';
import {privateFlightWords} from '../../apps/client/private-flight-words.mjs';

const ID='sleeping-in-light',definition=missionDefinitions.find(row=>row.id===ID);
const everyFriend={'ch1.ionaFate':'free','ch1.ruskHidden':true,'ch2.clinicOpen':true,'ch4.colony':'warned','ch5.convoy':'clean'};
function live({flags={},resolved=['ch5-fall']}={}){
  const region=createRegion(),world=region.get('epsilon');addPilot(world,'live','Captain');
  const pilot=world.pilots.get('live');Object.assign(pilot,{legalId:'pilot-key',docked:true,portId:'station'});
  const state=initializeMissionSystem(region,missionDefinitions);
  Object.assign(state,{year:2262,flags:{...flags},resolved:[...resolved],completed:[...resolved]});
  return {region,pilot,state};
}
const choose=(replay,choiceId)=>missionOrder(replay.region,replay.pilot,{action:'choose',runId:current(replay).id,runRevision:current(replay).revision,choiceId},missionDefinitions);
const current=replay=>replay.region.missionGraph.runs.at(-1);
const run=(replay,seconds,until=()=>false)=>{for(let t=0;t<seconds&&!until();t+=.25)advanceMissionSystem(replay.region,.25,missionDefinitions);};
function undock(replay,position){Object.assign(replay.pilot,{docked:false,portId:null,x:position[0],y:position[1],z:position[2],vx:0,vy:0,vz:0,speed:0});}
function flyToRow(c){
  const replay=prepareApartFlight(c.region,c.pilot,ID,missionDefinitions);assert.ok(replay.ok,replay.reason);
  assert.ok(choose(replay,'come'));assert.ok(choose(replay,'there'));assert.equal(current(replay).node,'row');
  undock(replay,rowPlaces.own);run(replay,150,()=>current(replay).node==='shuttle');assert.equal(current(replay).node,'shuttle');
  return replay;
}

test('the friends in the line speak one after the other, each when the one before has been read, and nobody is cut',()=>{
  const c=live({flags:everyFriend}),replay=prepareApartFlight(c.region,c.pilot,ID,missionDefinitions),heard=[];
  choose(replay,'come');choose(replay,'there');undock(replay,rowPlaces.own);
  for(let t=0;t<150&&current(replay).node!=='shuttle';t+=.25){
    run(replay,.25);
    for(const {id,text} of current(replay).hailEvents??[])if(!heard.some(line=>line.id===id))heard.push({id,text,at:t});
    if(t===1)Object.assign(replay.pilot,{x:replay.pilot.x+1500});// drifting on loses nobody
  }
  assert.equal(current(replay).node,'shuttle');assert.deepEqual(heard.map(line=>line.id).filter(id=>/survey/.test(id)),[],'the survey boat says nothing');assert.equal(heard.length,5);
  for(const [i,line] of heard.entries())if(i)assert.ok(line.at-heard[i-1].at>=readSeconds(heard[i-1].text)-.26,line.id+' came over '+heard[i-1].id);
  assert.ok(150>heard.at(-1).at+readSeconds(heard.at(-1).text));
});

test('Kel’Rosh comes when he and his people were saved, by a warning or by Sheridan’s list, and says which',()=>{
  for(const [colony,line] of [['warned',/You warned us/],['relayed',/You warned us/],['drill',/You warned us/],['listed',/found a bunk/],['silent',null],['jammed',null],['paying',null]]){
    const c=live({flags:{...everyFriend,'ch4.colony':colony}}),replay=prepareApartFlight(c.region,c.pilot,ID,missionDefinitions),lines=new Set();
    choose(replay,'come');choose(replay,'there');undock(replay,rowPlaces.own);
    run(replay,150,()=>{for(const hail of current(replay).hailEvents??[])if(hail.speaker==='Kel’Rosh')lines.add(hail.text);return current(replay).node==='shuttle';});
    assert.equal(findMissionEntities(replay.region,current(replay),'mine').length,line?1:0,colony);
    assert.equal(lines.size,line?1:0,colony);if(line)assert.match([...lines][0],line,colony);
  }
});

test('it is offered only once the campaign is over, from the Journal and never in a venue',()=>{
  const before=live({resolved:[]});
  assert.deepEqual(apartLibrary(before.region,before.pilot,missionDefinitions),[]);
  assert.equal(prepareApartFlight(before.region,before.pilot,ID,missionDefinitions).ok,false);
  const c=live();
  assert.deepEqual(apartLibrary(c.region,c.pilot,missionDefinitions).map(row=>[row.missionId,row.year,row.flown]),[[ID,2281,0]]);
    assert.ok(!missionSystemView(c.region,c.pilot,missionDefinitions).offers.some(row=>row.id===ID));
  assert.equal(missionOrder(c.region,c.pilot,{action:'accept',missionId:ID,offerRevision:c.state.worldRevision},missionDefinitions),false);
  assert.ok(!replayLibrary(c.region,c.pilot,missionDefinitions).some(row=>row.missionId===ID));
});

test('the campaign record tells what came after: marked as seen for a pilot who flew it, and read from this pilot’s own answers',()=>{
  const later=(flags,pull,flown)=>{const c=live({flags});c.pilot.account.pull=pull;if(flown)c.pilot.account.apartFlights={[ID]:1};return campaignRecordFor(c.region,c.pilot,missionDefinitions).later;};
  const said=(record,title)=>record.pages.find(page=>page.title===title).voices.map(voice=>voice.text).join(' ');
  const who=later({'ch5.forward':'who','ch4.coriana':'stood'},{order:30,ambition:2},true);
  assert.deepEqual([who.year,who.flown,who.pages.map(page=>page.title)],[2281,true,['Coriana VI','Babylon 5','Your log']]);
  assert.match(said(who,'Coriana VI'),/somebody else’s orders/);assert.match(said(who,'Babylon 5'),/White Star/);assert.match(said(who,'Your log'),/who you are/);
  const want=later({'ch5.forward':'want'},{order:2,ambition:30});
  assert.equal(want.flown,false,'not flown: the screen asks before it tells');
  assert.equal(said(want,'Coriana VI'),'');assert.match(said(want,'Babylon 5'),/own hull/);assert.match(said(want,'Your log'),/what you want/);
  assert.match(said(later({'ch5.forward':'who'},{order:0,ambition:0}),'Your log'),/both questions/);
  assert.ok(!Object.keys(missionDefinitions.find(row=>row.id==='ch5-fall').nodes).some(id=>/2281/.test(missionDefinitions.find(row=>row.id==='ch5-fall').nodes[id].text)),'5.6 itself stays in 2262');
});

test('the whole flight plays to its end and leaves the live campaign alone',()=>{
  const c=live({flags:everyFriend}),before=JSON.stringify(c.state),credits=c.pilot.account.credits,replay=flyToRow(c);
  const place=()=>missionSystemView(replay.region,replay.pilot,missionDefinitions).active.area;assert.ok(place().inside>0);assert.equal(place().label,'Your place in the line');
  Object.assign(replay.pilot,{x:replay.pilot.x+2500});assert.ok(place().inside<-2000,'the panel says so');// drifting off never holds the scene up
  run(replay,60,()=>current(replay).node==='lamp');assert.equal(current(replay).node,'lamp');
  run(replay,20);assert.equal(current(replay).node,'lamp','the lights wait for the pilot');
  assert.ok(choose(replay,'lights'));assert.equal(current(replay).node,'answer');
  assert.ok([...replay.region.get('epsilon').traffic.values()].every(ship=>ship.missionGroup),'only the mission’s own ships are there');
  const view2281=missionSystemView(replay.region,replay.pilot,missionDefinitions);assert.equal(view2281.shownYear,2281);
  assert.equal(privateFlightWords({missionSystem:view2281}).leave,'Leave flight','it is flown for the first time, not replayed');
  assert.equal(privateFlightWords({missionSystem:missionSystemView(c.region,c.pilot,missionDefinitions)}).leave,'Leave replay');
  const world=replay.region.get('epsilon'),view=()=>stationEffectView(replay.region,world,replay.pilot);
  assert.deepEqual(view().runningLights.map(row=>row.id),[replay.pilot.id],'the pilot lights up first');
  run(replay,13);assert.equal(view().runningLights.length,12,'then all eleven ships of the line');
  run(replay,10,()=>current(replay).node==='dark');
  assert.equal(view().stationBreakups[0].levels,8);
  run(replay,80,()=>current(replay).stage!=='active');assert.equal(current(replay).stage,'success');
  assert.equal(JSON.stringify(c.state),before);assert.equal(c.state.year,2262);
  let saves=0;const settled=settleApartFlight(c.pilot,replay,()=>saves++);
  assert.equal(settled.applied,true);assert.ok(settled.epilogue);assert.equal(settled.canApply,false);
  settleApartFlight(c.pilot,replay,()=>saves++);
  assert.equal(saves,1);assert.equal(c.pilot.account.apartFlights[ID],1);assert.equal(c.pilot.account.credits,credits);
});

test('the row is the pilot’s own campaign: a missing friend leaves the place empty',()=>{
  const here=(flags,group)=>{const replay=flyToRow(live({flags}));return findMissionEntities(replay.region,current(replay),group).length;};
  for(const [group,flag,gone] of [['ash','ch1.ionaFate','registered'],['tug','ch1.ruskHidden',false],['clinic','ch2.clinicOpen',false],['mine','ch4.colony','silent'],['grain','ch5.convoy','lost']]){
    assert.equal(here(everyFriend,group),1,group);assert.equal(here({...everyFriend,[flag]:gone},group),0,group+' gone');
  }
  for(const group of ['survey','ranger','earth','narn','drazi','centauri'])assert.equal(here({},group),1,'an old save still has company');
});

test('every canon speaker is registered for the year of the flight',()=>{
  const said=[definition.contact.name,...Object.values(definition.nodes).flatMap(node=>[...(node.hails??[]),...(node.events??[]).map(event=>event.hail)]).filter(Boolean).map(hail=>hail.speaker)];
  const canon=new Set(said.flatMap(name=>canonSpeakersIn(name)).map(entry=>entry.id));
  assert.deepEqual([...canon].sort(),['delenn','ivanova','zack_allan']);
  for(const id of canon){assert.ok(canonSpeakerAvailable(id,2281,2281),id);assert.equal(canonSpeakerAvailable(id,2270,2270),false);}
  assert.equal(canonSpeakerAvailable('ivanova',2262,2262),false,'a later year does not widen the campaign years');
});

test('a friend can follow, and settles for themself',()=>{
  const c=live(),world=c.region.get('epsilon');addPilot(world,'two','Friend');
  const friend=world.pilots.get('two');Object.assign(friend,{legalId:'friend-key',docked:true,portId:'station'});
  const replay=prepareApartFlight(c.region,c.pilot,ID,missionDefinitions);
  const joined=addReplayFollower(replay,friend,missionDefinitions,{sessionId:'two'});assert.ok(joined.ok,joined.reason);
  advanceMissionSystem(replay.region,.1,missionDefinitions);
  if(!current(replay).members.some(row=>row.id==='friend-key'))current(replay).members.push({id:'friend-key'});
  current(replay).stage='success';
  assert.equal(settleApartFlight(friend,replay).applied,true);assert.equal(settleApartFlight(c.pilot,replay).applied,true);
  assert.equal(friend.account.apartFlights[ID],1);
});

test('lit ships are bounded and only the run’s members see the effects',()=>{
  const replay=flyToRow(live({flags:everyFriend})),world=replay.region.get('epsilon'),active=current(replay);
  active.runningLights=[{id:'x',systemId:'epsilon',at:-9999,node:active.node,groups:['survey'],spacing:.1}];
  assert.ok(stationEffectView(replay.region,world,replay.pilot).runningLights.length<=MAX_LIT_SHIPS);
  assert.equal(stationEffectView(replay.region,world,{id:'stranger'}),null);
  assert.ok(regionalState(replay.region,replay.pilot.id).runningLights?.length>=1);
});

test('the record is built from the save, and leaves out what the save never counted',()=>{
  const c=live(),fork=missionDefinitions.find(row=>row.id==='ch1-mind-war');
  assert.equal(finaleOf(missionDefinitions).id,'ch5-fall');assert.equal(finaleOf([...missionDefinitions].reverse()).id,'ch5-fall','whatever order the files are in');
  for(const row of missionDefinitions)if(row.chapter===5&&!row.retired)assert.equal(campaignFinished({resolved:[row.id]},missionDefinitions),row.id==='ch5-fall',row.id);
  assert.equal(buildCampaignRecord({state:{...c.state,resolved:[],completed:[]},pilot:c.pilot,definitions:missionDefinitions}),null);
  const node=Object.keys(fork.nodes).find(id=>fork.nodes[id].choices?.some(row=>row.pull==='order')),choice=fork.nodes[node].choices.find(row=>row.pull==='order');
  c.state.runs.push({id:'old',definitionId:fork.id,definitionSnapshot:structuredClone(fork),stage:'success',members:[{id:'pilot-key'}],history:[{node},{choice:choice.id}]});
  c.state.flags['ch3.lastLightLost']=true;
  let saves=0;const record=campaignRecordFor(c.region,c.pilot,missionDefinitions,()=>saves++);
  assert.deepEqual(record.years.map(row=>row.year),[2258,2259,2260,2261,2262]);
  assert.equal(record.years[0].choice,choice.label);assert.equal(record.years[1].choice,null);
  assert.equal(record.answer.side,'order');assert.equal(record.missing.length,1);
  assert.ok(record.numbers.ship);for(const field of ['hours','carried','escorted','lost'])assert.ok(!(field in record.numbers),field);
  campaignRecordFor(c.region,c.pilot,missionDefinitions,()=>saves++);
  assert.equal(saves,1,'the title is kept once');assert.equal(c.pilot.account.honours.title,record.title);
  assert.ok(!('marking' in c.pilot.account.honours));
  c.pilot.account.honours.marking='lamp';// a save from the first build of the record still loads and keeps its title
  campaignRecordFor(c.region,c.pilot,missionDefinitions,()=>saves++);assert.equal(saves,1);
  noteCareer(c.pilot.account,'seconds',7200);noteCareer(c.pilot.account,'lost',NaN);
  assert.equal(campaignRecordFor(c.region,c.pilot,missionDefinitions).numbers.hours,2);
  assert.ok(!('lost' in c.pilot.account.career));
});

test('hours count in the live world and never in a private copy',()=>{
  const c=live();Object.assign(c.pilot,{docked:false,portId:null,x:0,y:0,z:-600});
  for(let i=0;i<30;i++)tickRegion(c.region,1/30);
  assert.ok(c.pilot.account.career.seconds>.9);assert.equal(c.pilot.account.career.since,2262,'an older save counts from the year it was opened');
  assert.equal(campaignRecordFor(c.region,c.pilot,missionDefinitions).numbers.since,2262);
  c.region.trainingReplay=true;const held=c.pilot.account.career.seconds;
  for(let i=0;i<30;i++)tickRegion(c.region,1/30);
  assert.equal(c.pilot.account.career.seconds,held);
});

test('the charges run round each cut and along the hull in order, then one heavy one after a silence',()=>{
  const effect=definition.nodes.dark.enter.find(row=>row.type==='stationBreakup'),wire={...effect,dark:effect.darkSeconds,seconds:effect.breakSeconds};
  const {first,last,charges,parts}=chargeSchedule(wire);
  assert.equal(charges.length,(wire.levels-1)*wire.charges.perSeam+(wire.levels-2)*2+1);
  assert.ok(charges.every((row,i)=>!i||row.at>charges[i-1].at),'one after another');
  assert.equal(charges[0].at,first);assert.ok(first>wire.dark,'nothing before the last window is out');
  assert.equal(charges.at(-1).kind,'last');assert.equal(charges.at(-1).at,last);assert.ok(last-charges.at(-2).at>=SILENCE,'a beat of silence');
  for(let seam=2;seam<wire.levels-1;seam++)assert.ok(parts[seam]-parts[seam-1]<parts[seam-1]-parts[seam-2],'each cut is quicker than the one before');
  for(const [i,at] of parts.entries())assert.ok(charges.filter(row=>row.kind==='ring'&&row.seam===i).every(row=>row.at<at),'a section parts only after its ring');
  for(const at of parts)assert.ok(parts.filter(other=>other>=at&&other<at+1).length<=3,'never more than three large flashes in a second');
  assert.ok(chargesProblem({perSeam:40},{levels:8,breakSeconds:26}));assert.ok(chargesProblem({perSeam:8,still:2},{levels:8,breakSeconds:3}));
});

test('from the lamp press on the view is quiet, two members read the same clock, and the ships turn for home after the last piece',()=>{
  const c=live({flags:everyFriend}),replay=flyToRow(c),world=replay.region.get('epsilon');
  run(replay,60,()=>current(replay).node==='lamp');
  assert.ok(!missionBeatsFor(replay.region,replay.pilot,0).some(row=>row.hold));
  assert.ok(choose(replay,'lights'));run(replay,1);
  const held=missionBeatsFor(replay.region,replay.pilot,0).find(row=>row.hold);assert.equal(held.camera,'watch');assert.deepEqual([held.focus.x,held.focus.y,held.focus.z],definition.nodes.answer.quiet.position);
  assert.equal(nodeMusicView(current(replay),definition.nodes.answer).cue,'signal');
  run(replay,30,()=>current(replay).node==='dark');run(replay,10);
  assert.ok(missionBeatsFor(replay.region,replay.pilot,0).some(row=>row.hold));
  const second={...replay.pilot,id:'second',legalId:'second-key'};current(replay).members.push({id:'second-key'});
  const [mine,theirs]=[replay.pilot,second].map(pilot=>stationEffectView(replay.region,world,pilot).stationBreakups[0]);
  assert.deepEqual(theirs,mine,'both see the same row at the same age');
  const music=nodeMusicView(current(replay),definition.nodes.dark),{last}=chargeSchedule(mine);
  assert.ok(Math.abs((mine.age-music.age)+(music.peak-last))<.26,'the peak of the music falls on the last charge');
  const homes=definition.nodes.dark.events.flatMap(event=>event.effects??[]).filter(row=>row.type==='maneuver').map(row=>String(row.destination));
  const ships=()=>[...world.traffic.values()].filter(ship=>ship.missionPost&&homes.includes(String(ship.missionPost))).length;
  run(replay,last-mine.age);assert.equal(ships(),0,'nobody leaves while it breaks');
  run(replay,27);assert.ok(ships()>=homes.length,'then they go');
});
