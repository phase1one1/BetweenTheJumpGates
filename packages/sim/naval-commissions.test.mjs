import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {describeLoadout,navalShipSales,testShipSales} from './flight-content.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {advanceMissionSystem,initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {newRegion,place} from './mission-autoplay-support.mjs';
import {serviceOrder} from './port-services.mjs';
import {licenseLevel,exchangePrice} from './faction-duty.mjs';
import {tradeCredit} from './ship-shop.mjs';
import {prizeValue} from './prize-hulls.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {gatePoint,gateStop} from './mission-routes.mjs';
import {locate,requestJump,tickRegion} from './regional.mjs';

function setup(year=2258,flags={}){
  const region=newRegion(),world=region.get('epsilon');
  addPilot(world,'captain','Captain');
  addPilot(world,'helper','Helper');
  const pilot=world.pilots.get('captain'),helper=world.pilots.get('helper');
  pilot.account.credits=100000;
  const definitions=generateMissionContracts('fleet-qualification-tests',year,0,{flags});
  const graph=initializeMissionSystem(region,definitions);
  Object.assign(graph,{year,flags});
  let orderId=0;
  return {region,pilot,helper,graph,definitions,
    dock:(systemId,portId=systemId+'-port')=>place(region,pilot,systemId,{portId}),
    order:(systemId,action,hullId)=>serviceOrder(pilot,{id:++orderId,action,hullId},region.get(systemId)),
    view:()=>missionSystemView(region,pilot,definitions),
    accept:missionId=>missionOrder(region,pilot,{action:'accept',missionId,offerRevision:region.missionGraph.worldRevision},definitions),
  };
}

test('naval orders require the local yard, a permanent faction qualification, live standing and credits',()=>{
  assert.equal(navalShipSales.length,15);
  for(const sale of navalShipSales){
    const game=setup(),{pilot,order,dock}=game;
    const system=sale.ports[0].slice(0,-'-port'.length),starting=pilot.account.credits;
    Object.assign(pilot.account,{missionStanding:{[sale.faction]:sale.minStanding-1},missionLicenses:{[sale.vendor]:sale.level}});
    dock(system);
    order(system,'buyFleetHull',sale.hullId);
    assert.match(pilot.account.receipt,/standing/);
    assert.equal(pilot.account.credits,starting);
    pilot.account.missionStanding[sale.faction]=sale.minStanding;
    pilot.account.missionLicenses={[system]:4};
    order(system,'tradeHull',sale.hullId);
    assert.match(pilot.account.receipt,/speak to/i);
    pilot.account.missionLicenses[sale.vendor]=sale.level;
    dock('epsilon','station');
    order('epsilon','buyFleetHull',sale.hullId);
    assert.equal(pilot.account.parkedShips?.length??0,0);
    assert.equal(pilot.account.credits,starting);
    dock(system);
    pilot.account.credits=exchangePrice(pilot,sale)-1;
    order(system,'buyFleetHull',sale.hullId);
    assert.match(pilot.account.receipt,/Insufficient credits/);
    pilot.account.credits=starting;
    order(system,'buyFleetHull',sale.hullId);
    const [parked]=pilot.account.parkedShips;
    assert.equal(parked.loadoutId,sale.loadoutId);
    assert.equal(parked.hull,describeLoadout(sale.loadoutId).hull.hull);
    assert.equal(pilot.account.credits,starting-exchangePrice(pilot,sale));
    pilot.account.missionStanding[sale.faction]=0;
    serviceOrder(pilot,{id:20,action:'switchHull',shipId:parked.id},game.region.get(system));
    assert.equal(pilot.hullId,sale.hullId);
    assert.equal(pilot.account.missionLicenses[sale.vendor],sale.level);
  }
});

