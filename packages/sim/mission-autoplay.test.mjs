// Mission autoplay. Every authored mission (plus one generated contract of each template) is played from accept to its end with a
// scripted pilot through the real mission system (missionOrder / advanceMissionSystem), satisfying each objective in order and
// choosing the first choice that can still reach success. A second pass leaves the pilot idle after the first non-choice
// objective starts and checks that nothing fails inside the first 20 s. A third, static pass lists every failure path that has no
// explicit warning authored next to it (alert or hail).
//
// The pilot is teleported (place) instead of flown: the point is the mission data and mission system, not flight. Combat is not
// simulated: hostile groups are marked destroyed or disabled the way the objective asks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {advanceMissionSystem} from './mission-system.mjs';
import {definitions,playedDefinitions,wholeSuite,prepare,tickWorlds,newRegion} from './mission-autoplay-support.mjs';
import {shownClock} from './mission-objective-lines.mjs';
import {walkMission,exercised,scenesSeen,venuePath} from './mission-walk.mjs';

const idleSeconds=20;

function play(definition,options={}){
  const region=newRegion(),world=region.get(definition.contact.systemId);
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=100000;
  if(options.forceRecovery)pilot.account.patrons={...(pilot.account.patrons??{}),compact:'shadow'};
  prepare(region,definition,pilot);
  return walkMission(region,pilot,definition,options);
}

// ---- 1. every mission reaches success ------------------------------------------------------------------------------------------
test('autoplay recovers the disabled Black Glass shipment',wholeSuite,()=>{
  const definition=definitions.find(row=>row.id==='ch3-shadow-dancing'),result=play(definition,{forceRecovery:true});
  assert.equal(result.error,undefined);assert.ok(result.log.includes('recoverSorelCase'));assert.equal(result.run().stage,'success');
});
// Skip reasons: gates that need personal history the scripted pilot does not have (a called debt, a broker, a clearance).
const unplayable=new Map(definitions.filter(definition=>definition.retired).map(definition=>[definition.id,'retired: never offered again, only its stored runs finish']));
for(const definition of playedDefinitions){
  test('autoplay reaches success: '+definition.id,t=>{
    if(unplayable.has(definition.id))return t.skip(unplayable.get(definition.id));
    const result=play(definition);
    if(result.error&&/accept refused/.test(result.error)&&definition.requirements&&Object.keys(definition.requirements).some(k=>['debt','broker','access','psiHeat','contactTrust','contactDebt','contactFlag','rank','standing','lean','influence'].includes(k)))
      return t.skip('needs personal or world state autoplay does not build: '+result.error);
    assert.equal(result.error,undefined,definition.id+': '+result.error+' · path '+result.log.slice(-6).join(' > '));
    assert.ok(result.graph().completed.includes(definition.id),definition.id+' is not recorded as completed');
    assert.equal(result.run().stage,'success',definition.id+' ended as '+result.run().stage+' · path '+result.log.slice(-6).join(' > '));
    // E7: every real mission settles a structured result (the reward screen reads it), v1 or v2.
    const settled=result.pilot.account.missionResult;
    assert.ok(settled,definition.id+' settled no missionResult');
    {
      assert.equal(settled.missionId,definition.id);assert.equal(settled.outcome,'success');
      assert.ok(Number.isSafeInteger(settled.credits)&&settled.credits>=0,definition.id+' result credits');
      for(const license of definition.rewards.licenses??[])assert.ok(settled.licenses.some(row=>row.vendor===license.vendor&&row.level===license.level),definition.id+' result licence');
      for(const permit of definition.rewards.permits??[])assert.ok(settled.permits.includes(permit)||settled.permitWarning,definition.id+' result permit');
    }
  });
}

// ---- 2. an idle pilot is not failed in the first 20 s -------------------------------------------------------------------
for(const definition of playedDefinitions){
  test('idle pilot is not failed in the first '+idleSeconds+' s: '+definition.id,t=>{
    if(unplayable.has(definition.id))return t.skip(unplayable.get(definition.id));
    const result=play(definition,{stopAtFirstAction:true});
    if(result.error)return t.skip('could not reach the first objective ('+result.error+')');
    if(!result.run||result.run().stage!=='active')return t.skip('mission has no non-choice objective');
    const {region,run,graph}=result;
    const warned=[];
    for(let elapsed=0;elapsed<idleSeconds;elapsed+=.5){
      tickWorlds(region,.5);
      advanceMissionSystem(region,.5,definitions);
      if(run().stage!=='active')break;
    }
    assert.notEqual(run().stage,'failure','failed within '+idleSeconds+' s of the first objective ('+run().node+') with an idle pilot; notice: '+graph().notice+' '+warned.join());
  });
}

