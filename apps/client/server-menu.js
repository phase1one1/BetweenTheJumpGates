import './server-menu.css';

const byId=id=>document.getElementById(id);
import {serverUrl,recentServers,rememberServer} from './recent-servers.js';
const fragment=new URLSearchParams(location.hash.slice(1));
const query=new URLSearchParams(location.search);

async function checkLocalServer(){
  const response=await fetch('/game/sortie',{cache:'no-store',signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw Error('Server unavailable. Check the address and try again.');
  const data=await response.json();
  if(typeof data.saved!=='boolean')throw Error('This address did not respond as a game server.');
  return data.saved;
}

// Ask the destination client to check its own public server status. Roster and
// matchmaking requests stay on the destination origin, using its own keys.
function checkRemoteServer(origin){
  return new Promise((resolve,reject)=>{
    const frame=document.createElement('iframe');
    frame.hidden=true;
    frame.title='Check game server';
    frame.referrerPolicy='no-referrer';
    frame.sandbox='allow-scripts allow-same-origin';
    function finish(error,saved){
      clearTimeout(timer);window.removeEventListener('message',receive);frame.remove();
      if(error)reject(error);else resolve(saved);
    }
    function receive(event){
      if(event.source!==frame.contentWindow || event.origin!==origin || event.data?.type!=='b5-server-ready')return;
      if(typeof event.data.saved==='boolean')finish(null,event.data.saved);
      else finish(Error('The server is unavailable.'));
    }
    const timer=setTimeout(()=>finish(Error('Could not confirm this server. Check the address, or open it directly if it runs an older build.')),8000);
    window.addEventListener('message',receive);
    frame.src=origin+'/?serverCheck=1#'+new URLSearchParams({launcher:location.origin});
    document.body.append(frame);
  });
}

let titleScene;
let titleGeneration=0;
async function startTitleView(){
  const generation=++titleGeneration;
  const canvas=byId('titleSpace');
  try{
    const {createTitleScene}=await import('./title-scene.js');
    if(generation!==titleGeneration)return;
    canvas.hidden=false;
    canvas.style.visibility='hidden';
    const view=createTitleScene(canvas);
    titleScene=view;
    await view.ready;
    if(generation===titleGeneration)canvas.style.visibility='visible';
  }catch(error){
    if(generation===titleGeneration)stopTitleView();
    console.warn('Epsilon title view unavailable',error);
  }
}
function stopTitleView(){
  titleGeneration++;
  byId('titleSpace').hidden=true;
  titleScene?.dispose();
  titleScene=undefined;
}
function showMenu(){
  // Server-check frames never need audio or access to volume preferences.
  void import('./music/menu-gesture.mjs').then(({armTitle})=>{
    if(!byId('serverMenu').hidden)armTitle(byId('serverMenu'),byId('launch'),byId('mute'));
  }).catch(()=>{}); // Storage can be unavailable. Keep the menu usable.
  void startTitleView();
  const address=byId('serverAddress'),form=byId('connectForm'),message=byId('serverMessage'),direct=byId('openDirect');
  address.value=location.origin;
  const rows=recentServers();
  for(const row of rows){
    const button=document.createElement('button');
    button.type='button';
    const name=document.createElement('strong'),kind=document.createElement('span');
    name.textContent=new URL(row.origin).host;
    kind.textContent=row.saved?'Saved campaign':'Temporary flight';
    button.append(name,kind);
    button.onclick=()=>{address.value=row.origin;form.requestSubmit();};
    byId('serverList').append(button);
  }
  byId('recentServers').hidden=!rows.length;
  let busy=false;
  form.onsubmit=async event=>{
    event.preventDefault();if(busy)return;
    direct.hidden=true;message.textContent='';
    let destination;
    try{
      const target=serverUrl(address.value);
      const launch=new URLSearchParams({connect:'1'});
      const supplied=new URLSearchParams(target.hash.slice(1));
      for(const key of ['invite','hostKey']){
        const value=supplied.get(key) ?? (target.origin===location.origin?fragment.get(key):null);
        if(value)launch.set(key,value);
      }
      destination=target.origin+'/#'+launch;
      busy=true;form.querySelector('button').disabled=true;address.readOnly=true;
      message.textContent='Connecting to '+target.host+'…';
      const saved=target.origin===location.origin?await checkLocalServer():await checkRemoteServer(target.origin);
      rememberServer(target.origin,saved);
      // A same-document fragment change would leave the title menu running.
      if(target.origin===location.origin){history.pushState(null,'',destination);await openPilots();}
      else location.assign(destination);
    }catch(error){
      message.textContent=error instanceof TypeError?'Enter a valid server address or invite link.':error.message;
      if(destination && new URL(destination).origin!==location.origin){direct.href=destination;direct.hidden=false;}
    }finally{busy=false;form.querySelector('button').disabled=false;address.readOnly=false;}
  };
}

async function openPilots(){
  stopTitleView();
  byId('serverMenu').hidden=true;document.body.classList.remove('title-screen');
  byId('brief').hidden=false;byId('connectedHost').textContent=location.host;
  try{await (await import('./world-picker.js')).chooseWorld();await import('./main.js');}
  catch{byId('status').textContent='The flight client could not load. Refresh the page or change server.';}
}

function pilotAddress(){
  const url=new URL(location.href),keys=new URLSearchParams(url.hash.slice(1));
  return !url.searchParams.has('menu') && ['invite','connect','hostKey'].some(key=>keys.has(key));
}

if(window.parent!==window && query.get('serverCheck')==='1'){
  const launcher=fragment.get('launcher');
  if(launcher && serverUrl(launcher).origin===launcher){
    const saved=await checkLocalServer().catch(()=>null);
    window.parent.postMessage({type:'b5-server-ready',saved},launcher);
  }
}else if(pilotAddress()){
  await openPilots();
}else showMenu();
window.addEventListener('pagehide',stopTitleView);
window.addEventListener('popstate',()=>{if(pilotAddress()!==byId('serverMenu').hidden)location.reload();});
window.addEventListener('pageshow',event=>{if(event.persisted && !pilotAddress())location.reload();});
