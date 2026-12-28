// Hyperspace HUD (phase H1). The flight view now draws the red storm-space itself (hyperspace-scene.js); this overlay is only the
// readouts on top of it, laid out as Plate 5 of docs/reviews/hyperspace-rework-concepts.html: a route strip of systems counting
// down in seconds, the zone readout (owner 2026-12-04: Clear, Fading, Lost, Edge by distance from the beam), a prompt line, the
// drop-out and blind-exit buttons and (for a drive with the trait) the hop-skip button.
// `hyperOverlayText()` is pure so it can be tested; `createHyperOverlay` builds the DOM and touches nothing else on the page.

import {battleIntelText} from './battle-intel.mjs';
export const hyperTitle='Hyperspace · beam lane';
// The key that asks for a hop skip. Chosen because every letter key is taken by flight controls.
export const hyperSkipKey='Digit0';
// Shift+X leaves hyperspace at once (a blind exit): a random point of the route system nearest the last position on the beam.
export const hyperBlindKey='KeyX';
// Equal (=) launches a nav beacon: it is unbound in flight, while 9 is a flight option and Shift+9 the sight selector.
export const hyperBeaconKey='Equal';
// Minus flies to a wingmate and stays beside them; in a system it takes the gate after a friend who has jumped. The third key of that row.
export const hyperWingKey='Minus';

const num=value=>Number.isFinite(value)?value:undefined;

// One line for the fitted drive's resolved traits (view.traits). Empty when the drive has none.
export function hyperTraitsLine(traits) {
  if(!traits || typeof traits!=='object')return '';
  const parts=[];
  const pct=value=>Math.round(value*100);
  const surge=traits.beamSurge;
  if(surge && num(surge.bonus)>0)parts.push('Clean handoff +'+pct(surge.bonus)+' % for '+(num(surge.seconds)??0)+' s');
  if(num(traits.beamSpeed)>0)parts.push('Beam speed +'+pct(traits.beamSpeed)+' %');
  if(num(traits.stormLockFactor)>0 && traits.stormLockFactor!==.5)parts.push('Storm zones '+pct(traits.stormLockFactor)+' %');
  const skips=traits.hopSkips;
  if(skips && num(skips.count)>0)parts.push(skips.count+(skips.count===1?' hop skip':' hop skips'));
  return parts.length?'Drive: '+parts.join(' · '):'';
}

// The prompt line: only when something wants the pilot's attention.
export function hyperPrompt(hyper) {
  if(hyper.hail)return {kind:'hail',title:hyper.hail.from,detail:hyper.hail.text};
  if(hyper.alert?.kind==='ambush')return {kind:'alert',title:'CONTACTS ON THE BEAM · '+Math.max(0,Math.ceil(hyper.alert.inSeconds ?? 0))+' s',detail:'Fight, or break contact.'};
  if(hyper.skipping)return {kind:'skip',title:'Running dark',detail:'Rejoining the beam further along.'};
  const lu=num(hyper.lu) ?? (hyper.progressMilli ?? 0)/1000;
  const zone=hyper.zone;
  if(zone?.id==='edge')return {kind:'alert',title:'EDGE OF HYPERSPACE',detail:'Turn back to the beam, or Shift+X for a blind exit. Past '+Math.round((zone.outerM ?? 25000)/1000)+' km the drive throws you out.'};
  if(zone?.id==='lost')return {kind:'alert',title:'LOST',detail:'The beam is out of sight. Fly toward the last known bearing, or Shift+X to leave.'};
  const storm=(hyper.features??[]).find(f=>f.kind==='storm' && f.atLu>=lu-.02 && f.atLu-lu<=.3);
  if(storm)return {kind:'storm',title:'Storm ahead',detail:'the zones close in inside it'};
  return null;
}

const kmText=value=>(Math.round(value/100)/10).toFixed(1).replace(/\.0$/,'')+' km';
// The ambush fight (hyper.combat.active): escape gauge from the lead over the nearest attacker, attacker count, time until they break off.
// A loot site (combat.site) has no timer: the gauge is how far the pilot is from the edge of the site, where the beam takes them back.
export function hyperCombatModel(hyper) {
  const combat=hyper?.combat;
  if(!combat?.active)return null;
  const count=num(combat.attackers) ?? 0;
  const site=combat.site;
  if(site) {
    const out=num(site.leaveM) ?? 3400,distance=num(site.distanceM) ?? 0,away=Math.max(0,out-distance);
    const title=site.kind==='shadow'?'SHADOW VESSEL · RUN':site.kind==='psi'?'Psi Corps black operation · '+count+' ships':
      count>0?'Raiders guard the wreck · '+count:'Wreck ahead · board it';
    const detail=site.kind==='shadow'?'It is stronger than you. Fly '+kmText(away)+' to break away.':site.kind==='psi'?'Fight, or fly '+kmText(away)+' to break away.':
      (count>0?'Clear the guards, then close in to board. ':'Close in and slow down to board. ')+'The site is lost when you leave.';
    return {attackers:count,kind:'Site',title,detail,
      escape:{value:Math.min(1,distance/out),label:'Site edge · '+kmText(away)+' to leave'},timeLeft:undefined,site:true};
  }
  const need=num(combat.escapeLu) ?? .5;
  const lead=num(combat.leadLu);
  const value=lead===undefined?1:Math.min(1,Math.max(0,lead/need));
  const kind={raiders:'Raiders',centauri:'Centauri warships',shadow:'Shadow-pressed raiders'}[combat.kind] ?? 'Attackers';
  return {attackers:count,kind,
    title:count>0?kind+' · '+count+' on the beam':'The beam is clear',
    detail:combat.scout?'A dark contact is watching from far off.':'Fight, or break contact.',
    escape:{value,label:lead===undefined?'Contact broken':'Break contact · lead '+Math.max(0,lead).toFixed(2)+' of '+need.toFixed(2)+' LU'},
    timeLeft:num(combat.timeLeft)};
}

