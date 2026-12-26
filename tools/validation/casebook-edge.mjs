// Headless Edge check of gossip cases (spec 11.8) at 1280x720: clues heard at two bars, the Word tab, a wrong answer with its warning, and an
// answer said to a person. Two made-up cases (packages/sim/venue-case-support.mjs), the real game around them.
// Usage: node tools/validation/casebook-edge.mjs <port> [outDir]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {chapterSteps} from './lib/chapter.mjs';
import {wordSteps} from './lib/word.mjs';
import {fixtureCases} from '../../packages/sim/venue-case-support.mjs';

const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/casebook');
const secrets = [], checks = createChecks(secrets), {check} = checks, q = JSON.stringify;
const clueOf = (id) => fixtureCases.flatMap((entry) => entry.clues).find((row) => row.id === id);
let page, staging;
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/casebook-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'casebook', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const c = chapterSteps(page, staging, checks);
  check('joined', await joinAsPilot(page, staging.url, 'Casebook'));
  await staging.command('cases');
  const word = wordSteps(page, c, checks);
  const hear = async (id) => {
    const clue = clueOf(id);
    await word.talk(clue.from);
    check(id + ': can be asked', await word.press('.social-word-ask', clue.ask));
    check(id + ': answered', await word.says(clue.words));
  };
  const openCasebook = async () => {
    await page.js(`document.querySelector('.social-close')?.click()`);
    await page.click('#openStory');
    check('the Word tab is there', await page.waitFor(`(()=>{const t=document.querySelector('[data-journal-tab="word"]');return !!t&&!t.hidden;})()`, 8000));
    await page.js(`document.querySelector('[data-journal-tab="word"]').click()`);
    await sleep(600);
  };
  const shuts = () => page.js(`document.querySelector('#campaignJournal')?.close()`);
  const see = (text) => page.waitFor(`document.querySelector('#journalPage')?.innerText.includes(${q(text)})`, 8000);

  await c.dock('epsilon', 'station');
  await word.bar();
  await hear('yard-heading');
  await openCasebook();
  check('one clue: not enough yet, and nothing to pick', await see('You haven’t heard enough') && await page.js(`!document.querySelector('#journalPage .case-answer')`));
  await shuts();
  await c.dock('wayfarer', 'wayfarer-port');
  await word.bar();
  await hear('yard-fuel');
  await openCasebook();
  check('two clues, the question and the picks', await see('Where is the yard?'));
  await page.shot('01-casebook-clues');
  // The search is typed with real keys, and Enter takes the only match.
  await page.js(`document.querySelector('#journalPage .case-pick-head input').focus()`);
  await page.type('#journalPage .case-pick-head input', 'brak');
  await sleep(300);
  check('the search leaves one system', await page.js(`[...document.querySelectorAll('#journalPage .case-options button')].filter(b=>b.offsetParent).map(b=>b.innerText).join()`) === 'Brakir');
  await page.js(`[...document.querySelectorAll('#journalPage .case-options button')].find(b=>b.offsetParent).click()`);
  await page.js(`document.querySelector('#journalPage .case-commit').scrollIntoView({block:'end'})`);
  await sleep(300);
  await page.shot('02-commit-warning');
  await page.js(`document.querySelector('#journalPage .case-commit button').click()`);
  check('a wrong answer says so', await see('You were wrong: Brakir'));
  await page.js(`document.querySelector('#journalPage .case-result').scrollIntoView({block:'center'})`);
  await sleep(300);
  await page.shot('03-wrong-answer');
  check('the page never names the right place', !(await page.js(`document.querySelector('#journalPage').innerText`)).includes('Zagros'));
  const raw = await page.js(`JSON.stringify(globalThis.b5LastState?.missionSystem?.word?.cases ?? null)`);
  check('nor does what the server sent', !!raw && raw !== 'null' && !/zagros|"right"|"needs"/i.test(raw));
  await shuts();

  await c.dock('epsilon', 'surface');
  await word.bar();
  await hear('word-first');
  await hear('word-second');
  await c.dock('epsilon', 'station');
  await word.bar();
  await word.talk('Daro Sek');
  check('the conversation has the answer card', await page.waitForSelector('.social-case .case-answer', 8000, {visible: true}));
  await page.shot('04-conversation-answer');
  await page.js(`(()=>{const groups=[...document.querySelectorAll('.social-case .case-pick')];const pick=(g,t)=>[...g.querySelectorAll('button')].find(b=>b.innerText.includes(t)).click();pick(groups[0],'rained');pick(groups[1],'boots');})()`);
  await page.js(`document.querySelector('.social-case .case-commit').scrollIntoView({block:'end'})`);
  await sleep(300);
  await page.shot('05-conversation-commit');
  await page.js(`document.querySelector('.social-case .case-commit button').click()`);
  check('he answers', await word.says('Is that a riddle?'));
  await sleep(300);
  await page.shot('06-conversation-wrong');
  check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) {
  check('script ran to the end', false, String(error?.stack ?? error));
  try { await page?.shot('error'); } catch {}
} finally {
  try { await staging?.stop(); }
  finally {
    if (page) await checks.finish(page, join(outDir, 'results.json'));
    else process.exitCode = 1;
  }
}
