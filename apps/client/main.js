import {createMissionSystemUi} from './mission-system-ui.js';
import {releaseInput} from './input-release.mjs';
import {createIdleMute} from './idle-mute.mjs';
import {createPageVersion,startScript} from './page-version.mjs';
import {createNuclearLaunchAlert,nuclearLaunchText} from './nuclear-launch-alert.mjs';
let nuclearLaunchAlert=createNuclearLaunchAlert();
import {createCampaignReplayUi} from './campaign-replay-ui.mjs';
import {createCampaignCompleteUi} from './campaign-complete-ui.mjs';
import {addArtBanner} from './mission-art-banner.js';
import {inventoryArtwork} from './loot-desk.js';
import {flightInteraction,siteOwnsInteraction,nearbyInteractionSite} from './flight-interaction.mjs';
import {createScanWarning} from './mission-roles.mjs';
import {findNavigationContact,missionNavigationObjective} from './mission-navigation.mjs';
import {battleMark,operationSite,flightMarks} from './flight-marks.mjs';
import {hailWaypoint} from './hail-navigation.mjs';
import {missionGateAction} from './mission-gate-route.mjs';
import {modalFlightInput} from './modal-flight-input.mjs';
import {assistSteering} from './aim-assist.mjs';
import {flipSteering,stopReadout,slipAngle,thrustLimitLabel,flightModeLabel,speedLimitText} from './flight-vector.mjs';
import {limpCause} from '../../packages/sim/drive-limp.mjs';
import {createBoardingLoot} from './boarding-loot.js';
import {createBondedStorage} from './bonded-storage.js';
import {secondaryReadout,CYCLE_SECONDARY_KEY} from './secondary-readout.mjs';
import {activeSecondaryWeapons} from '../../packages/sim/secondary-select.mjs';
import {createDryFire,messageSeconds as dryFireMessageSeconds} from './dry-fire.mjs';
import {weaponsHudModel,renderRow} from './weapons-hud.mjs';
import {nearestInView} from './reticle-selection.mjs';
import {forwardEdge,targetViewKey} from './target-view.mjs';
import {allocationShares,percent,readout} from './instrument-readings.js';
import {contactSpeedLimit} from '../../packages/sim/jump-timing.mjs';
import {createRecoveryReceipt} from './recovery-receipt.js';
import {gateActivationRange} from '../../packages/sim/jump-timing.mjs';
import {planetAltitude} from '../../packages/sim/planet-flight.mjs';
import {arrivalReportOf,openPort} from '../../packages/sim/ground-look.mjs';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';
import {solidBodies} from '../../packages/sim/broken-planet.mjs';
import {debrisFieldLine} from '../../packages/sim/debris-harm.mjs';
import {SYSTEM_RADIUS} from '../../packages/sim/outer-asteroids.mjs';
import {createOperations} from './operations.js';
import {createMissionBeatView,LOOK_KEY} from './mission-beat-view.js';
import {beatKeyAction} from './mission-beat-queue.mjs';
import {createSceneShake} from './scene-shake.mjs';
import './mission-beat.css';
import {createBattleCueView} from './battle-cue-view.js';
import './battle-cue.css';
import {createCommsLogUi} from './comms-log-ui.js';
import {createFlightShortcuts} from './flight-shortcuts.js';
import {installInterfaceShortcuts} from './interface-shortcuts.js';
import {createPilotInformation} from './pilot-information.js';
import {createPilotTrainingHud} from './pilot-training-hud.js';
import {createPowerSurgeView} from './power-surge-view.js';
import {techniqueBlocked} from './pilot-training-hud-model.mjs';
import {meditationTuning} from '../../packages/sim/pilot-training-active.mjs';
import {pilotCapacitorMax} from '../../packages/sim/pilot-training-power.mjs';
import {PILOT_TRAINING_SKILLS,PILOT_TRAINING_RANK_FACTORS,pilotTrainingLevel,validatePilotTrainingRanks} from '../../packages/sim/pilot-training.mjs';
import {createLawHud, openPrize} from './space-law.js';
import {createExchangeDesk} from './exchange.js';
import {manualHelm,tradeHelm} from '../../packages/sim/trade-rendezvous.mjs';
import {createWingGiftDesk} from './wing-gifts.js';
import {createPatronUi} from './patron-ui.js';
import {createDisableWarning} from './disable-warning.js';
import {createCollisionWarningView} from './collision-warning-view.js';
import {createDeathReport} from './death-report.js';
import {createCharts,itinerary} from './charts.js';
import {gateLabelText,routeStatusText,routeStripText} from './route-hud.mjs';
import {leftLaneBlind} from './transit-visual.mjs';
import {interactionPoint,interactionRadius,withinSiteRange} from '../../packages/sim/flight.mjs';
import {BOARDING_RADIUS} from '../../packages/sim/boarding.mjs';
import {approachLane} from './approach-lanes.js';
import {systemNames,allSystemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {createMiningHud} from './mining-view.js';
import { Client } from '@colyseus/sdk';
import { createFlightScene } from './scene.js';
import {createHomeMenu} from './home-menu.js';
import {createDiagWatchdog,installDiagWatchdog} from './diag-watchdog.js';
import {createFrameWork} from './frame-work.js';
import {markStable} from './state-key.js';
import {accountParts,missionParts,stateParts,withKept} from '../../packages/sim/sent-on-change.mjs';
import {setRedrawSink} from './redraw-watch.js';
import { createFlightAudio } from './flight-audio.js';
import {configureRadio} from './radio-presentation.mjs';
import {radioPortrait} from './mission-scene-art.js';
import controllers from './social/v2/radio-controllers.jpg';
import {displayLoadout} from './display-loadout.mjs';
import {flightLoadouts,describeLoadout,describePilotFit} from '../../packages/sim/flight-content.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {createTradeRequestPopup} from './trade-request-ui.js';
import {createAcquisitionFeed} from './acquisition-feed.mjs';
import {createPortDesk} from './port-desk.js';
import { createFlightController } from './flight-controller.mjs';
import {createFlightSample} from './flight-sample.mjs';
import { createFlightContactHud } from './flight-contact-hud.js';
import {PART_KEY} from './target-parts.mjs';
import {createFlightPointer} from './flight-pointer.js';
import { createPilotEntry } from './pilot-entry.js';
import {setText} from './dom-text.mjs';
import {loadFeelSettings,saveFeelSettings} from './feel-settings.mjs';
import {createSettingsPages} from './settings-pages.js';
import {friendToFollow} from './friend-chips.mjs';
import {createHyperOverlay,hyperBeaconKey,hyperBlindKey,hyperSkipKey,hyperWingKey} from './hyper-overlay.mjs';
import {createTraitCues} from './trait-cues.js';
import {updateSavingIndicator} from './saving-indicator.js';

const byId = id => document.getElementById(id);
const chaseGauges=[
  ['reactorGauges','engines','1 Engine','#6ac5db'],['reactorGauges','defenses','2 Shield','#73d7a7'],
  ['reactorGauges','weapons','3 Weapon','#e9ad68'],['reactorGauges','capacitor','Charge','#9cd8e2'],
  ['integrityGauges','shield','Shield','#63e3a9'],['integrityGauges','armor','Armor','#d5b280'],
  ['integrityGauges','hull','Hull','#dbe4df']
].map(([group,key,label,color])=>{
  const row=document.createElement('div'), track=document.createElement('span'), fill=document.createElement('i'), value=document.createElement('span');
  row.className='chase-gauge';
  track.className='chase-track';track.append(fill);fill.style.backgroundColor=color;
  row.append(label,track,value);byId(group).append(row);
  let mark;
  if(key==='capacitor'){mark=document.createElement('b');mark.className='chase-mark';mark.hidden=true;mark.title='Overdrive stops here';track.append(mark);}
  return {key,fill,value,mark,row};
});
const powerSurge=createPowerSurgeView(byId('reactorGauges'),chaseGauges);
const arrivalArt=import.meta.glob('./arrivals/*.jpg',{eager:true,query:'?url',import:'default'});
const launch = byId('launchButton');
const balance=byId('creditBalance');
function showBalance(amount){
  balance.hidden=!Number.isFinite(amount);
  if(balance.hidden){if(balance.matches(':popover-open'))balance.hidePopover();return;}
  const label=amount.toLocaleString('en-US')+' cr';
  if(balance.textContent!==label)balance.textContent=label;
  const modal=document.activeElement?.closest('dialog:modal') ?? [...document.querySelectorAll('dialog:modal')].at(-1);
  if(modal){
    // Reopen above a newer modal when screens are stacked.
    if(balance.parentElement!==modal){modal.append(balance);balance.popover='manual';}
    if(!balance.matches(':popover-open'))balance.showPopover();
  }else if(balance.hasAttribute('popover')){
    balance.hidePopover();balance.removeAttribute('popover');byId('sortieNotice').before(balance);
  }
}
const boardingLoot=createBoardingLoot(order=>room?.send('lawOrder',order),()=>{reset();flightPointer.release();});
const bondedStorage=createBondedStorage({
  send:order=>{diag.action('bondedStorage');room?.send('bondedStorage',order);},
  release:()=>{reset();flightPointer.release();},
  // Docked player trade starts from the Trading post panel "Trade with other captains".
  openTrade:()=>{
    const tab=document.querySelector('#portServices [data-service="market"]');
    if(tab)tab.click();else operations.openComms(undefined,true);
  },
});
const acquisitionFeed=createAcquisitionFeed(byId('acquisitionFeed'));
const outfitterTab=()=>{
  const tab=byId('portServices').querySelector('[data-service="outfitter"]:not(:disabled)');
  return tab?.checkVisibility()?tab:undefined;
};
const pilotInformation=createPilotInformation(()=>{reset();flightPointer.release();},{
  trainingAdapter:{catalogue:PILOT_TRAINING_SKILLS,validate:validatePilotTrainingRanks,level:pilotTrainingLevel,factors:PILOT_TRAINING_RANK_FACTORS},
  sendTraining:request=>room?.send('pilotTrainingAllocation',request),
  applyEndorsement:id=>desk.claimContactLicense(id),
  canOpenContactVenue:()=>Boolean(!byId('port').hidden&&byId('portServices').querySelector('[data-service="bar"]:not(:disabled)')?.checkVisibility()),
  openContactVenue:()=>byId('portServices').querySelector('[data-service="bar"]:not(:disabled)')?.click(),
  canOpenOutfitter:()=>Boolean(pilot?.docked&&!byId('port').hidden&&outfitterTab()),
  openOutfitter:()=>outfitterTab()?.click(),
  sendJettison:order=>room?.send('lawOrder',order),
  openBondedStorage:()=>bondedStorage.open(),
  plotCourse:row=>plotMissionRow(row),
});
let dogfightRequestUntil=0;
const techniqueInputBlocked=()=>techniqueBlocked(pilot,flightInputBlocked()||missionBeats.live());
const pilotTrainingHud=createPilotTrainingHud({onLevelLatch:()=>audio?.control('levelLatch'),activate:slot=>{
  if(!active||!room||techniqueInputBlocked())return;
  // Publish the current target and manual controls first. Silence automatic
  // aim pull until the helm snapshot returns so it cannot cancel the handoff.
  if(slot==='dogfightAssist')dogfightRequestUntil=performance.now()+750;
  send();
  room.send('pilotTechnique',slot);
}});
const status = byId('status');
const settings = byId('settings');
createSettingsPages(settings);
const contactHud = createFlightContactHud(id=>lawHud.open(id),entity=>{
  if(entity)audio?.control('relay');
  if(chartState && pilot)lawHud.update(chartState,pilot,entity);
});
const scanWarning=createScanWarning();
const operations=createOperations({radio:(cue='radio')=>audio?.control(cue),send:order=>room?.send('hail',order),sendDuel:order=>room?.send('duel',order),pause:reset,selected:()=>contactHud.selectedContact(),plot:plotRadioCourse,navigateContact:plotHailContact,plotTransfer:port=>plotMissionRow({systemId:port.systemId,siteId:port.portId})});
// Chapter-finale beats (state.missionBeats): bars, label fade, camera turn, canon line, look key. Cosmetic; the sim never pauses.
const missionBeats=createMissionBeatView({renderer:{setBeatCamera:spec=>renderer?.setBeatCamera(spec),beatFocusScreen:()=>renderer?.beatFocusScreen(),beatNames:ids=>renderer?.beatNames(ids),
  targetViewOps:{find:ids=>contactHud.contactKeyFor(ids.filter(id=>renderer?.beatFocusReady(id))),selectedKey:()=>contactHud.selectedContact(),select:key=>contactHud.selectContact(key),viewActive:()=>!!renderer?.targetViewActive(),setView:on=>renderer?.setTargetView(on)}},
  onDialogue:view=>operations.setBeatHail(view),motionAllowed:()=>feel.storyMotion});
const sceneShake=createSceneShake({motionAllowed:()=>feel.cameraMotion,rumble:()=>audio?.control('rumble'),
  shakeView:(strength,seconds)=>renderer?.shake(strength,seconds),shakeBerth:(frames,duration)=>byId('port').animate?.(frames,{duration})});
const battleCue=createBattleCueView(byId('battleCue'),{storyFocus:()=>missionBeats.live()||missionBeats.lookAvailable(),inputBlocked:flightInputBlocked,
  allowsMotion:()=>feel.storyMotion});
const commsLogUi=createCommsLogUi({pause:()=>{reset();flightPointer.release();},locateBattle:id=>battleCue.locate(id)&&(room?.send('plotCourse',{destination:systemId,intercept:true,manual:true}),true)});
let rescueCourse,hailContact,hailNoticeUntil=0;
function trackDistress(call){
  if(call?.canTrack)room?.send('hail',{kind:'traffic',id:call.freighterId,eventId:call.id,action:'rescue-track'});
}
function plotHailContact(contact,call){
  hailContact=contact;
  waypointOverride='hail:'+contact.key;
  hailNoticeUntil=0;
  trackDistress(call);
  byId('space').focus();
}
function plotRadioCourse(id,source){
  if(source?.escort && id==='escort:'+source.id){
    waypointOverride=id;
    byId('space').focus();
    return;
  }
  chart.clear();
  rescueCourse=source && {eventId:source.id,shipId:id,name:source.name,systemId:source.systemId ?? systemId};
  const remote=rescueCourse && rescueCourse.systemId!==systemId;
  if(remote){
    chart.setDestination(rescueCourse.systemId,id);
    byId('routeChoice').value=rescueCourse.systemId;
  }
  waypointOverride=remote?'gate':id;
  byId('space').focus();
}
const replayUi=createCampaignReplayUi({
  banner:addArtBanner,complete:createCampaignCompleteUi({banner:addArtBanner,artwork:inventoryArtwork,getAccount:()=>chartState?.pilots?.find(p=>p.id===room?.sessionId)?.account,onClose:()=>audio?.closing(false),pause:()=>{reset();flightPointer.release();}}),
  send:(action,fields={})=>room?.send('campaignReplay',{action,...fields}),
  refresh:()=>missionUi.refreshReplay(),
  pause:()=>{reset();flightPointer.release();},
});
const missionUi=createMissionSystemUi({
  send:order=>room?.send('missionOrder',order),
  felt:answer=>room?.send('felt',answer),
  pause:()=>{reset();flightPointer.release();},
  resume:()=>flightPointer.engage(false),
  accepted:()=>audio?.control('accepted'),
  stationAlert:()=>{audio?.control('stationAlert');audio?.control('hail');},
  replay:replayUi,
  plot:row=>plotMissionRow(row),
  sceneTabs:tabs=>desk.setScenes(tabs),
  portOrder:fields=>desk.order(fields),
  prizeCue:grade=>audio?.control('container.'+grade),
});
function plotMissionRow(row){
  {
    const next=row.next && typeof row.next==='object'?row.next:row;
    const targetSystem=next.systemId || row.systemId;
    const targetSite=next.siteId || row.siteId || (row.position && 'operation-'+row.runId);
    const targetId=next.targetId || row.targetId;
    chart.setDestination(targetSystem,targetSite);
    const hop=itinerary(systemId,targetSystem,chartState.routes)[1];
    waypointOverride=hop?'gate':targetId || targetSite || null;
    if(hop)byId('routeChoice').value=hop;
    if(!pilot.docked)byId('space').focus();
  }
}
const held = new Set();
// Hold-to-drift and hold-to-flip keys. O and P are unbound in flight and in every
// HUD chord (interface-shortcuts only claims Shift+letters while airborne).
const DRIFT_KEY='KeyO',FLIP_KEY='KeyP';
// Keys physically down, independent of whether flight input accepted them, so held
// steering/thrust keys can be re-armed when the helm becomes live again.
const physical=new Set();
let overdriveWas=false;
const isShiftCode=code=>code==='ShiftLeft' || code==='ShiftRight';
// Hold-type controls only. Weapons and one-shot commands are never re-armed.
const rearmKeys=new Set(['KeyW','KeyS','KeyA','KeyD','KeyR','KeyF','KeyQ','KeyE','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyB','KeyG',DRIFT_KEY,FLIP_KEY]);
let autoApproach=false,helmWasLive=false;
const patronUi=createPatronUi(()=>room?.send('mageTool'));
const disableWarning=createDisableWarning();
const collisionWarning=createCollisionWarningView({tone:kind=>audio?.control(kind==='red'?'collisionImminent':'collisionWarning')});
const deathReport=createDeathReport({dialog:document.getElementById('recoveryReceipt')});
const miningHud=createMiningHud(targetId=>room?.send('mine',{targetId}),site=>{waypointOverride=site;byId('space').focus();});
const lawHud=createLawHud(order=>room?.send('lawOrder',order),(targetId, offset)=>{
  scanWaypoint=offset ? {targetId, offset, id:'scan:'+targetId} : null;
  waypointOverride=scanWaypoint?.id || targetId;
  byId('space').focus();
},id=>operations.openComms('pilots:'+id),id=>boardingLoot.open(id));
// A port order is answered when the pilot's account.lastOrder reaches its id (the same signal the port desk uses for its receipt).
const desk = createPortDesk(order=>{diag.action('portOrder:'+(order.action??'order'),()=>(pilot?.account?.lastOrder??0)>=order.id);room?.send('portOrder',order);},missionUi.venue,()=>bondedStorage.open(),bondedStorage,order=>room?.send('tradeRequest',order),grade=>audio?.control('container.'+grade));
const tradeRequestPopup=createTradeRequestPopup(order=>room?.send('tradeRequest',order));
let battleWaypoint=null,waypointOverride=null,nearbySite,systemId,localSites=[],jumping=false;
// On a hyperspace lane the pilot flies (steering input drives the lateral offset from the beam); every other jump phase is computer control.
let hyperLane=false;
let scanWaypoint;
const exchangeDesk=createExchangeDesk(order=>room?.send('exchange',order),reset,()=>audio?.control('hail'),target=>{
  const hop=itinerary(systemId,target,chartState.routes)[1];
  chart.setDestination(target);
  if(hop){waypointOverride='gate';byId('routeChoice').value=hop;}
  chart.open(chartState,pilot);
  return true;
},bondedStorage);
const wingGiftDesk=createWingGiftDesk(order=>room?.send('wingGift',order));
let chartState,routeSignature,legKey,objectiveHop,missionRouteSelected=false;
function navigationObjective(state){
  if(state?.missionSystem){
    return missionNavigationObjective(state.missionSystem.active);
  }
  return undefined;
}
function resumeObjective() {
  chart.clear();waypointOverride=null;
  if(objectiveHop){byId('routeChoice').value=objectiveHop;missionRouteSelected=true;}
  if(pilot && !pilot.docked){byId('space').focus();flightPointer.engage(false);}
}
byId('resumeObjective').onclick=resumeObjective;
byId('routeChoice').onchange=()=>{missionRouteSelected=false;};
const chart=createCharts((site,hop)=>{
  waypointOverride=site;
  if(hop) byId('routeChoice').value=hop;
},resumeObjective,navigationObjective,{
  set:(destination,safer=false,intercept=false)=>{
    if(intercept){reset();rescueCourse=undefined;waypointOverride=destination===systemId?null:'gate';}
    room?.send('plotCourse',{destination,safer,intercept});audio?.control('relay');
  },
  rescue:(id,call)=>{
    room?.send('cancelCourse');
    trackDistress(call);
    plotRadioCourse(id,call);
  },
  cancel:()=>room?.send('cancelCourse'),
});
byId('followFriend').onclick=()=>{room?.send('hyperFollow',null);byId('space').focus();};
byId('cancelCourse').onclick=()=>{room?.send('cancelCourse');chart.clear();waypointOverride=null;byId('space').focus();};
// Hyperspace placeholder (P1): a dark red overlay with the route progress and a drop-out button.
const hyperOverlay=createHyperOverlay(document,{onDropOut:()=>room?.send('hyperDropOut'),
  onSkip:()=>{room?.send('hyperSkip');renderer?.hyperSkip?.();},
  onBlind:()=>room?.send('hyperBlind'),
  onBeacon:()=>room?.send('hyperBeacon'),
  onWing:id=>{room?.send('hyperFollow',id ?? null);byId('space').focus();},
  reduced:()=>!feel.storyMotion});
byId('openAtlas').onclick=()=>{reset();chart.open(chartState,pilot);};
byId('atlas').addEventListener('close',()=>{if(active && !pilot?.docked)byId('space').focus();});
const loadout = byId('loadout');
for (const fit of flightLoadouts.filter(fit=>!fit.hangarOnly)) loadout.add(new Option(fit.name,fit.id));
function showFit() {
  const fit=describeLoadout(loadout.value);
  byId('fitSummary').textContent=fit.description+' Holds '+fit.hull.cargoCrates+' cargo units.';
  byId('fitEquipment').textContent=fit.primary.name+' / '+fit.secondary.name+' · '+Math.round(fit.massKg)+' kg fitted';
}
loadout.onchange=showFit;
showFit();
const controller = createFlightController();
byId('controllerHelp').addEventListener('toggle',()=>{
  let pads;
  try { pads=navigator.getGamepads?.(); } catch { /* Browser permissions can restrict access. */ }
  const pad=Array.from(pads || []).find(p=>p?.connected);
  byId('controllerStatus').textContent=pad ? 'Connected: '+pad.id :
    pads ? 'Press a button on the controller, then return to flight.' :
    'Controller access requires browser permission and a secure origin such as HTTPS or localhost.';
});
const localHost = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const inviteField = byId('invite');
let renderer, audio, room, pilot, destination, holdingPlace=false;
const traitCues=createTraitCues({audio:{control:name=>audio?.control(name)}}); // Unique signature capability cues
const flightSample=createFlightSample();
function stopMeasurement() {
  if(!flightSample.active)return;
  flightSample.cancel();
  byId('flightSampleResult').textContent='Measurement interrupted. Start another sample during flight.';
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopMeasurement();});
byId('measureFlight').onclick=()=>{
  if(!active || !pilot || pilot.docked) {
    byId('flightSampleResult').textContent='Launch into space before starting a flight sample.';
    return;
  }
  flightSample.start(performance.now());
  byId('flightSampleResult').textContent='Measuring. Fly normally for 20 seconds.';
  settings.close();
};
let seq = 0, active = false;
const flightPointer=createFlightPointer(byId('space'),reset,exitGameFullscreen);
const flightShortcuts=createFlightShortcuts({
  airborne:()=>active && !!pilot && !pilot.docked && !jumping && !pilot.trainingRecoverySeconds,
  steering:()=>flightPointer.flying,resume:()=>{byId('space').focus();flightPointer.engage(false);},
});
installInterfaceShortcuts({activateFlight:action=>flightShortcuts.openDialog(action)});
const fullscreenButton=byId('toggleFullscreen');
function exitGameFullscreen(){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
}
function toggleFullscreen(){
  if(document.fullscreenElement){exitGameFullscreen();return;}
  document.documentElement.requestFullscreen().catch(()=>{fullscreenButton.textContent='Fullscreen unavailable in this window';});
}
fullscreenButton.hidden=!document.fullscreenEnabled;
fullscreenButton.onclick=toggleFullscreen;
document.addEventListener('fullscreenchange',()=>{
  const enabled=!!document.fullscreenElement;
  fullscreenButton.setAttribute('aria-pressed',String(enabled));
  fullscreenButton.replaceChildren(document.createTextNode(enabled?'Exit fullscreen ':'Fullscreen '));
  const key=document.createElement('kbd');key.textContent=enabled?'Esc':'Shift + Enter';fullscreenButton.append(key);
  if(!enabled)flightPointer.release();
});
let lastInputSent = -Infinity, steerChanged = false;
function remember(key, value) { try { localStorage.setItem(key,value); } catch {} }
function recall(key) { try { return localStorage.getItem(key); } catch { return null; } }
function showStatus(message,isError) {
  status.textContent=message;
  status.classList.toggle('error',isError);
}
const pageVersion=createPageVersion({own:startScript([...document.scripts].map(script=>script.src).join(' ')),storage:sessionStorage});
let homeMenu; // the living system behind the pilot menu (home-menu.js); runs only while the menu shows
const pilotEntry = createPilotEntry({byId,localHost,recall,remember,showStatus,
  previewFit:(fit,row)=>{const hullId=displayLoadout(fit)?.hullId;renderer?.setPreviewHull(hullId);if(!active&&!room)homeMenu?.start(row,hullId);}});
