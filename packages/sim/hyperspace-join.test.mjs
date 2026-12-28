// Two pilots who leave the same gate on the same route a few seconds apart, not in a wing, share one beam lane (owner 2026-12-05).
// Real content, real region, real entry points: plotCourse, staged gate jumps, tickRegion.
import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createRegion,joinRegion,plotCourse,tickRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {inHyper,hyperView,worldsOf} from './hyperspace.mjs';
import {forceAmbush} from './hyperspace-ambush.mjs';
import {forceSites} from './hyperspace-sites.mjs';
import {laneMetres} from './hyperspace-lane.mjs';
import {requestDuel} from './pilot-duels.mjs';
import './gate-pilot-transit.mjs';

const step=1/30;
const tickN=(region,seconds)=>{for(let i=0;i<Math.round(seconds/step);i++)tickRegion(region,step);};
after(()=>{forceAmbush(null);forceSites(null);});

function rig(ids=['a','b']) {
  forceAmbush('none');forceSites('loot');
  const region=createRegion(),state=initializeMissionSystem(region,[]);
  state.year=2259;
  for(const id of ids)joinRegion(region,id,id);
  tickRegion(region,step);
  for(const world of region.values())world.fleetWaves=[];
  const source=region.get('epsilon');
  const pilot=id=>source.pilots.get(id) ?? worldsOf(region).map(world=>world.pilots.get(id)).find(Boolean);
  // Staged at the slot and cleared to go: the pilot is in hyperspace once the gate has charged.
  const leave=(id,destination='gorash')=>{
    assert.equal(plotCourse(source,id,{destination}),true);
    placeAtSlot(source,pilot(id));pilot(id).gateStage.staged=true;
  };
  const until=(predicate,seconds=60)=>{
    for(let i=0;i<seconds/step && !predicate();i++)tickRegion(region,step);
    assert.ok(predicate(),'condition not reached');
  };
  return {region,source,pilot,leave,until};
}
const laneDistance=(a,b)=>Math.hypot(a.hyper.u-b.hyper.u,a.hyper.v-b.hyper.v,laneMetres(a.hyper)-laneMetres(b.hyper));

test('a second pilot leaving the same gate on the same route within the window joins the first and flies beside them',()=>{
  const r=rig();
  r.leave('a');
  r.until(()=>inHyper(r.pilot('a')));
  tickN(r.region,5);
  r.leave('b');
  r.until(()=>inHyper(r.pilot('b')));
  const [a,b]=[r.pilot('a'),r.pilot('b')];
  assert.equal(b.hyper.instance,a.hyper.instance,'one shared instance');
  assert.equal(Object.keys(r.region.hyper.instances).length,1);
  assert.ok(laneDistance(a,b)<=200,'they start together, '+laneDistance(a,b)+' m apart');
  assert.equal(b.hyper.node,a.hyper.node);
  assert.match(b.jumpMessage,/Joined a's beam lane/);
  assert.match(a.jumpMessage,/b joined your beam lane/);
  assert.notEqual(b.hyper.slot,a.hyper.slot);
  // They see each other on the lane.
  tickN(r.region,1);
  assert.deepEqual(hyperView(r.region,a).wing.map(w=>w.id),['b']);
  assert.deepEqual(hyperView(r.region,b).wing.map(w=>w.id),['a']);
  // And they stay together: the beam carries both at cruise (a joiner placed at the pull's edge once fell kilometres behind).
  tickN(r.region,10);
  assert.ok(laneDistance(a,b)<=250,'still together after 10 s, '+Math.round(laneDistance(a,b))+' m apart');
  // Both fly on and each arrives on its own.
  r.until(()=>!inHyper(a) && !inHyper(b),240);
  assert.equal(Object.keys(r.region.hyper.instances).length,0);
});

test('a pilot who leaves later shares the trip from the gate; another route is a trip of its own',()=>{
  const late=rig();
  late.leave('a');late.until(()=>inHyper(late.pilot('a')));
  tickN(late.region,25);
  late.leave('b');late.until(()=>inHyper(late.pilot('b')));
  assert.equal(late.pilot('b').hyper.instance,late.pilot('a').hyper.instance);
  assert.ok(laneMetres(late.pilot('b').hyper)<500,'at the gate, not beside the first pilot');

  const other=rig();
  other.leave('a');other.until(()=>inHyper(other.pilot('a')));
  tickN(other.region,3);
  other.leave('b','minbar');// a long route: a single gate hop never enters hyperspace
  other.until(()=>inHyper(other.pilot('b')));
  const b=other.pilot('b');
  assert.notEqual(b.hyper.instance,other.pilot('a').hyper.instance);
});

test('a duel-hostile pilot does not join',()=>{
  const r=rig();
  assert.equal(requestDuel(r.region,r.pilot('a'),{action:'challenge',targetId:'b',requestId:'t1'}),true);
  r.leave('a');r.until(()=>inHyper(r.pilot('a')));
  tickN(r.region,4);
  r.leave('b');r.until(()=>inHyper(r.pilot('b')));
  assert.notEqual(r.pilot('b').hyper.instance,r.pilot('a').hyper.instance);
});

test('the joiner leaving mid-trip leaves the first pilot flying, and so does the first leaving',()=>{
  for(const leaver of ['b','a']) {
    const r=rig(),stay=leaver==='a'?'b':'a';
    r.leave('a');r.until(()=>inHyper(r.pilot('a')));
    tickN(r.region,4);
    r.leave('b');r.until(()=>inHyper(r.pilot('b')));
    const id=r.pilot(stay).hyper.instance;
    assert.equal(r.pilot(leaver).hyper.instance,id);
    tickN(r.region,3);
    r.region.get(r.pilot(leaver).hyper.home).pilots.delete(leaver);
    tickN(r.region,2);
    const instance=r.region.hyper.instances[id];
    assert.deepEqual(instance.members,[stay]);
    assert.ok(inHyper(r.pilot(stay)));
    const before=laneMetres(r.pilot(stay).hyper);
    tickN(r.region,2);
    assert.ok(laneMetres(r.pilot(stay).hyper)>before,'the remaining pilot keeps flying');
    r.until(()=>!inHyper(r.pilot(stay)),240);
    assert.equal(Object.keys(r.region.hyper.instances).length,0);
  }
});
