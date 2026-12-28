import {
  BOARDING_BASE_PERCENT, BOARDING_CHANNEL_MS, BREACHED_BONUS_POINTS, SCUTTLE_MS, BOARDING_MAX_PERCENT, BOARDING_RADIUS, BOARDING_SPEED, boardingModifiers,
  DISABLE_HULL_FRACTION, HATCH_BONUS_POINTS, HATCH_MAX_RANGE, HATCH_MAX_SPEED,
  HATCH_MIN_ANGLE, HATCH_MIN_RANGE, boardingDistance, boardingChance, hatchScanStatus,
} from '../../packages/sim/boarding.mjs';
import {prizeChampions} from '../../packages/sim/prize-champions.mjs';
import {boardingRewardPool,boardingUniqueCatalog,rewardOdds,rewardPresentationOdds} from '../../packages/sim/loot-sources.mjs';
import {gearTemplates} from '../../packages/sim/loot-items.mjs';
import {eliteDesign} from '../../packages/sim/elite-uniques.mjs';
import {getFittingOutfit} from '../../packages/sim/flight-content.mjs';
import {BLAST_WARNING_SECONDS} from '../../packages/sim/ship-blast.mjs';
import {BOARDING_PLOT_KEY,BOARDING_SEND_KEY} from './interface-shortcuts.js';
import {crewTierShort} from './crew-tier.mjs';
import {offersBoarding} from './flight-labels.mjs';

const percent = fraction => Math.round(fraction * 100) + '%';
const lootPercent=value=>Number(value.toFixed(6))+'%';
const terminal = new Set(['scuttled', 'plundered', 'destroyed', 'wreck','recovered']);
const prizeState = target => target.boardingState ?? (target.plundered ? 'plundered' : target.disabled ? 'disabled' : target.hull <= 0 ? 'destroyed' : 'active');

export function openPrize(target) {
  return target?.boardable && (!terminal.has(prizeState(target)) || prizeState(target)==='plundered' && !!target.lootManifest);
}

export function boardingApproach(pilot, target) {
  const distance = boardingDistance(pilot,target);
  return {
    distance,
    speed: pilot.speed,
    inRange: distance <= BOARDING_RADIUS && pilot.speed <= BOARDING_SPEED,
  };
}

export function hatchSummary(target,pilot) {
  return 'Hatch scans · ' + (target.hatchBearings?.length ?? 0) + ' / 2 · Boarding odds · ' + percent(boardingChance(target,pilot));
}

function secondScanOffset(pilot, target) {
  const {x, y, z} = target.hatchBearings[0];
  const relative = [pilot.x - target.x, pilot.y - target.y, pilot.z - target.z];
  const projection = relative[0] * x + relative[1] * y + relative[2] * z;
  let perpendicular = [relative[0] - projection * x, relative[1] - projection * y, relative[2] - projection * z];
  let length = Math.hypot(...perpendicular);
  if (length < 1) {
    perpendicular = Math.abs(y) < .8 ? [-z, 0, x] : [0, z, -y];
    length = Math.hypot(...perpendicular);
  }
  return perpendicular.map(component => 130 * component / length);
}

const scanPrompt = {
  scanner: 'Fit a nav scanner at an Outfitter to survey the hatch. Marines improve boarding odds without a scan.',
  ready: 'Ready to scan the hatch from this bearing.',
  range: 'Get within ' + HATCH_MIN_RANGE + '–' + HATCH_MAX_RANGE + ' m of the runner to scan.',
  speed: 'Brake to ' + HATCH_MAX_SPEED + ' m/s or slower to scan.',
  angle: 'Move around the runner to a bearing at least ' + HATCH_MIN_ANGLE + '° from the first scan.',
  complete: 'The wing has mapped both bearings.',
  unavailable: '',
};

// The countdown on a breached ship; empty on every other.
export const chargesText = target => Number.isFinite(target.scuttleMs)
  ? 'Scuttling charges '+Math.ceil(target.scuttleMs/1000)+' s · second attempt +'+BREACHED_BONUS_POINTS : '';

function failureText(target) {
  if (target.unopposed) return 'Nobody aboard resists.';
  if (target.boardingRetry) return 'Failure: team repelled, try again.';
  if (Number.isFinite(target.scuttleMs)) return 'Failure: ship self-destructs, '+BLAST_WARNING_SECONDS+' s to get clear.';
  return 'Failure: a third of cargo and credits lost, '+SCUTTLE_MS/1000+' s to try again.';
}

