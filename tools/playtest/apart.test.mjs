// A flight that stands apart from the campaign: out of the Journal by its own button, in its private room, and home again with nothing changed.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {walkMission} from '../../packages/sim/mission-walk.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {openSeat} from './seat.mjs';
import {board,readyFor} from './mission-start.mjs';
import {openApart,walkUpTo,wayTo} from './scene.mjs';
import {randomFrom} from './session.mjs';

test('every flight that stands apart is opened in the Journal, walked to a step in its own room, and left again',async()=>{
  const apart=missionDefinitions.filter(row=>row.apart&&!row.retired);assert.ok(apart.length);
  const wanted=apart[0],film=[],seat=await openSeat({seed:1,board:board(wanted),heard:(time,type,message)=>{if(type==='act'||type==='campaignReplay')film.push([type,message]);}}),campaign=seat.truth.region,{definition}=readyFor(wanted,seat.truth);
  const pilot=()=>locate(campaign,seat.truth.pilotId)?.pilots.get(seat.truth.pilotId),{portId,hull}=pilot();
  assert.equal(await openApart({seat,definition,random:randomFrom(5)}),null);
  const {region}=seat.truth,run=region.missionGraph.runs.at(-1);
  assert.ok(region!==campaign,'a room of its own');assert.equal(run.definitionId,definition.id);assert.equal(seat.truth.state.missionSystem.active.definitionId,definition.id);assert.ok(!pilot(),'parked while he is away');
  const flown=Object.keys(definition.nodes).findLast(name=>definition.nodes[name].objective.type==='wait'),went=walkUpTo({region,pilotId:seat.truth.pilotId,definition,way:wayTo(definition,flown),to:flown});
  assert.equal(went.error,undefined);assert.equal(run.node,flown);assert.equal(region.missionGraph.runs.length,1,'the walk goes on with the run that the Journal opened');
  assert.equal(walkMission(region,locate(region,seat.truth.pilotId).pilots.get(seat.truth.pilotId),definition).error,undefined);assert.equal(run.stage,'success');await seat.wait(1);
  assert.ok(seat.truth.region===campaign,'home again');assert.deepEqual(seat.truth.flown,{missionId:definition.id,status:'success'});
  assert.equal(pilot().portId,portId);assert.equal(pilot().hull,hull);assert.equal(pilot().account.apartFlights[definition.id],1);assert.ok(!campaign.missionGraph.runs.some(row=>row.definitionId===definition.id));
  assert.deepEqual(seat.errors.map(row=>String(row.error)),[]);
  // The film learns of both changes of rooms, there and back, and shuts the windows as the client does. Else the Journal hangs over the whole of it.
  assert.deepEqual(film,[['act',['room']],['act',['room']]]);assert.match(readFileSync(new URL('../review/player/playback.mjs',import.meta.url),'utf8'),/^ {2}room\(\)\{.*dialog\[open\].*close\(\)/m);
});
