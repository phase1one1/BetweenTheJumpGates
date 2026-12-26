// Chapter check (mission design plan 9a "Live browser checks"): the steps every chapter script repeats for each of its missions.
// Part of the browser test harness (edge.mjs, host.mjs, bot.mjs). Windows side, imported by tools/validation/chapterN-edge.mjs; the
// staging host is tools/validation/chapter-host.mjs (real missions, real venue, real scenes; it only moves the pilot and stages the
// outcome of a fight that the sim sweeps already fly).
//
//   const c = chapterSteps(page, staging, checks);
//   await c.dock('epsilon', 'station');                         // staging: dock the pilot (a berth the player already reached)
//   await c.approach({missionId, by, approach});                // open the bar tab, be approached (bar/broker) or talk to the person
//   await c.accept(missionId);                                  // Accept in the conversation; the first scene opens (no Journal)
//   await c.choose('carry');                                    // answer the open landing scene (or a comms scene)
//   await c.fly('new_harbor', 'harbor');                        // depart, fly in through the real controls and dock: a flight objective
//   await c.stage('finish');                                    // staging: complete the current fight node (ward to its destination)
//   const text = await c.result();                              // the full-screen reward summary opens; returns its text
//   await c.shot('01-approach');                                // a screenshot, scrolled to the top of the port
// Every step records PASS/FAIL in `checks`. Call botOn(page,false) is handled here: the bot filter drops the page's own clicks.
import {sleep} from './edge.mjs';
import {botInput, botOn, flyTo} from './bot.mjs';

