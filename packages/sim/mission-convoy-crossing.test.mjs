import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {applyMissionEffect,findMissionEntities,rememberMissionEntities} from './mission-scenarios.mjs';
import {startWardGateRun,stepWardGateRun,wardGateSeconds} from './ward-gate.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';

const definition=missionDefinitions.find(d=>d.id==='ch1-mind-war');
const transit=definition.nodes.crossing.enter.find(e=>e.type==='transit');
function convoy(){
  const region=createRegion(),run={id:'convoy',node:'depart',stage:'active',members:[],groups:{},receipts:[],definitionSnapshot:definition};
  const apply=(effect,key)=>applyMissionEffect(region,{},run,effect,key);
  const spawn=structuredClone(definition.nodes.depart.enter.find(e=>e.group===transit.group));
  spawn.ships[0].count=2;
  const attackers=definition.nodes.depart.enter.find(e=>e.hostile);
  apply(spawn,'spawn');apply(attackers,'pursuit');
  apply({...attackers,group:'unrelated',attackGroup:undefined},'unrelated');
  const group=name=>findMissionEntities(region,run,name);
  const source=region.get(spawn.systemId),destination=region.get(transit.systemId);
  const cross=(ship,world=source)=>{
    startWardGateRun(ship);
    ship.missionGateDone=stepWardGateRun(ship,world.gate,wardGateSeconds);
    assert.ok(ship.missionGateDone);
    ship.missionExit={kind:'gate'};
  };
  const [a,b]=group(transit.group);
  a.hull-=5;b.armor=Math.max(0,b.armor-2);
  return {region,run,apply,source,destination,a,b,cross,record:run.groups[transit.group],
    pursuer:group(attackers.group)[0],bystander:group('unrelated')[0],transfer:()=>apply(transit,'crossing')};
}

test('a partial gate crossing is atomic, then keeps both damaged hulls and retires only the bound pursuit once',()=>{
  const {source,destination,region,run,a,b,cross,transfer,pursuer,bystander,record}=convoy();
  const damage=[a.hull,b.armor];
  cross(a);startWardGateRun(b);
  assert.throws(transfer,/not finished/);
  assert.equal(record.systemId,source.systemId);
  assert.ok([a,b,pursuer,bystander].every(ship=>source.traffic.includes(ship)&&!destination.traffic.includes(ship)));
  assert.ok(!run.receipts.includes('crossing'));
  cross(b);rememberMissionEntities(region,run);
  transfer();transfer();
  assert.equal(run.receipts.filter(key=>key==='crossing').length,1);
  assert.ok(!source.traffic.includes(pursuer)&&source.traffic.includes(bystander));
  assert.deepEqual([a.hull,b.armor],damage);
  for(const ship of [a,b]){
    assert.ok(!source.traffic.includes(ship));
    assert.equal(destination.traffic.filter(s=>s===ship).length,1);
    assert.ok(!ship.missionGateDone&&!ship.missionGateRun&&!ship.missionExit);
    assert.ok(!record.outcomes[ship.id].gateCrossed&&!record.outcomes[ship.id].exit);
  }
});

for(const loss of ['destroyed','disabled'])test('a '+loss+' ferry stays in the source while its damaged companion completes two legs',()=>{
  const {region,run,source,destination,a,b,record,cross,transfer,apply}=convoy();
  // Losing the first ship must not promote a fresh hull or discard the old roster.
  if(loss==='disabled')startWardGateRun(a);
  else cross(a);
  a[loss]=true;
  if(loss==='destroyed')a.hull=0;
  b.hull-=7;
  const damage=b.hull;
  cross(b);transfer();
  assert.ok(source.traffic.includes(a)&&!source.traffic.includes(b)&&!a.missionGateRun);
  assert.ok(!destination.traffic.includes(a)&&destination.traffic.includes(b));
  assert.deepEqual(findMissionEntities(region,run,transit.group).map(s=>s.id),[b.id]);
  assert.equal(b.hull,damage);
  assert.equal(record.outcomes[a.id][loss],true);
  assert.equal(testMissionPredicate({groupExited:{group:transit.group,kind:'gate'}},{},run),false);
  assert.equal(record.outcomes[b.id].hull,damage);
  assert.equal(testMissionPredicate({groupDown:transit.group},{},run),false);
  cross(b,destination);
  apply({...transit,systemId:source.systemId},'return');
  assert.equal(source.traffic.filter(s=>s===a).length,1);
  assert.equal(source.traffic.filter(s=>s===b).length,1);
  assert.equal(record.outcomes[a.id][loss],true);
  assert.ok(!b.missionExit&&!b.missionGateDone&&b.hull===damage);
  b.disabled=true;rememberMissionEntities(region,run);
  assert.equal(testMissionPredicate({groupDown:transit.group},{},run),true);
});

test('a physical crossing without a survivor fails without moving or retiring anybody',()=>{
  const {source,a,b,cross,pursuer,transfer}=convoy();
  cross(a);a.disabled=true;b.destroyed=true;b.hull=0;
  assert.throws(transfer,/no longer able/);
  assert.ok([a,b,pursuer].every(s=>source.traffic.includes(s)));
});

test('an unmarked legacy transfer keeps its all-or-nothing rule and authored exit',()=>{
  const {destination,a,b,transfer}=convoy();
  b.disabled=true;
  assert.throws(transfer,/no longer able/);
  b.disabled=false;transfer();
  assert.ok([a,b].every(s=>destination.traffic.includes(s)&&s.y===transit.position[1]));
});
