// Headless Edge check: word of mouth, chapters 2 to 5, at 1280x720 on the chapter staging host with real content.
// Driven by the catalogue: in each stage of a chapter the pilot visits every regular who has something to say, hears it, opens "Why does
// that matter?", reads the gate recorder for a conflicting pair, sees every taker's card, tells one of them, and reads the Journal.
// A piece nobody could be asked about, or a taker who never showed a card, fails.
// Usage: node tools/validation/word-of-mouth-seasons-edge.mjs <port> [outDir] [chapter,chapter]
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {BOT_HOOK} from './lib/bot.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
import {chapterSteps} from './lib/chapter.mjs';
import {wordSteps} from './lib/word.mjs';
import {wordStages} from './lib/word-stages.mjs';
import {venueWord, wordThreads, primers} from '../../content/systems/venue-word.mjs';
import {whereIs} from '../../packages/sim/venue-word-where.mjs';

const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/word-of-mouth-seasons');
const chapters = (process.argv[4] ?? '2,3,4,5').split(',').map(Number);
const secrets = [], checks = createChecks(secrets), {check} = checks;
const q = JSON.stringify;
let page, staging;
try {
  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/chapter-host.mjs', port: base, staticRoot: root, controlDir: join(outDir, 'control'), timeoutMs: 240000});
  secrets.push(...staging.secrets);
  page = await launchEdge({name: 'word-seasons', outDir, width: 1280, height: 720, hooks: [BOT_HOOK]});
  const c = chapterSteps(page, staging, checks);
  check('joined', await joinAsPilot(page, staging.url, 'Word of mouth'));
  const word = wordSteps(page, c, checks);
  let at = null;
  const visit = async (portId, systemId) => {if (at !== portId) {await c.dock(systemId, portId); at = portId;} else await page.js(`document.querySelector('.social-close')?.click()`); await word.bar();};
  // Everything on offer at this venue, as the server sends it: what the player could click right now.
  // What the conversation shows, so a missing answer can be told apart from a closed or rebuilt one.
  const shown = () => page.js(`({speaker:document.querySelector('.social-dialogue')?.offsetParent?document.querySelector('.social-dialogue').innerText.slice(0,300):null,word:document.querySelector('.social-word')?.innerText.slice(0,700)??null})`);
  const inRoom = (name) => page.js(`[...document.querySelectorAll('.social-roster button')].some(b=>b.innerText.includes(${q(name)}))`);

  for (const chapter of chapters) {
    const ids = new Set((await import(`../../content/systems/word/ch${chapter}.mjs`)).venueWord.map((row) => row.id));
    const mine = venueWord.filter((row) => ids.has(row.id)), asked = primers.filter((row) => !row.years || row.years[0] === 2257 + chapter);
    const thread = wordThreads[0].chapters.find((row) => row.chapter === chapter);
    const heard = new Set(), explained = new Set(), cards = new Set(), told = new Set();
    for (const stage of wordStages[chapter]) {
      await staging.command('chapter', stage.state);
      at = null;
      // ---- hear ----
      const tellers = [...new Set([...mine.filter((row) => !heard.has(row.id)), ...asked.filter((row) => !explained.has(row.id))].map((row) => row.from))];
      for (const from of tellers) {
        const where = whereIs(from);
        if (!where) {check(`${from} has one port`, false); continue;}
        await visit(where.portId, where.systemId);
        if (!await inRoom(from)) continue;
        await word.talk(from);
        for (const row of mine.filter((row) => row.from === from && !heard.has(row.id))) {
          if (!await page.js(`[...document.querySelectorAll('.social-word-ask')].some(b=>b.innerText.includes(${q(row.ask)}))`)) continue;
          await word.press('.social-word-ask', row.ask);
          const answered = await word.says(row.text);
          check(`${row.id}: answered`, answered, answered ? undefined : q(await shown()));
          check(`${row.id}: explained`, await word.press('.social-word-why', 'Why does that matter?') && await word.says(row.why));
          heard.add(row.id);
        }
        for (const row of asked.filter((row) => row.from === from && !explained.has(row.id))) {
          if (await word.press('.social-word-primer', row.ask)) {check(`${row.id}: explained`, await word.says(row.text)); explained.add(row.id);}
        }
      }
      // ---- settle ----
      const pair = mine.filter((row) => row.conflict && heard.has(row.id) && heard.has(row.conflict));
      const truth = pair.find((row) => row.settle.truth);
      if (truth && !told.has('settled')) {
        await word.journal(`ch${chapter}-two-stories`, ['Two stories']);
        const gate = (await staging.command('gateOf', {systemId: truth.settle.systemId}))?.outcome?.result;
        await staging.command('point', {systemId: truth.settle.systemId, position: [gate.x + 500, gate.y, gate.z - 400]});
        at = null;
        check(`${truth.id}: the recorder answers`, await page.waitFor(`document.body.innerText.includes(${q(truth.settle.hail.slice(0, 50))})`, 25000));
        await page.shot(`ch${chapter}-recorder`);
        told.add('settled');
      }
      // ---- every taker's card, then tell the last one ----
      const rows = [...mine.filter((row) => heard.has(row.id) && row.tell).map((row) => ({key: row.id, tell: row.tell})),
        ...(thread && mine.filter((row) => row.thread).every((row) => heard.has(row.id)) ? [{key: 'missing-ships:' + chapter, tell: thread.tell}] : [])];
      for (const row of rows) {
        if (told.has(row.key)) continue;
        let last = null;
        for (const taker of row.tell) {
          const where = whereIs(taker.to);
          await visit(where.portId, where.systemId);
          if (!await inRoom(taker.to)) continue;
          await word.talk(taker.to);
          const card = await page.js(`[...document.querySelectorAll('.social-word-tell')].find(e=>e.innerText.includes(${q(taker.label)}))?.innerText ?? null`);
          if (!card) continue;
          check(`${row.key} -> ${taker.to}: the card says who, what you get and any cost`, card.includes(taker.wants) && /You get/.test(card) && (!taker.leak || card.includes(taker.leak.text)), card);
          cards.add(row.key + '>' + taker.to);
          last = taker;
        }
        if (last) {
          await page.js(`[...document.querySelectorAll('.social-word-tell')].find(e=>e.innerText.includes(${q(last.label)}))?.scrollIntoView({block:'center'})`);
          await sleep(250);
          if (last.leak || row.key.startsWith('missing')) await page.shot(`ch${chapter}-tell-${row.key.replace(':', '-')}`);
          await word.press('.social-word-tell-button', last.label);
          check(`${row.key}: told ${last.to}`, await page.waitForSelector('.social-word-reply', 8000, {visible: true}) && await word.says(last.reply));
          told.add(row.key);
        }
      }
    }
    for (const row of mine) check(`${row.id}: could be heard in chapter ${chapter}`, heard.has(row.id));
    for (const row of mine) for (const taker of row.tell ?? []) check(`${row.id}: ${taker.to} could be told`, cards.has(row.id + '>' + taker.to));
    for (const taker of thread?.tell ?? []) if (!taker.years || taker.years[0] <= 2257 + chapter) check(`missing ships ${chapter}: ${taker.to} could be told`, cards.has('missing-ships:' + chapter + '>' + taker.to));
    const book = await word.journal(`ch${chapter}-journal`, ['The missing ships']);
    check(`chapter ${chapter}: no raw ids or placeholders in the Journal`, !/undefined|\[object|[{}]|_port/.test(book), book.slice(0, 600));
  }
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