export function chapterSteps(page, staging, checks) {
  const text = (selector) => page.js(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? null`);
  const journalOpen = () => page.js(`!!document.querySelector('#campaignJournal')?.open`);
  const docked = () => page.waitFor(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`, 30000);
  const sceneOpen = (ms = 20000) => page.waitForSelector('#missionDock .mission-scene-card', ms, {visible: true});
  const steps = {
    text,
    async status() { return (await staging.command('status', {}))?.state; },
    async dock(systemId, siteId, label = 'docked at ' + systemId + '/' + siteId) {
      await botOn(page, false);
      await staging.command('dock', {systemId, siteId});
      checks.check(label, await page.waitFor(`(()=>{const p=globalThis.b5LastState?.pilots?.find(p=>p.account);return !!p?.docked&&p.portId===${JSON.stringify(siteId)};})()`, 20000));
      await sleep(1200);
    },
    async approach({missionId, by, approach}) {
      await botOn(page, false);
      const tab = await page.js(`[...document.querySelectorAll('#portServices button')].find(b=>b.dataset.service==='bar')?.innerText`);
      checks.check(missionId + ': the bar tab says someone wants a word', /wants a word|looking for you/i.test(tab ?? ''), tab);
      await page.click('#portServices button[data-service="bar"]');
      if (approach === 'person') {
        const marked = await page.waitFor(`[...document.querySelectorAll('.social-roster button.wants-word')].some(b=>b.innerText.includes(${JSON.stringify(by)}))`, 10000);
        checks.check(missionId + ': ' + by + ' is marked "wants a word"', marked);
        await page.js(`[...document.querySelectorAll('.social-roster button.wants-word')].find(b=>b.innerText.includes(${JSON.stringify(by)}))?.click()`);
      } else {
        // Two people may want to walk up in one venue; "Not now" sends the first away (it stays marked) and the next one walks up.
        // Someone already sent away this session does not walk up again; talking to them in the roster (marked) opens the offer.
        let walked = false;
        for (let turn = 0; turn < 3; turn++) {
          if (!await page.waitForSelector('.social-approach:not([hidden])', 6000, {visible: true})) break;
          if ((await text('.social-approach'))?.includes(by)) { walked = true; break; }
          await page.click('[data-venue-control="not-now"]');
          await sleep(600);
        }
        if (walked) {
          checks.check(missionId + ': ' + by + ' walks up', true, await text('.social-approach'));
          await page.click('[data-venue-control="listen"]');
        } else {
          const marked = await page.waitFor(`[...document.querySelectorAll('.social-roster button.wants-word')].some(b=>b.innerText.includes(${JSON.stringify(by)}))`, 10000);
          checks.check(missionId + ': ' + by + ' (sent away earlier with Not now) is still marked "wants a word"', marked);
          await page.js(`[...document.querySelectorAll('.social-roster button.wants-word')].find(b=>b.innerText.includes(${JSON.stringify(by)}))?.click()`);
        }
      }
      checks.check(missionId + ': the offer opens in the conversation', await page.waitForSelector('.social-offers .mission-offer', 10000, {visible: true}));
      await page.js(`document.querySelector('#portScroll')&&(document.querySelector('#portScroll').scrollTop=0)`);
      await sleep(400);
    },
    // `answered`: the opening scene has one answer, so the offer card carries it and accepting goes straight on (mission-offers.mjs).
    async accept(missionId, {answered = false} = {}) {
      checks.check(missionId + ': accepted in the venue', await page.click(`[data-mission-control="${missionId}:accept:${missionId}"]`));
      if (answered) checks.check(missionId + ': the offer carried the opening scene, and the Journal stays shut', !(await journalOpen()));
      else checks.check(missionId + ': the first scene opens without the Journal', await sceneOpen(15000) && !(await journalOpen()));
      await page.js(`document.querySelector('#portScroll')&&(document.querySelector('#portScroll').scrollTop=0)`);
      await sleep(400);
    },
    async sceneHas(choiceIds, label, {comms = false} = {}) {
      const root = comms ? '.mission-hail' : '#missionDock';
      if (comms) await page.waitForSelector('.mission-hail .mission-scene-card', 20000, {visible: true});
      const options = await page.js(`[...document.querySelectorAll('${root} .mission-scene-card button')].map(b=>b.dataset.missionControl)`);
      checks.check(label ?? 'the scene offers ' + choiceIds.join(', '), choiceIds.every((id) => options?.some((control) => control?.endsWith(':choice:' + id))), JSON.stringify(options));
    },
    // A landing scene opens on the landing screen; a comms scene ({comms:true}) opens as the in-flight hail panel.
    async choose(choiceId, {label, comms = false} = {}) {
      await botOn(page, false);
      const root = comms ? '.mission-hail' : '#missionDock';
      checks.check(label ?? (comms ? 'comms scene open for ' : 'scene open for ') + choiceId, comms ? await page.waitForSelector('.mission-hail .mission-scene-card', 20000, {visible: true}) : await sceneOpen());
      const done = await page.click(`${root} [data-mission-control$=":choice:${choiceId}"]`);
      checks.check('chose ' + choiceId, done);
      await sleep(900);
    },
    async fly(systemId, siteId, {range = 1500, shot} = {}) {
      await botOn(page, false);
      if (await page.js(`!!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`)) { await page.clickText('Request departure'); await sleep(1500); }
      await staging.command('near', {systemId, siteId, range});
      await sleep(1500);
      const pick = (state) => state.sites.find((site) => site.id === siteId);
      // An optional in-flight frame a few seconds into the approach.
      let arrived = false;
      if (shot) { arrived = await flyTo(page, pick, 3500); if (!arrived) await page.shot(shot); }
      if (!arrived) arrived = await flyTo(page, pick, 120000);
      checks.check('flew to ' + systemId + '/' + siteId + ' through the real controls', arrived);
      if (!arrived) {
        await page.shot('failed-approach-' + siteId);
        const recovered = await page.js("document.querySelector('#recoveryReceipt')?.open === true");
        throw new Error('Approach to ' + systemId + '/' + siteId + (recovered ? ' ended in pilot recovery' : ' timed out'));
      }
      await botInput(page, {interact: true});
      const landed = await docked();
      checks.check('docked at ' + systemId + '/' + siteId, landed);
      if (!landed) throw new Error('Docking failed at ' + systemId + '/' + siteId);
      await botOn(page, false);
      await sleep(1200);
    },
    async stage(name, extra = {}) {
      const answer = await staging.command(name, extra);
      checks.check('staged ' + name, answer?.outcome?.ok === true, JSON.stringify(answer?.outcome));
      await sleep(1500);
      return answer;
    },
    async result(label) {
      const open = await page.waitFor(`document.querySelector('dialog#missionResult')?.open===true`, 25000);
      checks.check((label ?? 'mission') + ': the reward summary opens full screen', open);
      const body = await text('dialog#missionResult');
      await page.js(`document.querySelector('#missionResult')&&(document.querySelector('#missionResult').scrollTop=0)`);
      await sleep(500);
      return body ?? '';
    },
    async closeResult() {
      await page.click('#missionResult .mission-result-continue');
      checks.check('reward summary closes', await page.waitFor(`!document.querySelector('#missionResult').open`, 5000));
      await sleep(600);
    },
    async shot(name) {
      await page.js(`document.querySelector('#portScroll')&&(document.querySelector('#portScroll').scrollTop=0)`);
      await sleep(300);
      return page.shot(name);
    },
  };
  return steps;
}