test('Minbari qualifications award each licence and permit the corresponding naval orders',()=>{
  const game=setup(),{pilot,region,definitions}=game;
  for(const [level,standing,hull] of [[2,75,'torotha'],[4,90,'tinashi']]){
    game.dock('minbar');
    pilot.account.missionStanding={minbari:standing};
    const offer=game.view().offers.find(row=>row.contact.name==='Warleader Dureth'&&row.id.endsWith('-naval-'+level));
    assert.ok(offer,`Minbari level ${level} offer`);
    assert.ok(game.accept(offer.id),region.missionGraph.notice);
    const run=region.missionGraph.runs.at(-1);
    if(level===2){
      const destination=run.definitionSnapshot.nodes.carry.objective;
      place(region,pilot,destination.systemId,{portId:destination.portId});
      advanceMissionSystem(region,1,definitions);
    }else{
      const route=run.definitionSnapshot.contract.route;
      const step=()=>{advanceMissionSystem(region,1/30,definitions);tickRegion(region,1/30);};
      for(let i=0;i<route.length-1;i++){
        const from=route[i],to=route[i+1],ward=findMissionEntities(region,run,'relief')[0];
        const stop=gateStop(from),gate=gatePoint(from);
        Object.assign(ward,{x:stop[0],y:stop[1],z:stop[2],missionStop:{arrived:true,left:0,done:true}});// its call at the station is over
        place(region,pilot,from,{position:[gate[0]+40,gate[1],gate[2]-700]});
        requestJump(locate(region,pilot.id),pilot.id,{destination:to});
        for(let n=0;n<30*60&&run.node==='leg'+i&&run.stage==='active';n++)step();
        assert.equal(run.node,'leg'+(i+1),'ward and pilot complete the gate transit');
      }
      for(let n=0;n<30*10;n++)step();
      const ward=findMissionEntities(region,run,'relief')[0],objective=run.definitionSnapshot.nodes[run.node].objective;
      Object.assign(ward,{x:objective.destination[0],y:objective.destination[1],z:objective.destination[2],missionStop:{arrived:true,left:0,done:true}});
      place(region,pilot,objective.systemId,{position:[ward.x+60,ward.y,ward.z]});
      for(let n=0;n<30*5&&run.stage==='active';n++)step();
    }
    assert.equal(run.stage,'success',region.missionGraph.notice);
    assert.equal(pilot.account.missionLicenses['naval:minbari'],level);
    game.dock('minbar');
    game.order('minbar','buyFleetHull',hull);
    assert.ok(pilot.account.parkedShips.some(ship=>ship.loadoutId===hull+'-fleet'),pilot.account.receipt);
  }
  game.order('minbar','buyFleetHull','sharlin');
  assert.match(pilot.account.receipt,/standing/);
  pilot.account.missionStanding.minbari=100;
  game.order('minbar','buyFleetHull','sharlin');
  assert.ok(pilot.account.parkedShips.some(ship=>ship.loadoutId==='sharlin-fleet'),pilot.account.receipt);
});

test('commission offers use local contacts, require their own earlier qualification and stay off Contracts',()=>{
  const game=setup(),{pilot,definitions}=game;
  for(const {systemId,portId} of definitions.filter(row=>row.contract.navalQualification===2).map(row=>row.contact)){
    game.dock(systemId,portId);
    const first=definitions.find(row=>row.contact.portId===portId&&row.contract.navalQualification===2);
    const advanced=definitions.find(row=>row.contact.portId===portId&&row.contract.navalQualification===4);
    const {vendor}=first.rewards.licenses[0],faction=first.requirements.standing.faction;
    pilot.account.missionStanding={[faction]:74};
    assert.ok(!game.view().offers.some(row=>row.id===first.id));
    pilot.account.missionStanding[faction]=75;
    assert.ok(game.view().venue.cast.some(row=>row.name===first.contact.name&&row.reason==='has work'));
    assert.ok(game.view().offers.some(row=>row.id===first.id&&row.eligible));
    assert.ok(!game.view().contracts.some(row=>row.id===first.id));
    pilot.account.missionStanding[faction]=90;
    pilot.account.missionLicenses={[systemId]:4};
    assert.ok(!game.view().offers.some(row=>row.id===advanced.id));
    assert.equal(game.accept(advanced.id),false);
    pilot.account.missionLicenses[vendor]=2;
    pilot.account.missionStanding[faction]=89;
    assert.ok(!game.view().offers.some(row=>row.id===advanced.id));
    pilot.account.missionStanding[faction]=90;
    assert.ok(game.view().offers.some(row=>row.id===advanced.id&&row.eligible));
    assert.ok(!game.view().offers.some(row=>row.id===first.id));
  }
});

