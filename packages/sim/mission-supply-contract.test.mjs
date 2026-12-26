import assert from 'node:assert/strict';
import {test} from 'node:test';
import {missionDefinitions as authored} from '../../content/missions/index.mjs';
import {generateMissionContracts,contractBrief} from './mission-contracts.mjs';
import {briefProblems,spoilerProblems} from './mission-brief.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {portById} from './port-services.mjs';
import {contractPorts,goodsSoldAt,knownSeller,supplyCost,goodsText,SUPPLY_REACH} from './contract-supply.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {commodityOrder,commodityRows} from './commodity-market.mjs';
import {effectivePrices} from './war-economy.mjs';
import {recordIncidentEffect} from './local-effects.mjs';
import {activeIncidentRelief,receiveIncidentRelief} from './incident-relief.mjs';
import {place} from './mission-autoplay-support.mjs';

const decks=[];
for(const seed of ['guide','supply-a','supply-b','supply-c'])for(const year of [2258,2262])for(let epoch=0;epoch<12;epoch++)decks.push(...generateMissionContracts(seed,year,epoch));
const supplies=decks.filter(def=>def.id.startsWith('contract-supply-'));

test('supply orders are generated on a rotation, deterministically, at ports with a market',()=>{
  assert.ok(supplies.length>=8);
  assert.ok(generateMissionContracts('guide',2258,1).some(def=>def.id.startsWith('contract-supply-')),'epoch 1 carries a supply order');

  assert.deepEqual(generateMissionContracts('guide',2258,4),generateMissionContracts('guide',2258,4));
  const systems=new Set(),goods=new Set();
  for(const def of supplies){
    const node=def.nodes.supply,item=node.objective;
    assert.equal(item.type,'supply');assert.equal(node.timeout,1800);assert.equal(node.onFailure,'failure');assert.equal(node.onSuccess,'success');
    assert.equal(def.kind,'contract');assert.equal(def.policyVersion,2);
    const contact=def.contract.relationship;
    assert.equal(def.concurrencyKey,contact?'contact-work:'+contact:'work:'+def.id);
    if(contact)assert.equal(def.offer.approach,'person','private supply is offered via its contact');
    assert.equal(item.systemId,def.contact.systemId);assert.equal(item.portId,def.contact.portId);
    assert.ok(portById.get(item.portId)?.services.market,def.id+' receives at a port with a market');
    assert.ok(item.commodityId==='ore'||commodities.goods[item.commodityId],item.commodityId);
    assert.ok(Number.isSafeInteger(item.quantity)&&item.quantity>=2&&item.quantity<=5);
    // Up to 3 units of a regional specialty (about 180 cr a unit) times war-zone route risk: the ceiling covers the goods' cost.
    assert.ok(def.rewards.credits>=60&&def.rewards.credits<=1200,def.id+' pays '+def.rewards.credits);
    systems.add(item.systemId);goods.add(item.commodityId);
  }
  assert.ok(systems.size>=3&&goods.size>=4,'ports and commodities vary');
  const privateSupply=supplies.filter(def=>def.contract.relationship==='ha_rin');
  assert.ok(new Set(privateSupply.map(def=>def.id)).size>1,'clinic postings rotate');
  assert.deepEqual([...new Set(privateSupply.map(def=>def.concurrencyKey))],['contact-work:ha_rin'],'clinic postings keep a single operation slot across rotations');
  for(const seed of ['guide','supply-a','supply-b'])for(let epoch=0;epoch<12;epoch++)assert.doesNotThrow(()=>validateMissionDefinitions([...authored,...generateMissionContracts(seed,2258,epoch)]));
});
test('a supply order pays more than the goods cost at any seller in reach',()=>{
  for(const def of supplies){
    const item=def.nodes.supply.objective,goods=supplyCost(portById.get(item.portId),item.commodityId,item.quantity,{year:def.contract.relationshipChapter+2257,flags:{}});
    assert.ok(def.rewards.credits>goods.dearest,def.id+' is worth the trip');
    if(item.commodityId!=='ore')assert.ok(goods.jumps<=SUPPLY_REACH);
  }
});
test('the supply brief is templated, valid, names the order and carries no spoiler',()=>{
  for(const def of supplies){
    assert.deepEqual(briefProblems(def.brief),[],def.id);assert.deepEqual(spoilerProblems(def),[],def.id);
    assert.deepEqual(def.brief,contractBrief(def));
    assert.deepEqual(def.brief.risks,['time-pressure']);assert.equal(def.brief.recommend,undefined);
    const item=def.nodes.supply.objective;
    assert.ok((def.brief.job+def.brief.success).includes(item.quantity+' units of '+goodsText(item.commodityId)),def.brief.success);
    assert.match(def.brief.success,new RegExp('Pays '+def.rewards.credits+' cr'));
    assert.match(def.brief.failure,/30 minutes/);assert.match(def.brief.failure,/No payment/);
  }
});
function context(def,region=createRegion()){
  const world=region.get(def.contact.systemId);attachMissionRewardAdapter(region);region.missionOnline=new Set();
  addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');pilot.legalId='seat-p';region.missionOnline.add(pilot.legalId);
  Object.assign(pilot,{docked:true,portId:def.contact.portId,x:0,y:0,z:0,speed:0});pilot.account.credits=100;
  const defs=[...authored,def],state=initializeMissionSystem(region,defs);
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:def.id,offerRevision:state.worldRevision},defs),state.notice);
  return {region,pilot,state,defs,run:state.runs.at(-1)};
}
function stock(pilot,item,quantity){
  const a=pilot.account;
  if(item.commodityId==='ore')a.ore=quantity;else(a.commodityCargo??={})[item.commodityId]=quantity;
}
const have=(pilot,item)=>item.commodityId==='ore'?pilot.account.ore:pilot.account.commodityCargo?.[item.commodityId];
test('supply delivered at the port completes the order, consumes the goods and pays',()=>{
  for(const def of [supplies[0],supplies.find(item=>item.nodes.supply.objective.commodityId!=='ore')]){
    const c=context(def),item=def.nodes.supply.objective;
    advanceMissionSystem(c.region,.1,c.defs);assert.equal(c.run.stage,'active');assert.equal(c.run.node,'supply');
    stock(c.pilot,item,item.quantity-1);advanceMissionSystem(c.region,.1,c.defs);assert.equal(c.run.stage,'active','one unit short is not enough');
    stock(c.pilot,item,item.quantity+1);advanceMissionSystem(c.region,.1,c.defs);
    assert.equal(c.run.stage,'success',def.id);assert.equal(have(c.pilot,item),1,'only the ordered quantity is consumed');
    assert.equal(c.pilot.account.credits,100+def.rewards.credits);
  }
});
test('every line of a supply order names the amount, and the card names a seller only to a pilot who has docked there',()=>{
  for(const def of supplies){
    const item=def.nodes.supply.objective,order=item.quantity+' units of '+goodsText(item.commodityId),node=def.nodes.supply;
    for(const text of [node.alert,...(def.contract.relationship?[]:[node.text]),def.brief.job,def.brief.success])assert.ok(text.includes(order),def.id+': '+text);
    assert.doesNotMatch(JSON.stringify(def),/full order/);
  }
  for(const def of [supplies.find(row=>row.nodes.supply.objective.commodityId!=='ore'),supplies.find(row=>row.nodes.supply.objective.commodityId==='ore')]){
    const c=context(def),item=def.nodes.supply.objective,ore=item.commodityId==='ore',lines=()=>{const view=missionSystemView(c.region,c.pilot,c.defs);return [view.activeRuns[0].alert,...view.contracts.concat(view.offers).filter(row=>row.id===def.id).map(row=>row.needs.join(' '))];};
    const sellers=contractPorts.filter(port=>port.id!==item.portId&&goodsSoldAt(port).has(item.commodityId));
    c.pilot.account.portIntel={};
    for(const line of lines()){assert.equal(/You haven’t docked anywhere near here that sells it/.test(line),!ore,line);for(const port of sellers)assert.ok(!line.includes(port.name),line);}
    if(ore)continue;
    const known=knownSeller({portIntel:Object.fromEntries(sellers.map(port=>[port.id,{}]))},portById.get(item.portId),item.commodityId,2258);
    c.pilot.account.portIntel={[known.port.id]:{}};
    for(const line of lines())assert.ok(line.includes('Nearest seller you know: '+known.port.name),line);
    c.pilot.account.portIntel={};
  }
});
test('an accepted job says so on the board',()=>{
  const def=supplies.find(row=>!row.contract.favour&&!row.contract.navalQualification),c=context(def),row=missionSystemView(c.region,c.pilot,c.defs).contracts.find(entry=>entry.id===def.id);
  if(!row)return assert.fail('the port lists its own order');
  assert.equal(row.contract.accepted,true);assert.equal(row.blockedReason,'You have already accepted this job.');
});
test('an undelivered supply order fails when its 30 minute window closes and pays nothing',()=>{
  const def=supplies[0],c=context(def),item=def.nodes.supply.objective;
  stock(c.pilot,item,item.quantity-1);
  advanceMissionSystem(c.region,1799,c.defs);assert.equal(c.run.stage,'active');
  advanceMissionSystem(c.region,2,c.defs);
  assert.equal(c.run.stage,'failure');assert.equal(c.pilot.account.credits,100);assert.equal(have(c.pilot,item),item.quantity-1,'goods stay with the pilot');
});
test('a supply order cannot be handed over while flying',()=>{
  const def=supplies[0],c=context(def),item=def.nodes.supply.objective;stock(c.pilot,item,item.quantity);
  Object.assign(c.pilot,{docked:false,portId:null});advanceMissionSystem(c.region,.1,c.defs);
  assert.equal(c.run.stage,'active','supply must be handed over docked at the berth');
});