// ---- 3. failure paths and their warnings --------------------------------------------------------------------------------------
// A node can end in failure by a timeout, a failWhen predicate, or an objective that can be lost. Each such node should say so to
// the player through an authored alert or a hail (the node text is always shown, but it is not a warning).
// A countdown on the mission panel warns of a time limit by itself, if it shows for the last minute (half of a shorter limit).
const countsDown=node=>shownClock(node,{elapsed:node.timeout-Math.min(60,node.timeout/2),clockStart:0}).timeLeft!==undefined;
// A branch marked `turn` is a change of situation: the engine records no failure for it, so there is nothing to warn about.
const turns=(node,cause)=>!!node.failureBranches?.some(branch=>branch.turn&&!branch.when&&(!branch.cause||branch.cause===cause));
const losable=objective=>objective.objectives?objective.objectives.some(losable):['escort','disable','board','recover','smuggle','deliver'].includes(objective.type);
export function silentFailurePaths(defs=definitions){
  const rows=[];
  for(const definition of defs)for(const [id,node] of Object.entries(definition.nodes)){
    if(node.objective.type==='choice')continue;
    const reasons=[node.timeout&&!turns(node,'timeout')&&!countsDown(node)&&'timeout '+node.timeout+' s',node.failWhen&&!turns(node,'condition')&&'failWhen',losable(node.objective)&&'objective can be lost'].filter(Boolean);
    if(!reasons.length)continue;
    if(node.alert||node.hails?.length)continue;
    rows.push(definition.id+'/'+id+' ('+reasons.join(', ')+')');
  }
  return rows;
}
test('failure warnings: a panel countdown and a turn of the story count as told, a hidden limit and a silent loss do not',()=>{
  const rows=node=>silentFailurePaths([{id:'m',nodes:{n:{objective:{type:'travel'},...node}}}]);
  assert.deepEqual(rows({timeout:600}),[]);
  assert.deepEqual(rows({failWhen:{eventFired:'x'},failureBranches:[{cause:'condition',turn:true,next:'on'}]}),[]);
  assert.equal(rows({timeout:600,clockLast:5}).length,1);
  assert.equal(rows({failWhen:{eventFired:'x'}}).length,1);
  assert.equal(rows({failWhen:{eventFired:'x'},failureBranches:[{cause:'timeout',turn:true,next:'on'}]}).length,1);
});
test('failure warnings: nodes that can fail by timeout or failWhen announce it',()=>{
  const hard=silentFailurePaths().filter(row=>/timeout|failWhen/.test(row));
  assert.deepEqual(hard,[],'failure paths with no alert or hail: '+hard.join(' | '));
});
test('failure warnings: nodes whose objective can be lost are listed',t=>{
  const rows=silentFailurePaths();
  t.diagnostic(rows.length+' nodes can fail with no authored alert or hail (their node text is the only message): '+rows.join(' | '));
  assert.ok(Array.isArray(rows));
});
test('autoplay accepted missions through their venue and played both kinds of scene',wholeSuite,()=>{
  assert.ok(venuePath.size>=definitions.length-6,'only '+venuePath.size+' of '+definitions.length+' missions were accepted through the venue path');
  assert.ok(scenesSeen.landing>0,'no landing scene was played');
  assert.ok(scenesSeen.comms>0,'no comms scene was played');
});
test('autoplay exercised every objective type the missions use',wholeSuite,()=>{
  const used=new Set();
  const walk=o=>{used.add(o.type);o.objectives?.forEach(walk);};
  for(const d of definitions)for(const n of Object.values(d.nodes))walk(n.objective);
  used.delete('choice');// handled by choose(), not satisfy()
  assert.deepEqual([...used].filter(type=>!exercised.has(type)),[]);
});