test('a completed Narn relief assignment awards only its accepting pilot and opens a real purchase',()=>{
  const game=setup(),{pilot,helper,region,definitions}=game;
  game.dock('narn');
  place(region,helper,'narn',{portId:'narn-port'});
  pilot.account.missionStanding={narn:75};
  const first=game.view().offers.find(row=>row.id.includes('-naval-2'));
  assert.ok(game.accept(first.id),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1),destination=run.definitionSnapshot.nodes.carry.objective;
  const join={action:'helpAndTrack',runId:run.id,runRevision:run.revision};
  assert.ok(missionOrder(region,helper,join,definitions));
  assert.equal(pilot.account.missionCargo.name,'Sealed relief stores');
  place(region,pilot,destination.systemId,{portId:destination.portId});
  place(region,helper,destination.systemId,{portId:destination.portId});
  advanceMissionSystem(region,1,definitions);
  assert.equal(run.stage,'success',region.missionGraph.notice);
  assert.deepEqual(pilot.account.missionLicenses,{'naval:narn':2});
  assert.deepEqual(pilot.account.missionResult.licenses,[{vendor:'naval:narn',level:2}]);
  assert.equal(licenseLevel({missionLicenses:pilot.account.missionLicenses},'narn'),0,'a naval licence is never the Frazi’s');
  assert.equal(helper.account.missionLicenses?.['naval:narn'],undefined);
  assert.equal(helper.account.missionResult.licenses.length,0);
  game.dock('narn');
  game.order('narn','buyFleetHull','thentus');
  assert.equal(pilot.account.parkedShips[0].loadoutId,'thentus-fleet');
});

test('occupation pauses naval new construction and liberation reopens orders',()=>{
  for(const [year,flags] of [[2259,{'canon.narnSurrender':true}],[2260,{}]]){
    const game=setup(year,flags),{pilot,graph}=game;
    game.dock('narn');
    pilot.account.missionStanding={narn:100};
    const relief=game.view().offers.find(row=>row.contact.role==='Resistance liaison');
    assert.match(relief.premise,/resistance/i);
    pilot.account.missionLicenses={'naval:narn':4};
    game.order('narn','buyFleetHull','gquan');
    assert.match(pilot.account.receipt,/occupation/);
    graph.year=2262;
    game.order('narn','buyFleetHull','gquan');
    assert.equal(pilot.account.parkedShips[0].loadoutId,'gquan-fleet');
  }
  const {pilot,graph,dock,order}=setup(2261);
  dock('sol');
  Object.assign(pilot.account,{missionStanding:{earth:100},missionLicenses:{'naval:earth':4}});
  order('sol','buyFleetHull','omega');
  assert.match(pilot.account.receipt,/EarthGov/);
  graph.flags['canon.earthLiberated']=true;
  order('sol','buyFleetHull','omega');
  assert.equal(pilot.account.parkedShips[0].loadoutId,'omega-fleet');
});

test('an unlisted prize has condition-adjusted trade value but can only be ordered in Test mode',()=>{
  const sale=testShipSales.find(row=>row.hullId==='bulk-freighter');
  const game=setup(),{pilot,region}=game;
  game.dock('epsilon','station');
  game.order('epsilon','buyFleetHull',sale.hullId);
  assert.equal(pilot.account.parkedShips?.length??0,0);
  assert.match(pilot.account.receipt,/unavailable/);
  region.get('epsilon').testMode=true;
  game.order('epsilon','buyFleetHull',sale.hullId);
  assert.equal(pilot.account.parkedShips[0].loadoutId,sale.loadoutId);
  assert.equal(pilot.account.credits,100000);
  assert.equal(tradeCredit({hullId:sale.hullId,hull:25,maxHull:100}),Math.floor(prizeValue(sale.hullId)/8));
});
