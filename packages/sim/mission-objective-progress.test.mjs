import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {definitions,newRegion,prepare,place,order} from './mission-autoplay-support.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {nodeNavigationTarget} from './departure-catch.mjs';
import {gateDepartureResult} from './mission-objective-progress.mjs';
import {counterView} from './mission-counter.mjs';
import {observeReadout} from '../../apps/client/mission-observe.mjs';
import {flightScene} from './mission-offers.mjs';

// Take Twilight's real shipment, then give its Narn approach a hold at the
// existing gate marker. Only the accepted run's snapshot changes.
function approach(){
  const def=definitions.find(d=>d.id==='ch2-twilight'),region=newRegion(),home=region.get(def.contact.systemId);
  function crew(id){
    addPilot(home,id,id);
    const pilot=home.pilots.get(id);
    pilot.legalId='seat:'+id;pilot.account.credits=10000;
    place(region,pilot,home.systemId,{portId:def.contact.portId});
    return pilot;
  }
  const lead=crew('lead'),wing=crew('wing');
  region.missionOnline=new Set([lead.legalId,wing.legalId]);
  const graph=prepare(region,def,lead),run=()=>region.missionGraph.runs.at(-1);
  assert.ok(missionOrder(region,lead,{action:'accept',missionId:def.id,offerRevision:graph.worldRevision},definitions),graph.notice);
  assert.ok(order(region,lead,{action:'choose',choiceId:'load'},run()),graph.notice);
  const node=run().definitionSnapshot.nodes[run().node];
  assert.equal(node.objective.type,'travel');
  const item=node.objective={...node.objective,type:'wait',seconds:3};
  const step=dt=>advanceMissionSystem(region,dt,definitions);
  const view=()=>missionSystemView(region,lead,definitions,{run:run(),raw:true}).active;
  const arrive=pilot=>place(region,pilot,item.systemId,item);
  return {region,lead,wing,run,node,item,step,view,arrive};
}

test('a hold shows its marker, pauses off station and survives a save, with one clock for the entire wing',()=>{
  const {region,lead,wing,run,node,item,step,view,arrive}=approach();
  const row=view(),nav=missionNavigationObjective(row);
  assert.equal(nav.siteId,'operation-'+run().id);
  assert.equal(nav.systemId,item.systemId);
  assert.deepEqual(row.position,item.position);
  assert.deepEqual(nodeNavigationTarget(run().definitionSnapshot,run().node),{kind:'position',systemId:item.systemId});
  assert.equal(row.objectives[0].showProgressOnHud,true);
  assert.match(row.objectives[0].progress,/Move within .*0 \/ 3 s/);
  place(region,lead,'epsilon',item);
  step(4);
  assert.equal(run().holdSeconds,undefined,'same coordinates in another system');
  arrive(lead);arrive(wing);step(1);
  assert.match(view().objectives[0].progress,/Holding position .*1 \/ 3 s/);
  assert.equal(view().objectives[0].status,'active');
  assert.equal(run().holdSeconds,1);
  lead.z+=item.radius+1;
  region.missionOnline.delete(wing.legalId);step(2);
  assert.equal(run().holdSeconds,1,'disconnected seat cannot keep time');
  region.missionOnline.add(wing.legalId);
  assert.ok(order(region,wing,{action:'leave'},run()));
  step(1);
  assert.equal(run().holdSeconds,1,'pilot still on station has opted out');
  region.missionGraph=JSON.parse(JSON.stringify(region.missionGraph));
  assert.ok(order(region,wing,{action:'helpAndTrack'},run()));
  step(1);
  assert.equal(run().holdSeconds,2);
  step(1);
  assert.equal(run().node,node.onSuccess);
  assert.equal(run().holdSeconds,undefined);
});

