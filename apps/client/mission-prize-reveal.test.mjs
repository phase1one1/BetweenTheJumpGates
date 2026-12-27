import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
import {poolItem} from '../../packages/sim/reward-pool.mjs';

// Vite's style and picture imports mean nothing here; the code itself is the shipped one.
registerHooks({load(url,context,next){
  if(url.endsWith('.css'))return {format:'module',source:'',shortCircuit:true};
  const loaded=next(url,context);
  return loaded.source&&/apps\/client\/[^/]+\.m?js$/.test(url)?{...loaded,source:String(loaded.source).replace(/import\.meta\.glob\([^)]*\)/g,'({})').replaceAll('import.meta.env',"({BASE_URL:'/'})")}:loaded;
}});
const element=tag=>({tag,children:[],dataset:{},style:{setProperty(){}},className:'',hidden:false,own:'',listeners:{},isConnected:true,
  get textContent(){return this.own+this.children.map(child=>child.textContent??child).join('');},set textContent(value){this.own=String(value);this.children=[];},
  append(...nodes){for(const child of nodes){const node=typeof child==='string'?{textContent:child}:child;if(node.parent)node.parent.children=node.parent.children.filter(old=>old!==node);node.parent=this;this.children.push(node);}},
  prepend(...nodes){this.children.unshift(...nodes);},replaceChildren(...nodes){this.children=[];this.append(...nodes);},setAttribute(){},focus(){},remove(){},contains(){return false;},scrollIntoView(){},
  addEventListener(type,run){this.listeners[type]=run;},classList:{add(){},remove(){},toggle(){},contains(){return false;}},
  all(){return [this,...this.children.flatMap(child=>child.all?.()??[])];},querySelector(selector){return this.all().find(node=>node.className.split(' ').includes(selector.slice(1)))??null;}});
globalThis.matchMedia=()=>({matches:true});
globalThis.document={createElement:element,createElementNS:(_,tag)=>element(tag),createTextNode:text=>({textContent:text}),body:element('body')};
const {createPrizeReveals}=await import('./mission-prize-reveal.js');
function card({row,status='received',account={},docked=true,...more}){
  const item=poolItem(row,{id:'drop-1'}),pilot={id:'p',docked,portId:'station',loadoutId:'meridian-courier',account:{credits:0,items:status==='received'?[item]:[],...account}},orders=[];
  const prizes=createPrizeReveals({getPilot:()=>pilot,getState:()=>({}),portOrder:order=>{orders.push(order);return 1;}}),host=element('div');
  prizes.mount(host,{id:item.id,name:item.name,rarity:item.rarity,category:item.category,status,prize:{...item,story:'From a friend.'},...more});
  const find=name=>host.all().find(node=>node.className.split(' ').includes(name));
  return {pilot,item,prizes,orders,where:()=>find('mission-prize-where').textContent,buttons:()=>(find('mission-prize-actions')?.children??[]).map(node=>node.textContent),status:()=>find('mission-prize-status').textContent,
    open(){host.all().find(node=>node.className==='shipping-container-trigger').onclick();host.all().find(node=>node.className==='shipping-container-skip').onclick();}};
}
test('the sealed case already says the prize is yours and where it is; opened, fitting it is the only button',()=>{
  const one=card({row:{outfit:'courierDrive',grade:'Rare'}});
  assert.equal(one.where(),'It is yours, in your ship locker.');one.open();
  assert.deepEqual(one.buttons(),['Fit it now']);assert.equal(one.where(),'It is yours, in your ship locker.');
  const flying=card({row:{outfit:'courierDrive',grade:'Rare'},docked:false});flying.open();assert.deepEqual(flying.buttons(),[]);
});
test('a ship order offers its berth and nothing else, and says that it keeps',()=>{
  const order=card({row:{hull:'aurora'}});assert.equal(order.where(),'It is yours, in your ship locker.','the closed case does not say that a ship is in it');order.open();
  assert.match(order.where(),/A ship is yours\. .*in your ship locker.*never expires/);
  assert.ok(order.buttons().every(text=>text==='Berth it here'));
});
test('a prize without room says where it waits and why, has no button, and gets one when it arrives',()=>{
  const chapter=card({row:{outfit:'focus',grade:'Unique'},status:'waiting',berth:'station',chapter:3,account:{pendingLoot:[{destination:'station'}]}});
  assert.match(chapter.where(),/waiting at Babylon 5: your ship locker had no room/);chapter.open();assert.deepEqual(chapter.buttons(),[]);
  chapter.pilot.account.items=[chapter.item];chapter.prizes.update();
  assert.equal(chapter.where(),'It is yours, in your ship locker.');assert.deepEqual(chapter.buttons(),['Fit it now']);
});
