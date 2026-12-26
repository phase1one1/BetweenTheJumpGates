import {TRAINING_SLOTS,DEFAULT_TRAINING_BINDINGS,trainingHudRows,trainingRejection,trainingKeySlot,validTrainingBindings} from './pilot-training-hud-model.mjs';
import './pilot-training-hud.css';
import {createTrainingXpController} from './pilot-training-xp.mjs';

const art=[new URL('./pilot-skills/active-1.png',import.meta.url).href,new URL('./pilot-skills/active-2.png',import.meta.url).href,new URL('./pilot-skills/active-3.png',import.meta.url).href,
  // Outfit art, the same pictures the Skills page uses for these two.
  'outfit-art/phaseDrive_e.webp','outfit-art/latticeShield_e.webp'];
const bindingLabel=code=>code.startsWith('Shift+')?'Shift+'+bindingLabel(code.slice(6)):code.startsWith('Numpad')?'Num '+code.slice(6):code.replace(/^Key/,'').replace(/^Digit/,'');
// The caller routes keydown only while the flight session is current, passing
// its modal/chat input block and its existing reserved code list.
export function createPilotTrainingHud({activate,onLevelLatch,bindings=DEFAULT_TRAINING_BINDINGS,reserved=[]}={}){
  const root=document.getElementById('pilotTrainingHud'),xpRoot=document.getElementById('pilotXp');let rows=[],keys=validTrainingBindings(bindings,reserved)?[...bindings]:[],wasDogfight=false,lastRejection='',rejectionUntil=0,controlUntil=0,localNotice='',localUntil=0;
  const flightView=document.getElementById('space'),activeChip=document.getElementById('activeTechnique');
  const [activeArt,activeLabel]=activeChip.children;
  const xp=createTrainingXpController(xpRoot,{cue:onLevelLatch,flightPoints:document.getElementById('pilotSkillPoints'),dockBadge:document.getElementById('pilotSkillBadge')});
  const cue=document.createElement('span');cue.className='pilot-training-cue';cue.setAttribute('role','status');root.append(cue);
  const buttons=TRAINING_SLOTS.map((slot,i)=>{
    const button=document.createElement('button');button.type='button';button.className='pilot-training-slot';
    button.dataset.skill=slot.id;
    const img=document.createElement('img');img.src=art[i];img.alt='';img.onerror=()=>{img.remove();const fallback=document.createElement('span');fallback.className='pilot-training-fallback';fallback.textContent=String(i+1);fallback.setAttribute('aria-hidden','true');button.prepend(fallback);};
    const timer=document.createElement('span');timer.className='pilot-training-timer';timer.setAttribute('aria-hidden','true');
    const keycap=document.createElement('kbd');keycap.className='pilot-training-key';keycap.setAttribute('aria-hidden','true');button.append(img,timer,keycap);
    // Clicking with the cursor available should not interrupt held flight keys.
    // Keyboard navigation still focuses the button normally.
    button.addEventListener('pointerdown',event=>{
      if(event.pointerType==='mouse'&&event.button===0&&document.activeElement===flightView)event.preventDefault();
    });
    button.onclick=()=>use(i);root.append(button);return {button,timer,keycap};
  });
  function use(i){
    const row=rows[i];if(!row)return;
    if(row.active&&row.cancel){activate?.('cancel');return;}
    if(row.enabled){localNotice='';localUntil=0;activate?.(row.id);}
    else{localNotice=row.name+': '+row.status;localUntil=performance.now()+4000;cue.textContent=localNotice;}
  }
  function update(pilot){
    xp.update(pilot);
    rows=trainingHudRows(pilot);root.hidden=!rows.length||!rows.some(row=>row.rank>0)||!!pilot?.docked;
    const activeIndex=root.hidden?-1:rows.findIndex(row=>row.active);
    activeChip.hidden=activeIndex<0;
    if(activeIndex>=0){
      const row=rows[activeIndex];
      if(activeArt.getAttribute('src')!==art[activeIndex])activeArt.src=art[activeIndex];
      const label=row.timer===null?'Active':`Active · ${row.timer}s`;
      if(activeLabel.textContent!==label)activeLabel.textContent=label;
    }
    const dogfight=rows[1]?.active===true;
    const rejection=trainingRejection(pilot?.training),rejectionKey=JSON.stringify(pilot?.training?.lastRejection??null);
    if(rejectionKey!==lastRejection){lastRejection=rejectionKey;rejectionUntil=rejection?performance.now()+4000:0;}
    if(wasDogfight&&!dogfight)controlUntil=performance.now()+3000;
    if(localNotice&&performance.now()<localUntil)cue.textContent=localNotice;
    else if(rejection&&performance.now()<rejectionUntil)cue.textContent=rejection;
    else cue.textContent=!dogfight&&!root.hidden&&performance.now()<controlUntil?'Your controls':'';
    wasDogfight=dogfight;
    for(let i=0;i<buttons.length;i++){
      const row=rows[i],entry=buttons[i];if(!row)continue;
      entry.button.hidden=!row.rank;
      entry.button.setAttribute('aria-disabled',String(!row.enabled));entry.button.dataset.state=row.active?'active':row.cooldown>0?'cooldown':row.enabled?'ready':'unavailable';
      entry.button.style.setProperty('--cooldown-fill',row.cooldownFraction);
      entry.timer.textContent=row.timer===null?'':row.timer+'s';
      entry.keycap.textContent=keys[i]?bindingLabel(keys[i]):'';entry.keycap.hidden=!row.rank||!keys[i];
      const label=row.name+' · '+row.status+(keys[i]?' · '+bindingLabel(keys[i]):'');entry.button.title=label;entry.button.setAttribute('aria-label',label);
      if(keys[i])entry.button.setAttribute('aria-keyshortcuts',bindingLabel(keys[i]).replace('Num ','Numpad'));else entry.button.removeAttribute('aria-keyshortcuts');
    }
  }
  return {update,close(){rows=[];root.hidden=activeChip.hidden=true;xp.close();cue.textContent='';wasDogfight=false;lastRejection=localNotice='';rejectionUntil=controlUntil=localUntil=0;},setBindings(next){if(!validTrainingBindings(next,reserved))return false;keys=[...next];return true;},
    handleKey(event,blocked=false){const slot=trainingKeySlot(event,keys,blocked);if(slot<0)return false;event.preventDefault();use(slot);return true;}};
}
