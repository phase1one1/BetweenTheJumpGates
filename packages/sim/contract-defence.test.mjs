import test from 'node:test';
import assert from 'node:assert/strict';
import {generateMissionContracts} from './mission-contracts.mjs';
import {defendablePorts} from './contract-defence.mjs';
import {acceptContract,flyContract} from './contract-flight-support.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {missionOrder} from './mission-system.mjs';
import {place} from './mission-autoplay-support.mjs';
import {landmarkPoint} from './mission-routes.mjs';
import {districtState,setDistrict,siteDistricts} from './ground-districts.mjs';

const world=(year=2258,extra={})=>({year,flags:{},runs:[],...extra}),all=['coriana','narn','minbar'];
const posted=(graph,epochs=12)=>Array.from({length:epochs},(_,epoch)=>generateMissionContracts('defence-test',graph.year,epoch,{graph})).flat().filter(row=>row.contract.variant==='defence');
const [job]=posted(world()),surface=job.nodes.defend.enter[0].ships[0].district.portId;

test('only a settlement that raiders would dare to attack, with three districts standing, calls for help',()=>{
  assert.ok(posted(world()).length>1);assert.equal(generateMissionContracts('defence-test',2258,0).some(row=>row.contract.variant==='defence'),false,'no world, no settlement');
  assert.deepEqual(defendablePorts(world(),all),['coriana-surface'],'not Minbar, and not Narn while it has a navy');
  const freed=world(2262);assert.ok(!defendablePorts(freed,all).includes('narn-surface'),'nothing stands there yet');
  for(const row of siteDistricts('narn-surface'))setDistrict(freed,'narn-surface',row.id,'repaired');assert.ok(defendablePorts(freed,all).includes('narn-surface'));
  const burnt=world();for(const row of siteDistricts('coriana-surface'))setDistrict(burnt,'coriana-surface',row.id,'ruined');assert.deepEqual(defendablePorts(burnt,all),[]);
});
test('a pilot who fights saves the settlement and is paid for each building',()=>{
  const flight=flyContract(job,{level:1,loadout:'aurora-standard',sturdy:true,limit:400});
  assert.equal(flight.stage,'success');assert.ok(flight.hails.some(line=>/settlement/i.test(line.speaker)));
});
test('an idle pilot loses the buildings: they burn while the job runs and are ruins after it',()=>{
  const game=acceptContract(job,{level:5,loadout:'aurora-standard'}),{region,pilot,run,ships}=game,driver=createFlightDriver(region,game.definitions,[pilot]),graph=region.missionGraph;
  const [x,y,z]=job.nodes.defend.enter[0].position;place(region,pilot,'coriana',{position:[x-600,y-900,z+600]});let burning=0;
  const lost=()=>job.nodes.defend.enter.slice(0,3).map(spawn=>districtState(graph,surface,spawn.ships[0].district.districtId));
  for(let t=0;t<420*30&&run()?.stage==='active';t++){Object.assign(pilot,{hull:pilot.maxHull,disabled:false,vx:0,vy:0,vz:0});driver.step([[pilot,{brake:true}]]);burning=Math.max(burning,lost().filter(state=>state==='burning').length);}
  assert.notEqual(run()?.stage,'active');driver.step([[pilot,{}]]);assert.ok(burning>0,'they burn first');assert.deepEqual(lost(),['ruined','ruined','ruined']);assert.equal(ships('buildings').filter(ship=>!ship.destroyed).length,0);
});
test('a pilot who gives the job up leaves no fire burning for ever',()=>{
  const game=acceptContract(job,{level:5,loadout:'aurora-standard'}),{region,pilot,run}=game,driver=createFlightDriver(region,game.definitions,[pilot]),[house]=game.ships('buildings');
  place(region,pilot,'coriana',{position:landmarkPoint('coriana',surface).map(value=>value*1.4)});house.hull=0;house.destroyed=true;driver.step([[pilot,{}]]);
  const {districtId}=house.district;assert.equal(districtState(region.missionGraph,surface,districtId),'burning');
  assert.ok(missionOrder(region,pilot,{action:'abandon',runId:run().id,runRevision:run().revision},game.definitions),region.missionGraph.notice);driver.step([[pilot,{}]]);
  assert.equal(districtState(region.missionGraph,surface,districtId),'ruined');
});
