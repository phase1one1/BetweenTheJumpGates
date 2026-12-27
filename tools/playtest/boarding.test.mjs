// The test pilot takes over what a crippled ship of his own side hands him, with nothing but the client's screen and keys: the last step but one of 3.3
// after Black Glass was shot lame. A file of its own, because a process has room for one client.
import assert from 'node:assert/strict';
import test from 'node:test';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {resolvePrizeDamage} from '../../packages/sim/boarding.mjs';
import {createMissionPlayer} from './mission-player.mjs';
import {board,missionById,readyFor} from './mission-start.mjs';
import {reachScene,wayTo} from './scene.mjs';
import {openSeat} from './seat.mjs';
import {playSession,randomFrom} from './session.mjs';

test('a pilot reads the boarding panel of the ship the job marks, and presses what it offers',async()=>{
  const subject=missionById('ch3-shadow-dancing'),seat=await openSeat({seed:1,board:board(subject)}),{definition}=readyFor(subject,seat.truth,[{compact:'shadow'}]);
  const came=await reachScene({seat,definition,way:wayTo(definition,'coverSorel'),step:'coverSorel',random:randomFrom(20)});assert.equal(came.error,undefined);
  const {region}=seat.truth,run=()=>region.missionGraph.runs.findLast(row=>row.definitionId===definition.id),world=region.get('gorash'),ship=findMissionEntities(region,run(),'sorel-courier')[0];
  for(const foe of world.traffic)if(foe.missionHostile&&foe!==ship){foe.hull=0;foe.destroyed=true;}
  await seat.wait(2);const before=ship.hull;Object.assign(ship,{shield:0,armor:0,hull:ship.maxHull*.15});assert.ok(resolvePrizeDamage(world,ship,before));await seat.wait(1);assert.equal(run().node,'recoverSorelCase');
  const player=Object.assign(createMissionPlayer('fighter',randomFrom(38),{title:definition.title,skims:true}),{accepted:true,launched:true}),over=Symbol(),from=seat.time;
  // He is called away as soon as he has begun, for longer than he would look for the ship.
  await playSession({seat,player,checks:[],seconds:1,onLook(){player.at=run().node;}});assert.equal(run().node,'recoverSorelCase');await seat.wait(40);
  try{await playSession({seat,player,checks:[],seconds:200,onLook(){player.at=run().node;if(run().node!=='recoverSorelCase'||seat.time-from>120)throw over;}});}catch(error){if(error!==over)throw error;}
  assert.equal(run().node,'deliverSorelCase');assert.ok(player.log.some(row=>/^Recover shipment/.test(row.what)));
});