// The zone readout (hyper.zone from the sim, hyperspace-lane laneView): the zone name, a bar of the distance to the edge, and what the beacon
// marker shows there. Clear: exact marker and distance. Fading: the marker jitters and the distance is a band. Lost: no marker, an arrow to
// the last known bearing that goes stale. Edge: a strong warning with the time left before the blind exit.
const heading=value=>!value?'':[Math.abs(value.azimuth)>3?Math.abs(value.azimuth)+'° '+(value.azimuth<0?'left':'right'):'',Math.abs(value.elevation)>3?Math.abs(value.elevation)+'° '+(value.elevation<0?'down':'up'):''].filter(Boolean).join(' · ');
export function hyperZoneModel(hyper) {
  const zone=hyper?.zone;
  if(!zone)return null;
  const distance=num(zone.distanceM) ?? 0,outer=num(zone.outerM) ?? 25000;
  const km=value=>(Math.round(value/100)/10).toFixed(1).replace(/\.0$/,'');
  const bearing=hyper.beamBearing,known=hyper.lastKnown;
  const bounds=zone.bounds ?? [];
  const lo=zone.index>0?bounds[zone.index-1] ?? 0:0,hi=bounds[zone.index] ?? outer;
  const stale=Math.min(1,Math.max(0,(num(zone.staleS) ?? 0)/(num(zone.staleLimitS) ?? 20)));
  const lateral=hyper.pos?Math.hypot(hyper.pos.x ?? 0,hyper.pos.y ?? 0):0;
  const outward=lateral>1?((hyper.pos.x ?? 0)*(hyper.vel?.x ?? 0)+(hyper.pos.y ?? 0)*(hyper.vel?.y ?? 0))/lateral:0;
  const remaining=Math.max(0,outer-distance);
  const model={id:zone.id,name:zone.name,state:zone.id==='clear'?'good':zone.id==='fading'?'weak':'low',value:Math.min(1,Math.max(0,distance/outer)),
    distanceM:distance,radarRange:num(zone.radarRange) ?? 1,haze:num(zone.haze) ?? 1,marker:'none',arrow:null,distanceText:'',warning:''};
  if(zone.id==='clear'){
    model.marker='exact';model.arrow=bearing && {azimuth:bearing.azimuth,elevation:bearing.elevation,stale:0};
    model.distanceText=distance+' m from the '+(zone.referenceKind==='beacon'?'beacon':'beam');
  } else if(zone.id==='fading'){
    model.marker='jitter';model.arrow=bearing && {azimuth:bearing.azimuth,elevation:bearing.elevation,stale:0};
    model.distanceText=km(lo)+' to '+km(hi)+' km from the beam';
  } else {
    model.marker='stale';model.arrow=known && {azimuth:known.azimuth,elevation:known.elevation,stale};
    model.distanceText=zone.id==='lost'?'beam out of sight · '+km(lo)+' km+':km(distance)+' km out';
    if(zone.id==='edge'){
      const seconds=outward>1?Math.ceil(remaining/outward):null;
      model.warning=seconds!==null?'Blind exit in '+seconds+' s':'Blind exit at '+km(outer)+' km · '+km(remaining)+' km to go';
    }
  }
  model.label=zone.name+' · '+model.distanceText;
  model.headingText=heading(model.arrow);
  return model;
}

