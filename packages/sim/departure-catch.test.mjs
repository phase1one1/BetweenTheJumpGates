import test from 'node:test';
import assert from 'node:assert/strict';
import {departureTemplates,departureLine,speakerTone,stableHash,waitingSceneAt,nodeNavigationTarget} from './departure-catch.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {portById} from './port-services.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {sceneWaitingText} from '../../apps/client/mission-guidance.mjs';

const speaker={name:'Ta’Ren',role:'Narn elder'};

test('the template pool is deterministic and inserts the speaker name',()=>{
  assert.ok(departureTemplates.length>=8&&departureTemplates.length<=12);
  for(const entry of departureTemplates)assert.match(entry.text,/\{name\}/);
  const a=departureLine({missionId:'side-elder',nodeKey:'An observance',speaker});
  assert.equal(a,departureLine({missionId:'side-elder',nodeKey:'An observance',speaker}));
  assert.ok(a.includes('Ta’Ren')&&!a.includes('{name}'));
  const seen=new Set();
  for(let index=0;index<60;index++)seen.add(departureLine({missionId:'m'+index,nodeKey:'n',speaker:{name:'X',role:'Elder'}}));
  assert.ok(seen.size>=4,'different scenes get different lines');
  assert.equal(stableHash('side-elder|x'),stableHash('side-elder|x'));
});

test('the pool follows the speaker role, and an authored line wins',()=>{
  assert.equal(speakerTone('Narn elder'),'solemn');
  assert.equal(speakerTone('Customs officer'),'official');
  assert.equal(speakerTone('Cargo broker'),'trade');
  assert.equal(speakerTone('Cook'),'plain');
  for(let index=0;index<40;index++){
    const line=departureLine({missionId:'t'+index,nodeKey:'k',speaker:{name:'Bo',role:'Cook'}});
    assert.ok(!departureTemplates.some(entry=>['solemn','official','trade'].includes(entry.tone)&&line===entry.text.replace('{name}','Bo')));
  }
  assert.equal(departureLine({speaker,departLine:'  {name} blocks the hatch.  '}),'Ta’Ren blocks the hatch.');
  assert.ok(departureLine({}).startsWith('Someone')||departureLine({}).includes('Someone'));
});

const row=(extra={})=>({joined:true,status:'active',objectiveType:'choice',scene:{kind:'landing',systemId:'epsilon',portId:'station',here:true},
  actions:[{action:'choose',enabled:true,id:'choice:a'},{action:'leave'}],...extra});
const here={docked:true,systemId:'epsilon',portId:'station'};

test('a waiting scene blocks departure only for the pilot and berth it belongs to',()=>{
  const waiting=row();
  assert.equal(waitingSceneAt([waiting],here),waiting);
  assert.equal(waitingSceneAt([waiting],{...here,docked:false}),null);
  assert.equal(waitingSceneAt([waiting],{...here,portId:'wayfarer'}),null);
  assert.equal(waitingSceneAt([waiting],{...here,systemId:'other'}),null);
  assert.equal(waitingSceneAt([row({joined:false})],here),null,'an uncommitted pilot is not caught');
  assert.equal(waitingSceneAt([row({status:'success'})],here),null);
  assert.equal(waitingSceneAt([row({objectiveType:'dock'})],here),null);
  assert.equal(waitingSceneAt([row({scene:{kind:'comms'}})],here),null,'a comms scene is not a berth scene');
  assert.equal(waitingSceneAt([row({actions:[{action:'choose',enabled:false}]})],here),null,'nothing this pilot can answer');
  assert.equal(waitingSceneAt([row({objectiveType:'dock'}),waiting],here),waiting);
  assert.equal(waitingSceneAt(undefined,here),null);
});

test('the Journal and HUD name the waiting scene and route to its berth',()=>{
  const away={...row({speaker,scene:{kind:'landing',systemId:'epsilon',portId:'station',here:false}}),runId:'r1',title:'A plant for the Narn holy day'};
  const text=sceneWaitingText(away);
  assert.match(text,/^Ta’Ren is waiting for your answer at /);
  assert.ok(text.includes(portById.get('station')?.name??'Epsilon'));
  const target=missionNavigationObjective(away);
  assert.deepEqual([target.systemId,target.siteId],['epsilon','station']);
  assert.equal(missionNavigationObjective({...away,scene:{...away.scene,here:true}}),undefined);
  assert.equal(missionNavigationObjective({...away,scene:{kind:'comms'}}),undefined);
});

// Every node of every authored and generated definition must tell the HUD where to go, or say explicitly that nowhere is needed.
const generated=[];
for(const seed of ['nav-a','nav-b','nav-c'])for(const year of [2258,2260,2262])for(let epoch=0;epoch<6;epoch++)generated.push(...generateMissionContracts(seed,year,epoch));

test('navigation sweep: no mission node is a dead end',()=>{
  const failures=[];let nodes=0,scenes=0;
  for(const definition of [...missionDefinitions,...generated]){
    for(const [nodeId,node] of Object.entries(definition.nodes)){
      nodes++;
      const target=nodeNavigationTarget(definition,nodeId);
      const label=definition.id+'/'+nodeId;
      if(!target){failures.push(label+' has no navigation target');continue;}
      if(target.kind==='none'){
        if(!['wait','comms scene in flight'].includes(target.reason))failures.push(label+' none for '+target.reason);
        continue;
      }
      if(!systemNames[target.systemId])failures.push(label+' unknown system '+target.systemId);
      if(target.kind==='berth'){
        if(!portById.has(target.portId))failures.push(label+' unknown berth '+target.portId);
        if(node.objective.type==='choice')scenes++;
      }
    }
  }
  assert.deepEqual(failures,[]);
  assert.ok(nodes>200&&scenes>10,'swept '+nodes+' nodes, '+scenes+' landing scenes');
});
