// A small page: enough of the browser's DOM for the real client (apps/client/main.js) to run in Node.
// It knows structure, text, state and events. It does no layout and no CSS; what CSS hides is listed in screen.mjs.
import {matches,modals,select} from './dom-select.mjs';
import {adopt,hides,touched} from './styles.mjs';

const VOID=new Set(['meta','link','input','br','img','hr','meter-end']);
const camel=name=>name.replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());
const kebab=name=>name.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase());
const entities={amp:'&',lt:'<',gt:'>',quot:'"',nbsp:'\u00a0',times:'×',middot:'·',rarr:'→',larr:'←'};
const decode=text=>text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi,(all,name)=>name[0]==='#'?String.fromCodePoint(name[1]==='x'?parseInt(name.slice(2),16):+name.slice(1)):entities[name]??all);

export class Event {
  constructor(type,init={}){Object.assign(this,{bubbles:false,cancelable:true,defaultPrevented:false,button:0,detail:0},init);this.type=type;}
  preventDefault(){this.defaultPrevented=true;}
  stopPropagation(){this.stopped=true;}
  stopImmediatePropagation(){this.stopped=this.halted=true;}
}
export class EventTarget {
  #listeners=new Map();
  addEventListener(type,listener,options){
    if(!listener)return;
    const rows=this.#listeners.get(type)??[];
    if(!rows.some(row=>row.listener===listener))rows.push({listener,once:options?.once});
    this.#listeners.set(type,rows);
  }
  removeEventListener(type,listener){this.#listeners.set(type,(this.#listeners.get(type)??[]).filter(row=>row.listener!==listener));}
  handle(event){
    event.currentTarget=this;
    for(const row of [...this.#listeners.get(event.type)??[]]){
      if(row.once)this.removeEventListener(event.type,row.listener);
      // As in a browser, one listener that throws does not stop the rest.
      try{if(typeof row.listener==='function')row.listener.call(this,event);else row.listener.handleEvent(event);}catch(error){console.error(error);}
      if(event.halted)return;
    }
    try{if(typeof this['on'+event.type]==='function'&&this['on'+event.type].call(this,event)===false)event.preventDefault();}catch(error){console.error(error);}
  }
  dispatchEvent(event){
    event.target??=this;
    for(let at=this;at;at=at.eventParent){at.handle(event);if(!event.bubbles||event.stopped)break;}
    return !event.defaultPrevented;
  }
}
export class Node extends EventTarget {
  childNodes=[];parentNode=null;
  get eventParent(){return this.parentNode;}
  get parentElement(){return this.parentNode?.nodeType===1?this.parentNode:null;}
  get children(){return this.childNodes.filter(node=>node.nodeType===1);}
  get firstChild(){return this.childNodes[0]??null;}
  get lastChild(){return this.childNodes.at(-1)??null;}
  get firstElementChild(){return this.children[0]??null;}
  get lastElementChild(){return this.children.at(-1)??null;}
  get childElementCount(){return this.children.length;}
  get isConnected(){let at=this;while(at.parentNode)at=at.parentNode;return at.nodeType===9;}
  get ownerDocument(){return globalThis.document;}
  sibling(step,list){const rows=this.parentNode?.[list]??[];return rows[rows.indexOf(this)+step]??null;}
  get nextSibling(){return this.sibling(1,'childNodes');}
  get previousSibling(){return this.sibling(-1,'childNodes');}
  get nextElementSibling(){return this.sibling(1,'children');}
  get previousElementSibling(){return this.sibling(-1,'children');}
  get textContent(){return this.childNodes.map(node=>node.textContent).join('');}
  set textContent(value){this.replaceChildren(...(value===''||value==null?[]:[String(value)]));}
  insert(index,nodes){
    touched();
    const flat=nodes.flatMap(node=>node instanceof Fragment?[...node.childNodes]:[node instanceof Node?node:new Text(node)]);
    const anchor=this.childNodes[index]; // stays put while the nodes that move leave their old places
    for(const node of flat)if(node!==anchor)node.remove();
    let at=anchor?this.childNodes.indexOf(anchor):this.childNodes.length;
    for(const node of flat){
      if(node===anchor)this.childNodes.splice(at,1);
      node.parentNode=this;this.childNodes.splice(at++,0,node);
      if(node.localName==='style'&&this.localName==='head')adopt(node.textContent);
    }
  }
  append(...nodes){this.insert(this.childNodes.length,nodes);}
  prepend(...nodes){this.insert(0,nodes);}
  appendChild(node){this.append(node);return node;}
  insertBefore(node,before){if(before)this.insert(this.childNodes.indexOf(before),[node]);else this.append(node);return node;}
  removeChild(node){node.remove();return node;}
  replaceChildren(...nodes){touched();for(const node of this.childNodes)node.parentNode=null;this.childNodes=[];this.append(...nodes);}
  before(...nodes){this.parentNode?.insert(this.parentNode.childNodes.indexOf(this),nodes);}
  after(...nodes){this.parentNode?.insert(this.parentNode.childNodes.indexOf(this)+1,nodes);}
  replaceWith(...nodes){this.before(...nodes);this.remove();}
  remove(){
    const from=this.parentNode;if(!from)return;
    touched();
    from.childNodes.splice(from.childNodes.indexOf(this),1);this.parentNode=null;
    if(globalThis.document?.activeElement&&this.contains(document.activeElement))document.activeElement=document.body;
  }
  contains(node){for(let at=node;at;at=at.parentNode)if(at===this)return true;return false;}
  querySelector(selector){return select(this,selector,true)[0]??null;}
  querySelectorAll(selector){return select(this,selector);}
}
export class Text extends Node {
  nodeType=3;
  constructor(text){super();this.data=String(text);}
  get textContent(){return this.data;}
  set textContent(value){this.data=String(value);}
  get nodeValue(){return this.data;}
  set nodeValue(value){this.data=String(value);}
}
export class Fragment extends Node {nodeType=11;}

const box={left:0,top:0,right:0,bottom:0,width:0,height:0,x:0,y:0};
export class Element extends Node {
  nodeType=1;attributes=new Map();scrollTop=0;scrollLeft=0;scrollHeight=0;offsetWidth=0;offsetHeight=0;offsetTop=0;
  constructor(tag){
    super();this.localName=tag.toLowerCase();this.tagName=tag.toUpperCase();
    const values={};
    this.style=new Proxy(values,{set:(_,key,value)=>{values[key]=value;if(key==='display'||key==='visibility')touched();return true;},get:(_,key)=>key==='setProperty'?(name,value)=>{values[name]=value;}:key==='removeProperty'?name=>{delete values[name];}:key==='getPropertyValue'?name=>values[name]??'':values[key]??''});
    this.dataset=new Proxy({},{
      get:(_,key)=>typeof key==='string'?this.attributes.get('data-'+kebab(key)):undefined,
      set:(_,key,value)=>{this.setAttribute('data-'+kebab(key),value);return true;},
      has:(_,key)=>this.attributes.has('data-'+kebab(key)),
      deleteProperty:(_,key)=>{this.removeAttribute('data-'+kebab(key));return true;},
      ownKeys:()=>[...this.attributes.keys()].filter(key=>key.startsWith('data-')).map(key=>camel(key.slice(5))),
      getOwnPropertyDescriptor:()=>({enumerable:true,configurable:true}),
    });
    this.classList={
      list:()=>this.className.split(/\s+/).filter(Boolean),
      contains:name=>this.classList.list().includes(name),
      add:(...names)=>{this.className=[...new Set([...this.classList.list(),...names])].join(' ');},
      remove:(...names)=>{this.className=this.classList.list().filter(name=>!names.includes(name)).join(' ');},
      toggle:(name,on=!this.classList.contains(name))=>{this.classList[on?'add':'remove'](name);return on;},
      replace:(from,to)=>{this.classList.remove(from);this.classList.add(to);},
    };
  }
  getAttribute(name){return this.attributes.get(name)??null;}
  hasAttribute(name){return this.attributes.has(name);}
  setAttribute(name,value){value=String(value);if(this.attributes.get(name)!==value)touched();this.attributes.set(name,value);if(document.observing)document.changed(this,name);}
  setAttributeNS(_,name,value){this.setAttribute(name,value);}
  removeAttribute(name){if(this.attributes.delete(name)){touched();if(document.observing)document.changed(this,name);}}
  toggleAttribute(name,on=!this.hasAttribute(name)){if(on)this.setAttribute(name,'');else this.removeAttribute(name);return on;}
  matches(selector){return matches(this,selector);}
  closest(selector){for(let at=this;at?.nodeType===1;at=at.parentNode)if(at.matches(selector))return at;return null;}
  getElementsByTagName(tag){return select(this,tag);}
  set innerHTML(html){this.replaceChildren(...parse(html));}
  get innerHTML(){return this.textContent;}
  insertAdjacentElement(where,node){({beforebegin:'before',afterbegin:'prepend',beforeend:'append',afterend:'after'})[where] && this[({beforebegin:'before',afterbegin:'prepend',beforeend:'append',afterend:'after'})[where]](node);return node;}
  insertAdjacentHTML(where,html){this[({beforebegin:'before',afterbegin:'prepend',beforeend:'append',afterend:'after'})[where]](...parse(html));}
  cloneNode(deep){const copy=createElement(this.localName);for(const [key,value] of this.attributes)copy.setAttribute(key,value);if(deep)copy.append(...this.childNodes.map(node=>node.nodeType===3?node.data:node.cloneNode(true)));return copy;}
  getBoundingClientRect(){return this.id==='space'?{...box,right:1280,bottom:720,width:1280,height:720}:this.id==='reticle'?{...box,left:620,top:340,right:660,bottom:380,width:40,height:40,x:620,y:340}:box;}
  get clientWidth(){return this.getBoundingClientRect().width;}
  get clientHeight(){return this.getBoundingClientRect().height;}
  getClientRects(){return [this.getBoundingClientRect()];}
  hides(){return hides(this);}
  checkVisibility(){for(let at=this;at?.nodeType===1;at=at.parentNode)if(hides(at))return false;return this.isConnected;}
  focus(){if(this.isConnected&&document.activeElement!==this){document.activeElement=this;this.dispatchEvent(new Event('focusin',{bubbles:true}));this.dispatchEvent(new Event('focus'));}}
  blur(){if(document.activeElement===this)document.activeElement=document.body;}
  click(){
    if(this.disabled)return;
    const event=new Event('click',{bubbles:true});
    if(this.type==='checkbox')this.checked=!this.checked;
    this.dispatchEvent(event);
    if(event.defaultPrevented)return;
    if(this.type==='checkbox'||this.type==='radio')this.dispatchEvent(new Event('change',{bubbles:true}));
    if(this.localName==='summary'&&this.parentElement)this.parentElement.open=!this.parentElement.open;
    const form=this.localName==='button'&&!['button','reset'].includes(this.getAttribute('type'))&&this.closest('form');
    if(form&&form.getAttribute('method')==='dialog')this.closest('dialog')?.close(this.value);
    else if(form)form.dispatchEvent(new Event('submit',{bubbles:true,submitter:this}));
  }
  scrollIntoView(){} scrollTo(){} scrollBy(){} animate(){return {cancel(){},finished:Promise.resolve(),addEventListener(){}};} getAnimations(){return [];}
  setPointerCapture(){} releasePointerCapture(){} setCustomValidity(){} reportValidity(){return true;} checkValidity(){return true;} select(){}
  requestPointerLock(){return Promise.resolve();} getContext(){return null;} play(){return Promise.resolve();} pause(){} load(){}
  showPopover(){this.popoverOpen=true;} hidePopover(){this.popoverOpen=false;} togglePopover(){this.popoverOpen=!this.popoverOpen;}
  show(){this.open=true;}
  showModal(){this.open=true;this.modal=true;modals.delete(this);modals.add(this);this.querySelector('[autofocus],button,input,select')?.focus();if(!this.contains(document.activeElement))this.focus();}
  close(value){if(!this.open)return;if(value!==undefined)this.returnValue=value;this.modal=false;this.open=false;modals.delete(this);if(this.contains(document.activeElement))document.activeElement=document.body;setTimeout(()=>this.dispatchEvent(new Event('close')),0);}
  // Controls.
  get options(){return this.querySelectorAll('option');}
  get selectedOptions(){return this.options.filter(option=>option.value===this.value).slice(0,1);}
  get selectedIndex(){return this.options.indexOf(this.selectedOptions[0]);}
  set selectedIndex(index){this.value=this.options[index]?.value;}
  get elements(){const rows=this.querySelectorAll('input,select,textarea,button');return new Proxy(rows,{get:(list,key)=>key in list?list[key]:typeof key==='string'?list.find(row=>row.name===key||row.id===key):undefined});}
  reset(){for(const row of this.elements){row.typed=row.chosen=undefined;}}
  add(option){this.append(option);}
  // Tables.
  part(tag){const node=createElement(tag);this.append(node);return node;}
  createTHead(){return this.querySelector('thead')??this.part('thead');}
  createTBody(){return this.part('tbody');}
  createCaption(){return this.part('caption');}
  insertRow(){return this.part('tr');}
  insertCell(){return this.part('td');}
  get tBodies(){return this.querySelectorAll('tbody');}
  get rows(){return this.querySelectorAll('tr');}
  get text(){return this.textContent;}
  get value(){
    if(this.localName==='select'){const rows=this.options;return (rows.find(row=>row.value===this.chosen)??rows.find(row=>row.hasAttribute('selected'))??rows[0])?.value??'';}
    if(this.localName==='option')return this.getAttribute('value')??this.textContent;
    if(this.localName==='meter'||this.localName==='progress')return Number(this.typed??this.getAttribute('value')??0);
    return this.typed??this.getAttribute('value')??'';
  }
  set value(value){if(this.localName==='select')this.chosen=String(value);else if(this.localName==='option')this.setAttribute('value',value);else this.typed=typeof value==='number'?value:String(value??'');}
}
// Properties that mirror an attribute.
for(const name of ['hidden','disabled','checked','open','required','readOnly','inert'])Object.defineProperty(Element.prototype,name,{configurable:true,get(){return this.attributes.has(name.toLowerCase());},set(on){if(on!==this.attributes.has(name.toLowerCase()))this.toggleAttribute(name.toLowerCase(),!!on);}});
for(const [name,attribute] of [['id','id'],['className','class'],['title','title'],['type','type'],['name','name'],['src','src'],['alt','alt'],['href','href'],['role','role'],['htmlFor','for'],['popover','popover'],['placeholder','placeholder'],['max','max'],['min','min'],['step','step'],['tabIndex','tabindex'],['draggable','draggable'],['lang','lang']])
  Object.defineProperty(Element.prototype,name,{configurable:true,get(){return this.attributes.get(attribute)??'';},set(value){this.setAttribute(attribute,value);}});

export const createElement=tag=>new Element(tag);

export function parse(html){
  const root=new Fragment(),stack=[root];
  for(const [,comment,close,open,attrs,text] of html.matchAll(/(<!--[\s\S]*?-->|<!doctype[^>]*>)|<\/([\w-]+)>|<([\w-]+)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+)/gi)){
    if(comment)continue;
    if(text!==undefined){stack.at(-1).append(new Text(decode(text)));continue;}
    if(close){const at=stack.findLastIndex(node=>node.localName===close.toLowerCase());if(at>0)stack.length=at;continue;}
    // HTML closes these by itself.
    for(const [tag,parent] of [['li','ul'],['option','select'],['p','div']])if(open===tag&&stack.at(-1).localName===tag)stack.pop();
    const node=createElement(open);
    for(const [,name,a,b,c] of attrs.matchAll(/([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g))node.attributes.set(name.toLowerCase(),decode(a??b??c??''));
    stack.at(-1).append(node);
    if(!VOID.has(open.toLowerCase())&&!attrs.endsWith('/'))stack.push(node);
  }
  const nodes=[...root.childNodes];root.replaceChildren();return nodes;
}

export class Document extends Node {
  nodeType=9;hidden=false;readyState='complete';fullscreenElement=null;fullscreenEnabled=true;pointerLockElement=null;visibilityState='visible';observers=[];
  constructor(html,onwards){
    super();this.onwards=onwards;
    this.append(...parse(html));
    this.documentElement=this.children[0];this.head=select(this,'head',true)[0];this.body=select(this,'body',true)[0];this.activeElement=this.body;this.scripts=select(this,'script');
    this.fonts={ready:Promise.resolve(),load:async()=>[]};
  }
  get eventParent(){return this.onwards;}
  get observing(){return this.observers.length>0;}
  changed(target,attributeName){for(const row of this.observers)if(row.root.contains(target)&&(!row.filter||row.filter.includes(attributeName)))row.queue({type:'attributes',target,attributeName,addedNodes:[],removedNodes:[]});}
  createElement(tag){return createElement(tag);}
  createElementNS(_,tag){return createElement(tag);}
  createTextNode(text){return new Text(text);}
  createDocumentFragment(){return new Fragment();}
  getElementById(id){return this.cached(id)??null;}
  cached(id){
    const known=(this.byId??=new Map()).get(id);
    if(known?.id===id&&known.isConnected)return known;
    const found=select(this,'[id="'+id+'"]',true)[0];if(found)this.byId.set(id,found);return found;
  }
  getElementsByTagName(tag){return select(this,tag);}
  hasFocus(){return true;}
  exitPointerLock(){} exitFullscreen(){return Promise.resolve();}
  elementFromPoint(){return null;}
}
