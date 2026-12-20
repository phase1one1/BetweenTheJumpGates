// Headless Edge check of the top-centre flight HUD layout: warning row, comms card, gear row, slip/stop rows, law banner, aftermath notice
// and the hyperspace status line. Every message kind has its own place, so no two of them may overlap.
// Usage: node tools/validation/hud-notice-layout-edge.mjs <port> [outDir] [existing-client-dir]      port from your assigned range (uses port only)
// Real: the client build, the CSS and DOM of every element, the fitted Uniques and their chips (unique-traits-host.mjs `equip`), the beam lane
// (`enter`) and the slip readout. Staged in the page, through the elements the client itself writes: the comms card content (a call, a choice),
// the three warnings, the law banner, the aftermath notice, the gear notice text and the thrust-limit tag (the same way nuclear-launch-edge.mjs
// stages the reactor warning). A pin re-applies the staged state when the client's own update loop rewrites the element.
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const [portArg, outArg = '.tmp/hud-notice-layout', clientArg] = process.argv.slice(2);
const port = Number(portArg);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(outArg);
const secrets = [], checks = createChecks(secrets), c = checks.check;
let page, staging;

const insignia = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path stroke="#a0e3d6" stroke-width="2.3" stroke-linejoin="round" fill="none" d="M4 13 16 6 28 13 16 20ZM4 19 16 26 28 19"/></svg>');
const cardHtml = ({speaker, label, title, text, controls = '', source = ''}) => `<div class="radio-portrait-frame" data-kind="badge"><img class="radio-portrait" src="${insignia}" alt=""></div>
<div class="radio-body${source === 'choice' ? ' mission-scene-card' : ''}"><div class="radio-header"><img class="radio-insignia" src="${insignia}" alt=""><div class="radio-sender"><strong class="radio-speaker">${speaker}</strong><small class="radio-faction">${label}</small></div><span class="radio-wave">${'<i></i>'.repeat(7)}</span>
<p class="radio-title"${title ? '' : ' hidden'}>${title ?? ''}</p><p class="radio-text">${text}</p></div><div class="radio-actions"${controls ? '' : ' hidden'}>${controls}</div></div>
<button class="radio-dismiss" type="button"${source === 'choice' ? ' hidden' : ''}>×</button>`;
const answer = (label, consequence, pull, facts) => `<div class="mission-hail-answer"><button type="button" class="has-consequence"><span class="mission-choice-label">${label}</span><span class="mission-choice-consequence">${consequence}</span></button><p class="mission-choice-facts"><span class="mission-choice-fact ${facts ? 'credits gain' : 'empty'}">${facts}</span><span class="mission-choice-fact pull pull-${pull}">${pull === 'order' ? '◇' : '◆'}</span><span class="mission-choice-fact empty"></span></p></div>`;
const CARDS = {
  call: {html: cardHtml({speaker: 'Tomas Ray', label: 'Civilian channel', title: 'Outbound freight', text: 'Folks at both ends are waiting on this load. Fly safe, pilot.'}), source: ''},
  choice: {source: 'choice', html: cardHtml({speaker: 'Jessa', label: 'Civilian channel', source: 'choice', title: 'Read it, then sign what you read', text: '“You’ve seen it. Just write what you saw.”',
    controls: '<div class="mission-actions">' + answer('File the true report', 'Jessa’s injury claim stands and the company has to pay for her hand.', 'order', '') + answer('Sign the company’s report for 60 cr', 'You get the bonus. The form blames Jessa, so she loses her claim.', 'ambition', '+60 cr') + '</div>'})},
};
const TEXT = {
  combat: 'Combat alert · Raider Zephyr',
  longCombat: 'Combat alert · Frazi · Narn Regime hostile: you’re working for the Centauri',
  nuclear: '2.4 km to port · relative bearing 270°',
  law: 'Customs scan complete: contraband aboard, fine 400 cr',
  notice: 'Blue Shift Express: blue-shifted engines, +30 % speed for 6 s',
  longNotice: 'Ivanova Watch Receiver: champion captain in system · Captain Xirrash of the Narn Regime, Captain Dolonna of the Centauri Republic',
};