const emergencyGood='preserved-food',targetPort='ragesh-port',sourcePort='centauri_prime-port';
function emergencyContext(){
  const region=createRegion(),graph=initializeMissionSystem(region,authored),world=region.get('ragesh');
  recordIncidentEffect(graph,world.systemId,{id:'ragesh-seed-test',headline:'Freighter lost',body:'The seed shipment was lost.'},
    {type:'price',commodityId:emergencyGood,commodityName:'Preserved food',multiplier:1.25,relief:{total:12,remaining:12,premium:.25}});
  const def=generateMissionContracts('relief-test',2258,0,{graph}).find(def=>def.contract.reliefIncidentId);
  assert.equal(def?.contact.portId,targetPort);
  assert.equal(def.contract.variant,'supply');
  assert.equal(def.contract.effect,undefined);
  assert.match(def.brief.job,/emergency shortage/);
  const c=context(def,region);
  c.pilot.account.credits=5000;
  return {...c,world,def,item:def.nodes.supply.objective};
}
function market(c,action,portId){
  const {pilot,item,region}=c,port=portById.get(portId),world=region.get(port.systemId);
  place(region,pilot,port.systemId,{portId});
  const row=commodityRows(portId,world.marketStock?.[portId],effectivePrices(world)).find(row=>row.id===item.commodityId);
  assert.ok(commodityOrder(pilot,{action,portId,commodityId:item.commodityId,quantity:item.quantity,stock:row.stock},world));
}
const reliefOf=c=>activeIncidentRelief(c.region.missionGraph,c.world.systemId,emergencyGood);
const receivingStock=c=>commodityRows(targetPort,c.world.marketStock?.[targetPort]).find(row=>row.id===emergencyGood);

