// Headless Edge check of the item boost cards (spec 27.2): builds tools/validation/item-affix-cards with the client's Vite, serves it
// from Windows, and screenshots the real card markup for Rare (1, 2, 3 boosts) and Unique weapon and shield cards.
// Usage: node tools/validation/item-affix-cards-edge.mjs <port> [outDir]      port from your assigned range; outDir defaults to .tmp/item-affix-cards
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {readFileSync,existsSync,mkdirSync} from 'node:fs';
import {extname,join,resolve} from 'node:path';
import {createChecks,launchEdge,sleep} from './lib/edge.mjs';
import {wslPath} from './lib/host.mjs';

const port=Number(process.argv[2]);if(!port)throw new Error('Pass a port from your assigned range.');
const outDir=resolve(process.argv[3]??'.tmp/item-affix-cards'),site=join(outDir,'site');mkdirSync(outDir,{recursive:true});
const root=resolve(import.meta.dirname,'../..');
const node='./.toolchain/node-v'+readFileSync(join(root,'.nvmrc'),'utf8').trim()+'-linux-x64/bin/node';
const build=spawnSync('wsl.exe',['--distribution','Ubuntu-24.04','--cd',root,'--exec',node,'node_modules/vite/bin/vite.js','build','tools/validation/item-affix-cards','--outDir',wslPath(site),'--emptyOutDir'],{encoding:'utf8'});
if(build.status!==0)throw new Error('vite build failed: '+(build.stdout+build.stderr).split('\n').slice(-8).join(' | '));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp'};
const server=createServer((request,response)=>{
  const path=join(site,decodeURIComponent(new URL(request.url,'http://x').pathname).replace(/^\/+/,'')||'index.html');
  const file=existsSync(path)&&!path.endsWith('\\')?path:join(site,'index.html');
  response.setHeader('content-type',types[extname(file)]??'application/octet-stream');response.end(readFileSync(file));
}).listen(port,'127.0.0.1');
const checks=createChecks();let page;
try{
  page=await launchEdge({name:'item-affix-cards',outDir,width:1380,height:1300});
  await page.goto('http://127.0.0.1:'+port+'/');
  checks.check('page rendered',await page.waitFor(`document.body.dataset.ready==='true'`,30000));
  const report=await page.js(`(()=>{const cards=[...document.querySelectorAll('.oc')];return cards.map(card=>({name:card.querySelector('.oc-name')?.textContent,type:card.querySelector('.oc-type-text')?.textContent,
    boosts:[...card.querySelectorAll('.oc-boosts li')].map(li=>li.textContent),regular:[...card.querySelectorAll('.oc-delta-regular')].map(e=>e.textContent),colour:getComputedStyle(card.querySelector('.oc-boosts li')||card).color,
    clipped:card.scrollWidth>card.clientWidth+1}));})()`);
  checks.check('ten cards',report.length===10,String(report.length));
  checks.check('Rare type lines count boosts',report.some(r=>/Rare weapon · 2 boosts/.test(r.type))&&report.some(r=>/Rare weapon · 3 boosts/.test(r.type)),JSON.stringify(report.map(r=>r.type)));
  checks.check('boost lines are blue',report.filter(r=>r.boosts.length).every(r=>r.colour==='rgb(143, 168, 255)'),report.find(r=>r.boosts.length)?.colour);
  checks.check('second comparison against the regular version shows',report.some(r=>r.regular.length),JSON.stringify(report.map(r=>r.regular)));
  checks.check('nothing clipped sideways',report.every(r=>!r.clipped));
  await page.shot('cards');
  console.log(JSON.stringify(report,null,1));
  checks.check('no page errors',page.errors.length===0,page.errors[0]);
}catch(error){checks.check('script completed',false,String(error?.stack??error));}
server.close();
await checks.finish(page,'results.json');
