// `battleDamage` spawn field: the 2.3 Narn cruiser arrives scarred, cosmetically only (battle-damage.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {applyHit} from './combat-strike.mjs';
import {fleetWeapons} from './fleet-roster.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {hullExtents,hullDistance} from './compound-sweep.mjs';
import {battleDamageProblem,battleDamageScars} from './battle-damage.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';

// Same walk to the 2.3 battle as sanctuary-set-piece.test.mjs, with the given definitions.
function reachBattle(definitions,seed=1){
  const region=createRegion();seedSimRandom(region,seed);attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const home=region.get('epsilon');addPilot(home,'p0','Pilot');const p=home.pilots.get('p0');p.legalId='seat-0';Object.assign(p,{docked:true,portId:'station'});region.missionOnline.add(p.legalId);
  const state=initializeMissionSystem(region,definitions);state.year=2259;state.resolved=['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows'];
  assert.ok(missionOrder(region,p,{action:'accept',missionId:'ch2-twilight',offerRevision:state.worldRevision},definitions));
  const run=state.runs.at(-1);
  while(run.node!=='sanctuaryDock'){
    const node=run.definitionSnapshot.nodes[run.node],o=node.objective;
    if(o.type==='choice'){
      if(node.at){for(const w of region.values())w.pilots.delete(p.id);region.get(node.at.systemId).pilots.set(p.id,p);Object.assign(p,{docked:true,portId:node.at.portId});}
      const option=missionSystemView(region,p,definitions).active.actions.find(a=>a.action==='choose'&&a.enabled);
      assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:option.choiceId},definitions));
    }else{
      for(const w of region.values())w.pilots.delete(p.id);const w=region.get(o.systemId);w.pilots.set(p.id,p);
      const s=o.portId&&w.sites.find(x=>x.id===o.portId);Object.assign(p,s?{docked:true,portId:o.portId,x:s.x,y:s.y,z:s.z}:{docked:false,x:o.position[0],y:o.position[1],z:o.position[2]});
      advanceMissionSystem(region,.05,definitions);
    }
  }
  assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'refuse'},definitions));
  assert.equal(run.node,'sanctuaryBattle');
  return {region,run,home,p,cruiser:findMissionEntities(region,run,'narn-cruiser')[0]};
}
const clone=()=>structuredClone(missionDefinitions);
const cruiserSpec=definitions=>definitions.find(d=>d.id==='ch2-twilight').nodes.sanctuaryBattle.enter.find(e=>e.group==='narn-cruiser').ships[0];

test('the 2.3 cruiser spawns with seeded scars on its hull and its fighting stats unchanged',()=>{
  const {cruiser,home}=reachBattle(missionDefinitions);
  assert.ok(cruiser.battleDamage>0&&cruiser.battleDamage<=1);
  const scars=cruiser.hullScars;
  assert.ok(scars.length>=3&&scars.length<=6);
  const boxes=shipBoxes({hullId:cruiser.hullId}),extent=hullExtents(boxes);
  assert.equal(new Set(scars.map(s=>s.id)).size,scars.length);
  for(const scar of scars){
    assert.ok(scar.point.length===3&&scar.point.every(Number.isFinite)&&Number.isFinite(scar.size)&&scar.size>0&&scar.size<=extent.z*.5);
    assert.ok(Math.hypot(...scar.point)<=extent.radius+2,'inside the hull envelope');
    assert.ok(hullDistance({x:0,y:0,z:0,yaw:0,pitch:0,roll:0},{x:scar.point[0],y:scar.point[1],z:scar.point[2]},boxes)<=extent.radius*.1+1,'on or just outside the skin');
  }
  const spread=Math.max(...scars.map(s=>s.point[2]))-Math.min(...scars.map(s=>s.point[2]));
  assert.ok(spread>extent.z*.5,'marks are spread along the hull');
  assert.equal(cruiser.hull,cruiser.maxHull);assert.equal(cruiser.armor,cruiser.maxArmor);assert.equal(cruiser.shield,cruiser.maxShield);
  assert.ok(!cruiser.crippled&&!cruiser.disabled);
  const row=trafficSnapshot(home).find(r=>r.id===cruiser.id);
  assert.ok(row,'the cruiser is in the snapshot');
  assert.deepEqual(row.hullScars,scars);assert.equal(row.battleDamage,cruiser.battleDamage);
  assert.ok(row.hull===row.maxHull&&!row.crippled);
  // A real hit keeps the list bounded (the wards are guarded, so strike a copy through the same function).
  const copy={...cruiser,friendGuard:false,hullScars:structuredClone(scars),shield:0,armor:0,hull:cruiser.maxHull};
  for(let i=0;i<8;i++)applyHit(copy,Object.values(fleetWeapons)[0],0,{x:copy.x+i*9,y:copy.y,z:copy.z+50});
  assert.ok(copy.hullScars.length<=8,'the list stays bounded');
  // The fight never makes her look less damaged: the arrival wounds outlast any number of hits, and fresh hits still leave marks.
  const wounds=scars.filter(s=>s.id<=cruiser.battleScars);
  assert.equal(wounds.length,scars.length);assert.ok(wounds.length>=3);
  for(const wound of wounds)assert.deepEqual(copy.hullScars.find(s=>s.id===wound.id),wound);
  assert.ok(copy.hullScars.length>wounds.length);
  assert.equal(new Set(copy.hullScars.map(s=>s.id)).size,copy.hullScars.length);
});

