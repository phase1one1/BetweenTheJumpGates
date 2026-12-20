// Escort ambush staging: measure actual weapon pressure on a real generated
// convoy after a gate crossing, at starter and high contract rank.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {place,newRegion} from './mission-autoplay-support.mjs';
import {locate,requestJump,tickRegion} from './regional.mjs';
import {gateStop,gateEmergence,gatePoint,AMBUSH_RANGE} from './mission-routes.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {hullRadius} from './formations.mjs';

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const board=generateMissionContracts('contracts-test',2260,0,{flags:{}});
const convoys=board.filter(def=>def.contract.variant==='convoy');

test('every convoy contract stages a clear awake ambush with explicit fire staging',()=>{
  assert.ok(convoys.length>20);
  const region=newRegion();
  for(const def of convoys){
    const spawns=Object.values(def.nodes).flatMap(node=>node.enter??[]).filter(e=>e.type==='spawn'&&e.hostile);
    assert.ok(spawns.length>=1,def.id+' has an ambush');
    for(const effect of spawns){
      const ward=gateEmergence(effect.systemId),[x,y,z]=effect.position;
      assert.ok(Math.abs(Math.hypot(x-ward[0],y-ward[1],z-ward[2])-AMBUSH_RANGE)<1,def.id+' ambush range');
      assert.equal(effect.awake,true,def.id+' ambush is awake on arrival');
      assert.ok(effect.escortGraceSeconds>=24,'an explicit hold');
      assert.ok(encounterPositionClear(region.get(effect.systemId),effect.position,100),def.id+' spawn clears planet, ports, gate, system bounds and current asteroids');
    }
  }
});

// A played crossing through the real tick: accept, jump, arrive, and time the first raider's approach to the ward (the pilot stays at the arrival point).
for(const level of [0,25]){
  test('level '+level+': the real crossing gives the ward a response window before hostile impact',t=>{
    const def=convoys.find(entry=>entry.contract.jumps===1);
    const region=newRegion(),world=region.get(def.contact.systemId);
    addPilot(world,'ace','Ace');
    const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1000;pilot.account.contractLevel=level;
    const all=[...missionDefinitions,...board];
    advanceMissionSystem(region,0,all);
    place(region,pilot,def.contact.systemId,{portId:def.contact.portId});
    assert.ok(missionOrder(region,pilot,{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},all),region.missionGraph.notice);
    const run=()=>region.missionGraph.runs.at(-1),[from,to]=def.contract.route;
    const freighters=()=>findMissionEntities(region,run(),'relief'),freighter=()=>freighters()[0];
    const stop=gateStop(from),gateFrom=gatePoint(from);
    freighters().forEach((ship,i)=>Object.assign(ship,{x:stop[0]+i*90,y:stop[1],z:stop[2]}));
    // The real crossing (owner 2026-11-29): the pilot stages and jumps, the freighter goes through the vortex with it and comes out beside it.
    place(region,pilot,from,{position:[gateFrom[0]+40,gateFrom[1],gateFrom[2]-700]});
    requestJump(locate(region,'ace'),'ace',{destination:to});
    for(let n=0;n<30*120&&run().node==='leg0';n++){advanceMissionSystem(region,1/30,all);tickRegion(region,1/30);}
    assert.equal(run().groups.relief.systemId,to);
    const raiders=()=>findMissionEntities(region,run(),'ambush1');
    assert.ok(raiders().length>=1);
    assert.ok(raiders().every(r=>r.missionAwake),'the raiders are awake from arrival');
    for(const raider of raiders())assert.ok(encounterPositionClear(region.get(to),[raider.x,raider.y,raider.z],hullRadius(raider.hullId)),raider.hullId+' formation spawn is clear');
    // The ambush is placed AMBUSH_RANGE from the emergence point. The ward itself starts its arrival at the funnel point, further back along the axis.
    const [ex,ey,ez]=gateEmergence(to),start=Math.min(...raiders().map(r=>dist(r,{x:ex,y:ey,z:ez})));
    assert.ok(start>=AMBUSH_RANGE-1000&&start<=AMBUSH_RANGE+600,'spawn '+start+' m from the emergence point');
    const ward=freighter(),before=ward.hull+ward.armor+ward.shield,ids=new Set(raiders().map(r=>r.id)),arrivalWorld=region.get(to);
    let firstClose=null,firstImpact=null,firstShot=null;
    for(let frame=1;frame<=45*30;frame++){
      advanceMissionSystem(region,1/30,all);tickRegion(region,1/30);
      const elapsed=frame/30;
      if(firstClose===null&&raiders().some(r=>r.npcTarget===ward.id&&dist(r,ward)<1000))firstClose=elapsed;
      if(firstShot===null&&arrivalWorld.shots.some(shot=>raiders().some(r=>r.id===shot.ownerId&&r.npcTarget===ward.id)))firstShot=elapsed;
      if(firstImpact===null&&arrivalWorld.impacts.some(hit=>ids.has(hit.ownerId)&&hit.targetId===ward.id&&['shield','armor','hull'].includes(hit.layer)))firstImpact=elapsed;
      if(elapsed<24)assert.ok(!ward.disabled&&!ward.destroyed&&ward.hull>0,'ward remains viable until the escort can respond');
      if(firstImpact!==null&&firstClose!==null)break;
    }
    t.diagnostic('level '+level+': close='+firstClose+' s, shot='+firstShot+' s, first impact='+firstImpact+' s');
    assert.ok(firstShot!==null,'a ward-targeting raider fired a real shot');
    assert.ok(firstImpact!==null&&firstImpact>=24&&firstImpact<=42,'first hostile impact '+firstImpact+' s');
    assert.ok(ward.hull+ward.armor+ward.shield<before,'hostile impact damaged the ward');
  });
}

test('an older pending convoy adopts staging only if its current board row is present',()=>{
  const current=convoys.find(entry=>entry.contract.jumps===1),spawn=current.nodes.leg1.enter.find(effect=>effect.hostile);
  for(const state of ['matching','absent','previously-migrated','older-version']){
    const old=structuredClone(current);old.version--;const oldSpawn=old.nodes.leg1.enter.find(effect=>effect.hostile);
    oldSpawn.position=[111,222,333];delete oldSpawn.escortGraceSeconds;
    const region=newRegion(),world=region.get(old.contact.systemId);addPilot(world,'ace','Ace');
    const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1000;
    place(region,pilot,old.contact.systemId,{portId:old.contact.portId});
    const initial=[...missionDefinitions,old];advanceMissionSystem(region,0,initial);
    assert.ok(missionOrder(region,pilot,{action:'accept',missionId:old.id,offerRevision:region.missionGraph.worldRevision},initial));
    const saved=JSON.parse(JSON.stringify(region.missionGraph.runs.at(-1)));region.missionGraph.runs[region.missionGraph.runs.length-1]=saved;
    if(state==='previously-migrated')saved.escortGraceMigrated=true;
    if(state==='older-version')saved.escortGraceCatalogVersion=current.version-1;
    advanceMissionSystem(region,0,state!=='absent'?[...missionDefinitions,current]:missionDefinitions);
    const restored=saved.definitionSnapshot.nodes.leg1.enter.find(effect=>effect.group===spawn.group);
    assert.deepEqual(restored.position,[111,222,333]);assert.equal(restored.escortGraceSeconds,state==='absent'?undefined:spawn.escortGraceSeconds);
    assert.equal(saved.definitionVersion,old.version);
  }
});
