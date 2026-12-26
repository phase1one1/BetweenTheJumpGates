// Puts logged fights on again: the person's ship at the health it had, the same enemies five kilometres off, in the real room, and lets the
// test pilot fly them through the screen and the keys. One ship a process: node stage.mjs '{"ship":"…","fights":[row,…],"seeds":[1,2,3],"player":"fighter","out":"file.json"}'
// The same telemetry that wrote the log measures the pilot. Not known from the log, so assumed: where the ships stood, that ships on the
// pilot's side are unarmed haulers (they were in the jobs most of these come from), and that every enemy was there from the start.
import {writeFileSync} from 'node:fs';
import {openSeat} from '../seat.mjs';
import {createMissionPlayer} from '../mission-player.mjs';
import {LOOK,randomFrom} from '../session.mjs';
import {boardAs} from './ship.mjs';
import {LEAST} from './fights.mjs';
import {createGhost} from './ghost.mjs';
import {createCombatTelemetry} from '../../../packages/sim/combat-telemetry.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from '../../../packages/sim/mission-scenarios.mjs';
import {BENCH_ORIGIN} from '../../../packages/sim/aim-assist-eval.mjs';
import {seedSimRandom} from '../../../packages/sim/sim-random.mjs';

const job=JSON.parse(process.argv[2]),LONGEST=120;
let lacks=null;
const seat=await openSeat({seed:1,board(region,id,name){lacks=boardAs(region.get('epsilon'),id,name,job.ship);}});
const {region,pilotId}=seat.truth,world=region.get('epsilon'),pilot=world.pilots.get(pilotId);
region.measureFocus=true; // only the system in play is worked out (regional.mjs focusSystems); the same fight, sooner
let run=null;const tick=seat.room.tick.bind(seat.room);
let telemetry=null,ghost=null,aimed=null;
seat.room.tick=look=>{
  if(run)moveMissionEntities(region,run,1/30);
  if(ghost){ghost.move(pilot,ghost.foes(),seat.time);}
  tick(look);
  if(telemetry){telemetry.sample(region,1/30);if(aimed)for(const ship of ghost?.foes()??aimed.foes())if(!ship.destroyed&&ship.hull>0){const after=ship.npcTarget??ship.aggressor;aimed.all++;if(after===pilotId)aimed.me++;else if(after)aimed.other++;}}
};
const whole=structuredClone({ammo:pilot.ammo,mountAmmo:pilot.mountAmmo,capacitor:pilot.capacitor});
const out=[];
for(const fight of job.fights)for(const seed of job.seeds){
  const key=fight.id*31+seed,random=randomFrom(key),o=BENCH_ORIGIN;
  for(const each of region.values())seedSimRandom(each,key);seedSimRandom(region,key);
  world.traffic=[];world.ambientTraffic=[];world.targets=[];world.shots=[];
  Object.assign(pilot,{...structuredClone(whole),x:o.x,y:o.y,z:o.z,docked:false,portId:null,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:150,speed:150,trainingRecoverySeconds:0,damageLog:[]});
  const full=pilot.maxHull+pilot.maxArmor+pilot.maxShield,left=Math.min(1,fight.healthStart/full);
  Object.assign(pilot,{hull:pilot.maxHull*left,armor:pilot.maxArmor*left,shield:pilot.maxShield*left});
  run={id:'parity-'+key,stage:'active',title:'Parity',members:[{id:pilot.legalId??pilotId}],groups:{},receipts:[]};
  // Somewhere ahead: a person turns to a fight before it begins.
  const bearing=(random()-.5)*1.4,far=4600+random()*800,at=[o.x+Math.sin(bearing)*far,o.y+(random()-.5)*400,o.z+Math.cos(bearing)*far];
  fight.enemies.forEach((enemy,i)=>applyMissionEffect(region,{},run,{type:'spawn',group:'foe'+i,systemId:'epsilon',position:[at[0]+i*220,at[1],at[2]+i*120],hostile:true,
    ships:Array.from({length:enemy.count},()=>({hullId:enemy.hull,...(enemy.tier&&{tier:enemy.tier}),...(enemy.faction&&{faction:enemy.faction})}))},'foe'+i));
  if(fight.allies.count)applyMissionEffect(region,{},run,{type:'spawn',group:'own',systemId:'epsilon',position:[o.x-300,o.y,o.z+200],hostile:false,ships:Array.from({length:fight.allies.count},()=>({hullId:'cargo'}))},'own');
  const foes=()=>fight.enemies.flatMap((_,i)=>findMissionEntities(region,run,'foe'+i));
  telemetry=createCombatTelemetry({only:pilotId});
  const player=createMissionPlayer(job.player,randomFrom(key*7+3),{title:'',underWay:true,onlyFight:true,...(job.able&&{able:job.able})}),began=seat.time;let line=null,cleared=null;
  aimed={all:0,me:0,other:0,foes};ghost=job.ghost?{move:createGhost(fight,random),foes}:null;
  if(ghost){const until=seat.time+Math.min(60,Math.max(15,fight.seconds));while(seat.time<until&&!(pilot.trainingRecoverySeconds>0)&&pilot.hull>0)await seat.wait(.2);line=telemetry.finish()[0]??null;ghost.move=()=>{};}
  while(!ghost&&!line&&seat.time-began<LONGEST){
    await seat.wait(LOOK,player.fighting?15:5,player.fighting?()=>player.track(seat):undefined);
    const seen=seat.screen();player.step(seat,seen);
    // For a look at one flight: a line a second, from the screen.
    if(job.trace&&seat.time-(aimed.told??-9)>=1){aimed.told=seat.time;const mark=seen.marks.target;console.log([Math.round(seat.time-began),mark?mark.label.replace(/.* · (?=[\d.]+ k?m)/,'')+(mark.edge?' edge':''):'no target',seen.line('speed'),'missile '+(seen.marks.missile?.label.replace(/.*· /,'')??'-'),'pip '+(seen.pip?Math.round(Math.hypot(seen.pip.x-640,seen.pip.y-360)):'-'),Object.values(seen.own??{}).join('/'),player.log.at(-1)?.what??''].join(' | '));}
    // The logged fights were chosen by the same length. A ship lost sooner ends it too, or a quick death would be counted as no fight at all.
    const over=telemetry.take();line=over.find(row=>row.enemies.length&&row.seconds>=LEAST)??over.find(row=>row.died)??null;
    if(!line&&!foes().some(ship=>!ship.destroyed&&ship.hull>0)){cleared??=seat.time;if(seat.time-cleared>.5)line=telemetry.finish().at(-1)??null;}
  }
  line??=telemetry.finish().at(-1)??null;telemetry=null;
  // Nobody fired: what the pilot had in front of it.
  const last=!line&&seat.screen(),idle=last&&{view:last.view,ship:last.line('ship'),target:last.marks.target?.label??null,said:last.line('targetDisposition'),alarm:last.line('combatWarning'),warn:last.line('weaponStatus')||last.line('reticleWeapons'),did:player.log.slice(-5).map(row=>row.what),health:pilot.hull,foes:foes().map(ship=>[ship.name,Math.round(Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)),ship.hull>0&&!ship.destroyed])};const over=ghost;ghost=null;seat.hold();seat.trigger(false);seat.trigger(false,2);
  out.push({fight:fight.id,seed,lacks,over:Math.round(seat.time-began),...(over&&{ghost:true}),...(idle&&{idle}),aimed:aimed.all?{me:Math.round(100*aimed.me/aimed.all),other:Math.round(100*aimed.other/aimed.all)}:null,...(line&&{line,short:line.seconds<LEAST})});
  // Clears the screen of the last fight, a recovery included, before the next.
  world.traffic=[];run=null;for(let i=0;i<40&&(i<8||seat.screen().view!=='flight');i++){if(seat.screen().view==='dialog:recoveryReceipt')seat.click('confirmRecovery');else if(seat.screen().view==='port')seat.click('undock');await seat.wait(.5);}
}
writeFileSync(job.out,JSON.stringify(out));
console.log(`${job.ship.slice(0,24)}: ${out.length} fights flown, ${out.filter(row=>!row.line).length} without a shot, ${out.filter(row=>row.line?.died).length} lost${seat.errors.length?`; errors: ${seat.errors.length} ${String(seat.errors[0].error?.stack??seat.errors[0].error).split('\n').slice(0,3).join(' ')}`:''}`);
process.exit(0);
