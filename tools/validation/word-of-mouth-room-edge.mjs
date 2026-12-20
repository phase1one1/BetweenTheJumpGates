// Headless Edge check: a venue conversation survives the room being rebuilt around it (apps/client/social-venue.js). Mar’Tesh’s answer about
// the nine makes Keth’Var want to hear it, so Keth’Var walks in; the answer, its button and the keyboard focus must still be there.
// Usage: node tools/validation/word-of-mouth-room-edge.mjs <port> [outDir] [prebuilt client dir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {chapterSteps} from './lib/chapter.mjs';
import {wordSteps, piece} from './lib/word.mjs';
import {wordStages} from './lib/word-stages.mjs';
const port = Number(process.argv[2]), outDir = resolve(process.argv[3] ?? '.tmp/word-of-mouth-room'), prebuilt = process.argv[4];
const secrets = [], checks = createChecks(secrets), {check} = checks;
let page, staging;
try {
  const root = prebuilt ? resolve(prebuilt) : await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'word-room', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const c = chapterSteps(page, staging, checks);
  check('joined', await joinAsPilot(page, staging.url, 'Word room'));
  const word = wordSteps(page, c, checks), row = piece('left-behind');
  const roster = () => page.js(`[...document.querySelectorAll('.social-roster button')].map(b=>b.innerText.replace(/\\n/g,' / ')).join(' | ')`);
  for (const stage of wordStages[4].slice(0, 2)) await staging.command('chapter', stage.state);
  check('session ready', await page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)&&globalThis.b5LastState?.missionSystem?.year===2261`, 30000));
  await c.dock('epsilon', 'station');
  await c.dock('narn', 'narn-port');
  await word.bar();
  // Hear everything Keth’Var has to say, then leave and come back: now they have no reason to be in the room.
  await word.talk('Keth’Var');
  // One list of questions now (the old topics row is gone); a button's label is its .social-word-q text (its number hint is not part of it).
  for (const label of await page.js(`[...document.querySelectorAll('.social-word-ask:not(.social-word-primer) .social-word-q')].map(b=>b.innerText)`)) {
    await page.js(`[...document.querySelectorAll('.social-word-ask .social-word-q')].find(b=>b.innerText===${JSON.stringify(label)})?.closest('button').click()`);
    await sleep(1500);
  }
  await page.js("document.querySelector('.social-close')?.click()");
  await c.dock('epsilon', 'station');
  await c.dock('narn', 'narn-port');
  await word.bar();
  const before = await roster();
  check('Keth’Var is not in the room yet', !before.includes('Keth’Var'), before);
  await word.talk(row.from);
  await word.press('.social-word-ask', row.ask);
  check('answered', await word.says(row.text));
  await sleep(1500);
  const after = await roster();
  check('Keth’Var came in', after.includes('Keth’Var'), after);
  check('the answer is still there', await word.says(row.text, 1500));
  check('"Why does that matter?" works', await word.press('.social-word-why', 'Why does that matter?') && await word.says(row.why));
  check('focus is in the conversation', await page.js(`document.querySelector('.social-dialogue')?.contains(document.activeElement)===true`));
  await page.shot('room');
  check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { check('script ran to the end', false, String(error?.stack ?? error)); }
finally { try { await staging?.stop(); } finally { if (page) await checks.finish(page, join(outDir, 'results.json')); } }
