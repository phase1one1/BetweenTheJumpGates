import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {BRIEF_REQUIRED,briefProblems,briefAudit,buildMissionSteps,missionNeeds,rewardLine,riskTexts,riskTags,spoilerProblems,laterNames,FURTHER_ORDERS} from './mission-brief.mjs';

const byId=id=>missionDefinitions.find(m=>m.id===id);
const goodBrief={job:'Do the thing.',success:'It works.',failure:'It does not.',risks:['armed-opposition','lasting-choices'],recommend:'Combat-capable ship recommended'};
const deck=(seed,year=2258)=>[0,1,2,3].flatMap(epoch=>generateMissionContracts(seed,year,epoch));

test('brief format: lengths, risk enum and unknown fields',()=>{
  assert.deepEqual(briefProblems(goodBrief),[]);
  assert.deepEqual(briefProblems({...goodBrief,recommend:undefined}),[]);
  assert.ok(briefProblems({...goodBrief,job:'x'.repeat(161)}).some(p=>/brief\.job/.test(p)));
  assert.ok(briefProblems({...goodBrief,success:''}).some(p=>/brief\.success/.test(p)));
  assert.ok(briefProblems({...goodBrief,failure:' padded '}).some(p=>/brief\.failure/.test(p)));
  assert.ok(briefProblems({...goodBrief,recommend:'y'.repeat(81)}).some(p=>/recommend/.test(p)));
  assert.ok(briefProblems({...goodBrief,risks:['surprise-raider']}).some(p=>/risk/.test(p)));
  assert.ok(briefProblems({...goodBrief,risks:['war-lane','war-lane']}).some(p=>/risk/.test(p)));
  assert.ok(briefProblems({...goodBrief,risks:'war-lane'}).some(p=>/risk/.test(p)));
  assert.ok(briefProblems({...goodBrief,extra:1}).some(p=>/unsupported/.test(p)));
  assert.equal(riskTags.length,9);
  assert.deepEqual(riskTexts({risks:['armed-opposition','psi-attention']}),['Armed opposition possible','Psi Corps attention']);
});

test('the graph validator accepts a brief, rejects a malformed one and enforces presence only when strict',()=>{
  const base=generateMissionContracts('brief',2258,0)[0];
  assert.doesNotThrow(()=>validateMissionDefinitions([base]));
  assert.throws(()=>validateMissionDefinitions([{...base,brief:{...base.brief,risks:['nope']}}]),/invalid brief/);
  assert.throws(()=>validateMissionDefinitions([{...base,brief:{...base.brief,job:'z'.repeat(200)}}]),/invalid brief/);
  const {brief,...bare}=base;
  if(BRIEF_REQUIRED)assert.throws(()=>validateMissionDefinitions([bare]),/missing brief/);
  else assert.doesNotThrow(()=>validateMissionDefinitions([bare]));
});

test('steps for a mission that opens with a choice stop at that choice',()=>{
  const steps=buildMissionSteps(byId('side-pier'));
  assert.match(steps[0],/^Talk to Joss Harrow at .+ and choose a course$/);
  assert.deepEqual(steps.slice(1),[FURTHER_ORDERS]);
  assert.doesNotMatch(steps.join(' '),/cutter|petition|Wayfarer|Plain Count/i,'nothing after the choice is named');
});

test('steps for a delivery chain use real berth and cargo names',()=>{
  const delivery=deck('steps').find(m=>m.id.startsWith('contract-delivery'));
  assert.ok(delivery);
  const steps=buildMissionSteps(delivery);
  assert.equal(steps.length,1);
  const cargo=delivery.nodes[delivery.start].enter?.find(effect=>effect.type==='cargo')?.name??Object.values(delivery.nodes).flatMap(node=>node.enter??[]).find(effect=>effect.type==='cargo').name;
  assert.ok(steps[0].startsWith('Deliver '+cargo+' to '),steps[0]);
  assert.doesNotMatch(steps[0],/dispatch-pump|undefined/);
});

