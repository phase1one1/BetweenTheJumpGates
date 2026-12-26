import {inspectForPilot,inventoryArtwork} from './loot-desk.js';
import {cardModel} from './outfit-card-model.mjs';
import {shippingContainers} from '../../packages/sim/loot-sources.mjs';
import {regionalVaults} from '../../packages/sim/regional-vaults.mjs';
import './shipping-containers.css';
import './shipping-container-dialog.css';

const art=import.meta.glob('./container-art/*.webp',{eager:true,query:'?url',import:'default'});
const phases=['closed','unlock','open'];
const timings={bonded:[440,900],priority:[520,980],vault:[580,1060]};
const artwork=(tier,phase)=>art[`./container-art/${tier}-${phase}.webp`];

export function containerFrame(tier,phase){
  const src=artwork(tier,phase);
  if(!src)return;
  const image=document.createElement('img');
  image.src=src;
  image.alt='';
  image.width=600;image.height=400;
  image.className='shipping-container-frame';
  image.dataset.frame=phase;
  return image;
}

export function preloadContainer(tier){
  for(const phase of phases.slice(1))containerFrame(tier,phase)?.decode().catch(()=>{});
}

function line(parent,tag,text){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  parent.append(node);
  return node;
}

/** The sealed case in its bay, with its short opening and the skip. The container shop and the mission result both open one.
 *  live(): is this view still on screen. onPhase(phase): 'opening' or 'result'. onResult(): show what was inside. */
export function containerBay(parent,opening,{tier,label='Open container',keyHint='Enter',archive=false,live,onPhase=()=>{},onResult}){
  const view=opening.view;
  let unlockTimer,resultTimer;
  const bay=line(parent,'div');
  bay.className='shipping-container-bay';
  const stage=line(bay,'div');
  stage.className='shipping-container-stage';
  stage.setAttribute('aria-hidden','true');
  for(const phase of phases){
    const image=containerFrame(tier,phase);
    if(image)stage.append(image);
  }
  stage.dataset.phase=archive?'open':'closed';
  const trigger=line(bay,'button');
  trigger.className='shipping-container-trigger';
  trigger.type='button';
  const prompt=line(trigger,'span');
  line(prompt,'span',label);
  line(prompt,'kbd',keyHint).setAttribute('aria-hidden','true');
  const progress=line(bay,'p','Disengaging locks');
  progress.className='shipping-container-progress';
  progress.setAttribute('role','status');
  progress.hidden=true;
  const skip=line(bay,'button','Skip reveal');
  skip.type='button';
  skip.className='shipping-container-skip';
  skip.hidden=true;
  function stop(){clearTimeout(unlockTimer);clearTimeout(resultTimer);}
  function showResult(){
    stop();
    stage.dataset.phase='open';
    trigger.hidden=progress.hidden=skip.hidden=true;
    onPhase('result');
    onResult();
  }
  skip.onclick=()=>{if(opening.reveal())showResult();};
  trigger.onclick=()=>{
    if(!opening.activate())return;
    if(view.phase==='result'){showResult();return;}
    onPhase('opening');
    stage.dataset.phase='unlock';
    trigger.hidden=true;
    progress.hidden=skip.hidden=false;
    skip.focus({preventScroll:true});
    const [unlockMs,resultMs]=timings[tier];
    unlockTimer=setTimeout(()=>{
      if(!live())return;
      stage.dataset.phase='open';
      progress.textContent='Container open';
    },unlockMs);
    resultTimer=setTimeout(()=>{
      if(live()&&opening.reveal())showResult();
    },resultMs);
  };
  return {bay,trigger,showResult,stop};
}

