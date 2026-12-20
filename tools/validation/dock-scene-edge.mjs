// Headless Edge: the docked story scene (owner 2026-12-19). Reaches real scenes on the chapter staging host and takes the pictures of the
// port screen: a fork with a locked answer, the answered view, an opening illustration, the longest scene, a scene without a portrait, a
// message, and the other tabs while a scene waits. Then checks the tab, the keys, the course, departure and the fit at four sizes.
// Usage: node tools/validation/dock-scene-edge.mjs <port> [outDir] [--pictures]     (--pictures: no checks, for a "before" run)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]), args = process.argv.slice(3), picturesOnly = args.includes('--pictures');
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(args.find((arg) => !arg.startsWith('--')) ?? '.tmp/dock-scene/after');
const secrets = [], checks = createChecks(secrets), q = JSON.stringify;
const check = (name, ok, detail) => { if (!picturesOnly) checks.check(name, ok, detail); };
const CARD = '#missionDock .mission-scene-card', TAB = '#portServices button[data-service^="scene:"]';
const FORK = {missionId: 'ch1-firing-line', node: 'report', title: 'Read it, then sign what you read'};
const SCENES = [
  ['03-longest', {missionId: 'ch2-twilight', node: 'sanctuaryDock', title: 'Sanctuary'}],
  ['04-opening', {missionId: 'ch1-firing-line', node: 'charter', title: 'A governor split down the middle'}],
  ['05-no-portrait', {missionId: 'ch4-apotheosis', node: 'decideV', title: 'What the weighmaster isn’t told'}],
  ['06-message', {missionId: 'ch3-shadow-dancing', node: 'vafter', title: 'They are not a rumour any more', flags: {'ch3.patronRoute': 'formation'}}],
];
const SIZES = [[1280, 720], [1600, 900], [1920, 1080], [2000, 990]];
let page, staging;
const present = (selector) => page.js(`(()=>{const e=document.querySelector(${q(selector)});return !!e&&e.checkVisibility();})()`);
const settled = () => page.js('document.fonts.ready.then(()=>Promise.all([...document.querySelectorAll("#port img")].filter(i=>i.checkVisibility()&&i.src).map(i=>i.decode().catch(()=>{})))).then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))');
async function size(width, height) { await page.setViewport(width, height); await page.waitFor(`innerWidth===${width}&&innerHeight===${height}`, 5000); await settled(); }
async function open({missionId, node, title, flags}) {
  const answer = await staging.command('scene', {missionId, node, flags});
  checks.check('staged ' + missionId + '/' + node, answer?.outcome?.ok === true && answer.outcome.result === node, q(answer?.outcome));
  checks.check('scene shows: ' + title, await page.waitFor(`(()=>{const c=document.querySelector(${q(CARD)});return !!c&&c.checkVisibility()&&c.textContent.includes(${q(title)});})()`, 20000));
  await page.waitFor(`(()=>{const i=[...document.querySelectorAll(${q(CARD + ' img')})];return i.every(e=>e.complete&&e.naturalWidth);})()`, 8000);
  await page.js("document.activeElement?.blur()");
  await page.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 5, y: 5});
  await settled();
}
// Nothing may run off the screen, off its panel or over the tab row; the text may scroll, the answers may not.
const fit = () => page.js(`(()=>{const R=e=>e.getBoundingClientRect(),bad=[],card=[...document.querySelectorAll(${q(CARD)})].find(e=>e.checkVisibility()),panel=card.querySelector('.mission-scene-panel'),p=R(panel),tabs=R(document.querySelector('#portServices')),undock=R(document.querySelector('#undock'));
  const inside=(name,r,b,slack=1)=>{if(r.left<b.left-slack||r.top<b.top-slack||r.right>b.right+slack||r.bottom>b.bottom+slack)bad.push(name+' '+[r.left,r.top,r.right,r.bottom].map(Math.round)+' outside '+[b.left,b.top,b.right,b.bottom].map(Math.round));};
  const screen={left:0,top:0,right:innerWidth,bottom:innerHeight};
  inside('panel',p,screen);inside('tabs',tabs,screen);inside('departure',undock,screen);
  if(p.top<tabs.bottom)bad.push('panel under the tabs');if(tabs.right>undock.left+1)bad.push('tabs under departure');
  for(const b of document.querySelectorAll('#portServices button'))if(b.scrollWidth>b.clientWidth+1)bad.push('tab clipped '+b.textContent);
  for(const e of panel.querySelectorAll('button,.dock-answer,.mission-scene-title,.mission-scene-hint')){inside(e.className+' '+e.textContent.slice(0,20),R(e),p);if(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+2)bad.push('clipped '+e.textContent.slice(0,30));}
  for(const e of card.querySelectorAll('.dock-name'))inside('nameplate',R(e),screen);
  const doc=document.scrollingElement,scroll=document.querySelector('#portScroll');
  if(doc.scrollWidth>innerWidth+1||doc.scrollHeight>innerHeight+1)bad.push('page overflows '+[doc.scrollWidth,doc.scrollHeight]+' '+[...document.querySelectorAll('body *')].filter(e=>e.checkVisibility()&&(R(e).bottom>innerHeight+1||R(e).right>innerWidth+1)).slice(0,6).map(e=>e.tagName+'#'+e.id+'.'+e.className+' '+[R(e).right,R(e).bottom].map(Math.round)).join(' | '));if(scroll.scrollHeight>scroll.clientHeight+1)bad.push('port scrolls '+scroll.scrollHeight+'/'+scroll.clientHeight);
  const text=panel.querySelector('.dock-text');
  return {bad,text:text&&[text.clientHeight,text.scrollHeight],density:card.dataset.density??''};})()`);
