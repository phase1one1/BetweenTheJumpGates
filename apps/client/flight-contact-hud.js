import {watchTargetCard} from './target-card-fit.mjs';
import {audioWorldKey} from './audio-world-key.mjs';
import {displayLoadout} from './display-loadout.mjs';
import {incomingThreat,nearestIncomingMissile} from './combat-warning.mjs';
import {createMissileLockWarning,lockBannerText} from './missile-lock-warning.mjs';
import {boardingReviewLabel} from './flight-interaction.mjs';
import { systemNames } from '../../packages/sim/galaxy-sortie.mjs';
import { BOARDING_RADIUS, BOARDING_SPEED } from '../../packages/sim/boarding.mjs';
import {relativeMotionReadout} from './target-motion.mjs';
import {placeCaption,placeEdgeCue,crowded} from './flight-cue-offset.mjs';
import {visibleChampions,championRegistration,nextChampion,hostileSide,hostileSearchStatus,NO_HOSTILES,flyingFor} from './champion-contact.mjs';
import {crewBoardingOddsText,crewTierLabel,crewTierShort} from './crew-tier.mjs';
import {optionalTargets} from './mission-objective-view.mjs';
import {roleOf,roleTag,scanReadout,wardStateText,wardStateTag} from './mission-roles.mjs';
import {attackOf,guardSets,hostileTraffic,inFight,markLabel,markTag,trainingDrone} from './flight-labels.mjs';
import {projectWaypointCue,sameNavigationTarget} from './mission-navigation.mjs';
import {friendIdsInFlight,laneMates} from './friend-chips.mjs';
import {createObserveTracker} from './mission-observe.mjs';
import { boardingApproach, chargesText, hatchSummary, openPrize, prizeStatus } from './space-law.js';
import {sightVisible} from './target-view.mjs';
import {isOffscreen,selectOffscreenCues,offscreenCountText,secondaryRoleIds} from './offscreen-cap.mjs';
import {selectableShips} from './lane-origin.mjs';
import {nextPart,partLabels,partState} from './target-parts.mjs';
import {PART_KINDS} from '../../packages/sim/capital-parts.mjs';

const byId = id => document.getElementById(id);
const range = meters => meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

