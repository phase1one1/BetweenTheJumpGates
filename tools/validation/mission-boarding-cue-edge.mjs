// Desktop smoke test from a staged disabled courier to a real boarding order and manifest scene.
// Usage: node tools/validation/mission-boarding-cue-edge.mjs <test port> [outDir]
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createChecks,launchEdge} from './lib/edge.mjs';
import {buildClient,joinAsPilot,startStagingHost} from './lib/host.mjs';

const port=Number(process.argv[2]);
assert.ok(Number.isInteger(port)&&port>0&&port!==2644,'Supply a disposable test port.');
const outDir=resolve(process.argv[3]??'.tmp/mission-boarding-cue');
mkdirSync(outDir,{recursive:true});
const secrets=[],checks=createChecks(secrets);
let page,host;
try{
  const staticRoot=await buildClient(join(outDir,'client'));
  host=await startStagingHost({script:'tools/validation/mission-boarding-cue-host.mjs',port,staticRoot,controlDir:join(outDir,'control')});
  secrets.push(...host.secrets);
  page=await launchEdge({name:'mission-boarding-cue',outDir,width:1280,height:720});
  assert.ok(await joinAsPilot(page,host.url,'Boarding cue',{focus:false}));
  const stage=await host.command('stage');
  assert.equal(stage.state?.boardingState,'disabled',stage.outcome.error);
  assert.ok(await page.waitFor("b5LastState?.systemId === 'riftwatch'"),'Sector 14 state never arrived');
  await page.js("document.querySelector('#space').focus()");
  await page.tap('KeyY');
  assert.ok(await page.waitFor("document.querySelector('#targetCard').dataset.disabled === 'true' && /Ledger Nine/.test(document.querySelector('#targetCard').innerText)"),'Ledger Nine was not selected');
  const cue=await page.js("document.querySelector('#targetBoarding').innerText");
  checks.check('The selected courier shows the disabled state and a cease-fire boarding cue',/Wing objective.*Cease fire.*send a boarding team/i.test(cue),cue);
  const law=await page.js("document.querySelector('#flightLaw').innerText");
  checks.check('Boarding panel explains chance, hold time and self-destruct risk',/\d+% chance.*hold 4 s.*one attempt.*self-destructs, \d+ s to get clear/i.test(law),law.match(/\d+% chance[^\n]*/i)?.[0]);
  checks.check('The 3D target model shows inside the open boarding panel, with its window cut',await page.waitFor("(()=>{const law=document.querySelector('#flightLaw'),model=document.querySelector('#targetModel');if(!law||!model||!law.contains(model))return false;const r=model.getBoundingClientRect(),box=law.getBoundingClientRect();return r.width>100&&r.height>70&&r.left>=box.left&&r.right<=box.right&&r.bottom<=Math.min(box.bottom,innerHeight)&&parseFloat(law.style.getPropertyValue('--hw'))>0;})()"));
  await page.shot('01-disabled-courier');
  assert.ok(await page.clickText('Send boarding team'),'Could not send the boarding team');
  checks.check('Clicking Send boarding team starts timed boarding',await page.waitFor("!document.querySelector('#flightLaw progress')?.hidden && !!document.querySelector('#flightLaw progress')"));
  await page.shot('02-breach-underway');
  checks.check('Successful breach opens the loot dialog',await page.waitFor("[...document.querySelectorAll('dialog[open]')].some(dialog=>/Aboard Courier Ledger Nine/.test(dialog.innerText))",12000));
  await page.shot('03-loot-before-manifest');
  checks.check('After the breach the 3D model returns to the Target lock card',await page.waitFor("document.querySelector('#targetInstrument')?.contains(document.querySelector('#targetModel'))"));
  assert.ok(await page.clickText('Leave remaining aboard'),'Could not leave the loot aboard');
  checks.check('The manifest scene is visible after closing the loot dialog',await page.waitFor("!document.querySelector('dialog[open]') && /People in the hold/i.test(document.querySelector('.mission-hail .mission-scene-card')?.innerText??'')",12000));
  const after=await host.command('report');
  checks.check('Production boarding advanced the mission to the manifest',after.state?.boardingState==='plundered'&&after.state?.node==='seized',JSON.stringify(after.state));
  await page.shot('04-manifest');
  checks.check('No browser errors',page.errors.length===0,page.errors[0]);
}catch(error){
  checks.check('Desktop boarding check reached its assertions',false,String(error?.stack??error));
}finally{
  try{await host?.stop();}
  finally{await checks.finish(page,join(outDir,'results.json'));}
}
