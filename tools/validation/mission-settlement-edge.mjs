// Prior story and the encounter are staged at the disabled-courier combat boundary;
// boarding, all return travel and docking, and settlement use the actual client.
// Usage: node tools/validation/mission-settlement-edge.mjs 3871 [output-directory]
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createChecks,launchEdge,sleep} from './lib/edge.mjs';
import {buildClient,joinAsPilot,startStagingHost} from './lib/host.mjs';
import {BOT_HOOK,botInput,botOn,flyTo,gameState} from './lib/bot.mjs';

const port=Number(process.argv[2]);
assert.ok(Number.isInteger(port)&&port>0&&port<=65535&&port!==2644,'Supply a disposable test port, never the owner host.');
const outDir=resolve(process.argv[3]??'.tmp/mission-settlement');
mkdirSync(outDir,{recursive:true});
const secrets=[],checks=createChecks(secrets);
let page,host;
const report=()=>host.command('report');
async function navigateToObjective(){
  // The client itself chooses the next gate route from the current mission objective.
  for(let step=0;step<8;step++){
    const st=await gameState(page),active=st?.missionSystem?.active;
    assert.ok(active,'Mission objective missing from client state');
    if(active.objectiveType==='choice') return;
    const local=active.systemId===st.systemId;
    const id=local?(active.siteId||(active.position&&'operation-'+active.runId)):null;
    const pick=s=>{
      if(local)return s.sites.find(site=>site.id===id);
      // main.js uses the local gate as the mission-navigation target. Fail rather
      // than silently choosing one if a region ever offers multiple gates.
      const gates=s.sites.filter(site=>site.kind==='gate');
      assert.equal(gates.length,1,`Ambiguous mission gate in ${s.systemId}`);
      return gates[0];
    };
    const site=pick(st);
    assert.ok(site,`No HUD objective site: ${JSON.stringify({system:st.systemId,active})}`);
    assert.ok(await flyTo(page,pick,240000),`Timed out flying to ${site.name} in ${st.systemId}`);
    // flyTo leaves a high-sequence brake input; release it before gate autopilot.
    await sleep(300); await botInput(page,{}); await sleep(500); await botOn(page,false);
    if(!local){
      const hop=await page.js("document.querySelector('#routeChoice')?.value");
      assert.ok(hop,`HUD did not select a gate route from ${st.systemId}`);
      const expected={riftwatch:'wayfarer',wayfarer:'new_harbor',new_harbor:'epsilon'};
      assert.equal(hop,expected[st.systemId],`Unexpected HUD route from ${st.systemId}`);
      console.log('Requesting HUD-selected jump',st.systemId,'to',hop);
      assert.ok(await page.click('#dock'),'Could not request the HUD-selected gate jump');
      assert.ok(await page.waitFor(`b5LastState?.systemId!==${JSON.stringify(st.systemId)} && !b5LastState?.hyper`,90000),`Jump from ${st.systemId} to ${hop} did not complete`);
      console.log('Jump complete', (await gameState(page)).systemId);
      assert.ok(await page.waitFor("!b5LastState?.missionSystem?.active?.members?.some(m=>m.inTransit)",30000),'Arrival did not finish');
      await sleep(1500);
    }else if(active.objectiveType==='dock'){
      await botInput(page,{interact:true});
      assert.ok(await page.waitFor("!!b5LastState?.pilots?.find(p=>p.account)?.docked",30000),'Docking did not complete');
      await botOn(page,false); await sleep(1500);
    }else{
      // Reaching the marked lane beacon advances the objective on the server.
      assert.ok(await page.waitFor(`b5LastState?.missionSystem?.active?.siteId!==${JSON.stringify(active.siteId)} || b5LastState?.missionSystem?.active?.objectiveType!==${JSON.stringify(active.objectiveType)}`,20000),'Lane beacon did not advance the objective');
    }
  }
  throw new Error('Exceeded eight objective navigation steps');
}
try{
  const root=await buildClient(join(outDir,'client'));
  host=await startStagingHost({script:'tools/validation/mission-settlement-host.mjs',port,staticRoot:root,controlDir:join(outDir,'control')});
  secrets.push(...host.secrets);
  page=await launchEdge({name:'mission-settlement',outDir,width:1280,height:720,hooks:[BOT_HOOK]});
  assert.ok(await joinAsPilot(page,host.url,'Settlement check',{focus:false}));
  const staged=await host.command('stage');
  assert.equal(staged.state?.boardingState,'disabled',staged.outcome.error);
  const before=staged.state.credits;
  assert.ok(await page.waitFor("b5LastState?.systemId === 'riftwatch'"));
  await page.js("document.querySelector('#space').focus()"); await page.tap('KeyY');
  assert.ok(await page.waitFor("document.querySelector('#targetCard').dataset.disabled === 'true' && /Ledger Nine/.test(document.querySelector('#targetCard').innerText)"));
  assert.ok(await page.clickText('Send boarding team'));
  assert.ok(await page.waitFor("[...document.querySelectorAll('dialog[open]')].some(d=>/Aboard Courier Ledger Nine/.test(d.innerText))",15000),'Boarding loot did not open');
  await page.shot('01-boarding-loot');
  const boarded=await report();
  checks.check('Successful real boarding advances to the manifest',boarded.state?.node==='seized'&&boarded.state?.boardingState==='plundered',JSON.stringify(boarded.state));
  checks.check('Ordinary boarding credits recorded separately',Number.isFinite(boarded.state?.credits-before),String(boarded.state?.credits-before));
  assert.ok(await page.clickText('Leave remaining aboard'));
  assert.ok(await page.waitFor("!document.querySelector('dialog[open]') && /People in the hold/i.test(document.querySelector('.mission-hail .mission-scene-card')?.innerText??'')",12000));
  assert.ok(await page.clickText('Bring the manifest home'));
  assert.ok(await page.waitFor("b5LastState?.missionSystem?.active?.objectiveType !== 'choice'",15000));
  await navigateToObjective();
  assert.ok(await page.waitForSelector('#missionDock .mission-scene-card',20000,{visible:true}),'Manifest choice did not open at Babylon 5');
  const pre=await report();
  assert.equal(pre.state.system,'epsilon'); assert.equal(pre.state.node,'manifest');
  await page.shot('02-manifest-choice');
  assert.ok(await page.click('#missionDock [data-mission-control$=":choice:kept"]'));
  assert.ok(await page.waitFor("document.querySelector('#missionResult')?.open===true",25000),'Mission result did not open');
  const receipt=await page.js("document.querySelector('#missionResult').innerText");
  await page.shot('03-settlement-receipt');
  const after=await report(); await sleep(3000); const again=await report();
  checks.check('UI receipt shows 650 credits',/\+650\s*cr/i.test(receipt),receipt);
  checks.check('Mission paid exactly 650 once',after.state.credits-pre.state.credits===650&&after.state.receipts.length===1&&after.state.receipts[0].sharedCredits===650,JSON.stringify({pre:pre.state,after:after.state}));
  checks.check('Payment stays settled',again.state.credits===after.state.credits&&again.state.receipts.length===1,JSON.stringify(again.state));
  checks.check('No browser errors',page.errors.length===0,page.errors[0]);
}catch(error){
  let hud;
  if(page){
    await page.shot('failure-hud');
    hud=await page.js(`(()=>{const p=b5LastState?.pilots?.find(p=>p.account);return {text:document.body.innerText.slice(-6000),state:{system:b5LastState?.systemId,course:b5LastState?.course,hyper:b5LastState?.hyper,pilot:p&&{x:p.x,y:p.y,z:p.z,speed:p.speed,jump:p.jump,gateStage:p.gateStage},active:b5LastState?.missionSystem?.active}}})()`);
  }
  let snapshot; try{snapshot=await report();}catch{}
  checks.check('Actual-client settlement reached its assertions',false,String(error?.stack??error)+' '+JSON.stringify({server:snapshot?.state,hud}));
}finally{
  try{await host?.stop();}finally{await checks.finish(page,join(outDir,'results.json'));}
}
