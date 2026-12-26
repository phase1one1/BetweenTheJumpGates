// CSS selectors for the small page: what the client uses, and an error for anything else.
const parsed=new Map();
const pseudo={
  disabled:node=>node.disabled,enabled:node=>!node.disabled,checked:node=>node.checked,
  modal:node=>!!node.open&&!!node.modal,'popover-open':node=>!!node.popoverOpen,
  'first-child':node=>node.parentNode?.children[0]===node,'last-child':node=>node.parentNode?.children.at(-1)===node,
  empty:node=>!node.childNodes.length,'only-child':node=>node.parentNode?.children.length===1,open:node=>!!node.open,
  'first-of-type':node=>node.parentNode?.children.find(row=>row.localName===node.localName)===node,'last-of-type':node=>node.parentNode?.children.findLast(row=>row.localName===node.localName)===node,
  root:node=>node.localName==='html','focus-visible':node=>document.activeElement===node,focus:node=>document.activeElement===node,
};
// "a.b > c[d], e" as lists of steps from right to left: {tests,link}, link being how the step to its left relates to it.
function parse(selector){
  if(parsed.has(selector))return parsed.get(selector);
  const groups=[];let steps=[],tests=[],link='',at=0;
  const flush=()=>{if(tests.length){steps.push({tests,link});tests=[];link='';}};
  while(at<selector.length){
    const rest=selector.slice(at);let m;
    if(m=/^\s*,\s*/.exec(rest)){flush();groups.push(steps.reverse());steps=[];}
    else if(m=/^\s*([>+~])\s*|^\s+/.exec(rest)){flush();link=m[1]??' ';}
    else if(m=/^\*/.exec(rest))tests.push(()=>true);
    else if(m=/^[a-z][\w-]*/i.exec(rest)){const tag=m[0].toLowerCase();tests.push(node=>node.localName===tag);}
    else if(m=/^#([\w-]+)/.exec(rest)){const id=m[1];tests.push(node=>node.id===id);}
    else if(m=/^\.([\w-]+)/.exec(rest)){const name=m[1];tests.push(node=>node.classList.contains(name));}
    else if(m=/^\[([\w-]+)(?:([~^$*|]?)=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/.exec(rest)){
      const [,name,how,a,b,c]=m,value=a??b??c;
      tests.push(node=>{const own=node.getAttribute(name);if(own===null)return false;if(value===undefined)return true;
        return how==='^'?own.startsWith(value):how==='$'?own.endsWith(value):how==='*'?own.includes(value):how==='~'?own.split(/\s+/).includes(value):own===value;});
    }
    else if(m=/^:has\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/.exec(rest)){const inner=m[1];tests.push(node=>has(node,inner));}
    else if(m=/^:(not|is|where)\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/.exec(rest)){const inner=m[2],want=m[1]!=='not';tests.push(node=>matches(node,inner)===want);}
    else if((m=/^:([\w-]+)/.exec(rest))&&pseudo[m[1]])tests.push(pseudo[m[1]]);
    else if(m=/^:scope/.exec(rest))tests.push((node,scope)=>node===scope);
    else throw Error('tools/playtest: selector not supported: '+selector);
    at+=m[0].length;
  }
  flush();groups.push(steps.reverse());parsed.set(selector,groups);return groups;
}
function fits(node,steps,scope,at=0){
  if(node?.nodeType!==1||!steps[at].tests.every(test=>test(node,scope)))return false;
  if(at===steps.length-1)return true;
  const {link}=steps[at];
  if(link==='>')return fits(node.parentNode,steps,scope,at+1);
  if(link==='+')return fits(node.previousElementSibling,steps,scope,at+1);
  if(link==='~'){for(let up=node.previousElementSibling;up;up=up.previousElementSibling)if(fits(up,steps,scope,at+1))return true;return false;}
  for(let up=node.parentNode;up;up=up.parentNode)if(fits(up,steps,scope,at+1))return true;
  return false;
}
// :has(> a, b): some element below (or after, for + and ~) that fits from here.
function has(node,inner){
  const beside=/(^|,)\s*[+~]/.test(inner),test=':scope '+inner.replace(/,/g,', :scope ');
  const visit=row=>row.children.some(child=>matches(child,test,node)||visit(child));
  if(!beside)return visit(node);
  for(let next=node.nextElementSibling;next;next=next.nextElementSibling)if(matches(next,test,node)||visit(next))return true;
  return false;
}
export const matches=(node,selector,scope)=>parse(selector).some(steps=>fits(node,steps,scope));
/** Dialogs opened with showModal(), oldest first. The client asks for them many times a second. */
export const modals=new Set();
export function select(root,selector,first=false){
  if(selector==='dialog:modal'){const open=[...modals].filter(node=>node.isConnected&&root.contains(node));return first?open.slice(0,1):open;}
  const found=[];
  const visit=node=>{for(const child of node.childNodes)if(child.nodeType===1){if(matches(child,selector,root)){found.push(child);if(first)return true;}if(visit(child))return true;}return false;};
  visit(root);return found;
}