test('the same seed gives the same scars; a spawn without the field has none and a different ship id differs',()=>{
  const a=reachBattle(missionDefinitions,5).cruiser,b=reachBattle(missionDefinitions,5).cruiser;
  assert.deepEqual(a.hullScars,b.hullScars);
  assert.notDeepEqual(battleDamageScars('gquan',.6,'one'),battleDamageScars('gquan',.6,'two'));
  const plain=clone();delete cruiserSpec(plain).battleDamage;
  const old=reachBattle(plain).cruiser;
  assert.equal(old.hullScars,undefined);assert.equal(old.battleDamage,undefined);
});

test('seeded marks grow with the hull; a fighter stays in the real-hit band',()=>{
  const big=battleDamageScars('gquan',.6,'a'),small=battleDamageScars('starfury',.6,'a');
  assert.ok(big.length>=3&&small.length>=1);
  assert.ok(Math.max(...small.map(s=>s.size))<=6,'real-hit band');
  assert.ok(Math.min(...big.map(s=>s.size))>Math.max(...small.map(s=>s.size)),'capital marks dwarf fighter marks');
  const extent=hullExtents(shipBoxes({hullId:'gquan'}));
  assert.ok(Math.max(...big.map(s=>s.size))>=.05*2*extent.z,'the main wound is a visible share of the hull');
});

test('raked from one flank: no mirrored pair, most marks on one side, strong size variation, for any seed',()=>{
  for(const hull of ['gquan','sharlin'])for(let i=0;i<40;i++){
    const scars=battleDamageScars(hull,.6,'ship-'+i),longest=2*Math.max(...Object.values(hullExtents(shipBoxes({hullId:hull}))).slice(0,3));
    assert.ok(scars.length>=3,hull+' '+i);
    const left=scars.filter(s=>s.point[0]<0).length,major=Math.max(left,scars.length-left);
    assert.ok(major>=scars.length-1&&major>scars.length/2,hull+' '+i+' one struck flank');
    for(const a of scars)for(const b of scars)if(a!==b)assert.ok(Math.hypot(a.point[0]+b.point[0],a.point[1]-b.point[1],a.point[2]-b.point[2])>=longest*.12*.99,hull+' '+i+' mirrored pair');
    assert.ok(Math.max(...scars.map(s=>s.size))>=2*Math.min(...scars.map(s=>s.size)),hull+' '+i+' size spread');
  }
});

test('validation: battleDamage is a number above 0 and at most 1',()=>{
  assert.ok(validateMissionDefinitions(clone()));
  for(const good of [.01,.6,1]){const defs=clone();cruiserSpec(defs).battleDamage=good;assert.ok(validateMissionDefinitions(defs),String(good));}
  for(const bad of [0,-.1,1.01,'.5',NaN,Infinity,null,true]){
    const defs=clone();cruiserSpec(defs).battleDamage=bad;
    assert.throws(()=>validateMissionDefinitions(defs),/battleDamage/,String(bad));
  }
  assert.equal(battleDamageProblem(undefined),null);
});
