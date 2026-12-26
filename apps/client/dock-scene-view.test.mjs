// The docked scene's rules (dock-scene-view.mjs), then every docked scene of every mission through them.
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {test} from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {briefArtFile,sceneArtFile} from '../../packages/sim/mission-art.mjs';
import {sceneOf} from '../../packages/sim/mission-offers.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {missionScenePortrait} from './mission-scene-portrait.mjs';
import {catchSpeaker,nextStep,sceneAnswers,sceneArt,sceneName,sceneTabLabel,textSegments} from './dock-scene-view.mjs';

const here=path=>new URL(path,import.meta.url);
const portraits=new Set(readdirSync(here('./social/v2/portraits/')).filter(name=>name.endsWith('.webp')).map(name=>name.slice(0,-5)));
const manifest=JSON.parse(readFileSync(here('../../content/missions/mission-art.json'),'utf8'));
const text=segments=>segments.map(piece=>piece.kind+':'+piece.text);

test('a paragraph splits into label, speech and narration, and loses no character',()=>{
  assert.deepEqual(text(textSegments('Mara: “It let go.” She nudges the crate. “Look at it.”')),
    ['label:Mara:','plain: ','quote:“It let go.”','plain: She nudges the crate. ','quote:“Look at it.”']);
  assert.deepEqual(text(textSegments('Nobody’s hand did that.')),['plain:Nobody’s hand did that.']);
  assert.deepEqual(text(textSegments('“A quote that runs on')),['quote:“A quote that runs on'],'a quote continued in the next paragraph stays speech');
  assert.deepEqual(text(textSegments('Note: no quote here.')),['plain:Note: no quote here.']);
});

test('only open answers take a number; a closed one keeps its reason and its course',()=>{
  const row={actions:[{action:'choose',id:'a',label:'A',enabled:true},{action:'choose',id:'b',label:'B',enabled:false,reason:'Ask at Vega.',unlockAt:{systemId:'meridian_spur',portId:'spur'}},{action:'choose',id:'c',label:'C',consequence:' Done. '},{action:'retryStep',id:'r',label:'Retry'}]};
  const answers=sceneAnswers(row);
  assert.deepEqual(answers.map(answer=>[answer.label,answer.key,answer.locked]),[['A',1,false],['B',null,true],['C',2,false]]);
  assert.equal(answers[1].reason,'Ask at Vega.');assert.equal(answers[1].course.portId,'spur');assert.equal(answers[2].consequence,'Done.');
  assert.equal(sceneAnswers({actions:[{action:'choose',id:'x',label:'X',enabled:false,reason:'No room.'}]})[0].course,null);
});

test('the art follows from general fields, and falls back when a picture is missing',()=>{
  const row={scene:{kind:'landing',opening:true},speaker:{name:'Commander Susan Ivanova'},text:'Hello.'},options={year:2259,portraits,plate:'x/brief.webp'};
  assert.equal(sceneArt(row,options).kind,'illustration');
  assert.equal(sceneArt(row,{...options,failed:new Set(['x/brief.webp'])}).kind,'person');
  assert.equal(sceneArt({...row,scene:{kind:'landing'}},options).kind,'person');
  assert.equal(sceneArt({...row,scene:{kind:'comms'}},options).kind,'message');
  assert.equal(sceneArt({...row,scene:{kind:'landing'},speaker:{...row.speaker,channel:'message'}},options).kind,'message');
  assert.equal(sceneArt({scene:{kind:'landing'},text:'An empty bay.'},options).kind,'port');
  const person=sceneArt({...row,scene:{kind:'landing'}},options);
  assert.deepEqual(sceneName(person,{portId:'station',systemId:'epsilon'}),{name:'Susan Ivanova',note:portById.get('station').name});
  assert.equal(sceneName({...person,kind:'message'},{portId:'station',systemId:'epsilon'}).note,'By message');
  assert.equal(sceneName({kind:'port'},{portId:'station',systemId:'epsilon'}).name,portById.get('station').name);
  assert.equal(sceneTabLabel({text:'An empty bay.'},{kind:'port'}),'Scene');
  assert.equal(sceneTabLabel({speaker:{name:'Mara Venn, by message'}},{kind:'port'}),'Mara Venn');
});

test('a scene with a picture of its own shows it, keeps its speaker’s nameplate and falls back when it fails',()=>{
  const row={scene:{kind:'landing'},speaker:{name:'Commander Susan Ivanova'},text:'Hello.'},options={year:2259,portraits,picture:'x/scene-y.webp'};
  const art=sceneArt(row,options),at={portId:'station',systemId:'epsilon'};
  assert.deepEqual([art.kind,art.file],['illustration','x/scene-y.webp']);
  assert.equal(sceneName(art,at).name,'Susan Ivanova');
  assert.equal(sceneArt(row,{...options,failed:new Set([options.picture])}).kind,'person');
  assert.equal(sceneName(sceneArt({scene:{kind:'landing'},text:'An empty bay.'},options),at).name,portById.get('station').name);
});

