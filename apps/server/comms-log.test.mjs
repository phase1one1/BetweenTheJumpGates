// Comms log and node voices through the real mission engine: hails, parley lines and voices are logged per pilot (last 40),
// the log is sent to its owner only and only when it changes, voices reach the viewer's mission view, and a mission without
// voices projects exactly as before.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {attachMissionEngine} from './mission-engine.mjs';
import {attachFlightComms} from './flight-comms.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {missionDefinitions as authored} from '../../content/missions/index.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {applyAccessChanges} from '../../packages/sim/consequences.mjs';
import {commsLogLimit} from '../../packages/sim/comms-log.mjs';

// side-elder (chapter 2 side story; the Blue List and pier arcs this used were deleted in P5 chapters 1 and 3): its custom-carry leg has a presence hail in Epsilon in 2259.
function setup(id='side-elder',year=2259){
  const target=authored.find(item=>item.id===id),region=createRegion(),world=region.get(target.contact.systemId);attachMissionRewardAdapter(region);region.missionOnline=new Set();
  const make=n=>{const pid='pilot-'+n;addPilot(world,pid,'Pilot '+n);const p=world.pilots.get(pid);p.legalId='seat-'+n;Object.assign(p,{docked:true,portId:target.contact.portId,x:0,y:0,z:0,speed:0});p.account.credits=2000;if(target.requirements.access)applyAccessChanges(p.account,[{kind:'access',...target.requirements.access,grant:true}]);region.missionOnline.add(p.legalId);return p;};
  const pilot=make(0),other=make(1),room={region,onMessage(){}};
  const engine=attachMissionEngine(room,authored);
  const state=region.missionGraph;state.year=year;state.resolved=authored.filter(row=>row.id!==id).map(row=>row.id);state.completed=[];
  const project=(who=pilot,systemId=target.contact.systemId)=>{const snapshot={systemId};engine.project(who,snapshot);return snapshot;};
  const accept=()=>{assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:state.worldRevision},authored),state.notice);return state.runs.at(-1);};
  return {region,world,pilot,other,engine,project,state,room,accept,target};
}

test('the comms log is sent on the first packet, withheld while unchanged, re-sent when an entry arrives and after admit, and to its owner only',()=>{
  const {pilot,other,engine,project,room}=setup();
  const first=project();assert.deepEqual(first.commsLog,{seq:0,entries:[]});
  assert.equal(Object.hasOwn(project(),'commsLog'),false,'unchanged: no packet');
  room.commsLog.record('seat-0',{id:'t1',systemId:'epsilon',speaker:'Patrol',text:'Stand by.',kind:'hail'});
  const next=project();assert.equal(next.commsLog.entries.length,1);assert.equal(next.commsLog.seq,1);
  assert.equal(Object.hasOwn(project(),'commsLog'),false);
  assert.deepEqual(project(other).commsLog,{seq:0,entries:[]},'another pilot has its own empty log');
  assert.ok(!JSON.stringify(project(other)).includes('Stand by'),'nothing of this pilot log reaches another packet');
  engine.admit(pilot);assert.equal(project().commsLog.entries.length,1,'a reconnect clears the cache so the next packet carries the log again');
});

test('the log keeps 40 entries however many arrive',()=>{
  const {room,project}=setup();
  for(let i=0;i<55;i++)room.commsLog.record('seat-0',{id:'x'+i,systemId:'epsilon',speaker:'Patrol',text:'Line '+i});
  const view=project().commsLog;assert.equal(view.entries.length,commsLogLimit);assert.equal(view.entries.at(-1).text,'Line 54');assert.equal(view.seq,55);
});

test('campaign dispatches reach returning pilots without recurring when older entries roll out',()=>{
  const {other,engine,project,state,room}=setup();
  const dispatch=(id,text)=>({id,systemId:'narn',speaker:'Homeworld Relief Anchorage',headline:id,text});
  state.campaignDispatches=[dispatch('occupation','Centauri patrols now monitor the approach.')];
  assert.equal(project().commsLog.entries[0].text,state.campaignDispatches[0].text);
  assert.equal(Object.hasOwn(project(),'commsLog'),false);

  state.campaignDispatches.push(dispatch('handover','Narn crews are back on gate duty.'));
  const updates=project(other).commsLog.entries;
  assert.deepEqual(updates.map(({id,systemId,kind})=>[id,systemId,kind]),[
    ['dispatch:occupation','narn','dispatch'],['dispatch:handover','narn','dispatch'],
  ]);
  for(let i=0;i<commsLogLimit;i++)room.commsLog.record(other.legalId,{speaker:'Patrol',text:'Notice '+i});
  engine.admit(other);
  assert.ok(project(other).commsLog.entries.every(entry=>entry.kind!=='dispatch'));
  assert.equal(Object.hasOwn(project(other),'commsLog'),false);
});

