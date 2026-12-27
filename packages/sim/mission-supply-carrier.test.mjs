// Regression (owner report 2026-12-05): finishing "Cargo for the Front: medicine for the Narn lanes" left the crates in the owner's hold.
// Real content, real accept and tick. In co-op several enrolled pilots can stand at the berth with the goods; the acceptor's are taken.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {missionDefinitions as authored} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {commodityOrder,commodityRows} from './commodity-market.mjs';
import {effectivePrices} from './war-economy.mjs';
import {alertView,checklistView,clockView} from '../../apps/client/mission-objective-view.mjs';
import {sceneWaitingText} from '../../apps/client/mission-guidance.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';

const id='convoy-clinic-stock',goods='medical-supplies';
const place=(region,pilot,systemId,portId)=>{
  for(const world of region.values())world.pilots.delete(pilot.id);
  const world=region.get(systemId),site=world.sites.find(entry=>entry.id===portId);
  world.pilots.set(pilot.id,pilot);Object.assign(pilot,{docked:true,portId,x:site.x,y:site.y,z:site.z,speed:0});
};
function setup({stock=4}={}){
  const target=authored.find(def=>def.id===id),region=createRegion();attachMissionRewardAdapter(region);region.missionOnline=new Set();
  const home=region.get(target.contact.systemId);
  // The wingmate joins the room first, so a join-order pick would find them before the owner.
  for(const pid of ['wing','owner']){addPilot(home,pid,pid);const p=home.pilots.get(pid);p.legalId='seat-'+pid;region.missionOnline.add(p.legalId);place(region,p,target.contact.systemId,target.contact.portId);p.account.credits=500;}
  const owner=home.pilots.get('owner'),wing=home.pilots.get('wing'),state=initializeMissionSystem(region,authored);
  state.year=2258;state.resolved=authored.filter(def=>def.id!==id).map(def=>def.id);
  if(stock)owner.account.commodityCargo={[goods]:stock};
  assert.ok(missionOrder(region,owner,{action:'accept',missionId:id,offerRevision:state.worldRevision},authored),state.notice);
  const run=state.runs.at(-1);
  assert.ok(missionOrder(region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},authored),state.notice);
  return {region,state,owner,wing,run};
}
const held=pilot=>pilot.account.commodityCargo?.[goods]??0;
test('the acceptor delivers the clinic crates and their hold is emptied',()=>{
  const {region,owner,wing,run}=setup();
  place(region,owner,'narn','narn-port');
  advanceMissionSystem(region,.1,authored);
  assert.equal(run.node,'receipt');assert.equal(held(owner),0);assert.equal(held(wing),0);
});
test('a wingmate holding the same goods at the berth is not taken from instead of the acceptor',()=>{
  const {region,owner,wing,run}=setup();
  wing.account.commodityCargo={[goods]:4};
  place(region,wing,'narn','narn-port');place(region,owner,'narn','narn-port');
  advanceMissionSystem(region,.1,authored);
  assert.equal(run.node,'receipt');
  assert.equal(held(owner),0,'the acceptor\'s crates are the ones delivered');assert.equal(held(wing),4,'the wingmate keeps theirs');
});

