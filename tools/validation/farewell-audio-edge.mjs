// Measures and renders the score of a station demolition offline in headless Edge (Edge is muted; nothing plays).
//   node tools/validation/farewell-audio-edge.mjs <port> measure 16,17,19
//   node tools/validation/farewell-audio-edge.mjs <port> render [outDir]
// `render` writes farewell-cinematic.ogg, farewell-original.ogg, a loudness picture of each against the charges, and farewell-audio.json.
import {createServer} from 'node:http';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {extname,join,normalize,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge} from './lib/edge.mjs';

const root=resolve(fileURLToPath(new URL('../..',import.meta.url))),[port,command,extra]=process.argv.slice(2);
if(!Number(port)||!['measure','render'].includes(command))throw Error('Usage: <port> measure <ids> | <port> render [outDir]');
const outDir=resolve(command==='render'&&extra||join(root,'.tmp','evidence','last-light'));mkdirSync(outDir,{recursive:true});
const types={'.js':'text/javascript','.mjs':'text/javascript','.json':'application/json'};
const server=createServer((req,res)=>{
  const url=new URL(req.url,'http://x');
  if(req.method==='POST'&&/^\/save\/[\w-]+\.(ogg|png)$/.test(url.pathname)){
    const chunks=[];req.on('data',c=>chunks.push(c));req.on('end',()=>{writeFileSync(join(outDir,url.pathname.slice(6)),Buffer.concat(chunks));res.writeHead(200).end('ok');});return;
  }
  if(url.pathname==='/'){res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><meta charset="utf-8"><title>farewell audio</title><script type="module" src="/tools/validation/farewell-audio-page.mjs"></script>');return;}
  const file=normalize(join(root,decodeURIComponent(url.pathname)));
  if(!file.startsWith(root)||!/^[\\/](apps|packages|content|tools[\\/]validation)[\\/]/.test(file.slice(root.length))||!existsSync(file)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[extname(file)]??'application/octet-stream','cache-control':'no-store'}).end(readFileSync(file));
});
await new Promise((ok,bad)=>{server.once('error',bad);server.listen(Number(port),'127.0.0.1',ok);});
let page;
try{
  page=await launchEdge({name:'farewell-audio',outDir,width:1000,height:600});
  await page.goto('http://127.0.0.1:'+port+'/');
  if(!await page.waitFor('globalThis.audioReady===true',30000))throw Error('page did not load: '+page.errors.join(' | '));
  if(command==='measure')for(const row of await page.js('measureRecordings('+JSON.stringify(extra.split(','))+')'))console.log(JSON.stringify(row));
  else{
    const result=await page.js('renderFarewell()',600000);
    writeFileSync(join(outDir,'farewell-audio.json'),JSON.stringify(result,null,1)+'\n');
    for(const row of result)console.log(JSON.stringify({...row,curve:undefined}));
  }
  if(page.errors.length)console.log('page errors',page.errors.slice(0,4).join(' | '));
}finally{try{await page?.close();}finally{server.close();server.closeAllConnections?.();}}
