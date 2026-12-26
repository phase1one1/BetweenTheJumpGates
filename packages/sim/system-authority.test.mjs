import assert from 'node:assert/strict';
import test from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addPilot} from './flight.mjs';
import {contractIssuer,contractPorts,generateMissionContracts} from './mission-contracts.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {hostileNavy} from './npc-captains.mjs';
import {activeBelligerents} from './faction-war.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';
import {commissionNpcRoutes,member,transferFleetWaves,fleetMemberView,npcShipCount,shipBudgetFor} from './faction-fleet.mjs';
import {neighbors,systemProfiles} from './galaxy-sortie.mjs';
import {ensureStandingPatrols} from './fleet-ops.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {campaignAdvisory,campaignTraffic} from './campaign-era.mjs';

const surrender={'canon.narnSurrender':true};

test('all native Narn systems turn over and restore patrols across live changes',()=>{
  const region=createRegion(),ids=Object.keys(systemProfiles).filter(id=>systemProfiles[id].culture==='narn');
  assert.ok(ids.includes('narn')&&ids.length>1);
  const patrols=world=>world.fleetWaves.filter(w=>w.standing&&w.clashId===undefined&&!w.retired);
  const postAncients={'canon.ancientsDeparted':true};
  for(const [year,flags,faction] of [[2259,{},'narn'],[2259,surrender,'centauri'],[2260,{},'centauri'],[2261,postAncients,'narn']]){
    const delayed=new Set();
    for(const id of ids){
      const world=region.get(id);
      stampWorldWar(world,year,flags,false);ensureStandingPatrols(world);
      const active=patrols(world);
      assert.ok(active.every(w=>w.faction===faction),id+' '+year+' no opposing government patrol');
      if(year===2261 && !active.length)delayed.add(world);
      else assert.ok(active.some(w=>w.faction===faction),id+' '+year+' '+faction);
      for(const wave of world.fleetWaves.filter(w=>w.retired&&w.members.some(c=>c.withdrawal)))
        assert.match(fleetMemberView(world,wave.members.find(c=>c.withdrawal)).routeStatus,/^(Breaking off|Withdrawing to the jumpgate)/);
    }
    if(year!==2261)continue;
    region.missionGraph={year,flags,resolved:[],completed:[]};
    for(let step=0;step<480 && delayed.size;step++){
      tickRegion(region,.25);
      for(const world of delayed)if(patrols(world).length){
        assert.ok(patrols(world).every(w=>w.faction===faction));
        assert.ok(npcShipCount(world,{includeIncoming:true})<=shipBudgetFor(world.systemId,world.warLevel),world.systemId+' restored within its ship budget');
        delayed.delete(world);
      }
    }
    assert.deepEqual([...delayed].map(world=>world.systemId),[],'patrols restore within two minutes of liberation');
  }
});

test('scheduled Narn patrol visiting a neighbour retires when its home authority changes',()=>{
  const region=createRegion(),home=region.get('narn');
  let entry=[...region.values()].flatMap(world=>world.fleetWaves.map(wave=>({world,wave}))).find(({wave})=>wave.serviceHome==='narn'&&wave.contractId==='patrol');
  assert.ok(entry);
  const neighbor=region.get(neighbors.narn[0]);entry.world.fleetWaves=entry.world.fleetWaves.filter(w=>w!==entry.wave);neighbor.fleetWaves.push(entry.wave);
  stampWorldWar(home,2259,surrender,false);commissionNpcRoutes(region);
  assert.equal(entry.wave.retireAfter,entry.wave.crossings);
  assert.equal(fleetMemberView(neighbor,entry.wave.members[0]).routeStatus,'Withdrawing to the jumpgate');
  entry.wave.seconds=10000;transferFleetWaves(region);
  assert.ok(!neighbor.fleetWaves.includes(entry.wave));
  const replacement=[...region.values()].flatMap(w=>w.fleetWaves).find(w=>w.id===entry.wave.id);
  assert.ok(replacement&&replacement.faction==='centauri');
});