export function createContainerDialog(opening,{playCue,restoreFocus}){
  const dialog=line(document.body,'dialog');
  dialog.className='shipping-container-dialog';
  dialog.setAttribute('aria-labelledby','shippingContainerTitle');
  let current,pilot,compare,stopBay=()=>{};
  function close(){
    if(!current)return;
    const former=current;
    current=undefined;
    stopBay();
    if(dialog.open)dialog.close();
    dialog.replaceChildren();
    restoreFocus(former);
  }
  function exit(){
    opening.finish();
    close();
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();exit();});
  dialog.addEventListener('close',()=>{if(!dialog.open&&current)exit();});
  // Docked and flight shortcuts live on window. Keep dialog keystrokes local.
  dialog.addEventListener('keydown',event=>{
    event.stopPropagation();
    if(event.key==='Escape'){
      event.preventDefault();
      if(!event.repeat)exit();
    }else if(event.key==='Enter'){
      if(event.repeat){
        event.preventDefault();
      }else if(event.target.matches('.shipping-container-trigger')){
        event.preventDefault();
        event.target.click();
      }
    }
  });
  return {
    close,
    update(nextPilot,nextCompare,service='market'){
      pilot=nextPilot;
      compare=nextCompare;
      const view=opening.view;
      if(current===view)return;
      close();
      if(!view)return;
      current=view;
      const {receipt,archive}=view;
      const container=shippingContainers.find(item=>item.id===receipt.containerId)??regionalVaults.find(item=>item.id===receipt.containerId);
      const tier=container?.artTier??container?.id??'vault';
      const grade=cardModel(receipt.item,{pilot,showDelta:false}).grade;
      dialog.dataset.tier=tier;
      dialog.dataset.grade=grade;
      dialog.dataset.phase=view.phase;
      const header=line(dialog,'header');
      const title=line(header,'h2',archive?'Last container delivery':container?.name??'Shipping container');
      title.id='shippingContainerTitle';
      const back=line(header,'button');
      back.type='button';
      line(back,'span',service==='outfitter'?'Return to Outfitter':'Return to Trading post');
      line(back,'kbd','Esc').setAttribute('aria-hidden','true');
      back.onclick=exit;

      const workspace=line(dialog,'div');
      workspace.className='shipping-container-workspace';
      const bay=containerBay(workspace,opening,{tier,archive,live:()=>current===view&&dialog.open,
        onPhase:phase=>{dialog.dataset.phase=phase;},
        onResult(){
          const heading=renderContainerReceipt(workspace,receipt,pilot,{compare,fresh:!archive});
          heading.focus({preventScroll:true});
          if(!archive)playCue?.(grade==='elite'?'unique':grade);
        }});
      stopBay=bay.stop;
      dialog.showModal();
      if(archive)bay.showResult();
      else bay.trigger.focus({preventScroll:true});
    },
  };
}

function renderContainerReceipt(parent,receipt,pilot,{fresh,compare}){
  const account=pilot.account,item=receipt.item;
  const model=cardModel(item,{pilot,showDelta:false});
  const reveal=line(parent,'section');
  reveal.className='shipping-container-reveal';
  reveal.dataset.sequence=String(receipt.sequence);
  reveal.dataset.itemId=item.id;
  const itemArt=inventoryArtwork(item);
  if(itemArt)reveal.append(itemArt);
  const rarity=line(reveal,'p',model.gradeLabel+' equipment');
  rarity.className='shipping-container-rarity';
  const heading=line(reveal,'h3',model.name);
  heading.className='shipping-container-item-name';
  heading.tabIndex=-1;
  const owns=account.items?.some(entry=>entry.id===item.id);
  const mounted=ship=>Object.values(ship.hardwareMounts??{}).some(binding=>binding.itemId===item.id);
  const fitted=account.installedItemId===item.id||mounted(account)||account.parkedShips?.some(mounted);
  // The snapshot does not carry Bonded Storage items, so a delivery there is reported from the receipt.
  const storage=fitted?'In your inventory · Fitted to a ship.':owns?'In your ship locker · Ready to inspect, fit or trade.':
    receipt.storage==='bonded'?'Sent to Bonded Storage because it did not fit in your ship locker.':'Delivery receipt · This item has left your inventory.';
  line(reveal,'p',storage).className='shipping-container-storage';
  const upgrades=[...model.boosts,...(model.tradeoff?['Tradeoff · '+model.tradeoff]:[]),...(model.signature?[model.signature]:[])];
  const said=model.stats.map(stat=>stat.text+' '+stat.label);
  const stats=upgrades.length?[...(model.weapon?said.filter((_,i)=>model.stats[i].key==='dps'):[]),...upgrades]:said;
  if(stats.length){
    const list=line(reveal,'ul');
    list.className='shipping-container-item-stats';
    list.dataset.bonus=String(!!upgrades.length);
    list.setAttribute('aria-label',upgrades.length?'Outfit bonuses':'Outfit stats');
    for(const stat of stats)line(list,'li',stat);
  }

  line(reveal,'p',receipt.price.toLocaleString('en-US')+' cr paid').className='shipping-container-paid';
  const comparison=line(reveal,'details');
  comparison.className='shipping-container-comparison';
  comparison.open=compare.open??false;
  line(comparison,'summary','Compare with your ship');
  function addComparison(){
    if(comparison.children.length>1)return;
    const card=line(comparison,'section');
    card.className='loot-card';
    function draw(mount){
      compare.mount=mount;
      inspectForPilot(card,item,pilot,{preferred:mount,redraw:draw});
    }
    draw(compare.mount);
  }
  if(comparison.open)addComparison();
  comparison.ontoggle=()=>{
    if(!comparison.isConnected)return;
    compare.open=comparison.open;
    if(comparison.open)addComparison();
  };

  if(fresh){
    const status=line(reveal,'div');
    status.className='shipping-container-announcement';
    status.setAttribute('role','status');
    requestAnimationFrame(()=>{if(status.isConnected)status.textContent=model.gradeLabel+' '+model.name+'. '+storage;});
  }
  return heading;
}
