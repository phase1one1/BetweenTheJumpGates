// Owner report 2026-11-27 (New Harbor): a supply order for tungsten concentrate was filled by buying it at the issuing port's own
// trading post, completing the contract on the spot. Supply orders may only ask for goods the issuing port does not sell.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateMissionContracts,goodsSoldAt,supplyCandidates} from './mission-contracts.mjs';
import {ports} from './port-services.mjs';

test('every market port has supply candidates, and none is sold at that port',()=>{
  for(const port of ports.filter(p=>p.services?.market)){
    const sold=goodsSoldAt(port),candidates=supplyCandidates(port);
    assert.ok(candidates.length,port.id+' has something to order');
    for(const [id] of candidates)assert.ok(!sold.has(id),port.id+' sells '+id);
  }
});

test('generated supply contracts never order a good the issuing port sells (real boards, several seeds and years)',()=>{
  let checked=0;
  for(const seed of ['local-a','local-b','harbor'])for(const year of [2258,2260,2262])for(let epoch=0;epoch<6;epoch++){
    for(const def of generateMissionContracts(seed,year,epoch)){
      if(!def.id.startsWith('contract-supply'))continue;
      const objective=Object.values(def.nodes).map(n=>n.objective).find(o=>o?.type==='supply');
      const port=ports.find(p=>p.id===objective.portId);
      assert.ok(!goodsSoldAt(port).has(objective.commodityId),def.id+' orders '+objective.commodityId+', which '+port.id+' sells');
      checked++;
    }
  }
  assert.ok(checked>10,'checked '+checked+' supply contracts');
});