export function prizeStatus(target) {
  const state = prizeState(target);
  switch (state) {
    case 'boarding': return 'Boarding underway · hold within ' + BOARDING_RADIUS + ' m at ≤' + BOARDING_SPEED + ' m/s';
    case 'repelled': return 'Team repelled. '+(chargesText(target)||'Send another team.');
    case 'disabled': return 'Disabled · '+percent(target.hull/target.maxHull)+' hull · '+(chargesText(target)||'cease fire');
    case 'scuttled': return 'Boarding failed. Ship scuttled. Cargo and equipment lost.';
    case 'wreck': return 'Boarding failed. Team recovered. The hull stays a disabled wreck and cannot be boarded again.';
    case 'recovered': return 'Cooperative handoff complete.';
    case 'plundered': if(target.rescued)return 'Rescue complete. They are aboard your ship.';if(target.lootManifest)return 'Boarding complete. Choose what to transfer; remaining loot stays aboard.';return target.loadoutId?'Boarding complete. Recovered cargo and credits are listed below.':'Prize secured. The wing recovered cargo and credits. Collect sealed equipment at the prize port.';
    case 'destroyed': return 'Prize destroyed. Cargo and equipment lost.';
    default: return 'Leave the hull above zero and at or below '+percent(DISABLE_HULL_FRACTION)+' to disable the ship.';
  }
}

