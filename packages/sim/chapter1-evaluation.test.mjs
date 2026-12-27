import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateMission} from './mission-evaluator.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {landWard} from './mission-autoplay-support.mjs';

for(const timeout of [false,true]){
  test('Firing Line: surviving raiders, '+(timeout?'overdue trader':'safe arrival'),()=>{
    const result=evaluateMission({
      missionId:'ch1-firing-line',
      choices:{charter:'carry',report:'truth',log:'garibaldi',traderLost:'reportLoss'},
      onObjective(c,objective){
        if(objective.type==='deliver')c.place(c.region,c.pilot,objective.systemId,{portId:objective.portId});
        else{
          assert.equal(objective.type,'escort');
          const [ward]=findMissionEntities(c.region,c.run(),objective.group);
          c.place(c.region,c.pilot,objective.systemId,{position:[ward.x,ward.y+50,ward.z]});
          c.advance(.1);
          c.advance(4.1);
          const enemies=['lane-jackals','runner'].flatMap(group=>findMissionEntities(c.region,c.run(),group));
          assert.equal(enemies.length,2);
          assert.ok(enemies.every(ship=>ship.hull>0));
          if(timeout){
            c.advance(c.run().definitionSnapshot.nodes.trader.timeout+1);
            assert.ok(ward.hull>0);
            return;
          }
          const [x,y,z]=objective.destination;
          landWard(ward,[x,y,z]);
          c.place(c.region,c.pilot,objective.systemId,{position:[x,y+50,z]});
        }
        c.advance(.5);
      }
    });
    const scene=result.trace.find(e=>e.kind==='scene'&&e.node===(timeout?'traderLost':'log'));
    assert.ok(scene?.text,'scene visible');
    assert.doesNotMatch(scene.text,timeout?/broke up|no survivors/i:/from the raider wreck/i);
    assert.equal(result.run().stage,timeout?'failure':'success');
  });
}

for(const [rusk,scanned] of [['hide',false],['hide',true],['turnover',false]]){
  test('Chrysalis: year turns at resolution after '+(scanned?'customs seizure':'safe delivery')+', '+rusk,()=>{
    const result=evaluateMission({
      missionId:'ch1-chrysalis',
      choices:{jammed:'go',rusk,bar:'command',record:'whole',seized:'reportSeizure'},
      onStep(c,event){
        if(event.stage==='active')assert.equal(c.graph().year,2258,'year at '+event.node);
      },
      onObjective(c,objective){
        if(objective.type==='travel'){
          c.place(c.region,c.pilot,objective.systemId,{position:objective.position});
        }else if(objective.type==='smuggle'&&scanned){
          const [cutter]=findMissionEntities(c.region,c.run(),objective.detectorGroup);
          c.place(c.region,c.pilot,objective.systemId,{position:[cutter.x+75,cutter.y,cutter.z]});
        }else if(['smuggle','deliver','dock'].includes(objective.type)){
          c.place(c.region,c.pilot,objective.systemId,{portId:objective.portId});
        }else if(objective.type==='all'){// drifts past the crates and the wreckage until each step is over
          c.advance(c.run().definitionSnapshot.nodes[c.run().node].timeout??40);
        }else if(objective.type==='wait'){
          c.advance(objective.until?40:objective.seconds+1);
        }else if(objective.type==='any'){// the two unmarked ships at Io
          for(const ship of findMissionEntities(c.region,c.run(),'io-cleaners'))Object.assign(ship,{hull:0,destroyed:true});
        }else{
          assert.fail('unhandled Chrysalis objective: '+objective.type);
        }
        c.advance(.5);
      }
    });
    assert.equal(result.graph().year,2259);
    assert.equal(result.run().stage,scanned?'failure':'success');
    assert.equal(result.graph().flags['ch1.ruskRecord'],scanned?undefined:'whole');
  });
}
