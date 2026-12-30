// General mission features for the season scripts: ships that join a group, a ward's own words after its stop, a tow, and a permit that pays
// credits to a pilot who already holds it. Each runs through the real mission system in real Sol with real hulls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {missionOrder,missionSystemView} from './mission-system.mjs';
import {choiceCardFacts} from './mission-result.mjs';
import {regionalState} from './regional.mjs';
import {at,spawn,definition,rig,ships} from './fleet-battle-fixture.mjs';

const step=(rigged,seconds,each)=>{for(let i=0;i<30*seconds;i++){each?.(i/30);rigged.driver.step(rigged.all.map(pilot=>[pilot,{}]));}};
const node=extra=>({title:'Boats',text:'Watch the boats.',objective:{type:'wait',seconds:60},onSuccess:'success',onFailure:'failure',...extra});
const mission=nodes=>({...definition(),start:Object.keys(nodes)[0],nodes});
const boat=(count=1)=>[{hullId:'cargo',name:'Boat',role:'lifeboat',count}];
const boats=(extra={})=>spawn('boats',at(0,0,900),boat(),extra);
const joins=(extra={})=>spawn('boats',at(0,200,900),boat(),{join:true,...extra});
const timed=(id,after,effects)=>({id,after,trigger:{kind:'elapsed'},effects});

test('join: a later spawn adds ships to a living group, and every reader of the group counts them',()=>{
  const def=mission({hold:node({enter:[boats()],events:[timed('second',2,[joins()]),timed('third',4,[joins()])]})});
  validateMissionDefinitions([def]);
  const rigged=rig(1,def),{region,run}=rigged;
  step(rigged,1);assert.equal(ships(region,run,'boats').length,1);
  step(rigged,2);assert.equal(ships(region,run,'boats').length,2);
  step(rigged,2);
  assert.equal(ships(region,run,'boats').length,3);
  assert.equal(new Set(run.groups.boats.ids).size,3,'every ship has its own id');
  assert.equal(regionalState(region,rigged.p.id).traffic.filter(row=>run.groups.boats.ids.includes(row.id)).length,3);
});
test('join: without it a second spawn on one path stays refused, and a join needs a group, its side and no chance',()=>{
  const bad=(enter,text)=>assert.throws(()=>validateMissionDefinitions([mission({hold:node({enter})})]),text);
  bad([boats(),boats()],/spawned twice/);
  bad([joins()],/ordinary spawn/);
  bad([boats(),joins({hostile:true})],/side/);
  bad([boats(),joins({chance:.5})],/chance/);
  bad([boats(),joins({join:1})],/join must be true/);
});
test('join: a retried step loses only the ships that joined in it',()=>{
  const def=mission({first:node({enter:[boats()],objective:{type:'wait',seconds:1},onSuccess:'hold'}),
    hold:node({events:[timed('second',1,[joins()])],objective:{type:'wait',seconds:60},timeout:3,onFailure:'lost'}),
    lost:node({objective:{type:'wait',seconds:300}})});
  validateMissionDefinitions([def]);
  const rigged=rig(2,def),{region,run,p}=rigged;
  step(rigged,5);
  assert.equal(run.node,'lost');assert.equal(run.groups.boats.ids.length,2);
  const first=run.groups.boats.ids[0];
  assert.ok(missionOrder(region,p,{action:'retryStep',runId:run.id},[def]),region.missionGraph.notice);
  const again=region.missionGraph.runs.at(-1);
  assert.deepEqual(again.groups.boats.ids,[first]);
  rigged.run=again;
  for(let i=0;i<60;i++)rigged.driver.step([[p,{}]]);
  assert.equal(region.missionGraph.runs.at(-1).groups.boats.ids.length,2,'the boat joins again');
});

