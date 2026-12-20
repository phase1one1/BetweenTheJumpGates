import assert from 'node:assert/strict';
import {test} from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {neighbors} from './galaxy-sortie.mjs';
import {portById} from './port-services.mjs';

test('opening route uses linked systems and valid local berths, with increasing risk-based fees',()=>{
 const byId=new Map(missionDefinitions.map(m=>[m.id,m]));
 const steps=[['ch1-firing-line','governor','epsilon','new_harbor'],['ch1-mind-war','arrive','new_harbor','wayfarer'],['ch1-chrysalis','fetch','epsilon','wayfarer'],['ch2-geometry','edda','epsilon','new_harbor'],['ch2-coming-of-shadows','platform','epsilon','narn'],['ch2-twilight','declared','epsilon','narn'],['ch3-severed-dreams','after','epsilon','epsilon'],['ch3-ship-of-tears','intercept','epsilon','riftwatch'],['ch4-into-the-fire','lift','copper_exchange','coriana']];
 let previous=0;for(const [id,node,start,destination]of steps){const m=byId.get(id),stage=m.nodes[node];assert.equal(m.contact.systemId,start);assert.equal(stage.enterOnArrival??stage.objective.systemId,destination);assert.equal(portById.get(m.contact.portId)?.systemId,start);const q=[[start,0]],seen=new Set([start]);let distance;for(let i=0;i<q.length;i++){const [current,d]=q[i];if(current===destination){distance=d;break;}for(const next of neighbors[current]??[])if(!seen.has(next)){seen.add(next);q.push([next,d+1]);}}assert.notEqual(distance,undefined,id+' unreachable by linked gates');assert.ok(m.rewards.credits>previous,id+' fee should rise through escalating operational work');previous=m.rewards.credits;}
});

// 1.2 Mind War (P5): the ferry escort is a timed encounter whose raiders really attack the ferry once the escort arrives.
test('the Mind War ferry escort is a timed encounter whose raiders attack a passively escorted ferry',t=>{
 const region=createRegion(),world=region.get('new_harbor');addPilot(world,'p','Pilot');const p=world.pilots.get('p');p.legalId='p';Object.assign(p,{docked:true,portId:'harbor',x:0,y:0,z:0,speed:0});p.account.credits=1000;
 attachMissionRewardAdapter(region);region.missionOnline=new Set(['p']);const graph=initializeMissionSystem(region,missionDefinitions);graph.year=2258;graph.resolved=['ch1-firing-line'];
 assert.ok(missionOrder(region,p,{action:'accept',missionId:'ch1-mind-war',offerRevision:graph.worldRevision},missionDefinitions),graph.notice);const run=graph.runs.at(-1);
 for(const choiceId of ['fly','register'])assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions),graph.notice);
 assert.equal(run.node,'depart');assert.ok(missionDefinitions.find(m=>m.id==='ch1-mind-war').nodes.depart.timeout>0,'timed');
 const ferry=findMissionEntities(region,run,'quiet-ash')[0],raiders=findMissionEntities(region,run,'lane-raiders');assert.ok(ferry&&raiders.length===1);
 Object.assign(p,{docked:false,portId:null,x:ferry.x+300,y:ferry.y,z:ferry.z});const initial=ferry.hull+ferry.armor+ferry.shield;let damage;
 for(let tick=1;tick<=3600&&run.node==='depart';tick++){
  Object.assign(p,{x:ferry.x+300,y:ferry.y,z:ferry.z});tickRegion(region,1/30);advanceMissionSystem(region,1/30,missionDefinitions);
  if(damage===undefined&&ferry.hull+ferry.armor+ferry.shield<initial)damage=tick/30;
 }
 assert.notEqual(damage,undefined,'the raiders never threaten a passively escorted ferry');assert.ok(damage>=8,'the opening grace holds their fire first ('+damage+' s)');
 t.diagnostic('Controlled nonfiring escort: first ferry damage '+damage+' s, ending node '+run.node+'.');
});
