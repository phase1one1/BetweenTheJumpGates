import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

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
globalThis.document={createElement:element,createElementNS:(_,tag)=>element(tag),createTextNode:text=>({textContent:text}),body:element('body')};
const {renderOutfitCard}=await import('./outfit-card.js');
const model={id:'x',name:'Machine spares',grade:'regular',gradeLabel:'Common',installed:false,type:'Cargo',slot:'',massKg:0,massText:'1 hold unit each',boostLabel:'',stats:[],boosts:[],props:[],reqs:[],about:{rows:[]}};

test('the card hands back its foot, so the boarding loot preview can write its hint there',()=>{
  const parent=element('div'),card=renderOutfitCard(parent,model,{about:false}),hint=element('span');
  card.foot.append(hint);// "Click to select · Enter takes it": boarding-loot.js drawCard, while the pointer rests on an item that is not selected
  assert.ok(card.root.children.includes(card.foot));assert.ok(card.foot.children.includes(hint));
});
test('every part of the card a screen asks for exists',()=>{
  const have=new Set(Object.keys(renderOutfitCard(element('div'),model,{about:false}))),folder=fileURLToPath(new URL('./',import.meta.url));
  let asked=0;
  for(const file of readdirSync(folder).filter(name=>/\.m?js$/.test(name)&&!name.endsWith('.test.mjs'))){
    const source=readFileSync(folder+file,'utf8');if(!source.includes("from './outfit-card.js'"))continue;
    for(const [,field] of source.matchAll(/\bcard\.(root|slot|foot|actions|notes|price|note|head|body|stats)\b/g)){asked++;assert.ok(have.has(field),file+' reads card.'+field);}
  }
  assert.ok(asked>3);
});
