// Capital and frigate primary gunfire (owner 2026-11-29): a Raider flagship that has used up its missiles must still kill a White Star that
// sits still beside it in roughly 30-40 s, while a pilot who strafes at that range takes at most half the damage. Real hull fits, real loadout
// turrets (content/systems/npc-loadouts.json), real tick. The flagship holds a fixed 750 m offset from the pilot (a stationary gun platform)
// and its missile groups are empty.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot,setInput,tick} from './flight.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {trafficGroups} from './npc-weapon-groups.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {rng} from './aim-assist-eval.mjs';
import {seedSimRandom} from './sim-random.mjs';

const DT=1/30,ORIGIN={x:4500,y:0,z:4500},RANGE=750;
function run({hullId,tier,behaviour,seed,seconds=50,jinkHalf=.75}){
  const random=rng(seed*7919+101);
  {
    const world=createWorld('epsilon');seedSimRandom(world,seed*7919+101);world.testMode=true;world.targets=[];world.traffic=[];world.ambientTraffic=[];
    addPilot(world,'p','Pilot','white-star-ranger');
    const pilot=world.pilots.get('p');
    Object.assign(pilot,{docked:false,portId:null,...ORIGIN,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,legalId:'seat:p'});
    const fit=fleetFits[hullId];
    const az=(random()*2-1)*50*Math.PI/180,el=(random()*2-1)*15*Math.PI/180;
    const off={x:Math.sin(az)*Math.cos(el)*RANGE,y:Math.sin(el)*RANGE,z:Math.cos(az)*Math.cos(el)*RANGE};
    const npc={id:'npc-'+hullId,name:hullId,kind:'raider',hullId,x:ORIGIN.x+off.x,y:off.y,z:ORIGIN.z+off.z,vx:0,vy:0,vz:0,
      hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,aggressor:'p',alertSeconds:3600,responseDelay:0};
    commissionCaptain(npc,'pirate',undefined,tier,'epsilon');
    world.traffic.push(npc);
    // Out of missiles: every group with a magazine is empty and held; the turrets keep firing.
    npc.npcGroups=trafficGroups(npc).map(group=>({cooldown:group.ammo!==null?1e9:.5,ammo:group.ammo===null?null:0}));
    const total0=pilot.shield+pilot.armor+pilot.hull,seen=new Set();
    let shots=0,lost=0,last=total0,dead=null,seq=0;
    for(let t=0;t<seconds;t+=DT){
      const to={x:pilot.x-npc.x,y:pilot.y-npc.y,z:pilot.z-npc.z};
      Object.assign(npc,{x:pilot.x+off.x,y:pilot.y+off.y,z:pilot.z+off.z,vx:0,vy:0,vz:0,alertSeconds:3600,aggressor:'p',
        yaw:Math.atan2(to.x,to.z),pitch:Math.asin(to.y/Math.hypot(to.x,to.y,to.z))});
      const input={thrust:0};
      if(behaviour==='jink')input.strafe=Math.sign(Math.sin(Math.PI*t/jinkHalf))||1;
      setInput(world,'p',{seq:++seq,...input});
      tick(world,DT);
      for(const s of world.shots)if(s.ownerId===npc.id&&s.kind!=='missile'&&!seen.has(s.id)){seen.add(s.id);shots++;}
      const now=pilot.shield+pilot.armor+pilot.hull;
      if(now<last-1e-6)lost+=last-now;
      last=now;
      if(pilot.hull<=0){dead=t;break;}
    }
    const t=dead??seconds;
    return {shotsPerMin:Math.round(shots/t*60),gross:lost/t,dead};
  }
}

const mean=list=>list.reduce((a,b)=>a+b,0)/list.length;
for(const [hullId,tier] of [['hyperion','standard'],['tloth','elite']]){
  test(hullId+' flagship out of missiles: kills a still White Star in 25-45 s, and a strafing one takes at most half as much',()=>{
    const still=[1,2].map(seed=>run({hullId,tier,behaviour:'still',seed}));
    for(const r of still)assert.ok(r.dead!==null && r.dead>=25 && r.dead<=45,hullId+' still White Star dead at '+r.dead+' s ('+r.gross.toFixed(1)+' hp/s)');
    const jink=[1,2,3].map(seed=>run({hullId,tier,behaviour:'jink',seed}));
    const stillRate=mean(still.map(r=>r.gross)),jinkRate=mean(jink.map(r=>r.gross));
    assert.ok(jinkRate<=stillRate*.5,hullId+' strafing takes '+jinkRate.toFixed(1)+' hp/s against '+stillRate.toFixed(1)+' still');
    assert.ok(jinkRate>=1.5,hullId+' must still land some hits on a strafing pilot ('+jinkRate.toFixed(1)+' hp/s)');
    assert.ok(still[0].shotsPerMin>=120,hullId+' fires '+still[0].shotsPerMin+' primary shots a minute');
  });
}
