// Headless Edge check: the venue conversation is one system (apps/client/social-venue.js, venue-word-ui.js), at 1280x720 on the chapter
// staging host with the real projection. Scenes: Sera Imani at the Zócalo after a tip and after a primer; Morden with a tell card showing a
// cost (down-below-clinic); a v1-art regular (the Vega spur); a person with a job offer (the briefing is unchanged).
// Checks: only one answer is visible, a number key asks, Escape leaves, no page scroll, no page errors.
// Usage: node tools/validation/venue-conversation-edge.mjs <port> [outDir] [prebuilt client dir] [--capture] [--size=WxH]
// --size=2000x995 checks another window size.
// --capture only takes the screenshots (for the client from before the change, which has none of the new controls).
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {chapterSteps} from './lib/chapter.mjs';
import {wordSteps} from './lib/word.mjs';

const args = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const capture = process.argv.includes('--capture');
const [width, height] = (process.argv.find((arg) => arg.startsWith('--size='))?.slice(7) ?? '1280x720').split('x').map(Number);
const port = Number(args[0]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(args[1] ?? '.tmp/venue-conversation/after'), prebuilt = args[2];
const secrets = [], checks = createChecks(secrets), {check} = checks;
let page, staging;
try {
  const root = prebuilt ? resolve(prebuilt) : await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'venue-conversation', outDir, width, height, hooks: [BOT_HOOK]});
  const c = chapterSteps(page, staging, checks);
  check('joined', await joinAsPilot(page, staging.url, 'Venue talk'));
  const {bar, talk, press, says, hear} = wordSteps(page, c, checks);
  const leaveFor = (systemId, siteId) => c.dock(systemId, siteId);
  const close = () => page.js(`document.querySelector('.social-close')?.click()`);
  const speechText = () => page.js(`document.querySelector('.social-speech')?.innerText ?? document.querySelector('.social-word-answer')?.innerText ?? ''`);
  // The port screen scrolls inside its own box: the document must not scroll, and with a conversation open neither should the port.
  const portScroll = `(()=>{let e=document.querySelector('.social-layout');while(e&&e!==document.body){if(e.scrollHeight>e.clientHeight+1&&/auto|scroll/.test(getComputedStyle(e).overflowY))return {scroll:e.scrollHeight,client:e.clientHeight};e=e.parentElement;}return null;})()`;
  const noScroll = async (label) => {
    const m = await page.js(`(()=>{const d=document.documentElement;return {scroll:d.scrollHeight,view:innerHeight};})()`);
    check(label + ': no page scroll', m.scroll <= m.view + 1, JSON.stringify(m));
    const p = await page.js(portScroll);
    check(label + ': the port box needs no scroll', p === null, JSON.stringify(p));
  };
  // Screenshots start from the top of the port (the tool's own scrollIntoView calls move it).
  const shot = async (name) => { await page.js(`(()=>{let e=document.querySelector('.social-layout');while(e){e.scrollTop=0;e=e.parentElement;}})()`); await sleep(150); await page.shot(name); };
  // strict: the list must fit (a regular with nothing but questions); otherwise the sizes are only recorded (a lead card above the list scrolls it).
  const fits = (label, strict = true) => page.js(`(()=>{const r=document.querySelector('.social-word-rest');return r?{client:r.clientHeight,scroll:r.scrollHeight}:null;})()`).then((m) => { if (m) check(label + ': the list ' + (strict ? 'fits without its own scroll' : 'scrolls inside its own box if long (info)'), !strict || m.scroll <= m.client + 1, JSON.stringify(m)); });

  // ---- Sera Imani at the Zócalo ----
  await leaveFor('epsilon', 'station');
  await bar();
  await talk('Sera Imani');
  await shot('01-sera-greeting');
  if (!capture) {
    check('one speech area, no second answer area', await page.js(`document.querySelectorAll('.social-speech').length===1&&!document.querySelector('.social-response,.social-topics,.social-greeting')`));
    check('the greeting is in quotes', /^“/.test(await speechText()), await speechText());
    await noScroll('Sera greeting');
    await fits('Sera greeting', false);
    const hints = await page.js(`[...document.querySelectorAll('.social-word-ask kbd')].map(k=>k.innerText).join('')`);
    check('number hints shown', /^123/.test(hints), hints);
    const order = await page.js(`[...document.querySelectorAll('.social-word-ask .social-word-q')].map(b=>b.innerText)`);
    const seen = await page.js(`(()=>{const box=document.querySelector('.social-word-rest').getBoundingClientRect();return [...document.querySelectorAll('.social-word-ask:not(.social-word-primer)')].filter(b=>b.getBoundingClientRect().bottom<=box.bottom).length;})()`);
    check('the first three questions are in view without scrolling', seen >= 3, String(seen));
    await page.js(`globalThis.leaked=[];addEventListener('keydown',e=>globalThis.leaked.push(e.code))`);
    await page.tap('Digit1');
    check('the key does not reach the flight controls', await page.js(`globalThis.leaked.length===0`));
    check('number key 1 asks the first question', await page.waitFor(`/You: /.test(document.querySelector('.social-speech')?.innerText??'')`, 4000), await speechText());
    check('the order did not change while asking', JSON.stringify(order) === JSON.stringify(await page.js(`[...document.querySelectorAll('.social-word-ask .social-word-q')].map(b=>b.innerText)`)));
  }
  check('tip question answers', await press('.social-word-ask', 'Anything worth my time out there?') && await page.waitFor(`(()=>{const t=document.querySelector('.social-word-answer p')?.innerText??'';return t.length>15&&!/[{}]/.test(t);})()`, 8000));
  await sleep(300);
  const tipText = await speechText();
  const go = await page.js(`!!document.querySelector('.social-word-go')`);
  if (!capture) {
    check('the tip is in quotes', /“[^”]+”/.test(tipText), tipText);
    check('a navigate button only when the tip names a place', go === /Navigate to/.test(await page.js(`document.querySelector('.social-speech')?.innerText??''`)));
    if (go) { await page.js(`document.querySelector('.social-word-go')?.click()`); check('course plotted', await page.waitFor(`/Course plotted/.test(document.querySelector('.social-speech')?.innerText??'')`, 4000)); }
    await noScroll('Sera tip');
  }
  await shot('02-sera-tip' + (go ? '-navigate' : '-quiet'));
  if (!capture) { await press('.social-word-ask', 'Busy today?'); check('small talk answers', await says('“Always.')); }
  check('primer answers', await press('.social-word-primer', 'What’s this station actually for?') && await says('“Talking.'));
  await sleep(300);
  if (!capture) {
    const after = await speechText();
    check('only the primer is said now', /Talking/.test(after) && !tipText.split('\n').filter((l) => l.length > 25).some((l) => after.includes(l)), after.slice(0, 160));
    await noScroll('Sera primer');
  }
  await shot('03-sera-primer');
  if (!capture) {
    await page.js(`document.activeElement?.blur?.(); document.body.focus?.()`);
    await page.tap('Escape');
    check('Escape leaves even when focus is outside the conversation', await page.waitFor(`document.querySelector('.social-dialogue')?.hidden===true`, 3000));
    await talk('Sera Imani');
    const reordered = await page.js(`[...document.querySelectorAll('.social-word-ask.heard')].length>0&&[...document.querySelectorAll('.social-word-ask')].findIndex(b=>b.classList.contains('heard'))>=[...document.querySelectorAll('.social-word-ask:not(.heard):not(.social-word-primer)')].length`);
    check('reopened: heard questions sit below the new ones', reordered);
    check('reopened: small talk heard this visit keeps its tick', await page.js(`[...document.querySelectorAll('.social-word-ask.heard')].some(b=>b.innerText.includes('Busy today?'))`));
    await close();
  } else await close();

  // ---- a job offer: the briefing is unchanged ----
  await c.approach({missionId: 'ch1-firing-line', by: 'Mara Venn', approach: 'person'});
  await bar();
  await talk('Mara Venn');
  await sleep(800);
  await shot('04-job-offer');
  if (!capture) check('a job offer still shows its briefing', await page.js(`!!document.querySelector('.social-offers .mission-offer, .social-plate-text')`));
  await close();

  // ---- Morden: a tell card with a cost ----
  await leaveFor('copper_exchange', 'copper_exchange-port');
  await bar();
  await hear('down-below-clinic');
  await leaveFor('epsilon', 'station');
  await bar();
  await talk('Morden');
  await sleep(500);
  const card = await page.js(`document.querySelector('.social-word-tell')?.innerText ?? null`);
  check('Morden’s card states the cost', /Cost\s+.*Psi Corps/s.test(card ?? '') || /Cost:.*Psi Corps/s.test(card ?? ''), card);
  await shot('05-morden-cost');
  if (!capture) { await noScroll('Morden'); check('the card has one button', await page.js(`document.querySelectorAll('.social-word-tell button').length===1`)); }
  await close();

  // ---- a v1-art regular ----
  await leaveFor('meridian_spur', 'spur');
  await bar();
  await page.js(`document.querySelector('.social-roster button')?.click()`);
  await page.waitForSelector('.social-dialogue', 8000, {visible: true});
  await sleep(600);
  await shot('06-v1-regular');
  if (!capture) { await noScroll('v1 regular'); await fits('v1 regular'); }
  await close();
  check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { check('script ran to the end', false, String(error?.stack ?? error)); }
finally { try { await staging?.stop(); } finally { if (page) await checks.finish(page, join(outDir, 'results.json')); } }
