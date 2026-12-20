import test from 'node:test';
import assert from 'node:assert/strict';
import {bandLabels,mergeContacts,contactRows,contactDetail,contactsSection,debtText,unresolvedText,emptyContactsText} from './contacts-list.mjs';

const view=()=>({unresolved:2,list:[
  {id:'harbor_broker',name:'Odalys Prin',band:'trusted',debt:1,home:{systemId:'new_harbor',portId:'harbor',label:'New Harbor Exchange, New Harbor'},available:true},
  {id:'copper_foreman',name:'Ilse Dornan',band:'wary',debt:-1,home:{systemId:'copper_exchange',portId:'copper_exchange-port',label:'Copper Exchange Freeport, Copper Exchange'},available:true},
  {id:'canon_gkar',name:"Ambassador G'Kar",band:'neutral',debt:0,home:{systemId:'epsilon',portId:'station',label:'Babylon 5'},available:false},
]});

test('rows carry name, home, trust band and debt direction as words',()=>{
  const rows=contactRows(view());
  assert.deepEqual(rows.map(r=>[r.name,r.trust,r.debtText]),[['Odalys Prin','Trusted','Owes you'],['Ilse Dornan','Wary','You owe'],["Ambassador G'Kar",'Neutral','']]);
  assert.equal(contactDetail(rows[0]),'New Harbor Exchange, New Harbor · Trust: Trusted · Owes you');
  assert.equal(contactDetail(rows[1]),'Copper Exchange Freeport, Copper Exchange · Trust: Wary · You owe');
  assert.equal(contactDetail(rows[2]),'Babylon 5 · Trust: Neutral · Not available in this era');
  assert.deepEqual(Object.keys(bandLabels),['hostile','wary','neutral','friendly','trusted']);
});
test('a progress hint follows the band, and is absent when the server sends none',()=>{
  const rows=contactRows({list:[
    {id:'a',name:'A',band:'neutral',hint:'2 to go for their next request',debt:0,home:{label:'Babylon 5'}},
    {id:'b',name:'B',band:'neutral',hint:'warming',debt:0,home:{label:'Babylon 5'}},
    {id:'c',name:'C',band:'neutral',debt:0,home:{label:'Babylon 5'}}]});
  assert.equal(contactDetail(rows[0]),'Babylon 5 · Trust: Neutral · 2 to go for their next request');
  assert.equal(contactDetail(rows[1]),'Babylon 5 · Trust: Neutral · warming');
  assert.equal(contactDetail(rows[2]),'Babylon 5 · Trust: Neutral');
});
test('every row states trust in text, so colour is never the only cue',()=>{
  for(const band of Object.keys(bandLabels)){
    const [row]=contactRows({list:[{id:'a',name:'A',band,debt:0,home:{label:'Somewhere'}}]});
    assert.match(contactDetail(row),new RegExp('Trust: '+bandLabels[band]));
  }
});
test('unresolved debts summary counts non-zero debts only',()=>{
  assert.equal(unresolvedText(view()),'Unresolved debts: 2');
  assert.equal(unresolvedText({list:[{id:'a',name:'A',band:'neutral',debt:0}]}),'');
  assert.equal(debtText(5),'Owes you');assert.equal(debtText(-5),'You owe');assert.equal(debtText(0),'');
});
test('an omitted or malformed packet keeps the last value',()=>{
  const first=view();
  assert.equal(mergeContacts(undefined,first),first);
  assert.equal(mergeContacts(first,undefined),first);
  assert.equal(mergeContacts(first,null),first);
  assert.equal(mergeContacts(first,{list:'nope'}),first);
  const empty={unresolved:0,list:[]};
  assert.equal(mergeContacts(first,empty),empty,'an empty list is a real update');
});
test('empty and malformed input is safe, unknown bands fall back to neutral, text is cleaned',()=>{
  assert.deepEqual(contactsSection(undefined),{rows:[],summary:'',empty:emptyContactsText});
  assert.deepEqual(contactsSection({list:[]}).rows,[]);
  const [row]=contactRows({list:[{id:'a',name:'  Odd\u0007Name ',band:'legendary',debt:'x',home:{label:'Dock'}},{id:'b'},null]});
  assert.equal(row.name,'Odd Name');assert.equal(row.trust,'Neutral');assert.equal(row.debt,0);
  assert.equal(contactRows({list:[{id:'a',name:'A',band:'trusted'}]})[0].home,'');
  assert.equal(contactDetail(contactRows({list:[{id:'a',name:'A',band:'trusted'}]})[0]),'Trust: Trusted');
});
test('section shape for the pilot screen',()=>{
  const section=contactsSection(view());
  assert.equal(section.rows.length,3);assert.equal(section.summary,'Unresolved debts: 2');assert.equal(section.empty,'');
});
