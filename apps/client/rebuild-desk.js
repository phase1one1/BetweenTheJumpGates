import {commodityAboard} from '../../packages/sim/market-cargo.mjs';
import {groundSites} from '../../packages/sim/ground-districts.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import './rebuild-desk.css';

// The Rebuilding tab of a landing site whose districts lie in ruins (packages/sim/ground-districts.mjs): what each district needs, how much of it
// is aboard, and a button that hands over all of it that is wanted. `districts` are the snapshot's rows {id, state, needs?}.
export const needsBuilding=(portId,groundLook)=>groundLook?.portId===portId&&!!groundSites[portId]&&(groundLook.districts??[]).some(row=>row.needs);
const states={whole:'Standing',repaired:'Rebuilt',ruined:'In ruins',burning:'On fire'};
export function rebuildDesk(desk,portId,groundLook,pilot,submit){
  const site=groundSites[portId],rows=groundLook.districts,make=(tag,text,parent,name)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(name)el.className=name;parent.append(el);return el;};
  const up=rows.filter(row=>row.state==='repaired'||row.state==='whole').length;
  make('h3',site.title,desk);make('p',site.intro,desk,'rebuild-intro');make('small',up+' of '+rows.length+' districts standing',desk,'rebuild-count');
  const list=make('ul','',desk,'rebuild-list');
  for(const district of site.districts){
    const row=rows.find(entry=>entry.id===district.id);if(!row)continue;
    const card=make('li','',list,'rebuild-card');card.dataset.state=row.state;card.dataset.resultAnchor='rebuild-'+district.id;
    const head=make('div','',card,'rebuild-head');make('h4',district.name,head);make('span',states[row.state],head,'rebuild-state');
    make('p',(row.state==='ruined'?'Brings back: ':'')+(row.state==='ruined'?district.opens[0].toLowerCase()+district.opens.slice(1)+'.':district.done),card);
    for(const [id,count] of Object.entries(row.needs??{})){
      const aboard=commodityAboard(pilot.account,id),give=Math.min(aboard,count),line=make('div','',card,'rebuild-need'),name=commodities.goods[id].name;
      make('span',name+' × '+count,line);make('small',aboard+' aboard · pays '+site.pay[id]+' cr each',line);
      const button=make('button',give?'Hand over '+give+' · '+give*site.pay[id]+' cr':'None aboard',line);button.type='button';button.disabled=!give;
      button.setAttribute('aria-label',(give?'Hand over '+give+' ':'No ')+name.toLowerCase()+(give?' for ':' aboard for ')+district.name.toLowerCase());
      button.onclick=()=>submit({action:'rebuild',districtId:district.id,commodityId:id,quantity:give});
    }
    make('div','',card).dataset.resultSlot='rebuild-'+district.id;
  }
}