test('the next step is the live row: its title and first paragraph; a scene at another berth only says who waits',()=>{
  assert.deepEqual(nextStep({nodeTitle:'Fly',text:'One.\n\nTwo.',objectiveType:'travel'}),{title:'Fly',text:'One.'});
  assert.equal(nextStep(undefined),null);assert.equal(nextStep({status:'success',nodeTitle:'x'}),null);
  const away=nextStep({nodeTitle:'Report',text:'“A spoiler.”',objectiveType:'choice',scene:{kind:'landing',systemId:'epsilon',portId:'station',here:false},speaker:{name:'Gwen'}});
  assert.match(away.text,/^Gwen is waiting for your answer at /);assert.doesNotMatch(away.text,/spoiler/);
});

// Every docked scene: a node with a berth and answers, as the server projects it (all voices shown).
const scenes=missionDefinitions.flatMap(definition=>Object.entries(definition.nodes).filter(([,node])=>node.at&&node.choices?.length).map(([id,node])=>({
  key:definition.id+'/'+id,node,year:definition.requirements?.minYear??2258,plate:id===definition.start?briefArtFile(manifest,definition.id):undefined,picture:sceneArtFile(manifest,definition.id,id),
  row:{title:definition.title,nodeTitle:node.title,text:node.text,voices:node.voices,speaker:node.speaker,contact:definition.contact,objectiveType:'choice',status:'active',
    scene:{...sceneOf(definition,id),here:true,...(id===definition.start&&{opening:true})},
    actions:node.choices.map(choice=>({...choice,id:'choice:'+choice.id,action:'choose',enabled:!choice.requirement,reason:choice.requirement}))},
})));

test('every docked scene has a title, text, a tab label, art that exists and a port',()=>{
  assert.ok(scenes.length>100,'the sweep sees the real content');
  for(const {key,row,node,year,plate,picture} of scenes){
    assert.ok(row.nodeTitle?.trim(),key+' title');assert.ok(row.text?.trim(),key+' text');
    const port=portById.get(node.at.portId);assert.ok(port,key+' port');
    const art=sceneArt(row,{year,portraits,plate,picture}),name=sceneName(art,{portId:port.id,systemId:node.at.systemId??port.systemId});
    assert.ok(['illustration','person','message','port'].includes(art.kind),key+' art');
    if(art.kind==='illustration')assert.ok(existsSync(here('./mission-art/'+art.file)),key+' illustration file');
    if(art.person)assert.ok(portraits.has(art.person.id),key+' portrait file');
    assert.ok(name.name&&name.note&&name.note!==port.berth,key+' nameplate');
    const label=sceneTabLabel(row,art);assert.ok(label&&label.length<=40&&!/[:“_]/.test(label),key+' tab label '+label);
    const answers=sceneAnswers(row);assert.equal(answers.length,node.choices.length,key);
    for(const answer of answers)assert.ok(answer.label.trim()&&(answer.locked?answer.reason:answer.key),key+' answer '+answer.label);
    for(const paragraph of row.text.split('\n\n'))assert.equal(textSegments(paragraph).map(piece=>piece.text).join(''),paragraph,key);
  }
});

test('the departure catch names whoever speaks its line, never the mission giver over someone else’s words',()=>{
  const mara={name:'Mara Venn',role:'Red Sector dock coordinator'},at={year:2258,portraits};
  const named=(line,speaker=mara,row={})=>catchSpeaker({departLine:line,...row},{speaker,line},at);
  assert.deepEqual(named('Gwen calls after you. “Captain!”'),{name:'Gwen'});
  assert.equal(named('Mara Venn taps the desk. “Queue, Captain.”'),mara);
  assert.equal(named('The dock clerk is still reading the manifest when you go.'),null);
  assert.equal(named('Gwen calls after you. “Captain!”',mara,{speaker:mara}),mara,'a scene with its own speaker keeps it');
  assert.equal(catchSpeaker({},{speaker:mara,line:'Mara Venn steps between you and the hatch. “One minute.”'},at),mara);
});

const added=[],remote=[];
for(const {key,row,year} of scenes){
  const art=sceneArt(row,{year,portraits}),before=missionScenePortrait(row,year,portraits);
  if(art.person&&!before)added.push(key+' '+art.person.name);
  if(art.kind==='message')remote.push(key);
}
test('the narration rules add exactly the people who speak there, and never change who the radio shows',()=>{
  assert.deepEqual(added.sort(),['ch1-chrysalis/wish Morden','ch1-firing-line/charter Mara Venn','ch1-firing-line/report Gwen',
    'ch5-tragedy/handover Alfred Bester','side-elder/passage Kessa Dorn','side-foundry/bin Oren Pell','side-missing/roke Tamsin Roke','side-raider-yard/lost Kessa Dorn','side-tuesday/crates Zack Allan']);
  assert.equal(missionScenePortrait({text:'Gwen pushes a form at you. “You’ve seen it.”'},2258,portraits),undefined);
});
test('the people heard only by message, recording or relay stand in the comms frame',()=>{
  assert.deepEqual(remote.sort(),['ch2-geometry/box','ch2-twilight/crates','ch4-endgame/marcus',
    'ch5-movements/registry','ch5-movements/settled','ch5-no-answer/family','ch5-ragged-edge/thanks','ch5-tragedy/terms','side-endgame/testimony']);
});
