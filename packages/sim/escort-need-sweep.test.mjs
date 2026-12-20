// The wide sweep behind escort-need.test.mjs: every level, distance and convoy size, flown twice on real contracts, over several seeds and years. In the slow tier.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateMissionContracts} from './mission-contracts.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {boardConvoy,convoyShips,flies,flyConvoy} from './convoy-flight-support.mjs';

const seeds=['sweep-a','sweep-b','sweep-c'],years=[2258,2259,2260,2261,2262];
const board=seeds.flatMap(seed=>years.flatMap(year=>[0,1].flatMap(epoch=>generateMissionContracts(seed,year,epoch).map(def=>({seed,year,def})))));
const convoys=board.filter(({def})=>boardConvoy(def)),levels=[0,5,10,16],cases=[];
// Each cell takes another size, seed and year, so every size meets every distance.
levels.forEach((level,l)=>[1,2,3].forEach((jumps,j)=>{
  const size=(l+j)%3+1,fits=convoys.filter(({def})=>def.contract.jumps===jumps&&convoyShips(def).length===size);
  const want=seeds[(l+2*j)%seeds.length],row=fits.find(({seed,year})=>seed===want&&year===years[(l*3+j)%years.length])??fits.find(({seed})=>seed===want)??fits[0];
  cases.push({level,jumps,size,...row});
}));
const name=({level,jumps,size,seed,year})=>`level ${level}, ${jumps} jump${jumps>1?'s':''}, ${size} freighter${size>1?'s':''} (${seed}, ${year})`;
const told=game=>JSON.stringify({lost:game.losses.map(row=>row.node+'@'+Math.round(row.t)),hit:game.hit,legs:game.legSeconds,total:Math.round(game.t)});

for(const row of cases)test(name(row)+': lost without a shot, saved by a pilot who beats each pack in 30 s',t=>{
  assert.ok(row.def);
  const idle=flyConvoy(row.def,{beat:null,immortal:true,level:row.level,limit:2400});
  t.diagnostic('idle '+told(idle));
  assert.equal(idle.run().stage,'failure');
  assert.equal(idle.ships().filter(flies).length,0,'every freighter is lost');
  assert.ok(idle.left[idle.run().node]>0,'to the raiders, not to the clock');
  const fought=flyConvoy(row.def,{beat:30,immortal:true,level:row.level});
  t.diagnostic('fought '+told(fought)+' pay '+row.def.rewards.credits);
  assert.equal(fought.run().stage,'success',told(fought));
  assert.ok(fought.ships().filter(flies).length>=1);
});

// The recovery contract: the witness tender is an escort too.
const recovery=board.map(row=>row.def).find(def=>def.contract.variant==='recovery');
const disable=game=>{if(game.run().node==='disable')for(const ship of findMissionEntities(game.region,game.run(),'hijacker'))Object.assign(ship,{disabled:true,boardingState:'disabled',vx:0,vy:0,vz:0,speed:0});};
for(const level of levels)test('level '+level+': the recovery witness tender is lost without help and reaches the station approach with it',t=>{
  const idle=flyConvoy(recovery,{group:'witness-tender',beat:null,immortal:true,level,watch:disable});
  t.diagnostic('idle '+told(idle));
  assert.equal(idle.run().stage,'failure');assert.equal(idle.ships().filter(flies).length,0);
  const fought=flyConvoy(recovery,{group:'witness-tender',beat:30,immortal:true,level,watch:disable,until:game=>game.run().node==='file'});
  assert.equal(fought.run().node,'file',told(fought));assert.ok(fought.ships().some(flies));
});