// What the overlay says for a `state.hyper` view from the server (see hyperView in packages/sim/hyperspace.mjs).
// extra.shield: the pilot's shield as a percentage (storms drain it), shown beside the lock bar.
export function hyperOverlayText(hyper,extra={}) {
  if(!hyper)return null;
  const total=Math.max(1,hyper.totalMilli ?? 1);
  const percent=Math.round(100*Math.min(1,Math.max(0,(hyper.progressMilli ?? 0)/total)));
  const next=hyper.next?.name ?? '';
  const status=hyper.state==='holding'?'Holding at '+hyper.exit?.name+' · the gate is busy.':
    hyper.dropping?'Dropping out at '+hyper.exit?.name+'.':
    hyper.text ?? ('Passing '+next);
  let button;
  if(hyper.dropping)button={label:'Dropping out at '+hyper.exit?.name,disabled:true};
  else if(hyper.canDropOut)button={label:'Drop out at next system',disabled:false};
  else button={label:'Drop out at next system',disabled:true,note:hyper.beamDistanceM>hyper.autoRangeM?'Return to the beam to drop out.':'The next system is your destination.'};

  // Seconds on the route strip: exact for the exit (the server's ETA), an equal-legs estimate (marked ~) for the stops between.
  const exitIndex=hyper.exit?.index ?? Math.max(0,(hyper.route?.length ?? 1)-1);
  const eta=num(hyper.etaSeconds);
  const through=Math.min(1,Math.max(0,(hyper.fraction ?? percent/100)*(hyper.hops ?? 1)-(hyper.node ?? 0)));
  const route=(hyper.route ?? []).map((stop,index)=>{
    const state=index<=hyper.node?'passed':index===hyper.next?.index?'next':'ahead';
    let seconds;
    if(eta!==undefined && index>hyper.node && index<=exitIndex){
      const legs=Math.max(.001,exitIndex-hyper.node-through);
      seconds={value:index===exitIndex?eta:Math.max(1,Math.round(eta*(index-hyper.node-through)/legs)),exact:index===exitIndex};
    }
    return {name:stop.name,state,seconds};
  });

  const zone=hyperZoneModel(hyper)??{id:'clear',name:'Clear',state:'good',value:0,label:'Clear',marker:'none',arrow:null,warning:'',haze:1,radarRange:1,headingText:heading(hyper.beamBearing)};
  const offBeam=num(hyper.beamDistanceM) ?? (hyper.pos?Math.round(Math.hypot(hyper.pos.x ?? 0,hyper.pos.y ?? 0)):undefined);
  const pulled=offBeam!==undefined && num(hyper.pull?.radiusM)!==undefined && offBeam<hyper.pull.radiusM;
  const mode=hyper.controlMode;
  const speed=num(hyper.vel?.z);
  const travel=speed===undefined?'':Math.abs(speed)+' m/s '+(speed<0?'back along the beam':'along the beam');
  const guidance=zone.id==='clear' && !pulled?(zone.headingText?'Beam '+zone.headingText:''):zone.id==='fading'?(zone.headingText?'Beacon unsteady · '+zone.headingText:''):
    zone.id==='lost' || zone.id==='edge'?(zone.headingText?'Last known bearing '+zone.headingText+' · '+Math.round(10*(hyper.zone?.staleS ?? 0))/10+' s old':''):'';
  const helm=mode==='skip'?'Running dark':
    mode==='combat'?(hyper.combat?.site?'Site flight':'Combat helm'):pulled?'On the beam · let go and it carries you':'Free flight · the beam pulls within '+Math.round(hyper.pull?.radiusM ?? 150)+' m';

  const combat=hyperCombatModel(hyper);
  const skipsLeft=num(hyper.skipsLeft) ?? 0;
  const hasSkipTrait=(num(hyper.traits?.hopSkips?.count) ?? 0)>0 || skipsLeft>0;
  const canSkip=typeof hyper.canSkip==='boolean'?hyper.canSkip:(skipsLeft>0 && (hyper.next?.index ?? 99)<(hyper.hops ?? 0) && !hyper.dropping && !hyper.skipping);
  const skip=hasSkipTrait && !combat?{
    label:hyper.skipping?'Running dark…':'Skip next hop ('+skipsLeft+' left)',
    disabled:!canSkip || !!hyper.skipping,key:hyperSkipKey}:null;

  // Nav beacons (owner 2026-12-04): the launch button with the beacons left, a line for the nearest own beacon,. Sites are not listed here (the one green marker shows them).
  const nav=hyper.nav;
  const beacon=nav?.launcher?{label:'Launch nav beacon  ['+(hyperBeaconKey==='Equal'?'=':hyperBeaconKey)+'] · '+(nav.carried ?? 0)+' left',disabled:!!combat || hyper.state!=='lane' || !(nav.carried>0) || (nav.cooldown ?? 0)>0,key:hyperBeaconKey}:null;
  const near=nav?.nearest;
  const beaconLine=near?'Nav beacons '+nav.placed+' placed · nearest '+kmText(near.distanceM)+(near.inRange?' · Clear within range':'')+(heading(near)?' · '+heading(near):''):'';
  const surgeSeconds=num(hyper.surge) ?? 0;
  const surge=surgeSeconds>0?{text:'Clean handoff +'+Math.round(100*(num(hyper.traits?.beamSurge?.bonus) ?? .25))+' %',seconds:surgeSeconds}:null;
  const shield=num(extra.shield)!==undefined?Math.round(Math.min(100,Math.max(0,extra.shield))):undefined;
  // The other pilots of the trip, nearest first, and the key that flies this ship to them.
  const here=hyper.pos,mates=(hyper.wing ?? []).filter(mate=>mate.name).map(mate=>({...mate,
    awayM:here?Math.hypot(mate.x-here.x,mate.y-here.y,mate.lu*(hyper.metresPerLu ?? 4000)-here.z):0})).sort((a,b)=>a.awayM-b.awayM);
  const follow=hyper.follow,wing=!mates.length?null:{
    line:follow?(follow.beside?'Flying with '+follow.name+' · touch the controls to take the helm':'Flying to '+follow.name+' · '+kmText(follow.distanceM)+' · '+follow.seconds+' s'):
      mates.map(mate=>mate.name+' · '+kmText(mate.awayM)+(mate.controlMode==='combat'?' · in a fight':'')).join('   '),
    label:(follow?'Take the helm':'Fly with '+mates[0].name)+'  [-]',id:follow?undefined:mates[0].id,disabled:!!combat || hyper.state!=='lane' || !!hyper.dropping || !!hyper.skipping,hidden:!!combat};
  if(combat){button={label:'Drop out at next system',disabled:true,hidden:true};}
  const blind=combat?{label:'Blind exit  [Shift+X]',disabled:true,hidden:true}:{label:'Blind exit  [Shift+X]',disabled:hyper.state!=='lane',hidden:false};
  const battle=!combat && !hyper.dropping && hyper.state==='lane' ? battleIntelText(extra.battleIntel?.[hyper.next?.id]) : '';
  return {title:hyperTitle,status,percent,shield,combat,route,destination:hyper.destinationName ?? '',button,blind,skip,beacon,beaconLine,wing,message:extra.message ?? '',zone,helm:follow && !combat?'Flight computer':helm,travel,guidance,
    battle:battle ? next+' · '+battle : '',
    traits:hyperTraitsLine(hyper.traits),prompt:combat?{kind:'combat',title:combat.title,detail:combat.detail}:hyperPrompt(hyper),surge,
    progressText:percent+' percent of the lane'+(eta===undefined?'':', '+eta+' seconds to go')};
}

