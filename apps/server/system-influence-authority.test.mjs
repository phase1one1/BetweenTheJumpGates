import {test} from 'node:test';
import assert from 'node:assert/strict';
import {systemInfluenceFor} from './mission-engine.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';

test('chart presence and authority follow live Narn occupation while retaining the surrender flag',()=>{
  const region=createRegion();initializeMissionSystem(region,[]);
  const pilot={account:{portIntel:{n:{systemId:'narn'},e:{systemId:'epsilon'},r:{systemId:'ragesh'}}}};
  const graph=region.missionGraph;
  for(const [year,surrender,authority,leading,freed=false] of [
    [2259,false,'narn','narn'],[2259,true,'centauri','centauri'],
    [2260,false,'centauri','centauri'],[2261,true,'centauri','centauri'],[2261,true,'narn','narn',true],
  ]){
    graph.year=year;graph.flags['canon.narnSurrender']=surrender;graph.flags['canon.narnFreed']=freed;
    const chart=systemInfluenceFor(region,pilot,'narn');
    assert.deepEqual(chart.narn.controller,[authority]);
    assert.equal(chart.narn.top[0].faction,leading);
    assert.equal(graph.flags['canon.narnSurrender'],surrender);
    assert.ok(chart.epsilon.controller.length);
    if(year===2261)assert.deepEqual(chart.ragesh.controller,['centauri'],'unrelated control remains authored');
  }
});
