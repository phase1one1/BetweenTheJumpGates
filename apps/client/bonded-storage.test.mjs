import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';

registerHooks({load(url,context,next){
  if(url.endsWith('.css'))return {format:'module',source:'',shortCircuit:true};
  const loaded=next(url,context);
  return loaded.source&&/apps\/client\/[^/]+\.m?js$/.test(url)?{...loaded,source:String(loaded.source).replace(/import\.meta\.glob\([^)]*\)/g,'({})').replaceAll('import.meta.env',"({BASE_URL:'/'})")}:loaded;
}});
const element=tag=>({tag,children:[],dataset:{},style:{setProperty(){}},className:'',hidden:false,textContent:'',isConnected:true,open:false,
  append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}},prepend(...nodes){this.children.unshift(...nodes);},
  replaceChildren(...nodes){this.children=[];this.append(...nodes);},setAttribute(){},focus(){},remove(){},contains(){return false;},closest(){return null;},addEventListener(){},
  querySelector(){return null;},querySelectorAll(){return [];},classList:{add(){},remove(){},toggle(){},contains(){return false;}},close(){this.open=false;},showModal(){this.open=true;}});
globalThis.document={createElement:element,createElementNS:(_,tag)=>element(tag),createTextNode:text=>({textContent:text}),body:element('body'),activeElement:null,querySelector:()=>null,dispatchEvent(){}};
globalThis.CSS??={escape:String};

const {createBondedStorage}=await import('./bonded-storage.js');
const {installPlan}=await import('./outfitter-install-plan.mjs');
const {addPilot,createWorld}=await import('../../packages/sim/flight.mjs');
const {describePilotFit}=await import('../../packages/sim/flight-content.mjs');
const {default:equipment}=await import('../../packages/sim/flight-equipment.json',{with:{type:'json'}});

test('a part from the ship locker is fitted before the host has answered about the storage',()=>{
  const world=createWorld();addPilot(world,'one','One');const pilot=world.pilots.get('one');
  Object.assign(pilot,{docked:true,portId:'station'});
  const fit=describePilotFit(pilot),outfitId=Object.keys(equipment.outfits).find(id=>{try{const plan=installPlan(fit,{id:'part',outfitId:id});return plan.kind==='direct'&&plan.mountId;}catch{return false;}});
  assert.ok(outfitId,'an outfit that goes straight onto the starter ship');
  pilot.account.items=[...(pilot.account.items??[]),{id:'part',outfitId}];
  const orders=[],asked=[],storage=createBondedStorage({send:order=>asked.push(order)});
  storage.update({},pilot);
  storage.mountWorkspace(element('div'),{pilot,send:order=>orders.push(order),selection:{}});
  assert.equal(storage.view(),undefined,'the host has not answered yet');
  storage.fitFromLocker('part');
  assert.deepEqual(orders.map(order=>[order.action,order.itemId]),[['fitItem','part']]);
  assert.ok(asked.every(order=>order.action==='view'),'nothing else was asked of the storage');
});
