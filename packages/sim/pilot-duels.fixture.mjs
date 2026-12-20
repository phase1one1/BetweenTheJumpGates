import assert from 'node:assert/strict';
import {duelView,requestDuel} from './pilot-duels.mjs';

export function startTestDuel(world,challenger,challenged,region=new Map([[world.systemId,world]])){
  assert.equal(requestDuel(region,challenger,{action:'challenge',targetId:challenged.id,requestId:'test-'+challenged.id}),true);
  const {id,revision}=duelView(region,challenged);
  assert.equal(requestDuel(region,challenged,{action:'accept',duelId:id,revision}),true);
  return region;
}
