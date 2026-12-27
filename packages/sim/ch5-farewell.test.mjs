// The end of 5.6 on the real content: the flight beside the President's ship (content/missions/ch5-farewell.mjs), flown with the real controls,
// and the two sets of papers, from each kind of pilot who can stand at the desk.
import test from 'node:test';
import assert from 'node:assert/strict';
import {park,real,rig5} from './chapter5-fixture.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {missionSystemView,missionOrder} from './mission-system.mjs';
import {buildCampaignRecord} from './campaign-record.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {poolItem} from './reward-pool.mjs';

const from=(start)=>{const def=structuredClone(real('ch5-fall'));def.requirements={};def.start=start;delete def.policyVersion;
  for(const id of [...(start==='slate'?['escort','crossing','return']:[]),'muster','conduct','approach','line','sender','standoff','silence','exchange','broken','descent','landing','crowning','months','replayEnd','departures','farewell'])if(id!==start)delete def.nodes[id];return def;};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
// The pilot's place, beside and a little behind her. The goal lies ahead of it, so that matching her speed keeps the nose forward.
const PLACE=[-200,-10,-110],BESIDE=ship=>({x:ship.x+PLACE[0],y:ship.y+PLACE[1],z:ship.z+PLACE[2]});
function flight(flags,{idle=false,pilots=1}={}){
  const c=rig5(4,from('escort'),{systemId:'epsilon',at:[240,40,180],flags,pilots}),heard=new Map(),near={};
  const [ship]=findMissionEntities(c.region,c.run,'whitestar');
  let joined=[],closest=Infinity,seconds=0;
  for(;seconds<260&&c.run.node==='escort';seconds+=1/30){
    if(idle)c.driver.step([]);
    else{
      c.driver.step([[c.p,park(c.p,BESIDE(ship),ship.speed||0)]]);
    }
    for(const key of Object.keys(c.run.eventTimes)){const id=key.replace('escort:','');if(!heard.has(id))heard.set(id,seconds);}
    if(!ship.missionVortex&&!ship.missionDeparted)joined=Object.keys(c.run.groups).filter(group=>group!=='whitestar').flatMap(group=>findMissionEntities(c.region,c.run,group).map(other=>({group,gap:distance(other,ship),speed:other.speed,to:distance(other,c.p)})));
    for(const row of joined)near[row.group]=Math.min(near[row.group]??Infinity,row.to);
    closest=Math.min(closest,...joined.map(row=>row.to));
  }
  return {...c,heard,joined,near,closest,seconds,ship};
}
const everyone={'ch4.coopSurvivors':'full','ch5.convoy':'clean','ch5.restitution':'public','ch5.sera':'corps','ch5.byron':'dossier','ch4.longNight':'council','ch5.standoff':'held'};

test('the farewell with everyone alive: each friend falls in and keeps their place, every line is heard before she jumps, and nobody flies into the pilot',()=>{
  const c=flight(everyone);
  assert.equal(c.run.node,'crossing','she reaches her jump point in '+c.seconds.toFixed(0)+' s');
  assert.deepEqual(c.joined.map(row=>row.group).sort(),['barge','clinic','courier','mara','marsh','ninth-home','seven-home','windows']);
  for(const row of c.joined)assert.ok(row.gap<900,row.group+' is beside her at the end, '+row.gap.toFixed(0)+' m away');
  assert.ok(c.closest>60,'nobody comes closer than '+c.closest.toFixed(0)+' m to the pilot: '+JSON.stringify(c.near));
  const marked=trafficSnapshot(c.region.get('epsilon')).filter(row=>row.missionRole&&row.name!=='White Star').map(row=>row.name);
  assert.deepEqual(marked,[],'no friend is marked as a ship to protect');
  const said=['cleared','mara','barge-full','ninth-home','windows','courier','marsh','clinic','seven-home','job','found','forming'];
  for(const id of said)assert.ok(c.heard.has(id),id+' is heard');
  assert.ok(c.heard.get('forming')<c.seconds,'the last line comes before the jump');
  const order=said.map(id=>c.heard.get(id));
  for(let i=1;i<order.length;i++)assert.ok(order[i]>=order[i-1],said[i]+' is in order');
  for(let i=0;i<500&&c.run.node==='crossing';i++)c.driver.step([]);
  assert.equal(c.run.node,'return');assert.ok(!findMissionEntities(c.region,c.run,'whitestar').some(ship=>!ship.missionDeparted),'she is gone');
});
test('a campaign that lost people leaves their places empty: a lamp for the mine, a guard beside Green Ninth’s place, nobody else',()=>{
  const c=flight({'ch4.coopSurvivors':'none','ch5.convoy':'lost','ch5.sera':'hidden','ch5.restitution':'family','ch5.standoff':'fired'});
  assert.equal(c.run.node,'crossing');
  assert.deepEqual(c.joined.map(row=>row.group).sort(),['cousin','lamp','mara','ninth-guard','noname']);
  const lamp=c.joined.find(row=>row.group==='lamp');assert.ok(lamp.gap>1500,'the lamp hangs where they would have waited and does not follow');
  for(const id of ['barge-full','barge-half','ninth-home','seven-home','marsh','clinic'])assert.ok(!c.heard.has(id),id+' is silent');
});
test('a pilot who does not fly holds her up instead of losing her, and leaving the seat does not strand the run',()=>{
  const c=flight({},{idle:true});
  assert.equal(c.run.node,'escort','she waits');assert.equal(c.run.stage,'active');
  c.region.missionOnline.delete(c.p.legalId);for(let i=0;i<60;i++)c.driver.step([]);
  c.region.missionOnline.add(c.p.legalId);
  let i=0;for(;i<30*200&&c.run.node==='escort';i++)c.driver.step([[c.p,park(c.p,BESIDE(c.ship),c.ship.speed||0)]]);
  assert.equal(c.run.node,'crossing','back in the seat, the flight finishes');
});

