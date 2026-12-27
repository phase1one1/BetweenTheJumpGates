// A plain dogfight, to check that the three skills (skill.mjs) stand in their order where nothing but the hands counts: a chapter's ship and
// some fighters five kilometres off, in the real room, flown through the screen and the keys until one side is gone.
//   node tools/playtest/duel.mjs '{"skill":"weak","chapter":3,"enemies":[{"hullId":"sentri","count":3}],"seeds":[1,2,3],"out":"file.json"}'
// Out: a row for each seed, {seed, won, seconds, kills, least, lost}: `least` and `lost` as in tools/review/numbers.mjs.
import {writeFileSync} from 'node:fs';
import {openSeat} from './seat.mjs';
import {createMissionPlayer} from './mission-player.mjs';
import {boardChapter} from './mission-start.mjs';
import {LOOK,randomFrom} from './session.mjs';
import {skillOf} from './skill.mjs';
import {healthOf} from './vitals.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {BENCH_ORIGIN as home} from '../../packages/sim/aim-assist-eval.mjs';
import {seedSimRandom} from '../../packages/sim/sim-random.mjs';

const job=JSON.parse(process.argv[2]),LONGEST=job.longest??150,out=[];
const seat=await openSeat({seed:1,board:boardChapter(job.chapter??3)}),{region,pilotId}=seat.truth,world=region.get('epsilon'),pilot=world.pilots.get(pilotId);
region.measureFocus=true; // only the system in play is worked out
let run=null;const tick=seat.room.tick.bind(seat.room);seat.room.tick=look=>{if(run)moveMissionEntities(region,run,1/30);tick(look);};
const whole=structuredClone({ammo:pilot.ammo,mountAmmo:pilot.mountAmmo,capacitor:pilot.capacitor});
for(const seed of job.seeds){
  const random=randomFrom(seed);for(const each of [region,...region.values()])seedSimRandom(each,seed);
  Object.assign(world,{traffic:[],ambientTraffic:[],targets:[],shots:[]});
  Object.assign(pilot,{...structuredClone(whole),...home,docked:false,portId:null,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:150,speed:150,trainingRecoverySeconds:0,damageLog:[],hull:pilot.maxHull,armor:pilot.maxArmor,shield:pilot.maxShield});
  run={id:'duel-'+seed,stage:'active',title:'Duel',members:[{id:pilot.legalId??pilotId}],groups:{},receipts:[]};
  const bearing=(random()-.5)*1.4,far=4600+random()*800;
  applyMissionEffect(region,{},run,{type:'spawn',group:'foes',systemId:'epsilon',position:[home.x+Math.sin(bearing)*far,home.y+(random()-.5)*400,home.z+Math.cos(bearing)*far],hostile:true,ships:job.enemies},'foes');
  const foes=findMissionEntities(region,run,'foes'),left=()=>foes.filter(ship=>!ship.destroyed&&ship.hull>0&&!ship.disabled).length;
  const player=createMissionPlayer('fighter',randomFrom(seed*7+3),{title:'',underWay:true,onlyFight:true,skill:skillOf(job.skill)}),began=seat.time;
  let least=1,lost=0,was=1,died=false;
  while(left()&&!died&&seat.time-began<LONGEST){
    await seat.wait(LOOK,player.fighting?15:5,player.fighting?()=>player.track(seat):undefined);player.step(seat,seat.screen());
    died=pilot.trainingRecoverySeconds>0||pilot.hull<=0;const now=died?0:healthOf(pilot);lost+=Math.max(0,was-now);was=now;least=Math.min(least,now);
  }
  const round=value=>Math.round(value*1000)/1000;
  out.push({seed,won:!died&&!left(),died,seconds:Math.round(seat.time-began),kills:foes.length-left(),of:foes.length,least:round(least),lost:round(lost)});
  seat.hold();seat.trigger(false);seat.trigger(false,2);world.traffic=[];run=null;
  // Clears the screen of the last fight, a recovery included, before the next.
  for(let i=0;i<40&&(i<8||seat.screen().view!=='flight');i++){const {view}=seat.screen();if(view==='dialog:recoveryReceipt')seat.click('confirmRecovery');else if(view==='port')seat.click('undock');await seat.wait(.5);}
}
writeFileSync(job.out,JSON.stringify(out));process.exit(0);
