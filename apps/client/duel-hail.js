import {createNoticeMemory} from './notice-memory.mjs';

export function createDuelHail(send,openContact,radio,memory=createNoticeMemory()) {
  const orders=document.getElementById('duelOrders'),review=document.getElementById('duelNotice').querySelector('button');
  let controlsKey='',hail;
  function reset(){
    controlsKey='';hail=undefined;
    orders.hidden=true;
    orders.replaceChildren();
  }
  function update(state,pilot,contact){
    const duel=state.duel,verdict=pilot.account?.lastDuel;
    const incoming=duel?.status==='offered' && duel.role==='challenged';
    const extra=duel?.surrenderOffer;
    const reason=verdict&&({defeat:verdict.won?'opponent defeated':'your ship defeated',jump:verdict.won?'opponent jumped':'you jumped',
      landing:verdict.won?'opponent landed':'you landed',departure:verdict.won?'opponent left the system':'you left the system',disconnect:verdict.won?'opponent disconnected':'you disconnected',
      surrender:'surrender', 'negotiated surrender':'agreed surrender'})[verdict.reason]||verdict?.reason;
    const note=incoming ? 'Challenges you to a duel.' :
      extra && !extra.bySelf ? 'Offers surrender terms.' :
      duel?.status==='active' ? 'Duel active.' :
      !duel && verdict ? (verdict.won?'Won duel':'Lost duel')+' · '+reason+' · '+(verdict.won?'+':'−')+verdict.credits+' cr' : '';
    const resultKey=verdict&&'duel:'+verdict.id+':'+Boolean(verdict.won);
    const needsReply=incoming||!!extra&&!extra.bySelf;
    const speaker=duel?.opponentName??verdict?.opponentName;
    hail=note&&speaker&&(duel||!memory.dismissed(resultKey))?{
      id:'duel:'+(duel?.id??verdict.id)+':'+note,speaker,text:note,channel:'direct',controls:review,
      needsReply,silent:!needsReply,ownDismiss:!duel,
    }:undefined;
    const label=duel?'Review hail':'Dismiss';
    if(review.textContent!==label)review.textContent=label;
    review.onclick=()=>{if(duel)openContact('pilots:'+duel.opponentId);else {memory.dismiss(resultKey);hail=undefined;}};
    const peer=contact?.kind==='pilots' && !contact.tradeOnly && state.pilots.find(p=>p.id===contact.id);
    const show=!!peer && !pilot.docked && !pilot.jump && !pilot.trainingRecoverySeconds && !peer.trainingRecoverySeconds && (!duel || duel.opponentId===peer.id);
    const fit=peer && !pilot.disabled && !peer.disabled && pilot.hull>0 && peer.hull>0;
    const credits=pilot.account?.credits ?? 0;
    const signature=JSON.stringify([show,peer?.id,duel?.id,duel?.revision,duel?.standardLoss,duel?.opponentStandardLoss,credits,fit]);
    if(signature===controlsKey)return;
    controlsKey=signature;orders.replaceChildren();orders.hidden=!show;
    if(!show)return;
    function line(content){const p=document.createElement('p');p.textContent=content;orders.append(p);}
    function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;orders.append(b);return b;}
    function order(action,more={}){radio?.();send({action,targetId:peer.id,duelId:duel?.id,revision:duel?.revision,...more});}
    const stake=duel?.standardLoss ?? Math.floor(credits/10);
    if(duel?.status!=='active'){
      line('The loser pays 10% of their credits ('+stake+' cr from your current balance). Destruction, landing, jumping, surrender or disconnect ends the duel. Weapons are restricted near ports and gates.');
      if(!duel){
        button('Challenge to duel',()=>order('challenge',{requestId:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')})).disabled=!fit;
      }else if(incoming){
        button('Accept duel',()=>order('accept')).disabled=!fit;button('Decline duel',()=>order('decline'));
      }else {line('Waiting for '+peer.name+' to answer.');button('Withdraw challenge',()=>order('cancel'));}
      return;
    }
    line('Duel active. Surrender now to pay '+stake+' cr, or offer extra credits on terms your opponent can accept.');
    button('Surrender · '+stake+' cr',()=>order('surrender'));
    if(extra){
      line((extra.bySelf?'Your offer':peer.name+' offers')+' · '+extra.credits+' cr extra on surrender.');
      if(!extra.bySelf){
        button('Accept surrender · receive '+(duel.opponentStandardLoss+extra.credits)+' cr',()=>order('accept-surrender'));
        button('Reject terms',()=>order('reject-surrender'));
      }
    }else if(credits>stake){
      const label=document.createElement('label'),input=document.createElement('input');
      input.type='number';input.min='1';input.max=String(credits-stake);input.step='1';input.required=true;
      label.append('Extra credits',input);orders.append(label);
      button('Offer surrender terms',()=>{if(input.reportValidity())order('offer-surrender',{credits:input.valueAsNumber});});
    }
  }
  return {reset,update,hail:()=>hail,hasOptions:()=>!orders.hidden && !!orders.querySelector('button:not(:disabled)')};
}
