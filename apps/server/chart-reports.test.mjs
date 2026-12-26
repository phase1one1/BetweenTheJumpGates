import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {applyMissionEffect} from '../../packages/sim/mission-effects.mjs';
import {chartReports} from '../client/chart-alerts.mjs';
import {addLocalEffect,recordIncidentEffect,securityEffectProblem} from '../../packages/sim/local-effects.mjs';
import {systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';
import {systemStanceFor} from './mission-engine.mjs';
import {commodityRows,commodityTotal} from '../../packages/sim/market-quotes.mjs';
import {commercialContext} from '../../packages/sim/commercial-terms.mjs';
import {effectivePrices} from '../../packages/sim/war-economy.mjs';
import {observeBerth} from '../../packages/sim/port-intel.mjs';

test('trusted dispatch reports a real stock deficit only for an observed and open market',()=>{
  const region=createRegion();initializeMissionSystem(region,[]);
  const world=region.get('sol'),account={missionStanding:{earth:40},portIntel:{}};
  const site=world.sites.find(s=>s.kind==='port'&&commodityRows(s.id).length);
  const row=commodityRows(site.id)[0];
  ((world.marketStock??={})[site.id]??={})[row.id]=0;
  const read=()=>systemStanceFor(region,{account},'sol').sol.report?.market;
  assert.equal(read(),undefined);
  account.portIntel[site.id]={systemId:'sol'};
  world.tick+=150;
  assert.ok(read()?.includes(row.name));
  account.missionStanding.earth=39;
  assert.equal(read(),undefined);
  account.missionStanding.earth=40;world.tradeRestricted=true;
  assert.equal(read(),undefined);
});

test('fleet alerts are reserved for trusted observers and numbers for allies',()=>{
  const region=createRegion();initializeMissionSystem(region,[]);
  const world=region.get('sol');
  world.clash={phase:'live',sides:['earth','rangers']};
  const read=earth=>systemStanceFor(region,{account:{missionStanding:{earth}}},'sol').sol.report;
  assert.equal(read(15).battle,undefined);
  assert.equal(read(40).battle,true);
  assert.equal(read(40).strength,undefined);
  assert.ok(read(75).strength>0);
  world.clash.authored=true;
  assert.equal(read(75).battle,undefined);
});

test('chart warns about denied berths before a first visit, including the exact enemy threshold',()=>{
  const region=createRegion();initializeMissionSystem(region,[]);
  const pilot={account:{missionStanding:{earth:-59}}};
  const forecast=()=>systemStanceFor(region,pilot,'epsilon');
  assert.equal(forecast().sol.berthDenied,undefined);
  pilot.account.missionStanding.earth=-60;
  assert.equal(forecast().sol.berthDenied,true);
  assert.equal(forecast().epsilon?.berthDenied,undefined);
  pilot.account.missionStanding.centauri=-60;
  region.missionGraph.year=2260;
  assert.equal(forecast().narn.berthDenied,true);
  region.missionGraph.year=2261;
  assert.equal(forecast().narn.berthDenied,true,'still occupied');
  region.missionGraph.flags['canon.narnFreed']=true;
  assert.equal(forecast().narn?.berthDenied,undefined);
});

test('all Narn rings use the occupying patrol at the alliance threshold, then recover at liberation',()=>{
  const region=createRegion();initializeMissionSystem(region,[]);
  const pilot={account:{missionStanding:{narn:40}}};
  const ids=Object.keys(systemProfiles).filter(id=>systemProfiles[id].culture==='narn');
  assert.equal(ids.length,4);
  for(const [year,surrender,hostile,freed=false] of [[2259,false,false],[2259,true,true],[2260,false,true],[2261,true,true],[2261,true,false,true]]){
    region.missionGraph.year=year;Object.assign(region.missionGraph.flags,{'canon.narnSurrender':surrender,'canon.narnFreed':freed});
    const chart=systemStanceFor(region,pilot,'narn');
    for(const id of ids){
      assert.equal(chart[id].stance,hostile?'hostile':'friendly',id);
      assert.equal(chart[id].occupier,hostile?'centauri':undefined);
      if(hostile)assert.match(chart[id].reason,/Centauri.*Narn/);
    }
    assert.equal(!!chart.narn.report,!hostile);
  }
});

test('allied dispatches cover only known public places, expire with eligibility and never name traffic',()=>{
  const region=createRegion();initializeMissionSystem(region,[]);
  const account={missionStanding:{earth:14},portIntel:{s:{systemId:'sol'},r:{systemId:'zhadum'}}};
  const report=()=>systemStanceFor(region,{account},'epsilon');
  const sol=region.get('sol');
  sol.raiders=[{name:'Private target',hull:20}];
  assert.equal(report().sol?.report,undefined);
  account.missionStanding.earth=15;
  assert.deepEqual(report().sol.report,{navy:'earth',raiders:true,patrol:true});
  assert.equal(report().proxima?.report,undefined);
  assert.equal(report().zhadum,undefined);
  assert.doesNotMatch(JSON.stringify(report()),/Private target/);
  sol.raiders=[];sol.tick+=150;
  assert.equal(report().sol.report.raiders,false);
  account.attackedFactions={earth:10};
  assert.equal(report().sol.report,undefined);
  assert.equal(systemStanceFor(region,{account:{missionStanding:{earth:40}}},'proxima').sol?.report,undefined);
});

test('known local relief expires and stacks without sharing mission identifiers',()=>{
  const region=createRegion();initializeMissionSystem(region,[]);
  const graph=region.missionGraph,read=()=>systemStanceFor(region,{account:{}},'epsilon');
  addLocalEffect(graph,{systemId:'epsilon',type:'security',level:1});
  addLocalEffect(graph,{systemId:'sol',type:'security',level:1});
  const price={type:'price',systemId:'epsilon',commodityId:'food',commodityName:'Food',multiplier:.9,runId:'secret'};
  addLocalEffect(graph,price);addLocalEffect(graph,price);
  const {changes}=read().epsilon;
  graph.localEffects.push({systemId:'epsilon',type:'security',level:0,untilEpoch:1,untilClock:30,incident:{id:'battle',headline:'Patrol withdrew'}});
  assert.deepEqual(read().epsilon.changes,changes,'a news-only report does not reset an unrelated forecast');
  assert.equal(changes.security,1);
  assert.deepEqual(changes.prices,[{name:'Food',pct:-19}]);
  assert.equal(read().sol?.changes,undefined);
  assert.doesNotMatch(JSON.stringify(read()),/secret/);
  graph.contractEpoch=(graph.contractEpoch??0)+changes.next;
  assert.equal(read().epsilon?.changes,undefined);
});

test('a mission can change the security of a system until the year ends',()=>{
  const region=createRegion();initializeMissionSystem(region,[]);
  const graph=region.missionGraph,run={id:'r',receipts:[],members:[],groups:{}},effect={type:'security',systemId:'epsilon',level:2,until:'year'};
  const read=()=>systemStanceFor(region,{account:{}},'epsilon').epsilon?.changes;
  applyMissionEffect(region,graph,run,effect,'one');applyMissionEffect(region,graph,run,effect,'one');
  assert.equal(graph.localEffects.length,1,'once per receipt');assert.match(run.effectText,/patrols until the year ends/);
  graph.contractEpoch=50;region.missionGraph=JSON.parse(JSON.stringify(graph));
  assert.deepEqual(read(),{security:2,prices:[]});
  assert.match(chartReports({changes:read()}).join(),/More patrols expected\. Lasts until the year ends\./);
  region.missionGraph.year++;assert.equal(read(),undefined);
  assert.equal(securityEffectProblem(effect),null);
  for(const bad of [{level:0},{level:4},{level:1.5},{until:'always'}])assert.ok(securityEffectProblem({...effect,...bad}));
});

test('public shortage reports reach the next gate, with live bids only at trusted pilots’ observed markets',()=>{
  const region=createRegion();initializeMissionSystem(region,[]);
  const world=region.get('sol'),graph=region.missionGraph,commodityId='medical-supplies';
  const account={missionStanding:{earth:40},portIntel:{}};
  const pilot={account};
  const site=world.sites.find(site=>site.kind==='port'&&commodityRows(site.id).some(row=>row.id===commodityId));
  const effect=recordIncidentEffect(graph,'sol',{id:'private-incident-id',headline:'Clinic shipment lost',body:'12 lots remain outstanding.'},
    {type:'price',commodityId,commodityName:'Medical supplies',multiplier:1.25,relief:{total:12,remaining:12,premium:.25}});
  const supply=(origin='proxima')=>systemStanceFor(region,pilot,origin).sol?.supplies?.[0];
  assert.deepEqual(supply(),{id:commodityId,name:'Medical supplies',status:'shortage',remaining:12});
  assert.equal(supply('epsilon'),undefined);
  assert.doesNotMatch(JSON.stringify(supply()),/private-incident-id/);
  const originalPrices=world.missionPrices;
  world.missionPrices={[commodityId]:2};
  assert.equal(systemStanceFor(region,pilot,'sol').sol.changes?.prices?.length??0,0,'a capped market must not advertise a phantom premium');
  world.missionPrices=originalPrices;
  Object.assign(pilot,{portId:site.id,docked:true});
  observeBerth(world,pilot,1);
  pilot.docked=false;
  const currentBid=()=>commodityTotal(commodityRows(site.id,world.marketStock?.[site.id],effectivePrices(world),
    undefined,commercialContext(account,site.id,'sol',world)).find(row=>row.id===commodityId),'sell',1);
  const firstBid=supply().quote.bid;
  assert.equal(supply().quote.portId,site.id);
  assert.equal(firstBid,currentBid());
  effect.relief.remaining=3;
  effect.multiplier=1.0625;
  assert.equal(supply().remaining,3);
  assert.equal(supply().quote.bid,currentBid());
  assert.ok(supply().quote.bid<firstBid,'updates within the same traffic sample');
  account.missionStanding.earth=39;
  assert.equal(supply().quote,undefined);
  account.missionStanding.earth=40;
  world.tradeRestricted=true;
  assert.equal(supply().quote,undefined);
  world.tradeRestricted=false;
  site.destroyed=true;
  assert.equal(supply().quote,undefined);
  site.destroyed=false;
  effect.relief.remaining=0;
  effect.multiplier=1;
  assert.deepEqual(supply(),{id:commodityId,name:'Medical supplies',status:'restored',remaining:0});
  graph.clock=effect.untilClock;
  assert.equal(supply(),undefined);
});
