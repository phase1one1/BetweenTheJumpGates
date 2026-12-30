import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {portById,portApproach,ports,serviceOrder} from './port-services.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {groundLookView,groundLooks,openPort} from './ground-look.mjs';
import {districtNeeds,groundSites,setDistrict,siteDistricts} from './ground-districts.mjs';
import {stationBodies} from './station-bodies.mjs';
import {kiloLayout} from './kilo-site.mjs';
import {siteBoxes} from './site-layouts.mjs';
import {planetBody} from './planet-flight.mjs';

const portId='narn-surface',site=groundSites[portId];
function landed(flags={},year=2261){
  const region=createRegion();initializeMissionSystem(region,[]);
  Object.assign(region.missionGraph,{year,flags:{...region.missionGraph.flags,...flags}});
  const world=region.get('narn');addPilot(world,'one','One');const pilot=world.pilots.get('one');
  Object.assign(pilot,{docked:true,portId,cargoCapacity:60});
  const order=fields=>{serviceOrder(pilot,{id:pilot.account.lastOrder+1,...fields},world);return pilot.account.receipt;};
  return {region,world,pilot,order,graph:region.missionGraph,look:()=>groundLookView(region,world)?.groundLook};
}
const fill=(game,district)=>{for(const [id,count] of districtNeeds(game.graph,portId,district)){(game.pilot.account.commodityCargo??={})[id]=count;game.order({action:'rebuild',districtId:district.id,commodityId:id,quantity:count});}};

test('Narn stands before the war, is held by the Centauri after the surrender, and can be rebuilt once it is free',()=>{
  assert.equal(landed({},2258).look(),undefined);
  const held=landed({'canon.narnSurrender':true},2259).look();
  assert.equal(held.look,'occupied');assert.ok(held.districts.every(row=>row.state==='ruined'&&!row.needs));
  const free=landed({'canon.narnSurrender':true,'canon.narnFreed':true}).look();
  assert.equal(free.look,'ruined');assert.ok(free.districts.every(row=>row.needs));
  assert.equal(landed({},2262).look().look,'ruined','a campaign that never flew the story has a free Narn in 2262');
});

test('goods handed over are paid for, count for every pilot, and finish a district once',()=>{
  const game=landed({'canon.narnFreed':true}),district=site.districts[0],[[id,need]]=Object.entries(district.goods),{account}=game.pilot;
  account.commodityCargo={[id]:need+2};const before=account.credits;
  assert.match(game.order({action:'rebuild',districtId:district.id,commodityId:id,quantity:need+1}),/changed/);
  assert.equal(account.credits,before,'more than is needed is refused');
  game.order({action:'rebuild',districtId:district.id,commodityId:id,quantity:1});
  assert.equal(account.credits,before+site.pay[id]);assert.equal(account.commodityCargo[id],need+1);
  assert.equal(game.look().districts[0].needs[id],need-1);
  fill(game,district);
  assert.equal(game.look().districts[0].state,'repaired');assert.equal(account.missionStanding.narn,site.standing);
  assert.match(game.order({action:'rebuild',districtId:district.id,commodityId:id,quantity:1}),/does not need/);
  assert.equal(account.missionStanding.narn,site.standing);
  assert.deepEqual(JSON.parse(JSON.stringify(game.graph.groundWorks)),game.graph.groundWorks);
});

test('nothing can be handed over while the city is occupied, or anywhere that has no districts',()=>{
  const game=landed({'canon.narnSurrender':true},2259),district=site.districts[0],id=Object.keys(district.goods)[0];
  game.pilot.account.commodityCargo={[id]:3};
  assert.match(game.order({action:'rebuild',districtId:district.id,commodityId:id,quantity:1}),/does not need/);
  game.pilot.portId='narn-port';
  assert.match(game.order({action:'rebuild',districtId:district.id,commodityId:id,quantity:1}),/Nobody here/);
  assert.equal(game.pilot.account.commodityCargo[id],3);
});

test('the market, the kitchen and the council board open with their districts',()=>{
  const game=landed({'canon.narnFreed':true}),open=()=>Object.keys(openPort(portById.get(portId),game.look()).services).sort();
  const boards=()=>generateMissionContracts('seed',2261,0,{flags:game.graph.flags,graph:game.graph}).filter(row=>row.contact.portId===portId).length;
  const buy=()=>game.order({action:'buyCommodity',portId,commodityId:'preserved-food',quantity:1,stock:25,quoteTotal:undefined});
  assert.deepEqual(open(),[]);assert.equal(boards(),0);assert.match(buy(),/declined/);
  for(const district of site.districts)fill(game,district);
  assert.deepEqual(open(),['bar','market','missions']);assert.ok(boards()>=3,'the council posts work');
  const held=game.pilot.account.commodityCargo['preserved-food']??0;buy();assert.equal(game.pilot.account.commodityCargo['preserved-food'],held+1,game.pilot.account.receipt);
  assert.deepEqual(Object.keys(openPort(portById.get('narn-port'),game.look()).services),Object.keys(portById.get('narn-port').services),'other ports are never closed');
});

test('every landing reads differently as the city comes back',()=>{
  const game=landed({'canon.narnFreed':true}),said=[game.look().arrivalReport];
  for(const district of site.districts){fill(game,district);said.push(game.look().arrivalReport);}
  assert.deepEqual(said,site.arrivals);
});

test('damage undoes work, and clearing a record leaves nothing behind',()=>{
  const game=landed({},2258),{id}=siteDistricts(portId)[1];
  assert.equal(setDistrict(game.graph,portId,id,'burning'),true);assert.equal(game.look().districts[1].state,'burning');assert.equal(game.look().districts[1].needs,undefined);
  setDistrict(game.graph,portId,id,'ruined');assert.ok(game.look().districts[1].needs);
  setDistrict(game.graph,portId,id,'whole');assert.equal(game.look(),undefined);
  assert.equal(setDistrict(game.graph,portId,'nowhere','ruined'),false);
});

test('the buildings of every landing site stay below the lowest flight, clear of the way down to the pad',()=>{
  const built=ports.filter(port=>port.kind==='planet'&&port.id!=='surface').map(port=>[port.id,stationBodies({systemId:port.systemId,sites:[portApproach(port)]})[0].boxes]);
  assert.ok(Object.keys(groundSites).every(id=>built.some(([port])=>port===id)));
  for(const [id,boxes] of [...built,['refuge',siteBoxes.circle()]]){
    const {pad}=kiloLayout;
    for(const box of boxes){
      assert.ok(box.y+box.hy<planetBody.clearance,id);
      if(box.y+box.hy>pad.deck+1)assert.ok(Math.hypot(Math.max(0,Math.abs(box.x-pad.x)-box.hx),Math.max(0,Math.abs(box.z-pad.z)-box.hz))>pad.radius,id+' '+JSON.stringify(box));
    }
  }
  assert.ok(groundLooks.length);
});
