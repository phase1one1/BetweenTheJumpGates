import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
const root=new URL('../../docs/reviews/',import.meta.url);
const names=process.argv.slice(2);
if(!names.length)names.push('player-skill-review','side-arc-audit','side-arc-consent-review','civilian-ancient-access','loot-economy-review');
if(names.some(name=>!/^[a-z][a-z0-9-]*$/.test(name)))throw Error('Use review basenames only');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let linkMap=new Map();
function inline(s){return esc(s).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\[([^\]]+)\]\(([^)]+)\)/g,(_,label,href)=>linkMap.get(href)===null?'<code>'+label+' ('+href+')</code>':'<a href="'+esc(linkMap.get(href)??href)+'">'+label+'</a>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');}
for(const name of names){
 const source=await readFile(new URL(name+'.md',root),'utf8');linkMap=new Map();
 for(const match of source.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)){
  const href=match[1];if(/^(https?:|#|mailto:)/.test(href))continue;
  if(/\.mjs$/.test(href)){linkMap.set(href,null);continue;}
  const target=new URL(href,root),info=await stat(target);
  if(info.isDirectory()){linkMap.set(href,href.replace(/\/$/,'')+'/index.html');continue;}
  if(/\.(log|txt)$/.test(href)&&href.startsWith('evidence/')){
   const text=await readFile(target,'utf8');if(/"(?:hostKey|ownerKey|deviceKey|password|recoveryKey|accessToken|DATABASE_URL)"\s*:/.test(text))throw Error('Potential credential field in public log '+href);
   const viewHref=href.replace(/\.(log|txt)$/,'-$1.html');await writeFile(new URL(viewHref,root),'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Recorded check output</title><style>body{background:#071018;color:#e3edf2;font:15px/1.6 system-ui;padding:18px}pre{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#a8d9ff}</style><p><a href="../../engagement-validation.html">Engagement validation</a></p><h1>Recorded check output</h1><pre>'+esc(text)+'</pre></html>');linkMap.set(href,viewHref);
  }else if(/\.(png|jpg|webp)$/.test(href)&&!href.startsWith('evidence/')){
   const mapped='evidence/engagement-validation/'+href.split('/').at(-1);await mkdir(new URL('evidence/engagement-validation/',root),{recursive:true});await writeFile(new URL(mapped,root),await readFile(target));linkMap.set(href,mapped);
  }
 }
 const lines=source.split(/\r?\n/);let body='',paragraph=[],list=false,table=false;
 const flush=()=>{if(paragraph.length){body+='<p>'+inline(paragraph.join(' '))+'</p>';paragraph=[];}if(list){body+='</ul>';list=false;}if(table){body+='</tbody></table></div>';table=false;}};
 for(const line of lines){
  const heading=/^(#{1,4}) (.+)$/.exec(line);
  if(!line.trim()){flush();continue;}
  if(heading){flush();const level=Math.min(3,heading[1].length);body+=`<h${level}>${inline(heading[2])}</h${level}>`;continue;}
  if(/^\|/.test(line)){
   if(paragraph.length){body+='<p>'+inline(paragraph.join(' '))+'</p>';paragraph=[];}
   if(!table){body+='<div class="table"><table><tbody>';table=true;}
   if(/^\|[\s:|\-]+\|$/.test(line))continue;
   body+='<tr>'+line.split('|').slice(1,-1).map(c=>'<td>'+inline(c.trim())+'</td>').join('')+'</tr>';continue;
  }
  if(/^[-*] |^\d+\. /.test(line)){
   if(paragraph.length){body+='<p>'+inline(paragraph.join(' '))+'</p>';paragraph=[];}
   if(!list){body+='<ul>';list=true;}body+='<li>'+inline(line.replace(/^[-*] |^\d+\. /,''))+'</li>';continue;
  }
  paragraph.push(line.trim());
 }
 flush();
 await writeFile(new URL(name+'.html',root),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name.replaceAll('-',' '))}</title><style>:root{color-scheme:dark;background:#071018;color:#e3edf2;font:17px/1.65 system-ui}*{box-sizing:border-box}body{max-width:1100px;margin:auto;padding:24px 18px 70px}h1{line-height:1.15}h2,h3{color:#9be5ce;margin-top:2em}a{color:#a8d9ff}p,li,code{overflow-wrap:anywhere}li{margin:10px 0}code{font-size:.86em;background:#142c38;padding:2px 4px}.table{overflow:auto}table{border-collapse:collapse;font-size:.9rem}td{border:1px solid #385462;padding:10px;min-width:100px}tr:first-child{font-weight:700;background:#18313d}nav{margin-bottom:32px}</style><nav><a href="engagement-validation.html">Engagement validation tracker</a> · <a href="${name}.md">Source report</a></nav><main>${body}</main></html>`);
}
console.log('Generated '+names.length+' phone-readable detail reports.');
