import test from 'node:test';
import assert from 'node:assert/strict';
import {flightInteraction,siteOwnsInteraction,boardingReviewLabel,nearbyInteractionSite} from '../../apps/client/flight-interaction.mjs';

test('nearby gate owns X even when navigation is plotted elsewhere or an unselected port is listed first',()=>{
 const port={id:'station',kind:'port'},gate={id:'gate',kind:'gate'},contactable=s=>['gate','port'].includes(s.kind);
 for(const target of [undefined,{id:'asteroid',kind:'asteroid'},{id:'remote-port',kind:'port'}]){
  const nearby=nearbyInteractionSite([port,gate],target,contactable);
  assert.equal(nearby,gate);assert.equal(flightInteraction(nearby,true,{id:'prize'}),'gate');
 }
});

test('an explicitly plotted nearby dock remains the X action when envelopes overlap',()=>{
 const gate={id:'gate',kind:'gate'},port={id:'station',kind:'port'},signal={id:'reading',kind:'signal'};
 const contactable=s=>['gate','port'].includes(s.kind);
 for(const selected of [port]){
  const nearby=nearbyInteractionSite([gate,port,signal],selected,contactable);
  assert.equal(nearby,selected);assert.equal(flightInteraction(nearby,true,{id:'prize'}),'site');
 }
 assert.equal(nearbyInteractionSite([gate,port],gate,contactable),gate);
 assert.equal(nearbyInteractionSite([port],{id:'elsewhere'},contactable),port);
 assert.equal(nearbyInteractionSite([],{id:'gate'},contactable),undefined);
});

test('an unusable gate yields to other in-range interactions and does not steal boarding',()=>{
 const gate={id:'gate',kind:'gate'},port={id:'station',kind:'port'},allowed=()=>true;
 assert.equal(nearbyInteractionSite([gate,port],{id:'far'},allowed,false),port);
 const onlyGate=nearbyInteractionSite([gate],undefined,allowed,false);
 assert.equal(onlyGate,gate);
 assert.equal(flightInteraction(onlyGate,false,{id:'prize'}),'boarding');
});

test('a displayed nearby gate owns X even with a remote selected disabled prize',()=>{
  const prize={id:'remote-cutter',disabled:true,x:1900,y:140,z:2100};
  assert.equal(flightInteraction({id:'gate',kind:'gate'},true,prize),'gate');
  assert.equal(boardingReviewLabel(true),'Review boarding');
});

test('displayed station and surface landing actions own X before boarding review',()=>{
  for(const site of [{id:'station',kind:'port'},{id:'planet',kind:'port',surface:true}]){
    assert.equal(flightInteraction(site,true,{disabled:true}),'site');
    assert.equal(siteOwnsInteraction(site,true),true);
  }
});

test('selected boarding remains available when there is no displayed nearby site action',()=>{
  assert.equal(flightInteraction(undefined,false,{disabled:true}),'boarding');
  assert.equal(flightInteraction({kind:'port'},false,{disabled:true}),'boarding');
  assert.equal(boardingReviewLabel(false),'Review boarding · X');
  assert.equal(flightInteraction(undefined,false,undefined),'site');
});

test('ordinary mission markers do not steal boarding interaction',()=>{
  assert.equal(siteOwnsInteraction({kind:'mission'},true),false);
  assert.equal(flightInteraction({kind:'mission'},true,{disabled:true}),'boarding');
  assert.equal(flightInteraction({id:'signal',kind:'beacon'},true,{disabled:true}),'boarding');
});
