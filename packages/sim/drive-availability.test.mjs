import assert from 'node:assert/strict';
import test from 'node:test';
import {outfitStock} from './flight-content.mjs';
import {outfitAvailable} from './ship-shop.mjs';
import {portById} from './port-services.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';

const drive=id=>outfitStock.find(item=>item.id===id);
const outfitterPorts=[...portById.values()].filter(port=>port.kind!=='planet'&&port.services?.hangar&&port.services.hangar.outfitter!==false);
const available=(port,item,account={patrons:{}})=>outfitAvailable({portId:port.id,account},port.services.hangar,port.systemId,item);

test('the Courier vector drive is on the shelf at every port with an outfitter',()=>{
  assert.ok(outfitterPorts.length>=14);
  for(const port of outfitterPorts)assert.equal(available(port,drive('courierDrive')),true,port.id);
});

test('the House transit drive is sold at Centauri ports, by their system culture, and nowhere else',()=>{
  const centauri=outfitterPorts.filter(port=>systemProfiles[port.systemId]?.culture==='centauri');
  assert.ok(centauri.length>=1);
  for(const port of outfitterPorts)assert.equal(available(port,drive('houseDrive')),centauri.includes(port),port.id);
});

test('the Veil phase drive is never on a dealer shelf without the Shadow compact',()=>{
  for(const port of outfitterPorts)assert.equal(available(port,drive('phaseDrive')),false,port.id);
  assert.equal(drive('phaseDrive').permit,'shadow');
});
