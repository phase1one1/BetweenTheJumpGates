// The packet for the cold readers: a recorded flight of the mission shown in the real client, photographed by the clock.
//   node tools/review/packet.mjs <missionId> <port>     (Windows Node; through scripts/mission-review.mjs)
//     --scene <step> [--scenes <count>]   only that scene, recorded from the flights of scene-review.mjs, in <missionId>/scenes/<step>/
//     --keep-recording   shows the recording that is there instead of flying again, and leaves it there
//     --places           takes only the pictures of the places again, from the recording that was kept
//     --sheets           only puts the sheets together again, from the pictures already taken
//     --until <seconds>  only the start of it, to try the script out
// 1. Under Linux Node, record.mjs flies the mission again at a person's pace and writes the flight down.
// 2. The real client is built with that recording as its server, opened in Edge and shown from start to end in real time.
// 3. Every 5 seconds: a picture and the words on the screen. While something fires or a ship is in view: two more pictures, 1 and 2 s later.
// What the readers get says nothing about the makers' intentions; that goes to for-the-judge/.
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {existsSync,mkdirSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {extname,join,resolve,sep} from 'node:path';
import {launchEdge,sleep} from '../validation/lib/edge.mjs';
import {linuxNode,wslPath} from '../validation/lib/host.mjs';
import {viewsOf} from './place-views.mjs';
import {folderOf,root} from './places.mjs';
import {makeSheets} from './sheets.mjs';

const [id,portText]=process.argv.slice(2),port=+portText,scene=process.argv.includes('--scene')?process.argv[process.argv.indexOf('--scene')+1]:undefined,scenes=process.argv.includes('--scenes')?process.argv[process.argv.indexOf('--scenes')+1]:'1';
if(!/^[a-z0-9-]+$/i.test(id??'')||!/^[a-z0-9-]+$/i.test(scene??'x')||!(port>0)){console.error('usage: node tools/review/packet.mjs <missionId> <port> [--scene <step>]');process.exit(2);}
const limits=JSON.parse(readFileSync(join(root,'tools/review/limits.json'),'utf8')),folder=folderOf(id,scene),recording=join(folder,'recording'),frames=join(folder,'frames'),built=join(folder,'client');
// Only the sheets: no flight, no build, no game.
if(process.argv.includes('--sheets')){
  const page=await launchEdge({name:'mission-review',outDir:folder,width:640,height:360});let failed=0;
  try{await page.goto('about:blank');await makeSheets({folder,page,limits});}catch(error){console.error(String(error.stack??error));failed=1;}finally{await page.close();}
  process.exit(failed);
}
const linux=(...args)=>spawnSync('wsl.exe',['--cd',wslPath(root),'-e',linuxNode(),...args],{cwd:root,stdio:['ignore','inherit','inherit']}).status??1;
if(!process.argv.includes('--keep-recording')&&!process.argv.includes('--places')&&linux('tools/review/record.mjs',id,...(scene?[scene,scenes]:[]))){console.error('The flight could not be recorded.');process.exit(1);}
const keep=process.argv.includes('--keep-recording')||process.argv.includes('--places'),info=JSON.parse(readFileSync(join(recording,'info.json'),'utf8'));if(process.argv.includes('--until'))info.seconds=Math.min(info.seconds,+process.argv[process.argv.indexOf('--until')+1]);
const onlyPlaces=process.argv.includes('--places');if(!onlyPlaces)rmSync(frames,{recursive:true,force:true});mkdirSync(frames,{recursive:true});
if(linux('node_modules/vite/bin/vite.js','build','apps/client','--config','tools/review/player/vite.config.mjs','--outDir',wslPath(built),'--emptyOutDir','--logLevel','error')){console.error('The client did not build.');process.exit(1);}

const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wasm':'application/wasm'};
const server=createServer((request,answer)=>{
  const path=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
  if(path==='/game/sortie')return void answer.writeHead(200,{'Content-Type':'application/json'}).end('{"saved":false}');
  const base=path.startsWith('/recording/')?recording:built,file=resolve(base,'.'+(path.startsWith('/recording/')?path.slice(10):path==='/'?'/index.html':path));
  if(!file.startsWith(base+sep)||!existsSync(file)||!statSync(file).isFile())return void answer.writeHead(404).end();
  answer.writeHead(200,{'Content-Type':types[extname(file)]??'application/octet-stream','Cache-Control':'no-store'}).end(readFileSync(file));
});
await new Promise((done,fail)=>server.once('error',fail).listen(port,'127.0.0.1',done));

let page,code=0;
try{
  page=await launchEdge({name:'mission-review',outDir:folder,width:1280,height:720,reducedMotion:false});
  const play=text=>page.js('globalThis.b5Play.'+text),shoot=async()=>(await page.capture({format:'jpeg',quality:82,optimizeForSpeed:true})).result?.data;
  await page.goto(`http://127.0.0.1:${port}/#connect=1`);
  if(!await page.waitForSelector('#callsign',60000))throw Error('The client did not open.');
  await page.type('#callsign','Newcomer');await page.waitFor(`!document.querySelector('#launchButton').disabled`);await page.click('#launchButton');
  if(!await page.waitFor('globalThis.b5Play?.now()>0',60000))throw Error('The recording did not start.');
  const save=(name,data)=>{writeFileSync(join(frames,name),Buffer.from(data,'base64'));return name;},moments=[],words=[],late=[];let next=5,running=true;
  // The words every second, so that no line on the radio is missed.
  const reads=(async()=>{while(running){const began=Date.now();try{const row=JSON.parse(await play('words()?JSON.stringify({at:b5Play.now(),...b5Play.words()}):"null"'));if(row)words.push(row);}catch{}await sleep(Math.max(50,1000-(Date.now()-began)));}})();
  while(!onlyPlaces&&next<=info.seconds){
    const now=await play('now()');if(now<next){await sleep(Math.min(400,(next-now)*1000));continue;}
    const row={at:next,file:save(next+'.jpg',await shoot()),more:[]};late.push(now-next);moments.push(row);
    if(await play('busy()'))for(const extra of [1,2]){for(let t;(t=await play('now()'))<next+extra;)await sleep(Math.max(20,Math.min(200,(next+extra-t)*1000)));row.more.push(save((next+extra)+'.jpg',await shoot()));}
    next+=5;
  }
  running=false;await reads;
  // Each berth from fixed places, without the words on the screen and without the ship.
  const places=[],film=join(frames,'film.json');await play('bare()');
  for(const place of JSON.parse(readFileSync(join(recording,'places.json'),'utf8'))){
    const row={name:place.name,frames:[]};
    for(const view of viewsOf(place)){
      await play(`pose(${JSON.stringify(place.state)},${JSON.stringify(view.at)})`);await sleep(1500);if(await page.js(`!!document.querySelector('dialog[open]')`))throw Error('A window covers '+place.name+'.');
      row.frames.push({file:save(`place-${places.length+1}-${view.name.replaceAll(' ','-')}.jpg`,await shoot()),label:`${view.name} · ${view.metres/1000} km`,metres:view.metres});
    }
    places.push(row);
  }
  const controls=await page.js(`[...document.querySelectorAll('.settings-guide :is(p,dt,dd)')].map(row=>(row.tagName==='DD'?'    ':'')+row.textContent.replace(/\\s+/g,' ').trim()).join('\\n')`);
  if(onlyPlaces)writeFileSync(film,JSON.stringify({...JSON.parse(readFileSync(film,'utf8')),places}));
  else writeFileSync(film,JSON.stringify({seconds:info.seconds,note:info.note,radio:info.radio,moments,words,places,controls,missed:await play('missed'),errors:page.errors.slice(0,5),latest:Math.round(Math.max(...late)*10)/10}));
  await makeSheets({folder,page,limits});
}catch(error){console.error(String(error.stack??error));code=1;}
finally{await page?.close();server.close();rmSync(built,{recursive:true,force:true});if(!code&&!keep)rmSync(recording,{recursive:true,force:true});}
process.exit(code);
