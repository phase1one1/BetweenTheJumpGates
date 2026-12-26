// Debriefs (owner 2026-12-03): no ending card is played in flight. A comms scene whose every answer ends the mission is a landing scene at
// the mission giver's berth; a single-answer mid-mission card plays as a hail and advances by itself. Real content, real entry points.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {accountConsequences} from './consequences.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {sceneOf,offerOf} from './mission-offers.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';

const byId=id=>missionDefinitions.find(item=>item.id===id);
const choiceNodes=definition=>Object.entries(definition.nodes).filter(([,node])=>node.objective.type==='choice');
const isBeat=node=>node.choices?.length===1&&!node.choices[0].when&&!['success','failure'].includes(node.choices[0].next);

test('no remaining comms scene is an ending card: every flight card has an answer that goes on flying',()=>{
  let debriefs=0,beats=0,forks=0;const problems=[];
  for(const definition of missionDefinitions)for(const [id,node] of choiceNodes(definition)){
    const scene=sceneOf(definition,id);
    if(scene.debrief){
      debriefs++;
      const offer=offerOf(definition);
      if(scene.systemId!==offer.systemId||scene.portId!==offer.portId)problems.push(definition.id+'/'+id+': debrief berth is not the offer berth');
      continue;
    }
    if(scene.kind!=='comms')continue;
    if(isBeat(node))beats++;else forks++;
    if(!node.choices.some(choice=>!['success','failure'].includes(choice.next)))problems.push(definition.id+'/'+id+': an ending card is still played in flight');
  }
  assert.deepEqual(problems,[]);
  assert.ok(debriefs>=30,'the ending cards became debriefs ('+debriefs+')');
  assert.ok(beats>=4&&forks>=10,'beats '+beats+', forks '+forks);
});

test('the lost escort (ch2-geometry) is a debrief at Babylon 5',()=>{
  const definition=byId('ch2-geometry');
  const scene=sceneOf(definition,'lost');
  assert.equal(scene.kind,'landing');assert.equal(scene.debrief,true);
  assert.deepEqual([scene.systemId,scene.portId],[offerOf(definition).systemId,offerOf(definition).portId]);
});

const id='ch2-coming-of-shadows',target=byId(id);
function setup(){
  const region=createRegion(),world=region.get(target.contact.systemId);attachMissionRewardAdapter(region);region.missionOnline=new Set();
  addPilot(world,'pilot-0','Pilot 0');const pilot=world.pilots.get('pilot-0');pilot.legalId='seat-0';
  Object.assign(pilot,{docked:true,portId:target.contact.portId,x:0,y:0,z:0,speed:0});region.missionOnline.add(pilot.legalId);
  (accountConsequences(pilot.account).access.epsilon??=[]).push('blue');
  const state=initializeMissionSystem(region,missionDefinitions);
  state.year=2259;state.resolved=missionDefinitions.filter(row=>row.id!==id).map(row=>row.id);state.completed=[...(target.requirements.completed??[])];
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:state.worldRevision},missionDefinitions),String(region.missionGraph?.notice??state.notice));
  return {region,pilot,get state(){return region.missionGraph;},get run(){return region.missionGraph.runs.at(-1);}};
}
const view=c=>missionSystemView(c.region,c.pilot,missionDefinitions).active;

test('failing the Ka’Dar escort in flight leaves a debrief at the giver, not a card in flight',()=>{
  const c=setup();
  c.run.node='berths';c.run.history=['war','leg1','leg2','platform','berths'].map((node,at)=>({node,at}));
  assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:c.run.id,runRevision:c.run.revision,choiceId:'list'},missionDefinitions),c.state.notice);
  assert.equal(c.run.node,'escort');
  for(const ship of findMissionEntities(c.region,c.run,'relief')){ship.hull=0;ship.destroyed=true;}
  Object.assign(c.pilot,{docked:false,portId:null,x:100,y:0,z:0});
  advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(c.run.node,'transportLost');
  const away=view(c);
  assert.equal(away.scene.kind,'landing');assert.equal(away.scene.debrief,true);assert.equal(away.scene.here,false);
  assert.deepEqual([away.scene.systemId,away.scene.portId],[offerOf(target).systemId,offerOf(target).portId]);
  assert.ok(away.actions.some(a=>a.action==='retryStep'),'the Journal still gets its Try again action');
  // Dock at the giver: the scene opens there.
  const {systemId,portId}=away.scene;
  Object.assign(c.pilot,{docked:true,portId});
  assert.equal(view(c).scene.here,true);
  const answer=view(c).actions.find(a=>a.action==='choose');
  assert.ok(answer,'an answer is offered at the dock');
  assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:c.run.id,runRevision:c.run.revision,choiceId:answer.choiceId},missionDefinitions),c.state.notice);
  assert.equal(c.run.stage,'failure');
});

// Twilight's `seized` became a dock leg in v50 (Ha’Rin still loads the cruiser’s wounded at the anchorage), so 2.3 can no longer stand in here.
test('a single-answer mid-mission card (Ship of Tears: the courier seized) plays as a hail and the run moves on',()=>{
  const definition=byId('ch3-ship-of-tears'),beat='seized',next=definition.nodes[beat].choices[0].next;
  assert.ok(isBeat(definition.nodes[beat])&&sceneOf(definition,beat).kind==='comms');
  assert.equal(byId('ch2-twilight').nodes.seized.objective.type,'dock');
  const region=createRegion(),system=definition.contact.systemId,world=region.get(system);attachMissionRewardAdapter(region);region.missionOnline=new Set();
  addPilot(world,'p','P');const pilot=world.pilots.get('p');pilot.legalId='seat-p';Object.assign(pilot,{docked:false,portId:null,x:0,y:0,z:0,speed:0});region.missionOnline.add('seat-p');
  const state=initializeMissionSystem(region,missionDefinitions);
  state.year=definition.requirements?.minYear??2259;state.resolved=missionDefinitions.filter(row=>row.id!==definition.id).map(row=>row.id);state.completed=[...(definition.requirements?.completed??[])];
  Object.assign(pilot,{docked:true,portId:definition.contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:state.worldRevision},missionDefinitions),String(region.missionGraph?.notice));
  const run=()=>region.missionGraph.runs.at(-1);
  Object.assign(pilot,{docked:false,portId:null});
  run().node=beat;
  advanceMissionSystem(region,.05,missionDefinitions);
  assert.equal(run().node,next,'the beat answered itself');
  assert.ok((run().hailEvents??[]).some(event=>event.id.endsWith(':'+beat+':beat')&&event.text.includes(definition.nodes[beat].text.slice(0,20))),'its text went out as a hail');
});
