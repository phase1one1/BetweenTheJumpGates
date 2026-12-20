import {formatVoices} from '../../packages/sim/node-voices.mjs';
// Attributed voice lines for a mission node (presentation only). Same header styling as the node speaker line; a canon
// speaker carries the "Original adaptation" label exactly like a hail does. Returns the section, or null when there is nothing to show.
export function renderNodeVoices(root,voices,doc=globalThis.document){
  const rows=formatVoices(voices);
  if(!rows.length)return null;
  const section=doc.createElement('section');section.className='mission-voices';section.setAttribute('aria-label','Voices');
  for(const row of rows){
    const quote=doc.createElement('blockquote');quote.className='mission-voice';
    const head=doc.createElement('p');head.className='mission-speaker';head.textContent=row.name;
    if(row.label){const tag=doc.createElement('span');tag.className='mission-label';tag.textContent=row.label;head.append(tag);}
    const text=doc.createElement('p');text.className='mission-voice-text';text.textContent=row.text;
    quote.append(head,text);section.append(quote);
  }
  root.append(section);return section;
}
