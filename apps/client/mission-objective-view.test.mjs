import assert from 'node:assert/strict';
import {test} from 'node:test';
import {clockText,clockView,checklistView,defenseGridView,drawDefenseGrid} from './mission-objective-view.mjs';
import {roleTag} from './mission-roles.mjs';
import {missionUiParts} from './port-key.mjs';
import {stateKey} from './state-key.js';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {chargeBeamView,startChargeBeam} from '../../packages/sim/charge-beam.mjs';

test('the countdown reads minutes and seconds and warns under a minute',()=>{
  assert.equal(clockText(252),'4:12');assert.equal(clockText(59.2),'1:00');assert.equal(clockText(0),'0:00');assert.equal(clockText(NaN),'0:00');
  assert.deepEqual(clockView({status:'active',timeLeft:252}),{text:'Time left 4:12',warning:false});
  assert.equal(clockView({status:'active',timeLeft:60}).warning,true);assert.equal(clockView({status:'active',timeLeft:61}).warning,false);
  assert.match(clockView({status:'active',timeLeft:420,timerHeld:true}).text,/^Time limit 7:00 · starts when you arrive/);
  assert.equal(clockView({status:'active',timeLeft:420,timerHeld:true}).warning,false);
  assert.equal(clockView({status:'active'}),null,'no time limit, no clock');
  assert.equal(clockView({status:'success',timeLeft:10}),null);
});

test('Endgame lists only surviving charging batteries against the shared deadline, including stored charges',()=>{
  const definition=missionDefinitions.find(item=>item.id==='ch4-endgame'),grid=definition.nodes.grid;
  const warning=grid.events.find(event=>event.id==='scorched-earth');
  const pilot={id:'captain'},world={systemId:'sol',traffic:[]};
  const run={id:'test',stage:'active',members:[pilot],node:'grid',elapsed:warning.after,groups:{},definitionSnapshot:definition};
  const region={missionGraph:{runs:[run]}};
  const active={runId:run.id,timeLeft:grid.timeout-run.elapsed};
  const read=()=>clockView(active,chargeBeamView(region,world,pilot)?.chargeBeams,world.traffic);
  assert.equal(read().platforms,undefined);
  for(const effect of warning.effects){
    const ship=grid.enter.find(item=>item.group===effect.group).ships[0];
    const ids=Array.from({length:ship.count},(_,i)=>effect.group+i);
    run.groups[effect.group]={systemId:'sol',ids};
    for(const id of ids)world.traffic.push({...ship,id,hull:10});
    startChargeBeam(run,effect,run.id+':grid:event:scorched-earth:'+effect.group);
  }
  assert.deepEqual(read().platforms,['Centre ×2','West ×2','North America outer','North America inner']);
  assert.equal(read().text,'Grid fires in '+clockText(active.timeLeft));
  assert.equal(clockView({...active,runId:'other'},chargeBeamView(region,world,pilot).chargeBeams,world.traffic).platforms,undefined);
  for(const ship of world.traffic)ship.disabled=true;
  active.timeLeft=30;
  assert.deepEqual(read(),{text:'Grid fires in 0:30',warning:true,platforms:['North America inner']});
  for(const ship of world.traffic)ship.destroyed=true;
  assert.equal(read().platforms,undefined);
});

test('the checklist lists each leaf of a multi-objective node and nothing for a single one',()=>{
  const row={objectiveType:'all',objectives:[{id:'r:n:0',line:'Escort the Mage transport to its destination',text:'Keep the convoy alive until arrival',status:'active'},{id:'r:n:1',line:"Disable the Broker’s scout — don't destroy it",text:'x',status:'complete'}]};
  assert.deepEqual(checklistView(row),[{done:false,text:'Escort the Mage transport to its destination'},{done:true,text:"Disable the Broker’s scout — don't destroy it"}]);
  assert.deepEqual(checklistView({objectiveType:'disable',objectives:[row.objectives[1]]}),[]);
  assert.deepEqual(checklistView({objectiveType:'all',objectives:[...row.objectives,{id:'r:n:optional:o',text:'Optional: x',status:'active'}]}).length,2,'the optional row is not a checklist line');
});

test('a timed position hold has live HUD progress while an ordinary wait stays quiet',()=>{
  const row={objectiveType:'wait',objectives:[{id:'r:n:0',objectiveType:'wait',status:'active',progress:'Holding position · 1 / 3 s',showProgressOnHud:true}]};
  assert.deepEqual(checklistView(row),[{done:false,text:row.objectives[0].progress}]);
  delete row.objectives[0].showProgressOnHud;
  assert.deepEqual(checklistView(row),[]);
});