test('steps for an escort name the charge, never the attackers; disable then escort then dock chains',()=>{
  const all=deck('escort');
  const convoy=all.find(m=>m.id.startsWith('contract-convoy'));
  assert.ok(convoy);
  const steps=buildMissionSteps(convoy);
  assert.equal(steps.length,convoy.contract.jumps+1,'one step per system on the gate route');
  assert.ok(steps[0].startsWith('Keep '+convoy.nodes.leg0.enter[0].ships[0].name+' '),steps[0]);
  assert.match(steps[0],/ safe until it reaches /);
  assert.doesNotMatch(steps.join(' '),/Ambush|fighter/i);
  // Recovery is off the boards until its disable fight is winnable (2026-11-28); when it returns, its chain is checked again.
  const recovery=all.find(m=>m.id.startsWith('contract-recovery'));
  if(recovery){
  const chain=buildMissionSteps(recovery);
  assert.match(chain[0],/^Deal with the threat at /);
  assert.doesNotMatch(chain[0],/Hijack|Jackal|stolen/i);
  assert.match(chain[1],/^Keep Recovery witness tender safe until/);
  assert.match(chain[2],/^Dock at /);
  }
});

test('steps map travel, dock and parallel objectives and skip waits',()=>{
  const def={contact:{name:'Ann',systemId:'epsilon',portId:'station'},start:'a',nodes:{
    a:{objective:{type:'travel',systemId:'new_harbor',position:[0,0,0],radius:100},onSuccess:'w'},
    w:{objective:{type:'wait',seconds:5},onSuccess:'b'},
    b:{objective:{type:'dock',systemId:'new_harbor',portId:'harbor'},onSuccess:'c'},
    c:{objective:{type:'all',objectives:[{type:'travel',systemId:'epsilon',position:[0,0,0],radius:100},{type:'dock',systemId:'epsilon',portId:'station'}]},onSuccess:'success'}}};
  const steps=buildMissionSteps(def);
  assert.equal(steps[0],'Fly to Ross 128');
  assert.match(steps[1],/^Dock at /);
  assert.match(steps[2],/^Fly to Epsilon$/);
  assert.match(steps[3],/^Dock at /);
  assert.equal(steps.length,4);
});

test('a later choice ends the list with further orders only when the graph continues',()=>{
  const def={contact:{name:'Ann',systemId:'epsilon',portId:'station'},start:'a',nodes:{
    a:{objective:{type:'dock',systemId:'epsilon',portId:'station'},onSuccess:'b'},
    b:{speaker:{name:'Voss',role:'x',channel:'local'},objective:{type:'choice'},choices:[{id:'x',next:'success'},{id:'y',next:'c'}]},
    c:{objective:{type:'dock',systemId:'epsilon',portId:'station'},onSuccess:'success'}}};
  const steps=buildMissionSteps(def);
  assert.equal(steps.length,3);
  assert.match(steps[1],/^Talk to Voss and choose a course$/);
  assert.equal(steps[2],FURTHER_ORDERS);
  def.nodes.b.choices[1].next='failure';
  assert.ok(!buildMissionSteps(def).includes(FURTHER_ORDERS));
});

