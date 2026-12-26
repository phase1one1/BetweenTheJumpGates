import assert from 'node:assert/strict';
import test from 'node:test';
import {openSeat} from './seat.mjs';
import {createPlayer} from './players.mjs';
import {playSession,randomFrom} from './session.mjs';
import {allChecks} from './checks.mjs';

// One process holds one client, so these tests share a seat and run in order.
const tape=[],seat=await openSeat({seed:3,tape:(act,argument)=>tape.push([act,argument])});

test('the player sees the real flight screen and nothing the style sheets hide',()=>{
  const screen=seat.screen();
  assert.equal(screen.view,'flight');
  assert.match(screen.line('hullLabel'),/MERIDIAN/);
  assert.equal(screen.line('connectServer'),'','the title page is behind us');
  assert.deepEqual(seat.errors,[]);
});
test('a pressed button is the client’s own order to the real room',async()=>{
  seat.press('KeyM');await seat.wait(.4);
  assert.equal(seat.screen().view,'dialog:atlas');
  seat.press('Escape');await seat.wait(.4);
  assert.equal(seat.screen().view,'flight');
});
test('a player flies, the checks count their chances, and the pilot is never placed',async()=>{
  const checks=allChecks();let last=null,jumps=0;
  await playSession({seat,player:createPlayer('newcomer',randomFrom(5)),checks,seconds:60,onLook({truth}){
    const own=truth.state.pilots.find(row=>row.id===truth.pilotId),at={...own,system:truth.state.systemId};
    // A berth, a jump and a recovery move a pilot by themselves. Nothing else may.
    if(last&&!own.docked&&!last.docked&&!own.jump&&!last.jump&&at.system===last.system&&Math.hypot(at.x-last.x,at.y-last.y,at.z-last.z)>600)jumps++;
    last=at;
  }});
  assert.equal(jumps,0);
  assert.ok(tape.length>5,'the hands did something');
  assert.ok(checks.find(check=>check.id==='no-errors').chances>200);
  assert.deepEqual(checks.find(check=>check.id==='no-errors').findings,[]);
});