// The whole job as the pilot does it, through the real market, reading only what the screens show (owner 2026-12-24: "a little confused by
// the cargo requirements").
function buy(region,pilot,quantity){
  const world=[...region.values()].find(entry=>entry.pilots.has(pilot.id)),row=commodityRows(pilot.portId,world.marketStock?.[pilot.portId],effectivePrices(world)).find(entry=>entry.id===goods);
  const before=held(pilot);
  commodityOrder(pilot,{action:'buyCommodity',portId:pilot.portId,commodityId:goods,quantity,stock:row.stock},world);
  assert.equal(held(pilot),before+quantity,pilot.account.receipt);
}
const model=(region,pilot)=>missionSystemView(region,pilot,authored);
test('the marker leads to the seller the pilot knows until somebody has the goods, then to the berth that wants them',()=>{
  const {region,owner,wing}=setup({stock:0}),target=pilot=>{const {systemId,siteId}=model(region,pilot).active;return [systemId,siteId];};
  owner.account.portIntel={};wing.account.portIntel={};
  assert.deepEqual(target(owner),['narn','narn-port'],'with no seller known, the berth');
  owner.account.portIntel={'copper_exchange-port':{}};
  assert.deepEqual(target(owner),['copper_exchange','copper_exchange-port']);
  owner.account.commodityCargo={[goods]:3};
  assert.deepEqual(target(owner),['copper_exchange','copper_exchange-port'],'three of four is not enough');
  wing.account.commodityCargo={[goods]:4};
  assert.deepEqual(target(owner),['narn','narn-port'],'the wingmate has them all');
});
const count=(region,pilot)=>checklistView(model(region,pilot).active).map(item=>item.text).join();
test('every step of the clinic run names the next one: buy, load, deliver, go back, collect',()=>{
  const {region,owner,run}=setup({stock:0});
  const docked=()=>alertView(model(region,owner),{panelHidden:true}),tick=(seconds=.1)=>advanceMissionSystem(region,seconds,authored);
  tick();
  let row=model(region,owner).active;
  assert.match(row.next,/Buy 4 Medical supplies and dock at Narn Relief Anchorage/);
  assert.match(row.text,/Mokafa’s Trading post/);assert.match(row.text,/come back to me at Mokafa Station/);
  assert.equal(count(region,owner),'Medical supplies aboard: 0 / 4');
  // Docked, the flight panel is hidden: the banner has the step and the running clock.
  assert.match(docked().text,/Buy 4 units of medical supplies/);assert.equal(docked().clock.text,'Time left 30:00');
  tick(65);assert.equal(docked().clock.text,'Time left 28:55','the clock runs while docked');
  buy(region,owner,2);assert.equal(count(region,owner),'Medical supplies aboard: 2 / 4');
  // Goods bought at the receiving port count, and the last one completes the order there.
  place(region,owner,'narn','narn-port');tick();
  assert.equal(run.node,'load');assert.equal(count(region,owner),'Medical supplies aboard: 2 / 4');
  buy(region,owner,2);assert.equal(count(region,owner),'Medical supplies aboard: 4 / 4');
  const credits=owner.account.credits;
  tick();row=model(region,owner).active;
  assert.equal(run.node,'receipt');assert.equal(held(owner),0);
  assert.equal(row.pastFirstStep,true,'the offer’s job sentence stops once the delivery is done');
  assert.match(row.next,/Delivered: collect 340 cr from Renske Vahl/);assert.match(row.text,/340 cr .* at Mokafa Station/);
  assert.equal(sceneWaitingText(row),'Report to Renske Vahl at Mokafa Station.');
  assert.match(docked().text,/Delivered: collect 340 cr from Renske Vahl\. Report to Renske Vahl at Mokafa Station\./);
  assert.equal(docked().clock,null);assert.equal(clockView(row),null,'no limit on the way back');
  assert.equal(owner.account.credits,credits,'nothing is paid at Narn');
  place(region,owner,'copper_exchange','copper_exchange-port');tick();
  assert.equal(model(region,owner).active.scene.here,true);assert.equal(owner.account.credits,credits,'docking alone does not pay: Vahl’s scene does');
  assert.ok(missionOrder(region,owner,{action:'choose',runId:run.id,choiceId:'send',runRevision:run.revision},authored));
  assert.equal(run.stage,'success');assert.equal(owner.account.credits,credits+340);
});
test('a late clinic run says the goods are the pilot’s to sell, and they are',()=>{
  const {region,owner,run}=setup({stock:0});
  advanceMissionSystem(region,.1,authored);buy(region,owner,3);
  advanceMissionSystem(region,1801,authored);
  const row=model(region,owner).active;
  assert.equal(run.node,'late');assert.match(row.text,/still yours\. You can sell them at any Trading post/);
  assert.equal(held(owner),3);
  const home=region.get('copper_exchange'),quote=commodityRows(owner.portId,home.marketStock?.[owner.portId],effectivePrices(home)).find(entry=>entry.id===goods),before=owner.account.credits;
  commodityOrder(owner,{action:'sellCommodity',portId:owner.portId,commodityId:goods,quantity:3,stock:quote.stock},home);
  assert.equal(held(owner),0);assert.ok(owner.account.credits>before);
});