const css=`
body.in-hyperspace #hud>:not(#chaseInstruments){display:none!important}
body.in-hyperspace #chaseInstruments{display:none!important}
#hyperOverlay{position:fixed;inset:0;z-index:30;pointer-events:none;color:#f6dcd2;font-family:inherit;display:grid;grid-template-rows:auto 1fr auto;
 padding:max(8.3rem,calc(env(safe-area-inset-top) + 7.7rem)) max(1rem,env(safe-area-inset-right)) max(.9rem,env(safe-area-inset-bottom)) max(1rem,env(safe-area-inset-left));
 text-shadow:0 1px 3px #000,0 0 10px #200504}
#hyperOverlay[hidden]{display:none}
#hyperOverlay .hyper-top{display:flex;flex-direction:column;align-items:center;gap:.35rem;padding:.4rem 0 .6rem;background:linear-gradient(180deg,#0a0203a8,#0a020300)}
#hyperOverlay h2{margin:0;font-size:.74rem;letter-spacing:.2em;text-transform:uppercase;font-weight:600;color:#ffb59a;opacity:.85}
#hyperOverlay .hyper-status{margin:0;font-size:.95rem;text-align:center}
#hyperOverlay .hyper-message{margin:0;font-size:.85rem;color:#ffd7a0}
#hyperOverlay .hyper-wing-line{font-size:.85rem;color:#5cf2a0}
#hyperOverlay .hyper-battle{margin:0;max-width:20rem;overflow-wrap:anywhere;color:#ffd6ae;font-size:.8rem;line-height:1.3;text-align:right}
#hyperOverlay .hyper-route{display:flex;justify-content:center;align-items:flex-start;gap:0;margin:.15rem 0 0;padding:0;list-style:none;width:max(20rem,min(38rem,56vw,calc(100vw - 50rem)))}
#hyperOverlay .hyper-route li{position:relative;flex:1 1 0;min-width:0;text-align:center;padding-top:1rem;font-size:.74rem;color:#b59d97;display:flex;flex-direction:column;align-items:center}
#hyperOverlay .hyper-route li::before{content:"";position:absolute;top:.28rem;left:-50%;width:100%;height:3px;background:#3a2326;z-index:0}
#hyperOverlay .hyper-route li:first-child::before{display:none}
#hyperOverlay .hyper-route li.passed::before,#hyperOverlay .hyper-route li.next::before{background:#f59a3c}
#hyperOverlay .hyper-route li::after{content:"";position:absolute;top:0;left:50%;width:.7rem;height:.7rem;margin-left:-.35rem;border-radius:50%;background:#3a2326;border:1px solid #f59a3c;z-index:1;box-sizing:border-box}
#hyperOverlay .hyper-route li.passed::after{background:#f59a3c}
#hyperOverlay .hyper-route li.next{color:#ffd7c4;font-weight:600}
#hyperOverlay .hyper-route li.next::after{background:#ffd7c4;box-shadow:0 0 8px #f59a3c}
#hyperOverlay .hyper-route li:last-child::after{width:.9rem;height:.9rem;margin-left:-.45rem;top:-.1rem}
#hyperOverlay .hyper-route .stop-name{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#hyperOverlay .hyper-route .stop-time{font-size:.8rem;color:#ffd7c4;font-variant-numeric:tabular-nums}
#hyperOverlay .hyper-route li.passed .stop-time{display:none}
#hyperOverlay .hyper-mid{position:relative;min-height:0}
#hyperOverlay .hyper-side{position:absolute;right:0;top:14%;width:min(17rem,46vw);display:flex;flex-direction:column;gap:.45rem}
#hyperOverlay .hyper-escape{display:flex;flex-direction:column;gap:.25rem}
#hyperOverlay .hyper-escape[hidden]{display:none}
#hyperOverlay .hyper-escape-label{font-size:.76rem;color:#ffd7c4}
#hyperOverlay .hyper-escape .hyper-lock i{background:#f59a3c}
#hyperOverlay.combat .hyper-actions{display:none}
#hyperOverlay.combat .hyper-side{right:auto;left:13rem;top:calc(14% + 3.6rem)}
#hyperOverlay .hyper-prompt.combat b{color:#ff8a70}
#hyperOverlay .hyper-prompt{padding:.55rem .8rem;background:#170d0ecc;border:1px solid #d9472b;border-radius:.2rem}
#hyperOverlay .hyper-prompt[hidden]{display:none}
#hyperOverlay .hyper-prompt b{display:block;color:#f59a3c;font-size:.92rem}
#hyperOverlay .hyper-prompt span{font-size:.8rem}
#hyperOverlay .hyper-prompt.alert b{color:#ff8a70}
#hyperOverlay .hyper-surge{position:absolute;left:50%;top:22%;translate:-50% 0;padding:.3rem .9rem;border:1px solid #ffd7a0;border-radius:2rem;color:#fff1d6;background:#5a2a0acc;font-weight:600;letter-spacing:.06em;opacity:0;transition:opacity .25s}
#hyperOverlay .hyper-surge.on{opacity:1}
/* The ordinary flight HUD stays on the lane, so the lane gauges sit above its instrument row and beside the radar (sizes from flight.css:
   six instrument rows in the instrument font, and the radar width). */
#hyperOverlay .hyper-bottom{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:.6rem 1rem;margin:0 0 calc(2rem + 9.1*clamp(13px,1.15vw,18px)) clamp(5rem,min(19vw,28vh),19rem)}
#hyperOverlay .hyper-gauges{display:flex;flex-direction:column;gap:.3rem;max-width:30rem;min-width:0}
#hyperOverlay .hyper-side .hyper-gauges{padding:.45rem .65rem;background:#170d0ecc}
#hyperOverlay .hyper-lock{display:block;height:.6rem;background:#1d2a26;border:1px solid #3d5a50;border-radius:.2rem;overflow:hidden}
#hyperOverlay .hyper-lock i{display:block;height:100%;width:100%;background:#9be0c4;transition:width .2s linear}
#hyperOverlay .hyper-lock-label{font-size:.78rem;color:#9be0c4}
#hyperOverlay.lock-weak .hyper-lock i{background:#e6c35a}#hyperOverlay.lock-weak .hyper-lock-label{color:#e6c35a}
#hyperOverlay.lock-low .hyper-lock i{background:#e8523a}#hyperOverlay.lock-low .hyper-lock-label{color:#ff8a70}
#hyperOverlay .hyper-readouts{display:flex;flex-wrap:wrap;gap:.2rem .75rem;font-size:.78rem;color:#d9b9a8}
#hyperOverlay .hyper-shield{display:none;color:#9bd3e0}
#hyperOverlay .hyper-helm{font-size:.74rem;color:#b59d97;letter-spacing:.06em}
#hyperOverlay .hyper-traits{font-size:.72rem;color:#d9b9a8;opacity:.9}
#hyperOverlay .hyper-actions{display:flex;flex-direction:column;align-items:stretch;gap:.4rem;pointer-events:auto}
#hyperOverlay button{font:inherit;font-size:.85rem;padding:.5rem 1rem;background:#2b0e10e6;color:#ffd7c4;border:1px solid #b2503f;border-radius:.3rem;cursor:pointer;min-height:2.4rem}
#hyperOverlay button[hidden]{display:none}
#hyperOverlay button:disabled{opacity:.5;cursor:default}
#hyperOverlay button:focus-visible{outline:2px solid #ffd7c4;outline-offset:2px}
#hyperOverlay .hyper-note{font-size:.74rem;opacity:.75;margin:0;min-height:1em;text-align:right}
#hyperOverlay::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 12vmin 3vmin #c02010;transition:opacity .4s}
#hyperOverlay.lock-low::after{opacity:.3}
#hyperOverlay.zone-edge::after{opacity:.75}
#hyperOverlay .hyper-arrow{display:inline-block;font-size:1.3rem;line-height:1;color:#9be0c4;margin-right:.4rem;transition:transform .15s linear,opacity .5s}
#hyperOverlay .hyper-arrow[hidden]{display:none}
#hyperOverlay .hyper-chevron{position:fixed;font-size:3.2rem;font-weight:700;line-height:1;pointer-events:none;text-shadow:0 0 12px #000,0 0 4px #000;z-index:3}
#hyperOverlay .hyper-chevron[hidden]{display:none}
#hyperOverlay .hyper-warning{font-size:.95rem;font-weight:700;color:#ff8a70;letter-spacing:.06em}
#hyperOverlay .hyper-warning[hidden]{display:none}
#hyperOverlay .hyper-zone-row{display:flex;align-items:center}
@media (max-width:640px){
 #hyperOverlay .hyper-bottom{margin:0}
 #hyperOverlay .hyper-route{width:94vw}
 #hyperOverlay{padding-top:max(8.6rem,calc(env(safe-area-inset-top) + 8rem))}
 #hyperOverlay .hyper-route li{font-size:.62rem}
 #hyperOverlay .hyper-route li:not(.next):not(:first-child):not(:last-child) .stop-name{display:none}
 #hyperOverlay .hyper-bottom{grid-template-columns:1fr}
 #hyperOverlay .hyper-actions{flex-direction:row;flex-wrap:wrap}
 #hyperOverlay .hyper-actions button{flex:1 1 9rem;font-size:.78rem;padding:.4rem .6rem}
 #hyperOverlay .hyper-note{text-align:left}
 #hyperOverlay .hyper-side{top:6%}
 #hyperOverlay .hyper-shield{display:inline}
 #hyperOverlay .hyper-status{font-size:.82rem}
}
/* While the comms card is open the title and the route give way: only the status line shows, directly below the card, and the rest of the overlay stays where it is.
   The status line leaves the flow, so the top block keeps its height with padding; it also goes while the card is a choice (no room above the crosshair). */
#hyperOverlay .hyper-top{transition:opacity .5s}
body.lane-flyover #hyperOverlay .hyper-top{opacity:0}
@supports (top:anchor(--flight-radio bottom)){
body:has(#flightRadio:not([hidden])) #hyperOverlay .hyper-top{padding-bottom:calc(.6rem + 1.75rem);background:none}
body:has(#flightRadio:not([hidden])) #hyperOverlay :is(h2,.hyper-route,.hyper-message){visibility:hidden}
body:has(#lawBanner:not([hidden])) #hyperOverlay :is(h2,.hyper-route,.hyper-message){visibility:hidden}
body:has(#flightRadio:not([hidden])) #hyperOverlay .hyper-status{position:fixed;left:50%;top:calc(anchor(--flight-radio bottom,8rem) + .4rem);translate:-50% 0;width:max-content;max-width:36rem;padding:.15rem .7rem;background:#170d0ecc;font-size:.85rem}
body:has(#flightRadio[data-source=choice]:not([hidden])) #hyperOverlay .hyper-status,body:has(#flightRadio:not([hidden])):has(#hud:not([hidden]) #flightWarnings>:not([hidden])) #hyperOverlay .hyper-status{display:none}
}
/* A warning takes the title's place, undimmed; when the nuclear and blast warnings need two rows, the status line and route give way as well. */
body:has(#hud:not([hidden]) #flightWarnings>:not([hidden])) #hyperOverlay .hyper-top{background:none}
body:has(#hud:not([hidden]) #flightWarnings>:not([hidden])) #hyperOverlay h2{visibility:hidden}
body:has(#hud:not([hidden]) #nuclearLaunchWarning:not([hidden])):has(#hud:not([hidden]) #blastWarning:not([hidden])) #hyperOverlay :is(.hyper-status,.hyper-route){visibility:hidden}
/* On the lane the gear row (trait-cues.js) sits between the lane gauges and the exit buttons, so neither moves when a notice shows. */
body:has(#hyperOverlay:not([hidden])) #traitCues{left:auto;right:calc(12.8rem - 2vw);width:27rem;max-width:27rem}
body:has(#traitStrip>span) #hyperOverlay .hyper-actions{width:11.2rem}
body:has(#traitStrip>span) #hyperOverlay .hyper-actions button{min-height:2rem;padding:.3rem .8rem}
body:has(#traitStrip>span) #hyperOverlay:not(.combat) .hyper-side{top:0}
/* The target card needs the right side down to the weapons column: the exit buttons go side by side below it, and the notices go left,
   as in a fight. A ship that can be boarded has the taller card, and the boarding panel covers the whole side, so the exit buttons go then (Shift+X still works). */
@media (min-width:641px){
body:has(#targetCard:not([hidden])) #hyperOverlay:not(.combat) .hyper-side{right:auto;left:0;top:calc(14% + 7.5rem)}
body:has(#targetCard:not([hidden])) #hyperOverlay .hyper-actions{display:grid;grid-auto-flow:column;grid-template-rows:auto auto;gap:.2rem .4rem;width:21rem}
body:has(#targetCard:not([hidden])) #hyperOverlay .hyper-actions button{min-height:1.8rem;padding:.2rem .4rem;font-size:.76rem}
body:has(:is(#flightLaw[open],#reviewPrize:not([hidden]))) #hyperOverlay .hyper-actions{display:none}
body:has(#targetCard:not([hidden])) #hyperOverlay .hyper-note{font-size:.68rem;line-height:1.2}
}
#hyperOverlay.still .hyper-lock i,#hyperOverlay.still .hyper-surge{transition:none}
@media (prefers-reduced-motion:reduce){#hyperOverlay .hyper-lock i,#hyperOverlay .hyper-surge,#hyperOverlay::after{transition:none}}
`;