test('only a live flyer counts, a hold can await an event and passive waits have no marker',()=>{
  const {region,lead,run,node,item,step,view,arrive}=approach();
  arrive(lead);
  for(const [key,value] of Object.entries({docked:true,disabled:true,destroyed:true,hull:0,jump:{},trainingRecoverySeconds:1})){
    const original=lead[key];lead[key]=value;
    step(1);
    assert.equal(run().holdSeconds,undefined,key);
    lead[key]=original;
  }
  item.until={flag:'fixture.ready',equals:true};
  lead.x+=item.radius;
  step(4);
  assert.equal(run().holdSeconds,item.seconds);
  assert.match(view().objectives[0].progress,/Waiting for the mission event/);
  region.missionGraph.flags['fixture.ready']=true;
  step(1/30);
  assert.equal(run().node,node.onSuccess);

  const passive=approach();
  passive.node.objective={type:'wait',seconds:3};
  assert.equal(passive.view().objectives[0].line,'Wait 3 s');
  assert.equal(passive.view().objectives[0].text,'Wait 3 s');
  assert.equal(missionNavigationObjective(passive.view()),undefined);
  passive.step(3);
  assert.equal(passive.run().node,passive.node.onSuccess);
});

test('failure rules match cause and predicate together, in order, before the fallback',()=>{
  const always={yearAtLeast:2258},never={yearAtLeast:2262};
  for(const [cause,expected] of [['timeout','late'],['condition','unsafe'],['objective','lost'],['fallback','default'],['success','surrender']]){
    const {run,node,item,step,lead,arrive}=approach();
    const nodes=run().definitionSnapshot.nodes;
    for(const id of ['late','unsafe','lost','default','wrong'])nodes[id]={title:id,text:id,objective:{type:'wait',seconds:1},onSuccess:'failure'};
    node.onFailure='default';
    node.failureBranches=[
      {cause:'timeout',when:never,next:'wrong'},
      {cause:'timeout',when:always,next:'late'},
      {cause:'condition',next:'unsafe'},
      {when:always,next:'lost'},
      {when:always,next:'wrong'}
    ];
    arrive(lead);step(1);
    assert.equal(run().holdSeconds,1);
    if(cause==='timeout'||cause==='condition')node.timeout=2;
    if(cause==='condition')node.failWhen=always;
    if(cause==='objective'||cause==='fallback'){
      node.objective=nodes.declared.objective;
      delete lead.account.missionCargo;
    }
    if(cause==='fallback')node.failureBranches=node.failureBranches.slice(0,2);
    step(item.seconds);
    assert.equal(run().node,expected,cause);
    assert.equal(run().history.findLast(event=>event.completed).completed.cause,cause==='success'?undefined:cause==='fallback'?'objective':cause);
    assert.equal(run().holdSeconds,undefined);
  }
});

test('failure preempts an automatic comms answer, and retrying a hold starts fresh',()=>{
  const {region,lead,run,node,item,step,arrive}=approach();
  const original=run().node;
  node.timeout=2;node.onFailure='failure';
  node.failureBranches=[{cause:'timeout',next:'message'}];
  run().definitionSnapshot.nodes.message={title:'Message',text:'Message',objective:{type:'choice'},choices:[{id:'ok',next:'surrender'}],
    failWhen:{yearAtLeast:2258},onFailure:'failure',failureBranches:[{cause:'condition',next:'divert'}]};
  run().definitionSnapshot.nodes.divert={title:'Divert',text:'Divert',objective:{...item,type:'wait'},onSuccess:'surrender'};
  arrive(lead);step(1);step(1);
  assert.equal(run().node,'message');
  assert.ok(order(region,lead,{action:'retryStep'},run()));
  assert.equal(run().node,original);
  assert.equal(run().holdSeconds,undefined);
  step(2);
  assert.equal(flightScene(run()),'beat');
  step(1);
  assert.equal(run().node,'divert');
});

test('a condition tripped as the pilot responds follows the same failure route as the simulation tick',()=>{
  const {region,lead,node,run}=approach();
  node.objective={type:'choice'};
  node.choices=[{id:'reply',next:'failure'}];
  node.failWhen={yearAtLeast:2258};
  node.onFailure='failure';
  node.failureBranches=[{cause:'condition',next:'surrender'}];
  assert.ok(order(region,lead,{action:'choose',choiceId:'reply'},run()));
  assert.equal(run().node,'surrender');
  assert.equal(run().history.findLast(event=>event.completed).completed.cause,'condition');
});

