import assert from 'node:assert/strict';
import {test} from 'node:test';
import {legacyMissionDefinitions as missionDefinitions} from '../../packages/sim/fixtures/mission-catalog-pre-canon.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities,moveMissionEntities} from '../../packages/sim/mission-scenarios.mjs';

// Controlled server-state fixtures, not flight or combat-balance evidence.
const def=missionDefinitions.find(d=>d.id==='telepath-volunteer');
function setup(){
 const region=createRegion(),world=region.get('wayfarer');
 for(const id of ['lead','wing']){addPilot(world,id,id);Object.assign(world.pilots.get(id),{docked:true,portId:'wayfarer-port',legalId:id});}
 const [lead,wing]=['lead','wing'].map(id=>world.pilots.get(id));
 const state=initializeMissionSystem(region,missionDefinitions);state.year=2260;state.resolved=['telepath-door'];
 assert.ok(missionOrder(region,lead,{action:'accept',missionId:def.id},missionDefinitions));const run=state.runs.at(-1);
 assert.ok(missionOrder(region,wing,{action:'join',runId:run.id},missionDefinitions));return {region,world,lead,wing,state,run};
}
const choose=(c,id)=>assert.ok(missionOrder(c.region,c.lead,{action:'choose',runId:c.run.id,choiceId:id},missionDefinitions));
const step=(c,dt=.1)=>advanceMissionSystem(c.region,dt,missionDefinitions);
function enter(c,choice){
 assert.equal(c.run.node,'contract');assert.equal(findMissionEntities(c.region,c.run,'volunteer-raiders').length,0);
 choose(c,choice);assert.equal(findMissionEntities(c.region,c.run,'volunteer-raiders').length,0);
 Object.assign(c.lead,{docked:false,portId:null,x:500,y:60,z:1250});step(c);assert.equal(c.run.node,'protect');
 const ships=findMissionEntities(c.region,c.run,'volunteer-raiders');assert.equal(ships.length,2);
 for(const s of ships){assert.ok(s.missionHostile);assert.deepEqual(s.missionRoute.destination,[500,60,1250]);assert.equal(s.missionRoute.speed,50);}return ships;
}
for(const [choice,flag,bonus] of [['withdrawal','independent',0],['limited','bounded',0],['pressure','coerced',70]])test('interception preserves '+choice+' terms and per-pilot settlement',()=>{
 const c=setup(),ships=enter(c,choice);ships[0].hull=0;ships[0].destroyed=true;ships[1].disabled=true;step(c);
 assert.equal(c.run.node,'protect','living disabled raider cannot satisfy destroy');
 ships[1].hull=0;ships[1].destroyed=true;step(c);assert.equal(c.run.node,'settle');choose(c,'file');
 assert.equal(c.run.stage,'success');assert.equal(c.state.flags['telepath-volunteers'],flag);assert.equal(c.state.flags['volunteer-transport-safe'],true);
 for(const p of [c.lead,c.wing])assert.equal(p.account.credits,120+bonus+260);
 step(c);for(const p of [c.lead,c.wing])assert.equal(p.account.credits,120+bonus+260);
});
test('timeout postpones departure and retains only the disclosed early supplement',()=>{
 const c=setup();enter(c,'pressure');step(c,261);assert.equal(c.run.node,'lost');choose(c,'record');
 assert.equal(c.run.stage,'failure');assert.equal(c.state.flags['volunteer-transport-safe'],false);
 for(const p of [c.lead,c.wing])assert.equal(p.account.credits,190);
});
test('both spawned raiders physically advance toward the active wing',()=>{
 const c=setup(),ships=enter(c,'withdrawal');const before=ships.map(s=>[s.x,s.y,s.z]);
 moveMissionEntities(c.region,c.run,1);
 for(let i=0;i<ships.length;i++)assert.ok(Math.hypot(ships[i].x-before[i][0],ships[i].y-before[i][1],ships[i].z-before[i][2])>1);
});
// (The later mutual charter check went with telepath-home, merged into 5.1 A Tragedy of Telepaths on 2026-12-03.)
