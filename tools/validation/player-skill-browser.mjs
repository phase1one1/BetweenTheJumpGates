import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {resolve} from 'node:path';
import {writeFile,readFile} from 'node:fs/promises';
import {createHash,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {chromium} from '@playwright/test';
import {matchMaker} from '@colyseus/core';
import {startHost} from '../../apps/server/main.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {createSkillAdapter} from './player-skill-adapter.mjs';
const probe=createServer().listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(done=>probe.close(done));
const dist=resolve('.toolchain/mission-polish-v4-build'),campaign='skill-browser-'+randomBytes(8).toString('hex');
const {server}=await startHost({B5_PORT:String(port),B5_DEV_SAVE:campaign},dist);
let browser;const shots=new Set(),hits=new Set(),trace=[],errors=[];let adapter,page;
const output={campaign,sourceRevision:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),clientIndexSha256:createHash('sha256').update(await readFile(dist+'/index.html')).digest('hex'),profile:'reference',seed:11,setup:'Controlled single placement of pilot behind ordinary EarthForce patrol; subsequent controls are mouse and Space, no health/hit edits.'};
try{
 browser=await chromium.launch({args:['--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 page=await browser.newPage({viewport:{width:1280,height:720}});page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{HTMLCanvasElement.prototype.requestPointerLock=()=>Promise.reject(new DOMException('Virtual stick fixture','NotSupportedError'));});
 await page.goto('http://127.0.0.1:'+port);await page.locator('#serverAddress').fill('http://127.0.0.1:'+port);await page.locator('#connectServer').click();await page.locator('#callsign').fill('Skill fixture');await page.locator('#launchButton').click();await page.locator('#assignment').waitFor();
 const [listing]=await matchMaker.query({name:'epsilon'}),world=matchMaker.getLocalRoomById(listing.roomId).region.get('epsilon');
 const pilot=[...world.pilots.values()][0],target=world.ambientTraffic.find(c=>c.id==='epsilon-patrol'),weapon=describeLoadout(pilot.loadoutId).primary;
 assert.ok(target);Object.assign(pilot,{x:target.x,y:target.y,z:target.z-250,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0});
 output.initial={pilot:{x:pilot.x,y:pilot.y,z:pilot.z,hull:pilot.hull,ammo:pilot.ammo},target:{id:target.id,x:target.x,y:target.y,z:target.z,hull:target.hull,armor:target.armor,shield:target.shield},weapon:{id:weapon.id,range:weapon.range}};
 await page.locator('#space').focus();await page.waitForTimeout(500);await page.screenshot({path:'docs/reviews/player-skill-browser-before.png'});
 adapter=createSkillAdapter('reference',11);const start=Date.now();
 while(Date.now()-start<12000&&target.hull>0&&pilot.hull>0){
  const now=Date.now()-start;
  const obs={pilot:{x:pilot.x,y:pilot.y,z:pilot.z,vx:pilot.vx,vy:pilot.vy,vz:pilot.vz,yaw:pilot.yaw,pitch:pilot.pitch,roll:pilot.roll},target:{id:target.id,x:target.x,y:target.y,z:target.z,vx:target.vx??0,vy:target.vy??0,vz:target.vz??0,hull:target.hull},weapon,wantFire:true};
  const result=await adapter.step(page,now,obs);if(result.updated)trace.push({now,observedAt:result.observedAt,observation:result.observation,command:{yaw:result.yaw,pitch:result.pitch,fire:result.fire}});
  for(const s of world.shots)if(s.ownerId===pilot.id)shots.add(s.id);for(const h of world.impacts)if(h.targetId===target.id)hits.add(h.id);
  await page.waitForTimeout(50);
 }
 await adapter.release(page);await page.screenshot({path:'docs/reviews/player-skill-browser-after.png'});
 output.elapsedMs=Date.now()-start;output.shots=shots.size;output.impacts=hits.size;output.final={targetHull:target.hull,targetShield:target.shield,targetArmor:target.armor,destroyed:!!target.destroyed,pilotHull:pilot.hull,ammo:pilot.ammo};output.errors=errors;output.trace=trace;
 assert.ok(shots.size>0,'no actual shots observed');assert.ok(hits.size>0,'no actual impacts observed');assert.deepEqual(errors,[]);
} catch(e){output.failure=e.message;process.exitCode=1;} finally {
 try{await adapter?.release(page);}catch{}await writeFile('docs/reviews/player-skill-browser.json',JSON.stringify(output,null,2));await browser?.close();await server.gracefullyShutdown(false);
}
console.log(JSON.stringify({...output,trace:undefined},null,2));
