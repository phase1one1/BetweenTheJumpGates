import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot,interactionPoint,interactionRadius} from './flight.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {lootOrder} from './boarding-loot.mjs';
import {legacyMissionDefinitions as missionDefinitions} from './fixtures/mission-catalog-pre-canon.mjs';

function fixture(){
 const region=createRegion(),world=region.get('epsilon');addPilot(world,'a','Ada');addPilot(world,'b','Ben');
 const a=world.pilots.get('a'),b=world.pilots.get('b');for(const p of [a,b])Object.assign(p,{docked:true,portId:'station',legalId:p.id});
 initializeMissionSystem(region,missionDefinitions);assert.ok(missionOrder(region,a,{action:'accept',missionId:'campaign-berth'},missionDefinitions));
 return {region,world,a,b,run:region.missionGraph.runs.at(-1)};
}
const carry=c=>missionSystemView(c.region,c.a,missionDefinitions).active.actions.find(a=>a.choiceId==='carry');
test('pickup choice reports actual capacity, slot and local-carrier blockers',()=>{
 const c=fixture();c.a.account.crates=c.a.cargoCapacity;
 let action=carry(c);assert.equal(action.enabled,false);assert.match(action.reason,/Cargo hold full/);assert.match(action.reason,/1 free hold unit/);assert.match(action.reason,/Ada has 0 available \(\d+\/\d+ used\)/);
 assert.equal(missionOrder(c.region,c.a,{action:'choose',runId:c.run.id,choiceId:'carry'},missionDefinitions),false);assert.equal(c.a.account.missionCargo,undefined);
 c.a.account.crates=0;c.a.account.missionCargo={id:'other',runId:'other',quantity:1};action=carry(c);assert.equal(action.enabled,false);assert.match(action.reason,/already carry mission shipments/);
 delete c.a.account.missionCargo;c.a.docked=false;action=carry(c);assert.equal(action.enabled,false);assert.match(action.reason,/Dock a joined pilot/);
});
test('shared pickup stays enabled for a local wingmate with free hold and names the real carrier',()=>{
 const c=fixture();c.a.account.crates=c.a.cargoCapacity;assert.ok(missionOrder(c.region,c.b,{action:'join',runId:c.run.id},missionDefinitions));
 const action=carry(c);assert.equal(action.enabled,true);assert.match(action.consequence,/Pickup carrier: Ben/);
 assert.ok(missionOrder(c.region,c.a,{action:'choose',runId:c.run.id,choiceId:'carry'},missionDefinitions));
 assert.equal(c.a.account.missionCargo,undefined);assert.equal(c.b.account.missionCargo.id,'berth-governor');assert.equal(c.run.cargo['berth-governor'].carrier,'b');
});
test('docked commodity drop conserves quantity, clears hold, creates distinct outside-port caches and rolls back',()=>{
 const c=fixture(),site=c.world.sites.find(s=>s.id==='station');c.a.account.crates=3;
 const order={action:'jettison',commodityId:'pressure-seals',quantity:1};
 assert.throws(()=>lootOrder(c.world,c.a,order,()=>{throw Error('commit failed');}),/commit failed/);assert.equal(c.a.account.crates,3);assert.equal(c.world.traffic.filter(s=>s.kind==='salvage').length,0);
 assert.ok(lootOrder(c.world,c.a,order));assert.ok(lootOrder(c.world,c.a,order));const caches=c.world.traffic.filter(s=>s.kind==='salvage');assert.equal(c.a.account.crates,1);assert.equal(new Set(caches.map(s=>s.id)).size,2);
 for(const cache of caches){const center=interactionPoint(site);assert.ok(Math.hypot(cache.x-center.x,cache.y-center.y,cache.z-center.z)>interactionRadius(site));assert.deepEqual(cache.lootManifest.cargo,[{commodityId:'pressure-seals',quantity:1}]);}
 assert.match(c.a.account.receipt,/outside Babylon 5/);
});
test('docked discard denies missing/destroyed port, mission shipment and fitted outfits, while allowing stored outfits',()=>{
 const c=fixture(),order={action:'jettison',commodityId:'pressure-seals',quantity:1};c.a.account.crates=1;c.a.account.missionCargo={id:'berth-governor',runId:'x',quantity:1};c.a.account.items=[{id:'stored',category:'outfit'},{id:'fitted',category:'outfit'}];c.a.account.installedItemId='fitted';
 assert.equal(lootOrder(c.world,c.a,{action:'jettison',itemId:'fitted'}),false);
 assert.equal(lootOrder(c.world,c.a,{action:'jettison',commodityId:'berth-governor',quantity:1}),false);
 c.a.portId='missing';assert.equal(lootOrder(c.world,c.a,order),false);c.a.portId='station';const site=c.world.sites.find(s=>s.id==='station');site.destroyed=true;assert.equal(lootOrder(c.world,c.a,order),false);site.destroyed=false;site.departure=[NaN,0,1];assert.equal(lootOrder(c.world,c.a,order),false);
 assert.equal(c.a.account.crates,1);assert.equal(c.a.account.missionCargo.id,'berth-governor');assert.equal(c.a.account.items.length,2);
 site.departure=[1,0,0];assert.ok(lootOrder(c.world,c.a,{action:'jettison',itemId:'stored'}));assert.deepEqual(c.a.account.items.map(item=>item.id),['fitted']);
});
test('a pilot alone is not told who carries the pickup',()=>{
 const c=fixture(),action=carry(c);assert.equal(action.enabled,true);assert.doesNotMatch(action.consequence??'',/Pickup carrier/);
});
