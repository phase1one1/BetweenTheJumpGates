// The mission view is built for every pilot fifteen times a second. What a contract sends against a pilot, what it pays and what a long history adds up
// to are worked out once and kept (derived-cache.mjs). With them recomputed each time, two pilots took a whole core (the owner's host, 2026-12-25).
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {memberBaseCredits,tierGear} from './combat-rank-scaling.mjs';
import {contractEdition} from './contract-bounty.mjs';
import {roadTrust,roadSide} from './hidden-road.mjs';
import {rangerEarned} from './white-star.mjs';
import {perDefinition,perHistory} from './derived-cache.mjs';
import {place,newRegion} from './mission-autoplay-support.mjs';

const frozen=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);for(const item of Object.values(value))frozen(item);}return value;};
const board=(year,epoch=0)=>generateMissionContracts('derived-cache',year,epoch);
const receipt=(n,missionId,choices)=>({runId:'old-'+n,missionId,title:'Old work',outcome:'success',credits:900,choices,policyVersion:2,worker:true});
const roadMission=missionDefinitions.flatMap(row=>Object.values(row.nodes).flatMap(node=>node.choices??[]).map(choice=>({mission:row.id,choice:choice.id}))).find(row=>roadSide(row.mission,row.choice)!==0);
const history=[...Array.from({length:300},(_,n)=>receipt(n,'contract-old-'+n,['a','b'])),receipt(300,roadMission.mission,[roadMission.choice]),receipt(301,'ranger-long-watch',['hold'])];
const captains=board(2260).concat(board(2261),board(2262)).filter(row=>row.contract.rivals&&row.contract.captain).map(row=>row.contract.captain);
const loose=captain=>({name:captain.name,ship:captain.ship,systemId:'epsilon',level:5,contractId:'elsewhere',epoch:-1,meetings:1,state:'loose'});
const pasts=[{},{missionReceipts:history},{missionReceipts:history.slice(0,300),rivals:[loose(captains[0])]},{rivals:captains.slice(0,3).map(({name})=>({name,state:'gone'}))}];

function berthed(year,contact){
  const region=newRegion(),world=region.get(contact.systemId);
  addPilot(world,'ace','Ace');const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';
  initializeMissionSystem(region,missionDefinitions).year=year;place(region,pilot,contact.systemId,{portId:contact.portId});
  return {region,pilot};
}

test('the view with everything kept is the view worked out afresh, for every level, past and berth',()=>{
  let cards=0;const seen=new Set();
  for(const year of [2258,2260,2262]){
    const definitions=frozen([...missionDefinitions.map(row=>structuredClone(row)),...board(year)]);// frozen: nothing may write to what the answers were worked out from
    const berths=definitions.filter(row=>row.contract?.rankScaled&&!row.contract.favour).filter((row,i,all)=>all.findIndex(other=>other.contact.portId===row.contact.portId)===i).slice(0,3);
    assert.ok(berths.length>1);
    for(const {contact} of berths){
      const {region,pilot}=berthed(year,contact);
      for(const level of [0,5,12,20,45])for(const past of pasts){
        Object.assign(pilot.account,{contractLevel:level,contractPick:undefined,missionReceipts:undefined,rivals:undefined},past);
        missionSystemView(region,pilot,definitions);
        const kept=JSON.stringify(missionSystemView(region,pilot,definitions));
        pilot.account=structuredClone(pilot.account);
        const view=missionSystemView(region,pilot,structuredClone(definitions));
        assert.equal(kept,JSON.stringify(view),[year,contact.portId,level].join(' '));
        for(const row of view.contracts){cards++;if(row.contract.payMultiplier)seen.add(row.contract.payMultiplier+row.contract.threat);}
      }
    }
  }
  assert.ok(cards>100&&seen.size>20,'the boards differ: '+cards+' cards, '+seen.size+' kinds');
});

