// A checkpoint of a long campaign writes the definitions of ended runs once, and a mission transaction shares them. Both rest on one fact: nothing
// changes the definition of an ended run in place. The runs here are real ones, with those definitions frozen, so a change to one would throw.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {checkpointText} from './checkpoint-text.mjs';
import {openMemoryPilotCampaign} from './sortie-save.mjs';
import {attachMissionEngine} from './mission-engine.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {createRegion,locate,tickRegion} from '../../packages/sim/regional.mjs';
import {missionTransaction} from '../../packages/sim/mission-scenarios.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const load=name=>JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/'+name+'.json',import.meta.url),'utf8'));
const freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const ended=region=>region.missionGraph.runs.filter(run=>run.stage!=='active'&&!run.compacted&&run.definitionSnapshot);

function open(name){
  let text;
  const saved=load(name),save=openMemoryPilotCampaign('text',saved,written=>{text=written;}),region=createRegion(),errors=[];
  attachMissionRewardAdapter(region);attachRewardLedger(region);save.restore(region);
  const engine=attachMissionEngine({region,onMessage(){}},missionDefinitions,()=>save.commit(region));save.migrateRegion(region,missionDefinitions);
  region.onError=error=>errors.push(error);
  const [[key,seat]]=Object.entries(saved.seats);assert.ok(save.join(region,'p',key,seat.name,seat.loadoutId));
  return {save,region,engine,errors,pilot:()=>locate(region,'p').pilots.get('p'),written:()=>text};
}

for(const name of ['cargo-clear-compact-held-ended-runs','coda-paged-fall-want','replay-art-replayed-outcome-art'])
  test('the stored text is what JSON.stringify gives, before and after play: '+name,()=>{
    const {save,region,engine,errors,pilot,written}=open(name);
    try{
      assert.ok(ended(region).length,'the save has an ended run with its definition');
      for(const run of ended(region))freeze(run.definitionSnapshot);
      engine.admit(pilot());
      for(let frame=1;frame<=450;frame++){tickRegion(region,1/30);engine.tick(1/30);if(frame%15===0)engine.collect(pilot());save.tick(region,frame);}
      save.commit(region);
      const payload=save.snapshot(region);
      assert.deepEqual(errors,[]);
      assert.equal(checkpointText(payload),JSON.stringify(payload));
      assert.equal(JSON.stringify(JSON.parse(written()).missionGraph),JSON.stringify(region.missionGraph));
    }finally{save.close();}
  });

test('live runs are written as they are, and an ended run follows its new definition and its other fields',()=>{
  const run=(stage,text)=>({id:stage+text,definitionSnapshot:{nodes:{a:{text}}},stage,notice:''});
  const payload={version:7,missionGraph:{serial:1,runs:[run('success','one "quoted"'),run('active','two'),{id:'old',stage:'failure'},run('failure','three')],flags:{}},seats:{}};
  const same=()=>assert.equal(checkpointText(payload),JSON.stringify(payload));
  same();
  payload.missionGraph.runs[1].definitionSnapshot.nodes.a.text='changed';payload.missionGraph.runs[0].notice='paid';same();
  payload.missionGraph.runs[0].definitionSnapshot={nodes:{}};same();
  assert.equal(checkpointText({version:7}),'{"version":7}');
});

test('a refused transaction gives every run back as it was',()=>{
  const {save,region}=open('coda-paged-fall-want');
  try{
    const before=JSON.parse(JSON.stringify(region.missionGraph)),runs=JSON.stringify(region.missionGraph.runs),[run]=ended(region);
    assert.throws(()=>missionTransaction(region,()=>{run.notice='half done';run.history.push({node:'x'});run.definitionSnapshot={};region.missionGraph.flags.half=true;throw Error('refused');}),/refused/);
    assert.deepEqual(JSON.parse(JSON.stringify(region.missionGraph)),before);assert.equal(JSON.stringify(region.missionGraph.runs),runs);
  }finally{save.close();}
});
