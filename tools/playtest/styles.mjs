// Which elements the style sheets hide. Only `display` and `visibility` matter here; the layout itself is not modelled.
// Reads the client's own style sheets for a 1280 by 720 window, so a control that Edge hides is hidden from the players too.
import {readFileSync,readdirSync} from 'node:fs';
import {matches} from './dom-select.mjs';

const VIEW={width:1280,height:720};
/** Selectors this engine cannot read. The Edge comparison shows whether one of them matters. */
export const unread=new Set();
const rules=[]; // {selector,value,weight,order,important,key}
let order=0,changes=0,cachedAt=-1,cache=new WeakMap();
/** The page calls this for every change to an element, so an answer is kept until the next one. */
export function touched(){changes++;}

const applies=query=>{
  if(/prefers-reduced-motion:\s*reduce|aspect-ratio|print/.test(query))return false;
  return [...query.matchAll(/\((min|max)-(width|height):\s*([\d.]+)(px|rem)\)/g)].every(([,side,axis,size,unit])=>{const at=size*(unit==='rem'?16:1);return side==='min'?VIEW[axis]>=at:VIEW[axis]<=at;});
};
// Commas and brackets nest in :is(), :not() and :has().
function parts(text){const out=[];let depth=0,from=0;for(let i=0;i<text.length;i++){if('(['.includes(text[i]))depth++;else if(')]'.includes(text[i]))depth--;else if(text[i]===','&&!depth){out.push(text.slice(from,i));from=i+1;}}out.push(text.slice(from));return out.map(part=>part.trim());}
function weight(selector){
  let total=0,rest=selector;
  for(let m;m=/:(is|not|has|where)\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/.exec(rest);){if(m[1]!=='where')total+=Math.max(...parts(m[2]).map(weight));rest=rest.replace(m[0],'');}
  return total+(rest.match(/#[\w-]+/g)??[]).length*10000+(rest.match(/\.[\w-]+|\[[^\]]*\]|:[a-z-]+/g)??[]).length*100+(rest.replace(/[#.:][\w-]+|\[[^\]]*\]/g,'').match(/[a-z][\w-]*/g)??[]).length;
}
function add(selectors,body){
  for(const property of ['display','visibility']){
    const value=[...body.matchAll(new RegExp('(?:^|;)\\s*'+property+'\\s*:\\s*([^;!]+)(!important)?','g'))].at(-1);
    if(!value)continue;
    for(const selector of parts(selectors)){
      if(/::|:(hover|active|visited|before|after|focus-within)\b/.test(selector))continue;
      const last=selector.replace(/\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g,'').split(/[\s>+~]+/).at(-1),key=/#[\w-]+/.exec(last)?.[0]??/\.[\w-]+/.exec(last)?.[0]??/^[a-z][\w-]*/.exec(last)?.[0]??'*';
      rules.push({property,selector,value:value[1].trim(),rank:(value[2]?1e9:0)+weight(selector),order:order++,key});
    }
  }
}
function read(css){
  for(let at=0;at<css.length;){
    const open=css.indexOf('{',at);if(open<0)break;
    let depth=1,end=open+1;for(;end<css.length&&depth;end++)if(css[end]==='{')depth++;else if(css[end]==='}')depth--;
    const head=css.slice(at,open).split(';').at(-1).trim(),body=css.slice(open+1,end-1);
    if(head.startsWith('@media')){if(applies(head))read(body);}
    else if(head.startsWith('@supports')||head.startsWith('@layer'))read(body);
    else if(!head.startsWith('@'))add(head,body);
    at=end;
  }
}
const index=new Map();
export function loadStyles(){
  const folder=new URL('../../apps/client/',import.meta.url),files=readdirSync(folder).filter(file=>file.endsWith('.css'));
  const first=['outfit-rarity.css','flight.css'];
  for(const file of [...first.filter(file=>files.includes(file)),...files.filter(file=>!first.includes(file))])read(readFileSync(new URL(file,folder),'utf8').replace(/\/\*[\s\S]*?\*\//g,''));
  file();
}
function file(){for(const rule of rules.splice(0)){if(!index.has(rule.key))index.set(rule.key,[]);index.get(rule.key).push(rule);}touched();}
/** A <style> element the client adds while it runs. */
export function adopt(css){read(css.replace(/\/\*[\s\S]*?\*\//g,''));file();}
const test=(node,rule)=>{if(rule.dead)return false;try{return matches(node,rule.selector);}catch(error){rule.dead=true;unread.add(rule.selector);return false;}};
function own(node,property){
  let best=null;
  const keys=['*',node.localName,...node.classList.list().map(name=>'.'+name)];if(node.id)keys.push('#'+node.id);
  for(const key of keys)for(const rule of index.get(key)??[])
    if(rule.property===property&&(!best||rule.rank>best.rank||rule.rank===best.rank&&rule.order>best.order)&&test(node,rule))best=rule;
  const inline=node.style[property];
  return inline&&!(best?.rank>=1e9)?inline:best?.value;
}
/** Is this element itself hidden? Its parents are the caller's business. */
export function hides(node){
  if(cachedAt!==changes){cache=new WeakMap();cachedAt=changes;}
  let gone=cache.get(node);
  if(gone===undefined){
    // A sheet that sets `display` beats the hidden attribute and a closed dialog, exactly as in a browser.
    const display=own(node,'display');
    gone=display?display==='none':node.hidden||node.localName==='dialog'&&!node.open||node.hasAttribute('popover')&&!node.popoverOpen;
    if(!gone&&own(node,'visibility')==='hidden')gone=true;
    cache.set(node,gone);
  }
  return gone;
}
