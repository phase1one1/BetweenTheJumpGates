import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes} from 'node:crypto';
import {unlinkSync} from 'node:fs';
import {createRegion,locate,regionalState,tickRegion} from '../../packages/sim/regional.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {observeBerth,visiblePortIntel} from '../../packages/sim/port-intel.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {attachRestrictedSystems} from './restricted-systems.mjs';

test('personal berth observations stay private and preserve the last witnessed market across restart',()=>{
  const name='intel-'+randomBytes(10).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let region=createRegion(),save=openSortieSave(name);
  function join(id,owner) {
    assert.ok(save.join(region,id,owner,id,'meridian-courier'));
    return locate(region,id).pilots.get(id);
  }
  try {
    const p=join('host',key), guest=join('guest',saveSeatKey(randomBytes(32).toString('hex')));
    const epsilon=region.get('epsilon');
    assert.deepEqual(visiblePortIntel(region,p.account),[]);
    Object.assign(p,{docked:true,portId:'station'});
    tickRegion(region,1/30);
    const station=p.account.portIntel.station;
    const quote=station.market.find(g=>g.id==='pressure-seals');
    assert.equal(quote.ask,32);assert.equal(quote.bid,23);
    assert.ok(station.services.includes('Shipyard'));
    assert.ok(station.services.includes('Zócalo'));
    tickRegion(region,1/30);
    assert.equal(station,p.account.portIntel.station);
    assert.equal(p.account.portIntelRevision,1);
    assert.deepEqual(visiblePortIntel(region,guest.account),[]);
    assert.ok(!regionalState(region,p.id).pilots[0].account.portIntel);
    serviceOrder(p,{action:'buy',id:1},epsilon);
    tickRegion(region,1/30);
    const traded=p.account.portIntel.station;
    assert.equal(traded.market.find(g=>g.id==='pressure-seals').stock,quote.stock-1);
    assert.ok(traded.observedAt>station.observedAt);
    Object.assign(p,{docked:false,portId:null});
    tickRegion(region,1/30);
    epsilon.marketStock.station['pressure-seals']-=5;
    tickRegion(region,1/30);
    assert.equal(p.account.portIntel.station,traded);
    Object.assign(p,{docked:true,portId:'surface'});
    tickRegion(region,1/30);
    assert.equal(p.account.portIntel.surface.berth,'Weather station Kilo');
    assert.equal(p.account.portIntel.surface.market.find(g=>g.id==='pressure-seals').ask,61);
    assert.equal(visiblePortIntel(region,p.account).length,2);
    epsilon.tradeRestricted=true;
    tickRegion(region,1/30);
    assert.deepEqual(p.account.portIntel.surface.services,['News feed']);
    assert.deepEqual(p.account.portIntel.surface.market,[]);
    assert.ok(p.account.portIntel.surface.restriction);
    save.commit(region);save.close();
    region=createRegion();save=openSortieSave(name);save.restore(region);
    const back=join('restored',key);
    assert.deepEqual(back.account.portIntel.station,traded);
    attachRestrictedSystems(region);
    const haven=region.get('outer_veil');
    Object.assign(back,{docked:true,portId:haven.privatePort.id});
    observeBerth(haven,back);
    assert.equal(visiblePortIntel(region,back.account).length,2);
    back.account.patrons={haven:true};observeBerth(haven,back);
    assert.equal(visiblePortIntel(region,back.account).length,3);
    back.account.patrons.haven=false;
    assert.equal(visiblePortIntel(region,back.account).length,2);
  } finally {
    save.close();
    unlinkSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
  }
});