function element(parent, tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function button(parent, text, click) {
  const node = element(parent, 'button', text);
  node.type = 'button';
  node.onclick = click;
  return node;
}

function createPrizeCard(container, targetId, send, plot, inspectLoot) {
  const card = element(container, 'fieldset');
  const name = element(card, 'legend');
  // While the ship is disabled, the Target lock card's 3D model moves into this row beside the short readout (createLawHud moves it).
  const head = element(card, 'div');
  head.className = 'prize-head';
  const modelSlot = element(head, 'div');
  modelSlot.className = 'prize-model';
  const readout = element(head, 'div');
  const status = element(readout, 'p');
  status.setAttribute('role', 'status');
  const limits = element(readout, 'p');
  const instructions = element(card, 'p');
  const hatches = element(card, 'details');
  element(hatches,'summary','Hatch survey');
  const scanSummary = element(hatches, 'p');
  scanSummary.className='hatch-summary';
  scanSummary.setAttribute('aria-live','polite');
  const scanGuidance = element(hatches, 'p');
  element(hatches, 'p', 'The wing shares scans. The first adds +' + HATCH_BONUS_POINTS[0] + ' percentage points and the second adds +' +
    HATCH_BONUS_POINTS[1] + ' from a bearing at least ' + HATCH_MIN_ANGLE + '° away. Odds cap at ' + BOARDING_MAX_PERCENT + '%.');
  const scan = button(hatches, 'Scan boarding hatch', () => send({action: 'scanHatch', targetId}));
  let secondOffset;
  const plotSecond = button(hatches, 'Plot second scan position', () => plot(targetId, secondOffset));
  const channel = element(card, 'progress');
  channel.setAttribute('aria-label', 'Boarding progress');
  const terms = element(card, 'p');
  const manifest = element(card, 'p');
  const salvagePreview=element(card,'details');
  element(salvagePreview,'summary').textContent='Possible boarding rewards';
  const pool=element(salvagePreview,'p'),grades=element(salvagePreview,'p');
  let salvageKey;
  const course = button(card, 'Plot prize runner', () => plot(targetId));
  course.dataset.fixedKey = BOARDING_PLOT_KEY; // never Shift+B; interface-shortcuts.js reserves it
  const loot=button(card,'Inspect remaining loot',()=>inspectLoot(targetId));
  let attempt, previousState, canceled;
  const plunder = button(card, 'Send boarding team', () => send({action: 'plunder', targetId, attempt}));
  plunder.dataset.fixedKey = BOARDING_SEND_KEY;
  const hijack = button(card, 'Hijack', () => send({action: 'hijack', targetId, attempt}));
  const hijackTerms = element(card, 'p');
  let boarding = false;
  return {
    card,
    modelSlot,
    get boarding() { return boarding; },
    update(target, pilot, sites, option) {
      const state = prizeState(target);
      loot.hidden=!target.lootManifest || state!=='plundered';
      card.dataset.boardingState = state;
      const nextAttempt = (target.boardingAttempts ?? 0) + 1;
      if (state !== previousState) {
        canceled = previousState === 'boarding' && attempt === nextAttempt && (state === 'disabled' || state === 'repelled');
        previousState = state;
      }
      attempt = nextAttempt;
      const canPlot = openPrize(target);
      boarding = canPlot && target.disabled && ['disabled','repelled','boarding'].includes(state);
      const underway = state === 'boarding';
      const {distance, speed, inRange} = boardingApproach(pilot, target);
      const port = sites.find(site => site.id === target.prizeDestination)?.name;
      const champion=prizeChampions[target.championKey];
      const tier=crewTierShort(target);
      setText(name, (champion ? target.name+' · Captain '+champion.captain : target.name)+(tier?' · '+tier:''));
      setText(status, canceled ? 'Boarding interrupted. '+(inRange?'Send the team again.':'Return to boarding range and try again.')+(chargesText(target)&&'\n'+chargesText(target))
        : state==='disabled' ? 'Disabled · '+percent(target.hull/target.maxHull)+' hull\n'+(target.missionAction==='Destroy' ? 'Your orders: destroy it' : chargesText(target)||'Cease fire') : prizeStatus(target));
      const odds=rewardPresentationOdds(rewardOdds({family:'boarding',key:target.championKey,captainTier:target.captainTier,odds:target.salvageOdds}));
      const championElite=champion&&eliteDesign(gearTemplates.find(item=>item.namedId===champion.signatureId)?.id);
      const championDrops=champion?lootPercent(odds.Unique)+' '+champion.signatureName+
        (championElite&&odds['Elite Unique']?' · '+lootPercent(odds['Elite Unique'])+' '+championElite.name:''):'';
      const salvage=champion&&canPlot?'Per eligible pilot after a successful breach: '+championDrops+'.':'';
      salvagePreview.hidden=!canPlot || !target.salvageRole || !!target.cooperativeRecovery || !!target.rescueAboard;
      const compact=pilot.account?.patrons?.compact;
      const faction=target.salvageFaction;
      const key=[target.salvageRole,target.captainTier,target.championKey,compact,faction,odds.Unique,odds.Rare].join('/');
      if(!salvagePreview.hidden && key!==salvageKey){
        salvageKey=key;
        const common=boardingRewardPool(target.salvageRole,{faction});
        const outfitName=id=>getFittingOutfit(id)?.name ?? id;
        const exclusives=!champion && odds.Unique>0 ? boardingUniqueCatalog(target.salvageRole,{compact,faction}) : [];
        setText(pool,'The wing splits recovered credits; cargo and ammunition remain shared aboard. Each eligible pilot also earns one sealed item. Possible equipment includes '+common.map(outfitName).join(', ')+'.');
        setText(grades,'After a successful breach: '+Object.entries(odds).map(([grade,value])=>(grade==='Regular'?'Common':grade)+' '+lootPercent(value)).join(' · ')+'.'+(exclusives.length?' Unique possibilities include '+exclusives.map(item=>item.name).join(', ')+'.':''));
      }
      setText(instructions,[state==='active' && 'Cease fire at '+percent(DISABLE_HULL_FRACTION)+' hull or lower. A lethal hit destroys the ship and its loot.',salvage].filter(Boolean).join(' '));
      instructions.hidden = state !== 'active' && !salvage;
      const scanState = hatchScanStatus(pilot, target);
      hatches.hidden = !canPlot || underway || !!target.cooperativeRecovery || !!target.rescueAboard;
      hatches.dataset.scanState = scanState;
      setText(scanSummary, canPlot ? hatchSummary(target,pilot) : '');
      setText(scanGuidance, scanPrompt[scanState]);
      scan.hidden = scanState === 'complete';
      scan.disabled = scanState !== 'ready';
      plotSecond.hidden = target.hatchBearings?.length !== 1 || !['angle','speed','range'].includes(scanState);
      secondOffset = plotSecond.hidden ? undefined : secondScanOffset(pilot, target);
      setText(limits, (inRange?'In position':'Need ≤'+BOARDING_RADIUS+' m, ≤'+BOARDING_SPEED+' m/s')+
        '\nNow '+Math.ceil(distance)+' m · '+Math.ceil(speed)+' m/s');
      limits.hidden = !boarding;
      channel.max = BOARDING_CHANNEL_MS;
      channel.value = channel.max - (target.boardingRemainingMs ?? channel.max);
      channel.hidden = !underway;
      const delivery = port ? ' Each eligible pilot collects sealed equipment by landing at ' + port + '.' : '';
      const modifiers=boardingModifiers(target,pilot);
      const bonuses=target.unopposed?[]:Object.entries(modifiers).filter(([,value])=>value>0).map(([label,value])=>'+'+value+' '+label);
      if(Number.isFinite(target.scuttleMs)&&!target.unopposed)bonuses.push('+'+BREACHED_BONUS_POINTS+' breach cut');
      const breakdown=bonuses.length?' ('+[BOARDING_BASE_PERCENT+' base',...bonuses].join(', ')+')':'';
      setText(terms, target.boardingMode === 'hijack' && underway ? 'Hijack underway · hold position for the boarding team.' : target.rescueAboard ? 'They will open the hatch for your team. Hold position for '+BOARDING_CHANNEL_MS/1000+' s.' : target.cooperativeRecovery ? 'Cooperative handoff. Hold position for '+BOARDING_CHANNEL_MS/1000+' s. The boarding pilot needs free cargo space and an empty mission-cargo slot.' : boarding
        ? percent(boardingChance(target,pilot))+' chance'+(underway?'':breakdown)+' · hold '+
          BOARDING_CHANNEL_MS/1000+' s. '+failureText(target)
        : target.lootManifest?'Credits paid'+(target.prizeManifest?.length?' ('+target.prizeManifest.reduce((sum,share)=>sum+(share.credits??0),0)+' cr, shared by the wing)':'')+'. Cargo and reserved outfits remain aboard until transferred.':delivery.trim());
      terms.hidden = !boarding && state !== 'plundered';
      manifest.hidden = !!target.lootManifest || state !== 'plundered' || !target.prizeManifest?.length;
      if (!manifest.hidden) setText(manifest, 'Cargo shares · ' + target.prizeManifest.map(share =>
        share.name+' '+share.crates+(share.commodityName?' '+share.commodityName.toLowerCase():share.crates===1?' crate':' crates')+(share.goods?' · '+share.goods+' other cargo':'')+(share.credits===undefined?'':' · '+share.credits+' cr')).join(' · '));
      setText(course, boarding ? 'Plot boarding approach' : 'Plot prize runner');
      course.hidden = !canPlot;
      setText(plunder,target.cooperativeRecovery?'Recover shipment':target.rescueAboard?'Send your team across':target.frontierRole==='smuggler'?'Board and seize contraband':'Board & Loot');
      plunder.hidden = !boarding;
      plunder.disabled = !boarding || underway || !inRange || pilot.docked || !!pilot.jump || !!pilot.trainingRecoverySeconds ||
        (target.boardingRetryMs ?? 0) > 0;
      hijack.hidden = !boarding || !!target.cooperativeRecovery || !!target.rescueAboard;
      hijack.disabled = plunder.disabled || !option || !!option.reason;
      hijackTerms.hidden = hijack.hidden;
      const chance = option?.chance;
      const shownChance = Number.isFinite(chance) ? (chance * 100 < 1 ? (chance * 100).toFixed(2) : Number((chance * 100).toFixed(2))) + '%' : '';
      const gap = option?.gap;
      setText(hijackTerms, option?.reason ? 'Hijack unavailable: ' + option.reason : option ?
        'Hijack ' + shownChance + ' · ' + (gap ? gap + (gap === 1 ? ' class' : ' classes') + ' above your ship' : 'same class or smaller') +
        ' · one attempt for the wing · yard: ' + option.portName + '. ' + failureText(target) : 'Hijack unavailable.');
    },
    focus() {
      (plunder.hidden || plunder.disabled ? course : plunder).focus();
    },
  };
}

export function createLawHud(send, plot, hail, inspectLoot) {
  const menu = document.createElement('details');
  menu.id = 'flightLaw';
  element(menu, 'summary', 'Flight law & boarding');
  const body = element(menu, 'div');
  const prizes = element(body, 'div');
  const rules = element(body, 'div');
  const navigation=document.querySelector('#navigation'),lawControls=document.querySelector('#lawControls');
  lawControls.append(menu);
  const offerCard = element(navigation, 'fieldset');
  offerCard.id = 'prizeOffer';
  offerCard.hidden = true;
  element(offerCard, 'legend', 'Captured ship');
  const offerText = element(offerCard, 'p');
  const offerReason = element(offerCard, 'p');
  let offerId;
  const command = button(offerCard, 'Take command', () => send({action:'prizeCommand', shipId:offerId}));
  const park = button(offerCard, 'Send to shipyard', () => send({action:'prizePark', shipId:offerId}));
  const alert = element(document.querySelector('#activityControls'), 'small');
  alert.setAttribute('role', 'status');
  // A law or boarding notice also shows as a banner for a few seconds: the status line above sits in the collapsed controls, and a scuttled prize
  // takes the target panel with it, so a failed boarding used to leave no visible message at all.
  const banner=document.createElement('div');banner.id='lawBanner';banner.setAttribute('role','status');banner.hidden=true;document.body.append(banner);
  // The banner shows a notice once, when it first arrives. Its timer must not forget the text: the law panel redraws for other reasons
  // (heat, pilots, protected space), and a forgotten text came back as a fresh banner every time (owner 2026-12-05). The sim clears the
  // notice after a while (law-notice.mjs), so the same text sent again later still shows.
  let bannerText='',bannerTimer;
  const showBanner=(text,good)=>{
    if(!text){bannerText='';return;}
    if(text===bannerText)return;
    bannerText=text;banner.textContent=text;banner.hidden=false;banner.dataset.tone=good?'good':'';
    clearTimeout(bannerTimer);bannerTimer=setTimeout(()=>{banner.hidden=true;},9000);
  };
  let selectedId,entry,autoOpenedFor,priorSystem;
  // The 3D target model: home is the Target lock card; it moves into the prize card while the panel shows a disabled prize.
  const model=document.querySelector('#targetModel'),modelHome=document.querySelector('#targetInstrument');
  function placeModel(slot){
    const destination=slot ?? modelHome;
    if(!model || !destination || model.parentNode===destination)return;
    if(slot)slot.append(model);else modelHome.prepend(model);
  }
  let previous;
  return {
    update(state, pilot, target) {
      const offer = state.prizeOffer;
      offerId = offer?.shipId;
      offerCard.hidden = !offer;
      if (offer) {
        setText(offerText, offer.name + ' · ' + percent(offer.hullFraction) + ' hull. Take command and park ' + offer.previousName + ' at ' + offer.portName + ', or send the prize there. Your cargo and passengers stay with you; the new hull must have room for them. Equipment stays with its ship.');
        setText(offerReason, offer.reason || '');
        offerReason.hidden = !offer.reason;
        command.disabled = !!offer.reason;
        setText(park, 'Send to ' + offer.portName);
      }
      const law = state.law;
      if (!law) return;
      if(!target?.boardable || target.id===pilot.id || pilot.docked || pilot.jump)target=undefined;
      const parent=target?.disabled && openPrize(target) ? navigation : lawControls;
      if(menu.parentNode!==parent)parent.append(menu);
      if(selectedId!==target?.id || priorSystem!==state.systemId){
        if(autoOpenedFor)menu.open=false;
        autoOpenedFor=undefined;
        placeModel();
        entry?.card.remove();
        selectedId=target?.id;priorSystem=state.systemId;
        entry=target && createPrizeCard(prizes,target.id,send,plot,inspectLoot);
      }
      if(entry){
        entry.update(target,pilot,state.sites,state.hijackOptions?.[target.id]);
        // It opens by itself once, close by and out of a fight, and goes again when the ship is left behind or the fight comes back.
        const offered=target.disabled && openPrize(target) && offersBoarding(state,pilot,target,menu.open);
        if(offered && autoOpenedFor!==target.id){autoOpenedFor=target.id;menu.open=true;}
        else if(!offered && autoOpenedFor===target.id && menu.open && target.boardingState==='disabled'){autoOpenedFor=undefined;menu.open=false;}
      }
      placeModel(entry && entry.boarding && menu.open && menu.parentNode===navigation ? entry.modelSlot : undefined);
      const key = JSON.stringify([law,state.duel?.status,state.duel?.opponentId]);
      if (key === previous) return;
      previous = key;
      setText(alert, law.notice || '');
      alert.hidden = !law.notice;
      // The same receipt can arrive through radio and the legal record.
      // Keep the record, but avoid a second banner over the transmission. A notice heard on the radio counts as shown: it must not turn up
      // as a banner once the transmission ends or the pilot docks.
      if(law.notice && state.missionHails?.some(h=>!pilot.docked && h.text?.startsWith(law.notice)))bannerText=law.notice;
      else showBanner(law.notice,law.good);
      rules.replaceChildren();
      element(rules, 'p', (law.safe ? 'Protected docking or arrival area' : 'Open flight space') +
        ' · local heat ' + law.heat);
      for (const peer of law.relationships) {
        const dueling=state.duel?.opponentId===peer.id && state.duel.status==='active';
        button(rules,(dueling?'Duel channel · ':'Hail ')+peer.name,()=>hail(peer.id));
      }
    },
    open(targetId) {
      if (!entry || targetId!==selectedId) return;
      menu.open = true;
      entry.focus();
    },
  };
}
