import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {launchPassengerPod,passengerPodHail,passengerPodView} from '../../packages/sim/passenger-pods.mjs';

test('a physical evacuation pickup survives a named save and a new seat connection',()=>{
  const name='evac-transfer-'+randomBytes(8).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let save=openSortieSave(name),region=createRegion();
  function join(id){
    assert.ok(save.join(region,id,key,id,'meridian-courier'));
    return locate(region,id).pilots.get(id);
  }
  try{
    const pilot=join('before'),world=locate(region,pilot.id);
    initializeMissionSystem(region,[]);
    const pod=launchPassengerPod(world,{name:'Evacuation ship',x:1400,y:2400,z:3100,hullId:'cargo'},'evac-1');
    assert.ok(pod);
    Object.assign(pilot,{x:pod.x+150,y:pod.y,z:pod.z,docked:false,portId:null});
    const view=passengerPodView(world,pilot);
    const order={kind:'traffic',id:view.freighterId,eventId:view.id,action:view.choices[0].action};
    const result=passengerPodHail(world,pilot,order,()=>save.commit(region));
    assert.match(result.line,/aboard/);
    const manifest=structuredClone(pilot.account.encounterTransit);
    save.leave(region,pilot.id);
    save.close();
    save=openSortieSave(name);
    region=createRegion();
    save.restore(region);
    const restored=join('after');
    assert.deepEqual(restored.account.encounterTransit,manifest);
    assert.equal(passengerPodView(locate(region,'after'),restored),null);
  }finally{
    save.close();
    rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});
  }
});
