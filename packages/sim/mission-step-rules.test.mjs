import assert from 'node:assert/strict';
import {test} from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {stepInstruction} from './mission-step-rules.mjs';
import {scanReadout} from '../../apps/client/mission-roles.mjs';

// The content checks and the HUD line of the general step rules. How they play is flown in telepaths-onions.test.mjs.
const changed=change=>{const definition=structuredClone(missionDefinitions.find(row=>row.id==='ch5-tragedy'));change(definition.nodes);return ()=>validateMissionDefinitions([definition,...missionDefinitions.filter(row=>row.id!=='ch5-tragedy')]);};

test('a listening detector, patience, a place without a hold and a port hail are checked when content loads',()=>{
  assert.doesNotThrow(changed(()=>{}));assert.doesNotThrow(changed(nodes=>{nodes.lock.objective.label='Wait at the lock door';}));
  const refused=[
    [nodes=>{delete nodes.brown.objective.listening.speaker;},/listening needs/],
    [nodes=>{nodes.brown.objective.listening.heat=1;},/listening needs/],
    [nodes=>{nodes.lockRun.objective.patience=5;},/patience is 30 to 600/],
    [nodes=>{nodes.lock.objective.seconds=10;},/noHold is true/],
    [nodes=>{delete nodes.lock.objective.until;},/noHold is true/],
    [nodes=>{nodes.lock.objective.label='';},/a wait label/],
    [nodes=>{nodes.lock.objective.label='Fly there';delete nodes.lock.objective.noHold;},/a wait label/],
    [nodes=>{nodes.brown.hails.find(hail=>hail.trigger.kind==='port').trigger.portId='nowhere';},/port hail needs/],
    [nodes=>{nodes.brown.hails.find(hail=>hail.trigger.kind==='port').trigger.clearOf='nobody';},/port hail needs/]
  ];
  for(const [change,message] of refused)assert.throws(changed(change),message);
});

test('the readout names the meter the mission gave a listener, and never calls it a scan',()=>{
  const seen={name:'Black Omega fighters',meter:'They can hear you',progress:.46,distance:400,range:500,warnRange:750,edge:-100,inside:true,pursuing:true};
  const inside=scanReadout(seen);assert.match(inside.text,/THEY CAN HEAR YOU · 46%/);assert.equal(inside.progress,.46);
  for(const row of [seen,{...seen,inside:false,distance:600,edge:100},{...seen,inside:false,pursuing:false,distance:900,edge:400}])assert.doesNotMatch(scanReadout(row).text,/scan/i);
  assert.match(scanReadout({...seen,meter:undefined}).text,/scan/i);
});

test('a step whose order changes says the order of the moment: 3.1 holds fire, fights, then holds fire again',()=>{
  const node=missionDefinitions.find(row=>row.id==='ch3-severed-dreams').nodes.secede,said=(...fired)=>stepInstruction(node,{flags:{}},{id:'r',node:'secede',eventTimes:Object.fromEntries(fired.map(id=>['secede:'+id,1]))});
  assert.match(said(),/hold your fire/);assert.equal(said('grid-opens'),node.instruction);assert.match(said('grid-opens','jump-points'),/Hold your fire/);
  const refused=change=>assert.throws(()=>{const definition=structuredClone(missionDefinitions.find(row=>row.id==='ch3-severed-dreams'));change(definition.nodes.secede);validateMissionDefinitions([definition,...missionDefinitions.filter(row=>row.id!=='ch3-severed-dreams')]);});
  refused(own=>{own.instructions=[];});refused(own=>{own.instructions[0].text='';});refused(own=>{delete own.instruction;});
});
