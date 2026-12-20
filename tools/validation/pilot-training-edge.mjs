import {PILOT_TRAINING_SKILLS,pilotTrainingXpForLevel} from '../../packages/sim/pilot-training.mjs';
import {launchEdge,createChecks,sleep} from './lib/edge.mjs';
import {buildClient,startStagingHost,joinAsPilot} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';

const outDir='.tmp/pilot-training-smoke';let host,page,film;
const checks=createChecks(),c=checks.check;
try{
  const staticRoot=await buildClient(outDir+'/build');
  host=await startStagingHost({script:'tools/validation/pilot-training-host.mjs',port:3741,staticRoot,controlDir:'.tmp/pilot-training-smoke/control'});
  page=await launchEdge({name:'pilot-training-smoke',outDir,width:1280,height:720});
  c('join disposable host',await joinAsPilot(page,host.url,'Training smoke',{focus:false}));
  c('seed level 25 at Babylon 5',(await host.command('seed')).outcome.ok);
  c('docked snapshot with seeded ranks',await page.waitFor(`(()=>{const p=globalThis.b5LastState?.pilots?.find(p=>p.account);return p?.docked&&p.training?.revision===1&&p.training?.ranks?.['active-3']===1})()`,15000));
  c('docked Pilot badge shows the balance',await page.waitFor("document.querySelector('#pilotSkillBadge').textContent==='17'&&!document.querySelector('#pilotSkillBadge').hidden",4000));
  await page.shot('00-docked');
  await page.tap('KeyI');
  c('I opens Pilot Info',await page.waitFor(`document.querySelector('#pilotInformation').open`,8000));
  c('open Skills',await page.click('[data-pilot-page="skills"]'));
  c('level and XP',await page.waitFor(`document.querySelector('.pilot-training')?.innerText.includes('Level 25') && document.querySelector('.pilot-training')?.innerText.includes('${pilotTrainingXpForLevel(25)+25} / ${pilotTrainingXpForLevel(26)} XP')`,8000));
  c('seeded ranks appear',await page.js(`document.querySelector('.pilot-training')?.innerText.includes('17 skill points available · 7 spent')`));
  await page.shot('01-skills');
  let images=0,loaded=true;
  for(const discipline of ['Weapons engineering','Reactor engineering','Rocket engineering','Piloting']){
    await page.js(`Array.from(document.querySelectorAll('.pilot-training-areas button')).find(b=>b.textContent.startsWith(${JSON.stringify(discipline)}))?.click()`);
    await sleep(500);
    const art=await page.js(`Array.from(document.querySelectorAll('.pilot-training-path img')).map(i=>i.complete&&i.naturalWidth>0)`);
    images+=art.length;loaded&&=art.length>0&&art.every(Boolean);
  }
  c('all skill pictures load',loaded&&images===PILOT_TRAINING_SKILLS.length,`loaded ${images} images`);
  await page.js(`Array.from(document.querySelectorAll('.pilot-training-areas button')).find(b=>b.textContent.startsWith('Weapons engineering'))?.click()`);
  c('select Beam alignment',await page.click('[data-training-focus="skill-beam-1"]'));
  c('train one rank and block duplicates while pending',await page.js(`(()=>{
    document.querySelector('[data-training-focus="plus"]').click();
    return document.querySelector('[data-training-focus="plus"]').disabled&&document.querySelector('.pilot-training-notice').textContent.includes('Waiting for training confirmation');
  })()`));
  c('server accepted training',await page.waitFor(`globalThis.b5LastState?.pilots?.find(p=>p.account)?.training?.ranks?.['beam-1']===1`,12000));
  await page.js(`document.querySelector('#pilotInformation').close()`);await sleep(500);await page.tap('KeyI');
  c('reopen Skills persists rank',await page.waitFor(`document.querySelector('[data-training-focus="skill-beam-1"]')?.getAttribute('aria-label').includes('rank 1 of 5')`,8000));
  c('reset confirmation',await page.click('[data-training-focus="reset"]'));
  c('confirmation explains the cost',await page.js(`document.querySelector('.pilot-training').innerText.includes('Use 1 skill reset to return 8 spent points')`));
  await page.shot('02-confirm');
  c('cancel reset',await page.click('[data-training-focus="back"]'));
  c('cancel preserves balances',await page.js(`document.querySelector('.pilot-training').innerText.includes('16 skill points available')&&document.querySelector('.pilot-training').innerText.includes('2 skill resets')`));
  await page.js(`document.querySelector('#pilotInformation').close()`);
  film=await startFilmstrip(page,{outDir:outDir+'/filmstrips-undock',secrets:host.secrets});
  c('undock request',await page.click('#undock'));
  c('flight HUD appears',await page.waitFor(`!document.querySelector('#pilotTrainingHud').hidden`,20000));
  c('left vertical icon strip avoids mission and radar',await page.js(`(()=>{const hud=document.querySelector('#pilotTrainingHud'),r=hud.getBoundingClientRect(),mission=document.querySelector('#assignment').getBoundingClientRect(),radar=document.querySelector('#chaseRadar').getBoundingClientRect();const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;return getComputedStyle(hud).flexDirection==='column'&&r.left<innerWidth*.1&&!overlap(r,mission)&&!overlap(r,radar)})()`));
  c('icons have accessible names and key tooltips',await page.js(`Array.from(document.querySelectorAll('#pilotTrainingHud button')).every(b=>b.querySelector('img')?.naturalWidth>0&&b.getAttribute('aria-label')&&b.title.includes('Num ')&&b.querySelector('.pilot-training-key').textContent.startsWith('Num '))`));
  await film.moment('undock',{after:2});await film.stop();film=null;
  c('two-digit balance fits beside XP in flight',await page.js(`(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect(),badge=document.querySelector('#pilotSkillPoints'),p=rect('#pilotSkillPoints'),xp=rect('#pilotXp'),stores=rect('.chase-stores');
    return document.querySelector('#pilotSkillBadge').hidden&&badge.textContent.includes('16 skill points')&&p.left>xp.right&&p.right<stores.left&&p.width>0&&p.bottom<innerHeight&&rect('.chase-xp-track').width>0;
  })()`));
  await page.shot('03-flight');
  film=await startFilmstrip(page,{outDir:outDir+'/filmstrips-technique',secrets:host.secrets});
  c('request dogfight without target',await page.js(`(()=>{const b=document.querySelectorAll('#pilotTrainingHud button')[1];if(!b||b.disabled)return false;b.click();return true})()`));
  c('rejection visible',await page.waitFor(`!!document.querySelector('.pilot-training-cue')?.textContent`,8000));
  c('request Focused Meditation',await page.js(`(()=>{const b=document.querySelectorAll('#pilotTrainingHud button')[2];if(!b||b.disabled)return false;b.click();return true})()`));
  c('technique activates',await page.waitFor(`globalThis.b5LastState?.pilots?.find(p=>p.account)?.training?.technique?.slot==='focusedMeditation'`,8000));
  c('active icon shows timer and highlight',await page.waitFor(`(()=>{const b=document.querySelector('[data-skill="focusedMeditation"]');return b?.dataset.state==='active'&&/^\\d+s$/.test(b.querySelector('.pilot-training-timer')?.textContent??'')})()`,3000));
  await film.moment('technique activation',{force:true,after:0});await film.stop();film=null;
  await page.shot('04-active');
  await page.tap('KeyI');
  c('in-flight Skills',await page.waitFor(`document.querySelector('#pilotInformation').open&&document.querySelector('.pilot-training')?.innerText.includes('16 skill points')`,4000));
  c('reset enabled once technique ends',await page.waitFor(`document.querySelector('[data-training-focus="reset"]')?.disabled===false`,12000));
  c('reset all',await page.click('[data-training-focus="reset"]'));
  c('confirm',await page.click('[data-training-focus="confirm"]'));
  c('all points returned and one reset consumed',await page.waitFor(`(()=>{
    const p=globalThis.b5LastState?.pilots?.find(p=>p.account);
    return p?.training?.revision===3&&p.training.resets===1&&document.querySelector('#pilotSkillPoints').textContent.includes('24 skill points')&&document.querySelector('#pilotTrainingHud').hidden;
  })()`,6000));
  c('select Piloting',await page.click('[data-training-focus="area-Piloting"]'));
  c('select Cargo Stowage',await page.click('[data-training-focus="skill-cargo-1"]'));
  c('next hold shown',await page.js(`document.querySelector('.pilot-capacity-current')?.textContent.includes('→')`));
  await page.shot('05-capacity');
  c('no page exceptions',page.errors.length===0,page.errors.slice(0,2).join(' | '));
}catch(error){c('smoke script',false,error.message);}
finally{
  if(film)await film.stop();
  if(page)await page.close();
  if(host)host.stop();
}
await checks.finish(null,outDir+'/results.json');
