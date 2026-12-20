// Small DOM helpers shared by the Trading post panels.
export function el(parent,tag,text,className){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(className)node.className=className;
  parent.append(node);
  return node;
}

export function button(parent,label,className){
  const node=el(parent,'button',label,className);
  node.type='button';
  return node;
}

// Quantity box: a text field with a numeric keypad, so the caret survives a rebuild of the desk.
export function quantityInput(parent,{focus,label,value}){
  const input=el(parent,'input');
  input.type='text';input.inputMode='numeric';input.autocomplete='off';
  input.dataset.marketFocus=focus;
  input.setAttribute('aria-label',label);
  input.value=String(value);
  return input;
}

export const credits=n=>n.toLocaleString('en-US')+' cr';
export const signedCredits=n=>(n>0?'+':n<0?'-':'')+credits(Math.abs(n));
export const plural=(n,word,many=word+'s')=>n+' '+(n===1?word:many);

// The desk is rebuilt when live stock changes. Keep the focused control, its caret and what was typed.
export function captureMarketFocus(activeElement=document.activeElement){
  const key=activeElement?.dataset?.marketFocus;
  if(!key)return undefined;
  const text=activeElement instanceof HTMLInputElement&&activeElement.type==='text';
  return {key,...(text&&{start:activeElement.selectionStart,end:activeElement.selectionEnd})};
}

export function restoreMarketFocus(root,saved){
  if(!saved)return;
  const target=root.querySelector('[data-market-focus="'+CSS.escape(saved.key)+'"]');
  if(!target||target.disabled)return;
  target.focus({preventScroll:true});
  if(saved.start!=null&&target instanceof HTMLInputElement)target.setSelectionRange(saved.start,saved.end??saved.start);
}
