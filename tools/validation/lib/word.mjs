// What a player clicks for word of mouth (docs/plans/word-of-mouth.md): the bar, a person, a question, "Why does that matter?", telling
// somebody, and the Journal's Word page. Shared by word-of-mouth-edge.mjs (chapter 1) and word-of-mouth-seasons-edge.mjs (chapters 2 to 5).
import {sleep} from './edge.mjs';
import {venueWord} from '../../../content/systems/venue-word.mjs';

const q = JSON.stringify;
export const piece = (id) => venueWord.find((row) => row.id === id);
export function wordSteps(page, c, {check}) {
  const bar = async () => {
    await page.click('#portServices button[data-service="bar"]');
    await page.waitForSelector('.social-roster', 10000, {visible: true});
    await sleep(500);
    await page.js(`document.querySelector('.social-approach:not([hidden]) [data-venue-control="not-now"]')?.click()`);
    await sleep(300);
  };
  const talk = async (name) => {
    const there = await page.waitFor(`[...document.querySelectorAll('.social-roster button')].some(b=>b.innerText.includes(${q(name)}))`, 8000);
    check('in the room: ' + name, there);
    await page.js(`[...document.querySelectorAll('.social-roster button')].find(b=>b.innerText.includes(${q(name)}))?.click()`);
    await page.waitForSelector('.social-dialogue', 8000, {visible: true});
    await sleep(500);
  };
  const press = (selector, label) => page.js(`(()=>{const b=[...document.querySelectorAll(${q(selector)})].find(b=>b.innerText.includes(${q(label)}));b?.scrollIntoView({block:'center'});b?.click();return !!b;})()`);
  const says = (text, ms = 8000) => page.waitFor(`document.querySelector('.social-word')?.innerText.includes(${q(text.slice(0, 60))})`, ms);
  const hear = async (id, shot) => {
    const row = piece(id);
    await talk(row.from);
    check(id + ': can be asked', await press('.social-word-ask', row.ask));
    check(id + ': answered', await says(row.text));
    check(id + ': "Why does that matter?" explains', await press('.social-word-why', 'Why does that matter?') && await says(row.why));
    if (shot) { await page.js(`document.querySelector('.social-word-explain')?.scrollIntoView({block:'center'})`); await sleep(300); await page.shot(shot); }
  };
  const tell = async (label, to, shot) => {
    await talk(to);
    const card = await page.js(`[...document.querySelectorAll('.social-word-tell')].find(e=>e.innerText.includes(${q(label)}))?.innerText ?? null`);
    check('tell card: ' + label, !!card && /You get|Cost/.test(card), card);
    if (shot) { await page.js(`[...document.querySelectorAll('.social-word-tell')].find(e=>e.innerText.includes(${q(label)}))?.scrollIntoView({block:'center'})`); await sleep(300); await page.shot(shot + '-before'); }
    await press('.social-word-tell-button', label);
    check('told: ' + label, await page.waitForSelector('.social-word-reply', 8000, {visible: true}));
    if (shot) { await page.js(`document.querySelector('.social-word-reply')?.scrollIntoView({block:'center'})`); await sleep(300); await page.shot(shot + '-after'); }
  };
  const journal = async (shot, expect = []) => {
    await page.js(`document.querySelector('.social-close')?.click()`);
    await page.click('#openStory');
    await page.js(`document.querySelector('[data-journal-tab="word"]')?.click()`);
    await sleep(700);
    const body = await c.text('#journalPage');
    for (const text of expect) check('Journal shows: ' + text.slice(0, 50), body?.includes(text), body?.slice(0, 400));
    await page.shot(shot);
    await page.js(`document.querySelector('#campaignJournal')?.close()`);
    return body ?? '';
  };
  return {bar, talk, press, says, hear, tell, journal};
}
