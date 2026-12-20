// Scene presentation (owner 2026-11-29), against the real 2.3 final scene and real forks. Text is read from the definitions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {sceneHeading,choiceButtonText,departureGuard} from './departure-catch.mjs';
import {chapterEndOf} from './mission-result.mjs';
import {resultKicker,resultNotice} from '../../apps/client/mission-result-ui.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const projectNode=(definition,nodeId)=>{
  const node=definition.nodes[nodeId];
  return {missionId:definition.id,title:definition.title,nodeTitle:node.title,text:node.text,departLine:node.departLine,joined:true,status:'active',objectiveType:'choice',
    scene:{kind:'landing',systemId:'epsilon',portId:'station',here:true},
    actions:node.choices.map(choice=>({id:'choice:'+choice.id,action:'choose',choiceId:choice.id,label:choice.label,consequence:choice.consequence,enabled:true}))};
};
const twilight=missionDefinitions.find(definition=>definition.id==='ch2-twilight');
const fall=twilight.nodes.fall;
const forks=missionDefinitions.flatMap(definition=>Object.entries(definition.nodes).filter(([,node])=>node.objective.type==='choice'&&(node.choices?.length??0)>1).map(([id])=>[definition,id]));

test('scene card leads with the scene title and place; the mission is the small line',()=>{
  const row=projectNode(twilight,'fall');
  const heading=sceneHeading(row,'Babylon 5');
  assert.equal(heading.title,fall.title);
  assert.equal(heading.heading,fall.title+' · Babylon 5');
  assert.equal(heading.kicker,twilight.title);
  const comms=sceneHeading({...row,scene:{kind:'comms'}},'Babylon 5');
  assert.equal(comms.heading,fall.title);
  assert.ok(comms.kicker.startsWith('Incoming hail'));
});

test('every choice button of 2.3 and of every real fork carries label and consequence',()=>{
  const text=choiceButtonText(projectNode(twilight,'fall').actions[0]);
  assert.equal(text.label,fall.choices[0].label);
  assert.equal(text.consequence,fall.choices[0].consequence);
  assert.ok(forks.length>3);
  for(const [definition,id] of forks)for(const action of projectNode(definition,id).actions){
    const shown=choiceButtonText(action);
    assert.ok(shown.label&&shown.consequence,definition.id+'/'+id+' '+action.choiceId+' needs a label and a consequence');
  }
});

test('each chapter has one current finale, including those that do not turn the year',()=>{
  const ends=missionDefinitions.filter(definition=>!definition.retired&&chapterEndOf(definition));
  assert.deepEqual(ends.map(chapterEndOf).sort(),[1,2,3,4,5]);
  assert.equal(chapterEndOf(twilight),2);
  assert.equal(chapterEndOf(missionDefinitions.find(definition=>definition.id==='ch2-geometry')),0);
  assert.equal(resultKicker({chapterEnd:2,outcome:'success'}),'Chapter 2 complete');
  assert.equal(resultKicker({outcome:'success'}),'Mission complete');
  assert.equal(resultKicker({outcome:'failure'}),'Mission failed');
  assert.equal(resultNotice({outcome:'success'}),'Mission Complete');
  assert.equal(resultNotice({outcome:'failure'}),'Mission Failed');
});

test('departure guard: one-choice scene answers with the choice, a fork opens the scene',()=>{
  const one=departureGuard(projectNode(twilight,'fall'));
  assert.equal(one.openScene,'An open scene here: '+fall.title);
  assert.equal(one.answers.length,1);
  assert.equal(one.answers[0].label,fall.choices[0].label);
  assert.equal(one.answers[0].consequence,fall.choices[0].consequence);
  assert.equal(one.openLabel,null);
  assert.equal(one.leave.label,'Leave · finish it later');
  assert.match(one.leave.note,/Journal/);
  assert.ok(one.line);
  const [definition,id]=forks[0];
  const many=departureGuard(projectNode(definition,id));
  assert.equal(many.answers.length,0);
  assert.equal(many.openLabel,'Open the scene');
});

test('an authored departure line that repeats the scene text is dropped; a generic one stays',()=>{
  const row=projectNode(twilight,'fall');
  assert.equal(departureGuard({...row,text:'Intro. Keep it to yourself, please.',departLine:'Keep it to yourself, please.'}).line,'');
  assert.ok(departureGuard({...row,departLine:undefined,speaker:{name:'Mara',role:'Medic'}}).line.includes('Mara'));
});
