import {createCollisionWarning} from './collision-warning.mjs';

// Collision warning, the screen: a short line under the crosshair (#collisionWarning, inside #reticle) and a hidden live region that
// speaks once per warning. Text and attributes are written only when they change (no rebuilds, no per-tick churn).
// `tone('first' | 'red')` plays through the flight audio (alarm.collision, alarm.collisionRed).
export function createCollisionWarningView({tone}={}) {
  const box=document.querySelector('#collisionWarning'),line=box.querySelector('.cw-line'),hint=box.querySelector('.cw-hint'),live=document.querySelector('#collisionWarningLive');
  const model=createCollisionWarning({tone});
  let shownKey='',spoken='',failed=false;
  const set=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
  return (state,pilot,at)=>{
    let show;
    try {show=model(state,pilot,at);}
    catch (error) { // the flight loop calls this before it reads the controls: a fault here must never reach them
      if (!failed){failed=true;console.error('collision warning failed',error);}
      show={visible:false};
    }
    if (!show.visible) {
      if (!box.hidden)box.hidden=true;
      if (spoken){spoken='';shownKey='';live.textContent='';}
      return;
    }
    if (box.hidden)box.hidden=false;
    if (box.dataset.level!==show.level)box.dataset.level=show.level;
    set(line,show.line);set(hint,show.hint);
    if (show.key!==shownKey){shownKey=show.key;spoken=show.spoken;live.textContent=show.spoken;}
  };
}