const wardRoute=stop=>({destination:at(0,0,6000),speed:120,stop});
test('stop.passed: the ward says its own line when it goes on, in place of the stock one',()=>{
  const said=stop=>{
    const def=mission({fly:node({enter:[spawn('ward',at(0,0,0),[{hullId:'cargo',name:'Kettle Lamp',role:'convoy'}],{route:wardRoute(stop)})],
      objective:{type:'escort',group:'ward',systemId:'sol',destination:at(0,0,6000),radius:300,minSurvivors:1}})});
    validateMissionDefinitions([def]);
    const rigged=rig(3,def),{region,run,p}=rigged,lines=new Set();
    step(rigged,40,()=>{const [ship]=ships(region,run,'ward');if(ship)Object.assign(p,{x:ship.x+100,y:ship.y,z:ship.z-200});for(const hail of run.hailEvents??[])lines.add(hail.text);});
    return [...lines];
  };
  const stop={position:at(0,0,900),seconds:0,name:'the lane beacon'},own='That’s the far beacon behind us. Straight in, now.';
  assert.ok(said(stop).some(text=>text.startsWith('We are past the lane beacon.')));
  const lines=said({...stop,passed:own});
  assert.ok(lines.includes(own));
  assert.ok(!lines.some(text=>text.startsWith('We are past')));
  assert.throws(()=>said({...stop,passed:''}),/passed/);
});

const towDef=(tow,route={})=>mission({burn:node({enter:[spawn('ward',at(0,0,0),[{hullId:'cargo',name:'Night Scale',role:'convoy'}],
  {route:{destination:at(0,0,8000),speed:60,tow,...route}})],objective:{type:'escort',group:'ward',systemId:'sol',destination:at(0,0,8000),radius:300,minSurvivors:1}})});
test('tow: the ship moves only while a pilot is near, says its lines, and tells the client who holds the line',()=>{
  const def=towDef({distance:350,taken:'We feel you. Slowly.',lost:'We have lost you! Come back!'});
  validateMissionDefinitions([def]);
  const rigged=rig(4,def),{region,run,p}=rigged,lines=[];
  const beside=gap=>{const [ship]=ships(region,run,'ward');if(ship)Object.assign(p,{x:ship.x+gap,y:ship.y,z:ship.z});for(const hail of run.hailEvents??[])if(!lines.includes(hail.text))lines.push(hail.text);};
  step(rigged,8,()=>beside(1200));
  const [ship]=ships(region,run,'ward'),start=ship.z;
  assert.ok(Math.abs(ship.z-start)<1&&ship.speed<1,'it lies still, though an ordinary ward would fly at this distance');
  let view=missionSystemView(region,p,[def]).active.objectives[0];
  assert.match(view.progress,/Night Scale needs a tow · fly within 350 m/);
  assert.equal(regionalState(region,p.id).traffic.find(row=>row.id===ship.id).wardState,'adrift');
  step(rigged,12,()=>beside(250));
  assert.ok(ship.z-start>300,'under tow it flies its route');
  assert.equal(regionalState(region,p.id).traffic.find(row=>row.id===ship.id).towedBy,p.id);
  assert.ok(lines.includes('We feel you. Slowly.'));
  step(rigged,6,()=>beside(900));
  const stopped=ship.z;step(rigged,4,()=>beside(900));
  assert.ok(Math.abs(ship.z-stopped)<2,'let go, it stops');
  assert.ok(lines.includes('We have lost you! Come back!'));
  assert.equal(regionalState(region,p.id).traffic.find(row=>row.id===ship.id).towedBy,undefined);
});
test('tow: let go and picked up again, more than once, it flies on each time, and each of its lines is said once',()=>{
  const def=towDef({distance:350,taken:'We feel you. Slowly.',lost:'You’re leaving? Tell me you’re coming back.'});
  validateMissionDefinitions([def]);
  const rigged=rig(14,def),{region,run,p}=rigged,ward=()=>ships(region,run,'ward')[0],lines=new Map();
  const beside=gap=>()=>{const ship=ward();if(ship)Object.assign(p,{x:ship.x+gap,y:ship.y,z:ship.z});for(const hail of run.hailEvents??[])lines.set(hail.id,hail.text);};
  for(let time=1;time<=3;time++){
    const from=ward()?.z??at(0,0,0)[2];
    step(rigged,10,beside(200));
    assert.ok(ward().z>from+100,'pick-up '+time);
    step(rigged,6,beside(900));
    const stopped=ward().z;step(rigged,3,beside(900));
    assert.ok(Math.abs(ward().z-stopped)<2,'let go '+time);
    assert.equal(ward().missionTow.by,null);
  }
  const said=text=>[...lines.values()].filter(line=>line===text).length;
  assert.deepEqual([said('We feel you. Slowly.'),said('You’re leaving? Tell me you’re coming back.')],[1,1]);
});
test('tow: a pilot who leaves strands nothing, a wingmate can take over, and a reroute starts or ends a tow',()=>{
  const start=towDef(undefined);delete start.nodes.burn.enter[0].route.tow;
  start.nodes.burn.events=[timed('dies',3,[{type:'reroute',group:'ward',destination:at(0,0,8000),speed:60,tow:{distance:350}}]),timed('fixed',30,[{type:'reroute',group:'ward',destination:at(0,0,8000),speed:60}])];
  validateMissionDefinitions([start]);
  const rigged=rig(5,start,{pilots:2}),{region,run,sol,all}=rigged,ward=()=>ships(region,run,'ward')[0];
  const place=(pilot,gap)=>{const ship=ward();if(ship)Object.assign(pilot,{x:ship.x+gap,y:ship.y,z:ship.z});};
  step(rigged,3.5,()=>{place(all[0],300);place(all[1],2000);});
  step(rigged,4,()=>{place(all[0],300);place(all[1],2000);});
  assert.equal(ward().missionTow.by,all[0].id);
  all[0].docked=true;
  step(rigged,1,()=>place(all[1],2000));
  assert.equal(ward().missionTow.by,null);
  step(rigged,1,()=>place(all[1],200));
  assert.equal(ward().missionTow.by,all[1].id);
  step(rigged,22,()=>place(all[1],1500));
  assert.equal(ward().missionTow,undefined,'the second reroute ended the tow');
  const z=ward().z;step(rigged,4,()=>place(all[1],1500));
  assert.ok(ward().z>z+50,'and it flies by itself again');
  assert.equal(JSON.parse(JSON.stringify(run)).id,run.id);
});
test('tow: hostile ships, short lines and other fields are refused',()=>{
  const bad=(tow,text)=>assert.throws(()=>validateMissionDefinitions([towDef(tow)]),text);
  bad({distance:20},/tow distance/);bad({distance:350,taken:' '},/tow lines/);bad({distance:350,speed:3},/tow is/);
  const def=towDef({distance:350});def.nodes.burn.enter[0].hostile=true;def.nodes.burn.objective={type:'wait',seconds:5};
  assert.throws(()=>validateMissionDefinitions([def]),/friendly/);
});

