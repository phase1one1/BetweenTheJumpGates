// Chapter 4's moments that turn on what the pilot does, through the real missions and the real tick: 4.1's last transport (a tow), 4.5's fighters
// on the Agamemnon, and 4.5's helper from the kept list. Each is flown with a pilot who acts and with one who does nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {chapterShips,navigationPoint} from './mission-combat-flight.mjs';
import {formUp} from './cover-pilot.mjs';
import {createBot} from './combat-bot.mjs';
import {applyHit} from './combat-strike.mjs';
import {fleetWeapons} from './faction-fleet.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {missionOrder,missionSystemView} from './mission-system.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {newRegion,place,prepare} from './mission-autoplay-support.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {readSeconds,TURN_SECONDS} from './hail-turns.mjs';
const BREAK=7;// s after the shot the planet breaks (the mission's `ventari-breaks`)

const real=id=>missionDefinitions.find(def=>def.id===id);
// The real mission entered at `start`, in a chapter 4 ship.
function enter(id,start,systemId,flags={},{pilots=1}={}){
  const def={...structuredClone(real(id)),requirements:{},start};delete def.policyVersion;
  const region=newRegion(),home=region.get(def.contact.systemId);seedSimRandom(region,7);region.measureFocus=true;
  const all=Array.from({length:pilots},(_,i)=>{addFittedPilot(home,'p'+i,'Pilot '+i,chapterShips[4][0]);const pilot=home.pilots.get('p'+i);pilot.legalId='seat:p'+i;return pilot;});
  prepare(region,real(id),all[0]);Object.assign(region.missionGraph.flags,flags);
  for(const pilot of all)place(region,pilot,def.contact.systemId,{portId:def.contact.portId});
  assert.ok(missionOrder(region,all[0],{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},[def]),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1);
  for(const pilot of all.slice(1))if(!run.members.some(member=>member.id===pilot.legalId))run.members.push({id:pilot.legalId,name:pilot.name});
  for(const pilot of all)place(region,pilot,systemId,{position:[0,9000,0]});
  const driver=createFlightDriver(region,[def],all),c={region,run,def,driver,all,pilot:all[0],flags:region.missionGraph.flags,heard:new Map(),
    ships:group=>findMissionEntities(region,run,group),
    view:()=>missionSystemView(region,all[0],[def],{run,raw:true}).active,
    beside:(ship,gap,pilot=all[0])=>{if(ship)Object.assign(pilot,{docked:false,portId:null,x:ship.x+gap,y:ship.y,z:ship.z,vx:0,vy:0,vz:0,speed:0,hull:pilot.maxHull,shield:pilot.maxShield});},
    fly:(until,seconds,each)=>{const end=driver.seconds+seconds;while(!until()&&driver.seconds<end){each?.();const node=run.node,before=run.elapsed;driver.step([]);
      const at=run.node===node?run.elapsed:before;// a line said as a step ends belongs to that step's clock
      for(const hail of run.hailEvents??[])if(!c.heard.has(hail.text))c.heard.set(hail.text,+at.toFixed(1));}return driver.seconds;}};
  return c;
}
const said=(c,pattern)=>[...c.heard].find(([text])=>pattern.test(text))?.[1];
const beat=(c,...groups)=>{for(const group of groups)for(const ship of c.ships(group)){ship.hull=0;ship.destroyed=true;}};

