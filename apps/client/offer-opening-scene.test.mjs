// One prompt for a person's offer (owner report 2026-12-03, Mind War at New Harbor): the offer card ("Accept and track") used to be
// followed by the opening scene card, whose one answer ("I can escort Quiet Ash.") asked again. A mission whose first node is one landing
// scene with a single answer at the offer berth now carries that scene on its offer, and Accept answers it (openingOf).
// This file audits EVERY authored mission and approach through the real entry points, then checks the cases that matter.
// `SCENE_OFFER_REPORT=1 node scripts/test.mjs x apps/client/offer-opening-scene.test.mjs` prints the audit table.
import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot} from '../../packages/sim/flight.mjs';
import {missionOrder,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {offerOf,openingOf,sceneOf} from '../../packages/sim/mission-offers.mjs';
import {definitions,newRegion,prepare,place} from '../../packages/sim/mission-autoplay-support.mjs';
import {venueOffers} from './venue-offers.mjs';

function setup(definition,{pilots=1}={}){
  const offer=offerOf(definition),region=newRegion(),crew=[];
  for(let i=0;i<pilots;i++){
    const world=region.get(offer.systemId);addPilot(world,'p'+i,'Pilot '+i);
    const pilot=world.pilots.get('p'+i);pilot.legalId='seat-'+i;pilot.account.credits=1000;
    place(region,pilot,offer.systemId,{portId:offer.portId});crew.push(pilot);
  }
  prepare(region,definition,crew[0]);
  return {region,crew,pilot:crew[0],graph:region.missionGraph};
}
const viewOf=(region,pilot)=>missionSystemView(region,pilot,definitions);
const rowOf=(region,pilot,id)=>viewOf(region,pilot).offers.find(row=>row.id===id);
const accept=(region,pilot,row,extra={})=>missionOrder(region,pilot,{action:'accept',missionId:row.id,offerRevision:row.offerRevision,...extra},definitions);
const authored=definitions.filter(definition=>!definition.contract&&!definition.retired&&!definition.apart);// an apart flight starts from the Journal

// How each authored mission reaches its first scene: the audit the coordinator reads.
function classify(definition){
  const start=definition.nodes[definition.start],offer=offerOf(definition),scene=sceneOf(definition,definition.start);
  const here=scene?.kind==='landing'&&scene.systemId===offer.systemId&&scene.portId===offer.portId;
  if(definition.kind==='compact')return 'conversation (broker or break scene: own flow, no briefing card)';
  if(openingOf(definition))return 'merged: the offer carries the opening scene, Accept answers it';
  if(start.objective.type==='choice'&&here)return 'fork: '+start.choices.length+' real answers after Accept (a decision, not a repeat)';
  return 'flight: the first node is work, no scene follows Accept';
}

test('audit: every authored mission and approach, which presentation follows Accept',()=>{
  const table=authored.map(definition=>({id:definition.id,approach:offerOf(definition).approach,kind:definition.kind,flow:classify(definition)}));
  if(process.env.SCENE_OFFER_REPORT)console.table(table);
  // Every approach type is covered by the audit.
  for(const approach of ['bar','person','broker'])assert.ok(table.some(row=>row.approach===approach),'an authored '+approach+' offer is audited');
  // No mission is left with a repeated prompt: a person's first scene is either merged into the offer or a real fork.
  for(const row of table)assert.doesNotMatch(row.flow,/^repeat/,row.id);
  const merged=table.filter(row=>row.flow.startsWith('merged'));
  assert.ok(merged.length>=15,'the single-answer opening scenes are merged: '+merged.length);
  assert.ok(merged.some(row=>row.id==='ch1-mind-war'&&row.approach==='bar'));
});

test('every authored mission: the offer at its venue carries an opening exactly when openingOf says so, with the answer the scene has',()=>{
  for(const definition of authored){
    const {region,pilot}=setup(definition),row=rowOf(region,pilot,definition.id);
    assert.ok(row?.here&&row.eligible,definition.id+' is offered here');
    const opening=openingOf(definition);
    if(!opening){assert.equal(row.opening,undefined,definition.id+' carries no opening');continue;}
    assert.ok(row.resident,definition.id+' is offered by a person');
    assert.equal(row.opening.title,opening.node.title);
    assert.equal(row.opening.text,opening.node.text);
    assert.equal(row.opening.choice.id,opening.choice.id);
    assert.equal(row.opening.choice.label,opening.choice.label);
    // Accepting with the opening leaves no scene to repeat: the run is past its first node, the answer is on record, and no offer remains.
    assert.ok(accept(region,pilot,row,{opening:opening.choice.id}),definition.id+' accepts with its opening: '+region.missionGraph.notice);
    const run=region.missionGraph.runs.find(entry=>entry.stage==='active')??region.missionGraph.runs.at(-1);
    assert.notEqual(run.node,definition.start,definition.id+' moved past its opening scene');
    assert.equal(run.history.find(event=>event.choice)?.choice,opening.choice.id);
    const after=viewOf(region,pilot);
    assert.ok(!after.offers.some(offer=>offer.id===definition.id&&offer.eligible),definition.id+' is no longer offered');
    assert.equal(venueOffers(after).approach,undefined,definition.id+' leaves no approach card');
  }
});

test('Mind War at New Harbor: one prompt, then the Corps call; an older client that sends a plain accept still gets the opening scene',()=>{
  const definition=definitions.find(entry=>entry.id==='ch1-mind-war');
  const merged=setup(definition),row=rowOf(merged.region,merged.pilot,'ch1-mind-war');
  assert.equal(row.approach,'bar');assert.equal(row.resident,'Iona Vale');
  assert.match(row.opening.text,/teal coat/);assert.equal(row.opening.choice.id,'fly');
  assert.ok(accept(merged.region,merged.pilot,row,{opening:'fly'}));
  const view=viewOf(merged.region,merged.pilot);
  assert.equal(view.active.nodeTitle,'A word from the Corps');
  assert.deepEqual(view.active.actions.filter(action=>action.action==='choose').map(action=>action.choiceId),['later']);
  // A plain accept (a client from before this change, or a wingmate's old tab) lands on the opening scene as it always did.
  const plain=setup(definition),plainRow=rowOf(plain.region,plain.pilot,'ch1-mind-war');
  assert.ok(accept(plain.region,plain.pilot,plainRow));
  assert.equal(viewOf(plain.region,plain.pilot).active.nodeTitle,'A telepath needs an escort');
});

test('a wrong opening answer is refused and rolls the accept back: no stranded run, the offer stays',()=>{
  const definition=definitions.find(entry=>entry.id==='ch1-mind-war');
  const {region,pilot,graph}=setup(definition),row=rowOf(region,pilot,'ch1-mind-war');
  assert.equal(accept(region,pilot,row,{opening:'nonsense'}),false);
  assert.equal(region.missionGraph.runs.length,0);
  assert.ok(rowOf(region,pilot,'ch1-mind-war').eligible);
  assert.ok(accept(region,pilot,rowOf(region,pilot,'ch1-mind-war'),{opening:'fly'}),'the right answer still works afterwards');
});

test('declining or walking away: no order, no run, the offer is still there; undocking before accepting changes nothing',()=>{
  const definition=definitions.find(entry=>entry.id==='ch1-mind-war');
  const {region,pilot,graph}=setup(definition);
  assert.ok(rowOf(region,pilot,'ch1-mind-war').opening);
  place(region,pilot,'new_harbor',{position:[0,0,2000]});
  const away=rowOf(region,pilot,'ch1-mind-war');
  assert.equal(away.opening,undefined,'the opening is only carried where the person is');
  assert.equal(away.here,false);
  assert.equal(accept(region,pilot,away,{opening:'fly'}),false,'accepting from space is refused');
  assert.equal(region.missionGraph.runs.length,0);
  place(region,pilot,'new_harbor',{portId:'harbor'});
  assert.ok(rowOf(region,pilot,'ch1-mind-war').opening);
});

test('co-op: a wingmate docked at the same port sees the offer vanish for them too, and helps the run instead of accepting again',()=>{
  const definition=definitions.find(entry=>entry.id==='ch1-mind-war');
  const {region,crew}=setup(definition,{pilots:2}),[lead,mate]=crew;
  assert.ok(rowOf(region,mate,'ch1-mind-war').opening,'both see the person');
  assert.ok(accept(region,lead,rowOf(region,lead,'ch1-mind-war'),{opening:'fly'}));
  const seen=viewOf(region,mate);
  assert.ok(!seen.offers.some(offer=>offer.id==='ch1-mind-war'&&offer.eligible),'no second Accept for the wingmate');
  assert.equal(venueOffers(seen).approach,undefined);
  const helped=missionOrder(region,mate,{action:'helpAndTrack',runId:region.missionGraph.runs.at(-1).id,runRevision:region.missionGraph.runs.at(-1).revision},definitions);
  assert.ok(helped,'the wingmate joins the run');
  assert.equal(viewOf(region,mate).active.joined,true);
});

test('a run already in progress at its opening scene (an older save or a plain accept) shows the scene once and no offer',()=>{
  const definition=definitions.find(entry=>entry.id==='ch1-mind-war');
  const {region,pilot}=setup(definition),row=rowOf(region,pilot,'ch1-mind-war');
  assert.ok(accept(region,pilot,row));
  const view=viewOf(region,pilot);
  assert.equal(view.active.scene.here,true);
  assert.equal(view.active.objectiveType,'choice');
  assert.ok(!view.offers.some(offer=>offer.id==='ch1-mind-war'&&offer.eligible));
  assert.equal([...venueOffers(view).wantsWord.keys()].length,0,'nobody wants a word for the running mission');
});

test('other approaches keep their own flow: a broker compact has no briefing card, a generated contract has no opening and stays on the terminal',()=>{
  const broker=definitions.find(entry=>entry.id==='compact-vorlon');
  assert.equal(openingOf(broker),null);
  const {region,pilot}=setup(broker),row=rowOf(region,pilot,'compact-vorlon');
  assert.equal(row.opening,undefined);
  const contracts=definitions.filter(entry=>entry.contract&&!entry.contract.favour);
  assert.ok(contracts.length>0);
  for(const contract of contracts)assert.equal(openingOf(contract),null,contract.id+' starts as work');
  const sample=contracts[0],bay=setup(sample),terminal=viewOf(bay.region,bay.pilot).contracts.find(entry=>entry.id===sample.id);
  assert.ok(terminal,'the Contracts terminal lists it');
  assert.equal(terminal.opening,undefined);
});

test('an opening answer that loads cargo is disabled on the card when this pilot cannot carry it, and the person still wants a word',()=>{
  const definition=definitions.find(entry=>entry.id==='ch1-firing-line');
  assert.ok(openingOf(definition).choice.effects.some(effect=>effect.type==='cargo'));
  const {region,pilot}=setup(definition);
  const free=rowOf(region,pilot,'ch1-firing-line');
  assert.equal(free.opening.blocked,undefined);assert.equal(free.actions[0].enabled,true);
  pilot.account.missionCargo={runId:'earlier-run',id:'earlier',quantity:1};
  const row=rowOf(region,pilot,'ch1-firing-line');
  assert.match(row.opening.blocked,/mission shipment/);
  assert.equal(row.actions[0].enabled,false);
  assert.equal(row.eligible,true);
  assert.deepEqual([...venueOffers(viewOf(region,pilot)).wantsWord.keys()],['Mara Venn']);
  assert.equal(accept(region,pilot,row,{opening:'carry'}),false);
  assert.equal(region.missionGraph.runs.length,0,'a refused accept leaves no run');
});