async function tab(service) {
  if (!await page.click(`#portServices button[data-service="${service}"]`)) return false;
  await page.waitFor(`document.querySelector('#port').dataset.view===${q(service)}`, 8000);
  await settled();
  return true;
}
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'dock-scene', outDir, width: 1280, height: 720});
  checks.check('joined', await joinAsPilot(page, staging.url, 'Dock scene'));

  if (!picturesOnly) {
    // No scene waits: the news as before, departure gold, and the bar tab says that somebody wants a word.
    await staging.command('dock', {systemId: 'epsilon', siteId: 'station'});
    check('without a scene the news is open and no scene tab shows', await page.waitFor(`document.querySelector('#port').dataset.view==='news'&&!document.querySelector(${q(TAB)})`, 15000));
    check('the bar tab says someone wants a word', await page.waitFor(`(()=>{const e=document.querySelector('#portServices button[data-service="bar"] small');return !!e&&e.checkVisibility()&&/Someone wants a word/.test(e.innerText);})()`, 8000));
    await settled();
    await page.shot('00-no-scene');
  }
  await open(FORK);
  await page.shot('01-choice');
  check('the scene tab comes first, is selected on landing and names the speaker', await page.js(`(()=>{const b=document.querySelector('#portServices button');return b.matches(${q(TAB)})&&b.getAttribute('aria-pressed')==='true'&&/Jessa/.test(b.textContent);})()`), await page.js(`document.querySelector('#portServices').innerText`));
  const undockQuiet = await page.js(`getComputedStyle(document.querySelector('#undock')).backgroundColor`);
  for (const [service, name] of [['news', '10-news'], ['bar', '11-bar'], ['outfitter', '12-outfitter'], ['market', '13-trading-post'], ['shipyard', '14-shipyard'], ['missions', '15-contracts']]) {
    const bar = () => page.js(`[document.querySelector('#portServices'),document.querySelector('#undock')].map(e=>{const r=e.getBoundingClientRect();return [r.top,r.bottom].map(Math.round)+''}).join('|')`);
    const was = await bar();
    checks.check('opened the ' + service + ' tab', await tab(service));
    check('the scene is not on the ' + service + ' tab', !await present(CARD));
    check('tabs and departure do not move on ' + service, was === await bar(), was + ' / ' + await bar());
    if (service === 'bar' || service === 'missions') check('no scrollbar on ' + service, await page.js(`(()=>{const s=document.querySelector('#portScroll');return s.scrollHeight<=s.clientHeight;})()`), await page.js(`document.querySelector('#portScroll').scrollHeight-document.querySelector('#portScroll').clientHeight`));
    check('the lower departure sits at the panel’s bottom right on ' + service, await page.js(`(()=>{const R=s=>document.querySelector(s).getBoundingClientRect(),b=R('.port-foot [data-depart]'),f=R('.port-foot'),p=R('#portScroll'),s=document.querySelector('#portScroll');return b.width>0&&b.bottom<=innerHeight&&f.right-b.right<40&&Math.abs(f.right-p.right)<2&&Math.abs(f.top-p.bottom)<2&&s.scrollWidth<=s.clientWidth+1&&/cr on account/.test(document.querySelector('#portAccount').innerText);})()`));
    await page.shot(name);
    if (!picturesOnly) { await page.click(TAB); check('the scene is back on its tab from ' + service, await present(CARD)); }
  }
  if (picturesOnly) await tab('news');
  await size(2000, 1205);
  for (const [service, name] of [['bar', '21-bar-large'], ['outfitter', '22-outfitter-large'], ['missions', '23-contracts-large']]) { await tab(service); await page.shot(name); }
  if (!picturesOnly) await page.click(TAB);
  await size(2000, 990);
  await page.shot('07-wide');
  await size(1280, 720);

  if (!picturesOnly) {
    // The locked answer: not selectable, says what it needs, and plots the course there.
    const locked = '#missionDock .dock-answer.locked';
    check('the locked answer says what it needs', /Vega Drillworks/.test(await page.js(`document.querySelector(${q(locked)})?.innerText`) ?? ''));
    check('Plot course is offered', await page.click(locked + ' .dock-plot'));
    check('the row says the course is plotted', await page.waitFor(`/Course plotted/.test(document.querySelector(${q(locked)})?.innerText)`, 5000));
    check('the chart holds the course', await page.waitFor(`globalThis.b5LastState?.course?.destination==='meridian_spur'||/Vega/.test(document.querySelector('#atlas')?.textContent??'')`, 8000), q(await page.js('globalThis.b5LastState?.course??null')));
    await page.shot('08-course-plotted');
    // Keys: not on another tab, not with a dialog open, then the enabled answer.
    await tab('news'); await page.tap('Digit2', 30);
    await page.click(TAB);
    await page.click('#openStory'); await page.waitFor(`document.querySelector('#campaignJournal').open`, 5000);
    await page.tap('Digit2', 30); await page.js(`document.querySelector('#campaignJournal').close()`);
    await page.tap('Digit3', 30);
    await page.js('new Promise(r=>setTimeout(r,600))');
    check('a digit does nothing on another tab, behind a dialog or for a locked answer', await present(CARD));
  }
  const second = await page.js(`document.querySelectorAll('#missionDock .mission-scene-card [data-mission-control*=":choice:"]')[1]?.dataset.missionControl`);
  if (picturesOnly) await page.click(`#missionDock [data-mission-control="${second}"]`); else await page.tap('Digit2', 60);
  checks.check('the second answer closes the card', await page.waitFor(`!document.querySelector(${q(CARD)})`, 15000));
  check('the answered view names the answer and the next step', await page.waitFor(`(()=>{const d=document.querySelector('#missionDock .dock-done');return !!d&&d.checkVisibility()&&/Sign the company/.test(d.innerText)&&/Bring Kettle Lamp home/.test(d.innerText);})()`, 8000), await page.js(`document.querySelector('#missionDock')?.innerText`));
  check('the toast stays away', await page.js(`document.querySelector('.mission-aftermath').hidden`));
  check('the answered view offers departure in gold', await page.waitFor(`(()=>{const b=document.querySelector('#missionDock .dock-done [data-depart]');return !!b&&b.checkVisibility()&&getComputedStyle(b).backgroundColor!==${q(undockQuiet)};})()`, 5000), undockQuiet);
  await page.waitFor(`document.getAnimations().every(a=>a.playState!=='running'||a.effect?.getComputedTiming().iterations===Infinity)`, 3000);
  await settled();
  await page.shot('02-answered');

  for (const [name, scene] of SCENES) {
    await open(scene);
    await page.shot(name);
    if (picturesOnly) continue;
    for (const [width, height] of SIZES) {
      await size(width, height);
      const result = await fit();
      check(`${scene.node} fits ${width}x${height}`, result.bad.length === 0, q(result));
    }
    await size(1280, 720);
  }
  if (!picturesOnly) {
    await open(FORK);
    for (const [width, height] of SIZES) { await size(width, height); const result = await fit(); check(`${FORK.node} fits ${width}x${height}`, result.bad.length === 0, q(result)); }
    // Too low for any step: the text scrolls with a fade at the cut, and every answer stays on the screen.
    await size(1280, 505);
    const low = await fit();
    check('a very low window scrolls the text only', low.bad.length === 0 && low.density === 'widest' && low.text[1] > low.text[0] && await page.js(`document.querySelector(${q(CARD + ' .dock-text')}).classList.contains('cut')`), q(low));
    await page.shot('16-scrolling-text');
    await size(1280, 720);
    // Nothing redraws while nothing changes, and a focused answer keeps the focus.
    const steady = await page.js(`(async()=>{const c=document.querySelector(${q(CARD)});c.querySelector('button[data-mission-control]').focus();const t=globalThis.b5LastState?.tick;await new Promise(r=>setTimeout(r,1500));return c.isConnected&&c.contains(document.activeElement);})()`);
    check('the card is not rebuilt while nothing changes', steady);
    // Leaving: the catch still asks, and the scene tab is gone in flight.
    await page.click('#undock');
    check('the departure catch still asks', await page.waitFor(`document.querySelector('#departureCatch')?.open`, 5000));
    check('the catch shows the person who speaks its line', await page.js(`(()=>{const d=document.querySelector('#departureCatch');return /^Jessa/.test(d.querySelector('strong')?.innerText??'')&&d.querySelector('img')?.dataset.portrait==='jessa';})()`), await page.js(`document.querySelector('#departureCatch').innerText`));
    await page.shot('09-departure-catch');
    await page.click('#departureCatch .departure-catch-open');
    check('the catch leads back to the scene', await present(CARD));
    await page.click('#undock');
    await page.click('#departureCatch .departure-catch-later');
    check('leaving it for later departs, and no tab stays behind', await page.waitFor(`document.querySelector('#port').hidden&&!document.querySelector(${q(TAB)})&&!document.querySelector('#missionDock').children.length`, 15000));
  }
  if (!picturesOnly) {
    // Two scenes at one berth. The second opens while the pilot is in the bar, and takes its own tab.
    const opening = SCENES[1][1], second = {missionId: 'side-body', node: 'custody', title: 'Who will take him home'};
    const shown = () => page.js(`[...document.querySelectorAll(${q(CARD)})].filter(e=>e.checkVisibility()).map(e=>e.querySelector('.mission-scene-title').textContent)+''`);
    await open(opening);
    await tab('bar');
    const answer = await staging.command('scene', {...second, keep: true});
    checks.check('staged a second scene', answer?.outcome?.ok === true, q(answer?.outcome));
    check('a scene that opens in the bar takes its own tab', await page.waitFor(`document.querySelectorAll(${q(TAB)}).length===2&&/^scene:/.test(document.querySelector('#port').dataset.view+':')`, 15000) && await shown() === second.title, await shown());
    await settled();
    await page.shot('17-two-scenes');
    const two = await fit(); check('two scene tabs fit', two.bad.length === 0, q(two));
    await page.tap('Digit1', 60);
    check('answering one hands over to the other', await page.waitFor(`document.querySelectorAll(${q(TAB)}).length===1&&(document.querySelector(${q(CARD)})?.checkVisibility()??false)`, 15000) && await shown() === opening.title, await shown());
    check('the notice says what the first answer did, clear of the panel', await page.js(`(()=>{const n=document.querySelector('.mission-aftermath');return !n.hidden&&n.getBoundingClientRect().right<=document.querySelector(${q(CARD + ' .mission-scene-panel')}).getBoundingClientRect().left;})()`));
    await page.shot('18-handed-over');
    // Layout only: the Psi Corps notice and its fine, as the desk shows them, above the scene.
    await page.js(`(()=>{const at=document.querySelector('#psiFine'),n=document.querySelector('#psiNotice').cloneNode(),b=at.cloneNode();at.after(n,b);n.dataset.copy=b.dataset.copy='';n.textContent='The Psi Corps has your name on a list. Trade and repairs are closed to you here until the fine is paid.';n.hidden=false;b.textContent='Pay Psi Corps fine · 250 cr';b.hidden=false;})()`);
    await settled();
    const psi = await fit(); check('a Psi Corps notice and fine fit above the scene', psi.bad.length === 0, q(psi));
    check('the Psi Corps notice shows', await page.js(`[...document.querySelectorAll('[data-copy]')].every(e=>e.checkVisibility())`));
    await page.shot('20-psi-notice');
    await page.js(`document.querySelectorAll('[data-copy]').forEach(e=>e.remove())`);
    // A scene with one answer can be answered from the departure catch, and the pilot stays to read what it did.
    await page.click('#undock');
    check('the catch offers the one answer', await page.waitFor(`document.querySelector('#departureCatch')?.open&&/I’ll carry it/.test(document.querySelector('#departureCatch').innerText)`, 5000));
    await page.shot('19-catch-answer');
    await page.click('#departureCatch .mission-actions button');
    check('an answer in the catch closes it and shows the answered view', await page.waitFor(`!document.querySelector('#departureCatch').open&&(document.querySelector('#missionDock .dock-done')?.checkVisibility()??false)`, 15000));
    check('the pilot is still docked', await page.js(`!document.querySelector('#port').hidden`));
    await page.click('#missionDock .dock-done [data-depart]');
    check('then departure leaves', await page.waitFor(`document.querySelector('#port').hidden`, 15000));
  }
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) {
  checks.check('script completed', false, String(error?.stack ?? error));
  try { await page?.shot('error'); } catch { /* the page never opened */ }
} finally {
  try { await staging?.stop(); }
  finally { if (page) await checks.finish(page, join(outDir, 'results.json')); else process.exitCode = 1; }
}