// In-page helpers. stage(spec) clears the previous staging, then pins what the spec asks for; measure() returns the boxes of every visible HUD item.
const HELPERS = `(()=>{
  const pins=[],cards=${JSON.stringify(CARDS)},byId=id=>document.getElementById(id);
  const set=(el,t)=>{if(el.textContent!==t)el.textContent=t;};
  const pin=(el,apply)=>{if(!el)return;const opts={attributes:true,childList:true,characterData:true,subtree:true};
    const obs=new MutationObserver(()=>{obs.disconnect();try{apply(el);}finally{obs.observe(el,opts);}});
    obs.disconnect();apply(el);obs.observe(el,opts);pins.push({el,obs});};
  function clear(){
    for(const p of pins)p.obs.disconnect();pins.length=0;
    for(const id of ['combatWarning','blastWarning','nuclearLaunchWarning','lawBanner','collisionWarning'])if(byId(id))byId(id).hidden=true;
    const card=byId('flightRadio');if(card){card.hidden=true;card.innerHTML='';card.dataset.source='';}
    document.querySelectorAll('.mission-aftermath[data-stage],#savingIndicator[data-stage]').forEach(e=>e.remove());
    byId('traitCueLine')?.classList.remove('show');
  }
  function stage(s){
    clear();
    if(s.card){const card=byId('flightRadio'),def=cards[s.card];
      pin(card,el=>{el.hidden=false;el.dataset.state='open';el.dataset.source=def.source;el.style.setProperty('--radio-accent','#a0e3d6');if(!el.querySelector('.radio-body'))el.innerHTML=def.html;});}
    if(s.combat)pin(byId('combatWarning'),el=>{el.hidden=false;set(el,s.combat);});
    if(s.nuclear)pin(byId('nuclearLaunchWarning'),el=>{el.hidden=false;set(el.lastElementChild,s.nuclear);});
    if(s.blast)pin(byId('blastWarning'),el=>{el.hidden=false;set(el.firstElementChild,'Reactor breach');set(el.lastElementChild,'6 s · fly 180 m clear');});
    if(s.collision)pin(byId('collisionWarning'),el=>{el.hidden=false;if(el.dataset.level!=='red')el.dataset.level='red';set(el.firstElementChild,'COLLISION · 3 s · Ahead and to the right');set(el.lastElementChild,'Hold B to brake');});
    if(s.law)pin(byId('lawBanner'),el=>{el.hidden=false;set(el,s.law);});
    if(s.notice){pin(byId('traitCueLine'),el=>{el.classList.add('show');el.style.animation=el.style.transition='none';set(el,s.notice);});
      pin(byId('traitStrip'),el=>{const chip=el.querySelector('[data-id=courierDrive]');if(chip&&chip.dataset.state!=='active')chip.dataset.state='active';});}
    if(s.tag)pin(byId('flightTag'),el=>{el.hidden=false;el.dataset.tag='THRUST 50 %';set(el,'THRUST 50 %');});
    if(s.vector)pin(byId('flightVector'),el=>{el.hidden=false;set(el,s.vector);});
    if(s.fullActions)pin(document.querySelector('#hyperOverlay .hyper-actions'),el=>{for(const e of el.children)if(e.hidden)e.hidden=false;
      set(el.querySelector('.hyper-battle'),'Ventari · Possible fighting · Frontier · Centauri–Narn frontier patrols');set(el.querySelector('.hyper-skip'),'Skip next system  [0]');set(el.querySelector('.hyper-beacon'),'Launch nav beacon [=]');});
    if(s.aftermath){const e=document.createElement('div');e.className='mission-aftermath';e.dataset.stage='';e.innerHTML='<strong>Report filed</strong><p>Jessa’s claim stands. The company will remember.</p>';document.body.append(e);}
    if(s.saving){let e=byId('savingIndicator');if(!e){e=document.createElement('div');e.id='savingIndicator';e.dataset.stage='';document.body.append(e);}pin(e,el=>{el.hidden=false;set(el,'Saving…');});}
  }
  const norm=r=>[r.left,r.top,r.right,r.bottom].map(Math.round);
  function measure(){
    const out={};
    const add=(name,el)=>{if(!el||el.hidden)return;const cs=getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden')return;const r=el.getBoundingClientRect();if(r.width>1&&r.height>1)out[name]=norm(r);};
    const q=(name,sel)=>document.querySelectorAll(sel).forEach((el,i)=>add(name+(i?i:''),el));
    add('card',byId('flightRadio'));
    for(const id of ['combatWarning','nuclearLaunchWarning','blastWarning','lawBanner','savingIndicator','collisionWarning'])add(id,byId(id));
    q('aftermath','.mission-aftermath');
    add('noticeLine',byId('traitCueLine')?.classList.contains('show')?byId('traitCueLine'):null);
    if(byId('traitStrip')&&[...byId('traitStrip').children].some(s=>getComputedStyle(s).display!=='none'))add('chips',byId('traitStrip'));
    add('slip',byId('flightVector'));add('tag',byId('flightTag'));
    q('weapon','#reticleWeapons .rw-label');add('reticle',byId('reticle'));
    add('flightCol',document.querySelector('.chase-flight'));add('reactorCol',document.querySelector('.chase-reactor'));add('integrityCol',document.querySelector('.chase-integrity'));
    add('storesCol',document.querySelector('.chase-stores'));add('trainingCol',document.querySelector('.chase-training'));add('radar',byId('chaseRadar'));
    add('assignment',byId('assignment'));add('navigation',byId('navigation'));q('waypoint','.flight-cue span');
    add('hyperStatus',document.querySelector('#hyperOverlay:not([hidden]) .hyper-status'));add('hyperRoute',document.querySelector('#hyperOverlay:not([hidden]) .hyper-route'));
    add('hyperTitle',document.querySelector('#hyperOverlay:not([hidden]) h2'));add('hyperGauges',document.querySelector('#hyperOverlay:not([hidden]) .hyper-gauges'));
    add('hyperPrompt',document.querySelector('#hyperOverlay:not([hidden]) .hyper-prompt'));
    add('hyperActions',document.querySelector('#hyperOverlay:not([hidden]) .hyper-actions'));
    const probe={};
    for(const k of ['.hyper-mid','.hyper-bottom']){const e=document.querySelector('#hyperOverlay:not([hidden]) '+k);if(e)probe[k]=norm(e.getBoundingClientRect());}
    const cues=byId('traitCues'),rem=parseFloat(getComputedStyle(document.documentElement).fontSize);
    return {out,probe,gearWidthRem:cues&&!cues.hidden?cues.getBoundingClientRect().width/rem:0,w:innerWidth,h:innerHeight,
      hyper:document.body.classList.contains('in-hyperspace'),shift:getComputedStyle(document.body).getPropertyValue('--flight-warning-shift').trim()};
  }
  // Is the warning row on top of everything at its own centre? (pointer-events is switched on for the probe only.)
  function onTop(){
    const row=byId('flightWarnings');if(!row)return null;
    const res=[...row.children].filter(e=>!e.hidden&&getComputedStyle(e).display!=='none').map(e=>{e.style.setProperty('pointer-events','auto','important');const r=e.getBoundingClientRect(),hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return !!hit&&row.contains(hit);});
    [...row.children].forEach(e=>e.style.removeProperty('pointer-events'));return res.every(Boolean);
  }
  window.__hud={stage,clear,measure,onTop};
})()`;