const night='coop-night-scale',raiders=['raid-a','raid-b','duel-vorlon','duel-shadow'];
// Night Scale just after her drive has died. Raiders out of the way: these tests are about the tow, chapter4-apotheosis-flown.test.mjs flies the fight.
// `c.died`: when, on the driver's clock; `c.when(pattern)`: how long after that a line was said, s.
function climb(options){
  const c=enter('ch4-apotheosis','calling','kar_desh_belt',{'ch4.colony':'listed','ch4.coopSurvivors':'full',...Object.fromEntries(['clinic','barge','school'].map(group=>['ch4.told.'+group,true]))},options),times=new Map(),plain=c.fly;
  c.fly=(until,seconds,each)=>plain(()=>{for(const text of c.heard.keys())if(!times.has(text))times.set(text,c.driver.seconds);return until();},seconds,()=>{beat(c,...raiders);each?.();});
  c.when=pattern=>{const row=[...times].find(([text])=>pattern.test(text));return row&&row[1]-c.died;};
  c.fly(()=>c.run.node==='warn',10);c.run.elapsed=75;// nobody signals here
  c.fly(()=>c.run.node==='shot',60,()=>c.beside(c.ships(night)[0],3000));assert.equal(c.run.node,'shot');c.died=c.driver.seconds;
  c.fly(()=>false,1,()=>c.beside(c.ships(night)[0],3000));
  return c;
}
// Off the line, but near enough to be heard while the radio is dead.
const AWAY=500;
const pulled=c=>c.ships(night)[0]?.missionTow?.by,past=c=>!['shot','run'].includes(c.run.node);
test('4.1 a pilot who takes the line within twenty seconds brings Night Scale through ahead of the debris',t=>{
  for(const late of [5,20]){
    const c=climb();
    c.fly(()=>c.driver.seconds-c.died>=late,30,()=>c.beside(c.ships(night)[0],3000));
    c.fly(()=>past(c),160,()=>c.beside(c.ships(night)[0],250));
    t.diagnostic('line taken '+late+' s after the drive dies; through '+c.when(/Night Scale’s through/)?.toFixed(0)+' s after it');
    assert.equal(c.run.node,'tally');assert.equal(c.flags['ch4.coopSurvivors'],'full');assert.equal(c.flags['canon.karDeshDestroyed'],true);
    assert.ok(said(c,/^We feel you/)!==undefined&&said(c,/Night Scale’s through/)!==undefined);assert.equal(said(c,/You’re leaving/),undefined);
    c.fly(()=>false,8);assert.ok(said(c,/Two hundred and six on Night Scale/)!==undefined);
  }
});
test('4.1 the tow can be flown with the ordinary controls: a pilot at the marker matches her speed and never drops the line',()=>{
  const c=climb(),bot=createBot(),ship=()=>c.ships(night)[0];let goal,drops=0,had=false,ticks=0;
  c.pilot.x=ship().x+2500;c.pilot.y=ship().y;c.pilot.z=ship().z+800;
  while(!past(c)&&ticks<6000){
    beat(c,...raiders);
    if(ticks++%6===0)goal=navigationPoint(c.region,c.pilot,()=>c.run,[c.def]);
    c.driver.step([[c.pilot,formUp(c.pilot,goal,[])??bot.step(c.pilot,{goal,dt:1/30})]]);
    for(const hail of c.run.hailEvents??[])c.heard.set(hail.text,1);
    const by=!!ship()?.missionTow?.by;if(had&&!by&&!ship().missionGateRun&&!ship().missionDeparted)drops++;had=by;
  }
  assert.equal(c.run.node,'tally');assert.equal(c.flags['ch4.coopSurvivors'],'full');assert.equal(drops,0);
  assert.ok(said(c,/That leaves Night Scale/)&&said(c,/I can’t find Ventari on the plot/),'somebody speaks while she is on the line');
});
test('4.1 her words on the line are read to the end before she asks whether the pilot is leaving, and not at all if it is taken again by then',()=>{
  for(const again of [false,true]){
    const c=climb();
    c.fly(()=>false,.5,()=>c.beside(c.ships(night)[0],250));
    const taken=c.when(/^We feel you/);assert.ok(taken>0);
    c.fly(()=>false,2,()=>c.beside(c.ships(night)[0],AWAY));
    assert.equal(said(c,/You’re leaving/),undefined,'not over her own words');
    c.fly(()=>false,16,()=>c.beside(c.ships(night)[0],again?250:AWAY));
    const lost=c.when(/You’re leaving/);
    if(again)assert.equal(lost,undefined);else assert.ok(lost-taken>=4,'said '+(lost-taken)+' s later');
  }
});
test('4.1 taken while Kel’Rosh is still speaking, her words come after his and are read to the end as well',()=>{
  const c=climb(),call=/^It’s stopped\. It’s right over us/;
  c.fly(()=>c.when(call)!==undefined,60,()=>c.beside(c.ships(night)[0],3000));
  c.fly(()=>false,.5,()=>c.beside(c.ships(night)[0],250));
  assert.ok(c.when(/^We feel you/)-c.when(call)<1);
  c.fly(()=>false,22,()=>c.beside(c.ships(night)[0],AWAY));
  const both=TURN_SECONDS+readSeconds('We feel you. Slowly. She’s old. Slowly.');
  assert.ok(c.when(/You’re leaving/)-c.when(call)>=both-.5,'said '+(c.when(/You’re leaving/)-c.when(call))+' s after his, both need '+both);
});
test('4.1 she speaks of the light only while there is one, however late the line is taken',()=>{
  const heard=[];
  for(const late of [2,25,38]){
    const c=climb();let began,broke;
    const watch=()=>{const strike=c.run.bodyStrikes?.[0],clock=c.region.missionGraph.clock,now=c.driver.seconds-c.died;if(strike){began??=now;if(clock-strike.at>=strike.charge+BREAK)broke??=now;}};
    c.fly(()=>c.driver.seconds-c.died>=late,60,()=>{watch();c.beside(c.ships(night)[0],3000);});
    c.fly(()=>c.run.node!=='shot',60,()=>{watch();c.beside(c.ships(night)[0],250);});
    const light=c.when(/There’s a light on the windows/);heard.push(light!==undefined);
    assert.ok(broke&&c.when(/The light’s stopped/)>=broke);
    if(light!==undefined)assert.ok(light>=began&&light<broke,'the light is there when she speaks of it: '+[began,light,broke]);
  }
  assert.deepEqual(heard,[true,true,false],'and not a word of it once it has gone');
});
test('a ship the script ends is nobody’s kill, whoever hit it by mistake before',()=>{
  const c=climb(),[ship]=c.ships(night),world=c.region.get('kar_desh_belt');
  applyHit(ship,{...fleetWeapons.sharlinNeutron,damage:30},0,null,{world,attackerId:c.pilot.id});
  assert.ok(ship.damageBy?.[c.pilot.id]>0&&!ship.destroyed,'the stray hit is on her');
  const books=()=>structuredClone({standing:c.pilot.account.reputation,law:c.pilot.account.law,credits:c.pilot.account.credits,earned:c.run.members[0].reputation,score:c.run.scores}),before=books();
  let blast;c.fly(()=>past(c),180,()=>{c.beside(ship,3000);blast??=world.impacts.find(row=>row.targetId===ship.id&&row.layer==='destruction');});
  blast??=world.impacts.find(row=>row.targetId===ship.id&&row.layer==='destruction');
  assert.equal(ship.destroyed,true);assert.equal(ship.finisherId,undefined,'no finisher');
  assert.ok(blast,'her end is seen');assert.equal(blast.ownerId,undefined);assert.equal(blast.authority,null);
  assert.deepEqual(books(),before,'no standing, law, pay or score moves');
});
test('4.1 a transport left dead at the gate’s outer mark does not stop Night Scale behind it',()=>{
  const c=climb(),wreck=()=>c.ships('coop-long-tare')[0];
  let dead=false;
  c.fly(()=>past(c)||c.run.node==='lost',200,()=>{
    c.beside(c.ships(night)[0],250);
    if(!dead&&wreck()?.missionGateApproach?.phase==='front'){dead=true;wreck().disabled=true;}
  });
  assert.ok(dead&&said(c,/Night Scale’s through/)!==undefined,'she went round it: '+c.run.node);
  assert.equal(c.flags['ch4.coopSurvivors'],'half');
});
test('4.1 letting go stops her, and a wingmate takes the line when its pilot leaves',()=>{
  const c=climb({pilots:2}),[one,two]=c.all,ship=()=>c.ships(night)[0];
  c.fly(()=>false,8,()=>{c.beside(ship(),250,one);c.beside(ship(),3000,two);});
  assert.equal(pulled(c),one.id);
  c.fly(()=>false,8,()=>{c.beside(ship(),AWAY,one);c.beside(ship(),3000,two);});
  assert.equal(pulled(c),null);assert.ok(said(c,/You’re leaving\? Pilot\?/));
  place(c.region,one,'epsilon',{portId:'station'});
  c.fly(()=>past(c),160,()=>c.beside(ship(),250,two));
  assert.equal(c.run.node,'tally');assert.equal(c.flags['ch4.coopSurvivors'],'full');
});

