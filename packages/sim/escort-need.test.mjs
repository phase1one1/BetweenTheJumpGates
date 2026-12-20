// Every generated escort contract needs its escort (owner 2026-12-19: "make sure we test them that intervention is needed to stop them from being lost").
// A pilot who flies along and never fires loses the freighters and the contract; a pilot who beats the raiders saves them. Real contracts from the board,
// through the server's own tick. These are the samples; escort-need-sweep.test.mjs flies every level, distance and convoy size.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateMissionContracts} from './mission-contracts.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {berthWait,gateArrival,gateStop,missionWorld,rendezvousPoint} from './mission-routes.mjs';
import {contractPay,expectedMinutes} from './contract-pay.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {safeSpace} from './space-law.mjs';
import {boardConvoy,convoyShips,flies,flyConvoy,reloadRun} from './convoy-flight-support.mjs';

const board=['need-a','need-b'].flatMap(seed=>[2258,2260,2262].flatMap(year=>generateMissionContracts(seed,year,0)));
const convoys=board.filter(def=>def.contract.variant==='convoy'),ordinary=convoys.filter(boardConvoy);
const hostile=effect=>effect.type==='spawn'&&effect.hostile;
const gap=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),point=([x,y,z])=>({x,y,z});
const packsOf=node=>[...node.enter.filter(hostile).map(effect=>({after:0,effect})),...(node.events??[]).flatMap(event=>event.effects.filter(hostile).map(effect=>({after:event.after,effect})))];

test('raiders wait in every system after the first, in sequence, and the berth stays shut until the last of them is beaten',()=>{
  assert.ok(convoys.length>40);
  validateMissionDefinitions([1,2,3].map(jumps=>ordinary.find(def=>def.contract.jumps===jumps)));
  for(const def of convoys){
    const {route}=def.contract,groups=[];
    route.forEach((systemId,i)=>{
      const node=def.nodes['leg'+i],packs=packsOf(node),last=i===route.length-1;
      assert.equal(packs.length,i===0?0:last?2:1,def.id+' leg'+i);
      packs.forEach(({after,effect},n)=>{
        groups.push(effect.group);
        assert.ok(effect.systemId===systemId&&effect.awake&&effect.attackGroup==='relief',effect.group);
        assert.ok(encounterPositionClear(missionWorld(systemId),effect.position,100),def.id+' '+effect.group+' appears in clear space');
        if(n)assert.ok(after-packs[n-1].after>=45,'time for the first fight before the next pack');
      });
      const stop=node.enter.find(effect=>effect.group==='relief').route.stop;
      if(last){
        assert.deepEqual(stop.threat,packs.map(pack=>pack.effect.group));
        assert.ok(gap(packs[1].effect.position,node.objective.destination)>6000,'the second pack does not appear on top of the freighters');
        assert.ok(node.timeout>stop.seconds+60,'the berth opens before the leg runs out');
      }
    });
    assert.equal(new Set(groups).size,groups.length);
  }
});

test('freighters wait where they can be hit: outside the safe zone of the station and the gate, every one of them',()=>{
  for(const systemId of new Set(convoys.flatMap(def=>def.contract.route.slice(1)))){
    const world=missionWorld(systemId),end=rendezvousPoint(systemId);
    assert.ok(end,systemId+' has a rendezvous');
    assert.ok(gap(end,gateArrival(systemId))>3000,systemId+' has a last leg to fly, '+Math.round(gap(end,gateArrival(systemId))));
    // Up to three bulk freighters line astern reach about 500 m behind the lead.
    for(const [dx,dz] of [[0,0],[500,0],[-500,0],[0,500],[0,-500]])assert.ok(!safeSpace(world,point([end[0]+dx,end[1],end[2]+dz])),systemId+' rendezvous is in a safe zone');
    assert.ok(!safeSpace(world,point(gateStop(systemId))),systemId+' gate stop');
  }
});

test('more waves and more distance pay more, and every saved freighter after the first still adds its bonus',()=>{
  const job={escortMetres:9000,escortPace:180,jumps:1},pay=extra=>contractPay('convoy',{minutes:expectedMinutes({...job,...extra}),jumps:extra.jumps??1});
  assert.ok(pay({fights:3})>pay({fights:2})&&pay({fights:2})>pay({fights:1}),'each wave pays');
  assert.ok(pay({fights:2,escortMetres:18000})>pay({fights:2}),'each stretch pays');
  const median=jumps=>{const rows=ordinary.filter(def=>def.contract.jumps===jumps).map(def=>def.rewards.credits).sort((a,b)=>a-b);return rows[rows.length>>1];};
  assert.ok(median(3)>median(2)&&median(2)>median(1),[1,2,3].map(median).join());
  for(const def of ordinary)assert.equal(def.rewards.perSurvivor?.credits,convoyShips(def).length>1?30:undefined);
});

test('the card, the briefing and the berth tell the pilot that the freighters need them',()=>{
  for(const def of convoys){
    assert.match(def.brief.failure,/raiders in every system after the first.*won’t survive them without you/,def.id);
    assert.match(def.stakes,/will not survive them without you/,def.id);
    for(const text of [def.brief.failure,def.stakes])assert.doesNotMatch(text,/Ambush fighter|frigate/i);
  }
  assert.ok(berthWait(['a'],[0,0,0],3).seconds>berthWait(['a'],[0,0,0],1).seconds);
});

test('an escort who never fires loses the freighter and the contract',t=>{
  const def=ordinary.find(entry=>entry.contract.jumps===1&&convoyShips(entry).length===1&&convoyShips(entry)[0].hullId==='cargo');
  const game=flyConvoy(def,{beat:null,immortal:true,level:10});
  t.diagnostic(JSON.stringify({lost:game.losses,hit:game.hit,legs:game.legSeconds}));
  assert.equal(game.run().stage,'failure');assert.equal(game.ships().filter(flies).length,0);
  assert.ok(game.hit.leg1>=24,'time to answer first: '+game.hit.leg1);
});

test('a pilot who beats each pack 30 s after it comes saves a freighter, also across a save, a load and a break in the middle of a wave',()=>{
  const def=ordinary.find(entry=>entry.contract.jumps===1&&convoyShips(entry).length===2),seen={};
  const game=flyConvoy(def,{beat:30,level:0,watch:g=>{
    const run=g.run();if(run.node!=='leg1')return;
    const second=run.groups.ambush1b;
    if(!second&&run.elapsed>50){seen.waiting??=g.ships().filter(flies).every(ship=>!ship.missionArrived);}
    if(second&&!seen.reloaded&&run.elapsed>70){
      seen.reloaded=true;reloadRun(g);
      // The pilot drops out for twenty seconds with raiders on the freighters, and comes back.
      const world=g.region.get(run.groups.relief.systemId),health=g.ships().map(ship=>ship.hull);seen.raiders=g.raiders().filter(flies).length;
      world.pilots.delete('ace');g.away(20);world.pilots.set('ace',g.pilot);
      assert.deepEqual(g.ships().map(ship=>ship.hull),health,'nobody is lost while the pilot is away');
      assert.equal(g.run().stage,'active');assert.equal(g.raiders().filter(flies).length,seen.raiders);
    }
  }});
  assert.ok(seen.waiting,'the first pack is beaten, the second has not come: no berth yet');
  assert.ok(seen.reloaded&&seen.raiders>0);
  assert.equal(game.run().stage,'success',JSON.stringify(game.losses));
  assert.ok(game.ships().filter(flies).length>=1);
  assert.ok(game.hails.some(hail=>hail.speaker==='Port control'),'the second pack is announced');
});