// `reduced()` says whether motion should be off (the game's story shots setting).
// onDropOut() and onSkip() send the matching messages; the owner of the room wires them.
// The beam direction on the screen edge (owner 2026-12-04: "completely disoriented"). arrow is {azimuth, elevation} in degrees from the
// ship's nose (right and up are positive). While the beam is on screen (inside the view cone) nothing shows; past it the chevron sits on an
// ellipse at the screen edge, pointing at the beam, also when it is behind. Returns null with no arrow or marker.
export const edgeChevronCone={azimuth:24,elevation:14};
export function edgeChevron(arrow,marker='exact') {
  if(!arrow || marker==='none' || !Number.isFinite(arrow.azimuth) || !Number.isFinite(arrow.elevation))return null;
  const onScreen=Math.abs(arrow.azimuth)<=edgeChevronCone.azimuth && Math.abs(arrow.elevation)<=edgeChevronCone.elevation;
  if(onScreen)return null;
  const angle=Math.atan2(-arrow.elevation,arrow.azimuth);
  // Behind or far to a side the direction is the same angle; the position is the ellipse point at that angle (percent of the viewport).
  return {angle,xPercent:Math.round((50+Math.cos(angle)*43)*10)/10,yPercent:Math.round((50+Math.sin(angle)*40)*10)/10,stale:marker==='stale'};
}

