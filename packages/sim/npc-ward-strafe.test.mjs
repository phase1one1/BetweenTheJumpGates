import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from './mission-scenarios.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {strafeStep,STRAFE} from './npc-strafe.mjs';

// Owner report 2026-12-05 (co-op 1.2 Mind War): raiders circled the ferry in short, tight loops that a defender could not intercept, and
// the ferry had no shield. Raiders now make long passes at a ward as they do at a pilot, and freighters carry a modest shield.
const health=s=>s.hull+s.armor+s.shield;
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// The real 1.2 escort node: the ferry and its two raiders, with an idle pilot beside it (the raiders hold fire until an escort is near, then attack the ferry).
function mindWar(){
  const def=missionDefinitions.find(d=>d.id==='ch1-mind-war'),node=def.nodes.depart;
  const region=createRegion(),world=region.get('new_harbor');world.traffic=[];world.ambientTraffic=[];world.targets=[];
  addPilot(world,'p','Escort');Object.assign(world.pilots.get('p'),{x:350,y:80,z:1250,docked:false});
  const run={id:'mw',stage:'active',title:'Mind War',members:[{id:'p'}],groups:{},receipts:[],definitionSnapshot:def};
  for(const effect of node.enter)applyMissionEffect(region,{},run,effect,effect.group);
  const ward=findMissionEntities(region,run,'quiet-ash')[0],raider=findMissionEntities(region,run,'lane-raiders')[0];
  return {region,world,run,ward,raider};
}

test('the 1.2 ferry hull and the other civilian freighters have a shield',()=>{
  for(const hullId of ['cargo','bulk-freighter'])assert.ok(fleetFits[hullId].shield>0,hullId+' carries a shield');
  const c=mindWar();
  assert.equal(c.ward.hullId,'cargo');
  assert.ok(c.ward.shield>0&&c.ward.maxShield>0,'the spawned ferry has its shield');
  assert.ok(c.ward.shield<c.ward.hull,'a modest shield, smaller than the hull');
});

test('a saved ward with no shield picks its hull shield up in flight',()=>{
  const c=mindWar();
  Object.assign(c.ward,{shield:0,maxShield:0});
  moveMissionEntities(c.region,c.run,1/30);
  assert.equal(c.ward.maxShield,fleetFits.cargo.shield);
  assert.equal(c.ward.shield,fleetFits.cargo.shield);
});

test('raiders attacking the ferry make long repeated passes, mostly outside 250 m, and still wound it',()=>{
  const c=mindWar(),before=health(c.ward),ranges=[];
  for(let i=0;i<60*30;i++){moveMissionEntities(c.region,c.run,1/30);tickRegion(c.region,1/30);ranges.push(range(c.raider,c.ward));}
  assert.equal(c.raider.npcTarget,c.ward.id,'the raider is attacking the ferry');
  const outside=ranges.filter(r=>r>250).length/ranges.length;
  assert.ok(outside>.7,'the raider spends most of its time outside 250 m ('+outside.toFixed(2)+')');
  // Passes: the range falls inside the gun band and rises well out again, over and over.
  let passes=0,away=true;
  for(const r of ranges){if(away&&r<250){passes++;away=false;}else if(!away&&r>900)away=true;}
  assert.ok(passes>=3,'at least three separate passes in a minute, got '+passes);
  assert.ok(Math.max(...ranges.slice(300))>1000,'a pass runs out to more than a kilometre');
  assert.ok(health(c.ward)<before,'the passes still do damage');
});

test('a pass grows with the ship speed, whatever the target is',()=>{
  const outward=speed=>{
    const craft={id:'x',x:0,y:0,z:0,vx:0,vy:0,vz:speed},target={x:0,y:0,z:1000};let far=0;
    for(let i=0;i<30*60;i++){strafeStep(craft,target,1/30,{speed,turnRate:1.7});far=Math.max(far,Math.hypot(craft.x,craft.y,craft.z-1000));}
    return far;
  };
  assert.ok(outward(300)>outward(60)+400,'a fast ship breaks off further out');
  assert.ok(STRAFE.passSeconds>0);
});
