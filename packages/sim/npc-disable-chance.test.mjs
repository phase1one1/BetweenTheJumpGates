import assert from 'node:assert/strict';
import {test} from 'node:test';
import trafficRules from '../../content/systems/npc-traffic.json' with {type:'json'};
import {addPilot} from './flight.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {strikeNpcResponse} from './combat-strike.mjs';
import {weapons,damageTypes} from './flight-content.mjs';
import {validateAllContent} from './content-validation.mjs';

// A real region and real NPC hulls. Each trial clones a live ship to just above the disable line, then one hit takes it across.
const weapon=Object.values(weapons).find(w=>w.damage>0&&damageTypes[w.damageType]);
function setup(){
  const region=createRegion();
  const world=region.get('kar_desh_belt');
  for(let i=0;i<30;i++)tickRegion(region,1);
  const donors=[...region.values()].flatMap(w=>[...w.traffic,...w.fleetWaves.flatMap(f=>f.members)]).filter(s=>s.maxHull>0&&!s.account&&!s.boardable&&!s.missionEntity&&!('hp' in s));
  assert.ok(donors.length>10);
  return {world,donors};
}
function trial(world,donors,i,attackerId,extra={}){
  const donor=donors[i%donors.length];
  const victim={...donor,id:'victim-'+i,destroyed:false,disabled:false,boardable:false,boardingState:undefined,damageBy:undefined,finisherId:undefined,
    shield:0,armor:0,hull:donor.maxHull*.3,...extra};
  world.traffic.push(victim);
  const point={x:victim.x,y:victim.y,z:victim.z};
  strikeNpcResponse(world,attackerId,victim,victim,{...weapon,damage:donor.maxHull*.15/damageTypes[weapon.damageType].hull},0,point);
  world.traffic=world.traffic.filter(s=>s!==victim);
  return victim;
}

test('content declares the NPC disable chance',()=>{
  assert.ok(trafficRules.npcDisableChance>0 && trafficRules.npcDisableChance<=.3);
  assert.deepEqual(validateAllContent().filter(p=>p.file.includes('npc-traffic')),[]);
});

test('ships brought down by NPC fire alone are mostly destroyed; about one in ten is left disabled',()=>{
  const {world,donors}=setup();
  let disabled=0,destroyed=0;
  const N=600;
  for(let i=0;i<N;i++){
    const v=trial(world,donors,i,'npc-attacker');
    if(v.disabled&&v.boardable)disabled++;else if(v.hull<=0&&v.destroyed)destroyed++;
  }
  assert.equal(disabled+destroyed,N,'every kill resolves one way or the other');
  const share=disabled/N;
  assert.ok(share>.03&&share<.2,`disabled share ${share}`);
});

test('a ship a player damaged keeps the old rule: disabled and boardable',()=>{
  const {world,donors}=setup();
  addPilot(world,'ace','Ace');
  for(let i=0;i<40;i++){
    const v=trial(world,donors,i,'ace');
    assert.ok(v.disabled&&v.boardable&&v.hull>0,'player-damaged ship '+i);
  }
});

test('mission-authored ships keep their authored disable even when an NPC finishes them',()=>{
  const {world,donors}=setup();
  for(let i=0;i<40;i++){
    const v=trial(world,donors,i,'npc-attacker',{missionEntity:true,missionRun:'run-x'});
    assert.ok(v.disabled&&v.hull>0,'mission ship '+i);
  }
});