test('a single gate escort shows the live crossing tally',()=>{
  const escort={objectiveType:'escort',objectives:[{id:'r:n:0',status:'active',line:'Escort the transports',progress:'0 / 2 escaped',showProgressOnHud:true}]};
  assert.deepEqual(checklistView(escort),[{done:false,text:'0 / 2 escaped'}]);
  Object.assign(escort.objectives[0],{status:'complete',progress:'1 / 2 escaped'});
  assert.deepEqual(checklistView(escort),[{done:true,text:'1 / 2 escaped'}]);
});

function defend(percent){
  return {objectiveType:'defend',timeLeft:93,objectives:[{id:'r:n:0',status:'active',showProgressOnHud:true,progress:'Defense progress',
    grid:{label:'Station defenses',percent,bonusEarned:false,bonusCredits:280}}]};
}

test('a grid replaces only its own progress line and keeps the timer and other objectives',()=>{
  const row=defend(85),item=row.objectives[0];
  assert.deepEqual(checklistView(row),[]);
  assert.equal(clockView(row).text,'Time left 1:33');
  row.objectiveType='all';
  row.objectives.push({id:'r:n:1',line:'Protect the shuttle',status:'complete'},{...item,id:'r:n:optional:scan'});
  assert.deepEqual(checklistView(row),[{done:true,text:'Protect the shuttle'}]);
  for(const grid of [undefined,{percent:NaN,label:'Station defenses'},{percent:60,label:''}]){
    item.grid=grid;
    assert.equal(defenseGridView(row),null);
    assert.equal(checklistView(row)[0].text,item.progress,'a missing or invalid grid falls back to text');
  }
});

test('the grid warns at half strength and a quarter, with failure only at zero',()=>{
  for(const [percent,state] of [[100,'steady'],[51,'steady'],[50,'warning'],[26,'warning'],[25,'critical'],[.1,'critical'],[0,'failed']]){
    assert.equal(defenseGridView(defend(percent)).state,state);
  }
  assert.equal(defenseGridView(defend(105)).percent,100);
  assert.equal(defenseGridView(defend(-4)).percent,0);
});

test('the live meter updates when damage or bonus changes, then hides on departure',()=>{
  const label={},bonus={dataset:{}},value={},fill={style:{}},attributes={};
  let writes=0;
  const root={hidden:true,dataset:{},children:[label,bonus,value,{firstElementChild:fill}],setAttribute:(key,text)=>{attributes[key]=text;writes++;}};
  const row=defend(78),grid=row.objectives[0].grid;
  drawDefenseGrid(root,row);
  assert.equal(root.hidden,false);assert.equal(label.textContent,grid.label);
  assert.equal(fill.style.width,'78%');assert.equal(value.textContent,'78%');
  assert.equal(attributes['aria-label'],grid.label);assert.equal(attributes['aria-valuenow'],'78');
  assert.match(bonus.textContent,/Combat bonus.*280 cr/);assert.equal(bonus.dataset.earned,'false');
  const first=writes;drawDefenseGrid(root,row);assert.equal(writes,first,'unchanged snapshots leave the meter alone');
  grid.bonusEarned=true;drawDefenseGrid(root,row);
  assert.match(bonus.textContent,/earned.*280 cr/);assert.equal(bonus.dataset.earned,'true');
  grid.percent=0;drawDefenseGrid(root,row);
  assert.equal(fill.style.width,'0%');assert.equal(root.dataset.state,'failed');
  assert.match(value.textContent,/Failed.*0%/);assert.equal(attributes['aria-valuetext'],value.textContent);
  drawDefenseGrid(root,null);assert.equal(root.hidden,true);
});

test('a target ship says what to do, then that it is done',()=>{
  const scout={missionRole:'target',missionAction:'Disable'};
  assert.equal(roleTag(scout),'Objective: Disable');
  assert.equal(roleTag({...scout,disabled:true}),'Disabled ✓');
  assert.equal(roleTag({missionRole:'target',missionAction:'Destroy',disabled:true}),'Objective: Destroy');
  assert.equal(roleTag({missionRole:'target'}),'Target','an old ship with no action keeps the plain verb');
  assert.equal(roleTag({missionRole:'protect',missionAction:'Disable'}),'Protect');
  assert.equal(roleTag({missionRole:'toString'}),'');
});

test('the countdown ticking does not change the mission screen key',()=>{
  const model=seconds=>({active:{runId:'r',status:'active',timeLeft:seconds,objectives:[{id:'a',status:'active'}]}});
  const key=seconds=>stateKey(missionUiParts({model:model(seconds),state:{systemId:'epsilon'},pilot:{docked:false},rangerReady:false}));
  assert.equal(key(300),key(299));
  const changed=model(299);changed.active.objectives[0].status='complete';
  assert.notEqual(key(300),stateKey(missionUiParts({model:changed,state:{systemId:'epsilon'},pilot:{docked:false},rangerReady:false})));
});
