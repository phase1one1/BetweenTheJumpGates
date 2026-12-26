import {playRadioCall,radioIdentity} from './radio-presentation.mjs';
import {noteRedraw} from './redraw-watch.js';

export const flightRadioKey=hail=>hail?JSON.stringify([hail.id,hail.speaker,hail.text,hail.title,hail.faction,hail.channel,hail.source,hail.role]):'';

export function createFlightRadioHud(anchor,{focusFlight,play=playRadioCall}={}){
  const element=(tag,className)=>{
    const node=document.createElement(tag);
    node.className=className;
    return node;
  };
  const card=element('aside','mission-hail');
  card.id='flightRadio';card.hidden=true;
  card.setAttribute('aria-label','Flight comms');
  const portraitFrame=element('div','radio-portrait-frame');
  const portrait=element('img','radio-portrait'),insignia=element('img','radio-insignia');
  portrait.alt=insignia.alt='';
  portraitFrame.append(portrait);
  const body=element('div','radio-body'),header=element('div','radio-header');
  const sender=element('div','radio-sender'),speaker=element('strong','radio-speaker'),faction=element('small','radio-faction');
  sender.append(speaker,faction);
  const wave=element('span','radio-wave');wave.setAttribute('aria-hidden','true');
  const title=element('p','radio-title'),text=element('p','radio-text');
  const content=element('div','radio-content'),actions=element('div','radio-actions');
  content.hidden=actions.hidden=true;
  const dismiss=element('button','radio-dismiss');
  dismiss.type='button';dismiss.textContent='×';dismiss.setAttribute('aria-label','Dismiss transmission');
  // The command-key allocator gives live radio actions priority over the close button.
  dismiss.setAttribute('data-flight-slot','');
  dismiss.addEventListener('mousedown',event=>event.preventDefault());
  header.append(insignia,sender,wave,title,text);
  // The lines before this one that nobody has had time to read.
  const earlier=element('div','radio-earlier');earlier.id='flightRadioEarlier';earlier.hidden=true;
  body.append(header,content,actions,earlier);
  card.append(portraitFrame,body,dismiss);
  // Keep the live region mounted even while the visual card is hidden.
  const announcement=element('span','radio-announcement');
  announcement.setAttribute('role','status');announcement.setAttribute('aria-atomic','true');
  anchor.after(announcement);
  anchor.after(card);
  let key='',before='',shown,extras,controls,played=new Set(),exit;
  dismiss.onclick=()=>{shown?.dismiss?.();focusFlight?.();};

  function artwork(image,url){
    image.hidden=!url;
    if(url)image.src=url;
  }
  function clear(immediate=false){
    if(!key && !immediate)return;
    key=before='';shown=undefined;earlier.replaceChildren();earlier.hidden=true;
    announcement.textContent='';
    extras=controls=undefined;content.replaceChildren();actions.replaceChildren();content.hidden=actions.hidden=dismiss.hidden=true;
    clearTimeout(exit);
    if(immediate){card.hidden=true;return;}
    card.dataset.state='closing';
    card.setAttribute('aria-hidden','true');
    exit=setTimeout(()=>{card.hidden=true;},180);
  }
  function render(hail,lines=[]){
    if(!hail){clear();return;}
    const next=flightRadioKey(hail);
    shown=hail;
    if(next!==key){
      key=next;clearTimeout(exit);
      const identity=radioIdentity(hail);
      card.style.setProperty('--radio-accent',identity.color);
      card.dataset.channel=hail.channel??'mission';
      card.dataset.source=hail.source??'';
      body.className='radio-body'+(hail.source==='choice'?' mission-scene-card':'');
      speaker.textContent=identity.speaker;
      faction.textContent=identity.label;
      faction.hidden=identity.speaker.toLowerCase().includes(identity.label.toLowerCase());
      portraitFrame.dataset.kind=identity.portraitKind;
      if(identity.controllerTile!==undefined){
        portraitFrame.style.setProperty('--radio-column',identity.controllerTile%3);
        portraitFrame.style.setProperty('--radio-row',Math.floor(identity.controllerTile/3));
      }
      artwork(portrait,identity.portrait);artwork(insignia,identity.insignia);
      title.hidden=!hail.title;title.textContent=hail.title??'';
      text.hidden=!hail.text||!!hail.richText;text.textContent=hail.text??'';
      wave.replaceChildren(...Array.from({length:7},()=>element('i','')));
      card.dataset.state='open';card.hidden=false;card.removeAttribute('aria-hidden');
      announcement.textContent=[identity.speaker,!faction.hidden&&identity.label,hail.title,hail.text].filter(Boolean).join('. ');
      if(!hail.silent && !played.has(hail.id)){
        played.add(hail.id);
        if(played.size>256)played.delete(played.values().next().value);
        play?.(hail);
      }
      noteRedraw('flight-radio');
    }
    if(hail.content!==extras){
      extras=hail.content;
      content.replaceChildren(...(extras?[extras]:[]));content.hidden=!extras;
    }
    if(hail.controls!==controls){
      controls=hail.controls;
      actions.replaceChildren(...(controls?[controls]:[]));actions.hidden=!controls;
    }
    const rows=lines.map(line=>line.id).join('|');
    if(rows!==before){
      before=rows;earlier.hidden=!rows;
      earlier.replaceChildren(...lines.toReversed().map(line=>{
        const row=element('p',''),who=element('strong',''),identity=radioIdentity({...line,channel:line.channel??'mission'});
        who.textContent=identity.speaker;who.style.color=identity.color;row.append(who,' '+line.text);return row;}));
    }
    dismiss.hidden=!hail.dismiss;
  }
  return {render,reset(){clear(true);played.clear();}};
}
