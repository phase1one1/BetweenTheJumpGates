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
import {missionSystemView} from '../../packages/sim/mission-system.mjs';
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
