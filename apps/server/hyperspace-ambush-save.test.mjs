// A seat saved in the middle of an ambush fight is saved at the gate pose the transit began from with the transient marker only (owner
// 2026-12-04: trips are not saved), and loads parked at that gate. A pilot who disconnects mid-fight is checkpointed the same way. SQLite only.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate,plotCourse,regionalState,tickRegion} from '../../packages/sim/regional.mjs';
import {combatWorlds,inHyper} from '../../packages/sim/hyperspace.mjs';
import {ambushDraw,warnMilli} from '../../packages/sim/hyperspace-ambush.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';

const step=1/30;
const fileOf=name=>fileURLToPath(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
const quiet=region=>{tickRegion(region,step);for(const world of region.values())world.fleetWaves=[];};

function intoFight(region,id) {
  const world=region.get('epsilon'),pilot=world.pilots.get(id);
  assert.equal(plotCourse(world,id,{destination:'gorash'}),true);
  placeAtSlot(world,pilot);pilot.gateStage.staged=true;
  for(let i=0;i<30*40 && !inHyper(pilot);i++)tickRegion(region,step);
  assert.ok(inHyper(pilot));
  const instance=region.hyper.instances[pilot.hyper.instance];
  for(let n=0;n<4000;n++){instance.seed=1000+n;if(ambushDraw(instance,4)<.03)break;}
  Object.assign(pilot,{hull:50000,maxHull:50000,shield:50000,maxShield:50000});
  Object.assign(pilot.hyper,{node:4,s:warnMilli(instance,4,pilot.hyper.rating)-40,carry:0});
  for(let i=0;i<30*30 && !pilot.hyper?.fight;i++)tickRegion(region,step);
  assert.ok(pilot.hyper.fight,'in the ambush fight');
  return {pilot,instance};
}

test('a save taken mid-fight is saved at the gate pose, leaves the live fight alone and loads at the departure gate',()=>{
  const name='hyper-ambush-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let save=openSortieSave(name),region=createRegion();
  try {
    initializeMissionSystem(region,[]).year=2260;
    assert.ok(save.join(region,'one',key,'Pilot','meridian-courier'));
    quiet(region);
    const {pilot,instance}=intoFight(region,'one');
    const home=pilot.hyper.fight.home;
    assert.equal(locate(region,'one').combatSpace,true,'locate finds the combat world');
    save.commit(region);
    assert.ok(pilot.hyper.fight,'saving left the live fight alone');
    assert.equal(instance.ambush.legs[4].state,'active');
    const seat=Object.values(save.snapshot(region).seats)[0];
    assert.equal(seat.systemId,'epsilon','saved under the home system, not the combat world');
    assert.ok(Math.abs(seat.x-home.x)<1e-6 && Math.abs(seat.z-home.z)<1e-6,'saved at the gate pose, not lane coordinates');
    assert.deepEqual(seat.hyper,{version:2,transient:true});
    save.close();   // as if the host stopped mid-fight
    save=openSortieSave(name);region=createRegion();initializeMissionSystem(region,[]);save.restore(region);
    assert.ok(save.join(region,'two',key,'Pilot','meridian-courier'));
    const back=locate(region,'two').pilots.get('two');
    assert.equal(inHyper(back),false);assert.equal(back.hyper,undefined);
    assert.equal(locate(region,'two'),region.get('epsilon'));
    quiet(region);
    for(let i=0;i<30*8;i++)tickRegion(region,step);
    assert.equal(combatWorlds(region).length,0);
    assert.equal(regionalState(region,'two').hyper,null);
  } finally {save.close();rmSync(fileOf(name),{force:true});}
});

test('leaving the game mid-fight checkpoints the pilot at the gate and frees the combat world',()=>{
  const name='hyper-ambush-leave-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let save=openSortieSave(name),region=createRegion();
  try {
    initializeMissionSystem(region,[]).year=2260;
    assert.ok(save.join(region,'one',key,'Pilot','meridian-courier'));
    quiet(region);
    const {pilot}=intoFight(region,'one');
    save.leave(region,'one');
    locate(region,'one').pilots.delete('one');      // what removePilot does
    for(let i=0;i<5;i++)tickRegion(region,step);
    assert.equal(combatWorlds(region).length,0);
    assert.deepEqual(Object.keys(region.hyper.instances),[]);
    assert.ok(pilot.hyper.fight,'the removed pilot object is simply dropped');
    save.close();
    save=openSortieSave(name);region=createRegion();initializeMissionSystem(region,[]);save.restore(region);
    assert.ok(save.join(region,'two',key,'Pilot','meridian-courier'));
    const back=locate(region,'two').pilots.get('two');
    assert.equal(inHyper(back),false);
    assert.equal(locate(region,'two').systemId,'epsilon');
  } finally {save.close();rmSync(fileOf(name),{force:true});}
});
