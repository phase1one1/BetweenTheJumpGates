import test from 'node:test';
import assert from 'node:assert/strict';
import {missionNavigationObjective,missionNavigationEntity,missionNavigationDestination} from '../../apps/client/mission-navigation.mjs';
import {approachLane} from '../../apps/client/approach-lanes.js';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {hullBound} from '../../packages/sim/compound-sweep.mjs';

test('response and waiting stages never plot a return to the original issuer',()=>{
 const row={runId:'berth-1',title:'The first berth',systemId:'epsilon',siteId:'station'};
 for(const objectiveType of ['choice','wait'])assert.equal(missionNavigationObjective({...row,objectiveType}),undefined);
});

test('only an active escort navigation proxy gets safe hull clearance and existing wing lanes',()=>{
 const ship={id:'ferry',kind:'freighter',hullId:'lantern',radius:45,x:0,y:0,z:1800,hull:160};
 const left={id:'left',hullId:'meridian',x:-30,y:0,z:1100,vx:0,vy:0,vz:0};
 const right={...left,id:'right',x:30};
 const proxy=missionNavigationEntity(ship,'traffic','escort',left);
 assert.equal(proxy.kind,'escort');assert.equal(proxy.radius,180);
 assert.equal(proxy.hull,160);assert.equal(ship.kind,'freighter');assert.equal(ship.radius,45);
 assert.ok(approachLane(left,proxy,proxy,[left,right]).x<0);
 assert.ok(approachLane(right,proxy,proxy,[left,right]).x>0);
 for(const type of ['disable','destroy','scan','deliver'])assert.equal(missionNavigationEntity(ship,'traffic',type,left).radius,45);
 assert.equal(missionNavigationEntity({...ship,disabled:true},'traffic','escort',left).kind,'freighter');
 assert.equal(missionNavigationEntity(ship,'targets','disable',left).radius,150);
});

test('escort proxy clearance scales to actual capital geometry and routes behind Harbor safely',()=>{
 const follower={id:'pilot',hullId:'meridian',x:0,y:0,z:201};
 const capital={id:'cruiser',hullId:'gquan',kind:'capital',x:0,y:0,z:1800};
 const proxy=missionNavigationEntity(capital,'traffic','escort',follower);
 assert.ok(proxy.radius>180);
 assert.ok(proxy.radius>hullBound(shipBoxes(capital))+hullBound(shipBoxes(follower))+60);
 const port={kind:'port',id:'harbor',x:0,y:0,z:540,radius:84,departure:[0,0,-1]};
 const detour=approachLane(follower,proxy,proxy,[follower],[port]);
 assert.equal(detour.x,280);assert.equal(detour.z,follower.z);
});

test('explicitly plotting a boardable escort merchant keeps mission clearance without changing other courses',()=>{
 const merchant={id:'ferry',kind:'freighter',boardable:true,radius:210,x:0,y:0,z:1800};
 const escort=missionNavigationEntity(merchant,'traffic','escort');
 assert.strictEqual(missionNavigationDestination(merchant,escort),escort);
 const independent={id:'asteroid',kind:'asteroid',radius:50};
 assert.strictEqual(missionNavigationDestination(independent,escort),independent);
 const disabled={...merchant,disabled:true,radius:45};
 assert.strictEqual(missionNavigationDestination(disabled,missionNavigationEntity(disabled,'traffic','disable')),disabled);
 assert.strictEqual(missionNavigationDestination(undefined,escort),escort);
});
test('physical objectives retain the real berth, ship or field navigation target',()=>{
 const delivery={runId:'berth-1',title:'The first berth',next:'Deliver the governor',objectiveType:'deliver',systemId:'new_harbor',siteId:'harbor'};
 assert.deepEqual(missionNavigationObjective(delivery),{id:'berth-1',title:'The first berth',step:'Deliver the governor',systemId:'new_harbor',siteId:'harbor',entityId:undefined});
 const encounter={...delivery,runId:'hunt-2',siteId:undefined,targetId:'captain-17'};
 assert.equal(missionNavigationObjective(encounter).entityId,'captain-17');
 const field={...delivery,siteId:undefined,position:[100,0,500]};
 assert.equal(missionNavigationObjective(field).siteId,'operation-berth-1');
});
