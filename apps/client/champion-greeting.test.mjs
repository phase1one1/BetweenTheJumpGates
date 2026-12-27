import assert from 'node:assert/strict';
import test from 'node:test';
import {championGreeting,nextChampionGreeting} from './champion-greeting.js';
import {championRegistration} from './champion-contact.mjs';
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

test('a warship speaks for its navy, and only a freighter speaks of its load',()=>{
  const ship=(id,more)=>({id,captain:'Rennel',captainTier:'champion',legalRole:'civilian',...more}),hails=more=>new Set(Array.from({length:40},(_,i)=>championGreeting(ship('s'+i,more))?.hail));
  const load=/load|crossings/;
  assert.ok([...hails({kind:'freighter',faction:'civilian'})].some(text=>load.test(text)));
  for(const faction of ['earth','narn','centauri','minbari','drazi'])for(const text of hails({kind:'patrol',faction,navyShip:true}))assert.doesNotMatch(text,/load|crossings|slot|cargo/,faction);
  assert.notDeepEqual(hails({kind:'patrol',faction:'narn',navyShip:true}),hails({kind:'patrol',faction:'centauri',navyShip:true}));
  // A hostile mission warship is filed as a pirate for the law. It still doesn't talk like one, and a Shadow ship doesn't talk.
  for(const text of hails({legalRole:'pirate',faction:'earth',kind:'raider'}))assert.match(text,/EarthForce/);
  assert.deepEqual([...hails({legalRole:'pirate',faction:'shadow',kind:'raider'})],[undefined]);
});

test('an active authored champion retains their own introduction',()=>{
  const ship={championKey:'salt-jackal-prize',hp:100,boardingState:'active'};
  assert.equal(championGreeting(ship),prizeChampions[ship.championKey]);
  assert.equal(championGreeting({...ship,hp:0}),undefined);
  assert.equal(championGreeting({...ship,captain:'Tavi Rusk'}).captain,'Tavi Rusk','a ship stored under the old name keeps it');
});

test('simultaneous champions remain eligible until each introduction is actually played',()=>{
 const a={id:'a',captain:'A',captainTier:'champion',legalRole:'civilian'},b={...a,id:'b',captain:'B',legalRole:'pirate'},heard=new Set();
 const first=nextChampionGreeting([[a,b]],heard);assert.equal(first.ship.id,'a');heard.add(first.ship.id);
 const second=nextChampionGreeting([[a,b]],heard);assert.equal(second.ship.id,'b');heard.add(second.ship.id);
 assert.equal(nextChampionGreeting([[a,b]],heard),undefined);
});

test('a captain of the navy whose mission the pilot flies is no enemy: no sneer, and not called hostile',()=>{
  const ship={id:'narn',championKey:'c',championGreeting:'Turn back.',faction:'narn',hostileNavy:true,hostile:true},heard=new Set();
  assert.equal(nextChampionGreeting([[ship]],heard,{missionSide:{faction:'narn'}}),undefined);
  assert.equal(championRegistration(ship,{missionSide:{faction:'narn'}}),'Navy warship');
  assert.equal(championRegistration(ship,{}),'Hostile navy');assert.equal(championRegistration(ship,{missionSide:{faction:'earth'}}),'Hostile navy');
});
