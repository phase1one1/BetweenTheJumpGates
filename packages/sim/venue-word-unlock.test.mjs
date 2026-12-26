// A locked answer that waits for word of mouth says where that word is told (action.unlockAt), through the real view: real missions, real ports.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {missionOrder,missionSystemView} from './mission-system.mjs';
import {definitions,newRegion,place,prepare} from './mission-autoplay-support.mjs';
import {portById} from './port-services.mjs';
import {pieceOf,whereIs,defaultWordCatalogue} from './venue-word-core.mjs';

// The pilot docked in one scene of a mission, as if the run had reached it.
function sceneOf(definition,nodeId){
  const region=newRegion(),first=region.get('epsilon');
  addPilot(first,'p','Pilot');const pilot=first.pilots.get('p');pilot.legalId='seat-p';region.missionOnline=new Set(['seat-p']);
  const graph=prepare(region,definition,pilot),at=definition.nodes[nodeId].at;
  place(region,pilot,definition.contact.systemId,{portId:definition.contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:graph.worldRevision},definitions),definition.id+': '+graph.notice);
  const run=graph.runs.find(row=>row.stage==='active');run.node=nodeId;run.history.push({node:nodeId,at:0});
  // What docking here at the end of the step before would have recorded: the berth its cargo is taken aboard at.
  run.pickup={systemId:at.systemId??portById.get(at.portId).systemId,portId:at.portId,actor:pilot.legalId,nodeId};
  place(region,pilot,at.systemId??portById.get(at.portId).systemId,{portId:at.portId});
  return {region,pilot,action:id=>missionSystemView(region,pilot,definitions).active.actions.find(row=>row.choiceId===id)};
}
const gated=definitions.flatMap(definition=>Object.entries(definition.nodes).flatMap(([nodeId,node])=>(node.choices??[]).filter(choice=>choice.when?.word).map(choice=>({definition,nodeId,choice}))));

test('every answer locked on a word names the berth of the person who tells it, and loses it once the word is heard',()=>{
  assert.ok(gated.length>=10,'the sweep sees the real locked answers');
  for(const {definition,nodeId,choice} of gated){
    const env=sceneOf(definition,nodeId),label=definition.id+'/'+nodeId+'/'+choice.id,where=whereIs(pieceOf(defaultWordCatalogue,choice.when.word).from);
    const before=JSON.stringify(env.pilot.account),locked=env.action(choice.id);
    assert.equal(locked.enabled,false,label);assert.equal(locked.reason,choice.requirement,label);
    assert.deepEqual(locked.unlockAt,{systemId:where.systemId,portId:where.portId},label);
    assert.equal(JSON.stringify(env.pilot.account),before,label+': looking saves nothing');
    env.pilot.account.word={held:{[choice.when.word]:{at:env.region.missionGraph.year}}};
    const open=env.action(choice.id);
    assert.equal(open.enabled,true,label);assert.equal(open.unlockAt,undefined,label);
  }
});

test('no course when nobody has the word to tell now, or when the pilot is already there',()=>{
  const {definition,nodeId,choice}=gated[0],env=sceneOf(definition,nodeId),where=whereIs(pieceOf(defaultWordCatalogue,choice.when.word).from);
  place(env.region,env.pilot,where.systemId,{portId:where.portId});
  assert.equal(env.action(choice.id).unlockAt,undefined,'already at the berth');
  place(env.region,env.pilot,'epsilon',{portId:'station'});
  env.region.wordCatalogue={...defaultWordCatalogue,venueWord:defaultWordCatalogue.venueWord.map(piece=>piece.id===choice.when.word?{...piece,years:[2270,2271]}:piece)};
  assert.equal(env.action(choice.id).unlockAt,undefined,'the word is not current');
});
