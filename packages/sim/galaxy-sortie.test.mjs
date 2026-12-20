import assert from 'node:assert/strict';
import test from 'node:test';
import source from '../../content/systems/launch40.json' with {type:'json'};
import {neighbors,systemNames,systemProfiles,galaxyPorts} from './galaxy-sortie.mjs';
import {createRegion,regionalState,requestJump} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {portById} from './port-services.mjs';

// Coriana (key 41) is public although its key is above the sealed range.
const isPublic=s=>s.key<36||s.id==='coriana';
test('36 public 2258 destinations use only canonical edges and cannot enter sealed routes',()=>{
  const visited=new Set(['epsilon']);
  for (const id of visited) for(const neighbor of neighbors[id]) visited.add(neighbor);
  assert.equal(visited.size,36); // 35 stations plus Coriana (public field settlement, no port)
  assert.equal(galaxyPorts.length,32);
  const region=createRegion();
  assert.deepEqual(Object.entries(systemNames).sort(),source.systems.filter(isPublic).map(s=>[s.id,s.name]).sort());
  for (const [a,b] of source.edges.filter(edge=>edge.every(k=>isPublic(source.systems.find(s=>s.key===k))))) {
    const from=source.systems.find(s=>s.key===a).id,to=source.systems.find(s=>s.key===b).id;
    assert.ok(neighbors[from].includes(to));
  }
  const byId=new Map(source.systems.map(s=>[s.id,s.key]));
  const edges=new Set(source.edges.map(([a,b])=>[a,b].sort((a,b)=>a-b).join('-')));
  for(const [id,connections] of Object.entries(neighbors)) for(const neighbor of connections) {
    assert.ok(edges.has([byId.get(id),byId.get(neighbor)].sort((a,b)=>a-b).join('-')));
    assert.ok(neighbors[neighbor].includes(id));
  }
  const origin=region.get('valens_passage');
  addPilot(origin,'guest','Guest');
  Object.assign(origin.pilots.get('guest'),{x:origin.gate.x,y:origin.gate.y,z:origin.gate.z});
  for(const system of source.systems.filter(s=>!isPublic(s))) {
    assert.equal(systemNames[system.id],undefined);
    assert.equal(region.has(system.id),false);
    requestJump(origin,'guest',{destination:system.id});
    assert.equal(origin.pilots.get('guest').jump,undefined);
    assert.ok(!JSON.stringify(regionalState(region,'guest')).includes(system.id));
  }
  for (const port of galaxyPorts) {
    assert.ok(region.get(port.systemId).sites.find(s=>s.id===port.id));
    assert.ok(portById.get(port.id).services.bar.news.includes(systemProfiles[port.systemId].brief));
  }
});