export function createHyperOverlay(doc,{onDropOut,onSkip,onBlind,onBeacon,onWing,reduced=()=>false}={}) {
  const style=doc.createElement('style');style.textContent=css;doc.head.append(style);
  const el=(tag,className,parent)=>{const node=doc.createElement(tag);if(className)node.className=className;parent?.append(node);return node;};
  const root=doc.createElement('section');
  root.id='hyperOverlay';root.hidden=true;root.setAttribute('aria-label','Hyperspace transit');
  const top=el('div','hyper-top',root);
  const title=el('h2','',top);
  const status=el('p','hyper-status',top);status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const message=el('p','hyper-message',top);message.hidden=true;message.setAttribute('role','status');
  const route=el('ol','hyper-route',top);route.setAttribute('aria-label','Route, with seconds to each stop');
  const mid=el('div','hyper-mid',root);
  const side=el('div','hyper-side',mid);
  const prompt=el('div','hyper-prompt',side);prompt.hidden=true;prompt.setAttribute('role','status');
  const promptTitle=el('b','',prompt),promptDetail=el('span','',prompt);
  const surge=el('div','hyper-surge',mid);surge.setAttribute('aria-live','polite');
  const escape=el('div','hyper-escape',side);escape.hidden=true;
  const escapeLabel=el('span','hyper-escape-label',escape);
  const escapeBar=el('div','hyper-lock',escape);escapeBar.setAttribute('role','progressbar');escapeBar.setAttribute('aria-label','Break contact');
  escapeBar.setAttribute('aria-valuemin','0');escapeBar.setAttribute('aria-valuemax','100');
  const escapeFill=el('i','',escapeBar);
  const bottom=el('div','hyper-bottom',root);
  const gauges=el('div','hyper-gauges',bottom);
  const zoneRow=el('div','hyper-zone-row',gauges);
  const chevron=el('div','hyper-chevron',root);chevron.hidden=true;chevron.setAttribute('aria-hidden','true');chevron.textContent='❯';
  const arrow=el('span','hyper-arrow',zoneRow);arrow.textContent='\u27A4';arrow.hidden=true;arrow.setAttribute('aria-hidden','true');
  const lockLabel=el('span','hyper-lock-label',zoneRow);
  const warning=el('span','hyper-warning',gauges);warning.hidden=true;warning.setAttribute('role','alert');
  const bar=el('div','hyper-lock',gauges);bar.setAttribute('role','progressbar');bar.setAttribute('aria-label','Distance from the beam');
  bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');
  const fill=el('i','',bar);
  const readouts=el('div','hyper-readouts',gauges);
  const helm=el('span','hyper-helm',readouts);
  const travel=el('span','hyper-travel',readouts);
  const shield=el('span','hyper-shield',readouts);
  const guidance=el('span','hyper-helm',gauges);
  const wingLine=el('span','hyper-wing-line',gauges);wingLine.hidden=true;
  const beaconInfo=el('span','hyper-helm hyper-beacons',gauges);
  const traits=el('span','hyper-traits',gauges);
  const actions=el('div','hyper-actions',bottom);
  const button=el('button','',actions);button.type='button';
  const battle=el('p','hyper-battle',actions);battle.hidden=true;
  const wingButton=el('button','hyper-wing',actions);wingButton.type='button';wingButton.hidden=true;
  const skipButton=el('button','hyper-skip',actions);skipButton.type='button';skipButton.hidden=true;
  const beaconButton=el('button','hyper-beacon',actions);beaconButton.type='button';beaconButton.hidden=true;
  const blindButton=el('button','hyper-blind',actions);blindButton.type='button';
  const note=el('p','hyper-note',actions);
  button.onclick=()=>onDropOut?.();
  skipButton.onclick=()=>{if(!skipButton.disabled)onSkip?.();};
  blindButton.onclick=()=>{if(!blindButton.disabled)onBlind?.();};
  wingButton.onclick=()=>{if(!wingButton.disabled)onWing?.(latest?.wing?.id);};
  beaconButton.onclick=()=>{if(!beaconButton.disabled)onBeacon?.();};
  doc.body.append(root);
  const setText=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
  let signature='',latest=null,routeRows=[],gaugesInCombat=false;
  return {
    root,
    // Ask for the hop skip from the keyboard; false when it is not available right now.
    skip() {
      if(!latest?.skip || latest.skip.disabled)return false;
      onSkip?.();return true;
    },
    // Minus: fly with the nearest wingmate, or take the helm back; false when nobody else is on the lane.
    wing() {
      if(!latest?.wing || latest.wing.disabled)return false;
      onWing?.(latest.wing.id);return true;
    },
    // Equal: launch a nav beacon; false when it is not available right now.
    beacon() {
      if(!latest?.beacon || latest.beacon.disabled)return false;
      onBeacon?.();return true;
    },
    // Shift+X: a blind exit; false when it is not available right now.
    blind() {
      if(!latest?.blind || latest.blind.disabled || latest.blind.hidden)return false;
      onBlind?.();return true;
    },
    // The zone model of the last update, for the scene (haze) and the radar range.
    zone:()=>latest?.zone ?? null,
    available:()=>!!latest && !root.hidden,
    update(hyper,extra) {
      const view=hyperOverlayText(hyper,extra);
      if(!view){if(!root.hidden){root.hidden=true;signature='';latest=null;}doc.body.classList?.toggle('in-hyperspace',false);return false;}
      root.hidden=false;
      // The ambush is a flight fight: the ordinary flight HUD stays, so the lane-only hiding is off.
      // The ship is flown like in normal space on the lane too, so the ordinary flight HUD stays; the overlay only adds the lane readouts.
      // On a phone the flight HUD's panels would sit under the lane readouts, so there the lane view hides them (the lane gauges carry the speed).
      doc.body.classList?.toggle('in-hyperspace',!view.combat && !!doc.defaultView?.matchMedia?.('(max-width:640px)')?.matches);
      const inCombat=!!view.combat;
      root.classList.toggle('combat',inCombat);
      if(inCombat!==gaugesInCombat){
        if(inCombat)side.append(gauges);
        else bottom.insertBefore(gauges,actions);
        gaugesInCombat=inCombat;
      }
      root.classList.toggle('still',!!reduced());
      latest=view;
      for(const state of ['good','weak','low'])root.classList.toggle('lock-'+state,view.zone.state===state && state!=='good');
      root.classList.toggle('zone-edge',view.zone.id==='edge');
      // The marker jitters in Fading and fades as it goes stale in Lost and Edge.
      arrow.hidden=!view.zone.arrow || view.zone.marker==='none';
      const edge=!view.combat && edgeChevron(view.zone.arrow,view.zone.marker);
      chevron.hidden=!edge;
      if(edge){
        const wobble=view.zone.marker==='jitter'?Math.sin(Date.now()/70)*12+Math.sin(Date.now()/23)*5:0;
        chevron.style.left=edge.xPercent+'vw';chevron.style.top=edge.yPercent+'vh';
        chevron.style.transform='translate(-50%,-50%) rotate('+Math.round(edge.angle*180/Math.PI+wobble)+'deg)';
        chevron.style.opacity=String(edge.stale?Math.max(.35,1-.65*view.zone.arrow.stale):1);
        chevron.style.color=view.zone.marker==='stale' || view.zone.marker==='jitter'?'#e6c35a':'#9be0c4';
      }
      if(view.zone.arrow){
        const jitter=view.zone.marker==='jitter'?Math.sin(Date.now()/70)*18+Math.sin(Date.now()/23)*7:0;
        // The glyph points right at 0 degrees: right is +azimuth, up is +elevation (screen up is negative).
        arrow.style.transform='rotate('+Math.round(Math.atan2(-view.zone.arrow.elevation,view.zone.arrow.azimuth)*180/Math.PI+jitter)+'deg)';
        arrow.style.opacity=String(view.zone.marker==='stale'?Math.max(.25,1-.75*view.zone.arrow.stale):1);
        arrow.style.color=view.zone.marker==='stale'?'#e6c35a':view.zone.marker==='jitter'?'#e6c35a':'#9be0c4';
      }
      const next=JSON.stringify(view);
      if(next===signature)return true;
      signature=next;
      setText(title,view.title);
      setText(status,view.status);
      if(routeRows.length!==view.route.length){
        routeRows=view.route.map(()=>{
          const item=doc.createElement('li');
          return {item,name:el('span','stop-name',item),time:el('span','stop-time',item)};
        });
        route.replaceChildren(...routeRows.map(row=>row.item));
      }
      for(const [index,stop] of view.route.entries()){
        const {item,name,time}=routeRows[index];
        if(item.className!==stop.state)item.className=stop.state;
        setText(name,stop.name);
        setText(time,stop.seconds?(stop.seconds.exact?'':'~')+stop.seconds.value+' s':'');
      }
      fill.style.width=Math.round(view.zone.value*100)+'%';
      bar.setAttribute('aria-valuenow',String(Math.round(view.zone.value*100)));bar.setAttribute('aria-valuetext',view.zone.label);
      lockLabel.textContent=view.zone.label;
      warning.textContent=view.zone.warning;warning.hidden=!view.zone.warning;
      setText(helm,view.helm);
      setText(travel,view.travel);travel.hidden=!view.travel;
      setText(guidance,view.guidance);guidance.hidden=!view.guidance;
      setText(beaconInfo,view.beaconLine);beaconInfo.hidden=!view.beaconLine;
      setText(wingLine,view.wing?.line ?? '');wingLine.hidden=!view.wing;
      wingButton.hidden=!view.wing || view.wing.hidden;
      if(view.wing){setText(wingButton,view.wing.label);wingButton.disabled=view.wing.disabled;}
      setText(message,view.message);message.hidden=!view.message;
      beaconButton.hidden=!view.beacon;
      if(view.beacon){beaconButton.textContent=view.beacon.label;beaconButton.disabled=view.beacon.disabled;}
      shield.textContent=view.shield===undefined?'':'Shield '+view.shield+' %';shield.hidden=view.shield===undefined;
      traits.textContent=view.traits;traits.hidden=!view.traits;
      prompt.hidden=!view.prompt;prompt.className='hyper-prompt '+(view.prompt?.kind ?? '');
      setText(promptTitle,view.prompt?.title ?? '');setText(promptDetail,view.prompt?.detail ?? '');
      surge.textContent=view.surge?.text ?? '';surge.classList.toggle('on',!!view.surge);
      button.textContent=view.button.label;button.disabled=view.button.disabled;button.hidden=!!view.button.hidden;
      setText(battle,view.battle);battle.hidden=!view.battle;
      escape.hidden=!view.combat;
      if(view.combat){
        escapeLabel.textContent=view.combat.escape.label+(view.combat.timeLeft!==undefined?' · they break off in '+Math.ceil(view.combat.timeLeft)+' s':'');
        escapeFill.style.width=Math.round(view.combat.escape.value*100)+'%';
        escapeBar.setAttribute('aria-valuenow',String(Math.round(view.combat.escape.value*100)));
      }
      blindButton.textContent=view.blind.label;blindButton.disabled=view.blind.disabled;blindButton.hidden=!!view.blind.hidden;
      skipButton.hidden=!view.skip;
      if(view.skip){skipButton.textContent=view.skip.label+'  ['+view.skip.key.replace('Digit','')+']';skipButton.disabled=view.skip.disabled;}
      note.textContent=view.button.note ?? '';
      return true;
    },
  };
}
