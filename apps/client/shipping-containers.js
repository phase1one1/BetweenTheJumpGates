import {containerPool,eliteUniqueChance,equipmentSources,rewardFamilies,rewardOdds,rewardPresentationOdds,shippingContainers} from '../../packages/sim/loot-sources.mjs';
import {availableRegionalVaults,regionalVaults} from '../../packages/sim/regional-vaults.mjs';
import {eliteDesign} from '../../packages/sim/elite-uniques.mjs';
import {rarityLabel} from './rarity-label.mjs';
import {equipmentMissionSources} from '../../packages/sim/equipment-source-guide.mjs';
import {containerFrame,preloadContainer} from './shipping-container-reveal.js';
import {spendNote} from './market-view.mjs';

function line(parent,tag,text){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;parent.append(node);return node;}
const percent=(value)=>Number(value.toFixed(6)).toLocaleString('en-US',{maximumFractionDigits:6})+'%';
const rarityOdds=odds=>Object.entries(rewardPresentationOdds(odds)).map(([rarity,chance])=>rarityLabel(rarity)+' '+percent(chance)).join(' · ');
const cr=n=>n.toLocaleString('en-US')+' cr';

// Three shades on the odds bar. An Elite Unique is a Unique, so it is counted with them.
export const oddsShares=odds=>{
  const shown=rewardPresentationOdds(odds);
  return [['Regular',shown.Regular??0],['Rare',shown.Rare??0],['Unique',(shown.Unique??0)+(shown['Elite Unique']??0)]];
};