const kindness=()=>mission({give:{title:'The family',text:'They need it.',objective:{type:'choice'},choices:[
  {id:'family',label:'Leave it with the family',consequence:'You earn access to the haven, or 200 cr if it is already open to you.',next:'success',effects:[{type:'permit',permit:'haven',orCredits:200}]}]}});
test('permit orCredits: the haven for one who lacks it, 200 cr for one who has it, and the card says which',()=>{
  for(const held of [false,true]){
    const def=kindness();validateMissionDefinitions([def]);
    const rigged=rig(6,def),{region,run,p}=rigged;
    if(held)p.account.patrons={haven:true};
    const card=missionSystemView(region,p,[def]).active.actions.find(action=>action.choiceId==='family');
    assert.equal(card.credits,held?200:undefined);
    assert.equal(card.permit,held?undefined:'haven');assert.equal(card.permitHeld,held?'haven':undefined);
    const before=p.account.credits;
    assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,choiceId:'family'},[def]),region.missionGraph.notice);
    step(rigged,.2);
    assert.equal(p.account.credits-before,def.rewards.credits+(held?200:0));
    assert.equal(p.account.patrons.haven,true);
  }
  const def=kindness();def.nodes.give.choices[0].effects[0].orCredits=0;
  assert.throws(()=>validateMissionDefinitions([def]),/orCredits/);
});
test('a card that lowers attention says when the pilot has none',()=>{
  const choice={id:'report',effects:[{type:'psiHeat',amount:-10}]},watched={consequences:{psi:{heat:30}}};
  assert.deepEqual(choiceCardFacts(choice,[],'x',{}),{attention:'down',attentionIdle:true});
  assert.deepEqual(choiceCardFacts(choice,[],'x',watched),{attention:'down'});
  assert.deepEqual(choiceCardFacts({id:'help',effects:[{type:'psiHeat',amount:10}]},[],'x',{}),{attention:'up'});
});
