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
import {passiveWait} from './mission-navigation.mjs';
import {readSeconds,TURN_SECONDS} from './hail-turns.mjs';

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
  for(const pilot of all.slice(1))assert.ok(missionOrder(region,pilot,{action:'join',runId:run.id,runRevision:run.revision},[def]),region.missionGraph.notice);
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

const night='coop-night-scale';
// When her drive dies, s into `burn`: read from the mission, so the tests follow its timing.
const dies=real('ch4-apotheosis').nodes.burn.events.find(event=>event.id==='drive-out').after;
// Looters out of the way: these tests are about the tow, escort-needs-pilot.test.mjs about the fight.
function climb(options){
  const c=enter('ch4-apotheosis','gate','kar_desh_belt',{'ch4.colony':'listed','ch4.coopSurvivors':'full'},options);
  c.fly(()=>c.run.node==='burn',40,()=>{beat(c,'looters');c.beside(c.ships(night)[0],3000);});
  c.fly(()=>c.run.elapsed>=dies+1,40,()=>c.beside(c.ships(night)[0],3000));
  return c;
}
const pulled=c=>c.ships(night)[0]?.missionTow?.by;
test('4.1 Night Scale’s drive dies and she lies still: the step then points at her and says how close to fly',t=>{
  const c=climb();assert.ok(said(c,/The drive’s gone/)>=dies);
  c.fly(()=>false,6,()=>{beat(c,'looters','looters2');c.beside(c.ships(night)[0],3000);});
  const [ship]=c.ships(night),from=[ship.x,ship.y,ship.z];
  c.fly(()=>false,3,()=>c.beside(ship,3000));
  assert.ok(Math.hypot(ship.x-from[0],ship.y-from[1],ship.z-from[2])<2,'she does not drift on');
  const view=c.view();assert.equal(view.targetId,ship.id);assert.equal(view.systemId,'kar_desh_belt');assert.equal(passiveWait(view),false);
  assert.match(view.objectives[0].progress,/Night Scale needs a tow · fly within 350 m/);assert.equal(view.objectives[0].showProgressOnHud,true);
});
test('4.1 a pilot who takes the line within twenty seconds brings Night Scale through while Ventari burns',t=>{
  for(const late of [5,20]){
    const c=climb(),since=()=>c.run.elapsed-dies;
    c.fly(()=>since()>=late,30,()=>{beat(c,'looters','looters2');c.beside(c.ships(night)[0],3000);});
    const began=c.run.elapsed;let through=0;
    c.fly(()=>c.run.node!=='burn'||c.ships(night).length===0||c.ships(night)[0].missionDeparted,90,()=>{through=c.run.elapsed;beat(c,'looters2');c.beside(c.ships(night)[0],250);});
    t.diagnostic('line taken '+late+' s after the drive dies; through '+(through-began).toFixed(0)+' s later, '+through.toFixed(0)+' s into the step');
    assert.ok(through<100,'through before 100 s');
    c.fly(()=>c.run.node!=='burn',60);
    assert.equal(c.run.node,'strike');assert.ok(c.ships('pk').some(ship=>!ship.missionDeparted),'what the step waits for is still there');assert.equal(c.flags['ch4.coopSurvivors'],'full');assert.equal(c.flags['canon.karDeshDestroyed'],true);
    assert.ok(said(c,/^We feel you/)&&said(c,/Night Scale’s through/));assert.equal(said(c,/We’ve lost you/),undefined);
    assert.ok(said(c,/There’s a light on the windows/)>=50,'she sees the light only once there is one');
    assert.ok(said(c,/Two hundred and six on Night Scale/)!==undefined||c.fly(()=>false,8)&&said(c,/Two hundred and six on Night Scale/)!==undefined);
  }
});
test('4.1 the tow can be flown with the ordinary controls: a pilot at the marker matches her speed and never drops the line',()=>{
  const c=climb(),bot=createBot(),ship=()=>c.ships(night)[0];let goal,drops=0,had=false,ticks=0;
  c.pilot.x=ship().x+2500;c.pilot.y=ship().y;c.pilot.z=ship().z+800;
  while(c.run.node==='burn'){
    beat(c,'looters','looters2');
    if(ticks++%6===0)goal=navigationPoint(c.region,c.pilot,()=>c.run,[c.def]);
    c.driver.step([[c.pilot,formUp(c.pilot,goal,[])??bot.step(c.pilot,{goal,dt:1/30})]]);
    for(const hail of c.run.hailEvents??[])c.heard.set(hail.text,1);
    const by=!!ship()?.missionTow?.by;if(had&&!by&&!ship().missionGateRun&&!ship().missionDeparted)drops++;had=by;
  }
  assert.equal(c.flags['ch4.coopSurvivors'],'full');assert.equal(drops,0);
  assert.ok(said(c,/That leaves Night Scale/)&&said(c,/I can’t find Ventari on the plot/),'somebody speaks while she is on the line');
});
test('4.1 her words on the line are read to the end before she says that it is gone, and not at all if it is taken again by then',()=>{
  for(const again of [false,true]){
    const c=climb(),clear=()=>beat(c,'looters','looters2');
    c.fly(()=>false,.5,()=>{clear();c.beside(c.ships(night)[0],250);});
    const taken=said(c,/^We feel you/);assert.ok(taken>0);
    c.fly(()=>false,2,()=>{clear();c.beside(c.ships(night)[0],3000);});
    assert.equal(said(c,/We’ve lost you/),undefined,'not over her own words');
    c.fly(()=>false,9,()=>{clear();c.beside(c.ships(night)[0],again?250:3000);});
    const lost=said(c,/We’ve lost you/);
    if(again)assert.equal(lost,undefined);else assert.ok(lost-taken>=4,'said '+(lost-taken)+' s later');
  }
});
test('4.1 taken while traffic is still speaking, her words come after that call and are read to the end as well',()=>{
  const c=climb(),clear=()=>beat(c,'looters','looters2'),call=/^It’s stopped over the planet/;
  c.fly(()=>said(c,call)!==undefined,60,()=>{clear();c.beside(c.ships(night)[0],3000);});
  c.fly(()=>false,.5,()=>{clear();c.beside(c.ships(night)[0],250);});
  assert.ok(said(c,/^We feel you/)-said(c,call)<1);
  c.fly(()=>false,15,()=>{clear();c.beside(c.ships(night)[0],3000);});
  const both=TURN_SECONDS+readSeconds('We feel you. Slowly. She’s old. Slowly.');
  assert.ok(said(c,/We’ve lost you/)-said(c,call)>=both-.5,'said '+(said(c,/We’ve lost you/)-said(c,call))+' s after the call, both need '+both);
});
const LATE=38;// s after the drive dies: late enough that Ventari has broken before she is through, and still in time
test('4.1 a line taken late: nobody speaks of the light once it has gone',()=>{
  const c=climb();
  c.fly(()=>c.run.elapsed>=dies+LATE,40,()=>{beat(c,'looters','looters2');c.beside(c.ships(night)[0],3000);});
  c.fly(()=>c.run.node!=='burn',60,()=>{beat(c,'looters2');c.beside(c.ships(night)[0],250);});
  assert.ok(said(c,/The light’s stopped/)>=64);assert.equal(said(c,/There’s a light on the windows/),undefined);assert.equal(c.flags['ch4.coopSurvivors'],'full');
});
test('a ship the script ends is nobody’s kill, whoever hit it by mistake before',()=>{
  const c=climb(),[ship]=c.ships(night),world=c.region.get('kar_desh_belt');
  applyHit(ship,{...fleetWeapons.sharlinNeutron,damage:30},0,null,{world,attackerId:c.pilot.id});
  assert.ok(ship.damageBy?.[c.pilot.id]>0&&!ship.destroyed,'the stray hit is on her');
  const books=()=>structuredClone({standing:c.pilot.account.reputation,law:c.pilot.account.law,credits:c.pilot.account.credits,earned:c.run.members[0].reputation,score:c.run.scores}),before=books();
  c.fly(()=>c.run.node!=='burn',100,()=>{beat(c,'looters','looters2');c.beside(ship,3000);});
  assert.equal(ship.destroyed,true);assert.equal(ship.finisherId,undefined,'no finisher');
  const blast=world.impacts.find(row=>row.targetId===ship.id&&row.layer==='destruction');
  assert.ok(blast,'her end is seen');assert.equal(blast.ownerId,undefined);assert.equal(blast.authority,null);
  assert.deepEqual(books(),before,'no standing, law, pay or score moves');
});
test('4.1 a transport left dead at the gate’s outer mark does not stop Night Scale behind it',t=>{
  const c=enter('ch4-apotheosis','gate','kar_desh_belt',{'ch4.colony':'listed','ch4.coopSurvivors':'full'}),wreck=()=>c.ships('coop-long-tare')[0];
  let dead=false;
  c.fly(()=>c.run.node==='strike'||c.run.node==='lost',200,()=>{
    beat(c,'looters','looters2');c.beside(c.ships(night)[0],250);
    if(!dead&&wreck()?.missionGateApproach?.phase==='front'){dead=true;wreck().disabled=true;}
  });
  assert.ok(dead&&said(c,/Night Scale’s through/)!==undefined,'she went round it: '+c.run.node);
  assert.equal(c.flags['ch4.coopSurvivors'],'half');
});
test('4.1 nobody takes the line: Night Scale is lost with Ventari, the count is halved and the mission goes on',()=>{
  const c=climb();
  c.fly(()=>c.run.node!=='burn',100,()=>{beat(c,'looters','looters2');c.beside(c.ships(night)[0],3000);});
  assert.equal(c.run.node,'strike');assert.equal(c.flags['ch4.coopSurvivors'],'half');
  c.fly(()=>false,8);assert.ok(said(c,/We’ve lost Night Scale\. Two hundred and six/)!==undefined);
});
test('4.1 letting go stops her, and a wingmate takes the line when its pilot leaves',()=>{
  const c=climb({pilots:2}),[one,two]=c.all,ship=()=>c.ships(night)[0];
  c.fly(()=>false,8,()=>{beat(c,'looters2');c.beside(ship(),250,one);c.beside(ship(),3000,two);});
  assert.equal(pulled(c),one.id);
  c.fly(()=>false,3,()=>{c.beside(ship(),3000,one);c.beside(ship(),3000,two);});
  assert.equal(pulled(c),null);assert.ok(said(c,/We’ve lost you! Come back/));
  place(c.region,one,'epsilon',{portId:'station'});
  c.fly(()=>c.run.node!=='burn',90,()=>{beat(c,'looters2');c.beside(ship(),250,two);});
  assert.equal(c.run.node,'strike');assert.equal(c.flags['ch4.coopSurvivors'],'full');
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