test('a run pays each member of a party the same with the answers kept',()=>{
  for(const definition of board(2261).filter(row=>row.contract.rankScaled)){
    const run=definitionSnapshot=>({definitionSnapshot,rewardCredits:definition.rewards.credits}),mine=run(definition);
    for(const party of [[3],[3,18],[0,9,18,45]])for(const level of party)
      assert.equal(memberBaseCredits(mine,{level}),memberBaseCredits(run(structuredClone(definition)),{level}));
    const first=tierGear(definition,14);if(first){first.odds.Rare=-1;assert.notEqual(tierGear(definition,14).odds.Rare,-1,'a run may change its own odds');}
  }
});

test('more snapshots do not work out the opposition again, nor walk the history again',()=>{
  // Every pack starts from the contract's variant, and both walks read the mission of each receipt: count the reads.
  let packs=0,walked=0;
  const counted=board(2261).map(row=>{const {variant}=row.contract;return {...row,contract:Object.defineProperty({...row.contract},'variant',{enumerable:true,get(){packs++;return variant;}})};});
  const definitions=[...missionDefinitions,...counted],{region,pilot}=berthed(2261,counted.find(row=>row.contract.rankScaled&&!row.contract.favour).contact);
  pilot.account.contractLevel=20;
  pilot.account.missionReceipts=history.map(row=>Object.defineProperty({...row},'missionId',{enumerable:true,get(){walked++;return row.missionId;}}));
  missionSystemView(region,pilot,definitions);
  const first=packs;packs=walked=0;
  for(let n=0;n<50;n++)missionSystemView(region,pilot,definitions);
  assert.ok(first>100,'the count sees the packs: '+first);
  // The standing line of a card reads the variant too, a few times a card.
  assert.ok(packs/50<first/10,`each later snapshot reads ${packs/50} variants, the first ${first}`);
  assert.ok(walked<history.length*5,`50 more snapshots read ${walked} receipts of ${history.length}`);
});

test('a contract taken from kept answers is flown as its card said',()=>{
  const definitions=frozen([...missionDefinitions.map(row=>structuredClone(row)),...board(2260)]),offer=definitions.find(row=>row.contract?.rankScaled&&!row.contract.favour);
  const {region,pilot}=berthed(2260,offer.contact);pilot.account.contractLevel=8;pilot.account.credits=5000;
  const card=missionSystemView(region,pilot,definitions).contracts.find(row=>row.id===offer.id);
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:offer.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1);
  assert.equal(run.title,card.title);assert.equal(memberBaseCredits({...run,rewardCredits:offer.rewards.credits},run.members[0]),card.rewards.credits);
});

test('a kept answer follows a new part, another pilot’s rivals and a new receipt',()=>{
  let asked=0;const war=perDefinition(definition=>{asked++;return definition.contract.war;}),definition={id:'x',contract:{war:1}};
  assert.deepEqual([war(definition),war(definition),asked],[1,1,1]);
  definition.contract={war:3};assert.deepEqual([war(definition),asked],[3,2]);
  const length=perHistory(list=>list.length),list=[1];length(list);list.push(2);assert.equal(length(list),2);
  const account={missionReceipts:history.slice(0,300)};
  assert.deepEqual([roadTrust(account),rangerEarned(account),roadTrust({}),rangerEarned({})],[0,false,0,false]);
  account.missionReceipts.push(history[300]);assert.notEqual(roadTrust(account),0);
  account.missionReceipts.push(history[301]);assert.equal(rangerEarned(account),true);
  const raid=board(2260).concat(board(2261),board(2262)).find(row=>row.contract.rivals&&row.contract.captain),gone={rivals:[{name:raid.contract.captain.name,state:'gone'}]};
  assert.equal(contractEdition(raid,8,{}).contract.captain?.name,raid.contract.captain.name);
  assert.notEqual(contractEdition(raid,8,gone).contract.captain?.name,raid.contract.captain.name);
});
