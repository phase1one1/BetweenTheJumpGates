import assert from 'node:assert/strict';
import test from 'node:test';
import {championGreeting,nextChampionGreeting} from './champion-greeting.js';
import {prizeChampions} from '../../packages/sim/prize-champions.mjs';

test('generated champions speak according to their registration',()=>{
  const captain={id:'visiting-captain',captain:'Rennel',captainTier:'champion'};
  const greetings=['pirate','smuggler','civilian'].map(legalRole=>championGreeting({...captain,legalRole}));
  assert.equal(new Set(greetings.map(message=>message.hail)).size,3);
  assert.ok(greetings.every(message=>message.captain==='Rennel'));
  for(const change of [{captain:'Unknown'},{disabled:true},{phase:'departing'},{captainTier:'veteran'}]){
    assert.equal(championGreeting({...captain,legalRole:'pirate',...change}),undefined);
  }
});

test('an active authored champion retains their own introduction',()=>{
  const ship={championKey:'salt-jackal-prize',hp:100,boardingState:'active'};
  assert.equal(championGreeting(ship),prizeChampions[ship.championKey]);
  assert.equal(championGreeting({...ship,hp:0}),undefined);
});

test('simultaneous champions remain eligible until each introduction is actually played',()=>{
 const a={id:'a',captain:'A',captainTier:'champion',legalRole:'civilian'},b={...a,id:'b',captain:'B',legalRole:'pirate'},heard=new Set();
 const first=nextChampionGreeting([[a,b]],heard);assert.equal(first.ship.id,'a');heard.add(first.ship.id);
 const second=nextChampionGreeting([[a,b]],heard);assert.equal(second.ship.id,'b');heard.add(second.ship.id);
 assert.equal(nextChampionGreeting([[a,b]],heard),undefined);
});