test('a gate tally accepts legacy departures, gate crossings and independent jumps only',()=>{
  const convoy=gateDepartureResult({minSurvivors:1},[{departed:true},{destroyed:true}],{ids:['first','second']});
  assert.equal(convoy.done,true);
  assert.equal(convoy.progress,'1 / 2 escaped · Minimum 1');
  // One ship: no tally, the checklist shows the order instead.
  const one=gateDepartureResult({minSurvivors:1},[{hull:5}],{ids:['ward']});
  assert.ok(one.showLineOnHud&&!one.showProgressOnHud&&!/\d/.test(one.progress));
  const tally=ship=>gateDepartureResult({minSurvivors:1},[ship],{ids:['ward']});
  assert.equal(tally({hull:5,missionGateDone:true}).done,true);
  assert.equal(tally({departed:true}).done,true);
  for(const kind of ['gate','jump','carrier','dock','cleanup']){
    const escaped=kind==='gate'||kind==='jump';
    for(const ship of [{departed:true,exit:{kind}},{missionDeparted:true,missionExit:{kind},hull:5}]){
      const result=tally(ship);
      assert.equal(result.done,escaped,kind);
      assert.equal(result.failed,!escaped,kind);
    }
  }
});

test('a hold with a top speed counts only while the pilot is slow, and says so',()=>{
  const {lead,run,item,step,view,arrive}=approach();
  item.maxSpeed=60;arrive(lead);lead.speed=150;step(1);
  assert.equal(run().holdSeconds,undefined,'flying past is not holding');
  const row=view().scans.find(item=>item.kind==='hold');assert.equal(row.blocked,'speed');assert.match(observeReadout(row).text,/slow to 60 m\/s/);
  assert.match(view().objectives[0].progress,/slow to 60 m\/s/);
  lead.speed=20;step(1);assert.equal(run().holdSeconds,1);
});

test('a marker where a mission ship waits carries the name of the ship',()=>{
  const {region,run,item,view}=approach(),world=region.get(item.systemId),[x,y,z]=item.position;
  assert.equal(view().placeName,undefined);
  const ship={id:'waits-here',name:'Narn transport Test',x:x+50,y,z,hull:10,missionRun:run().id};
  world.traffic.push(ship);run().groups.waits={systemId:item.systemId,ids:[ship.id]};
  assert.equal(view().placeName,'Narn transport Test');
  ship.missionHostile=true;assert.equal(view().placeName,undefined,'an enemy is not a place to go to');
  ship.missionHostile=false;ship.missionRoute={};assert.equal(view().placeName,undefined,'nor is a ship passing by');
});

test('a ship still at its moorings names the marker, also when it has a course for later',()=>{
  const {region,run,item,view}=approach(),world=region.get(item.systemId),[x,y,z]=item.position;
  const ship={id:'moored-here',name:'Moored Test',x,y:y+40,z,hull:10,missionRun:run().id,missionHold:true,missionRoute:{}};
  world.traffic.push(ship);run().groups.moored={systemId:item.systemId,ids:[ship.id]};
  assert.equal(view().placeName,'Moored Test');ship.missionHold=false;assert.equal(view().placeName,undefined,'under way it is no place');
});

test('a count of ships that leave says how many were lost, and the marker goes to the first one under way',()=>{
  const {region,run,item,view}=approach(),world=region.get(item.systemId),node=run().definitionSnapshot.nodes[run().node];
  const ships=['a','b','c'].map((id,i)=>({id:'fam-'+id,name:'Family '+id,x:i*100,y:0,z:0,hull:10,missionRun:run().id,missionHold:id==='c',missionRoute:{}}));
  world.traffic.push(...ships);run().groups.fam={systemId:item.systemId,ids:ships.map(ship=>ship.id),outcomes:{}};
  node.objective={type:'wait',seconds:0,noHold:true,systemId:item.systemId,position:item.position,radius:900,until:{eventFired:'never'}};
  node.counter={id:'fam',label:'Away',total:3,from:0,departures:{group:'fam',each:1}};
  assert.equal(counterView(run()).text,'Away: 0 of 3');
  assert.equal(view().targetId,'fam-a');assert.equal(view().position,undefined,'the ship, not a fixed spot');
  ships[0].destroyed=true;ships[0].hull=0;run().groups.fam.outcomes['fam-a']={id:'fam-a',hull:0,destroyed:true};
  assert.equal(counterView(run()).text,'Away: 0 of 3 · 1 lost');assert.equal(view().targetId,'fam-b');
  ships[1].missionDeparted=true;assert.equal(view().targetId,undefined,'the last one has not cast off');assert.deepEqual(view().position,item.position);
});