const overlaps = (out, allowed = []) => {
  const names = Object.keys(out), hits = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = names[i], b = names[j], p = out[a], q = out[b];
    if (p[0] < q[2] - 1 && q[0] < p[2] - 1 && p[1] < q[3] - 1 && q[1] < p[3] - 1) {
      const pair = [a, b].map((n) => n.replace(/\d+$/, ''));
      if ((pair.includes('flightCol') && (pair.includes('slip') || pair.includes('tag')))) continue;
      if (allowed.some(([x, y]) => (pair[0] === x && pair[1] === y) || (pair[0] === y && pair[1] === x))) continue;
      hits.push(a + '+' + b);
    }
  }
  return hits;
};

const FLY = {
  quiet: {saving: true, vector: 'Stop 2 m · slip 38°'},
  call: {card: 'call', saving: true, vector: 'Stop 2 m · slip 38°'},
  callNotice: {card: 'call', notice: TEXT.notice, vector: 'Stop 2 m · slip 38°'},
  callCombatBlast: {card: 'call', combat: TEXT.combat, blast: true, vector: 'Stop 2 m · slip 38°'},
  callCollision: {card: 'call', combat: TEXT.combat, blast: true, notice: TEXT.notice, collision: true, vector: 'Stop 2 m · slip 38°'},
  choiceCollision: {card: 'choice', combat: TEXT.combat, blast: true, collision: true, vector: 'Stop 2 m · slip 38°', allow: [['card', 'reticle'], ['card', 'weapon']]},
  callNuclearBlast: {card: 'call', nuclear: TEXT.nuclear, blast: true, vector: 'Stop 2 m · slip 38°'},
  longCombat: {combat: TEXT.longCombat, blast: true, vector: 'Stop 2 m · slip 38°'},
  choiceTwoWarnings: {card: 'choice', combat: TEXT.combat, blast: true, vector: 'Stop 2 m · slip 38°', allow: [['card', 'reticle'], ['card', 'weapon']]},
  lawCall: {card: 'call', law: TEXT.law, vector: 'Stop 2 m · slip 38°'},
  lawAftermath: {law: TEXT.law, aftermath: true, vector: 'Stop 2 m · slip 38°'},
  aftermathCall: {card: 'call', aftermath: true, vector: 'Stop 2 m · slip 38°', allow: [['aftermath', 'weapon'], ['aftermath', 'reticle']]},
  longNotice: {notice: TEXT.longNotice, vector: 'Stop 2 m · slip 38°'},
  thrustTag: {tag: true, vector: 'Slip 38°'},
  longStop: {vector: 'Stop 1640 m · slip 178°'},
};
const HYPER = {
  hyperQuiet: {},
  hyperCall: {card: 'call'},
  hyperCallNotice: {card: 'call', notice: TEXT.notice},
  hyperLongNotice: {notice: TEXT.longNotice},
  hyperFullActions: {notice: TEXT.notice, fullActions: true},
  hyperCombat: {combat: TEXT.combat, notice: TEXT.notice},
  hyperNuclearBlast: {nuclear: TEXT.nuclear, blast: true},
  hyperCallCombat: {card: 'call', combat: TEXT.combat},
};
const runCase = async (name, spec, size) => {
  await page.js(`window.__hud.stage(${JSON.stringify(spec)})`);
  // Contact labels move clear a frame or two after a panel changes size, so judge the settled layout: three clean frames running, or the last one.
  let m, hits, clean = 0;
  for (let frame = 0; frame < 60 && clean < 3; frame++) {
    m = await page.js(`new Promise((r) => requestAnimationFrame(() => r(JSON.stringify({...window.__hud.measure(), onTop: window.__hud.onTop()}))))`).then(JSON.parse);
    hits = overlaps(m.out, size === '1280' ? (spec.allow ?? []) : []);
    clean = hits.length ? 0 : clean + 1;
  }
  c(`${size} ${name}: no overlaps`, hits.length === 0, hits.join(', ') + ' ' + JSON.stringify(m.out));
  await page.shot(`${name}-${size}`);
  return m;
};
try {
  page = await launchEdge({name: 'hud-notice-layout', outDir, hooks: [BOT_HOOK], width: 1280, height: 720});
  const root = clientArg ? resolve(clientArg) : await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/unique-traits-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  c('joined', await joinAsPilot(page, staging.url, 'Layout check'));
  for (const grade of ['courierDrive_u', 'latticeShield_u', 'listeningArray_u', 'portMarines_u']) {
    const r = await staging.command('equip', {grade});
    c(`${grade} fitted`, r.outcome.ok, JSON.stringify(r.outcome));
    await sleep(900);
  }
  c('gear chips show', await page.waitFor(`document.querySelectorAll('#traitStrip span').length>=3`, 15000), await page.js(`document.querySelector('#traitStrip')?.textContent`));
  c('no stale old ids', await page.js(`!!document.querySelector('.chase-flight #flightVector')&&!!document.querySelector('.chase-flight #flightTag')&&!!document.querySelector('.chase-instrument-body > #traitCues')&&!!document.querySelector('#hud > #flightWarnings #combatWarning')`));
  c('acquisition feed has cleared', await page.waitFor(`!document.querySelector('#acquisitionFeed li')`, 30000));
  await page.js(HELPERS);

  const results = {};
  for (const size of ['1280', '1920']) {
    if (size === '1920') { await page.setViewport(1920, 1080); c('viewport 1920', await page.waitFor('innerWidth===1920', 5000)); await sleep(500); }
    for (const [name, spec] of Object.entries(FLY)) {
      const m = await runCase(name, spec, size); results[name + size] = m;
      if (name === 'callNuclearBlast' || name === 'callCombatBlast' || name === 'choiceTwoWarnings') c(`${size} ${name}: warning row on top`, m.onTop === true, String(m.onTop));
      if (name === 'callCombatBlast') c(`${size} ${name}: card pushed below the row`, m.out.card[1] >= m.out.blastWarning[3] - 1, JSON.stringify([m.out.card, m.out.blastWarning]));
      if (name === 'callNuclearBlast') c(`${size} ${name}: two rows, card below both`, m.out.card[1] >= Math.max(m.out.nuclearLaunchWarning[3], m.out.blastWarning[3]) - 1 && m.out.nuclearLaunchWarning[1] !== m.out.blastWarning[1], JSON.stringify(m.out));
      if (name === 'callNotice') c(`${size} ${name}: notice and active chip share the row`, !!m.out.noticeLine && !!m.out.chips && m.out.noticeLine[1] >= m.out.flightCol[1] - 300 && m.out.noticeLine[3] <= m.out.reactorCol[1] + 1, JSON.stringify(m.out));
      if (name === 'longNotice') c(`${size} ${name}: notice stays inside 37rem`, m.gearWidthRem <= 37.05, String(m.gearWidthRem));
      if (name === 'longCombat') c(`${size} ${name}: one line, inside the row`, m.out.combatWarning[3] - m.out.combatWarning[1] < 40 && m.out.combatWarning[2] - m.out.combatWarning[0] <= 16 * 16 + 40, JSON.stringify(m.out.combatWarning));
      if (name === 'choiceTwoWarnings') c(`${size} ${name}: answers and markers fit inside the card`, await page.js(`(()=>{const card=document.getElementById('flightRadio').getBoundingClientRect();return [...document.querySelectorAll('#flightRadio .mission-hail-answer')].every(a=>a.getBoundingClientRect().bottom<=card.bottom+1);})()`), await page.js(`JSON.stringify([document.getElementById('flightRadio').getBoundingClientRect().toJSON(),[...document.querySelectorAll('#flightRadio .mission-hail-answer')].map(a=>a.getBoundingClientRect().bottom),document.querySelector('#flightRadio .radio-body').scrollHeight,document.querySelector('#flightRadio .radio-body').clientHeight])`));
    }
    if (size === '1280') {
      c('1280 call leaves the hint-free offscreen cue hidden', await page.js(`(()=>{window.__hud.stage({card:'call'});const e=document.querySelector('.offscreen-more');return !e||getComputedStyle(e).visibility==='hidden';})()`));
      c('1280 saving indicator at the bottom edge while flying', (results.quiet1280.out.savingIndicator?.[3] ?? 0) > 700 && !overlaps(results.quiet1280.out).length, JSON.stringify(results.quiet1280.out.savingIndicator));
    }
  }
  await page.setViewport(1280, 720); await page.waitFor('innerWidth===1280', 5000); await sleep(400);

  // Hyperspace: a real course to the lane; the gear chips are real, the call is staged as above.
  await page.js('window.__hud.clear()');
  const r = await staging.command('enter', {destination: 'gorash', from: 'new_harbor'});
  c('course plotted', r.outcome.ok && /entering/.test(String(r.outcome.result)), JSON.stringify(r.outcome));
    c('on the beam lane', await page.waitFor(`globalThis.b5LastState?.hyper?.state==='lane'&&document.querySelector('#hyperOverlay')?.hidden===false`, 120000), await page.js(`JSON.stringify([globalThis.b5LastState?.hyper?.state,document.querySelector('#hyperOverlay')?.hidden])`));
  await sleep(1500);
  const lane = {};
  for (const size of ['1280', '1920']) {
    if (size === '1920') { await page.setViewport(1920, 1080); await page.waitFor('innerWidth===1920', 5000); }
    for (const [name, spec] of Object.entries(HYPER)) { const m = await runCase(name, spec, size); if (size === '1280') lane[name] = m; }
  }
  await page.setViewport(1280, 720); await page.waitFor('innerWidth===1280', 5000);
  // The block's top edge follows the live exit buttons and battle news, so compare where the gauges and the exit buttons stand: left and bottom.
  const stands = (m) => [m.out.hyperGauges[0], m.out.hyperGauges[3], m.out.hyperActions[0], m.out.hyperActions[3]];
  const still = (a, b) => stands(a).every((v, i) => Math.abs(v - stands(b)[i]) <= 2);
  c('lane: a gear notice does not move the lane gauges or exit buttons', still(lane.hyperQuiet, lane.hyperLongNotice), JSON.stringify([stands(lane.hyperQuiet), stands(lane.hyperLongNotice)]));
  c('lane: no band over an open card', await page.js(`(()=>{window.__hud.stage({card:'call'});return getComputedStyle(document.querySelector('#hyperOverlay .hyper-top')).backgroundImage==='none';})()`));
  const quiet = lane.hyperQuiet, call = lane.hyperCall, noticed = lane.hyperCallNotice;
  c('lane: route and title visible when quiet', !!quiet.out.hyperRoute && !!quiet.out.hyperTitle && !!quiet.out.hyperStatus, JSON.stringify(Object.keys(quiet.out)));
  c('lane: card hides title and route, status sits under the card', !call.out.hyperRoute && !call.out.hyperTitle && !!call.out.hyperStatus && call.out.hyperStatus[1] >= call.out.card[3] - 1, JSON.stringify(call.out));
  c('lane: an open card does not move the gauges, exit buttons or prompt area', still(quiet, call) && Math.abs(quiet.probe['.hyper-mid'][1] - call.probe['.hyper-mid'][1]) <= 2, JSON.stringify([stands(quiet), stands(call), quiet.probe, call.probe]));
  c('lane: gear row visible and clear of the lane gauges, with and without the notice', !!call.out.chips && !!call.out.hyperGauges && !!noticed.out.noticeLine && !!noticed.out.hyperGauges, JSON.stringify(noticed.out));
  await page.js(`window.__hud.stage({card:'choice'})`); await sleep(400);
  const choiceLane = await page.js(`JSON.stringify(window.__hud.measure())`).then(JSON.parse);
  c('lane: status hidden while a choice card is open', !choiceLane.out.hyperStatus, JSON.stringify(choiceLane.out));
  await page.shot('hyperChoice-1280');
  await page.js('window.__hud.clear()'); await sleep(400);
  const after = await page.js(`JSON.stringify(window.__hud.measure())`).then(JSON.parse);
  c('lane: everything returns when the card closes', !!after.out.hyperRoute && !!after.out.hyperTitle, JSON.stringify(Object.keys(after.out)));
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