test('Narn advisory and inspection wing follow surrender rather than the year alone',()=>{
  const region=createRegion(),world=region.get('narn');region.missionGraph={year:2259,flags:{}};
  assert.equal(campaignAdvisory(region,'narn'),'');assert.deepEqual(campaignTraffic(region,world),[]);
  region.missionGraph.flags=surrender;assert.match(campaignAdvisory(region,'narn'),/Occupation/);
  assert.equal(campaignTraffic(region,world)[0].hullId,'sentri');
  region.missionGraph.year=2261;assert.match(campaignAdvisory(region,'narn'),/Occupation/);
  region.missionGraph.flags={...surrender,'canon.narnFreed':true};assert.equal(campaignAdvisory(region,'narn'),'');assert.deepEqual(campaignTraffic(region,world),[]);
});

test('native culture and live authority follow the surrender and liberation windows',()=>{
  assert.deepEqual(resolveSystemAuthority('narn',{year:2259}),{
    systemId:'narn',nativeCulture:'narn',authorityFaction:'narn',occupation:null
  });
  assert.deepEqual(resolveSystemAuthority('narn',{year:2259,flags:surrender}),{
    systemId:'narn',nativeCulture:'narn',authorityFaction:'centauri',
    occupation:{id:'centauri-narn-occupation',authority:'centauri',subject:'narn'}
  });
  assert.equal(resolveSystemAuthority('narn',{year:2260}).authorityFaction,'centauri');
  assert.equal(resolveSystemAuthority('narn',{year:2261,flags:surrender}).authorityFaction,'centauri');
  for(const flag of ['canon.narnFreed','canon.ancientsDeparted'])assert.equal(resolveSystemAuthority('narn',{year:2261,flags:{...surrender,[flag]:true}}).authorityFaction,'narn',flag);
  assert.equal(resolveSystemAuthority('narn',{year:2262,flags:surrender}).authorityFaction,'narn');
});

test('2.3 enter effects update live authority before the player selects declare or run',()=>{
  const region=createRegion(),world=region.get('epsilon');
  attachMissionRewardAdapter(region);
  region.missionOnline=new Set();
  for(let i=0;i<3;i++){
    const id='authority-pilot-'+i;addPilot(world,id,'Authority pilot '+i);
    const pilot=world.pilots.get(id);pilot.legalId='seat:'+id;
    Object.assign(pilot,{docked:true,portId:'station'});region.missionOnline.add(pilot.legalId);
  }
  const pilot=world.pilots.get('authority-pilot-0');
  const state=initializeMissionSystem(region,missionDefinitions);
  state.year=2259;state.resolved=missionDefinitions.filter(row=>row.id!=='ch2-twilight').map(row=>row.id);state.completed=[];
  const accepted=missionOrder(region,pilot,{action:'accept',missionId:'ch2-twilight',offerRevision:state.worldRevision},missionDefinitions);
  assert.ok(accepted,JSON.stringify({notice:state.notice,graphNotice:region.missionGraph.notice,hasPrereq:state.resolved.includes('ch2-coming-of-shadows'),year:state.year,port:pilot.portId,online:region.missionOnline.has(pilot.legalId)}));
  const run=state.runs.at(-1);
  assert.ok(missionOrder(region,world.pilots.get('authority-pilot-1'),{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions),state.notice);
  assert.equal(run.node,'crates');
  assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'load'},missionDefinitions),state.notice);
  assert.equal(run.node,'narnApproach');
  const objective=run.definitionSnapshot.nodes.narnApproach.objective;
  for(const current of region.values())current.pilots.delete(pilot.id);
  const narn=region.get('narn');narn.pilots.set(pilot.id,pilot);
  Object.assign(pilot,{x:objective.position[0],y:objective.position[1],z:objective.position[2],docked:false,portId:undefined});
  advanceMissionSystem(region,.05,missionDefinitions);
  assert.equal(run.node,'surrender');
  assert.equal(state.flags['canon.narnSurrender'],true,'the authored surrender enter effect has fired');
  tickRegion(region,.05);
  assert.equal(narn.belligerents.find(row=>row.kind==='occupation')?.a,'centauri');
  const patrols=narn.fleetWaves.filter(wave=>wave.standing&&!wave.clashId);
  assert.ok(patrols.some(wave=>wave.occupation&&wave.faction==='centauri'));
  assert.ok(patrols.filter(wave=>wave.faction==='narn').every(wave=>wave.retired));
  const oldRoute={id:'fleet-narn-service-legacy',faction:'narn',contractId:'patrol',crossings:1,members:[]};
  const relief={id:'relief-line',faction:'narn',contractId:'supply',crossings:0,members:[]};
  const civilian={id:'fleet-narn-service-civilian',faction:'civilian',contractId:'supply',crossings:0,members:[]};
  narn.fleetWaves.push(oldRoute,relief,civilian);tickRegion(region,.05);
  assert.equal(oldRoute.retireAfter,1,'legacy Narn navy route retires after its current visit');
  assert.equal(relief.retireAfter,undefined,'named relief charter is preserved');
  assert.equal(civilian.retireAfter,undefined,'ordinary civilian traffic is preserved');
  assert.equal(run.node,'surrender','authority changes before either choice is made');
});

