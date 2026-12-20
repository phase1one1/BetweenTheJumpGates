// Gate escorts, guaranteed opposition and the one pay rule (owner play feedback 2026-11-27), tested against real content.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {generateMissionContracts,contractPay} from './mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {neighbors} from './galaxy-sortie.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {place,newRegion} from './mission-autoplay-support.mjs';
import {gateStop,gatePoint} from './mission-routes.mjs';
import {locate,requestJump,tickRegion} from './regional.mjs';

const everyBoard=()=>{const out=[];for(const year of [2258,2260,2262])for(let epoch=0;epoch<3;epoch++)out.push(...generateMissionContracts('contracts-test',year,epoch,{flags:{}}));return out;};
const boards=everyBoard();

test('every contract that advertises armed opposition spawns a hostile, never by chance alone',()=>{
  let armed=0;
  for(const def of boards){
    if(!def.brief.risks.includes('armed-opposition'))continue;
    armed++;
    const hostile=Object.values(def.nodes).flatMap(node=>node.enter??[]).filter(effect=>effect.type==='spawn'&&effect.hostile);
    assert.ok(hostile.length,def.id+' advertises armed opposition but spawns no hostile');
    assert.ok(hostile.every(effect=>effect.chance===undefined),def.id+' has a hostile that may be skipped');
  }
  assert.ok(armed>100);
});

test('a convoy crosses at least one gate; the ambush is past the first gate; pay rises with jumps and risk',()=>{
  const convoys=boards.filter(def=>def.contract.variant==='convoy');
  assert.ok(convoys.length>20);
  const seen=new Set();
  for(const def of convoys){
    const path=def.contract.route,jumps=def.contract.jumps;
    assert.ok(jumps>=1&&jumps<=3&&path.length===jumps+1,def.id);
    const effects=Object.values(def.nodes).flatMap(node=>node.enter??[]);
    assert.deepEqual(effects.filter(effect=>effect.type==='transit').map(effect=>effect.systemId),path.slice(1),def.id+' transits');
    for(let i=1;i<path.length;i++)assert.ok(neighbors[path[i-1]].includes(path[i]));
    const ambush=effects.filter(effect=>effect.type==='spawn'&&effect.hostile);
    assert.ok(ambush.length&&ambush.every(effect=>effect.systemId!==def.contact.systemId),def.id+' ambush must be past the first gate');
    seen.add(jumps);
  }
  assert.deepEqual([...seen].sort(),[1,2,3]);
  for(const minutes of [4,8])assert.ok(contractPay('convoy',{minutes:minutes+2})>contractPay('convoy',{minutes}),'pay follows time');
  assert.ok(contractPay('convoy',{jumps:1,war:2})>contractPay('convoy',{jumps:1}));
  assert.ok(contractPay('convoy',{jumps:1,piracy:8})>contractPay('convoy',{jumps:1}));
  assert.ok(contractPay('delivery',{minutes:4})>contractPay('delivery',{minutes:3}));
  const calm=convoys.filter(def=>def.contract.risk==='Light opposition');
  const mean=jumps=>{const rows=calm.filter(def=>def.contract.jumps===jumps).map(def=>def.rewards.credits);return rows.reduce((a,b)=>a+b,0)/rows.length;};
  assert.ok(mean(1)<mean(2)&&mean(2)<mean(3),[mean(1),mean(2),mean(3)].join());
});

test('the freighter jumps with the pilot, and waits at the gate (then the contract times out) when the pilot is left behind',()=>{
  const board=generateMissionContracts('contracts-test',2260,0,{flags:{}});
  const def=board.find(entry=>entry.contract.variant==='convoy'&&entry.contract.jumps===1);
  for(const follow of [true,false]){
    const region=newRegion(),world=region.get(def.contact.systemId);
    addPilot(world,'ace','Ace');
    const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1000;
    const all=[...missionDefinitions,...board];
    advanceMissionSystem(region,0,all);
    place(region,pilot,def.contact.systemId,{portId:def.contact.portId});
    assert.ok(missionOrder(region,pilot,{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},all),region.missionGraph.notice);
    const run=()=>region.missionGraph.runs.at(-1),[from,to]=def.contract.route;
    const freighters=()=>findMissionEntities(region,run(),'relief'),freighter=()=>freighters()[0];
    assert.equal(run().node,'leg0');
    const stop=gateStop(from),gate=gatePoint(from),step=()=>{advanceMissionSystem(region,1/30,all);tickRegion(region,1/30);};
    freighters().forEach((ship,i)=>Object.assign(ship,{x:stop[0]+i*90,y:stop[1],z:stop[2]}));
    place(region,pilot,from,{position:[gate[0]+40,gate[1],gate[2]-700]});
    if(follow){
      // Owner 2026-11-29: the freighter holds at the gate until the pilot's jump commits, then goes through the vortex with it.
      requestJump(locate(region,pilot.id),pilot.id,{destination:to});
      for(let i=0;i<30*90&&run().node==='leg0';i++)step();
      assert.equal(run().node,'leg1','the first leg ends when the freighter has gone through with the pilot');
      assert.equal(run().groups.relief.systemId,to,'the freighter has gone through');
      assert.ok(region.get(to).traffic.includes(freighter()));
      assert.equal(locate(region,pilot.id),region.get(to),'the pilot went through too');
      const before=[freighter().x,freighter().z];
      for(let i=0;i<30*20;i++)step();
      assert.equal(run().stage,'active');
      assert.ok(Math.hypot(freighter().x-before[0],freighter().z-before[1])>20,'the freighter flies on with the pilot');
    }else{
      const spot=[freighter().x,freighter().z];
      for(let i=0;i<30*60;i++)step();
      assert.equal(run().node,'leg0','a pilot beside the freighter who does not jump does not take it through');
      assert.equal(run().stage,'active','still waiting inside the time allowed');
      assert.ok(Math.hypot(freighter().x-spot[0],freighter().z-spot[1])<60,'the freighter waits at the gate');
      for(let i=0;i<Math.ceil(run().definitionSnapshot.nodes.leg0.timeout)*30;i++)step();
      assert.equal(run().stage,'failure','the contract fails when the time runs out');
    }
  }
});
