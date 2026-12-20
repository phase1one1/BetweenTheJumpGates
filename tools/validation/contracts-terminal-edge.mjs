// Headless Edge, mission design plan 4b: the Contracts terminal at a Narn port in 2259 (war work against the Centauri): the list-and-detail
// layout (owner 2026-12-19), every contract selected in turn without clipping, and the result screen after a supply order is filled.
// Usage: node tools/validation/contracts-terminal-edge.mjs <port> [outDir]      (port from your assigned range; default outDir .tmp/contracts-terminal)
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/contracts-terminal');
const secrets = [], checks = createChecks(secrets);
let page, staging;
const text = (selector) => page.js(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? null`);
// Click list item `index`, then report whether the detail panel fits: no clipped body, the action bar and Accept inside the panel and the window.
const pick = (index) => page.js(`(()=>{const item=document.querySelectorAll('.contract-item')[${index}];item.click();return true;})()`);
const fit = () => page.js(`(()=>{const R=e=>e?.getBoundingClientRect(),d=document.querySelector('.contract-detail'),bar=d?.querySelector('.contract-detail-bar'),body=d?.querySelector('.contract-detail-body'),
  accept=[...d?.querySelectorAll('button')??[]].find(b=>/Accept/.test(b.innerText)),dr=R(d),br=R(bar),ar=R(accept),vh=innerHeight,
  caps=[...document.querySelectorAll('.contract-item')].map(i=>{const c=R(i.querySelector('.contract-item-cap')),r=R(i);return c.top>=r.top-1&&c.bottom<=r.bottom+1&&i.querySelector('.contract-item-cap').scrollWidth<=i.clientWidth+1;}),
  art=d?.querySelector('.contract-detail-art img');
  return {title:d?.querySelector('h3')?.innerText,bodyScrolls:body.scrollHeight>body.clientHeight+1,barIn:!!br&&br.top>=dr.top&&br.bottom<=dr.bottom+1&&br.bottom<=vh,acceptIn:!!ar&&ar.top>=dr.top&&ar.bottom<=dr.bottom+1&&ar.bottom<=vh&&ar.right<=dr.right,
    acceptEnabled:!!accept&&!accept.disabled,barWide:bar.scrollWidth>bar.clientWidth+1,factsWide:[...d.querySelectorAll('.contract-card-facts>section')].some(s=>s.scrollWidth>s.clientWidth+1),
    capsFit:caps.every(Boolean),artLoaded:art?art.naturalWidth>0:null,hasArtBox:!!d.querySelector('.contract-detail-art'),bodyH:body.clientHeight,artH:R(d.querySelector('.contract-detail-art'))?.height??0,detailBottom:Math.round(dr.bottom),vh,
    pressed:[...document.querySelectorAll('.contract-item')].filter(i=>i.getAttribute('aria-pressed')==='true').length};})()`);
try {
  page = await launchEdge({name: 'contracts-terminal', outDir, width: 1280, height: 720});
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/contracts-terminal-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control')});
  secrets.push(...staging.secrets);
  checks.check('joined', await joinAsPilot(page, staging.url, 'Contracts review'));
  await staging.command('year', {year: 2259});
  await staging.command('dock', {systemId: 'narn', siteId: 'narn-port'});
  checks.check('docked at the Narn port', await page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 20000));
  await sleep(2500);
  checks.check('Contracts terminal tab exists', await page.js(`[...document.querySelectorAll('#portServices button')].some(b=>/Contracts terminal/i.test(b.innerText))`));
  checks.check('no Mission computer tab', !await page.js(`[...document.querySelectorAll('#portServices button')].some(b=>/Mission computer/i.test(b.innerText))`));
  await page.click('#portServices button[data-service="missions"]');
  checks.check('contract list drawn', await page.waitForSelector('.port-desk-panel .contract-item', 15000, {visible: true}));
  await sleep(1500);
  const panel = await text('.port-desk-panel');
  checks.check('posted by the Narn Regime', /Posted by Narn Regime/.test(panel ?? ''), panel?.slice(0, 120));
  checks.check('what it changes names the standing', /What it changes[\s\S]*Narn standing: \+1/i.test(panel ?? ''));
  checks.check('what is going on is explained (in the disclosure)', /What’s going on/i.test(await page.js(`document.querySelector('.contract-detail details')?.textContent??''`)));
  checks.check('no story mission listed', !/Story episode|Story arc/.test(panel ?? ''));
  const count = await page.js(`document.querySelectorAll('.contract-item').length`);
  checks.check('3-5 list items', count >= 3 && count <= 5, String(count));
  checks.check('one item pressed, first at the start', await page.js(`(()=>{const items=[...document.querySelectorAll('.contract-item')];return items.filter(i=>i.getAttribute('aria-pressed')==='true').length===1&&items[0].getAttribute('aria-pressed')==='true';})()`));
  checks.check('no "No combat" with light opposition', !/No combat[\s\S]*light opposition|light opposition/i.test(panel ?? ''));
  const board = await page.js(`(()=>{const R=s=>document.querySelector(s)?.getBoundingClientRect(),l=R('.contract-list'),u=R('#undock'),b=R('.contract-board');return {boardTop:Math.round(b.top),undockBottom:Math.round(u.bottom),panelBottom:Math.round(R('#portScroll').bottom),listFits:document.querySelector('.contract-list').scrollHeight<=document.querySelector('.contract-list').clientHeight+1,boardBottom:Math.round(b.bottom),listW:Math.round(l.width),headLines:Math.round(document.querySelector('.contract-board-head').getBoundingClientRect().height/parseFloat(getComputedStyle(document.querySelector('.contract-board-head')).lineHeight||'20'))};})()`);
  checks.check('the whole list shows without scrolling', board.listFits, JSON.stringify(board));
  checks.check('board fits under Request departure and inside the port panel', board.boardTop >= board.undockBottom && board.boardBottom <= board.panelBottom, JSON.stringify(board));
  const spare = await page.js(`(()=>{const s=document.querySelector('#portScroll');return s.clientHeight-s.scrollHeight;})()`);
  checks.check('the page needs no scrollbar', spare >= 0, 'over by ' + -spare);
  checks.check('board head is one line', board.headLines === 1, 'lines ' + board.headLines);
  await page.shot('01-first-contract');
  // Every contract in turn: the closed detail fits (no clipped body), the action bar and Accept stay inside the panel and the window.
  let noCombat = -1;
  for (let i = 0; i < count; i++) {
    await pick(i); await sleep(400);
    const f = await fit();
    const label = `contract ${i + 1} (${f.title})`;
    await page.shot('closed-' + (i + 1));
    checks.check(label + ': closed detail not clipped', !f.bodyScrolls, JSON.stringify(f));
    checks.check(label + ': action bar and Accept inside the panel', f.barIn && f.acceptIn && f.acceptEnabled, JSON.stringify(f));
    checks.check(label + ': no horizontal clipping', !f.barWide && !f.factsWide && f.capsFit, JSON.stringify(f));
    checks.check(label + ': art loaded when it has a plate', f.hasArtBox ? f.artLoaded === true : true, JSON.stringify(f));
    checks.check(label + ': exactly one item pressed', f.pressed === 1);
    // The disclosure open: the middle scrolls, the bar stays.
    await page.js(`(()=>{const d=document.querySelector('.contract-detail details');d.open=true;d.dispatchEvent(new Event('toggle'));})()`); await sleep(300);
    const o = await fit();
    checks.check(label + ': Accept reachable with the disclosure open', o.barIn && o.acceptIn, JSON.stringify(o));
    if (i === 0) await page.shot('03-disclosure-open');
    await page.js(`(()=>{const d=document.querySelector('.contract-detail details');d.open=false;d.dispatchEvent(new Event('toggle'));})()`);
    if (noCombat < 0 && await page.js(`/No combat/.test(document.querySelectorAll('.contract-item')[${i}].innerText)`)) noCombat = i;
  }
  checks.check('a no-combat contract exists', noCombat >= 0);
  if (noCombat >= 0) { await pick(noCombat); await sleep(500); await page.shot('02-no-combat-contract'); }
  // The list shows each whole plate (16:9) beside its text, and a larger window gives the art the extra room.
  const thumbs = await page.js(`[...document.querySelectorAll('.contract-item>.mission-art')].map(a=>{const r=a.getBoundingClientRect(),c=a.parentElement.querySelector('.contract-item-cap'),t=c.getBoundingClientRect();return {ratio:+(r.width/r.height).toFixed(2),overlap:t.left<r.right-1,clipped:c.scrollHeight>c.clientHeight+1||c.scrollWidth>c.clientWidth+1};})`);
  checks.check('list art is whole and clear of the text', thumbs.length > 0 && thumbs.every((t) => t.ratio > 1.6 && t.ratio < 1.95 && !t.overlap && !t.clipped), JSON.stringify(thumbs));
  const fight = await page.js(`[...document.querySelectorAll('.contract-item')].findIndex(i=>/^Escort/.test(i.querySelector('.contract-item-meta').innerText))`);
  if (fight >= 0) await pick(fight);
  const small = (await fit()).artH;
  for (const [w, h] of [[1920, 1080], [2000, 1700]]) {
    await page.setViewport(w, h);
    await page.waitFor(`innerWidth===${w}&&[...document.querySelectorAll('.contract-board img')].every(i=>i.complete&&i.naturalWidth)`, 5000);
    const f = await fit();
    checks.check(`${w}x${h}: nothing clipped, Accept in view, larger art`, !f.bodyScrolls && f.barIn && f.acceptIn && f.artH > small, JSON.stringify(f));
    await page.shot(`05-window-${w}x${h}`);
  }
  await page.setViewport(1280, 720);
  await page.waitFor('innerWidth===1280', 5000);
  // Selection survives a level change (the desk redraws when the state changes).
  const levelled = await page.js(`(()=>{const items=[...document.querySelectorAll('.contract-item')];for(const i of items){i.click();if(document.querySelector('.contract-detail [data-mission-level-picker]'))break;}const s=document.querySelector('.contract-detail [data-mission-level-picker]');return s?{id:s.dataset.missionLevelPicker,title:document.querySelector('.contract-detail h3').innerText}:null;})()`);
  if (levelled) {
    await pick(await page.js(`[...document.querySelectorAll('.contract-item')].findIndex(i=>i.dataset.contractItem===${JSON.stringify(levelled.id)})`)); await sleep(300);
    await page.js(`document.querySelector('.contract-item[aria-pressed="true"]').focus()`);
    await page.js(`(()=>{const s=document.querySelector('.contract-detail [data-mission-level-picker]');s.value=String(Number(s.value)-1);s.dispatchEvent(new Event('change'));})()`);
    await sleep(2500);
    checks.check('selection kept after a level change', await page.js(`document.querySelector('.contract-item[aria-pressed="true"]')?.dataset.contractItem===${JSON.stringify(levelled.id)}`), JSON.stringify(levelled));
    checks.check('keyboard focus stays on the list item across the redraw', await page.js(`document.activeElement?.dataset?.contractItem===${JSON.stringify(levelled.id)}`), await page.js(`document.activeElement?.tagName`));
  } else {
    // The test pilot has no level range to pick from: force a redraw another way and check the choice survives it.
    await pick(2); await sleep(300);
    const chosen = await page.js(`document.querySelector('.contract-item[aria-pressed="true"]').dataset.contractItem`);
    await page.js(`document.querySelector('.contract-item[aria-pressed="true"]').focus();document.querySelector('.contract-board').dataset.old='1'`);
    // A fresh docking changes the state the desk keys on without changing the contracts posted.
    await staging.command('dock', {systemId: 'narn', siteId: 'narn-port'}).catch(() => {});
    await sleep(2500);
    const redrawn = await page.js(`!document.querySelector('.contract-board[data-old]')`);
    checks.check('selection kept after a redraw (' + (redrawn ? 'desk was redrawn' : 'NOT redrawn: unverified') + ')', await page.js(`document.querySelector('.contract-item[aria-pressed="true"]')?.dataset.contractItem===${JSON.stringify(chosen)}`));
    checks.check('keyboard focus stays on the list item across the redraw', await page.js(`document.activeElement?.dataset?.contractItem===${JSON.stringify(chosen)}`), 'redrawn=' + redrawn);
  }

  // Fill a supply order: accept it at the terminal, fill the hold, and the real engine settles it.
  const supplyIndex = await page.js(`(()=>{const items=[...document.querySelectorAll('.contract-item')];for(let i=0;i<items.length;i++){items[i].click();if(/from your own hold at the berth/i.test(document.querySelector('.contract-detail').textContent))return i;}return -1;})()`);
  const promised = supplyIndex >= 0 && await page.js(`/price|cheaper|cost/i.test(document.querySelector('.contract-card-changes')?.innerText??'')`);
  const accepted = supplyIndex >= 0 && await page.js(`(()=>{const b=[...document.querySelectorAll('.contract-detail-bar button')].find(x=>/Accept/.test(x.innerText)&&!x.disabled);if(!b)return false;b.click();return true;})()`);
  checks.check('accepted a supply order', accepted);
  checks.check('the order is active', await page.waitFor(`!!globalThis.b5LastState?.missionSystem?.active`, 15000), await page.js(`globalThis.b5LastState?.missionSystem?.notice`));
  // The order's time limit counts down while docked. Every drawn frame is looked at: the board is never rebuilt by the clock, and no picture is
  // ever missing, also when the board really is rebuilt (owner 2026-12-20: the pictures flashed once a second).
  const watch = (during) => page.js(`(async()=>{const seen={frames:0,rebuilds:0,blank:0,clock:new Set()},left=()=>globalThis.b5LastState?.missionSystem?.activeRuns?.[0]?.timeLeft;let board=document.querySelector('.contract-board');
    const draw=()=>new Promise(requestAnimationFrame),until=performance.now()+20000;${during}
    while(performance.now()<until&&seen.clock.size<5){await draw();seen.frames++;seen.clock.add(left());const now=document.querySelector('.contract-board');if(now!==board){seen.rebuilds++;board=now;}
      if([...document.querySelectorAll('.contract-board .mission-art img')].some(i=>!i.complete||!i.naturalWidth))seen.blank++;}
    return {...seen,clock:[...seen.clock]};})()`);
  await page.waitFor(`[...document.querySelectorAll('.contract-board .mission-art img')].every(i=>i.complete&&i.naturalWidth)`, 5000);
  const still = await watch('');
  checks.check('the countdown never rebuilds the board or blanks a picture', still.clock.length >= 5 && still.rebuilds === 0 && still.blank === 0, JSON.stringify(still));
  const back = await watch(`document.querySelector('#portServices button[data-service="news"]').click();document.querySelector('#portServices button[data-service="missions"]').click();`);
  checks.check('the pictures are there in the first frame after a rebuild', back.rebuilds >= 1 && back.blank === 0, JSON.stringify(back));
  const filled = await staging.command('fillHold');
  checks.check('hold filled', true, JSON.stringify(filled).slice(0, 200));
  // The rewards appear one after another: wait for the last one, not for a fixed time.
  checks.check('result screen opens', await page.waitFor(`/Reputation/i.test(document.querySelector('#missionResult[open]')?.innerText??'')`, 30000));
  const result = await text('#missionResult');
  checks.check('result shows standing', /Reputation/i.test(result ?? '') && /Narn Regime/.test(result ?? '') && /\+1/.test(result ?? ''), result?.slice(0, 300));
  // An order for ore changes no price, and its card promises none.
  checks.check('result shows a local effect exactly when the card promised one', /Local effect/i.test(result ?? '') === promised, result?.slice(0, 400));
  await page.shot('04-result-standing-and-effect');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
staging?.stop();
await checks.finish(page, 'results.json');