test('every authored and generated mission yields readable steps',()=>{
  for(const definition of [...missionDefinitions,...deck('all')]){
    const steps=buildMissionSteps(definition);
    assert.ok(steps.length>=1&&steps.length<=9,definition.id);
    assert.ok(steps.every(step=>typeof step==='string'&&step.length>3&&!/undefined|\[object/.test(step)),definition.id+' '+steps.join('|'));
  }
});

test('a card says where to report back, and what goods and space an order needs',()=>{
  assert.deepEqual(buildMissionSteps(byId('convoy-clinic-stock')),['Bring 4 Medical supplies to Narn Relief Anchorage (Narn)','Report back at Mokafa Station (Mokafa)']);
  const order=deck('needs').find(m=>m.id.startsWith('contract-supply')),item=order.nodes.supply.objective;
  assert.ok(missionNeeds(order).some(need=>need.startsWith(item.quantity+' free hold units for '+item.quantity+' ')&&need.endsWith(', which you buy or bring yourself')),missionNeeds(order).join());
});

test('requirements read from the configuration',()=>{
  const needs=missionNeeds(byId('ch3-severed-dreams'),{titleOf:id=>byId(id)?.title??id});
  assert.ok(needs.includes('Only during 2260'));
  assert.ok(needs.some(n=>/^Resolve earlier: /.test(n)&&n.includes(byId('ch2-twilight').title)));
  const delivery=deck('needs').find(m=>m.id.startsWith('contract-delivery'));
  assert.ok(missionNeeds(delivery).includes('2 free hold units'));
  assert.ok(missionNeeds({requirements:{rank:2},nodes:{}}).some(n=>/Combat rank .+ or higher/.test(n)));
  assert.ok(missionNeeds({brief:{recommend:'Combat-capable ship recommended'},nodes:{}}).includes('Combat-capable ship recommended'));
});

test('one-line reward',()=>{
  assert.equal(rewardLine({credits:520,rewardFamily:'plating',odds:{Regular:80,Rare:15,Unique:5}}),'520 cr per pilot + armor plating (chance of Rare or Unique)');
  assert.equal(rewardLine({credits:110}),'110 cr per pilot');
  assert.equal(rewardLine({credits:90,rewardFamily:'weapon',odds:{Regular:100,Rare:0,Unique:0}}),'90 cr per pilot + weapons');
  assert.match(rewardLine({credits:100,permits:['haven']}),/technomage haven authorization/);
});

test('generated contracts carry a valid templated brief that names no hostile',()=>{
  for(const seed of ['a','b'])for(const year of [2258,2262]){
    for(const contract of deck(seed,year)){
      assert.deepEqual(briefProblems(contract.brief),[],contract.id);
      assert.deepEqual(spoilerProblems(contract),[],contract.id);
    }
    for(let epoch=0;epoch<4;epoch++)assert.doesNotThrow(()=>validateMissionDefinitions(generateMissionContracts(seed,year,epoch)));
  }
});

test('spoiler check flags names first met after the start node and spares the issuer and opening scene',()=>{
  const base={contact:{name:'Tomas Rusk',systemId:'gorash',portId:'gorash-port'},premise:'Tomas Rusk asks for help.',start:'a',nodes:{
    a:{speaker:{name:'Mara Voss',role:'x',channel:'local'},enter:[{type:'spawn',group:'escort-group',systemId:'gorash',position:[0,0,0],ships:[{hullId:'cargo',name:'Clinic shuttle'}]}],objective:{type:'dock',systemId:'gorash',portId:'gorash-port'},onSuccess:'b'},
    b:{enter:[{type:'spawn',group:'night-cutters',systemId:'gorash',position:[0,0,0],hostile:true,ships:[{hullId:'raider',name:'Sable Hand'}]}],objective:{type:'destroy',group:'night-cutters'},onSuccess:'success'}}};
  assert.deepEqual(spoilerProblems(base),[]);
  assert.deepEqual(laterNames(base).sort(),['Sable Hand','night cutters']);
  assert.deepEqual(spoilerProblems({...base,premise:'Mara Voss and the Clinic shuttle wait.'}),[]);
  assert.deepEqual(spoilerProblems({...base,brief:{...goodBrief,job:'Survive the Sable Hand ambush.'}}),['Sable Hand']);
  assert.deepEqual(spoilerProblems({...base,premise:'Beware the night cutters.'}),['night cutters']);
  assert.deepEqual(spoilerProblems({...base,premise:'The Sable Handler is unrelated.'}),[],'whole-name matches only');
});

test('catalog audit: every brief that exists is well formed (missing briefs are reported, not fatal, until strict)',()=>{
  const audit=briefAudit(missionDefinitions);
  assert.equal(audit.total,missionDefinitions.length);
  assert.deepEqual(audit.invalid,[]);
  if(BRIEF_REQUIRED)assert.deepEqual(audit.missing,[]);
  console.log('brief audit: '+audit.missing.length+' of '+audit.total+' missions lack a brief; '+audit.spoilers.length+' have a spoiler in premise or brief');
});