// ---- Two sets of papers -------------------------------------------------------------------------------------------------------------
function desk(account={}){
  const c=rig5(5,from('slate'),{systemId:'epsilon',at:[0,0,0],flags:{}});
  Object.assign(c.p,{docked:true,portId:'station'});Object.assign(c.p.account,account);
  const choose=id=>{const view=missionSystemView(c.region,c.p,[c.def]).active,row=view.actions.find(a=>a.action==='choose'&&a.choiceId===id);
    return missionOrder(c.region,c.p,{action:'choose',runId:c.run.id,runRevision:c.run.revision,choiceId:id},[c.def])&&row;};
  assert.ok(choose('done'),c.state.notice);
  const card=()=>missionSystemView(c.region,c.p,[c.def]).active;
  return {...c,choose,card};
}
test('Delenn’s offer follows the pilot: open, already flown, or closed on the first card; the other answer is always there',()=>{
  const open=desk();assert.equal(open.run.node,'forward');
  for(const id of ['who','want'])assert.equal(open.card().actions.find(a=>a.choiceId===id)?.enabled,true,id);
  const flown=desk({rangerCommissionClaimed:true});assert.equal(flown.run.node,'forwardFlown');
  const rows=flown.card().actions;assert.match(rows.find(a=>a.choiceId==='who').grant,/Choir of Nine/,'the card names the fittings');assert.ok(rows.find(a=>a.choiceId==='want').enabled);
  const closed=desk({patrons:{compact:'shadow'}});assert.equal(closed.run.node,'forward');
  assert.notEqual(closed.card().actions.find(a=>a.choiceId==='who')?.enabled,true,'the Shadows’ pilot cannot take it');
  assert.ok(closed.card().actions.find(a=>a.choiceId==='want').enabled);
  assert.ok((closed.card().voices??[]).some(v=>/isn’t for you/.test(v.text)));
});
test('the Rangers’ stores give a pilot who owns one of the three fittings another instead, never a second one',()=>{
  const finish=items=>{const c=desk({rangerCommissionClaimed:true,items});assert.ok(c.choose('who'));assert.ok(c.choose('on'),c.state.notice);assert.equal(c.run.stage,'success');
    const {account}=c.p;return [...account.items??[],...(account.rewardLedger?.pending??[]).map(row=>row.item)].filter(item=>item.acquisition).map(item=>item.name);};
  const usual=finish([]),crown=poolItem({outfit:'gimbalJets',grade:'Unique'},{id:'mine'}),other=finish([crown]);
  assert.equal(usual.length,3);assert.ok(usual.includes(crown.name));
  assert.equal(new Set(other).size,3);assert.ok(!other.includes(crown.name),other.join(', '));
});
test('what the slate says of the lost agrees with the campaign record',()=>{
  const {entries}=real('ch5-fall').nodes.slate.page,about=(flags,pattern)=>entries.filter(e=>(!e.when||testMissionPredicate(e.when,{flags,resolved:[],completed:[]},{}))&&pattern.test(e.text)).map(e=>e.id);
  assert.deepEqual(about({'ch1.ionaRegistered':false,'ch1.ionaFate':'ferry-failed'},/^Iona/),[],'nobody teaches at Tau Ceti who was lost with the ferry');
  assert.deepEqual(about({'ch4.coopSurvivors':'none'},/^Kel’Rosh/),['mine-none']);
  assert.deepEqual(about({'ch3.lastLightLost':true},/^Last Light/),['last-light']);
  assert.equal(typeof buildCampaignRecord,'function');
});
