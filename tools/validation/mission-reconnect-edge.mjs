// Usage: node tools/validation/mission-reconnect-edge.mjs <unused-test-port> [outDir]
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createChecks,launchEdge,sleep} from './lib/edge.mjs';
import {buildClient,joinAsPilot,startStagingHost} from './lib/host.mjs';
import {botInput} from './lib/bot.mjs';

const port=Number(process.argv[2]),outDir=resolve(process.argv[3]??'.tmp/mission-reconnect');
assert.ok(Number.isInteger(port)&&port>0&&port!==2644,'Supply a disposable test port.');
mkdirSync(outDir,{recursive:true});
const secrets=[],checks=createChecks(secrets);
let lead,wing,host;
const observeTransport=`(()=>{
  window.WebSocket=new Proxy(window.WebSocket,{construct(type,args){
    const socket=Reflect.construct(type,args);
    if(socket.url.includes('/game/'))window.testFlightSocket=socket;
    return socket;
  }});
})()`;
const launch=(name,hooks=[])=>launchEdge({name,outDir,width:1280,height:720,hooks});
try{
  const staticRoot=await buildClient(join(outDir,'client'));
  host=await startStagingHost({script:'tools/validation/mission-reconnect-host.mjs',port,staticRoot,controlDir:join(outDir,'control')});
  secrets.push(...host.secrets);
  const command=async name=>{
    const result=await host.command(name);
    assert.ok(result.outcome.ok,result.outcome.error);
    return result.state;
  };
  lead=await launch('mission-reconnect-lead');
  assert.ok(await joinAsPilot(lead,host.url,'Relief lead',{focus:false}));
  wing=await launch('mission-reconnect-wing',[observeTransport]);
  assert.ok(await joinAsPilot(wing,host.url,'Relief wing',{focus:false}));
  const before=await command('stage');
  const own="b5LastState?.pilots?.find(p=>p.account)";
  const active="b5LastState?.missionSystem?.active";
  assert.ok(await wing.waitFor(`${active}?.objectiveType==='escort' && b5LastState?.systemId==='narn'`),'Wing did not acquire the active escort');
  assert.ok(await wing.waitFor('window.testFlightSocket?.readyState===1'),'The browser game socket was not captured');
  await wing.js(`(()=>{
    window.seatBefore=${own}.id;window.targetBefore=${active}.targetId;window.runBefore=${active}.runId;
    window.closedFlightSocket=window.testFlightSocket;
    const link=document.querySelector('#linkStatus');
    const observer=new MutationObserver(()=>{if(!link.hidden){window.sawLinkLoss=true;observer.disconnect();}});
    observer.observe(link,{attributes:true,attributeFilter:['hidden']});
  })()`);
  await command('dropWing');
  checks.check('Wing client displays a real link interruption',await wing.waitFor('window.sawLinkLoss===true',10000));
  assert.ok(await wing.waitFor(`window.testFlightSocket!==window.closedFlightSocket && window.testFlightSocket?.readyState===1 && document.querySelector('#linkStatus').hidden && ${own}?.id===window.seatBefore && ${active}?.runId===window.runBefore && ${active}?.targetId===window.targetBefore`,18000),'Wing did not recover its original seat and convoy target');
  const rejoined=await command('report');
  checks.check('Wing reconnects to the same seat and active convoy',rejoined.wingOnline&&rejoined.node==='escort');
  await wing.shot('01-wing-restored');
  await command('prepareSettlement');
  assert.ok(await lead.waitForSelector('#missionDock [data-mission-control$=":choice:stay"]',10000,{visible:true}),'Lead lacks the closing relay action');
  assert.ok(await lead.click('#missionDock [data-mission-control$=":choice:stay"]'));
  assert.ok(await wing.waitFor(`/Land at Cutter Anchorage/.test(${active}?.next??'')`,10000),'Wing is missing the pending berth cue');
  const pending=await command('report');
  checks.check('Reconnected wing receives the berth cue and no early pay',pending.stage==='success'&&!pending.wingDocked&&pending.wingCredits===before.wingCredits&&pending.wingReceipts===0);
  await wing.shot('02-collection-pending');
  await botInput(wing,{interact:true,brake:true});
  assert.ok(await wing.waitFor(`${own}?.docked===true`,10000),'Wing did not dock through the normal flight input');
  assert.ok(await wing.waitFor("/420 cr/.test(document.querySelector('#missionResult[open]')?.innerText??'')",10000),'Wing did not see the 420 cr receipt');
  await sleep(1200);
  const paid=await command('report');
  checks.check('Wing is paid 420 cr once after docking',paid.wingCredits-before.wingCredits===420&&paid.wingReceipts===1,JSON.stringify(paid));
  await wing.shot('03-late-settlement');
  checks.check('No browser errors',lead.errors.length===0&&wing.errors.length===0,[...lead.errors,...wing.errors].join('\n'));
}catch(error){
  checks.check('Reconnect scenario reached its assertions',false,String(error?.stack??error));
  if(wing) await wing.shot('failure').catch(()=>{});
}finally{
  try{await host?.stop();}
  finally{
    try{await lead?.close();}
    finally{await checks.finish(wing,join(outDir,'results.json'));}
  }
}
