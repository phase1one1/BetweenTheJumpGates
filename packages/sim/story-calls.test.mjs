// Two checks over every mission: a scene after a flight has somebody in it, and no call spends its delay while the pilot is still at the berth.
// Then the calls, markers and names of the first two chapters that were wrong in the campaign review (2026-12-26). Real definitions throughout.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {sceneSpeaker} from './departure-catch.mjs';
import {sceneOf} from './mission-offers.mjs';
import {quoteLabels} from './node-voices.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {missionRoles,optionalOpen} from './mission-detection.mjs';
import {objectiveLine} from './mission-objective-lines.mjs';
import {createRegion} from './regional.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';

const mission=id=>missionDefinitions.find(def=>def.id===id);
const onRoad=node=>[node.onSuccess,node.onFailure,node.onDisabled,...(node.branches??[]).map(b=>b.next),...(node.failureBranches??[]).map(b=>b.next)];

// Scenes in which nobody waits: the pilot is alone with a page, a count or a picture.
const alone={
  'ch2-twilight/cruiserStranded':'the end of the battle, told and not spoken',
  'ch4-apotheosis/count':'the count of the losses, read alone',
  'ch5-tragedy/loaded':'an empty corridor',
  'ch5-fall/replayEnd':'a page to choose from',
  'ch5-fall/slate':'Delenn’s slate, read alone',
  'ch5-objects-at-rest/pageStart':'Delenn’s slate, read alone (retired mission)'
};
test('every scene after a flight says who is waiting in it, and it is somebody the scene shows',()=>{
  const seen=new Set();let checked=0;
  for(const def of missionDefinitions)for(const [id,node] of Object.entries(def.nodes)){
    if(node.objective.type!=='choice'||id===def.start)continue;
    const scene=sceneOf(def,id);
    if(scene.kind!=='landing'||!Object.values(def.nodes).some(from=>from.objective.type!=='choice'&&onRoad(from).includes(id)))continue;
    checked++;
    const where=def.id+'/'+id,row={speaker:node.speaker,contact:def.contact,text:node.text,voices:node.voices,scene};
    const who=sceneSpeaker(row);
    if(where in alone){seen.add(where);assert.equal(who,null,where+' has somebody in it now: take it off the list');continue;}
    assert.ok(who?.name,where+': nobody is named. Give the step a speaker');
    // The words must agree: when the text says who talks, the one who waits is one of them or is named by the step itself.
    const labels=quoteLabels(node.text);
    if(labels.length&&!node.speaker)assert.ok(labels.some(label=>label.includes(who.name)||label.split(/[\s,]+/).some(part=>part.length>2&&who.name.includes(part))),where+': '+who.name+' does not speak there');
  }
  assert.ok(checked>60,'scenes checked: '+checked);
  assert.deepEqual([...seen].sort(),Object.keys(alone).sort(),'every exception is still a scene');
});

test('no call runs down its delay while the pilot is still at the berth',()=>{
  const late=[];
  for(const def of missionDefinitions){
    if(def.retired)continue;// never offered again: a stored run keeps its stored words
    for(const [id,node] of Object.entries(def.nodes)){
      // A step that starts on arrival has nobody at a berth; one that is only a clock would lose its lines.
      if(node.objective.type==='choice'||node.enterOnArrival||node.objective.type==='wait'&&node.objective.seconds&&!node.objective.position)continue;
      const docked=Object.entries(def.nodes).some(([from,row])=>row.objective.type==='choice'&&sceneOf(def,from).kind==='landing'&&row.choices.some(choice=>choice.next===id));
      if(docked)for(const event of node.events??[])if(event.hail&&event.after>0&&!event.following&&!event.trigger.since)late.push(def.id+'/'+id+'/'+event.id);
    }
  }
  assert.deepEqual(late,[],"give these trigger.since:'flight'");
});

test('who waits is told by the scene: the one who talks, a message as a message, and nobody when nobody is there',()=>{
  const contact={name:'Mara Venn',role:'Dock office'},next=(node,def)=>missionNavigationObjective({runId:'r',nodeTitle:'x',systemId:'epsilon',portId:'station',joined:true,status:'active',
    objectiveType:'choice',contact:def.contact,speaker:node.speaker,text:node.text,voices:node.voices,scene:{kind:'landing',systemId:'epsilon',portId:'station'},actions:[{action:'choose',enabled:true}]});
  assert.equal(sceneSpeaker({contact,text:'Rusk: “I stamp forty crates a shift.”'}).name,'Rusk');
  assert.equal(sceneSpeaker({contact,text:'Rusk: “No.”\n\nMara: “Yes.”'}).name,'Mara Venn','the one who gave the job, when she is there');
  assert.equal(sceneSpeaker({contact,text:'Ves’Tara, by message: “They are safe.”'}).channel,'message');
  assert.equal(sceneSpeaker({contact,text:'The bay is empty.'}),null);
  assert.equal(sceneSpeaker({contact,text:'The bay is empty.',scene:{debrief:true}}).name,'Mara Venn','finished work is reported to her');
  const label=(id,node)=>JSON.stringify(next(mission(id).nodes[node],mission(id)));
  assert.match(label('ch1-firing-line','log'),/Michael Garibaldi/);
  assert.match(label('ch2-geometry','coat'),/Londo Mollari/);assert.doesNotMatch(label('ch2-geometry','coat'),/Elric/);
  for(const node of ['late','lost'])assert.match(label('ch2-geometry',node),/[Mm]essage from Elric/);
});

test('an optional goal gives its ships a marker; one with `after` opens with its event',()=>{
  assert.equal(missionRoles(mission('ch2-coming-of-shadows')).get('wrecks'),'target','the burned freighter can be found');
  const node=mission('ch1-firing-line').nodes.trader,run={id:'r',node:'trader',receipts:[],groups:{runner:{ids:['a'],outcomes:{}}}};
  assert.equal(node.optional.after,'runner-turns');
  assert.equal(optionalOpen(node,run),false);
  assert.equal(optionalOpen(node,{...run,receipts:['r:trader:event:runner-turns']}),true);
  assert.equal(optionalOpen(node,{...run,groups:{runner:{ids:['a'],outcomes:{a:{disabled:true}}}}}),true,'stopped before he ran counts');
  assert.equal(optionalOpen({...node,optional:{...node.optional,after:undefined}},run),true,'a stored run without the field is as before');
  const broken=edit=>{const def=structuredClone(mission('ch1-firing-line'));edit(def.nodes.trader);return ()=>validateMissionDefinitions([def]);};
  assert.throws(broken(n=>{n.optional.after='nothing';}),/optional after/);
  assert.throws(broken(n=>{n.enter.find(e=>e.group==='kettle').ships[0].takeAlive=true;}),/takeAlive/);
});

test('running for a gate in another system reads as a jump, not as a rendezvous',()=>{
  const def=mission('ch1-chrysalis'),run=def.nodes.clear.objective.objectives.find(item=>item.type==='travel'),world=createRegion({seed:3}).get('epsilon');
  assert.equal(objectiveLine(def,run,world,'sol'),'Jump to Babylon 5');
  assert.equal(objectiveLine(def,run,world,'epsilon'),'Fly to the marker · Babylon 5','already there');
  const near=mission('ch2-geometry').nodes.launch.objective;
  assert.equal(objectiveLine(mission('ch2-geometry'),near,world,'new_harbor'),'Reach the rendezvous','a place that is not by the gate');
});