const invertPitch=byId('invertPitch');
invertPitch.checked=recall('epsilon.invertPitch')!=='off';
invertPitch.onchange=()=>{remember('epsilon.invertPitch',invertPitch.checked?'on':'off');send();};
const mouseSteering=byId('mouseSteering');
mouseSteering.value=recall('epsilon.mouseSteering')==='spring'?'spring':'hold';
flightPointer.setSteering(mouseSteering.value);
mouseSteering.onchange=()=>{remember('epsilon.mouseSteering',mouseSteering.value);flightPointer.setSteering(mouseSteering.value);flightPointer.center();send();};
byId('testMode').onchange=e=>{if(chartState?.canManageSettings)room?.send('testMode',e.target.checked);};
const saved = recall('epsilon.resolution');
let flightAssist=recall('epsilon.flightAssist')!=='off';
function showFlightMode() {
  const label=flightModeLabel({fullMomentum:chartState?.fullMomentum,flightAssist,driftHeld:held.has(DRIFT_KEY) || pilot?.driftHeld===true});
  if(byId('flightMode').textContent!==label)byId('flightMode').textContent=label;
}
function showFlightAssist() {
  byId('flightHandling').disabled=!!chartState?.fullMomentum;
  byId('flightMode').nextElementSibling.hidden=!!chartState?.fullMomentum;
  byId('testMode').disabled=!chartState?.canManageSettings;
  byId('testMode').checked=!!chartState?.testMode;
  byId('aimAssist').checked=chartState?.aimAssist!==false;
  byId('aimAssist').disabled=!chartState?.canManageSettings;
  byId('fullMomentum').checked=!!chartState?.fullMomentum;
  byId('fullMomentum').disabled=!chartState?.canManageSettings;
  byId('serverSettingsAccess').textContent=chartState?.canManageSettings ? 'You have host controls.' : chartState ? 'Host controls required. To change these settings, join with the private host link from the server launcher.' : 'Join with the private host link to change server settings.';
  byId('flightHandling').value=flightAssist?'assisted':'drift';
  showFlightMode();
}
function changeFlightAssist(enabled) {
  if(chartState?.fullMomentum)return;
  flightAssist=enabled;
  remember('epsilon.flightAssist',enabled?'on':'off');
  showFlightAssist();
  send();
}
showFlightAssist();
byId('aimAssist').onchange=e=>{if(chartState?.canManageSettings)room?.send('aimAssist',e.target.checked);};
byId('fullMomentum').onchange=e=>{if(chartState?.canManageSettings)room?.send('fullMomentum',e.target.checked);};
byId('flightHandling').onchange=e=>changeFlightAssist(e.target.value==='assisted');
if (['0','720','1080'].includes(saved)) byId('resolution').value = saved;
byId('mute').checked = recall('epsilon.muted') === 'true';
// The player's own mute box, or nobody at the controls for a minute.
const idleMute=createIdleMute({onChange:()=>applyMute()}),applyMute=()=>audio?.setMuted(byId('mute').checked||idleMute.idle);
byId('mute').onchange = e => {applyMute();remember('epsilon.muted',String(e.target.checked));};
configureRadio({byId,recall,remember,play:cue=>audio?.control(cue),
  controllers,location:()=>({systemId,systemName:chartState?.systemName??allSystemNames[systemId]}),
  portrait:speaker=>radioPortrait(speaker,chartState?.missionSystem?.year??2258)});
