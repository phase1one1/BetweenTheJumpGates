// Text written on every state message (HUD readouts, the operations strip) goes through setText: textContent= replaces the text node
// even when the string is the same, which invalidates style and layout ~30 times a second per element. Never throws on a missing element.
export function setText(element,text){
  if(!element)return element;
  const value=text==null?'':String(text);
  if(element.textContent!==value)element.textContent=value;
  return element;
}