test('a flight hail reaches the log once, stays 20 s, and is still there after docking; an old mission has no voices',()=>{
  const {pilot,region,world,project,state,accept,room}=setup('side-elder',2259);
  const run=accept();
  run.node='home'; // the custom-carry leg is two jumps away; this test is about the hail that leg fires, so start there
  assert.equal(run.node,'home');
  for(const w of region.values())w.pilots.delete(pilot.id);
  region.get('epsilon').pilots.set(pilot.id,pilot);Object.assign(pilot,{x:400,y:0,z:400,docked:false,portId:null,speed:0});
  advanceMissionSystem(region,.05,authored);
  const event=run.hailEvents?.[0];assert.ok(event,'the hail fires');assert.equal(event.expiresAt-Date.now()>19000,true,'visible for about 20 s');
  const flying=project(pilot,'epsilon');assert.equal(flying.missionHails.length,1);
  assert.equal(flying.commsLog.entries.length,1);assert.equal(flying.commsLog.entries[0].speaker,event.speaker);assert.equal(flying.commsLog.entries[0].text,event.text);assert.equal(flying.commsLog.entries[0].kind,'hail');
  project(pilot,'epsilon');project(pilot,'epsilon');
  assert.equal(room.commsLog.view('seat-0').entries.length,1,'every packet carrying the same hail logs it once');
  Object.assign(pilot,{docked:true,portId:'station',x:0,y:0,z:0});
  const docked=project(pilot,'epsilon');assert.deepEqual(docked.missionHails,[],'a docked pilot no longer receives the flight hail');
  assert.equal(room.commsLog.view('seat-0').entries.length,1,'but the log still holds it');
  assert.equal(Object.hasOwn(missionSystemView(region,pilot,authored).active??{},'voices'),false,'a mission without voices has no voices field');
});

test('node voices reach the viewer, follow their own when, and are logged once; they change nothing',()=>{
  const {pilot,other,region,project,state,accept,room}=setup('side-elder',2259);
  const run=accept(),node=run.definitionSnapshot.nodes[run.node];
  const before=JSON.stringify(missionSystemView(region,pilot,authored).active);
  node.voices=[{speaker:'Dock clerk Ostrand',text:'Forty crates, counted twice.'},{speaker:'Michael Garibaldi, Babylon 5 security · Original adaptation',text:'Bring back both.',when:{not:{yearAtLeast:2261}}},{speaker:'Zack Allan, Babylon 5 security · Original adaptation',text:'Fly safe.',when:{yearAtLeast:2262}}];
  const view=missionSystemView(region,pilot,authored).active;
  assert.deepEqual(view.voices.map(voice=>voice.speaker),['Dock clerk Ostrand','Michael Garibaldi, Babylon 5 security · Original adaptation'],'the year picks the voices; 2262 lines are hidden in 2258');
  assert.deepEqual(Object.keys(view.voices[0]),['speaker','text']);
  const {voices,...rest}=view;assert.equal(JSON.stringify(rest),before,'presentation only: the rest of the view is unchanged');
  const sent=project();assert.equal(sent.commsLog.entries.length,2);assert.deepEqual(sent.commsLog.entries.map(row=>row.kind),['voice','voice']);
  project();project();assert.equal(room.commsLog.view('seat-0').entries.length,2,'seen again, not logged again');
  state.year=2262;const later=project();assert.equal(later.commsLog.entries.length,3,'a voice that becomes visible is added');
  assert.equal(room.commsLog.view(other.legalId).entries.length,0,'the log is per pilot: nothing was added to the other pilot');
});

test('parley lines and other flight replies are logged for the receiving pilot, but flight-control chatter is not',()=>{
  const {pilot,region,room}=setup();
  const handlers={},sent=[],client={sessionId:pilot.id,send:(kind,message)=>sent.push([kind,message])};
  attachFlightComms({region,commsLog:room.commsLog,clients:[client],onMessage:(kind,fn)=>{handlers[kind]=fn;},exchange:{hail:()=>({line:'Trade hail sent.'})}},()=>{});
  Object.assign(pilot,{docked:false,portId:null});
  const world=[...region.values()].find(w=>w.pilots.has(pilot.id));
  const port=world.sites.find(site=>site.kind==='port');assert.ok(port,'the system has a port');
  handlers.hail(client,{kind:'port',id:port.id});
  const log=room.commsLog.view('seat-0');assert.equal(log.entries.length,1);assert.equal(log.entries[0].kind,'parley');assert.equal(log.entries[0].speaker,port.name);
  handlers.hail(client,{kind:'port',id:'nowhere'});// busy (650 ms) or unavailable: flight-control chatter either way
  assert.equal(room.commsLog.view('seat-0').entries.length,1,'"Channel busy" and "Contact unavailable" are not transmissions');
  handlers.hail(client,{kind:'pilots',id:'x',action:'tradeRequest'});
  assert.equal(room.commsLog.view('seat-0').entries.length,1,'the trade channel is not logged');
  assert.ok(sent.length>=3);
});
