import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {acceptCommsLog,unreadCount,latestEntry,formatCommsLog,isBattleOpening} from './comms-log.mjs';
import './comms-log.css';
const byId=id=>document.getElementById(id);

// "Comms log" panel: the last 40 hails, parley lines and mission voices this pilot received. The server sends the log to this
// pilot only and only when it changes. The button sits beside Journal, so it is reachable docked and in flight, and carries an
// unread count. Opening the panel marks everything read. Read state is per pilot in sessionStorage (a convenience, not a record).
export function createCommsLogUi({pause=()=>{},locateBattle=()=>false}={}){
  const anchor=byId('openStory'),button=document.createElement('button');
  button.type='button';button.id='openCommsLog';button.hidden=true;button.setAttribute('aria-haspopup','dialog');
  const label=document.createElement('span');label.textContent='Comms log';
  const badge=document.createElement('span');badge.className='comms-badge';badge.hidden=true;badge.setAttribute('aria-live','polite');
  button.append(label,' ',badge);anchor.after(button);
  const dialog=document.createElement('dialog');dialog.id='commsLog';dialog.setAttribute('aria-labelledby','commsLogTitle');
  const head=document.createElement('form');head.method='dialog';
  const title=document.createElement('h2');title.id='commsLogTitle';title.textContent='Comms log';
  const close=document.createElement('button');close.className='close';close.setAttribute('aria-label','Close comms log');close.textContent='×';
  head.append(title,close);
  const note=document.createElement('p');note.className='comms-note';note.textContent='The last 40 transmissions you received, newest first. Personal to you; not saved after the host restarts.';
  const list=document.createElement('ol');list.className='comms-list';list.setAttribute('aria-label','Received transmissions');
  dialog.append(head,note,list);document.body.append(dialog);
  let log={seq:0,entries:[]},readThrough=0,scope,rendered='',battle;
  const storeKey=()=>scope?'epsilon.comms-read.v1:'+scope:null;
  const load=()=>{try{const k=storeKey();readThrough=k?Number(sessionStorage.getItem(k))||0:0;}catch{readThrough=0;}};
  const save=()=>{try{const k=storeKey();if(k)sessionStorage.setItem(k,String(readThrough));}catch{}};
  function draw(){
    const rows=formatCommsLog(log,systemNames),signature=JSON.stringify([rows.map(row=>row.n),readThrough,battle?.id,battle?.detail]);
    if(signature===rendered)return;rendered=signature;
    list.replaceChildren();
    if(!rows.length){const empty=document.createElement('li');empty.className='comms-empty';empty.textContent='No transmissions yet. Hails, replies and mission voices appear here.';list.append(empty);return;}
    for(const row of rows){
      const item=document.createElement('li');item.className='comms-entry comms-'+row.kind;if(row.n>readThrough&&!dialog.open)item.classList.add('comms-new');
      const meta=document.createElement('div');meta.className='comms-meta';
      const who=document.createElement('strong');who.textContent=row.speaker;meta.append(who);
      if(row.label){const tag=document.createElement('span');tag.className='comms-label';tag.textContent=row.label;meta.append(tag);}
      const where=document.createElement('small');where.textContent=[row.time&&row.time+' UTC',row.place].filter(Boolean).join(' · ');meta.append(where);
      const text=document.createElement('p');text.textContent=row.text;
      item.append(meta,text);
      if(isBattleOpening(row,battle)){
        const {id,detail}=battle;
        const stakes=document.createElement('p');stakes.textContent=detail;
        const locate=document.createElement('button');locate.type='button';locate.className='comms-locate-battle';locate.textContent='Locate battle';
        locate.onclick=()=>{if(locateBattle(id))dialog.close();};
        if(detail)item.append(stakes);
        item.append(locate);
      }
      list.append(item);
    }
  }
  function badgeNow(){
    const unread=dialog.open?0:unreadCount(log,readThrough);
    badge.hidden=unread===0;badge.textContent=String(unread);
    button.setAttribute('aria-label','Comms log'+(unread?' · '+unread+' unread':''));
    button.dataset.unread=String(unread);
  }
  button.onclick=()=>{
    pause();draw();readThrough=latestEntry(log);save();badgeNow();dialog.showModal();rendered='';draw();
  };
  dialog.addEventListener('close',()=>{
    readThrough=latestEntry(log);save();badgeNow();rendered='';draw();
    if(!byId('hud').hidden&&!document.querySelector('dialog:modal'))byId('space').focus({preventScroll:true});
  });
  return {
    setIdentity({worldId,pilotId}={}){const next=typeof worldId==='string'&&typeof pilotId==='string'&&worldId&&pilotId?JSON.stringify([worldId,pilotId]):null;if(next===scope)return;scope=next;log={seq:0,entries:[]};battle=undefined;rendered='';load();},
    // `state.commsLog` arrives only when it changed; a packet without it keeps the last log.
    update(state,activeBattle){
      if(state?.commsLog)log=acceptCommsLog(log,state.commsLog);
      battle=activeBattle;
      button.hidden=false;
      if(dialog.open){readThrough=latestEntry(log);save();}
      badgeNow();if(dialog.open)draw();
    },
    reset(){if(dialog.open)dialog.close();scope=battle=undefined;log={seq:0,entries:[]};readThrough=0;rendered='';button.hidden=true;badgeNow();list.replaceChildren();},
  };
}
