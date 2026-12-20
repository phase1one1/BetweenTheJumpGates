import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion} from '../../packages/sim/regional.mjs';
import {createArrivalPasses} from './arrival-passes.mjs';
import {attachRestrictedSystems} from './restricted-systems.mjs';

function request(serve,url) {
  const result={};
  serve({params:{token:url.split('/').at(-1)}},{
    set(name,value){result[name]=value;},
    sendStatus(status){result.status=status;},
    sendFile(file,options){Object.assign(result,{status:200,file,...options});},
  });
  assert.equal(result['Cache-Control'],'private, no-store');
  return result;
}

test('private artwork is projected and served only for the current eligible docked pilot', () => {
  const region=createRegion();
  attachRestrictedSystems(region);
  const passes=createArrivalPasses();
  const pilot={id:'pilot',account:{patrons:{}}};
  const wing={id:'wing',account:{patrons:{}}};
  const systems=[...region.values()].filter(world=>world.privatePort);
  assert.equal(systems.length,5);
  assert.deepEqual(passes.urls(region.get('epsilon'),pilot),{});
  assert.equal(request(passes.serveSocial,'/game/social/unknown').status,404);

  for(const world of systems) {
    const portId=world.privatePort.id;
    world.pilots.set(pilot.id,pilot);
    world.pilots.set(wing.id,wing);
    Object.assign(wing,{docked:true,portId});
    Object.assign(pilot,{docked:true,portId});
    assert.deepEqual(passes.urls(world,pilot),{},world.systemId);
    const patrons=world.permit==='haven' ? {haven:true} : {compact:world.permit};
    pilot.account.patrons=patrons;
    pilot.portId='other-berth';
    assert.deepEqual(passes.urls(world,pilot),{});
    pilot.portId=portId;
    const urls=passes.urls(world,pilot);
    assert.match(urls.arrivalArt,/^\/game\/arrival\/[a-f\d]{48}$/);
    assert.match(urls.socialArt,/^\/game\/social\/[a-f\d]{48}$/);
    assert.deepEqual(passes.urls(world,pilot),urls);
    assert.deepEqual(passes.urls(world,wing),{});
    assert.equal(request(passes.serveSocial,urls.arrivalArt).status,404);
    assert.equal(request(passes.serveArrival,urls.socialArt).status,404);
    const social=request(passes.serveSocial,urls.socialArt);
    assert.equal(social.file,portId+'.jpg');
    assert.match(social.root,/social-art[\\/]$/);
    assert.equal(social.cacheControl,false);
    assert.equal(request(passes.serveArrival,urls.arrivalArt).file,world.systemId+'.jpg');

    pilot.account.patrons={};
    assert.equal(request(passes.serveSocial,urls.socialArt).status,404);
    assert.deepEqual(passes.urls(world,pilot),{});
    pilot.account.patrons=patrons;
    const next=passes.urls(world,pilot).socialArt;
    assert.notEqual(next,urls.socialArt);
    pilot.docked=false;
    assert.equal(request(passes.serveSocial,next).status,404);
    pilot.docked=true;
    const beforeDeparture=passes.urls(world,pilot).socialArt;
    world.pilots.delete(pilot.id);
    assert.equal(request(passes.serveSocial,beforeDeparture).status,404);
    world.pilots.set(pilot.id,pilot);
    const beforeDrop=passes.urls(world,pilot).socialArt;
    passes.clear(pilot.id);
    assert.equal(request(passes.serveSocial,beforeDrop).status,404);
    world.pilots.clear();
    pilot.account.patrons={};
  }
});
