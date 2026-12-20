import {noteRedraw} from './redraw-watch.js';
import {rescueLoadStatus} from '../../packages/sim/encounter-memory.mjs';
import {suppliers} from '../../packages/sim/faction-benefits.mjs';
export const transferKey=lot=>lot?lot.eventId+'|'+(lot.clue??''):'';

export function createTransferPanel(panel,plot){
  let key='';
  return lot=>{
    const next=transferKey(lot);
    if(next===key)return;
    key=next;
    panel.hidden=!lot;
    panel.replaceChildren();
    if(!lot)return;
    noteRedraw('transfer routes');
    const title=document.createElement('strong'),detail=document.createElement('span');
    title.textContent=lot.title??'Rescue transfer';
    detail.textContent=rescueLoadStatus(lot)+'. Dock at either port below to deliver.';
    panel.append(title,detail);
    if(lot.clue){
      const clue=document.createElement('span');
      clue.textContent=lot.clue;
      panel.append(clue);
    }
    for(const port of [lot.destination,lot.alternate]){
      const button=document.createElement('button');
      button.type='button';
      button.textContent='Plot '+port.name+' · '+port.credits+' cr';
      const terms=document.createElement('small');
      const faction=suppliers[port.faction]?.name;
      terms.textContent=port.recipient+' · up to +'+port.amount+' '+(faction?faction+' ':'')+'standing';
      button.append(terms);
      button.onclick=()=>plot(port);
      panel.append(button);
    }
  };
}