import {designationCues} from './battle-view.mjs';
export function createFlightContactHud(reviewBoarding,onSelection) {
  const waypoint = byId('waypointCue'), objective = byId('missionCue');
  const contact = byId('contactCue');
  const missileCue = byId('missileCue');
  const lockBanner = byId('missileLock'), lockWarning = createMissileLockWarning();
  const scanBox=byId('scanReadout'),scanText=scanBox.firstElementChild,scanMeter=scanBox.lastElementChild,observeTracker=createObserveTracker();
  // One edge-arrow cue per mission role ship, pooled; the role colour comes from data-role.
  const roleCues=[];
  function roleCue(index){
    while(roleCues.length<=index){
      const cue=document.createElement('div');cue.className='flight-cue role-cue';cue.setAttribute('aria-hidden','true');cue.hidden=true;
      cue.append(document.createElement('i'),document.createElement('span'));
      missileCue.after(cue);roleCues.push(cue);
    }
    return roleCues[index];
  }
  let roleShips=[],guard=guardSets(),fight=false;// flight-labels.mjs: who is guarded and attacked, and whether a fight is on
  // One small "+N off-screen" label for the role cues the cap folded away (offscreen-cap.mjs); removed when the HUD is torn down.
  const moreCue=document.createElement('div');moreCue.className='offscreen-more';moreCue.setAttribute('aria-hidden','true');moreCue.hidden=true;
  // Friendly pilots (owner 2026-11-29): a green bracket or edge arrow for every friend in the system, whatever the range, pooled like the
  // role cues. Clicking one selects that pilot through the normal selection.
  const friendCues=[];
  function friendCue(index){
    while(friendCues.length<=index){
      const cue=document.createElement('div');cue.className='flight-cue role-cue friend-cue';cue.dataset.role='friend';cue.hidden=true;
      cue.append(document.createElement('i'),document.createElement('span'));
      cue.addEventListener('click',()=>{if(cue.dataset.key){status.textContent='';select(cue.dataset.key);}});
      missileCue.after(cue);friendCues.push(cue);
    }
    return friendCues[index];
  }
  let friendShips=[];
  // Target designation (sim target-designation.mjs, plan 4.3): an amber bracket on each marked ship, and a lock ring on the ship the pilot is locking.
  const markCues=[],lockCues=[];
  function markCue(index,lock=false){
    const pool=lock?lockCues:markCues;
    while(pool.length<=index){
      const cue=document.createElement('div');cue.className='flight-cue role-cue mark-cue'+(lock?' lock-cue':'');cue.dataset.role=lock?'designating':'designated';cue.setAttribute('aria-hidden','true');cue.hidden=true;
      cue.append(document.createElement('i'),document.createElement('span'));
      missileCue.after(cue);pool.push(cue);
    }
    return pool[index];
  }
  // Layout is sampled when content or viewport dimensions change, never per frame.
  const groups=[...document.querySelectorAll('#chaseInstruments .chase-instrument-body > div')];
  const reticle = byId('reticle'),leadPip=byId('leadPip'),weapons=byId('reticleWeapons');
  const minimalHud=byId('minimalHud');
  const captionMetrics=new Map();let weaponBox=null,captionGap=19.2, groupBounds=[],panelBounds=[],placedCaptions=[],headerBottom=0;
  // Keep collision work bounded in large fleets. Even after this budget every
  // caption still avoids the instruments, selected contact and first labels.
  function reserve(box){if(placedCaptions.length<48)placedCaptions.push(box);}
  // The collision warning and the centre notice change with the fight. Their boxes are read when their words or the window
  // change and otherwise four times a second, not every frame.
  const warningBoxes=new Map();
  function warningBox(element){
    const text=element.textContent,size=globalThis.innerWidth+'x'+globalThis.innerHeight,now=performance.now();
    let entry=warningBoxes.get(element);
    if(!entry || entry.text!==text || entry.size!==size || now-entry.at>250){
      const box=element.getBoundingClientRect();
      entry={text,size,at:now,box:{left:box.left,top:box.top,right:box.right,bottom:box.bottom,width:box.width}};
      warningBoxes.set(element,entry);
    }
    return entry.box;
  }
  // Fixed HUD panels plus the right-hand control stack; the transient mission panels are looked up each time the bounds are sampled.
  const panels=[moreCue,...['#flightWarnings','#assignment','#flightOrders','#chaseRadar','#navigation','#targetCard'].map(selector=>document.querySelector(selector)).filter(Boolean)];
  const transientPanels='.mission-phase-alert,.mission-aftermath,.mission-hail';
  const hyperPanels='#hyperOverlay h2,#hyperOverlay .hyper-status,#hyperOverlay .hyper-route,#hyperOverlay .hyper-prompt,#hyperOverlay .hyper-escape,#hyperOverlay .hyper-gauges,#hyperOverlay .hyper-actions';
  function cacheBounds(){
    if(!waypoint.isConnected){boundsObserver.disconnect();panelWatch.disconnect();overlayWatch.disconnect();window.removeEventListener('resize',cacheBounds);moreCue.remove();captionMetrics.clear();sizes.disconnect();groupBounds=[];return;}
    headerBottom=Math.ceil(document.querySelector('body>header')?.getBoundingClientRect().bottom??0);
    groupBounds=groups.map(group=>{const r=group.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom};}).filter(r=>r.right>r.left&&r.bottom>r.top);
    panelBounds=[...panels,...document.querySelectorAll(transientPanels+','+hyperPanels)].map(panel=>{const r=panel.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom};}).filter(r=>r.right>r.left&&r.bottom>r.top);
    captionGap=1.2*parseFloat(getComputedStyle(document.documentElement).fontSize); // flight.css cue offset
    const r=reticle.getBoundingClientRect(),w=weapons?.getBoundingClientRect();
    weaponBox=w?.width ? {left:w.left-r.left-r.width/2,top:w.top-r.top-r.height/2,width:w.width,height:w.height} : null;
  }
  // Record dimensions supplied by layout. Changing a caption's translation cannot resize it.
  const sizes=new ResizeObserver(entries=>{
    for(const entry of entries){
      const size=entry.borderBoxSize?.[0];
      if(size?.inlineSize)captionMetrics.set(entry.target,{width:size.inlineSize,height:size.blockSize});
    }
  });
  // CLI-3: only schedule panel reads here, outside observer delivery. A readout whose size changes with its numbers reports many
  // times a second, so the panels are read at most four times a second: at once after a quiet spell, else when the quarter is up.
  const RESAMPLE_MS=250;
  let pending=false,sampledAt=-Infinity;
  function resample(){
    if(pending)return;
    pending=true;
    const read=()=>requestAnimationFrame(()=>{pending=false;sampledAt=performance.now();cacheBounds();});
    const wait=sampledAt+RESAMPLE_MS-performance.now();
    if(wait>0)setTimeout(read,wait);else read();
  }
  const boundsObserver=new ResizeObserver(resample);
  for(const element of [...groups,...panels,reticle,weapons,byId('chaseInstruments'),document.querySelector('body>header')].filter(Boolean))boundsObserver.observe(element);
  window.addEventListener('resize',cacheBounds);
  // The hyperspace overlay is created after this HUD. Observe its readouts once
  // inserted, and resample when either overlay or a transient panel is shown.
  function observeHyper(){for(const panel of document.querySelectorAll(hyperPanels))boundsObserver.observe(panel);}
  const overlayWatch=new MutationObserver(records=>{
    if(!records.some(record=>[...record.addedNodes].some(node=>node.id==='hyperOverlay')))return;
    observeHyper();overlayWatch.disconnect();
    resample();
  });
  if(byId('hyperOverlay'))observeHyper();else overlayWatch.observe(document.body,{childList:true});
  const panelWatch=new MutationObserver(records=>{if(records.some(record=>record.target.matches?.(transientPanels+',#hyperOverlay,'+hyperPanels)))resample();});
  panelWatch.observe(document.body,{subtree:true,attributes:true,attributeFilter:['hidden']});

  const targetCard = byId('targetCard');
  watchTargetCard(document);
  const championButton=document.createElement('button');championButton.type='button';championButton.id='championContact';championButton.hidden=true;
  byId('navigation').insertBefore(championButton,byId('moreFlight'));
  let champions=[];
  championButton.onclick=()=>{const target=nextChampion(champions,selection);if(target){status.textContent='';select(target.key);}};
  const name = byId('targetName');
  const details = byId('targetDetails');
  const registry = byId('targetRegistry');
  const condition = byId('targetMineral');
  const boarding = byId('targetBoarding');
  const review = byId('reviewPrize');
  const instrument=byId('targetInstrument'),motion=byId('targetMotion'),intel=byId('targetIntel');
  const layers=['shield','armor','hull'].map(key=>{
    const row=document.createElement('div'),bar=document.createElement('meter'),value=document.createElement('span');
    const label=key[0].toUpperCase()+key.slice(1);
    row.dataset.layer=key;bar.max=100;bar.setAttribute('aria-label',label);
    row.append(label,value,bar);byId('targetDefenses').append(row);
    return {key,max:'max'+label,bar,value};
  });
  // Parts of a capital ship (sim capital-parts.mjs): three small states, and the one the pilot aims at.
  const partPip=byId('partPip'),partsRow=byId('targetParts'),partCells=PART_KINDS.map(kind=>{
    const cell=document.createElement('div'),value=document.createElement('b');
    cell.dataset.part=kind;cell.append(partLabels[kind],value);partsRow.append(cell);
    return {kind,cell,value};
  });
  const partKey=document.createElement('kbd');partKey.textContent="'";partKey.title='Next part';partsRow.append(partKey);
  let chosenPart='';
  function showParts(){
    const parts=selected?.entity.disabled?undefined:selected?.entity.parts;
    if(chosenPart&&!(parts?.[chosenPart]>0))chosenPart='';
    partsRow.hidden=!parts;
    if(!parts)return;
    for(const {kind,cell,value} of partCells){
      cell.hidden=parts[kind]===undefined;
      if(cell.hidden)continue;
      const {state,text}=partState(parts[kind]);
      if(cell.dataset.state!==state)cell.dataset.state=state;
      if(value.textContent!==text)value.textContent=text;
      cell.toggleAttribute('data-chosen',kind===chosenPart);
    }
  }
  let sample,tick;
  review.onclick = () => { if (selected?.entity.disabled) reviewBoarding(selected.entity.id); };
  const status = byId('targetStatus');
  const combat = byId('combatNotice');
  const turrets=byId('turretStatus');
  let pilot, destination, missionTarget, gateMark, selected, selection, missile, lastState;
  let lastImpact, lastCollision, lastPart, partWorld, noticeUntil = 0, holdNotice = 0;
  let contacts = [];

  function showImpacts(state) {
    if (!pilot || pilot.docked || !state) {
      combat.textContent = '';
      lastImpact = lastCollision = lastPart = undefined;holdNotice = 0;
      return;
    }
    const hit = state.impacts?.findLast(event => event.layer !== 'part' && (event.ownerId === pilot.id || event.targetId === pilot.id));
    const collision = pilot.lastCollision;
    let message, incoming = false;
    if (hit && hit.id !== lastImpact) {
      lastImpact = hit.id;
      incoming = hit.targetId === pilot.id;
      const target = contacts.find(item => item.entity.id === hit.targetId)?.entity.name ||
        state.sites?.find(site => site.id === hit.targetId)?.name;
      if(hit.layer==='mineral' || hit.layer==='fracture')message=pilot.account?.miningMessage || (hit.layer==='fracture'?'Asteroid fractured':'Mineral strike');
      else if(String(hit.targetId).startsWith('missile-'))message=hit.layer==='destruction'?'Missile intercepted':'Hit · Missile casing';
      else if(hit.layer==='destruction'){
        const craft=incoming?'Your ship':hit.targetName || 'Target';
        message=Number.isFinite(hit.detonateTick) && !hit.detonated?craft+' · Reactor breach':craft+' destroyed';
      }
      else message = (incoming ? 'Incoming hit' : 'Hit' + (target ? ' · ' + target : '')) + (hit.layer ? ' · ' + hit.layer : '');
    }
    if (collision && collision.tick !== lastCollision && state.tick - collision.tick < 12) {
      lastCollision = collision.tick;
      incoming = true;
      message = 'Hull contact · ' + collision.name + ' · ' + Math.round(collision.closingSpeed) + ' m/s';
    }
    // A destroyed part is announced once and stays readable: the hits that follow do not overwrite it.
    // Impact ids count up per world, so a new world starts the count again.
    const world=audioWorldKey(state);if(world!==partWorld){partWorld=world;lastPart=undefined;}
    const part=state.impacts?.findLast(event=>event.layer==='part'&&event.id>(lastPart??0)&&(event.ownerId===pilot.id||event.targetId===selected?.entity.id));
    if(part){
      lastPart=part.id;holdNotice=noticeUntil=performance.now()+3000;
      combat.dataset.incoming='false';combat.textContent=part.targetName+' · '+partLabels[part.part]+' out';
    }
    if(performance.now()<holdNotice&&!incoming)return;
    if (message) {
      combat.textContent = message;
      combat.dataset.incoming = String(incoming);
      noticeUntil = performance.now() + 1150;
    } else if (combat.textContent && performance.now() >= noticeUntil) {
      combat.textContent = '';
    }
  }

  function updateCard() {
    targetCard.hidden = !selected;
    showParts();
    if (!selected){sample=undefined;intel.open=false;return;}
    const {entity, label, hostile} = selected;
    targetCard.dataset.disabled=String(Boolean(entity.disabled));
    name.textContent = entity.name;
    const legal=entity.storyProtected&&!guard.wards.has(entity.id)?(entity.parts?'Hull protected · Its parts can be shot out':'Story protected · Immune to damage'):
      entity.stoodDown?'Holding fire':
      entity.crippled&&!entity.disabled?'Lights out · Guns down':
      entity.bountyContract?(entity.bountyTargetId===pilot?.id && !entity.withdrawal?'Bounty hunter · Self-defense authorized':'Bounty hunter'):
      entity.hostileNavy&&!flyingFor(pilot?.account,entity)?'Hostile navy · Interception authorized':
      entity.navyShip?'Navy warship'+(entity.hostileNavy||entity.openFire?'':' · Unprovoked fire is a crime'):
      hostileSide(entity)??
      ({civilian:entity.openFire?undefined:'Protected vessel · Unprovoked fire is a crime',pirate:'Pirate · Interception authorized',smuggler:'Confirmed smuggler · Seizure authorized'})[entity.legalRole];
    const tier=crewTierLabel(entity),tierBadge=byId('targetTier'); // the tier shows once, as the badge beside the name
    tierBadge.hidden=!tier;tierBadge.textContent=crewTierShort(entity);tierBadge.dataset.tier=crewTierShort(entity);tierBadge.title=tier;
    registry.textContent=legal??'';
    registry.hidden=!registry.textContent;
    const mineral=entity.oreRock || selected.group==='chunks';
    instrument.hidden=motion.hidden=intel.hidden=Boolean(mineral);
    if(sample?.id!==selected.key)intel.open=false;
    if(mineral){
      const chunk=selected.group==='chunks';
      byId('targetDisposition').textContent=range(distance(pilot,entity));
      condition.textContent=entity.oreName+' · '+(chunk?entity.units+' crate'+(entity.units===1?'':'s')+' · Fly through to collect':
        'Rock integrity '+Math.ceil(100*entity.integrity/entity.maxIntegrity)+'% · Fire to fracture');
      boarding.hidden=review.hidden=true;sample=undefined;return;
    }
    const route = systemNames[entity.originSystemId] && systemNames[entity.destinationSystemId] && entity.originSystemId!==entity.destinationSystemId
      ? ' · '+systemNames[entity.originSystemId]+' → '+systemNames[entity.destinationSystemId]
      : systemNames[entity.destinationSystemId] && entity.phase!=='arriving' ? ' · Bound for '+systemNames[entity.destinationSystemId] : '';
    const disposition=entity.shrouded?'Unresolved':entity.disabled?'Disabled':entity.crippled?'Adrift':entity.withdrawal?'Withdrawing':hostile?'Hostile':entity.frontierRole==='smuggler'?'Wanted':selected.role==='protect'?'Friendly':entity.status?.startsWith('Engaging ')?'In combat':'Neutral';
    byId('targetDisposition').textContent=disposition+' · '+range(distance(pilot,entity));
    condition.textContent=wardStateText(entity);
    byId('targetDefenses').hidden=Boolean(entity.shrouded);// a shrouded ship (sim mission-shroud.mjs) shows no hull bar until a designation unmasks it
    for(const {key,max,bar,value} of layers){
      // A ship crippled by the story keeps its numbers in the sim (no hit may hurt it); the card shows the hull that the wreck shows.
      const crippled=entity.crippled && !entity.disabled && entity.shownHull<1;
      const percent=crippled?(key==='hull'?Math.round(100*entity.shownHull):0):entity[max]>0 && Number.isFinite(entity[key])?Math.max(0,Math.min(100,Math.round(100*entity[key]/entity[max]))):null;
      bar.value=percent??0;value.textContent=percent===null?'—':percent+'%';
      bar.setAttribute('aria-valuetext',percent===null?'Unavailable':value.textContent);
    }
    if(sample?.id!==selected.key || tick!==sample.tick){
      const dt=sample?.id===selected.key?(tick-sample.tick)/30:0;
      const velocity=['x','y','z'].map(k=>entity['v'+k]??(dt>0?(entity[k]-sample[k])/dt:NaN));
      sample={id:selected.key,tick,x:entity.x,y:entity.y,z:entity.z,velocity};
    }
    motion.textContent=relativeMotionReadout(pilot,entity,sample.velocity);
    const estimate=lastState?.parallaxEstimate;
    if(estimate?.id===entity.id)motion.textContent='Parallax estimate · Drift '+estimate.drift+' m/s · Closing '+estimate.closing+' m/s · Closest approach '+range(estimate.closest)+' in '+estimate.seconds+' s';
    details.textContent = `${disposition} · ${label} · ${range(distance(pilot,entity))}`+route;
    if(entity.frontierRole==='smuggler')details.textContent+=entity.boardingState==='plundered'
      ?' · Customs seizure recorded.':' · Customs confirms smuggling. Boarding qualifies for a local commendation.';
    if(entity.captain)details.textContent+=' · '+(entity.captain==='Unknown'?'Unidentified pilot':'Captain '+entity.captain)+' · '+[...new Set([entity.motivation,entity.flightPlan,entity.status].filter(Boolean))].join(' · ');
    if(entity.combatReadout && !entity.disabled)details.textContent+=' · '+entity.combatReadout;
    const traitMark=entity.traitMarks?.[pilot.id]; // unique-traits: scanner marks
    if(traitMark)details.textContent+=' · '+(traitMark.by==='listeningArray'?'Marked on radar: unidentified contact':'Marked on radar: champion captain');
    const boardingOdds=crewBoardingOddsText(entity);
    if(boardingOdds)details.textContent+=' · '+boardingOdds;
    // In a fight the card stays short, unless the mission wants this ship boarded.
    boarding.hidden = !entity.boardable || !entity.disabled || fight && !['Board','Recover'].includes(entity.missionAction);
    review.hidden = !(entity.disabled && openPrize(entity) && entity.boardingState !== 'boarding');
    if (entity.boardable) {
      const canReview = openPrize(entity) && entity.boardingState !== 'boarding';
      const role = entity.cooperativeRecovery ? 'Cooperative mission handoff.' : entity.rescued ? '' : entity.rescueAboard ? 'They are waiting for your team.' :
        sameNavigationTarget(missionTarget,entity,selected.group) ? 'Wing objective.' : 'Optional boarding for shared cargo.';
      const approach = boardingApproach(pilot,entity);
      const guidance = entity.disabled && entity.missionAction==='Destroy' ? 'Your orders are to destroy it.'
        : entity.disabled && entity.boardingState === 'disabled'
        ? approach.inRange ? 'In position. Cease fire and send a boarding team.' + (chargesText(entity) && ' ' + chargesText(entity) + '.')
          : 'Cease fire. Close to ' + BOARDING_RADIUS + ' m at ' + BOARDING_SPEED + ' m/s or less.'
        + (chargesText(entity) && ' ' + chargesText(entity) + '.')
        : prizeStatus(entity).replace(/[^.!?]$/,'$&.');
      boarding.textContent = entity.boardingState==='recovered' ? 'Cooperative handoff complete.' : (role && role + ' ') + guidance + (canReview&&!entity.cooperativeRecovery&&!entity.rescueAboard ? ' ' + hatchSummary(entity,pilot) + '.' : '');
    }
  }

  function select(key) {
    const changed=key!==selection;
    if(changed)chosenPart='';
    selection = key;
    selected = contacts.find(item => item.key === key);
    updateCard();
    if(changed)onSelection?.(selected?.entity);
  }

  // `short` is the marker-and-distance form a secondary label drops to when the full one would cover another label or a warning; null leaves the mark alone.
  function place(element, point, label, width, height, short) {
    const edge = element.firstElementChild;
    const caption = element.lastElementChild;
    element.hidden = !point;
    if (!point) return;
    const {x,y,behind} = point;
    const left = Math.min(104,width * .24), top = Math.min(112,height * .24);
    const right = width - left, bottom = height - top;
    const outside = behind || x < left || x > right || y < top || y > bottom;
    let cueX = x, cueY = y, angle = 0;
    if (outside) {
      const dx = x - width / 2;
      const dy = y - height / 2 || (dx ? 0 : 1);
      const scale = Math.min((width / 2 - left) / Math.abs(dx),(height / 2 - top) / Math.abs(dy));
      cueX = width / 2 + dx * scale;
      cueY = height / 2 + dy * scale;
      angle = Math.atan2(dy,dx);
    }
    edge.style.setProperty('--direction',`${angle}rad`);
    element.classList.toggle('edge',outside);
    element.style.translate = `${cueX}px ${cueY}px`;
    let text = label===null ? null : behind ? `${label} · Behind` : label;
    if(text!==null && short!==undefined && crowded({x:cueX,y:cueY+captionGap},text,placedCaptions))text=short;
    if(caption.hidden !== (text===null))caption.hidden=text===null;
    if(caption.hidden)return;
    if(caption.textContent!==text)caption.textContent=text;
    // Only the first appearance of a pooled caption needs a synchronous size.
    if(!captionMetrics.has(caption)){
      sizes.observe(caption);
      const r=caption.getBoundingClientRect();
      captionMetrics.set(caption,{width:r.width,height:r.height});
    }
    const size=captionMetrics.get(caption);
    const captionX=cueX-size.width/2,captionY=cueY+(element===contact?-captionGap-size.height:captionGap);
    if(outside){
      const unit=placeEdgeCue({x:cueX,y:cueY},{w:size.width,h:size.height},placedCaptions,{width,height},{topInset:headerBottom+4});
      if(unit){
        if(!behind)edge.style.setProperty('--direction',Math.atan2(y-unit.y,x-unit.x)+'rad');
        element.style.translate=unit.x+'px '+unit.y+'px';
        caption.style.translate=(unit.caption.left-unit.x+size.width/2)+'px '+(unit.caption.top-unit.y-(captionY-cueY))+'px';
        reserve(unit.box);
        return;
      }
    }
    const shifted=placeCaption({left:captionX,top:captionY,right:captionX+size.width,bottom:captionY+size.height},placedCaptions,{width,height},{topInset:headerBottom+4});
    reserve(shifted.box);
    if(shifted.x||shifted.y)caption.style.translate=shifted.x+'px '+shifted.y+'px';
    else caption.style.removeProperty('translate');

  }

  return {
    siteInteraction(ownsKey){review.textContent=boardingReviewLabel(ownsKey);},
    update(state, localPilot, nextDestination, nextMissionTarget, minerals=[], nextGateMark) {
      lastState=state; // frame() reads the designation marks from the latest snapshot
      pilot = localPilot;
      tick=state?.tick;
      missile = nearestIncomingMissile(state,pilot);
      const lock=lockWarning(state,pilot,performance.now()/1000);
      if(lock.active){
        const text=lockBannerText(lock.count,lock.meters);
        if(lockBanner.textContent!==text)lockBanner.textContent=text;
        lockBanner.hidden=false;lockBanner.toggleAttribute('data-lit',lock.lit);
      }else if(!lockBanner.hidden){lockBanner.hidden=true;lockBanner.removeAttribute('data-lit');}
      destination = nextDestination;missionTarget=nextMissionTarget;gateMark=nextGateMark;
      contacts = [];
      roleShips=[];friendShips=[];
      guard=guardSets(state?.missionSystem);fight=inFight(state,pilot,guard);
      const friends=friendIdsInFlight(state?.roster),mates=laneMates(state?.hyper);
      for(const mate of mates)friends.add(mate.id);
      const activeRun=state?.missionSystem?.active;
      // A customs scanner watching the pilot comes first; otherwise the pilot's own observation scan or position hold (mission-observe.mjs).
      const observeInfo=observeTracker(activeRun?.runId,pilot && !pilot.docked ? activeRun?.scans?.filter(row=>!(selected?.hostile&&row.optional&&row.state==='near')) : null,performance.now());
      const scanInfo=pilot && !pilot.docked ? scanReadout(activeRun?.detection,{atGate:!!(pilot.gateStage||pilot.jump)}) ?? observeInfo : null;
      // One warning at a time: a collision comes first, and its box stands in the same place. A pilot who hides against a hull is always near it,
      // and must read whether he is hidden: there both show, the scan's above the sights.
      const undercover=!!activeRun?.detection?.cover,colliding=!byId('collisionWarning').hidden && !reticle.hidden;
      scanBox.hidden=!scanInfo || colliding&&!undercover;scanBox.toggleAttribute('data-above',undercover&&colliding);
      if(scanInfo){
        if(scanText.textContent!==scanInfo.text)scanText.textContent=scanInfo.text;
        scanMeter.value=scanInfo.progress;scanBox.dataset.state=scanInfo.state;
      }
      if (pilot && !pilot.docked && state) {
        contacts.push(...minerals);
        // In hyperspace a ship is selectable inside the zone's visual range only (lane-origin.mjs); normal space has no cap.
        const near=list=>selectableShips(list||[],pilot,state.hyper);
        for (const entity of near(state.pilots)) {
          if (entity.id === pilot.id || entity.docked || entity.trainingRecoverySeconds) continue;
          const friend=friends.has(entity.id);
          if(friend)friendShips.push(entity);
          contacts.push({key:`pilots:${entity.id}`,group:'pilots',entity,friend,hostile:state.duel?.status==='active' && state.duel.opponentId===entity.id,label:displayLoadout(entity.loadoutId)?.hull?.name || 'Pilot ship'});
        }
        // A wingmate on the lane is marked at any distance (a ship close by has its own row above).
        if(!state.hyper?.combat?.active)for(const mate of mates)if(!friendShips.some(ship=>ship.id===mate.id))friendShips.push(mate);
        for (const entity of near(state.traffic)) {
          const label = entity.shrouded ? 'Unresolved contact' : entity.kind==='dark-contact' ? 'Unidentified contact' : entity.weaponName || (entity.armed === false ? 'Unarmed transport' :
            ({patrol:'EarthForce patrol',escort:'Visiting escort'})[entity.kind] || 'Civilian craft');
          const role=roleOf(entity);
          contacts.push({key:`traffic:${entity.id}`,group:'traffic',entity,label,role,hostile:hostileTraffic(entity,role,pilot)});
          if((role || guard.tags.has(entity.id)) && !entity.withdrawal)roleShips.push(entity);
        }
        for (const entity of near(state.targets)) {
          if (entity.hp <= 0 || entity.hull <= 0) continue;
          contacts.push({key:`targets:${entity.id}`,group:'targets',entity,practice:trainingDrone(entity),label:entity.escortRaider?'Raider':trainingDrone(entity)?'Training drone':'Pirate cargo ship',hostile:!entity.disabled && !entity.withdrawal});
        }
      }
      const prior=selected;
      champions=visibleChampions(contacts,pilot);
      championButton.hidden=champions.length===0;
      if(champions.length){
        const next=nextChampion(champions,selection),registration=championRegistration(next.entity,pilot?.account);
        const cycling=champions.some(item=>item.key===selection);
        championButton.textContent=(cycling?'Next champion · ':'Find champion · ')+next.entity.name+' · '+registration+' · '+range(next.meters)+(champions.length>1?' · '+champions.length+' contacts':'');
        championButton.title='Select '+next.entity.name+' · '+registration+(champions.length>1?' (click again for next champion)':'');
      }
      selected = contacts.find(item => item.key === selection);
      if(!selected && (prior?.entity.oreRock || prior?.group==='chunks') && pilot && !pilot.docked){
        const from=prior.entity.rockId??prior.entity.id;
        const pieces=minerals.filter(item=>item.group==='chunks' && item.entity.rockId===from);
        pieces.sort((a,b)=>distance(pilot,a.entity)-distance(pilot,b.entity));
        selected=pieces[0];selection=selected?.key;
      }
      const threat=state && incomingThreat(state,pilot);
      const combatTarget=byId('combatTarget'),waypointButton=byId('navCycle');
      if(combatTarget.hidden===Boolean(threat)){
        combatTarget.hidden=!threat;
        if(threat)byId('moreFlight').querySelector('.flight-secondary').prepend(waypointButton);
        else combatTarget.before(waypointButton);
      }
      const warning=byId('combatWarning');
      warning.hidden=!threat;
      const message=threat?'Combat alert · '+threat:'';
      if(warning.textContent!==message)warning.textContent=message;
      const labels={idle:'Standing by',tracking:'Tracking',ready:'On target',cycling:'Cycling',unpowered:'No defense power','low-capacitor':'Low capacitor',empty:'Out of ammo',inactive:'Offline'};
      const active=pilot && !pilot.docked && !pilot.trainingRecoverySeconds ? pilot.pointDefenseStatus ?? [] : [];
      turrets.hidden=!active.length || (!threat && active.every(t=>t.state==='idle' && !(t.reserve>0 && t.ammo<=t.reserve)));
      const text=active.map(t=>t.mountId.replaceAll('-',' ')+' · '+(labels[t.state] ?? t.state)+(t.reserve>0 && t.ammo<=t.reserve ? ' · Reserve '+t.reserve : '')).join('\n');
      const readout=active.length?'Point defense\n'+text:'';
      if(turrets.textContent!==readout)turrets.textContent=readout;
      showImpacts(state);
      if (!selected) selection = undefined;
      updateCard();
      const said=!pilot || pilot.docked ? '' : hostileSearchStatus(status.textContent,contacts);
      if(status.textContent!==said)status.textContent=said;
    },
    nextShip() {
      const ordered=contacts.filter(item=>!item.entity.oreRock && item.group!=='chunks').sort((a,b)=>a.key.localeCompare(b.key));
      const index=ordered.findIndex(item=>item.key===selection);
      status.textContent=ordered.length?'':'No ship contacts';
      select(ordered.length?ordered[(index+1)%ordered.length].key:undefined);
    },
    closestHostile() {
      let nearest, best = Infinity;
      for (const item of contacts) {
        if (!item.hostile || item.practice || item.entity.disabled) continue;
        const meters = distance(pilot,item.entity);
        if (meters < best) { nearest = item; best = meters; }
      }
      status.textContent = nearest ? '' : NO_HOSTILES;
      select(nearest?.key);
    },
    pick(pickContact, x, y) {
      const hit = contacts.length && pickContact(x,y,contacts);
      if (!hit) return false;
      status.textContent = '';
      select(hit.key);
      return true;
    },
    selectShipInView(choose) {
      const ship = choose(contacts.filter(item => !item.entity.oreRock && item.group !== 'chunks'));
      status.textContent = ship ? '' : 'No ship in view';
      if (ship) select(ship.key);
    },
    selectedContact() {return selected?.key;},
    /** Steps the aim through the working parts of the selected ship, then back to the whole ship. */
    nextPart() {
      const parts=selected?.entity.disabled?undefined:selected?.entity.parts;
      status.textContent=parts?'':selected?'No separate parts on this ship':'Select a ship first';
      if(!parts)return false;
      chosenPart=nextPart(parts,chosenPart);showParts();
      return true;
    },
    selectedPart() {return chosenPart;},
    // Mission beats: the ship contact for any of these entity ids (or undefined), and select a contact by key (undefined clears).
    contactKeyFor(ids) {return contacts.find(item => !item.entity.oreRock && item.group!=='chunks' && ids.includes(item.entity.id))?.key;},
    selectContact(key) {if(key===undefined){selection=undefined;selected=undefined;updateCard();return;}select(key);},
    selectedEntity() {return selected?.entity;},
    selectedMineral() {if(selected?.entity.oreRock || selected?.group==='chunks')return selected.entity;},
    selectedPrize() {
      const entity = selected?.entity;
      if (openPrize(entity) && entity.disabled) return entity;
    },
    radarContacts() {
      return {contacts,selectedKey:selection,selected,velocity:sample?.velocity,part:chosenPart};
    },
    frame(project, width, height, boresight, leadPoint, leadRadiusPx, targetViewTransition=false, partPoint) {
      reticle.hidden=!pilot || pilot.docked || pilot.trainingRecoverySeconds || !sightVisible(boresight,width,height,targetViewTransition);
      leadPip.hidden=reticle.hidden || !leadPoint || leadPoint.behind || leadPoint.x<0 || leadPoint.x>width || leadPoint.y<0 || leadPoint.y>height;
      if(!leadPip.hidden){
        leadPip.style.translate=leadPoint.x+'px '+leadPoint.y+'px';
        // Owner 2026-11-27: the marker is drawn at the white reticle's ring size (flight.css); the assist zone (aim-assist.mjs markerDeg) is unchanged.
      }
      partPip.hidden=reticle.hidden || !partPoint || isOffscreen(partPoint,width,height);
      if(!partPip.hidden){
        partPip.style.translate=partPoint.x+'px '+partPoint.y+'px';
        const text=partLabels[chosenPart]??'';
        if(partPip.lastElementChild.textContent!==text)partPip.lastElementChild.textContent=text;
      }
      if(!reticle.hidden) {
        reticle.style.translate=`${boresight.x}px ${boresight.y}px`;
        reticle.dataset.lock=selected && pilot.lockTarget===selected.entity.id
          ? pilot.lockProgress>=1 ? 'acquired' : 'tracking' : 'idle';
      }
      const nav = pilot && !pilot.docked && destination;
      const marker=pilot && !pilot.docked && missionTarget;
      // Warnings win: the collision warning and the centre notice are obstacles before any caption is placed.
      const warnings=[byId('collisionWarning'),combat.textContent?combat:null].filter(element=>element && !element.hidden)
        .map(warningBox).filter(box=>box.width>0);
      placedCaptions=[...groupBounds,...panelBounds,...warnings];
      if(!reticle.hidden){
        const {x,y}=boresight;
        placedCaptions.push({left:x-25,right:x+25,top:y-25,bottom:y+25});
        if(weaponBox){
          const left=x+weaponBox.left,top=y+weaponBox.top;
          placedCaptions.push({left,top,right:left+weaponBox.width,bottom:top+weaponBox.height});
        }
      }
      if(!leadPip.hidden)placedCaptions.push({left:leadPoint.x-18,right:leadPoint.x+18,top:leadPoint.y-18,bottom:leadPoint.y+32});
      if(!partPip.hidden)placedCaptions.push({left:partPoint.x-30,right:partPoint.x+30,top:partPoint.y-28,bottom:partPoint.y+13});
      const lockPoint=selected ? project(selected.entity,selected.group) : null;
      if(lockPoint&&!isOffscreen(lockPoint,width,height)){
        const {x,y}=lockPoint;
        placedCaptions.push({left:x-20,right:x+20,top:y-15,bottom:y+15});
      }
      // The selected contact supplies the label when it is also the objective or plotted destination.
      const markerSelected=sameNavigationTarget(marker,selected?.entity,selected?.group);
      const markerRole=marker && roleOf(marker);
      if((objective.dataset.role||'')!==(markerRole||''))objective.dataset.role=markerRole||'';
      if((objective.dataset.attack||'')!==attackOf(marker,guard))objective.dataset.attack=attackOf(marker,guard);
      objective.classList.toggle('disabled', Boolean(marker?.disabled));
      const markerShown=Boolean(marker && !markerSelected);
      const selectedRole=selected?.role||'';
      if((contact.dataset.role||'')!==selectedRole)contact.dataset.role=selectedRole;
      if((contact.dataset.attack||'')!==attackOf(selected?.entity,guard))contact.dataset.attack=attackOf(selected?.entity,guard);
      contact.classList.toggle('friend', Boolean(selected?.friend));
      contact.classList.toggle('hostile', Boolean(selected?.hostile && !selected.entity.disabled));
      contact.classList.toggle('disabled', Boolean(selected?.entity.disabled));
      place(contact,lockPoint,selected ? `${selectedRole?markTag(selected.entity,selectedRole,guard)+' · ':''}${crewTierShort(selected.entity)?crewTierShort(selected.entity)+' · ':''}${selected.entity.name}${wardStateTag(selected.entity)} · ${range(distance(pilot,selected.entity))}` : '',width,height);
      place(objective,markerShown ? project(marker,marker.group) : null,markerShown ? (markerRole ? markTag(marker,markerRole,guard)+' · '+marker.name : 'Mission · '+marker.objectiveLabel)+' · '+range(distance(pilot,marker)) : '',width,height);
      const waypointPoint=projectWaypointCue(nav,marker,lockPoint && selected,project);
      place(waypoint,waypointPoint,waypointPoint ? `${nav.name} · ${range(distance(pilot,nav))}` : '',width,height);
      // Every other role ship gets its own bracket (on screen) or edge arrow (off screen) in the role colour.
      let used=0,hiddenCount=0;
      const marks=pilot && !pilot.docked ? designationCues(lastState ?? {}) : [];
      if(pilot && !pilot.docked){
        // Fleet battles: objective, marked and selected ships keep their edge arrow; beyond those only the 3 nearest off-screen hostiles do.
        const shown=[];
        for(const ship of roleShips){
          if(sameNavigationTarget(marker,ship,'traffic') || selected?.group==='traffic' && selected.entity.id===ship.id)continue;
          const point=project(ship,'traffic');
          shown.push({id:ship.id,ship,point,offscreen:isOffscreen(point,width,height),hostile:roleOf(ship)==='target',keep:guard.wards.has(ship.id)||guard.by.has(ship.id)||guard.tags.has(ship.id),meters:distance(pilot,ship)});
        }
        const priority=[marker?.group==='traffic'?marker.id:undefined,selected?.group==='traffic'?selected.entity.id:undefined,
          ...marks.map(mark=>mark.entity.id),...optionalTargets(lastState?.missionSystem?.active)].filter(id=>id!==undefined);
        const pick=selectOffscreenCues(shown,priority);
        hiddenCount=pick.hidden;
        // Keep every bracket. Repeated fleet ships share a name, so label the nearest of each group.
        const secondaryIds=secondaryRoleIds(shown,pick.show,priority,roleShips.length);
        const minimal=minimalHud?.checked;
        let focus,nearest=48**2;
        if(minimal && !reticle.hidden)for(const item of shown){
          if(!item.point || item.offscreen)continue;
          const d=(item.point.x-boresight.x)**2+(item.point.y-boresight.y)**2;
          if(d<nearest){nearest=d;focus=item;}
        }
        for(const item of shown){
          if(!pick.show.has(item.id))continue;
          const cue=roleCue(used++),shipRole=roleOf(item.ship);
          if(cue.dataset.role!==(shipRole??'named'))cue.dataset.role=shipRole??'named';
          cue.classList.toggle('disabled', Boolean(item.ship.disabled));
          const secondary=secondaryIds.has(item.id);
          const focused=item===focus;
          // An area defense marks entire fleets "Drive off". Keep the closest
          // label per hull type and brackets on the rest, just like ordinary targets.
          const singled=priority.includes(item.id) || guard.hit.has(item.id) || guard.by.has(item.id) || guard.tags.has(item.id);
          const important=singled || item.ship.wardState || (item.ship.missionAction && item.ship.missionAction!=='Drive off');
          const bracket=!item.offscreen && !focused && !important && (minimal || secondary && item.hostile);
          const nearLead=bracket && item.point && !leadPip.hidden &&
            Math.abs(item.point.x-leadPoint.x)<33 && Math.abs(item.point.y-leadPoint.y-6)<36;
          cue.classList.toggle('under-lead',!!nearLead);
          const mark=markLabel(item.ship,shipRole,{guard,named:priority.includes(item.id),secondary:secondary && !focused && (fight || !important),quiet:fight && !focused,distance:range(item.meters),state:wardStateTag(item.ship)});
          if((cue.dataset.attack||'')!==(mark.attack||''))cue.dataset.attack=mark.attack||'';
          place(cue,item.point,bracket?null:mark.text,width,height,mark.short);
        }
      }
      // The way out beside the fight (flight-marks.mjs), unless the waypoint or the selection already names the gate.
      if(pilot && !pilot.docked && gateMark && nav?.id!==gateMark.id && !sameNavigationTarget(gateMark,selected?.entity,selected?.group)){
        const cue=roleCue(used++);cue.dataset.role='named';cue.dataset.attack='';cue.classList.remove('disabled','under-lead');
        place(cue,project(gateMark,gateMark.group),gateMark.objectiveLabel+' · '+range(distance(pilot,gateMark)),width,height);
      }
      for(let i=used;i<roleCues.length;i++)roleCues[i].hidden=true;
      const moreText=offscreenCountText(hiddenCount);
      if(moreText&&!moreCue.isConnected)missileCue.after(moreCue);
      moreCue.hidden=!moreText;
      if(moreCue.textContent!==moreText)moreCue.textContent=moreText;
      let friendsUsed=0;
      if(pilot && !pilot.docked)for(const ship of friendShips){
        if(selected?.group==='pilots' && ship.id===selected.entity.id)continue;
        const cue=friendCue(friendsUsed++),key='pilots:'+ship.id;
        if(cue.dataset.key!==key)cue.dataset.key=key;
        const away=range(distance(pilot,ship));
        place(cue,project(ship,'pilots'),fight?ship.name:ship.name+' · '+away,width,height,fight?null:away);
      }
      for(let i=friendsUsed;i<friendCues.length;i++)friendCues[i].hidden=true;
      let markN=0,lockN=0;
      for(const mark of marks){const cue=markCue(mark.lock?lockN++:markN++,mark.lock);place(cue,project(mark.entity,'traffic'),mark.text,width,height);if(mark.lock)cue.style.setProperty('--p',String(mark.progress));}
      for(let i=markN;i<markCues.length;i++)markCues[i].hidden=true;
      for(let i=lockN;i<lockCues.length;i++)lockCues[i].hidden=true;
      place(missileCue,missile ? project(missile,'shots') : null,missile ? 'Incoming missile · '+range(distance(pilot,missile)) : '',width,height);
    },
  };
}