byId('resolution').onchange = event => {
  renderer?.setResolution(Number(event.target.value));
  remember('epsilon.resolution',event.target.value);
};

// Release C: weapon effects quality and camera-motion accessibility (stored per browser).
const feel=loadFeelSettings(recall,globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
byId('vfxQuality').value=feel.quality;byId('weaponCameraMotion').checked=feel.cameraMotion;byId('storyMotion').checked=feel.storyMotion;
// Read-only diagnostics for validation runs.
globalThis.b5WeaponFeel=()=>({scene:renderer?.weaponFeelStats?.(),audio:audio?.diagnostics?.(),settings:{...feel}});
globalThis.b5SoakStats=()=>renderer?.soakStats?.(); // read-only, for tools/validation/client-soak-edge.mjs
globalThis.b5RenderBench=(on)=>renderer?.renderBench?.(on);
globalThis.b5ShipLod=(on)=>renderer?.shipLod?.(on);
function applyFeel(){renderer?.setFeel({...feel,cinematic:byId('cinematicFlight').checked});}
for(const id of ['minimalHud','cinematicFlight']){
  const input=byId(id),key='epsilon.'+id;
  input.checked=recall(key)==='true';
  input.onchange=()=>{remember(key,String(input.checked));applyFeel();};
}
byId('vfxQuality').onchange=event=>{feel.quality=event.target.value;saveFeelSettings(remember,feel);applyFeel();};
byId('weaponCameraMotion').onchange=event=>{feel.cameraMotion=event.target.checked;saveFeelSettings(remember,feel);applyFeel();};
byId('storyMotion').onchange=event=>{feel.storyMotion=event.target.checked;saveFeelSettings(remember,feel);applyFeel();};

function clearHeld() { held.clear(); flightPointer.center(); controller.clear(); battleCue.setLookHeld(false); }
const updateRecoveryReceipt=createRecoveryReceipt({
  release:()=>flightPointer.release(),
  confirm:generation=>{if(active && room)room.send('confirmRecovery',generation);}
});
function send(extra = {}) {
  if (!room || !active || (jumping && !hyperLane) || pilot?.trainingRecoverySeconds) return;
  const pressed = (...codes) => Number(codes.some(code => held.has(code)));
  const axis = (a,b) => pressed(a) - pressed(b);
  const pad=controller.current;
  const [mouseTurn,mouseLook]=flightPointer.axes();
  let turn = axis('ArrowRight','ArrowLeft') || pad.turn || mouseTurn;
  let look = (axis('ArrowUp','ArrowDown') || pad.look || mouseLook)*(invertPitch.checked?-1:1);
  let thrust=axis('KeyW','KeyS') || pad.thrust;
  let brake=!!pressed('KeyB') || pad.brake;
  const wantedThrust=thrust,wantedBrake=brake;
  // Inside the place to hold there is nothing left to fly to: the approach key comes to a stop and leaves the nose alone.
  if (holdingPlace && !destination && held.has('KeyG') && flightAssist && !chartState?.fullMomentum && thrust>=0) {thrust=0;brake=true;}
  if (!chartState?.fullMomentum && held.has('KeyG') && pilot && destination) {
    const site=localSites.find(site=>site.id===destination.id) || destination;
    const aim=flightAssist && thrust>0 ? approachLane(pilot,destination,site,chartState.pilots,localSites) : destination;
    const d = directionTo(pilot,aim);
    const cosine=Math.cos(pilot.roll || 0), sine=Math.sin(pilot.roll || 0);
    turn = Math.max(-1,Math.min(1,d.yaw * 2.6 * cosine - d.pitch * 3 * sine));
    look = Math.max(-1,Math.min(1,d.pitch * 3 * cosine + d.yaw * 2.6 * sine));
    if (flightAssist && thrust>=0 && pilot.ratedAcceleration>0) {
      const boarding=site.boardable && site.disabled;
      const center=interactionPoint(site);
      const aimOffset=Math.hypot(center.x-destination.x,center.y-destination.y,center.z-destination.z);
      const standoff=Math.max(0,interactionRadius(site)-aimOffset-(boarding?3:12));
      const range=Math.hypot(pilot.x-destination.x,pilot.y-destination.y,pilot.z-destination.z);
      const remaining=Math.max(0,range-standoff);
      const safeSpeed=Math.sqrt(2*pilot.ratedAcceleration*remaining)*(boarding ? .65 : .78);
      const arrived=withinSiteRange(pilot,site);
      if (arrived || pilot.speed>safeSpeed) {
        thrust=0;
        brake=true;
      } else if (Math.hypot(d.yaw,d.pitch)>.15) {
        thrust=0;
        // Neutral throttle preserves momentum. Brake through a large correction
        // so an assisted approach cannot settle into an orbit around the site.
        brake ||= pilot.speed>12 || aim.avoidingWingmate===true;
      }
    }
  }
  autoApproach=(wantedThrust>0 && thrust===0) || (!wantedBrake && brake);
  if (held.has(FLIP_KEY) && pilot && !pilot.docked) {
    // Hold-to-flip: same steering style as the G assist, aimed at retrograde.
    const flip=flipSteering(pilot);
    if(flip){turn=flip.turn;look=flip.look;}
  }
  // Sticky reticle (aim-assist.mjs): friction and a gentle pull near the aim point of a selected NPC. Steering only; shots are untouched.
  // Projectile lead first (only inside the drawn lead marker), then the beam rule (only over the hull); the first that engages wins.
  let sticky=null;
  const technique=pilot?.training?.technique;
  if(pilot && !pilot.docked && technique?.slot!=='dogfightAssist' && performance.now()>=dogfightRequestUntil && !held.has('KeyG') && !held.has(FLIP_KEY))for(const aimTarget of renderer?.aimAssistAims?.()??[]){
    sticky=assistSteering({...aimTarget,enabled:chartState?.aimAssist!==false,turn,look,duel:chartState?.duel?.status==='active',tuning:technique?.slot==='focusedMeditation'?meditationTuning({active:technique}):undefined});
    if(sticky.engaged)break;
  }
  if(sticky?.engaged){turn=sticky.turn;look=sticky.look;}
  const reticleEl=byId('reticle');
  if(Boolean(sticky?.engaged)!==('assist' in reticleEl.dataset))sticky?.engaged?reticleEl.dataset.assist='on':delete reticleEl.dataset.assist;
  const intent=modalFlightInput({seq:++seq, flightAssist,drift:held.has(DRIFT_KEY),thrust, strafe:axis('KeyD','KeyA') || pad.strafe,
    lift:axis('KeyR','KeyF') || pad.lift, turn, look,roll:axis('KeyE','KeyQ') || pad.roll,brake,
    fire:!!pressed('Mouse0','KeyJ','Space') || pad.fire,kinetic:!!pressed('Mouse2','KeyK','ControlLeft','ControlRight','MetaLeft','MetaRight') || pad.kinetic,
    pdTarget:contactHud.selectedContact() ?? '',targetPart:contactHud.selectedPart(),
    overdrive:physical.has('ShiftLeft') || physical.has('ShiftRight'),
    interact:pad.interact,choice:'',power:'',...extra},
    {blocked:flightInputBlocked(),airborne:!!pilot&&!pilot.docked,assisted:flightAssist,fullMomentum:chartState?.fullMomentum,autopilot:!!(pilot?.gateStage||pilot?.interceptStage)});
  room.send('input',intent);
  dryFireTick(intent.kinetic,intent.fire);
  const trade=chartState?.exchange;
  const partner=trade?.rendezvous==='flying' && chartState.pilots.find(p=>p.id===(trade.from===pilot?.id?trade.to:trade.from));
  renderer.input(partner && pilot && !manualHelm(intent)?{...intent,...tradeHelm(pilot,partner)}:intent);
  lastInputSent=performance.now();steerChanged=false;
}
// Dry-fire feedback: click and a short HUD line when the secondary trigger is
// squeezed but nothing can fire (empty magazines, or too little capacitor).
// Static text only, so nothing flashes and reduced-motion needs no special case.
const dryFire=createDryFire(),dryFirePrimary=createDryFire();
let triggerDown=false,primaryDown=false,dryFireUntil=0;
function dryFireTick(down,fire=primaryDown){
  triggerDown=!!down;primaryDown=!!fire;
  if(!pilot)return;
  // Both triggers are updated every tick so each keeps its own edge state; the primary only ever says "none fitted".
  const now=performance.now(),loadout=describePilotFit(pilot);
  const result=[dryFire.update(pilot,loadout,triggerDown,now/1000,'secondary'),dryFirePrimary.update(pilot,loadout,primaryDown,now/1000,'primary')].find(Boolean);
  if(!result)return;
  audio?.dryFire?.();
  if(!result.message)return;
  const line=byId('dryFire');
  line.textContent=result.message;line.hidden=false;dryFireUntil=now+dryFireMessageSeconds*1000;
}
function reset() { clearHeld(); send({cancelCharge:true}); }
function flightInputBlocked() { return Boolean(document.querySelector('dialog:modal')); }
// What the flight computer last said on the lane, for a few seconds ("Kosh is flying to you"). Systems passed have the route strip.
let laneSaid={text:'',until:0};
function laneMessage(state) {
  const text=state.hyper && (state.jumpMessage ?? '');
  if(!state.hyper || /^(Passing|Entering hyperspace)/.test(text)){laneSaid={text:text || '',until:0};return '';}
  if(text!==laneSaid.text)laneSaid={text,until:performance.now()+6000};
  return performance.now()<laneSaid.until?laneSaid.text:'';
}
function normalBeatFlight(){return !!pilot && !pilot.docked && !pilot.jump && !pilot.trainingRecoverySeconds && !jumping && !hyperLane;}
function toggleControls() {
  if (settings.open) settings.close();
  else { reset(); settings.showModal(); }
}
byId('controls').onclick = toggleControls;
settings.addEventListener('close',() => { if (active) byId('space').focus(); });
const keys = new Set([DRIFT_KEY,FLIP_KEY,'KeyW','KeyS','KeyA','KeyD','KeyR','KeyF','KeyQ','KeyE','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyB','KeyG','KeyK','KeyJ','KeyX','Backquote','Digit1','Digit2','Digit3','Digit5','Digit6','Digit7','Digit8',CYCLE_SECONDARY_KEY]);
let gateEscapeHeld=false;
window.addEventListener('keydown',event => {
  physical.add(event.code);
  if(event.code==='Escape' && gateEscapeHeld){event.preventDefault();return;}
  const beatView=missionBeats.view();
  const beatAction=beatKeyAction({live:beatView.live,camera:beatView.camera,code:event.code,repeat:event.repeat,flightKey:keys.has(event.code),
    validFlight:active && normalBeatFlight() && !flightInputBlocked() && !['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)});
  if(beatAction){missionBeats.skip();if(beatAction==='skip-consume'){gateEscapeHeld=event.code==='Escape';event.preventDefault();return;}}
  if(event.code===LOOK_KEY && missionBeats.lookAvailable() && !flightInputBlocked() && !['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)){event.preventDefault();missionBeats.setLookHeld(true);return;}
  if(event.code===LOOK_KEY && active && normalBeatFlight() && battleCue.lookAvailable() &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)){
    event.preventDefault();if(!event.repeat)battleCue.setLookHeld(true);return;
  }
  // Overdrive is Shift held with forward thrust (send() reads it from `physical`): tell the room as soon as Shift changes.
  if(isShiftCode(event.code) && !event.repeat && active && pilot && !pilot.docked)send();
  if(active && flightShortcuts.handle(event))return;
  if(active && pilotTrainingHud.handleKey(event,techniqueInputBlocked()))return;
  if(event.code==='Escape' && !flightInputBlocked() && (flightPointer.flying||document.fullscreenElement)){event.preventDefault();flightPointer.release();exitGameFullscreen();return;}
  // Backspace re-centres the held mouse stick (the middle mouse button does the same).
  if(event.code==='Backspace' && active && flightPointer.flying && !flightInputBlocked() && !pilot?.docked && event.target===byId('space')){
    event.preventDefault();if(!event.repeat){flightPointer.center();send();}return;
  }
  if(document.fullscreenEnabled && event.key==='Enter' && event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && !event.target.isContentEditable && !['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName)){
    event.preventDefault();if(!event.repeat)toggleFullscreen();return;
  }
  if(['ControlLeft','ControlRight','MetaLeft','MetaRight'].includes(event.code)){
    if(active && flightPointer.flying && !flightInputBlocked() && !pilot?.docked && event.target===byId('space')){
      event.preventDefault();
      if(!event.repeat){held.add(event.code);send();}
    }
    return;
  }
  // Hyperspace: Shift+X is a blind exit to a random point of the nearest route system (plain X stays unbound on the lane).
  if(active && hyperLane && event.code===hyperBlindKey && event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && !flightInputBlocked() &&
      !['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)){event.preventDefault();if(!event.repeat)hyperOverlay.blind();return;}
  if(active && pilot && event.code==='KeyX' && !event.altKey && !event.ctrlKey && !event.metaKey && !flightInputBlocked() &&
      !['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName) && !pilot.trainingRecoverySeconds && !jumping) {
    // Docked: X requests departure (the button shows the key). In flight, Shift+X requests a jump without a course
    // (the ship flies itself to the gate); plain X stays docking and boarding.
    if(pilot.docked && !event.shiftKey){event.preventDefault();if(!event.repeat)byId('undock').click();return;}
    if(!pilot.docked && event.shiftKey){event.preventDefault();if(!event.repeat)engageGate();return;}
  }
  // Hyperspace: = launches a nav beacon (the same as its button); every digit and letter already has a flight meaning.
  if(active && hyperLane && event.code===hyperBeaconKey && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !flightInputBlocked() &&
      !['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)){event.preventDefault();if(!event.repeat)hyperOverlay.beacon();return;}
  // - flies with a wingmate: on the lane to their side, in a system through the gate after them.
  if(active && pilot && event.code===hyperWingKey && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !flightInputBlocked() &&
      !['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName) && (hyperLane || friendToFollow(chartState?.roster))){
    event.preventDefault();if(event.repeat)return;
    if(hyperLane)hyperOverlay.wing();else room?.send('hyperFollow',null);
    return;
  }
  // Hyperspace: 0 skips the next hop when the drive has that trait (the same as the Skip button).
  if(active && hyperLane && event.code===hyperSkipKey && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !flightInputBlocked() &&
      !['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)){event.preventDefault();if(!event.repeat)hyperOverlay.skip();return;}
  if (event.altKey || ((event.ctrlKey || event.metaKey) && !(flightPointer.flying && event.target===byId('space') && keys.has(event.code))) || byId('atlas').open || ['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)) return;
  if(active && event.code==='KeyI' && byId('pilotInformation').open){event.preventDefault();if(!event.repeat)byId('pilotInformation').close();return;}
  if(active && !flightInputBlocked() && ['KeyM','KeyN','KeyI'].includes(event.code)){
    event.preventDefault();
    if(!event.repeat)flightShortcuts.openDialog(()=>byId(({KeyM:'openAtlas',KeyN:'openStory',KeyI:'openPilotInfo'})[event.code]).click());
    return;
  }
  if(active && pilot?.account?.hires?.length && !pilot.trainingRecoverySeconds && !jumping && !pilot.docked &&
      !flightInputBlocked() && event.code==='Comma' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey){
    event.preventDefault();
    if(!event.repeat)room?.send('hail',{kind:'hire',id:'wing',action:pilot.hireHold?'engage':'hold'});
    return;
  }
  if(active && pilot?.account?.hires?.length && !flightInputBlocked() && event.code==='KeyH' && event.shiftKey){
    event.preventDefault();
    if(!event.repeat)flightShortcuts.openDialog(operations.openHireRadio);
    return;
  }
  if(active && pilot && !pilot.trainingRecoverySeconds && !jumping && !pilot.docked && !flightInputBlocked() && event.code==='KeyH'){
    event.preventDefault();if(!event.repeat)flightShortcuts.openDialog(operations.toggleComms);return;
  }
  if(active && pilot && !pilot.docked && !pilot.trainingRecoverySeconds && !jumping && !flightInputBlocked()){
    if(targetViewKey(event,event.target===byId('space'))){
      event.preventDefault();
      const result=renderer.toggleTargetView();
      if(result==='off')missionBeats.releaseCamera();
      if(result==='no-target')byId('targetStatus').textContent='Select a ship first';
      return;
    }
    if(!event.shiftKey && ['KeyY','KeyU'].includes(event.code)){event.preventDefault();if(!event.repeat)selectNearestToSight(event.code==='KeyU');return;}
    if(event.code===PART_KEY && !event.shiftKey){event.preventDefault();if(!event.repeat && contactHud.nextPart())audio?.control('relay');return;}
    if(!event.shiftKey && event.code==='Digit4'){event.preventDefault();if(!event.repeat)flightShortcuts.openDialog(()=>byId('openActivities').click());return;}
    if(event.shiftKey && event.code==='Digit9'){event.preventDefault();if(!event.repeat)selectInSights();return;}
    if(event.code==='KeyL' && !event.shiftKey && !flightPointer.flying){
      event.preventDefault();if(!event.repeat)flightPointer.engage();return;
    }
  }
  // The canvas having focus is enough for the keyboard; pointer capture only governs mouse steering.
  if(active && pilot && !pilot.docked && !flightPointer.flying && event.target!==byId('space') && event.code!=='Slash')return;
  if (active && pilot && !flightInputBlocked() && !jumping) {

    if (!pilot.docked && event.code==='KeyZ') {
      event.preventDefault();
      if (!event.repeat) changeFlightAssist(!flightAssist);
      return;
    }
    if (!pilot.docked && event.code==='KeyV') {
      event.preventDefault();
      if (!event.repeat) cycleWaypoint(event.shiftKey ? -1 : 1);
      return;
    }
  }
  if (event.code === 'Slash') {
    event.preventDefault();
    if (!event.repeat && (settings.open || !flightInputBlocked())) toggleControls();
    return;
  }
  if (active && !flightInputBlocked() && pilot && !pilot.docked && event.target.id === 'space' && !event.shiftKey &&
      (event.code === 'KeyT' || event.code === 'Tab')) {
    event.preventDefault();
    if (!event.repeat) {
      if(event.code==='Tab')contactHud.nextShip();
      else contactHud.closestHostile();
    }
    return;
  }
  if (!active || flightInputBlocked() || pilot?.docked || event.target.tagName === 'BUTTON' || !keys.has(event.code)) return;
  event.preventDefault(); if (event.repeat) return;
  // Cycle the active secondary type: a one-shot, so the key is never held.
  if(event.code===CYCLE_SECONDARY_KEY){if(!event.shiftKey){send({cycleSecondary:true});audio?.control('relay');}return;}
  if(event.code==='KeyX'){
    const boardingTarget=contactHud.selectedPrize();
    const action=flightInteraction(nearbySite,!byId('dock').hidden&&!byId('dock').disabled,boardingTarget);
    // X is for docking and boarding only. Jumping is the course, or Shift+X without one.
    if(action==='gate')return;
    if(action==='boarding'){flightPointer.release();lawHud.open(boardingTarget.id);return;}
  }
  if(event.code.startsWith('Arrow') || event.code==='KeyG' || event.code===FLIP_KEY)flightPointer.center();
  held.add(event.code);
  if(event.code===DRIFT_KEY)showFlightMode();
  const powerStep=!event.shiftKey && ({Digit1:'engines',Digit2:'defenses',Digit3:'weapons'})[event.code];
  const power=event.code==='Backquote' ? 'equal' : (event.shiftKey?{Digit7:'defenses',Digit8:'weapons'}:{Digit5:'balanced',Digit6:'engines'})[event.code];
  if(powerStep || power){send(powerStep?{powerStep}:{power});return;}
  send(event.code === 'KeyX' ? {interact:true} : {});
});
// The look key must not stick when the window loses focus or the tab hides.
function releaseLook(){missionBeats.setLookHeld(false);battleCue.setLookHeld(false);}
window.addEventListener('blur',()=>{gateEscapeHeld=false;releaseLook();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseLook();});
window.addEventListener('keyup',event => {physical.delete(event.code);if(event.code==='Escape')gateEscapeHeld=false;if(event.code===LOOK_KEY)releaseLook();if(isShiftCode(event.code) && active && pilot && !pilot.docked)send();if (held.delete(event.code)) {if(event.code===DRIFT_KEY)showFlightMode();send();}});
document.addEventListener('focusin',event=>{if(event.target!==byId('space'))flightPointer.release();});
const releaseAllInput=()=>releaseInput({physical,clearHeld,release:()=>flightPointer.release(),send:()=>send()});
window.addEventListener('blur',releaseAllInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseAllInput();});
function localDestinations(){
  if(hyperLane)return [];
  const mission=navigationObjective(chartState);
  return localSites.filter(site=>site.kind==='port' || site.kind==='gate' ||
    (mission?.systemId===chartState?.systemId && mission?.siteId===site.id));
}
function selectNearestToSight(selectDestination) {
  const sight=byId('reticle');
  if(sight.hidden)return;
  const bounds=sight.getBoundingClientRect(), view=byId('space').getBoundingClientRect();
  const center={x:bounds.left+bounds.width/2-view.left,y:bounds.top+bounds.height/2-view.top};
  const choose=(items,project)=>nearestInView(items,project,center,view.width,view.height);
  if(selectDestination){
    const site=choose(localDestinations(),site=>renderer.projectContact(interactionPoint(site)));
    byId('targetStatus').textContent=site?'Destination · '+site.name:'No destination in view';
    if(site){waypointOverride=site.id;audio?.control('relay');}
  }else contactHud.selectShipInView(items=>choose(items,item=>renderer.projectContact(item.entity,item.group)));
  byId('space').focus();
}
function selectInSights(){
  const sight=byId('reticle');
  if(sight.hidden)return;
  const bounds=sight.getBoundingClientRect();
  contactHud.pick(renderer.pickContact,bounds.left+bounds.width/2,bounds.top+bounds.height/2);
}
function pressFlightButton(event) {
  if (event.target.id !== 'space' || flightInputBlocked() || pilot?.docked || pilot?.trainingRecoverySeconds || (jumping && !hyperLane) || !active) return;
  if(event.button===1 && flightPointer.flying){event.preventDefault();flightPointer.center();send();return;}
  if(event.button!==0 && event.button!==2)return;
  event.preventDefault();
  if(!flightPointer.flying){
    if(event.button===0){event.preventDefault();flightPointer.engage(true);}
    return;
  }
  if(event.button===0){
    flightPointer.capture();
    selectInSights();
  }
  held.add('Mouse'+event.button);
  byId('space').focus();
  send();
}
function releaseFlightButton(event){
  if(held.delete('Mouse'+event.button))send();
}
// The renderer cancels canvas pointer events, which suppresses compatibility
// mouse events. During a button chord the intermediate transitions arrive as
// pointermove, with button identifying the changed button and buttons its state.
document.addEventListener('pointerdown',pressFlightButton);
window.addEventListener('pointerup',releaseFlightButton);
window.addEventListener('pointermove',event=>{
  if(event.pointerType!=='mouse' || (event.button!==0 && event.button!==2))return;
  const mask=event.button===0?1:2;
  if(event.buttons & mask)pressFlightButton(event);
  else releaseFlightButton(event);
});
window.addEventListener('pointercancel',event=>{if(event.target.id==='space')reset();});
function steerMouse(event) {
  if (!active || !flightPointer.flying || (jumping && !hyperLane) || pilot?.docked || flightInputBlocked() || event.pointerType==='touch' ||
      document.activeElement!==byId('space') || !document.hasFocus()) return;
  // Discard mouse motion during keyboard steering so releasing a key stays neutral.
  if(held.has('KeyG') || held.has(FLIP_KEY) || ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].some(code=>held.has(code)))return;
  flightPointer.move(event);steerChanged=true;
  if (performance.now()-lastInputSent>=1000/30) send();
}
document.addEventListener('pointermove',steerMouse);
document.addEventListener('contextmenu',e => {if(active && e.target.id === 'space') e.preventDefault();});
byId('dock').onclick = () => {
  if (nearbySite?.kind==='gate') engageGate();
  else send({interact:true});
  byId('space').focus();
};
// No "Jump with wing" (owner 2026-12-05): pilots who leave the same gate on the same route within a few seconds share one beam lane anyway.
function engageGate() {
  if(!jumping && byId('routeChoice').value) {
    const action=missionGateAction({state:chartState,objective:navigationObjective(chartState),selected:byId('routeChoice').value,missionSelected:missionRouteSelected,waypointOverride});
    reset();room?.send(action.type,{destination:action.destination});
  }
}
// Jump from any range: the ship turns, flies itself to the staging slot and jumps. Steering takes the helm back.
byId('jumpFromHere').onclick=()=>{engageGate();byId('routeChart').open=false;byId('space').focus();};
byId('plotGate').onclick=()=>{
  chart.setDestination(byId('routeChoice').value);
  audio?.control('relay');
  waypointOverride='gate';byId('routeChart').open=false;byId('space').focus();
};
function cycleWaypoint(direction) {
  if(chartState?.hyper?.state==='lane')return; // nothing to choose on a lane
  const stops=[null,...localDestinations().map(site=>site.id)];
  const current=Math.max(0,stops.indexOf(waypointOverride));
  const next=stops[(current+direction+stops.length)%stops.length];
  if (next===null) {resumeObjective();return;}
  audio?.control('relay');
  waypointOverride=next;
  byId('space').focus();
}
byId('surfaceCourse').onclick=()=>{waypointOverride=localSites.find(site=>site.surface)?.id;byId('space').focus();};
byId('navCycle').onclick=()=>cycleWaypoint(1);
byId('combatTarget').onclick=()=>{contactHud.closestHostile();byId('space').focus();};
byId('sightShip').onclick=()=>selectNearestToSight(false);
byId('sightPort').onclick=()=>selectNearestToSight(true);
const requestDeparture = () => {clearHeld();diag.action('departure',()=>pilot?.docked===false);send({interact:true});byId('space').focus();};
// The button under each port page and the one after an answer press the same control.
byId('port').addEventListener('click',event=>{if(event.target.closest('[data-depart]'))byId('undock').click();});
byId('undock').onclick = () => {if(missionUi.catchDeparture(requestDeparture))return;requestDeparture();};
// Keyboard and gamepad flight need only canvas focus; pointer capture is for the mouse.
function helmLive() {
  return active && !!pilot && !pilot.docked && !jumping && !pilot.trainingRecoverySeconds && !flightInputBlocked() &&
    !document.hidden && document.hasFocus() && document.activeElement===byId('space');
}
function rearmHeld() {
  let changed=false;
  for(const code of physical)if(rearmKeys.has(code) && !held.has(code)){held.add(code);changed=true;}
  if(changed){showFlightMode();send();}
}
const paused=byId('flightPaused'),tag=byId('flightTag'),vectorReadout=byId('flightVector');
function showFlightStatus(live) {
  const airborne=active && !!pilot && !pilot.docked && !jumping && !pilot.trainingRecoverySeconds;
  const pausedNow=airborne && !live && !flightInputBlocked();
  paused.hidden=!pausedNow;
  const text=airborne?thrustLimitLabel({thrustLimit:pilot.thrustLimit,autoApproach:autoApproach && held.has('KeyG'),paused:false}):'';
  tag.hidden=!text;
  if(text && tag.textContent!==text){tag.textContent=text;tag.dataset.tag=text;}
  const slip=airborne?slipAngle(pilot):null;
  const stop=airborne?stopReadout(pilot.speed,pilot.ratedAcceleration):null;
  vectorReadout.hidden=slip===null;
  if(slip!==null){
    const label=(stop?'Stop '+Math.round(stop.distance)+' m · slip ':'Slip ')+Math.round(slip)+'°';
    if(vectorReadout.textContent!==label)vectorReadout.textContent=label;
  }
  showFlightMode();
}
setInterval(() => {
  let padChanged=false;
  const live=helmLive();
  if(live && !helmWasLive)rearmHeld();
  helmWasLive=live;
  showFlightStatus(live);
  collisionWarning(chartState?.hyper?.follow?null:chartState,pilot,performance.now()/1000); // collision-warning.mjs: paces itself to 10 Hz
  if (live) {
    try {padChanged=controller.poll(navigator.getGamepads?.());} catch {padChanged=controller.poll([]);}
  } else controller.clear();
  const changing=padChanged || steerChanged || held.has('KeyG') || held.has(FLIP_KEY);
  if (performance.now()-lastInputSent >= (changing ? 1000/30 : 90)) send();
}, 1000/30);

function directionTo(p, target) {
  const x=target.x-p.x, y=target.y-p.y, z=target.z-p.z;
  const yaw = Math.atan2(x,z)-p.yaw;
  return {yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),pitch:Math.atan2(y,Math.hypot(x,z))-p.pitch,distance:Math.hypot(x,y,z)};
}
// Diagnostic watchdog (diag-watchdog.js): frame/state stalls and errors go to the host's logs/diag file, never into gameplay.
const diag=installDiagWatchdog(createDiagWatchdog({
  hidden:()=>document.hidden,
  send:records=>{if(room)room.send('clientDiag',records);},
  context:()=>{
    const targetId=contactHud.selectedContact()||null;
    let weapon;try{const fit=pilot&&describePilotFit(pilot);weapon=fit?.primary?.id??fit?.primary?.kind??fit?.primary?.name;}catch{}
    return {tick:chartState?.tick??chartState?.serverTick,systemId:chartState?.systemId,primaryHeld:!!primaryDown,secondaryHeld:!!triggerDown,weapon,
      targetId,targetKind:targetId?(renderer?.describeObject?.(targetId)??'other'):null};
  },
  sceneProbe:()=>renderer?.diagProbe?.()??{},
  work:createFrameWork().work,
  panel:()=>{
    const modal=document.querySelector('dialog:modal');
    if(modal)return 'dialog:'+(modal.id||modal.className||'?');
    const port=document.getElementById('port');
    return port&&!port.hidden?'port:'+(document.querySelector('#portServices [aria-pressed="true"]')?.dataset.service??'?'):'flight';
  }
}));
setRedrawSink((screen,detail)=>diag.noteRedraw(screen,detail));// screens report their rebuilds; diag-watchdog.js records churn
let blindPending=null;
function draw(state) {
  replayUi.update(state);
  if(chartState?.testMode!==state.testMode || chartState?.fullMomentum!==state.fullMomentum || chartState?.aimAssist!==state.aimAssist || chartState?.canManageSettings!==state.canManageSettings){chartState=state;showFlightAssist();}
  globalThis.b5LastState=state;globalThis.b5Send=(type,message)=>room?.send(type,message); // read-only hook for tools/validation live checks
  chartState=state;byId('openAtlas').hidden=false;
  const signature=state.systemId+'|'+state.routes.map(r=>r.destination).join('|');
  if(signature!==routeSignature){
    const routes=byId('routeChoice'),previous=routes.value;
    routes.replaceChildren();
    for(const route of state.routes)routes.add(new Option(route.name+(route.hops>1?' · '+route.hops+' hops':''),route.destination));
    if(systemId===state.systemId && state.routes.some(r=>r.destination===previous))routes.value=previous;
    routeSignature=signature;
  }
  if(systemId!==state.systemId) {
    if(systemId!==undefined&&systemId!==null)missionBeats.reset();
    battleCue.reset();
    clearHeld();renderer.resetMotion();
    systemId=state.systemId;waypointOverride=null;contactHud.update();
    chart.arrived(state);
    byId('routeChart').open=false;
  }
  const sector=document.querySelector('.sector');
  if(rescueCourse && !state.jump){
    const {systemId:source,shipId,eventId}=rescueCourse;
    const local=source===systemId;
    const ours=local?waypointOverride===shipId:chart.isDestination(source,shipId) && byId('routeChoice').value===source;
    const live=local?state.traffic.some(s=>s.id===shipId && s.frontierEventId===eventId && !s.destroyed && !s.withdrawal):
      state.nearbyDistress?.some(call=>call.id===eventId && call.systemId===source);
    if(!ours || !live){
      if(chart.isDestination(source,shipId))chart.clear();
      if(ours && (local || waypointOverride==='gate')){waypointOverride=null;byId('targetStatus').textContent='Distress intercept ended · signal lost';}
      rescueCourse=undefined;
    }
  }
  const sectorName=(state.systemName || systemNames[systemId] || 'Epsilon').toUpperCase()+' SYSTEM  /  '+(state.missionSystem?.shownYear || state.missionSystem?.year || 2258);
  if(sector.textContent!==sectorName)sector.textContent=sectorName;
  localSites=state.sites;
  const own=state.pilots.find(p=>p.id===room.sessionId);
  let trackedHailShip;
  if(hailContact){
    const current='hail:'+hailContact.key===waypointOverride;
    if(current && own && !state.jump && !own.docked)trackedHailShip=hailWaypoint(state,hailContact);
    if(!trackedHailShip){
      if(current){
        waypointOverride=null;
        setText(byId('hailWaypointNotice'),'Lost contact with '+hailContact.name+'.');
        hailNoticeUntil=performance.now()+6000;
      }
      hailContact=undefined;
    }
  }
  const escort=state.distress?.escort;
  if(escort?.waypoint && 'escort:'+state.distress.id===waypointOverride){
    localSites=[...localSites,{id:waypointOverride,kind:'escort-rendezvous',name:escort.destinationName,radius:100,...escort.waypoint}];
  }
  const operation=operationSite(state.missionSystem?.active,systemId);
  if(operation)localSites=[...localSites,operation];
  if(state.mining?.waypoint)localSites=[...localSites,state.mining.waypoint];
  if(state.mining?.contact)localSites=[...localSites,state.mining.contact];
  if(state.mining?.prospect)localSites=[...localSites,state.mining.prospect];
  if(waypointOverride){
    const plottedShip=state.traffic.find(ship=>ship.id===waypointOverride && ship.frontierEventId);
    if(plottedShip)localSites=[...localSites,{...plottedShip,group:'traffic',radius:100}];
  }
  // In an ambush the stored hyperspace transit record stays but the pilot flies a normal combat world.
  // On a lane the ship is flown like in normal space (hyper.flown), as in an ambush, so it is not in computer-controlled transit.
  jumping=!!state.jump && !state.hyper?.combat?.active && !state.hyper?.flown;
  // A fight or a site is a normal flight world (owner 2026-12-05): the lane-only keys and destinations are for the open lane.
  hyperLane=!!state.hyper && state.hyper.state==='lane' && !state.hyper.dropping && !state.hyper.combat?.active;
  if(byId('navCycle').hidden!==hyperLane)byId('navCycle').hidden=hyperLane;
  // b5HyperOverride is a validation hook (tools/validation/hyperspace-look-edge.mjs): fields merged over the server's view.
  {
    // The route strip gives way while a Shadow vessel goes over (hyperspace-company.mjs stepFlyover): that is where the pilot looks.
    document.body.classList.toggle('lane-flyover',!!state.hyper && !!state.traffic?.some(ship=>String(ship.id).startsWith('lane-flyover-') && ship.kind!=='raider'));
    hyperOverlay.update(globalThis.b5HyperOverride && state.hyper ? {...state.hyper,...globalThis.b5HyperOverride} : state.hyper,
      {shield:own?.maxShield?100*own.shield/own.maxShield:undefined,battleIntel:state.battleIntel,message:laneMessage(state)});
  }
  pilot = own;
  if(!pilot || pilot.docked || pilot.trainingRecoverySeconds || jumping){byId('targetViewLabel').hidden=true;byId('forwardEdgeMarker').hidden=true;}
  showBalance(pilot?.account?.credits);
  updateRecoveryReceipt(pilot);
  if((jumping && !hyperLane) || pilot?.trainingRecoverySeconds) clearHeld();
  renderer.update(state,room.sessionId);
  const wasPlayingBeat=missionBeats.live(),wasQuiet=!!missionBeats.view().quiet;
  missionBeats.update(state.missionBeats,normalBeatFlight());
  sceneShake.update(state.missionSystem,{docked:!!pilot?.docked,flying:normalBeatFlight(),systemId:state.systemId});
  // The mouse stick stays where it was left, and its marker fades with the panels: without this a ship tumbles through the whole quiet view.
  if(!wasQuiet&&missionBeats.view().quiet){flightPointer.center();send();}
  const {cue,followed}=battleMark(state,systemId,pilot);
  battleCue.update(cue,normalBeatFlight()&&!state.hyper?pilot:null,followed);
  // Another waypoint replaces the battle being followed.
  if(cue?.tracked&&waypointOverride&&waypointOverride!==battleWaypoint)room?.send('cancelCourse');
  battleWaypoint=waypointOverride;
  if(!wasPlayingBeat&&missionBeats.live()&&pilot?.training?.technique)room?.send('pilotTechnique','cancel');
  const nuclear=nuclearLaunchAlert(state,performance.now()/1000,!!pilot&&!pilot.docked&&!pilot.jump&&!pilot.trainingRecoverySeconds);
  const nuclearOutput=byId('nuclearLaunchWarning');
  nuclearOutput.hidden=!nuclear.alert;
  if(nuclear.alert){const detail=nuclearLaunchText(nuclear.alert);if(nuclearOutput.lastElementChild.textContent!==detail)nuclearOutput.lastElementChild.textContent=detail;}
  if(nuclear.cue)audio?.control('nuclearLaunch');
  const minerals=pilot && !pilot.docked ? renderer.mineralContacts() : [];
  const selectedMineral=contactHud.selectedMineral();
  const pieces=minerals.filter(item=>item.group==='chunks');
  if(waypointOverride && !minerals.some(item=>item.entity.id===waypointOverride)){
    const parent=selectedMineral?.id===waypointOverride ? selectedMineral.rockId??waypointOverride : waypointOverride;
    const sameRock=pieces.filter(item=>item.entity.rockId===parent);
    const distance=p=>Math.hypot(p.x-pilot.x,p.y-pilot.y,p.z-pilot.z);
    if(sameRock.length)waypointOverride=sameRock.sort((a,b)=>distance(a.entity)-distance(b.entity))[0].entity.id;
  }
  for(const {entity,group} of minerals){
    if(group!=='chunks' && entity.id!==selectedMineral?.id && entity.id!==waypointOverride)continue;
    if(!localSites.some(site=>site.id===entity.id))localSites=[...localSites,{...entity,
      kind:group==='chunks'?'ore-chunk':'asteroid',radius:group==='chunks'?8:entity.radius+65}];
  }
  audio?.update(state,room.sessionId,byId('port').dataset.view || 'news',missionBeats.view());
  flightPointer.airborne(Boolean(pilot && !pilot.docked && !pilot.trainingRecoverySeconds));
  if (!pilot) {contactHud.update();traitCues.update();return;}
  traitCues.update(pilot);
  desk.observe(pilot);
  missionUi.update(state,pilot);
  exchangeDesk.update(state,pilot);
  tradeRequestPopup.update(state.tradeRequest,pilot,id=>portById.get(id)?.name??id);
  pilotInformation.update(state,pilot);
  if(pilot?.training?.technique?.slot==='dogfightAssist')dogfightRequestUntil=0;
  pilotTrainingHud.update(pilot);
  wingGiftDesk(state.wingGifts);
  const mission = state.objective;
  const focus=navigationObjective(state);
  // Wing guidance updates independently of the pilot's own plotted waypoint.
  const nextLeg=JSON.stringify([focus?.systemId,focus?.jumpTo,signature]);
  const localWaypoint=trackedHailShip ?? localSites.find(site=>site.id===waypointOverride);
  const plottedPrize=findNavigationContact(state,waypointOverride,openPrize);
  const scanTarget=scanWaypoint && scanWaypoint.id===waypointOverride && findNavigationContact(state,scanWaypoint.targetId,
    target=>target.hatchBearings?.length===1 && target.boardingState!=='boarding' && openPrize(target))?.entity;
  const secondScan=scanTarget && {
    id:scanWaypoint.id, name:'Second hatch scan position', radius:15,
    x:scanTarget.x+scanWaypoint.offset[0], y:scanTarget.y+scanWaypoint.offset[1], z:scanTarget.z+scanWaypoint.offset[2],
  };
  const waypointFinished=waypointOverride && ((!localWaypoint && !plottedPrize && !secondScan) || (pilot.docked && pilot.portId===waypointOverride));
  if (waypointFinished) waypointOverride=null;
  const legChanged=nextLeg!==legKey;
  if(legChanged) {
    // On a gate-hop escort leg the objective is in this system, and the jump goes on to where the ward is bound (focus.jumpTo).
    objectiveHop=focus && itinerary(systemId,(focus.systemId===systemId && focus.jumpTo) || focus.systemId,state.routes)[1];
    legKey=nextLeg;
  }
  if((legChanged || waypointFinished) && objectiveHop && !waypointOverride){byId('routeChoice').value=objectiveHop;missionRouteSelected=true;}
  chart.refresh(state);
  const prizeWaypoint=plottedPrize && {...plottedPrize.entity,group:plottedPrize.group,radius:plottedPrize.entity.disabled?BOARDING_RADIUS:210};
  const plottedTarget=waypointOverride && (secondScan || prizeWaypoint || localWaypoint);
  const marks=flightMarks({state,systemId,pilot,sites:localSites,focus,hop:objectiveHop,plotted:plottedTarget,
    lane:hyperLane&&(globalThis.b5HyperOverride && state.hyper ? {...state,hyper:{...state.hyper,...globalThis.b5HyperOverride}} : state)});
  const {missionTarget,toBattle,chosen:radioDestination}=marks;
  destination=marks.destination;holdingPlace=marks.reached;
  if(destination?.kind==='gate' && rescueCourse && rescueCourse.systemId!==systemId)
    destination={...destination,name:'Gate to '+systemNames[rescueCourse.systemId]+' · Mayday from '+rescueCourse.name};
  contactHud.update(state,pilot,toBattle?null:destination,missionTarget,minerals,marks.gateMark);
  // Customs scan: the ring around the scanner at its real trigger range, and a warning tone on entering 1.5 times that range.
  const scan=pilot && !pilot.docked ? state.missionSystem?.active?.detection : undefined;
  // While there is cover to hide in, its outline is the one thing to steer by, so the ring stays off.
  renderer.setScanRing(scan && scan.systemId===systemId && !scan.cover ? {entityId:scan.entityId,range:scan.range,scanning:scan.inside && scan.progress>0} : null);
  renderer.setCover(scan && scan.systemId===systemId ? scan.cover : null);
  if(scanWarning(scan))audio?.control('scanWarning');
  const nav = destination && directionTo(pilot,destination);
  byId('faceHint').hidden=!nav || !!chartState?.fullMomentum;
  setText(byId('approachHint'),chartState?.fullMomentum?'Manual approach · counterthrust to align':flightAssist?'+ W to approach':'hold to face');
  const contactable=site=>site.kind==='gate' || site.kind==='port';
  const rangedSites=state.sites.filter(site=>withinSiteRange(pilot,site));
  byId('bearing').classList.toggle('in-range',rangedSites.some(site=>site.id===destination?.id));
  nearbySite=nearbyInteractionSite(rangedSites,destination,contactable,!!byId('routeChoice').value);
  setText(byId('speed'),Math.round(pilot.speed)+' m/s');
  setText(byId('speedLimit'),speedLimitText(pilot));{const limp=limpCause(pilot);byId('speedLimit').classList.toggle('limping',!!limp);byId('speedLimit').title=limp==='drive'?'Half speed: the drive was damaged by an emergency exit from hyperspace. Repair it in port.':limp==='hull'?'Half speed: hull under a quarter. Repair it in port.':'';}
  const readings=allocationShares(pilot.allocation);
  const capacitorMax=pilotCapacitorMax(pilot);
  readings.capacitor=percent(pilot.capacitor,capacitorMax);
  readings.shield=percent(pilot.shield,pilot.maxShield);
  readings.armor=percent(pilot.armor,pilot.maxArmor);
  readings.hull=percent(pilot.hull,pilot.maxHull);
  for(const {key,fill,value,mark} of chaseGauges){
    const level=readings[key] ?? null;
    setText(value,readout(level));
    fill.style.width=(level ?? 0)+'%';
    if(mark){mark.hidden=false;mark.style.left=percent(pilot.overdriveFloor ?? 15,capacitorMax)+'%';}
  }
  powerSurge.update(pilot);
  const overdriveTag=byId('overdriveTag');
  overdriveTag.hidden=pilot.overdrive!==true;
  if(overdriveWas!==(pilot.overdrive===true)){
    overdriveWas=pilot.overdrive===true;
    audio?.control(overdriveWas?'switch':'relay'); // existing cues: a hard switch as it engages, the relay chirp as it ends
  }
  const activeFit=describePilotFit(pilot);
  const secondary=activeSecondaryWeapons(pilot,activeFit);
  const ammo=byId('ammo');
  dryFireTick(triggerDown);
  const dryFireLine=byId('dryFire');
  if(dryFireLine.hidden===false && performance.now()>dryFireUntil)dryFireLine.hidden=true;
  // A mission can have the ship answer to another name (node field `disguise`).
  const disguise=state.missionSystem?.active?.disguise,hullLabel=byId('hullLabel');
  setText(hullLabel,(disguise || pilot.hullId || 'meridian').toUpperCase());
  hullLabel.classList.toggle('disguised',!!disguise);
  const states=secondary.map(w=>({w,state:w.mountId===activeFit.secondary?.mountId?pilot:pilot.weaponControls?.[w.mountId] ?? {}}));
  const charge=states.filter(({w})=>w.chargeSeconds);
  const seekers=states.filter(({w})=>w.primitive==='guided_projectile');
  const instructions=[];
  if(seekers.length){
    const lock=Math.max(...seekers.map(({state})=>state.lockProgress ?? 0));
    instructions.push(lock?Math.round(lock*100)+'% lock':'Hold K to lock');
  }
  if(charge.length)instructions.push('Hold to charge');
  // Weapons & wing panel and the two reticle labels: fixed rows, rebuilt only when a row's content changes (weapons-hud.mjs).
  const weaponsView=weaponsHudModel(pilot,activeFit,{hint:instructions.join(' / ')});
  renderRow(ammo,weaponsView.secondary);
  setText(byId('cycleIndex'),weaponsView.cycle.index);setText(byId('cycleNext'),weaponsView.cycle.next?'→ '+weaponsView.cycle.next:'');
  byId('secondaryCycle').title=weaponsView.cycle.title;byId('secondaryCycle').hidden=!weaponsView.cycle.next;
  setText(byId('seekerState'),weaponsView.hint);
  renderRow(byId('wpPrimary'),weaponsView.primary);
  renderRow(byId('wpAuto'),weaponsView.auto);
  renderRow(byId('labelPrimary'),weaponsView.labels.primary);
  renderRow(byId('labelSecondary'),weaponsView.labels.secondary);
  const coilCharge=byId('coilCharge');
  const winding=charge.filter(({state})=>state.chargeProgress>0 || state.chargeTripped);
  coilCharge.hidden=!winding.length;
  if(winding.length)coilCharge.textContent=winding.map(({w,state})=>
    (charge.length>1?w.mountId+' · ':'')+(state.chargeTripped?'Coil discharged · release trigger':state.chargeProgress>=1?'Release to fire':Math.floor(100*state.chargeProgress)+'% charge')
  ).join(' / ');
  const hired=pilot.account?.hires?.length;
  setText(byId('wing'),hired?hired+' hired · '+(pilot.hireHold?'Hold':'Engage'):state.pilots.length+' '+(state.pilots.length === 1 ? 'pilot':'pilots'));
  byId('wingLocations').textContent=(state.party || []).filter(member=>member.id!==pilot.id)
    .map(member=>member.name+' · '+(systemNames[member.systemId] || (member.systemId===systemId?state.systemName:'Location withheld'))).join(' / ');
  const yawDegrees=(nav?.yaw ?? 0)*180/Math.PI, pitchDegrees=(nav?.pitch ?? 0)*180/Math.PI;
  const turnHint=Math.abs(yawDegrees)>=Math.abs(pitchDegrees)
    ? Math.round(Math.abs(yawDegrees))+'° '+(yawDegrees>0?'right':'left')
    : Math.round(Math.abs(pitchDegrees))+'° '+(pitchDegrees>0?'up':'down');
  const rangeHint=destination?.kind==='gate'?' entrance · request a jump from any range':
    destination?.kind==='port'?' · '+(destination.surface?'land':'dock')+' within '+interactionRadius(destination)+' m':
    destination?.hailRange?' · hail within '+destination.hailRange+' m':'';
  setText(byId('bearing'),nav ? Math.round(nav.distance)+' m  ·  '+(Math.hypot(yawDegrees,pitchDegrees)<3 ? 'Ahead' : turnHint)+'  ·  '+destination.name+rangeHint : holdingPlace?'At the marker':'Free flight  ·  no marker');
  byId('hailWaypointNotice').hidden=performance.now()>=hailNoticeUntil;
  const braking=byId('brakingAdvice');
  braking.hidden=pilot.docked || !!state.hyper?.follow || !nav || !(pilot.ratedAcceleration>0) || pilot.speed<20;
  if (!braking.hidden) {
    const distance=Math.ceil(pilot.speed**2/(2*pilot.ratedAcceleration));
    const approaching=(destination.x-pilot.x)*pilot.vx+(destination.y-pilot.y)*pilot.vy+(destination.z-pilot.z)*pilot.vz>0;
    const brakeNow=approaching && nav.distance<=distance+Math.min(40,(destination.radius || 0)/2);
    braking.classList.toggle('brake-now',brakeNow);
    setText(braking,(brakeNow?'Brake now · B':'Hold B to brake')+' · '+distance+' m to stop');
  }
  byId('dock').hidden = nearbySite?.kind!=='port' || state.dockingClosed;
  byId('dock').textContent = nearbySite?.kind==='port' ?
    (pilot.speed>contactSpeedLimit?'Brake to 50 m/s or less for '+nearbySite.name:'Request docking at '+nearbySite.name+' · X') : '';
  const localFlight=!pilot.docked && !jumping && !state.hyper;
  const altitude=localFlight?planetAltitude(pilot,solidBodies(state,pilot.id)):Infinity;
  const systemRange=Math.hypot(pilot.x,pilot.y,pilot.z);
  const limitAdvice=byId('systemLimitAdvice');
  limitAdvice.hidden=!localFlight || systemRange<SYSTEM_RADIUS-1500;
  if (!limitAdvice.hidden) {
    limitAdvice.textContent=(systemRange>=SYSTEM_RADIUS-1 ? 'Flight limit reached' : 'Approaching flight limit')+
      ' · '+(systemRange/1000).toFixed(1)+' / '+(SYSTEM_RADIUS/1000)+' km. Turn toward the system center.';
  }
  const closeToPlanet=altitude<650;
  const inDebris=localFlight?debrisFieldLine(state,pilot):null;
  byId('debrisWarning').hidden=!inDebris;
  if(inDebris)setText(byId('debrisWarning'),inDebris);
  const surfacePort=localSites.find(s=>s.surface);
  byId('orbitAdvice').hidden=!closeToPlanet;
  if(closeToPlanet)setText(byId('orbitAdvice'),(pilot.orbitHold?'Orbit protection active':'Planet approach')+' · '+Math.round(altitude)+' m altitude. Turn away and thrust to climb. '+(surfacePort?'Landing site: '+surfacePort.name+'.':'No charted surface port in this system.'));
  byId('surfaceCourse').hidden=!closeToPlanet || !surfacePort || destination?.id===surfacePort?.id;
  if(nearbySite?.surface)setText(byId('dock'),pilot.speed>contactSpeedLimit?'Brake to 50 m/s or less to land · B':'Land at '+nearbySite.name+' · X');
  const jumpHint={
    hyperspace:state.hyper?.text || 'On the beacon lane.',
    charging:'Staged · pylons charging.',
    crossing:'Jump point open · accelerating into the vortex.',
    arriving:'Emerging from the gate · controls return shortly.',
  };
  const stageText=routeStatusText(state.course,pilot,jumping);
  setText(byId('transitNotice'),jumping ? jumpHint[state.jump.phase] : stageText || (nearbySite?.kind==='gate' ? state.jumpMessage : ''));
  // A friend has jumped from this gate: the button and its key take this ship after them.
  const friend=!jumping && !state.hyper && !pilot.gateStage && !pilot.docked && friendToFollow(state.roster),followButton=byId('followFriend');
  followButton.hidden=!friend;
  if(friend)setText(followButton.firstElementChild,'Follow '+friend.name+' to '+(friend.destinationName ?? 'hyperspace'));
  // Route strip: "Next: Tau Ceti · 4 jumps to Narn", with the cancel control.
  const strip=pilot.interceptStage?'Battle intercept · Steer to take the helm':state.battleCue?.tracked?'Battle marked · You have the helm':routeStripText(state.course);
  byId('routeStrip').hidden=!strip;
  setText(byId('routeStripText'),strip);
  setText(byId('routeStripStatus'),strip && !(state.course?.auto===false && !pilot.gateStage)?stageText:'');
  // The gate names where it leads for this pilot.
  const stageName=pilot.gateStage && (state.routes.find(r=>r.destination===pilot.gateStage.destination)?.name || systemNames[pilot.gateStage.destination]);
  renderer.setGateRoute({
    text:holdingPlace||!byId('combatWarning').hidden&&destination?.kind!=='gate'?'':gateLabelText({course:state.course,selectedName:byId('routeChoice').selectedOptions[0]?.text.replace(/ · \d+ hops?$/,''),
      stage:pilot.gateStage && {...pilot.gateStage,destinationName:stageName}}),
  });
  if(nearbySite?.kind==='gate') {
    // X is docking only: the gate button is a plain button, with Shift+X as its key.
    byId('dock').hidden=false;byId('dock').disabled=jumping || !byId('routeChoice').value;
    byId('dock').textContent=jumping?'Computer control':
      !byId('routeChoice').value?'No gate route available':pilot.gateStage?'Autopilot flying to the gate':
      'Jump to '+(byId('routeChoice').selectedOptions[0]?.text || '')+' · Shift+X';
  } else byId('dock').disabled=nearbySite?.kind==='port' && pilot.speed>contactSpeedLimit;
  contactHud.siteInteraction(siteOwnsInteraction(nearbySite,!byId('dock').hidden&&!byId('dock').disabled));
  if (pilot.docked && byId('port').hidden) {reset();stopMeasurement();}
  byId('port').hidden = !pilot.docked;
  byId('port').toggleAttribute('data-empty',!!state.emptyPort);
  byId('hud').hidden = !!pilot.docked;
  if (pilot.docked) {
    const port=openPort(state.portDirectory?.find(p=>p.id===pilot.portId) || portById.get(pilot.portId ?? 'station') || {id:'unlisted',name:'Local port',berth:'Arrivals',kind:'station',services:{}},state.groundLook);
    const debrief=port.id==='station' && mission.stage==='complete';
    byId('port').classList.toggle('surface',port.kind==='planet');
    byId('port').dataset.system=systemId;
    const art=state.arrivalArt || arrivalArt['./arrivals/'+systemId+'.jpg'];
    if(art) byId('port').style.setProperty('--arrival-art','url("'+art+'")');
    else byId('port').style.removeProperty('--arrival-art');
    byId('port').setAttribute('aria-label',port.name+' arrivals');
    setText(byId('berthName'),port.name+' / '+port.berth);
    setText(byId('portTitle'),debrief ? (mission.choice === 'rescue' ? 'Two lives ashore' : 'Signal recovered') : port.berth);
    byId('portReport').textContent = !debrief ? (arrivalReportOf(port,state.groundLook) || state.systemProfile?.brief || 'Local traffic control has cleared your berth.') : mission.choice === 'rescue' ?
      'As Medlab wheels her mate inside, Inez asks for a handset. “Tell New Harbor it was the Mercy Bell I heard at Relay Nine. Somebody changed her orders.” A station tender is marking the wreck.' :
      'The survey desk plays back one line twice. “Mercy Bell, change course at Relay Nine.” Dispatch is checking who issued that order. Flight Control has sent the rescue cutter to the Tau Ceti pod.';
    const craft=state.traffic?.[0];
    setText(byId('portTraffic'),debrief && craft ? craft.name+' · '+craft.status : '');
    if(pilot.account) desk.update(port,pilot,mission,{...state,marketIntel:chart.marketIntel()});
  } else desk.close();
  acquisitionFeed.update(pilot,!!state.campaignReplay?.active || bondedStorage.isOpen() || (pilot.docked && byId('port').dataset.view==='outfitter'),desk.openingItemId);
  lawHud.update(state,pilot,contactHud.selectedEntity());
  boardingLoot.update(state,pilot);
  bondedStorage.update(state,pilot);
  patronUi(state,pilot);
  miningHud(state,pilot,contactHud.selectedMineral());
  disableWarning(pilot);
  deathReport(pilot,state.deathReport);
  const navigate=byId('resumeObjective');
  navigate.hidden=!missionTarget || jumping || pilot.docked;
  if(missionTarget)setText(navigate,'Navigate to '+missionTarget.objectiveLabel);
  byId('assignment').dataset.tracking=String(!!focus);
  setText(byId('opsLabel'),focus?'OPERATIONS · TRACKED MISSION':'OPERATIONS CHANNEL');
  setText(byId('objective'),focus?.title??'');
  const routeName=state.routes.find(r=>r.destination===objectiveHop)?.name;
  const targetSystem=systemNames[focus?.systemId] || (focus?.systemId===systemId && state.systemName) || allSystemNames[focus?.systemId] || focus?.systemId?.replaceAll('_',' ');
  setText(byId('dispatch'),focus?[targetSystem && targetSystem+' system',focus.step,routeName?'Next jump: '+routeName:''].filter(Boolean).join(' · '):'');
  missionUi.update(state,pilot);
  operations.update(state,pilot,radioDestination,focus,{choice:missionUi.flightHail(),beat:missionBeats.view(),trade:exchangeDesk.flightHail()});
  commsLogUi.update(state,battleCue.active());
  flightShortcuts.updateDirect();
}
function showLinkLoss(lost) {
  byId('linkStatus').hidden=!lost;
  for(const id of ['hud','port'])byId(id).inert=lost;
  for(const id of ['openAtlas','openStory','openCommsLog','switchPilot'])byId(id).disabled=lost;
  if(lost){battleCue.reset();updateRecoveryReceipt(null);exchangeDesk.close();tradeRequestPopup.close();bondedStorage.reset();operations.reset();pilotInformation.close();dogfightRequestUntil=0;pilotTrainingHud.close();}
  if(lost)for(const id of ['atlas','campaignJournal','commsLog','settings']) {
    const dialog=byId(id);
    if(dialog.open)dialog.close();
  }
}

function lobby(message,isError,refreshRoster=false) {
  // CLI-6: stop input first. send() returns on !active, and the many resets below may throw before the end of lobby().
  active=false;
  nuclearLaunchAlert=createNuclearLaunchAlert();byId('nuclearLaunchWarning').hidden=true;
  showBalance(null);
  updateRecoveryReceipt(null);
  acquisitionFeed.reset();
  desk.resetReceipt();
  bondedStorage.reset();
  flightShortcuts.reset();
  operations.reset();commsLogUi.reset();
  showLinkLoss(false);
  byId('switchPilot').hidden=true;
  byId('switchPilot').onclick=null;
  wingGiftDesk();
  pilotInformation.close();
  dogfightRequestUntil=0;pilotTrainingHud.close();
  exchangeDesk.close();tradeRequestPopup.close();
  missionUi.reset();
  replayUi.reset();
  missionBeats.reset();sceneShake.reset();battleCue.reset();active=false;flightPointer.airborne(false); clearHeld(); room=pilot=destination=undefined; seq=0;
  waypointOverride=systemId=null;jumping=false;desk.close();
  chart.clear();chart.resetIntel();chartState=null;showFlightAssist();byId('openAtlas').hidden=true;if(byId('atlas').open)byId('atlas').close();
  legKey=objectiveHop=rescueCourse=hailContact=undefined;hailNoticeUntil=0;
  missionRouteSelected=false;
  contactHud.update();
  audio?.dispose();audio=undefined;
  renderer?.update({pilots:[],shots:[],sites:[],targets:[],objective:{}},null);
  byId('brief').hidden=false; byId('hud').hidden=true; byId('port').hidden=true;
  pilotEntry.returned(refreshRoster);
  showStatus(message,isError);
  void pageVersion.renew();
}
byId('launch').addEventListener('submit',async event => {
  event.preventDefault(); if (!renderer || launch.disabled) return;
  const invite = inviteField.value.trim();
  if (inviteField.required && !invite) {
    inviteField.setCustomValidity('Open the invite link from the host, or paste the session invite.');
    inviteField.reportValidity(); return;
  }
  try {
    if(await pageVersion.renew())return;// the server was updated while this page was open
    const options = await pilotEntry.joinOptions(() => {
      audio=createFlightAudio();applyMute();void audio.resume();
    });
    if (!options) return;
    showStatus('Requesting departure clearance…',false);
    const client = new Client(location.origin+'/game');
    const hostKey=new URLSearchParams(location.hash.slice(1)).get('hostKey');
    const joined = await client.joinOrCreate(options.worldId && options.worldId!=='main'?'epsilon-'+options.worldId:'epsilon',hostKey?{...options,hostKey}:options);
    room=joined;active=true;homeMenu?.stop();
    bondedStorage.reset();
    operations.setIdentity({worldId:options.worldId||'main',pilotId:options.pilotId});missionBeats.setIdentity({worldId:options.worldId||'main',pilotId:options.pilotId});
    commsLogUi.setIdentity({worldId:options.worldId||'main',pilotId:options.pilotId});
    const switchPilot=byId('switchPilot');
    let switching=false,archive,joiningReplay=false,clearOriginCache=()=>{};
    switchPilot.hidden=!options.pilotId;
    switchPilot.disabled=false;
    switchPilot.onclick=async ()=>{
      if(room!==joined || switching)return;
      switching=true;switchPilot.disabled=true;
      clearHeld();byId('settings').close();
      try {await joined.leave();}
      catch {if(room===joined){switching=false;switchPilot.disabled=false;}}
    };
    pilotEntry.joined(options);
    byId('brief').hidden=true;byId('hud').hidden=false;byId('space').focus();
    function clearRoomView(replay){
      clearHeld();flightPointer.airborne(false);flightPointer.release();renderer.resetMotion();
      for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
      missionUi.reset();desk.close();desk.resetReceipt();acquisitionFeed.reset();bondedStorage.reset();operations.reset();commsLogUi.reset();
      const identity={worldId:replay?'replay-'+(options.worldId||'main'):options.worldId||'main',pilotId:options.pilotId};
      operations.setIdentity(identity);missionBeats.setIdentity(identity);missionBeats.reset();commsLogUi.setIdentity(identity);
      battleCue.reset();
      chart.clear();chart.resetIntel();chartState=null;systemId=null;routeSignature=undefined;waypointOverride=null;rescueCourse=hailContact=undefined;hailNoticeUntil=0;
      pilot=undefined;audio?.update(null,null);showLinkLoss(false);
    }
    function bindRoom(connection,isArchive=false){
      let waitingForSnapshot=false,lastRoster=[];const kept=new Map();
      if(!isArchive)clearOriginCache=()=>{lastRoster=[];};
      connection.onMessage('comms',message=>{if(active&&room===connection)operations.receive(message);});
      connection.onMessage('pilotTrainingAllocationResult',message=>{
        if(active&&room===connection)pilotInformation.trainingResult(message);
      });
      connection.onMessage('bondedTrade',message=>{if(active&&room===connection)bondedStorage.receiveTrade(message);});
      connection.onMessage('bondedStorage',message=>{diag.answered('bondedStorage');if(active&&room===connection)bondedStorage.receive(message);});
      connection.onMessage('state',state=>{
      if(room!==connection || (!active && !waitingForSnapshot))return;
      // The server sends the large parts that seldom change on change only; keep the last one of each.
      if(state.missionSystem){withKept(state.missionSystem,missionParts,kept);markStable(state.missionSystem.offers??=[]);}
      withKept(state,stateParts,kept);
      const mine=state.pilots?.find(p=>p.id===room.sessionId)?.account;if(mine)withKept(mine,accountParts,kept);
      // The friendly-pilot roster comes on change and about once a second; keep the last one between messages.
      if(state.roster)lastRoster=state.roster;else state.roster=lastRoster;
      // A blind exit (Shift+X, or drifting past the edge) leaves the lane in one snapshot: the whole client view stays on the last lane state
      // while the scene plays the blue vortex and the ship is drawn in, then the waiting snapshot is applied (owner 2026-12-05).
      if(blindPending){blindPending.state=state;diag.state();return;}// held on purpose, so not a state gap
      {
        const was=chartState?.hyper,own=state.pilots?.find(p=>p.id===room.sessionId);
        if(leftLaneBlind(was,state,own)){
          blindPending={state};
          if(renderer.startBlindExit(()=>{const next=blindPending.state;blindPending=null;if(room===connection){try{draw(next);}catch(error){diag.error(error,'state-handler');}send();}})){diag.state();return;}
          blindPending=null;
        }
      }
      // A throw here would stop the scene applying states with no trace (owner beam freeze 2026-11-28): log it, then rethrow.
      try{flightSample.update(performance.now());draw(state);updateSavingIndicator(state);}catch(error){diag.error(error,'state-handler');throw error;}
      diag.state();diag.reportHang();
      if(waitingForSnapshot) {
        waitingForSnapshot=false;active=true;showLinkLoss(false);diag.linkUp();
        if(!pilot?.docked)byId('space').focus();
        send();
      }
      });
      connection.onDrop?.(()=>{
      if(isArchive){if(room===connection)joined.send('campaignReplay',{action:'cancel',reason:'connectionLost'});return;}
      if(room!==connection&&(!archive||room!==archive))return;
      joiningReplay=false;
      if(room!==connection){if(archive)void archive.leave();lobby('The campaign connection was lost.',true,true);return;}
      desk.resetReceipt();
      diag.linkDown();
      waitingForSnapshot=false;active=false;flightPointer.airborne(false);clearHeld();renderer.resetMotion();audio?.update(null,null);showLinkLoss(true);
      });
      connection.onReconnect?.(()=>{if(room===connection){clearHeld();waitingForSnapshot=true;}});
      connection.onLeave(()=>{
        if(isArchive){if(room===connection)joined.send('campaignReplay',{action:'cancel',reason:'connectionLost'});return;}
        if(room!==connection&&(!archive||room!==archive))return;
        joiningReplay=false;
        if(archive)void archive.leave();
        lobby(switching?'Choose a pilot to resume.':'Disconnected from flight control. You can launch again.',!switching,true);
      });
      connection.onMessage('campaignReplay',async message=>{
        if(isArchive){if(room===connection)replayUi.receive(message);return;}
        if(message.action==='returned'){
          if(room!==joined&&(!archive||room!==archive))return;
          joiningReplay=false;const old=archive;archive=undefined;clearRoomView(false);clearOriginCache();room=joined;active=true;audio?.closing(replayUi.returned());replayUi.reset();
          if(old)void old.leave();if(message.reason==='connectionLost')replayUi.connectionLost();send();return;
        }
        if(message.action==='start'&&message.ok){
          if(room!==joined||!active||joiningReplay||archive)return;joiningReplay=true;
          try{
            const next=await client.joinById(message.roomId,{ticket:message.ticket});
            if(!joiningReplay){void next.leave();return;}
            archive=next;bindRoom(next,true);clearRoomView(true);room=next;active=true;replayUi.enter();joiningReplay=false;send();
          }catch{if(!joiningReplay)return;joiningReplay=false;joined.send('campaignReplay',{action:'cancel'});replayUi.receive({action:'start',ok:false,reason:'The replay connection failed. Your campaign flight is returning.'});}
          return;
        }
        if(message.action==='record'&&!message.ok)audio?.closing(false);
        if(room===joined)replayUi.receive(message);
      });
    }
    bindRoom(joined);
    send();
  } catch (error) {
    if (error.code === 525 || /onAuth failed/i.test(error.message)) {
      lobby('The host rejected this invite. Open the latest invite link or paste the code from the host’s terminal.',true);
      byId('inviteLabel').hidden=false;inviteField.required=true;inviteField.focus();inviteField.select();
    } else lobby('Launch failed. '+error.message,true);
  }
});
try {
  const canvas=byId('space');
  renderer=await createFlightScene(canvas,(project,width,height,boresight,leadPoint,leadRadiusPx,targetViewActive,forwardPoint,targetViewTransition,lookingAtBattle,partPoint)=>{
    contactHud.frame(project,width,height,boresight,leadPoint,leadRadiusPx,targetViewTransition||lookingAtBattle,partPoint);
    battleCue.draw(project,width,height);
    byId('targetViewLabel').hidden=!targetViewActive;
    const marker=byId('forwardEdgeMarker'),edge=(targetViewActive||lookingAtBattle) && forwardEdge(boresight ?? forwardPoint,width,height);
    marker.hidden=!edge;
    if(edge){marker.style.translate=edge.x+'px '+edge.y+'px';marker.style.setProperty('--direction',edge.angle+'rad');}
    if(!flightSample.active)return;
    if(!active || pilot?.docked || settings.open) {stopMeasurement();return;}
    const result=flightSample.frame(performance.now());
    if(result)byId('flightSampleResult').textContent=canvas.width+' × '+canvas.height+' · Frames: '+result.frames+'. Server updates: '+result.updates+'.';
  },contactHud.radarContacts,diag,battleCue.presentation);
  renderer.setResolution(Number(byId('resolution').value));
  applyFeel();
  homeMenu=createHomeMenu({renderer,canvas,onError:error=>diag.error(error,'home-menu'),reducedMotion:()=>!feel.storyMotion});globalThis.b5HomeMenu=homeMenu;homeMenu.start(); // warm the simulation up while the roster loads; read-only diagnostics (info) and a tool hook (start) for tools/validation checks
  await pilotEntry.prepare();
  {const notice=pageVersion.notice();if(notice)showStatus(notice,false);}
} catch(error) {
  status.classList.add('error');status.textContent='Flight view unavailable. '+error.message;
}
