import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRecoveryReceipt} from './recovery-receipt.js';
import {recoveryReadySeconds} from '../../packages/sim/pilot-defeat.mjs';

test('recovery receipt shows the authoritative berth or truthful fallback, fee and generation confirmation',()=>{
 class Element{
  textContent='';disabled=true;open=false;children=[];
  addEventListener(){}showModal(){this.open=true;}close(){this.open=false;}focus(){this.focused=true;}
  replaceChildren(...children){this.children=children;this.textContent=children.map(child=>child.textContent).join('');}
  append(child){this.children.push(child);this.textContent+=child.textContent;}
 }
 const elements=Object.fromEntries(['recoveryReceipt','confirmRecovery','recoveryBill','recoveryBalance'].map(id=>[id,new Element()])),prior=globalThis.document;let confirmed,released=0;
 globalThis.document={getElementById:id=>elements[id],createTextNode:text=>({textContent:text}),createElement:()=>new Element()};
 try{
  const update=createRecoveryReceipt({release:()=>released++,confirm:g=>confirmed=g}),pilot={trainingRecoverySeconds:recoveryReadySeconds,account:{shipGeneration:3,recoveryDeductible:17,credits:159},recoveryDestination:{portId:'station',name:'Babylon 5'}};
  update(pilot);assert.equal(elements.confirmRecovery.textContent,'Recover docked at Babylon 5 Enter');assert.equal(elements.confirmRecovery.disabled,false);assert.equal(elements.recoveryBill.textContent,'Insurance deductible paid for recovery: 17 cr');assert.equal(elements.recoveryBalance.textContent,'Remaining balance: 159 cr');assert.equal(released,1);elements.confirmRecovery.onclick();assert.equal(confirmed,3);
  pilot.recoveryDestination=null;update(pilot);assert.equal(elements.confirmRecovery.textContent,'Return to flight in this system Enter');delete pilot.recoveryDestination;update(pilot);assert.equal(elements.confirmRecovery.textContent,'Return to flight in this system Enter');update(null);assert.equal(elements.recoveryReceipt.open,false);
 }finally{globalThis.document=prior;}
});
