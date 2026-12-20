import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLawHud} from './space-law.js';

class Element {
  constructor(tag) { this.tag=tag; this.children=[]; this.dataset={}; this.hidden=false; this.textContent=''; }
  append(node) { node.remove(); this.children.push(node); node.parentNode=this; }
  prepend(node) { node.remove(); this.children.unshift(node); node.parentNode=this; }
  remove() { if(this.parentNode) this.parentNode.children=this.parentNode.children.filter(child=>child!==this); this.parentNode=null; }
  setAttribute() {}
  replaceChildren() { this.children=[]; }
  focus() {}
}
const all = node => [node,...node.children.flatMap(all)];
test('hijack preview, actions and persistent offer follow the latest snapshot', () => {
  const roots=Object.fromEntries(['navigation','lawControls','activityControls','targetInstrument','targetModel'].map(id=>[id,new Element('div')]));
  const body=new Element('body'), prior=globalThis.document;
  globalThis.document={body,createElement:tag=>new Element(tag),querySelector:selector=>roots[selector.slice(1)]};
  try {
    const sent=[]; const hud=createLawHud(order=>sent.push(order),()=>{},()=>{},()=>{});
    const pilot={id:'p',x:0,y:0,z:0,speed:0,account:{}};
    const target={id:'t',name:'Target',boardable:true,disabled:true,boardingState:'disabled',hull:10,maxHull:100,x:0,y:0,z:0,boardingAttempts:2};
    const state={law:{relationships:[]},sites:[],systemId:'s',hijackOptions:{t:{chance:.00258,gap:4,portName:'Babylon 5'}}};
    hud.update(state,pilot,target);
    const nodes=()=>Object.values(roots).flatMap(all);
    assert.ok(nodes().some(n=>n.textContent.includes('0.26%') && n.textContent.includes('4 classes')));
    const hijack=nodes().find(n=>n.tag==='button' && n.textContent==='Hijack');
    assert.equal(hijack.disabled,false); hijack.onclick();
    assert.deepEqual(sent.pop(),{action:'hijack',targetId:'t',attempt:3});
    state.hijackOptions.t.reason='Protected vessel'; hud.update(state,pilot,target);
    assert.equal(hijack.disabled,true); assert.ok(nodes().some(n=>n.textContent.includes('Protected vessel')));
    state.prizeOffer={shipId:'prize',name:'Prize',portName:'Babylon 5',previousName:'Shuttle',hullFraction:.2,reason:'Cargo will not fit'};
    hud.update(state,pilot,undefined);
    const offer=nodes().find(n=>n.id==='prizeOffer');
    assert.equal(offer.hidden,false);
    const command=all(offer).find(n=>n.textContent==='Take command');
    const park=all(offer).find(n=>n.textContent==='Send to Babylon 5');
    assert.equal(command.disabled,true); park.onclick(); assert.deepEqual(sent.pop(),{action:'prizePark',shipId:'prize'});
    delete state.prizeOffer; hud.update(state,pilot,undefined); assert.equal(offer.hidden,true);
  } finally { globalThis.document=prior; }
});
