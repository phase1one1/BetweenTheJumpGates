// Loads every committed v7 save in packages/sim/fixtures/saves/ through the real load path (openMemoryPilotCampaign -> migrations ->
// restore -> join -> mission engine), ticks the region, and checks invariants. Old corpus files stand for saves already in the wild:
// keep them, and add new ones with tools/reports/write-save-corpus.mjs when saved state changes (see save-migrations.mjs).
import assert from 'node:assert/strict';
import test from 'node:test';
import {readdirSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {openMemoryPilotCampaign} from './sortie-save.mjs';
import {migrateSave,migrations} from './save-migrations.mjs';
import {attachMissionEngine} from './mission-engine.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {attachRestrictedSystems} from './restricted-systems.mjs';
import {createRegion,locate,tickRegion} from '../../packages/sim/regional.mjs';
import {missionOrder,missionSystemView,advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {place} from '../../packages/sim/mission-autoplay-support.mjs';
import {chapterUniqueTable} from '../../packages/sim/chapter-uniques.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';

const dir=new URL('../../packages/sim/fixtures/saves/',import.meta.url);
const files=readdirSync(fileURLToPath(dir)).filter(name=>/\.json(\.gz)?$/.test(name)).sort();
const load=name=>{const raw=readFileSync(new URL(name,dir));return JSON.parse((name.endsWith('.gz')?gunzipSync(raw):raw).toString('utf8'));};
const NUMERIC=['x','y','z','yaw','pitch','roll','shield','armor','hull','capacitor'];
const room=region=>({region,onMessage(){},commsLog:undefined});

function open(saved){
  let last;
  const save=openMemoryPilotCampaign('corpus',structuredClone(saved),text=>{last=text;});
  const region=createRegion();
  if(saved.worlds?.outer_veil)attachRestrictedSystems(region);
  attachMissionRewardAdapter(region);attachRewardLedger(region);
  save.restore(region);
  const engine=attachMissionEngine(room(region),missionDefinitions,()=>save.commit(region));
  save.migrateRegion(region,missionDefinitions);
  return {save,region,engine,written:()=>last};
}
// Definitions for the view: authored missions plus the live contract board, as the mission engine holds them.
const viewDefinitions=region=>[...missionDefinitions,...generateMissionContracts(region.get('epsilon').incidentSeed||'epsilon',region.missionGraph.year,region.missionGraph.contractEpoch??0,{flags:region.missionGraph.flags})];

test('the corpus has the scenarios the migrations must keep loading',()=>{
  assert.ok(files.length>=5,'corpus files: '+files.join(', '));
  for(const scenario of ['fresh-docked','in-flight-retrofit','story-ch1-mid-run','contract-convoy-mid-route','compact-held-ended-runs','clinic-escort'])
    assert.ok(files.some(name=>name.includes(scenario)),'missing scenario '+scenario);
});

test('a pilot who finished chapter 2 before its list is owed one Unique; the Elite ones already given stay, and none is given again',()=>{
  for(const name of files.filter(entry=>entry.includes('chapter-unique-owed'))){
    const saved=load(name),[[key,seat]]=Object.entries(saved.seats),elites=account=>[...(account.items??[]),...(account.rewardLedger?.pending??[]).map(claim=>claim.item)].filter(item=>item.rarity==='Elite Unique').map(item=>item.id).sort();
    assert.deepEqual(seat.account.chapterUniques.owed,[2]);const had=elites(seat.account),given=seat.account.chapterUniques.given;
    let text=saved;
    for(let pass=0;pass<2;pass++){
      const {save,region,written}=open(text);
      try{
        assert.ok(save.join(region,'prize',key,seat.name,seat.loadoutId));const world=locate(region,'prize'),pilot=world.pilots.get('prize'),{account}=pilot;
        if(!pass)assert.deepEqual(account.chapterUniques,{owed:[2],given},'loading alone changes nothing');
        Object.assign(pilot,{docked:true,portId:'station'});world.claimLoot(pilot);
        assert.deepEqual(account.chapterUniques,{owed:[],given:[...given,2].sort()});assert.deepEqual(elites(account),had);
        const [prize,...more]=account.items.filter(item=>chapterUniqueTable.chapters[2].some(row=>row.story===item.acquisition));
        assert.equal(prize.rarity,'Unique');assert.equal(more.length,0);assert.ok(!account.rewardLedger.pending.length);
        save.commit(region);text=JSON.parse(written());
      }finally{save.close?.();}
    }
  }
});

for(const name of files){
  test('corpus save loads, migrates, ticks and re-saves: '+name,()=>{
    const saved=load(name);
    assert.equal(saved.version,7,'a corpus file is a version 7 save');
    const {save,region,engine}=open(saved);
    try{
      // Join every stored seat, offline ones included.
      const ids=[];
      for(const [key,seat] of Object.entries(saved.seats)){
        const id='corpus-'+ids.length;
        assert.ok(save.join(region,id,key,seat.name,seat.loadoutId),'seat joins: '+seat.name);ids.push(id);
      }
      assert.ok(ids.length>0);
      if(name==='v7-20261218-clinic-escort.json'){
        const world=locate(region,ids[0]),pilot=world.pilots.get(ids[0]);
        assert.equal(world.frontierEncounter.legacyEscort,true);
        assert.equal(pilot.capacitor,47);
        assert.equal(pilot.ammo,3);
      }
      for(let frame=1;frame<=300;frame++){tickRegion(region,1/30);engine.tick(1/30);save.tick(region,frame);}
      const definitions=viewDefinitions(region);
      for(const id of ids){
        const world=locate(region,id),pilot=world?.pilots.get(id);
        assert.ok(pilot,'pilot present after ticking');
        for(const field of NUMERIC)if(pilot[field]!==undefined)assert.ok(Number.isFinite(pilot[field]),field+' is finite');
        for(const field of ['credits','ore','crates'])if(pilot.account[field]!==undefined)assert.ok(Number.isFinite(pilot.account[field]),'account.'+field+' is finite');
        assert.doesNotThrow(()=>missionSystemView(region,pilot,definitions),'missionSystemView builds');
        const view=missionSystemView(region,pilot,definitions);
        assert.ok(view&&typeof view==='object');
      }
      for(const run of region.missionGraph.runs.filter(row=>row.stage==='active')){
        assert.ok(run.definitionSnapshot?.nodes?.[run.node],'active run '+run.id+' is on a node that exists in its snapshot ('+run.node+')');
      }
      // A checkpoint serialises, has no non-finite numbers, and reloads to the same state.
      const text=JSON.stringify(save.snapshot(region)),first=JSON.parse(text);
      assert.ok(!/\bNaN\b|Infinity/.test(text));
      assert.deepEqual(first.appliedMigrations.filter(id=>migrations.some(m=>m.id===id)),first.appliedMigrations,'only known migration ids are recorded');
      for(const migration of migrations)assert.ok(first.appliedMigrations.includes(migration.id),'migration recorded: '+migration.id);
      const again=open(JSON.parse(text));
      try{
        const reload=JSON.parse(JSON.stringify(again.save.snapshot(again.region)));
        assert.deepEqual(reload.missionGraph,first.missionGraph,'mission graph reloads identically');
        for(const [key,seat] of Object.entries(first.seats)){
          // Navy grudges and the contract side are deliberately not kept across a load (seat-transient-sides).
          for(const field of ['attackedFactions','contractSide','missionSide','grudge'])delete seat.account?.[field];
          assert.deepEqual(reload.seats[key].account,seat.account,'account reloads identically');
          assert.equal(reload.seats[key].loadoutId,seat.loadoutId);
          for(const field of ['x','y','z','gateLayout'])assert.equal(reload.seats[key][field],seat[field],field+' survives reopen');
        }
        assert.deepEqual(reload.appliedMigrations,first.appliedMigrations);
      }finally{again.save.close();}
    }finally{save.close();}
  });

  test('migrations are idempotent over a corpus save: '+name,()=>{
    const saved=load(name),errors=[];
    const once=migrateSave(saved,{errors});
    const afterFirst=JSON.stringify(saved);
    const twice=migrateSave(saved,{errors});
    assert.deepEqual(errors,[],'no migration skipped a target');
    assert.equal(JSON.stringify(saved),afterFirst,'a second pass changes nothing');
    assert.deepEqual(twice,once);
    assert.ok(migrations.filter(m=>(m.phase??'payload')==='payload').every(m=>once.includes(m.id)));
  });
}

// 4.1's last transport loses her drive and needs a tow (2026-12-24). A run saved before that keeps her engines; one saved on the line stays on it.
for(const [name,towed] of [['v7-before-tow-apotheosis-climb.json',false],['v7-tow-apotheosis-climb.json',true]])
  test('a 4.1 climb in progress plays on to the strike: '+name,()=>{
    const saved=load(name),{save,region}=open(saved);
    try{
      const [[key,seat]]=Object.entries(saved.seats);assert.ok(save.join(region,'corpus-0',key,seat.name,seat.loadoutId));
      const [run]=region.missionGraph.runs,pilot=()=>locate(region,'corpus-0').pilots.get('corpus-0'),night=()=>findMissionEntities(region,run,'coop-night-scale')[0];
      assert.equal(run.node,'burn');assert.equal(!!night().missionRoute.tow,towed);
      let pulled=false;const count=region.missionGraph.flags['ch4.coopSurvivors'];
      for(let i=0;i<1400&&run.node==='burn';i++){
        for(const group of ['looters','looters2'])for(const ship of findMissionEntities(region,run,group)){ship.hull=0;ship.destroyed=true;}
        const ship=night();
        if(ship&&!ship.missionDeparted)Object.assign(pilot(),{x:ship.x+200,y:ship.y,z:ship.z,docked:false,portId:null,hull:pilot().maxHull});
        pulled||=!!ship?.missionTow?.by;
        tickRegion(region,.1);advanceMissionSystem(region,.1,missionDefinitions);
      }
      assert.equal(run.node,'strike');assert.equal(pulled,towed);
      const ship=night();assert.ok(!ship||ship.missionDeparted&&!ship.destroyed,'Night Scale jumped');
      assert.equal(region.missionGraph.flags['ch4.coopSurvivors'],count,'nobody more is lost');// the towed save had already lost Long Tare
    }finally{save.close();}
  });

// 4.1 was rebuilt around a dead radio and a planet that breaks, and its debris and film rules changed after that (2026-12-30). A run saved in any step
// of an earlier form keeps that form and finishes in it.
const old=name=>'v34-before-radio-apotheosis-'+name;
for(const [name,start,steps] of [[old('belt'),'belt',['burn','strike','home']],[old('deciden'),'decideN',['burn','strike','home']],[old('burn'),'burn',['strike','home']],[old('strike'),'strike',['home']],[old('home'),'home',[]],
  ...['v35-radio','v36-film-debris'].flatMap(label=>[[label+'-apotheosis-dead-radio','warnSilent',['eclipse','shot','run','tally','home']],[label+'-apotheosis-debris','run',['tally','home']]])])
  test('a 4.1 of an earlier form plays on to its end: '+name+', saved at '+start,()=>{
    const saved=load(name+'.json'),{save,region}=open(saved);
    try{
      const [[key,seat]]=Object.entries(saved.seats);assert.ok(save.join(region,'corpus-0',key,seat.name,seat.loadoutId));
      const [run]=region.missionGraph.runs,pilot=()=>locate(region,'corpus-0').pilots.get('corpus-0'),seen=[],version=run.definitionVersion;
      assert.equal(run.node,start);assert.equal(run.definitionSnapshot.nodes.eclipse===undefined,name.startsWith('v34'));
      for(let i=0;i<9000&&run.stage==='active';i++){
        if(seen.at(-1)!==run.node)seen.push(run.node);
        const {objective,choices}=run.definitionSnapshot.nodes[run.node];
        for(const group of ['looters','looters2','raid','raid2','raid-a','raid-b','duel-vorlon','duel-shadow'])for(const ship of findMissionEntities(region,run,group)){ship.hull=0;ship.destroyed=true;}
        if(objective.type==='choice'){
          const choice=choices.find(row=>!row.when)??choices[0];
          assert.ok(missionOrder(region,pilot(),{action:'choose',runId:run.id,runRevision:run.revision,choiceId:choice.id},missionDefinitions),run.node+': '+region.missionGraph.notice);continue;
        }
        const [night]=findMissionEntities(region,run,'coop-night-scale'),leaf=objective.objectives?.find(row=>row.portId)??objective;
        if(leaf.type==='dock')place(region,pilot(),leaf.systemId,{portId:leaf.portId});
        else if(night&&!night.missionDeparted)place(region,pilot(),'kar_desh_belt',{position:[night.x+200,night.y,night.z]});
        else if(leaf.position)place(region,pilot(),leaf.systemId,{position:leaf.position});
        pilot().hull=pilot().maxHull;
        tickRegion(region,.1);advanceMissionSystem(region,.1,missionDefinitions);
      }
      assert.equal(run.stage,'success',seen.join(' > '));assert.equal(run.definitionVersion,version,'it keeps the form it was saved in');
      for(const step of steps)assert.ok(seen.includes(step),step+' in '+seen.join(' > '));
      assert.ok(region.missionGraph.flags['canon.karDeshDestroyed']);
    }finally{save.close();}
  });

// 1.3 changed its last hour (Io, 2026-12-24). A run saved in the old steps keeps them and finishes; a run saved at Io goes on from its scan.
for(const [name,steps] of [['v7-before-io-chrysalis-blackout.json',['homeHunted','bar','record']],['v7-io-chrysalis-io.json',['midnight','clear','homeHunted','bar','record']]])
  test('a 1.3 in progress plays on to its end: '+name,()=>{
    const saved=load(name),{save,region,engine}=open(saved);
    try{
      const [[key,seat]]=Object.entries(saved.seats);assert.ok(save.join(region,'corpus-0',key,seat.name,seat.loadoutId));
      const [run]=region.missionGraph.runs,flags=region.missionGraph.flags,pilot=()=>locate(region,'corpus-0').pilots.get('corpus-0'),passed=[];
      const move=(systemId,position,portId=null)=>{const ship=pilot();for(const world of region.values())world.pilots.delete(ship.id);region.get(systemId).pilots.set(ship.id,ship);
        Object.assign(ship,{x:position[0],y:position[1],z:position[2],docked:!!portId,portId,speed:0,hull:ship.maxHull});};
      for(let i=0;i<400&&run.stage==='active';i++){
        const node=run.definitionSnapshot.nodes[run.node],goal=node.objective;if(passed.at(-1)!==run.node)passed.push(run.node);
        if(goal.type==='choice')assert.ok(missionOrder(region,pilot(),{runId:run.id,runRevision:run.revision,action:'choose',choiceId:node.choices[0].id},missionDefinitions),region.missionGraph.notice);
        else for(const item of goal.objectives??[goal]){
          if(item.type==='down')for(const ship of findMissionEntities(region,run,item.group)){ship.hull=0;ship.destroyed=true;}
          if(item.type==='travel'&&!goal.objectives)move(item.systemId,item.position);
          if(item.portId)move(item.systemId,[0,0,0],item.portId);
        }
        advanceMissionSystem(region,.5,missionDefinitions);
      }
      assert.equal(run.stage,'success',run.node);
      for(const step of steps)assert.ok(passed.includes(step),step+' in '+passed.join(' '));
      assert.equal(flags['ch1.ruskRecord'],'whole');assert.equal(region.missionGraph.year,2259);
      assert.equal(flags['ch1.ioScan'],steps[0]==='midnight'?'code':undefined,'the scan goes on from the seconds it had');
      assert.ok(Number.isFinite(pilot().account.credits));void engine;
    }finally{save.close();}
  });

test('a run of Movements of Fire and Shadow stored over Centauri Prime still finishes on its own version',()=>{
  const names=files.filter(name=>/movements/.test(name));assert.ok(names.length>=2);
  for(const name of names){
    const saved=load(name),{save,region,engine}=open(saved);
    try{
      const [[key,seat]]=Object.entries(saved.seats);assert.ok(save.join(region,'courier',key,seat.name,seat.loadoutId));
      const run=()=>region.missionGraph.runs.find(row=>row.definitionId==='ch5-movements'),version=run().definitionSnapshot.version,definitions=viewDefinitions(region);
      const pilot=()=>locate(region,'courier')?.pilots.get('courier'),tick=seconds=>{for(let t=0;t<seconds;t+=1/30){tickRegion(region,1/30);engine.tick(1/30);}};
      const berth=(systemId,portId)=>{const world=region.get(systemId),site=world.sites.find(row=>row.id===portId),who=pilot(),at=locate(region,'courier');
        if(at!==world){at.pilots.delete('courier');world.pilots.set('courier',who);}Object.assign(who,{systemId,x:site.x,y:site.y,z:site.z,vx:0,vy:0,vz:0,speed:0,docked:true,portId,jump:null,gateStage:null,disabled:false});};
      // A later step that asks for a flight is met where it ends; nothing in the old definition may be missing from today's engine.
      const met=[run().node];
      for(let i=0;i<14&&run().stage==='active';i++){
        const node=run().definitionSnapshot.nodes[run().node],goal=node.objective;
        if(goal.type==='choice'){const at=node.at;if(at)berth(at.systemId,at.portId);tick(.2);
          assert.ok(missionOrder(region,pilot(),{action:'choose',runId:run().id,runRevision:run().revision,choiceId:node.choices[0].id},definitions),run().node+': '+region.missionGraph.notice);}
        else if(goal.portId){tick(1);berth(goal.systemId,goal.portId);}
        else if(run().node==='lift')for(const fighter of ['fighters-1','fighters-2'].flatMap(group=>findMissionEntities(region,run(),group))){fighter.destroyed=true;fighter.hull=0;}
        for(let t=0,from=run().node;t<140&&run().stage==='active'&&run().node===from;t+=.5)tick(.5);
        met.push(run().node);
      }
      assert.equal(run().stage,'success',name+': '+met.join(' > '));assert.equal(run().definitionSnapshot.version,version);
    }finally{save.close();}
  }
});
