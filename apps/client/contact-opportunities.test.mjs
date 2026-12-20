import test from 'node:test';
import assert from 'node:assert/strict';
import {contactRows,contactDetail,mergeContacts,opportunityAction} from './contacts-list.mjs';
import {resultSections} from './mission-result-ui.mjs';

test('licence application appears only for an available offer at the issuing berth',()=>{
  const offer={id:'frazi',kind:'license',label:'Narn patrol licence',state:'available',systemId:'narn',portId:'narn-port',destination:'Narn quartermaster'};
  const [contact]=contactRows({list:[{id:'ha_rin',name:'Ha’Rin',relationship:{band:'trusted',opportunities:[offer]}}]});
  const [row]=contact.opportunities;
  assert.equal(contactDetail(contact),'Relationship: Trusted');
  assert.equal(opportunityAction(row,{docked:true,systemId:'narn',portId:'narn-port'}),'apply');
  assert.equal(opportunityAction(row,{docked:true,systemId:'epsilon',portId:'station'}),'plot');
  assert.equal(opportunityAction({...row,state:'requirements'},{docked:true,systemId:'narn',portId:'narn-port'}),undefined);
  assert.equal(opportunityAction({...row,state:'owned'},{docked:true,systemId:'narn',portId:'narn-port'}),undefined);
});

test('changing pilots clears private rows even when the new pilot packet omits contacts',()=>{
  const previous={list:[{id:'ha_rin',name:'Ha’Rin'}]};
  assert.equal(mergeContacts(previous,undefined,{previousId:'a',nextId:'a'}),previous);
  assert.equal(mergeContacts(previous,undefined,{previousId:'a',nextId:'b'}),undefined);
});

test('an unavailable private job shows its reason without a route or venue action',()=>{
  const [contact]=contactRows({list:[{id:'ha_rin',name:'Ha’Rin',relationship:{band:'recommended',opportunities:[
    {id:'work-ha_rin',kind:'work',label:'Clinic relief',state:'unavailable',reason:'The current supply contract is already active.',systemId:'narn',portId:'narn-port'}
  ]}}]});
  const [row]=contact.opportunities;
  assert.equal(row.status,'Unavailable');
  assert.equal(row.reason,'The current supply contract is already active.');
  assert.equal(opportunityAction(row,{docked:true,systemId:'narn',portId:'narn-port'}),undefined);
  assert.equal(opportunityAction(row,{docked:true,systemId:'epsilon',portId:'station'}),undefined);
});

test('the debrief replaces the generic memory only when it can show the concrete outcome',()=>{
  const result={credits:0,relationships:[{contactId:'ha_rin',name:'Ha’Rin',text:'Clinic work is available at Narn.'}],
    remembers:[{contactId:'ha_rin',name:'Ha’Rin',remember:'+'},{contactId:'iona',name:'Iona',remember:'+'}]};
  const {sections}=resultSections(result);
  assert.deepEqual(sections.find(section=>section.id==='relationships').rows,[{text:'Ha’Rin',note:'Clinic work is available at Narn.'}]);
  assert.deepEqual(sections.find(section=>section.id==='remembers').rows.map(row=>row.text),['Iona will remember you']);
});
