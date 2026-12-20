// The blind-exit animation holds every snapshot for 2.4 s. It once also played on every ordinary gate arrival from a lane: the client froze on the
// lane view, and the real emergence (2.2 s) was over before it was drawn. Real region, real route, the snapshots a client receives.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,plotCourse,regionalState,requestBlindExit,tickRegion} from '../../packages/sim/regional.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';
import {inHyper} from '../../packages/sim/hyperspace.mjs';
import {forceAmbush} from '../../packages/sim/hyperspace-ambush.mjs';
import {leftLaneBlind} from './transit-visual.mjs';

const step=1/30;
// Flies epsilon -> centauri_prime and returns the last lane snapshot and the first one after it, as main.js compares them.
function leaveLane(onLane) {
  forceAmbush('none');
  try {
    const region=createRegion(),source=region.get('epsilon');
    joinRegion(region,'ship','ship');tickRegion(region,step);
    for(const world of region.values())world.fleetWaves=[];
    const ship=source.pilots.get('ship');
    assert.ok(plotCourse(source,'ship',{destination:'centauri_prime'}));
    placeAtSlot(source,ship);ship.gateStage.staged=true;
    for(let i=0;i<1200 && !inHyper(ship);i++)tickRegion(region,step);
    assert.ok(inHyper(ship),'entered hyperspace');
    onLane?.(source);
    let last;
    for(let i=0;i<30*600;i++){
      const state=regionalState(region,'ship');
      if(last && !state.hyper)return {was:last.hyper,state,own:state.pilots.find(p=>p.id==='ship')};
      last=state;tickRegion(region,step);
    }
    assert.fail('never left the lane');
  } finally {forceAmbush(null);}
}

test('an ordinary gate arrival from a lane is not held: the pilot sees the ship emerge',()=>{
  const {was,state,own}=leaveLane();
  assert.equal(was.state,'lane','the last lane snapshot looks the same as before a blind exit');
  assert.equal(own.jump?.phase,'arriving');
  assert.equal(leftLaneBlind(was,state,own),false);
});

test('a blind exit is still held for its vortex',()=>{
  const {was,state,own}=leaveLane(source=>assert.ok(requestBlindExit(source,'ship')));
  assert.ok(!own.jump);
  assert.equal(leftLaneBlind(was,state,own),true);
});
