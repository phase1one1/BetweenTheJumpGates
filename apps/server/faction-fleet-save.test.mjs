import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {unlinkSync} from 'node:fs';
import {test} from 'node:test';
import {createRegion,tickRegion} from '../../packages/sim/regional.mjs';
import {activeFleetContacts,fleetVisitSeconds} from '../../packages/sim/faction-fleet.mjs';
import {openSortieSave} from './sortie-save.mjs';

test('a named save resumes a damaged fleet in hyperspace without duplicating it',async()=>{
  const name='fleet-'+randomBytes(10).toString('hex');
  const path=new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url);
  let region=createRegion(),save=openSortieSave(name);
  try {
    const origin=region.get('sol');
    const wave=origin.fleetWaves[0], destination=wave.destinationSystemId;
    const lead=wave.members[0], damagedArmor=lead.armor-29;
    lead.armor=damagedArmor;
    wave.seconds=fleetVisitSeconds-5;
    for(let i=0;i<80 && activeFleetContacts(origin).some(c=>wave.members.includes(c));i++)tickRegion(region,.25);
    assert.ok(origin.fleetWaves.includes(wave) && !activeFleetContacts(origin).some(c=>wave.members.includes(c)));
    Object.assign(lead,{aggressor:'inactive-session',alertSeconds:5});
    const departureSeconds=wave.seconds;
    save.commit(region);
    await save.close();
    region=createRegion();save=openSortieSave(name);save.restore(region);
    const restored=region.get('sol').fleetWaves.find(w=>w.id===wave.id);
    assert.equal(restored.seconds,departureSeconds);
    assert.equal(restored.members[0].armor,damagedArmor);
    assert.equal(restored.members[0].aggressor,null);
    for(let i=0;i<100 && region.get('sol').fleetWaves.includes(restored);i++)tickRegion(region,.5);
    assert.ok(!region.get('sol').fleetWaves.some(w=>w.id===wave.id));
    const arrival=region.get(destination).fleetWaves.find(w=>w.id===wave.id);
    assert.equal(arrival.originSystemId,'sol');
    assert.equal(arrival.members[0].id,lead.id);
    assert.equal(arrival.members[0].armor,damagedArmor);
  } finally {
    await save.close();
    unlinkSync(path);
  }
});

