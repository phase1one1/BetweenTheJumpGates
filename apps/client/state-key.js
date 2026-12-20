// A change key for "did this part of the state change?" checks that run on every state message (15 a second).
// JSON.stringify built a 20-100 KB string per call, several calls per message: megabytes of garbage a second, so the heap climbed and
// the collector stalled the page (owner report 2026-11-29: Outfitter would not scroll). This walks the value and folds it into two
// 32-bit hashes instead, so nothing is allocated. Equal values always give equal keys; different values collide with odds of about 2^-53.
// An object declared stable with markStable() is hashed once and remembered by identity (the 67 KB mission offer list the client
// keeps between messages: walking it three times per message cost 80 ms a second on its own).
const view=new DataView(new ArrayBuffer(8));
const frozenHashes=new WeakMap(),stable=new WeakSet();
function hashOf(value){
  let a=0x811c9dc5,b=0x9e3779b1;
  const mix=n=>{a=Math.imul(a^n,0x01000193);b=Math.imul(b+n+0x7f4a7c15,0x85ebca6b);b^=b>>>13;};
  const walk=(v,top)=>{
    switch(typeof v){
      case 'string':{mix(1);mix(v.length);for(let i=0;i<v.length;i++)mix(v.charCodeAt(i));return;}
      case 'number':{mix(2);if(Number.isInteger(v)&&Math.abs(v)<2147483648){mix(v|0);return;}view.setFloat64(0,v);mix(view.getInt32(0));mix(view.getInt32(4));return;}
      case 'boolean':mix(v?3:4);return;
      case 'undefined':case 'function':case 'symbol':mix(5);return;
      case 'bigint':mix(6);walk(String(v));return;
    }
    if(v===null){mix(7);return;}
    if(!top&&stable.has(v)){
      let h=frozenHashes.get(v);
      if(!h){h=hashOf(v);frozenHashes.set(v,h);}
      mix(12);mix(h[0]);mix(h[1]);return;
    }
    if(Array.isArray(v)){mix(8);mix(v.length);for(let i=0;i<v.length;i++)walk(v[i]);return;}
    mix(9);
    for(const key in v){
      if(!Object.hasOwn(v,key)||typeof v[key]==='function'||v[key]===undefined)continue;
      mix(10);walk(key);walk(v[key]);
    }
    mix(11);
  };
  walk(value,true);
  return [a>>>0,b>>>0];
}
export function stateKey(value){
  const [a,b]=hashOf(value);
  return a.toString(36)+'.'+b.toString(36);
}
/** Declare that nobody changes this object any more: stateKey then hashes it once and remembers the result by identity. */
export function markStable(value){
  if(value&&typeof value==='object')stable.add(value);
  return value;
}
