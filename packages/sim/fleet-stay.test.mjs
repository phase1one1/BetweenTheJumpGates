import assert from 'node:assert/strict';
import {test} from 'node:test';
import trafficRules from '../../content/systems/npc-traffic.json' with {type:'json'};
import {fleetVisitSeconds,holdAt,stayExtraFor} from './faction-fleet.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {validateAllContent} from './content-validation.mjs';

// Run a region and count gate crossings (each crossing bumps wave.crossings on the one wave object).
function crossingsOver(seconds,factor){
  const saved=trafficRules.stayFactor;
  trafficRules.stayFactor=factor;
  try{
    const region=createRegion(),seen=new Map();let crossings=0;
    for(let i=0;i<seconds;i++){
      tickRegion(region,1);
      for(const world of region.values())for(const wave of world.fleetWaves){
        const before=seen.get(wave);
        if(before!==undefined && wave.crossings>before)crossings+=wave.crossings-before;
        seen.set(wave,wave.crossings??0);
      }
    }
    return crossings;
  }finally{trafficRules.stayFactor=saved;}
}

test('stay length is seeded: deterministic, varied, and within the configured factor',()=>{
  const [lo,hi]=trafficRules.stayFactor;
  const stays=[];
  for(let i=0;i<200;i++){
    const wave={id:'fleet-test-'+(i%20),crossings:Math.floor(i/20)};
    const stay=stayExtraFor(wave);
    assert.equal(stay,stayExtraFor({...wave}));
    assert.ok(stay>=(lo-1)*fleetVisitSeconds && stay<=(hi-1)*fleetVisitSeconds);
    stays.push(stay);
  }
  assert.ok(new Set(stays).size>150,'stays vary between waves and between crossings of one wave');
  const mean=stays.reduce((a,b)=>a+b,0)/stays.length;
  assert.ok(Math.abs(mean-((lo+hi)/2-1)*fleetVisitSeconds)<fleetVisitSeconds*.15);
});

test('content declares a valid stayFactor',()=>{
  assert.ok(Array.isArray(trafficRules.stayFactor) && trafficRules.stayFactor[1]>trafficRules.stayFactor[0]);
  assert.deepEqual(validateAllContent().filter(p=>p.file.includes('npc-traffic')),[]);
});

test('ships fly the route at the same pace; the extra time is a hold on station',()=>{
  const poses=factor=>{
    const saved=trafficRules.stayFactor;trafficRules.stayFactor=factor;
    try{
      const region=createRegion(),out=[];
      for(let i=0;i<8;i++)tickRegion(region,1);
      // Only waves still early on their route (well before the midpoint hold) are compared.
      for(const world of region.values())for(const wave of world.fleetWaves)
        if(wave.seconds>0 && wave.seconds<40)out.push([wave.id,wave.seconds,wave.members[0].x,wave.members[0].z]);
      return out;
    }finally{trafficRules.stayFactor=saved;}
  };
  const early=poses([1,1]);
  assert.ok(early.length>5);
  assert.deepEqual(poses([1,2]),early); // before the hold point nothing differs
});

test('over a simulated hour, longer stays cut gate crossings and no wave is held at a standstill forever',()=>{
  const base=crossingsOver(3600,[1,1]),longer=crossingsOver(3600,trafficRules.stayFactor);
  assert.ok(base>0);
  assert.ok(longer<base*.9,`crossings ${longer} should be clearly fewer than ${base}`);
  assert.ok(longer>0);
});

test('a lead ship eases into and out of the hold: speed changes gradually, never in one step',()=>{
  const saved=trafficRules.stayFactor;
  trafficRules.stayFactor=[1.15,1.15];
  try{
    const region=createRegion();
    let wave,world;
    for(const w of region.values()){
      wave=w.fleetWaves.find(f=>!f.standing&&!f.gatePhase&&f.seconds>0&&f.members.length>=2&&trafficRules.contracts[f.contractId]?.plan==='station');
      if(wave){world=w;break;}
    }
    assert.ok(wave,'a real station wave exists');
    wave.seconds=holdAt-15;delete wave.stayExtra;delete wave.heldSeconds;
    const lead=wave.members[0],dt=.5,speeds=[];
    let last=null;
    for(let i=0;i<Math.ceil((15+stayExtraFor({...wave,crossings:wave.crossings})+25)/dt);i++){
      tickRegion(region,dt);
      const now=[lead.x,lead.y,lead.z];
      if(last)speeds.push(Math.hypot(now[0]-last[0],now[1]-last[1],now[2]-last[2])/dt);
      last=now;
    }
    const top=Math.max(...speeds);
    assert.ok(Math.min(...speeds.slice(5))<top*.1,'the lead really came to rest');
    const jump=Math.max(...speeds.slice(1).map((s,i)=>Math.abs(s-speeds[i])));
    assert.ok(jump<top*.3,`largest speed change per tick ${jump.toFixed(1)} vs top speed ${top.toFixed(1)}`);
    assert.ok(world);
  }finally{trafficRules.stayFactor=saved;}
});