test('emergency relief consumes actual imports and updates the same shortage only once',()=>{
  const c=emergencyContext(),{region,pilot,world,def,defs,item,run}=c;
  market(c,'buyCommodity',targetPort);
  assert.equal(have(pilot,item),item.quantity);
  advanceMissionSystem(region,.1,defs);
  assert.equal(run.stage,'active','a purchase at the same berth cannot fill the order');
  assert.equal(reliefOf(c).relief.remaining,12);
  market(c,'sellCommodity',targetPort);
  market(c,'buyCommodity',sourcePort);
  place(region,pilot,world.systemId,{portId:targetPort});
  const before=pilot.account.credits,stock=receivingStock(c).stock,initial=reliefOf(c);
  advanceMissionSystem(region,.1,defs,()=>{throw Error('checkpoint rejected');});
  assert.equal(region.missionGraph.runs.at(-1).stage,'active');
  assert.equal(receivingStock(c).stock,stock);
  assert.equal(have(pilot,item),item.quantity);
  assert.equal(pilot.account.credits,before);
  assert.deepEqual(reliefOf(c),initial);
  advanceMissionSystem(region,.1,defs);
  assert.equal(region.missionGraph.runs.at(-1).stage,'success');
  assert.equal(have(pilot,item),0);
  assert.equal(pilot.account.marketOrigin[item.commodityId],undefined);
  assert.equal(pilot.account.credits,before+def.rewards.credits);
  assert.equal(receivingStock(c).stock,stock+item.quantity);
  assert.equal(reliefOf(c).relief.remaining,12-item.quantity);
  assert.ok(reliefOf(c).multiplier<initial.multiplier);
  assert.equal(region.missionGraph.localEffects.length,1);
  advanceMissionSystem(region,.1,defs);
  assert.equal(pilot.account.credits,before+def.rewards.credits);
});

test('an accepted emergency order keeps its bid after recovery and observes the public market stock cap',()=>{
  const c=emergencyContext(),{region,pilot,world,def,defs,item,run}=c;
  market(c,'buyCommodity',sourcePort);
  place(region,pilot,world.systemId,{portId:targetPort});
  receiveIncidentRelief(region.missionGraph,world,reliefOf(c),12,'Other trader');
  assert.equal(reliefOf(c),undefined);
  const newIncident=recordIncidentEffect(region.missionGraph,world.systemId,{id:'later-shortage',headline:'Later loss',body:'Another shipment was lost.'},
    {type:'price',commodityId:emergencyGood,commodityName:'Preserved food',multiplier:1.25,relief:{total:12,remaining:12,premium:.25}});
  const stockCap=receivingStock(c).initialStock*2;
  ((world.marketStock??={})[targetPort]??={})[emergencyGood]=stockCap-1;
  const before=pilot.account.credits;
  advanceMissionSystem(region,.1,defs);
  assert.equal(run.stage,'success');
  assert.equal(pilot.account.credits,before+def.rewards.credits);
  assert.equal(have(pilot,item),0);
  assert.equal(receivingStock(c).stock,stockCap);
  assert.deepEqual(reliefOf(c),newIncident);
});
