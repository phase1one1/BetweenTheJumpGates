// What the flight panel and the Campaign tab say about a step, from real missions flown through the real entry points.
import test from 'node:test';
import assert from 'node:assert/strict';
import {navigateLabel,stepHeading,stepReason,stepText} from './mission-step-text.mjs';
import {telepathsRun} from '../../packages/sim/telepaths-support.mjs';
import {definitions,place} from '../../packages/sim/mission-autoplay-support.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {leafObjectives} from '../../packages/sim/mission-detection.mjs';
import {objectiveLabel,objectiveLine} from '../../packages/sim/mission-objective-lines.mjs';

const words=text=>text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const panel=row=>{const step=stepText(row);return [stepHeading(step),step.line];};

test('5.1: the panel says what to do under the story title and the place, and the card says why and what has happened',()=>{
  const s=telepathsRun();s.to('food');
  let row=s.view();
  assert.deepEqual(panel(row),['Food from Mokafa','Fly to Mokafa, one jump away, and dock at Mokafa Station to pick up a crate of food.'],'the title already names the place');
  assert.equal(stepReason(row),'A crate of food is waiting at the receiving berth.');
  assert.equal(navigateLabel(row),'Navigate to Mokafa Station');
  s.to('brown');row=s.view();
  assert.deepEqual(panel(row),['Onions · Epsilon','Take the crate to Babylon 5 and dock. Keep 500 m away from the Black Omega fighters.']);
  assert.ok(row.recent.includes('Done: Fly to Mokafa, one jump away, and dock at Mokafa Station to pick up a crate of food.'),JSON.stringify(row.recent));
  s.to('lockRun');row=s.view();
  assert.equal(row.recent.length,2,'only the last two');
  assert.equal(navigateLabel(row),'Navigate to the marker in Epsilon');
});

test('a scene waiting at a berth still sends the pilot there, and is not given away',()=>{
  const s=telepathsRun();s.to('brown');s.dock('epsilon','station');s.step();
  assert.equal(s.view().objectiveType,'choice');
  place(s.region,s.pilot,'epsilon',{position:[0,900,-5000]});
  const row=s.view(),step=stepText(row);
  assert.equal(row.scene.here,false);
  assert.match(step.line,/(is waiting for your answer|^Report to).* Land at Epsilon · Babylon 5 to continue\.$/);
  assert.equal(stepReason(row),'');
});

// The row of a step as the projection builds it, without flying there.
const rowOf=(definition,node)=>{const leaves=leafObjectives(node.objective);return {title:definition.title,nodeTitle:node.title,next:node.title,text:node.text,instruction:node.instruction,radio:node.radio,status:'active',objectiveType:node.objective.type,
  systemId:leaves[0].systemId??definition.contact.systemId,siteId:leaves[0].portId,position:leaves[0].position,targetId:leaves[0].group,
  objectives:leaves.map((item,index)=>({id:'run:'+index,objectiveType:item.type,status:'active',line:objectiveLine(definition,item),text:objectiveLabel(item)}))};};
const contracts=[2258,2260].flatMap(year=>generateMissionContracts('step-text',year,0));

test('no step is blank or says the same words twice, with its instruction and as an older save stored it without one',()=>{
  let steps=0;
  for(const definition of [...definitions.filter(row=>!row.retired),...contracts])for(const [id,node] of Object.entries(definition.nodes)){
    if(node.objective.type==='choice')continue;steps++;
    for(const row of [rowOf(definition,node),{...rowOf(definition,node),instruction:undefined}]){
      const [heading,line]=panel(row),at=definition.id+'.'+id+': '+heading+' | '+line;
      assert.ok(line,at);if(row.instruction)assert.equal(line,row.instruction);
      const title=stepText(row).title;if(title)assert.ok(!(' '+words(line)+' ').includes(' '+words(title)+' '),at);
    }
  }
  assert.ok(contracts.length>10&&steps>200,String(steps));
});

test('an older stored step falls back to its objective’s own line, which names the berth and the ship',()=>{
  const mission=id=>definitions.find(row=>row.id===id),old=(id,node)=>panel({...rowOf(mission(id),mission(id).nodes[node]),instruction:undefined});
  assert.deepEqual(old('ch1-mind-war','arrive'),['Tau Ceti','Dock at Cutter Anchorage']);
  assert.deepEqual(old('ch1-firing-line','governor')[1],'Deliver the shipment to New Harbor Exchange');
  assert.match(old('ch3-severed-dreams','destroy')[1],/Vigil/);
});

test('a finished mission says where its reward is and no old step',()=>{
  assert.deepEqual(stepText({status:'success',objectiveType:'complete',nodeTitle:'Old',instruction:'Dock.',next:'Reward collected'}),{title:'',line:'Reward collected',place:''});
});