// Used by the Trading post (the Sealed containers view) and by the Outfitter's regional vaults, so both have the same cards and the same in-place confirmation.
// `reserve` is the crew pay held back; a purchase that dips into it gets a warning.
export function shippingContainerDesk(desk,pilot,send,selection,warrantControl,opening,reviewReceipt,{regional=false,reserve=0}={}){
  const a=pilot.account,sequence=a.containerSequence ?? 0;
  const containers=regional?availableRegionalVaults(pilot):shippingContainers;
  const canReview=!!a.lastContainer&&(!regional||(a.lastContainer.portId===pilot.portId&&regionalVaults.some(lot=>lot.id===a.lastContainer.containerId)));
  if(!containers.length&&!canReview)return;
  if(selection.containerQuoteSequence!==sequence){delete selection.containerConfirm;selection.containerQuoteSequence=sequence;}
  // The Trading post shows the containers as a view of its own. The Outfitter keeps them in a fold, since the page is busy.
  const section=line(desk,regional?'details':'section');section.className='shipping-containers';
  section.toggleAttribute('data-regional',regional);
  if(regional){
    section.open=selection.containersOpen ?? false;
    section.ontoggle=()=>{
      if(!section.isConnected)return;
      selection.containersOpen=section.open;
      if(!section.open&&selection.containerConfirm){
        delete selection.containerConfirm;
        refresh();
      }
    };
    line(section,'summary','Regional vault deliveries').dataset.containerFocus='summary';
  }else{
    const head=line(section,'div');head.className='market-head';
    line(head,'h2','Sealed containers');
  }
  line(section,'p','Each holds one random piece of ship equipment, sent to your storage. You may get something you own or can’t fit. Buying a known item at an outfitter is the sure upgrade.').className='shipping-container-lead';
  const cards=line(section,'div');cards.className='shipping-container-tiers';
  const acts=new Map();
  for(const container of containers){
    const card=line(cards,'article');card.dataset.container=container.id;
    card.dataset.artTier=container.artTier??container.id;
    const image=containerFrame(card.dataset.artTier,'closed');
    if(image)card.append(image);
    const title=line(card,'h3',container.name.replace(' shipping container',''));
    line(title,'span',cr(container.price));
    const shares=oddsShares(container.odds);
    const bar=line(card,'div');bar.className='container-odds';bar.setAttribute('aria-hidden','true');
    for(const [rarity,chance] of shares){
      if(!chance)continue;
      const segment=line(bar,'i');segment.style.flex=chance+' 0 3px';segment.dataset.rarity=rarity;
    }
    const key=line(card,'p');key.className='container-key';
    for(const [rarity,chance] of shares){const span=line(key,'span',percent(chance)+' '+rarity);span.dataset.rarity=rarity;if(!chance)span.className='none';}
    if(container.eliteBaseIds){
      const poolDetails=line(card,'details');
      poolDetails.open=selection.openElitePools?.has(container.id)??false;
      poolDetails.ontoggle=()=>{
        if(!poolDetails.isConnected)return;
        const expanded=selection.openElitePools??=new Set();
        if(poolDetails.open)expanded.add(container.id);else expanded.delete(container.id);
      };
      line(poolDetails,'summary','Elite Unique pool').dataset.containerFocus='elite-pool-'+container.id;
      const each=rewardPresentationOdds(container.odds)['Elite Unique']/container.eliteBaseIds.length;
      const list=line(poolDetails,'ul');
      for(const baseId of container.eliteBaseIds)line(list,'li',eliteDesign(baseId).name+' · '+percent(each));
    }
    const act=line(card,'div');act.className='container-act';
    acts.set(container.id,act);
  }
  const transaction=line(section,'div');transaction.className='shipping-container-transaction';
  function actions(container,act,{pending,selected}){
    act.replaceChildren();
    const price=container.price,blocked=a.credits<price;
    if(pending&&selected){
      const wait=line(act,'p','Waiting for port confirmation · '+cr(price));
      wait.tabIndex=-1;wait.dataset.containerFocus='transaction';wait.setAttribute('role','status');
      return;
    }
    if(selected){
      const note=spendNote(a.credits,price,reserve);
      const text=line(act,'p','Leaves '+cr(note.left)+'. '+(!reserve?'':note.covered?'Crew pay of '+cr(reserve)+' is still covered.':'That spends '+cr(note.dip)+' of your crew pay.'));
      text.tabIndex=-1;text.dataset.containerFocus='transaction';
      if(!note.covered)text.className='warn';
      const row=line(act,'div');
      const confirm=line(row,'button','Confirm · '+cr(price));confirm.type='button';confirm.className='main';
      confirm.dataset.containerFocus='confirm';
      confirm.disabled=blocked;warrantControl(confirm);
      confirm.onclick=()=>{
        if(opening.pending||opening.view)return;
        delete selection.containerConfirm;
        const orderId=send({action:'buyContainer',containerId:container.id,containerSequence:sequence});
        opening.begin({seat:pilot.id,portId:pilot.portId,containerId:container.id,sequence,orderId});
        refresh({focus:true});
      };
      const cancel=line(row,'button','Cancel');cancel.type='button';
      cancel.dataset.containerFocus='cancel';
      cancel.onclick=()=>{
        delete selection.containerConfirm;
        refresh();
        acts.get(container.id).querySelector('button')?.focus();
      };
      return;
    }
    const buy=line(act,'button','Buy · '+cr(price));buy.type='button';buy.className='main';
    buy.dataset.containerFocus='review-'+container.id;
    buy.disabled=blocked||!!opening.pending;warrantControl(buy);
    buy.onclick=()=>{
      opening.clearFailure();
      selection.containerConfirm=container.id;
      preloadContainer(container.artTier??container.id);
      refresh({focus:true});
    };
    if(blocked)line(act,'p','You need '+cr(price-a.credits)+' more.').className='warn';
  }
  function refresh({focus=false}={}){
    const {pending,failure}=opening;
    const selected=containers.find(container=>container.id===(pending?.containerId??selection.containerConfirm));
    section.classList.toggle('is-reviewing',!!selected);
    for(const card of cards.children){
      const container=containers.find(c=>c.id===card.dataset.container);
      card.classList.toggle('is-selected',container.id===selected?.id);
      actions(container,acts.get(container.id),{pending:!!pending,selected:container.id===selected?.id});
    }
    transaction.replaceChildren();
    if(!selected&&failure?.text){
      const result=line(transaction,'p',failure.text);result.setAttribute('role','status');result.className='warn';
      result.tabIndex=-1;result.dataset.containerFocus='transaction';
    }
    if(canReview){
      const receipt=line(transaction,'button','View last container delivery · '+cr(a.lastContainer.price)+' paid');
      receipt.type='button';
      receipt.dataset.containerFocus='receipt';
      receipt.setAttribute('aria-haspopup','dialog');
      receipt.disabled=!!pending;
      receipt.onclick=reviewReceipt;
    }
    if(focus){
      const target=section.querySelector('[data-container-focus="transaction"]');
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'nearest'});
    }
  }
  refresh();
  if(regional)return;
  const pool=containerPool();
  const fold=line(section,'details');fold.className='container-pool';
  fold.open=selection.containerPoolOpen??false;
  fold.ontoggle=()=>{if(fold.isConnected)selection.containerPoolOpen=fold.open;};
  line(fold,'summary','What could be inside: '+pool.length+' designs, each equally likely').dataset.containerFocus='pool';
  const families=Map.groupBy(pool,item=>rewardFamilies[item.category]??item.category);
  const list=line(fold,'div');list.className='container-families';
  for(const [family,items] of families){line(list,'b',family);line(list,'span',items.map(item=>item.name).join(', '));}
  const elite=shippingContainers.map(c=>[c.name.split(' ')[0],rewardPresentationOdds(c.odds)['Elite Unique']??0]).filter(([,chance])=>chance>0);
  if(elite.length)line(fold,'p','1 in '+Math.round(1/eliteUniqueChance)+' Unique finds is an Elite Unique: '+elite.map(([name,chance])=>percent(chance)+' '+name).join(', ')+'.');
}

