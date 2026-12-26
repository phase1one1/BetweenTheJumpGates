// A page a mission leaves with the pilot (packages/sim/kept-pages.mjs): {id, title, header?, entries:[text]}. One drawing for the docked scene
// and the Journal. The server sends the list only when it changes, so the client keeps the last one.
import {noteRedraw} from './redraw-watch.js';

const add=(root,tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;root.append(node);return node;};
export function drawKeptPage(root,page){
  const sheet=add(root,'section','kept-page');sheet.setAttribute('aria-label',page.title);
  if(page.header)add(sheet,'p','kept-page-header',page.header);
  for(const entry of page.entries){const item=add(sheet,'div','kept-page-entry');for(const text of entry.split('\n\n'))add(item,'p','',text);}
  return sheet;
}
/** The Journal's section: each page folds, by its title. `disclosure` and `line` are the Journal's own helpers. */
export function renderKeptPages(root,pages,{line,disclosure}){
  if(!pages?.length)return;
  noteRedraw('kept-pages');
  const section=line(root,'section',undefined,'kept-pages');
  line(section,'h3','Kept with you');
  for(const page of [...pages].reverse())drawKeptPage(disclosure(section,'page:'+page.id,page.title),page);
}
