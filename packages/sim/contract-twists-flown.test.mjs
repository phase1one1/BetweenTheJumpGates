// Flies raider contracts from the undock to the end, each twist taken and ignored, and one operation (contract-flight-support.mjs). A slow file.
// The pilot fights with its own guns. In the operation its ship is kept whole: that test covers the three fights, their order, navigation and time
// limits, and says nothing about how hard they are (the bot loses most of these duels).
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateMissionContracts} from './mission-contracts.mjs';
import {flyContract} from './contract-flight-support.mjs';

const jobs=['fly-a','fly-b'].flatMap(seed=>[0,1,2,3].flatMap(epoch=>generateMissionContracts(seed,2258,epoch)));
const twisted=kind=>jobs.find(def=>def.contract.scene&&def.contract.twist===kind&&def.contract.jumps===0&&def.contact.systemId!=='epsilon');
const flight=(t,def,plan)=>{
  const result=flyContract(def,{level:5,loadout:'aurora-standard',...plan});
  t.diagnostic([result.stage,result.seconds+' s',result.path.map(step=>step.node+' '+step.seconds+' s').join(' > '),'bonus '+result.bonuses.map(row=>row.credits).join('+')].join(', '));
  assert.ok(!result.lost,'the ship survived');assert.equal(result.stage,'success','stopped at '+result.path.at(-1).node);
  const [report]=result.report;
  assert.ok(!(report?.failures??[]).length,JSON.stringify(report?.failures));
  assert.ok(!(report?.warnings??[]).some(line=>/no navigation target|stood still/.test(line)),JSON.stringify(report?.warnings));
  assert.ok(result.result.effects.some(line=>/^Security/.test(line)),'the result says what changed');
  return result;
};
const got=(result,pattern)=>result.bonuses.some(row=>pattern.test(row.text));

test('the courier with the records: stopped, and left alone',t=>{
  assert.ok(got(flight(t,twisted('runner'),{}),/records/));
  assert.ok(!got(flight(t,twisted('runner'),{idle:['chase']}),/records/));
});
test('the call for help: cut off, and left alone',t=>{
  assert.ok(got(flight(t,twisted('caller'),{hunt:['caller']}),/call for help/));
  assert.ok(!got(flight(t,twisted('caller'),{}),/call for help/));
});
test('raiders who give up: let go, and refused by saying nothing',t=>{
  assert.ok(got(flight(t,twisted('surrender'),{answer:{offer:'accept'}}),/left their cargo/));
  flight(t,twisted('surrender'),{});
});
test('the heavier ship: fought, and avoided by flying home to the station',t=>{
  const fought=flight(t,twisted('heavier'),{});assert.equal(fought.path.at(-1).node,'heavier');assert.ok(got(fought,/heavier/));
  const home=flight(t,twisted('heavier'),{home:['warned','heavier']});assert.ok(home.pilot.docked,'the pilot is at the station');assert.ok(!got(home,/heavier/));
});
for(const jumps of [0,1])test('an operation with '+(jumps?'a jump':'no jump')+': three fights in a row',t=>{
  const result=flight(t,jobs.find(def=>def.contract.variant==='operation'&&def.contract.jumps===jumps),{hunt:['caller'],sturdy:true});
  assert.deepEqual(result.path.map(step=>step.node),['patrol','hideout','captain']);
});
