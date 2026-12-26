// Faction consequences P6: the client formatter for the Psi Corps heat gauge, notices, fee and hail entries.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
 mergePsi,rememberPsi,currentPsi,forgetPsi,psiGaugeText,psiGaugeFill,psiSection,roadSection,denialNotice,feeMultiplier,liaisonContacts,dealOffers,replyLabel,tierNames,tierBehaviour,emptyPsiText,
} from './psi-gauge.mjs';

const view=(extra={})=>({tier:2,name:'Notice',band:'40 to 49',sources:['Attacking Psi Corps ships','Carrying flagged telepaths or cargo'],hiding:false,denial:null,fee:null,liaison:[],...extra});

test('the gauge is plain text with a coarse band, never a number alone, and never depends on colour',()=>{
 assert.equal(psiGaugeText(view()),'Tier 2 of 4 · Notice · attention 40 to 49 of 100');
 assert.equal(psiGaugeText(view({tier:0,band:'0 to 9'})),'Tier 0 of 4 · Quiet · attention 0 to 9 of 100');
 assert.equal(psiGaugeText(undefined),emptyPsiText);assert.equal(psiGaugeText({tier:9,band:'x'}),emptyPsiText);
 assert.equal(psiGaugeFill(view()),.5);assert.equal(psiGaugeFill(null),0);
 assert.deepEqual(tierNames,['Quiet','Watch','Notice','Pursuit','Elite']);assert.equal(tierBehaviour.length,5);
});

test('the section lists the gauge, what it means, the top sources, hiding and any docking denial',()=>{
 const section=psiSection(view());
 assert.equal(section.gauge,'Tier 2 of 4 · Notice · attention 40 to 49 of 100');assert.equal(section.empty,'');
 const rows=Object.fromEntries(section.rows);
 assert.match(rows['What this means'],/compliance deal/);assert.equal(rows['Raised by'],'Attacking Psi Corps ships; Carrying flagged telepaths or cargo');
 assert.equal(rows['Hiding'],'Not hiding');assert.equal(rows['Docking'],'No docking denial.');assert.equal(rows['Port fees'],undefined);
 const hot=psiSection(view({tier:3,name:'Pursuit',band:'60 to 69',hiding:true,denial:{text:'Psi Corps pursuit: you are denied docking at Earth-held ports. Safe harbours remain: New Harbor, Mokafa.',fine:300,harbours:['New Harbor','Mokafa'],here:true},fee:{portId:'station',multiplier:1.25}}));
 const hotRows=Object.fromEntries(hot.rows);
 assert.match(hotRows['Hiding'],/^Hiding:/);assert.match(hotRows['Docking'],/Safe harbours remain: New Harbor, Mokafa/);assert.equal(hotRows['Port fees'],'Repairs and rearming are 25 percent dearer here.');
 assert.equal(Object.fromEntries(psiSection(view({tier:0,band:'0 to 9',sources:[]})).rows)['Raised by'],'Nothing');
 assert.equal(psiSection(null).empty,emptyPsiText);assert.deepEqual(psiSection(null).rows,[]);
 assert.equal(JSON.stringify(section).includes('"heat"'),false);
});

test('the docked-port notice and the fee come only from the view; malformed or hostile input is ignored or cleaned',()=>{
 assert.equal(denialNotice(view()),'');assert.equal(denialNotice(view({denial:{text:'  a\u0000b  '}})),'a b');assert.equal(denialNotice(null),'');
 assert.equal(feeMultiplier(view({fee:{portId:'station',multiplier:1.25}}),'station'),1.25);
 assert.equal(feeMultiplier(view({fee:{portId:'station',multiplier:1.25}}),'harbor'),1,'only the berth it names');
 for(const bad of [{portId:'station',multiplier:99},{portId:'station',multiplier:NaN},{portId:'station',multiplier:.5},null])assert.equal(feeMultiplier(view({fee:bad}),'station'),1);
 assert.equal(feeMultiplier(undefined,'station'),1);
 const hostile=psiSection(view({sources:['<img src=x onerror=alert(1)>','x'.repeat(500),42,null,'a','b','c']}));
 assert.ok(Object.fromEntries(hostile.rows)['Raised by'].length<800);
});

test('retained value: a packet without the field or a malformed packet keeps the last good view',()=>{
 forgetPsi();assert.equal(currentPsi(),undefined);
 const good=view();assert.equal(rememberPsi(good),good);assert.equal(rememberPsi(undefined),good);assert.equal(rememberPsi({tier:'x'}),good);assert.equal(currentPsi(),good);
 assert.equal(mergePsi(good,view({tier:3,band:'60 to 69'})).tier,3);
 forgetPsi();assert.equal(currentPsi(),undefined);
});

test('hail list entries for the liaison and deal buttons are validated',()=>{
 const sites=[{id:'proxima-port',kind:'port',name:'Proxima Dock'},{id:'x',kind:'gate',name:'Gate'}];
 assert.deepEqual(liaisonContacts(view({liaison:[{portId:'proxima-port'},{portId:'x'},{portId:'missing'},{bad:1}]}),sites),
  [{kind:'port',id:'psi:proxima-port',key:'port:psi:proxima-port',name:'Corps liaison · Proxima Dock',canTrade:false,psi:true}]);
 assert.deepEqual(liaisonContacts(null,sites),[]);assert.deepEqual(liaisonContacts(view({liaison:[]}),sites),[]);
 const message={name:'Corps liaison',line:'x',label:'Original adaptation',psiDeals:[
  {deal:'bribe',label:'Offer a private payment · 400 cr',price:400,kind:'port',id:'psi:proxima-port'},{deal:'BAD DEAL',label:'x',kind:'port',id:'a'},{deal:'fine',label:'',kind:'port',id:'a'},{deal:'favour',label:'Ask for a favour',kind:'port',id:'psi:proxima-port'},null]};
 assert.deepEqual(dealOffers(message),[{deal:'bribe',label:'Offer a private payment · 400 cr',kind:'port',id:'psi:proxima-port',price:400},{deal:'favour',label:'Ask for a favour',kind:'port',id:'psi:proxima-port'}]);
 assert.deepEqual(dealOffers({}),[]);assert.deepEqual(dealOffers({psiDeals:'nope'}),[]);
 assert.equal(replyLabel(message),'Original adaptation');assert.equal(replyLabel({}),'');
});

test('the hidden road is explained once the pilot has a trust with it, with what it does now and nothing about what comes later',()=>{
 assert.equal(roadSection(view()),null);assert.equal(roadSection(view({road:{trust:0}})),null);assert.equal(roadSection(null),null);assert.equal(roadSection(view({road:{trust:9}})),null);
 const one=roadSection(view({road:{trust:1}})),rows=Object.fromEntries(one.rows);
 assert.match(one.intro,/hide telepaths from the Psi Corps/);assert.match(rows['Their trust in you'],/^\+1 /);assert.match(rows.Warnings,/before you dock/);assert.equal(rows['Safe berth'],undefined);
 assert.match(Object.fromEntries(roadSection(view({road:{trust:2,berth:'open',harbours:['New Harbor','Mokafa']}})).rows)['Safe berth'],/safe harbour \(New Harbor, Mokafa\)/);
 assert.match(Object.fromEntries(roadSection(view({road:{trust:3,berth:'used'}})).rows)['Safe berth'],/^Used this year/);
 const shut=Object.fromEntries(roadSection(view({road:{trust:-2}})).rows);
 assert.match(shut['Their trust in you'],/^−2 /);assert.match(shut['What it means'],/no longer talk to you/);assert.equal(shut.Warnings,undefined);
});