// Where each equipment family turns up. It used to sit with the containers; it belongs with the shop that sells equipment.
export function equipmentSourceGuide(desk,selection){
  const sources=line(desk,'details');sources.className='equipment-sources';
  line(sources,'summary','Where to seek equipment families').dataset.containerFocus='sources';
  sources.open=selection.containerSourcesOpen??false;
  sources.ontoggle=()=>{if(sources.isConnected)selection.containerSourcesOpen=sources.open;};
  line(sources,'p','Quest rewards draw the disclosed equipment family. For targeted salvage, inspect a ship’s role and captain before a legal boarding:');
  const sourceList=line(sources,'dl');sourceList.className='loot-card-stats';
  for(const [family,name] of Object.entries(rewardFamilies).filter(([family])=>!['mixed','auxiliary'].includes(family))){
    const row=line(sourceList,'div');line(row,'dt',name);
    const missions=equipmentMissionSources(family);
    line(row,'dd',(equipmentSources(family).join(', ') || 'Quests and outfitters')+(missions?'. Mission: '+missions+'.':''));
  }
  for(const [captainTier,label] of [['standard','Ordinary captains'],['veteran','Veterans'],['champion','Generated champions']])
    line(sources,'p',label+' · '+rarityOdds(rewardOdds({family:'boarding',captainTier})));
  line(sources,'p','Named champions have their own signature pools. Boarding an innocent vessel can trigger law consequences.');
  line(sources,'p','Auxiliary components: '+equipmentMissionSources('auxiliary')+' on success. Its Unique pool contains Dawnline Focus Sleeve, Stillwater Pulse Regulator, Wayfarer Lifeline Coil and Latchkey Breach Guidance. The Salt Jackal and Broken Tooth exclusively hold their own signature auxiliaries.');
  line(sources,'p','A matching Vorlon or Shadow compact adds compatible patron equipment to ordinary boarding salvage from crews that can roll Unique. Freighters can carry all matching compact designs. Survey craft, runners, fighters and heavy ships carry their role’s component families. Named champions reserve their Unique roll for their signature. Native shops do not sell these Uniques.');
}
