// The Contracts terminal's list and detail: one button per contract on the left, the chosen one in full on the right. The choice is kept by
// contract id across redraws (the desk rebuilds on every state change) and falls back to the first contract when it goes.
// No CSS or offer-card.js import, so Node tests can load it.
import {el,contractMeta,payOf,plateOf,renderContractDetail} from './contract-card.mjs';
import {contractTemplateOf} from '../../packages/sim/mission-art.mjs';

export const chooseRow=(rows,id)=>rows.find(row=>row.id===id)??rows[0];

// ctx: {banner,actionButton,disclosure,reward(row),collection(target,row),pickLevel,offerCard(root,row)}
export function createContractBoard(ctx){
  let selectedId,focusedId;
  // The port rebuilds the whole desk (and drops keyboard focus) before it asks for the board, so the focused item is tracked as it happens:
  // focus on or a click of a list button sets it; focus anywhere else, or a click away from the list, clears it.
  if(typeof document!=='undefined'&&document.addEventListener){
    document.addEventListener('focusin',event=>{focusedId=event.target?.dataset?.contractItem;});
    document.addEventListener('pointerdown',event=>{if(!event.target?.dataset?.contractItem)focusedId=undefined;},true);
  }
  function listItem(list,row,select){
    const chosen=row.id===selectedId;
    const item=el(list,'button',undefined,'contract-item'+(row.blockedReason?' blocked':''));
    item.type='button';item.dataset.contractItem=String(row.id);
    item.setAttribute('aria-pressed',chosen?'true':'false');
    const plate=plateOf(row);
    if(plate)ctx.banner(item,plate,{plate:true});else item.className+=' no-art';
    const cap=el(item,'span',undefined,'contract-item-cap');
    el(cap,'strong',row.title);
    const line=el(cap,'span',undefined,'contract-item-line');
    el(line,'span',contractMeta(row.contract||{},contractTemplateOf(row.id)),'contract-item-meta');
    el(line,'span',payOf(row)||'Pay','contract-item-pay');
    if(row.blockedReason){const flag=el(item,'span',row.contract?.accepted?'Accepted':'Unavailable','contract-item-flag');flag.title=row.blockedReason;}
    item.onclick=()=>{focusedId=String(row.id);select(row.id);};
    return item;
  }
  function drawDetail(host,row){
    host.replaceChildren();
    if(row.opening){const panel=el(host,'article',undefined,'contract-detail opening');ctx.offerCard(el(panel,'div',undefined,'contract-detail-body'),row);return;}
    renderContractDetail(host,row,{banner:ctx.banner,actionButton:ctx.actionButton,disclosure:ctx.disclosure,reward:ctx.reward(row),collection:target=>ctx.collection(target,row),pickLevel:ctx.pickLevel});
  }
  return {
    // Gives keyboard focus back to the list button that had it before the desk was redrawn (nothing else may have taken it).
    restoreFocus(root){
      if(focusedId===undefined||(document.activeElement&&document.activeElement!==document.body))return;
      for(const item of root.querySelectorAll('[data-contract-item]'))if(item.dataset.contractItem===focusedId){item.focus({preventScroll:true});return;}
    },
    get selected(){return selectedId;},
    render(root,rows){
      const row=chooseRow(rows,selectedId);
      selectedId=row?.id;
      if(!row)return;
      const board=el(root,'div',undefined,'contract-board');
      const list=el(board,'div',undefined,'contract-list');list.setAttribute('role','group');list.setAttribute('aria-label','Contracts posted at this berth');
      const host=el(board,'section',undefined,'contract-detail-host');
      const items=new Map();
      const select=id=>{
        const next=rows.find(entry=>entry.id===id);
        if(!next||id===selectedId)return;
        selectedId=id;
        for(const [key,item] of items)item.setAttribute('aria-pressed',key===id?'true':'false');
        drawDetail(host,next);
      };
      for(const entry of rows)items.set(entry.id,listItem(list,entry,select));
      drawDetail(host,row);
    },
  };
}