test('occupation law protects authority patrols while treating native resistance as hostile',()=>{
  const region=createRegion(),world=region.get('narn');
  world.campaignYear=2260;
  world.belligerents=activeBelligerents(2260,surrender);
  assert.equal(hostileNavy(world,{kind:'patrol',fleetFaction:'centauri'}),false);
  assert.equal(hostileNavy(world,{kind:'patrol',fleetFaction:'narn'}),true);
});

test('new scheduled naval patrol charters use occupation control without changing supply charters',()=>{
  const region=createRegion();region.missionGraph={year:2260,flags:surrender};
  for(const world of region.values()){world.campaignYear=2260;world.belligerents=activeBelligerents(2260,surrender);}
  for(const world of region.values())world.fleetWaves=world.fleetWaves.filter(wave=>wave.serviceHome!=='narn');
  commissionNpcRoutes(region,false,true);
  const narnServices=[...region.values()].flatMap(world=>world.fleetWaves.filter(wave=>wave.serviceHome==='narn'));
  const patrols=narnServices.filter(wave=>wave.contractId==='patrol');
  assert.ok(patrols.length>0,'the real Narn service schedule includes a patrol charter');
  assert.ok(patrols.every(wave=>wave.faction==='centauri'));
  assert.ok(narnServices.some(wave=>wave.contractId==='supply'),'the schedule retains ordinary supply charters');
});

test('a cached pre-surrender patrol destination is revalidated before gate transfer',()=>{
  const region=createRegion(),source=region.get('gthar_approach');
  assert.ok(neighbors.gthar_approach.includes('narn'));
  source.campaignYear=2260;source.belligerents=activeBelligerents(2260,surrender);
  const wave={id:'fleet-gthar-approach-patrol-legacy',faction:'narn',contractId:'patrol',crossings:0,
    destinationSystemId:'narn',seconds:1000,members:[member('legacy-patrol','frazi','Narn patrol')],lane:0};
  source.fleetWaves.push(wave);
  transferFleetWaves(region);
  transferFleetWaves(region);
  assert.notEqual(wave.destinationSystemId,'narn','occupation authority rejects the stale cached Narn target');
  assert.ok(!region.get('narn').fleetWaves.includes(wave),'the ready patrol is rerouted or held across transfer passes');
});

test('government desks follow occupation control; the Narn relief desk stays independent',()=>{
  const flags=surrender,year=2259;
  const narnPort=contractPorts.find(port=>port.id==='narn-port');
  assert.equal(contractIssuer(narnPort,{year,flags}).id,'narn');
  const governmentDesk=contractIssuer({id:'test-government-desk',systemId:'narn'},{year,flags});
  assert.equal(governmentDesk.id,'centauri');
  assert.equal(governmentDesk.standing,'centauri');
  const board=generateMissionContracts('authority-test',year,0,{flags});
  const narnOffers=board.filter(def=>def.contact.portId==='narn-port');
  assert.ok(narnOffers.length>0,'the relief desk still has generated offers');
  assert.ok(narnOffers.every(def=>def.contract.issuer.id==='narn'));
});
