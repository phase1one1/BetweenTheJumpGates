import assert from 'node:assert/strict';
import {test} from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {scanReadout} from '../../apps/client/mission-roles.mjs';

// The content checks and the HUD line of the general step rules. How they play is flown in telepaths-onions.test.mjs.
const changed=change=>{const definition=structuredClone(missionDefinitions.find(row=>row.id==='ch5-tragedy'));change(definition.nodes);return ()=>validateMissionDefinitions([definition,...missionDefinitions.filter(row=>row.id!=='ch5-tragedy')]);};

test('a listening detector, patience, a place without a hold and a port hail are checked when content loads',()=>{
  assert.doesNotThrow(changed(()=>{}));
  const refused=[
    [nodes=>{delete nodes.brown.objective.listening.speaker;},/listening needs/],
    [nodes=>{nodes.brown.objective.listening.heat=1;},/listening needs/],
    [nodes=>{nodes.lockRun.objective.patience=5;},/patience is 30 to 600/],
    [nodes=>{nodes.lock.objective.seconds=10;},/noHold is true/],
    [nodes=>{delete nodes.lock.objective.until;},/noHold is true/],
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
