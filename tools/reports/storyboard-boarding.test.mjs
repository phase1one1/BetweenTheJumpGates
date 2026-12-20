import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {at,definition,rig,ships,spawn} from '../../packages/sim/fleet-battle-fixture.mjs';
import {advanceBoarding,boardingDistance,BOARDING_RADIUS,BOARDING_CHANNEL_MS} from '../../packages/sim/boarding.mjs';
import {flyBoarding} from './storyboard/run.mjs';

test('the boarding pilot closes past the edge and completes a real channel despite drift',()=>{
  const intercept=missionDefinitions.find(d=>d.id==='ch3-ship-of-tears').nodes.intercept;
  const {group}=intercept.objective;
  const courier=intercept.enter.find(e=>e.group===group).ships[0];
  const def=definition({title:intercept.title,text:intercept.text,timeout:intercept.timeout,objective:intercept.objective,enter:[spawn(group,at(0,0,0),[{...courier,disabled:true}],{hostile:true})],onSuccess:'success',onFailure:'failure'});
  const {driver,p,region,run,sol}=rig(3,def),[ship]=ships(region,run,group);
  // Start just inside legal range, with the disabled prize drifting away.
  Object.assign(p,{x:ship.x,y:ship.y,z:ship.z-BOARDING_RADIUS});
  const gap=boardingDistance(p,ship);
  assert.ok(gap<=BOARDING_RADIUS&&gap>BOARDING_RADIUS*.8);
  let started;
  for(let i=0;i<450&&!ship.boardingAttempts;i++){
    const cmd=flyBoarding(sol,p,ship);
    assert.ok(!cmd.fire&&!cmd.kinetic);
    if(ship.boardingState==='boarding'&&started===undefined){
      started=driver.seconds;
      assert.ok(boardingDistance(p,ship)<gap);
    }
    ship.z+=5/30;
    driver.step([[p,cmd]]);
    advanceBoarding(sol);
    if(started!==undefined&&!ship.boardingAttempts)assert.equal(ship.boardingState,'boarding');
  }
  assert.equal(ship.boardingAttempts,1);
  assert.ok(driver.seconds-started>=BOARDING_CHANNEL_MS/1000-.04);
});
