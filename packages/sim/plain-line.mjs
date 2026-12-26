// One short line out of longer prose, for lists and panels. No imports: the server and the client both read this file.
export const PLAIN_LINE_CHARS=150;

// Whole sentences of a text up to `limit` characters: the first always, cut at a word when it is too long by itself. `skip` drops sentences.
const SENTENCE=/(?<!\b(?:Dr|Mr|Mrs|Ms|St)\.)(?<=[.!?][”’"]?)\s+(?=[“‘"\p{Lu}\d])/u;
const closed=text=>(text.match(/“/g)?.length??0)>(text.match(/”/g)?.length??0)?text+'”':text;
export function plainLine(text,limit=PLAIN_LINE_CHARS,{sentences=2,skip=()=>false}={}){
  let out='',count=0;
  for(const sentence of String(text??'').split(/\n+/).flatMap(part=>part.trim().split(SENTENCE))){
    if(!sentence||skip(sentence))continue;
    if(count===sentences||out&&out.length+1+sentence.length>limit)break;
    out+=(out?' ':'')+sentence;count++;
  }
  if(out.length>limit)out=out.slice(0,limit-1).replace(/\s+\S*$/,'')+'…';
  return closed(out);
}
