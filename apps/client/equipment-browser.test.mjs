import test from 'node:test';
import assert from 'node:assert/strict';

// A very small DOM stand-in: just what equipment-browser.js touches.
class FakeElement {
  constructor(tagName) {
    this.tagName=tagName.toUpperCase();this.children=[];this.attributes={};this.dataset={};this.className='';
    this.listeners={};this.scrollTop=0;this.hidden=false;this._text='';
    const classes=new Set();
    this.classList={add:name=>classes.add(name),remove:name=>classes.delete(name),contains:name=>classes.has(name)};
  }
  get textContent() {return this._text+this.children.map(child=>child.textContent).join('');}
  set textContent(value) {this._text=String(value);this.children=[];}
  get childElementCount() {return this.children.length;}
  append(...nodes) {this.children.push(...nodes);}
  replaceChildren(...nodes) {this.children=[...nodes];this._text='';}
  setAttribute(name,value) {this.attributes[name]=String(value);}
  getAttribute(name) {return this.attributes[name];}
  addEventListener(type,fn) {(this.listeners[type] ??= []).push(fn);}
  scrollIntoView() {this.scrolled=(this.scrolled??0)+1;}
  find(predicate,found=[]) {
    if(predicate(this))found.push(this);
    for(const child of this.children)child.find(predicate,found);
    return found;
  }
  byClass(name) {return this.find(node=>node.className.split(' ').includes(name));}
}
globalThis.document={createElement:tag=>new FakeElement(tag)};

const {equipmentBrowser,findSelectedItem}=await import('./equipment-browser.js');

const items=[
  {id:'a',name:'Alpha',detail:'Primary',value:'10 cr',art:()=>new FakeElement('img')},
  {id:'b',name:'Beta',detail:'Shield',value:'20 cr',rarity:'Rare',art:()=>new FakeElement('img')},
];
function build(view,calls=[]) {
  const parent=new FakeElement('div');
  const browser=equipmentBrowser(parent,{
    source:'test',label:'Test items',items,view,
    inspect:(item,parts)=>{calls.push(item.id);const button=new FakeElement('button');button.textContent='Buy '+item.name;parts.actions.append(button);parts.body.append(new FakeElement('p'));},
  });
  return {parent,browser};
}
const pressed=browser=>browser.grid.children.map(tile=>tile.getAttribute('aria-pressed'));

test('findSelectedItem resolves ids and tolerates stale ones',()=>{
  assert.equal(findSelectedItem(items,'b').name,'Beta');
  assert.equal(findSelectedItem(items,'gone'),undefined);
  assert.equal(findSelectedItem(items,undefined),undefined);
});

test('nothing selected renders a placeholder inspector and calls inspect never',()=>{
  const calls=[];
  const {browser}=build({},calls);
  assert.equal(browser.inspector.classList.contains('is-empty'),true);
  assert.equal(browser.inspector.byClass('eq-placeholder').length,1);
  assert.deepEqual(pressed(browser),['false','false']);
  assert.deepEqual(calls,[]);
});

test('click selects, stores the selection on the view and draws one image',()=>{
  const view={};
  const {browser}=build(view);
  browser.grid.children[1].onclick();
  assert.equal(view.selectedId,'b');
  assert.deepEqual(pressed(browser),['false','true']);
  assert.equal(browser.inspector.dataset.itemId,'b');
  assert.equal(browser.inspector.dataset.rarity,'rare');
  assert.equal(browser.inspector.byClass('eq-art')[0].children.length,1);
  assert.equal(browser.inspector.byClass('eq-title')[0].textContent,'Beta');
  assert.equal(browser.inspector.byClass('eq-actions')[0].children.length,1);
});

test('hover and focus handlers are not attached to tiles',()=>{
  const {browser}=build({selectedId:'a'});
  for(const tile of browser.grid.children) {
    assert.equal(tile.onpointerenter,undefined);
    assert.equal(tile.onfocus,undefined);
    assert.equal(tile.listeners.pointerenter,undefined);
    assert.equal(tile.listeners.focus,undefined);
  }
});

test('selection survives rebuilding the browser from the same view',()=>{
  const view={};
  build(view).browser.grid.children[0].onclick();
  const {browser,parent}=build(view);
  assert.deepEqual(pressed(browser),['true','false']);
  assert.equal(browser.inspector.dataset.itemId,'a');
  assert.equal(parent.byClass('eq-inspector').length,1);
});

test('reselecting keeps the same inspector element and redraw refills it in place',()=>{
  const calls=[];
  const {browser}=build({selectedId:'a'},calls);
  const inspector=browser.inspector,body=inspector.byClass('eq-body')[0];
  browser.redraw();
  assert.equal(inspector.byClass('eq-body')[0],body);
  assert.equal(body.children.length,1);
  assert.deepEqual(calls,['a','a']);
});

test('a stale selected id falls back to the placeholder without changing the view',()=>{
  const view={selectedId:'gone'};
  const {browser}=build(view);
  assert.equal(browser.inspector.classList.contains('is-empty'),true);
  assert.equal(view.selectedId,'gone');
});

test('an empty item list explains itself',()=>{
  const parent=new FakeElement('div');
  const browser=equipmentBrowser(parent,{source:'none',label:'Empty',items:[],emptyText:'Nothing here.'});
  assert.equal(browser.grid.byClass('eq-empty')[0].textContent,'Nothing here.');
  assert.equal(browser.inspector.classList.contains('is-empty'),true);
});