function ram(){
  const c=enter('ch4-endgame','grid','sol'),point=real('ch4-endgame').nodes.earth.objective.position;
  Object.assign(c.pilot,{x:point[0],y:point[1],z:point[2],docked:false,portId:null});
  c.fly(()=>c.run.node!=='grid',60,()=>{c.beside({x:point[0],y:point[1],z:point[2]},0);if(c.run.elapsed>19)beat(c,'grid','grid-west','grid-east');});
  assert.equal(c.run.node,'closing');return c;
}
test('4.5 the fighters on the Agamemnon: stopping them or not changes what Sheridan says, never the platform’s end',t=>{
  for(const helps of [true,false]){
    const c=ram(),[ship]=c.ships('flagship'),[platform]=c.ships('grid-final');
    c.fly(()=>false,2,()=>c.beside(ship,1500));
    const wing=c.ships('ram-wing');assert.equal(wing.length,4);assert.equal(wing.filter(row=>row.missionHold).length,2,'the second pair waits');assert.ok(wing.some(row=>row.id===c.view().targetId),'the marker is on one of them');
    t.diagnostic('from the centre of the grid the fighters are '+Math.round(Math.hypot(wing[0].x-real('ch4-endgame').nodes.earth.objective.position[0],wing[0].y,wing[0].z-real('ch4-endgame').nodes.earth.objective.position[2]))+' m off');
    c.fly(()=>c.run.node!=='closing',70,()=>{c.beside(ship,1500);if(helps&&c.run.elapsed>14)beat(c,'ram-wing');});
    t.diagnostic(JSON.stringify([platform,ship].map(row=>[row.name,row.destroyed,row.hull,row.maxHull,row.disabled])));
    assert.equal(c.run.node,'quiet');assert.ok(platform.destroyed,'the platform is gone');assert.ok(!ship.destroyed&&ship.hull>0,'the Agamemnon is whole');
    assert.equal(said(c,/twenty more seconds/)>=8,true);
    assert.equal(said(c,/Engines are holding/)!==undefined,helps);assert.equal(said(c,/We’ve lost one/)!==undefined,!helps);
    assert.ok(said(c,/I have a firing line/)>=26&&said(c,/Clear shot/)>said(c,/I have a firing line/));
    t.diagnostic((helps?'helped':'idle')+': over at '+[...c.heard.values()].at(-1)+' s; '+[...c.heard].map(([text,at])=>at+' '+text.slice(0,24)).join(' | '));
  }
});
test('4.5 the kept list brings the Late Shift, and nobody else does',()=>{
  for(const manifest of ['kept','bester']){
    const c=enter('ch4-endgame','chorus','sol',{'ch3.manifest':manifest});
    c.fly(()=>c.run.elapsed>=23,30,()=>c.beside(c.ships('chorus')[0],250));
    assert.equal(c.ships('late-shift').length,manifest==='kept'?1:0);assert.equal(said(c,/I’ve still got the list of telepaths/)!==undefined,manifest==='kept');
  }
});
