import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateMission} from './mission-evaluator.mjs';
import {missionSystemView} from './mission-system.mjs';

for(const choice of ['posted','shortage'])test('Foundry reserves the delivered ore through '+choice,()=>{
  let delivered=false;
  const result=evaluateMission({missionId:'side-foundry',choices:{bin:'fill',price:choice},
    onObjective(c,item){
      assert.equal(item.type,'supply');
      c.pilot.account.commodityCargo={'tungsten-concentrate':3};
      c.place(c.region,c.pilot,item.systemId,{portId:item.portId});
      c.advance(.05);
      assert.equal(c.run().node,'price');
      assert.equal(c.pilot.account.commodityCargo['tungsten-concentrate'],1);
      delivered=true;
    }});
  assert.ok(delivered);
  assert.equal(result.run().stage,'success');
  assert.equal(result.graph().flags['side.foundry'],choice);
  assert.equal(result.pilot.account.commodityCargo['tungsten-concentrate'],1);
  assert.equal(result.run().rewardCredits,70);
  assert.equal(result.pilot.account.credits,choice==='shortage'?1250:1070);
  assert.match(result.definition.nodes.price.text,/receiving bay, reserved/);
});

test('G’Kar recalls the Centauri log at the Babylon 5 rite',()=>{
  let heard=false;
  evaluateMission({missionId:'side-elder',choices:{passage:'custom',rite:'observe'},
    onStep(c,event){
      if(event.kind==='accept')c.graph().flags['ch1.raiderLog']='londo';
      if(event.kind==='scene'&&event.node==='rite'){
        assert.equal(c.pilot.portId,'station');
        assert.ok(c.region.get('epsilon').pilots.has(c.pilot.id));
        heard=missionSystemView(c.region,c.pilot,c.definitions).active.voices.some(v=>v.speaker.includes('G\'Kar'));
      }
    },
    onObjective(c,item){c.place(c.region,c.pilot,item.systemId,{portId:item.portId});c.advance(.05);}});
  assert.ok(heard);
});

for(const choice of ['custom','passage'])test('Elder '+choice+' carries and delivers the plant',()=>{
  let collected=false,delivered=false;
  const result=evaluateMission({missionId:'side-elder',choices:{passage:choice,rite:'observe'},
    onStep(c,event){if(event.kind==='accept'){assert.ok(c.run().cargo['gquan-eth']);collected=true;}},
    onObjective(c,item){
      c.place(c.region,c.pilot,item.systemId,{portId:item.portId});
      c.advance(.05);
      assert.equal(item.type,'deliver');
      assert.equal(c.run().node,'rite');
      delivered=true;
    }});
  assert.ok(collected&&delivered);
  assert.equal(result.run().stage,'success');
  assert.equal(result.graph().flags['side.elder'],choice);
  assert.equal(result.run().rewardCredits,130);
  assert.equal(result.pilot.account.credits,choice==='passage'?1190:1130);
  assert.match(result.definition.nodes.passage.text,/Ves’Tara offers to pay their 60 cr passage/);
});
