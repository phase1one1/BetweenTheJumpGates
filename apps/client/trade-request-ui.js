import {incomingPopup,panelSummary} from './trade-request-panel.mjs';
import './trade-request.css';

function line(parent,tag,text) {
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  parent.append(node);
  return node;
}

// The "Pilots in this system" section of the docked Trading post. send({action,id}) goes to the server, which validates everything.
export function renderTradeRequestPanel(parent,rows,notice,send,active) {
  const section=line(parent,'section');
  section.className='trade-request-panel';
  section.setAttribute('aria-labelledby','tradeRequestHeading');
  const heading=line(section,'h4','Trade with other captains');
  heading.id='tradeRequestHeading';
  line(section,'small','Request a trade with a captain docked at this station. They can accept or decline.');
  if(active) {
    const resume=line(section,'button','Resume trade with '+active.partner);
    resume.type='button';resume.className='trade-request-resume';
    // The trade window's own handler brings the open trade back.
    resume.onclick=()=>document.getElementById('resumeTrade')?.click();
  }
  line(section,'small',panelSummary(rows)).className='trade-request-summary';
  const list=line(section,'ul');
  list.className='trade-request-rows';
  for(const row of rows) {
    const item=line(list,'li');
    item.dataset.pilotId=row.id;item.dataset.status=row.status;
    line(item,'strong',row.name);
    const note=line(item,'small',row.note);
    note.id='tradeRequestNote-'+row.id;
    const button=line(item,'button',row.label);
    button.type='button';button.disabled=row.disabled;
    button.setAttribute('aria-label',row.label+' · '+row.name);
    if(row.note)button.setAttribute('aria-describedby',note.id);
    button.onclick=()=>send(row.action==='cancel'?{action:'cancel'}:{action:'request',id:row.id});
  }
  const status=line(section,'p',notice||'');
  status.className='trade-request-notice';status.setAttribute('role','status');
  status.hidden=!notice;
  return section;
}

// The popup the target sees. It opens only while docked, never in flight, so it cannot take the helm's focus. Decline is the
// initial focus so a stray Enter never starts a trade. Escape declines. After either answer it stays closed for that request.
export function createTradeRequestPopup(send) {
  const dialog=document.createElement('dialog');
  dialog.id='tradeRequestPopup';
  dialog.setAttribute('aria-labelledby','tradeRequestPopupTitle');
  dialog.setAttribute('aria-describedby','tradeRequestPopupBody');
  dialog.className='trade-request-popup';
  const title=line(dialog,'h2','Trade request');title.id='tradeRequestPopupTitle';
  const body=line(dialog,'p','');body.id='tradeRequestPopupBody';
  const actions=line(dialog,'div');actions.className='trade-request-actions';
  const accept=line(actions,'button','Accept');accept.type='button';
  const decline=line(actions,'button','Decline');decline.type='button';
  document.body.append(dialog);
  let current,answered,returnFocus;
  function answer(action) {
    if(!current)return;
    answered=current;
    send({action,id:current});
    close();
  }
  function close() {
    current=undefined;
    if(dialog.open)dialog.close();
    if(returnFocus?.isConnected && !document.querySelector('dialog:modal'))returnFocus.focus({preventScroll:true});
    returnFocus=undefined;
  }
  accept.onclick=()=>answer('accept');
  decline.onclick=()=>answer('decline');
  dialog.addEventListener('cancel',event=>{event.preventDefault();answer('decline');});
  return {
    update(view,pilot,portName) {
      const popup=incomingPopup(view,pilot,portName);
      if(!popup){if(current)close();if(!view?.incoming)answered=undefined;return;}
      if(popup.id===answered || popup.id===current)return;
      current=popup.id;
      title.textContent=popup.title;body.textContent=popup.body;
      returnFocus=document.activeElement instanceof HTMLElement && document.activeElement!==document.body?document.activeElement:undefined;
      if(!dialog.open)dialog.showModal();
      decline.focus({preventScroll:true});
    },
    close,
  };
}
