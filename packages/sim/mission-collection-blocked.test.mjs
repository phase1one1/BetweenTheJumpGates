import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachMissionEngine} from '../../apps/server/mission-engine.mjs';
import {testBrief} from './test-brief.mjs';

test('completed HUD reports blocked berths and resumes exact-site collection after reopening',()=>{
 const finish={kind:'dock',systemId:'new_harbor',portId:'harbor',fallback:{systemId:'epsilon',portId:'surface'}};
 const definition={id:'blocked-berth',version:2,policyVersion:2,brief:testBrief,kind:'contract',concurrencyKey:'blocked-berth',resources:{reads:['site:epsilon:station','site:new_harbor:harbor','site:epsilon:surface'],writes:[]},completion:{success:{wait:finish},failure:{kind:'atCompletion'}},title:'Berth test',contact:{name:'Dispatch',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A controlled test.',stakes:'Collect at the named berth.',requirements:{},start:'wait',rewards:{credits:40},nodes:{wait:{title:'Wait',text:'Wait.',objective:{type:'wait',seconds:1},onSuccess:'success',onFailure:'failure',timeout:30}}};
 const region=createRegion(),home=region.get('epsilon'),dest=region.get('new_harbor');addPilot(home,'pilot','Pilot');const pilot=home.pilots.get('pilot');pilot.legalId='stable-seat';Object.assign(pilot,{docked:true,portId:'station'});region.missionOnline=new Set([pilot.legalId]);attachMissionRewardAdapter(region);
 const definitions=[definition],state=initializeMissionSystem(region,definitions),engine=attachMissionEngine({region,onMessage(){}},definitions);assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:state.worldRevision},definitions));
 const primary=dest.sites.find(s=>s.id==='harbor'),fallback=home.sites.find(s=>s.id==='surface');primary.destroyed=true;fallback.destroyed=true;
 const before=pilot.account.credits;advanceMissionSystem(region,1.1,definitions);let view=missionSystemView(region,pilot,definitions);
 assert.equal(view.active.status,'success');assert.equal(view.active.collectionBlocked,true);assert.match(view.active.next,/unavailable|inaccessible/i);assert.doesNotMatch(view.active.next,/Land at/i);assert.equal(pilot.account.credits,before);engine.collect(pilot);assert.equal(pilot.account.credits,before);
 primary.destroyed=false;view=missionSystemView(region,pilot,definitions);assert.equal(view.active.collectionBlocked,false);assert.match(view.active.next,/Land at New Harbor Exchange.*in Ross 128/);
 home.pilots.delete(pilot.id);dest.pilots.set(pilot.id,pilot);Object.assign(pilot,{docked:true,portId:'harbor'});engine.collect(pilot);assert.equal(pilot.account.credits,before+40);engine.collect(pilot);assert.equal(pilot.account.credits,before+40);
});
