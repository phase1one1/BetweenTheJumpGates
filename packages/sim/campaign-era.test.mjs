import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion} from './regional.mjs';
import {applyMissionEffect} from './mission-scenarios.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {applyCampaignZones,campaignAdvisory,campaignTraffic,campaignYear,rangerCourierActive,shadowWarActive} from './campaign-era.mjs';

const atYear=(year,resolved=[])=>{const region=createRegion();region.missionGraph={year,flags:{},resolved,completed:[]};applyCampaignZones(region);return region;};
const flightOf=(region,id)=>region.get(id).campaignFlight?.name;

test('a world with no mission graph is in 2258 with no zone, flight or war',()=>{
  const region=createRegion();applyCampaignZones(region);
  assert.equal(campaignYear(region),2258);assert.equal(shadowWarActive(region),false);assert.equal(rangerCourierActive(region),false);
  assert.equal(region.get('epsilon').independentDispatch,false);assert.equal(region.get('markab').tradeRestricted,false);assert.equal(region.get('markab').dockingClosed,false);
  for(const [id,world] of region){assert.equal(world.campaignFlight,undefined,id);assert.equal(campaignAdvisory(region,id),'',id);}
});

test('campaign milestones set the current zones, ambient flights and advisories',()=>{
  const y59=atYear(2259);
  assert.equal(flightOf(y59,'narn'),undefined);assert.equal(campaignAdvisory(y59,'narn'),'');
  y59.missionGraph.flags['canon.narnSurrender']=true;applyCampaignZones(y59);
  assert.equal(flightOf(y59,'narn'),'Occupation inspection wing');assert.match(campaignAdvisory(y59,'narn'),/Occupation patrols/);
  assert.equal(y59.get('markab').tradeRestricted,false);assert.equal(y59.get('epsilon').independentDispatch,false);
  const y60=atYear(2260);
  assert.equal(y60.get('epsilon').independentDispatch,true);assert.equal(y60.get('markab').tradeRestricted,true);assert.equal(y60.get('markab').dockingClosed,false);
  assert.equal(flightOf(y60,'markab'),'Quarantine enforcement patrol');assert.equal(flightOf(y60,'narn'),'Occupation inspection wing');
  assert.match(campaignAdvisory(y60,'narn'),/Occupation patrols/);
  assert.match(campaignAdvisory(y60,'markab'),/medical quarantine/);assert.match(campaignAdvisory(y60,'epsilon'),/independently/);
  assert.equal(shadowWarActive(y60),true);assert.equal(rangerCourierActive(y60),true);
  const y61=atYear(2261);
  assert.equal(flightOf(y61,'narn'),'Occupation inspection wing');
  y61.missionGraph.flags={...y61.missionGraph.flags,'canon.narnFreed':true};applyCampaignZones(y61);assert.equal(flightOf(y61,'narn'),undefined);
  assert.equal(campaignAdvisory(y61,'narn'),'');
  assert.equal(y61.get('markab').dockingClosed,true);assert.equal(flightOf(y61,'markab'),undefined);assert.match(campaignAdvisory(y61,'markab'),/Docking remains closed/);
  assert.equal(shadowWarActive(y61),true);assert.equal(shadowWarActive(atYear(2261,['ch4-into-the-fire'])),false);assert.equal(shadowWarActive(atYear(2261,['campaign-giants'])),false,'a save that finished the retired Giants mission keeps the war over');
  const y62=atYear(2262);
  assert.equal(flightOf(y62,'narn'),'Reconstruction freight escort');assert.equal(flightOf(y62,'sol'),'Mars relief escort');
  assert.match(campaignAdvisory(y62,'sol'),/lifted/);assert.equal(campaignAdvisory(y62,'epsilon'),'');assert.equal(shadowWarActive(y62),false);assert.equal(rangerCourierActive(y62),true);
  assert.equal(campaignTraffic(y62,y62.get('sol'))[0].id,'sol-campaign-flight');
});

test('the year effect from a mission moves the zones with the graph, and the graph is the only place the year lives',()=>{
  const region=createRegion();initializeMissionSystem(region,missionDefinitions);
  assert.equal(region.missionGraph.year,2258);assert.equal(Object.hasOwn(region,'spine'),false);
  const run={id:'era-test',members:[],receipts:[],actor:'nobody'};
  applyMissionEffect(region,region.missionGraph,run,{type:'year',value:2260},'era:0');
  assert.equal(campaignYear(region),2260);assert.equal(region.get('epsilon').independentDispatch,true);assert.equal(region.get('markab').tradeRestricted,true);
  applyMissionEffect(region,region.missionGraph,run,{type:'year',value:2258},'era:1');
  assert.equal(campaignYear(region),2260,'the year never moves backward');
});
