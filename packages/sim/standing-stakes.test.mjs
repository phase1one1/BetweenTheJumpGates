// Story choices that move factions (spec 10.3): the sizes, the floor, the mission sides, what the shops open and what the pilot is told.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {favourSizes} from '../../content/missions/standing.mjs';
import {factionNames,standingOf,thresholds} from './faction-standing.mjs';
import {STORY_FLOOR,settleStanding,standingPreview} from './mission-standing-effects.mjs';
import {missionSide} from './npc-engagement.mjs';
import {outfitAvailable,dealerLots,reservedLines,lockedOutfits} from './faction-dealer.mjs';
import {sponsoredStock,suppliers,homeDealer} from './faction-benefits.mjs';
import {standingLines,standingUnlock,FAVOUR_REACH} from './standing-lines.mjs';
import {eligibleSale,licenseLevel} from './faction-duty.mjs';
import {alienPackages,vendorFaction} from './faction-catalog.mjs';
import {outfitStock,shipSales} from './flight-content.mjs';
import {portById} from './port-services.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {testBrief} from './test-brief.mjs';

const factions=Object.keys(factionNames);
const reputations=effects=>(effects??[]).filter(effect=>effect.type==='reputation');
const forks=missionDefinitions.flatMap(definition=>Object.entries(definition.nodes).filter(([,node])=>node.choices?.length>1).map(([id,node])=>({id:definition.id+'/'+id,definition,node})));

test('every fork moves standing by one of the shared sizes, and every loss says who found out',()=>{
  const {small,favour,great,loss,greatLoss}=favourSizes;let seen=0;
  for(const {id,node} of forks){
    for(const branch of node.branches??[])assert.deepEqual(reputations(branch.effects),[],id+' pays on a branch, where the card cannot show it');
    for(const choice of node.choices){
      const rows=reputations(choice.effects),at=id+'/'+choice.id;seen+=rows.length;
      assert.equal(new Set(rows.map(row=>row.faction)).size,rows.length,at+' names a faction twice');
      const gains=rows.filter(row=>row.amount>0).map(row=>row.amount),losses=rows.filter(row=>row.amount<0);
      assert.ok(gains.every(amount=>[small,favour,great].includes(amount)),at+' gains '+gains);
      assert.ok(losses.length<=1,at+' wrongs one side at most');
      if(gains.includes(great))assert.equal(losses[0]?.amount,greatLoss,at+' is a great favour with its great loss');
      else if(losses.length){
        assert.equal(losses[0].amount,loss,at);
        assert.ok(!gains.length||gains.includes(favour),at+' is a small favour, which costs nothing');
      }
      for(const row of losses)assert.ok(row.why,at+' says why');
    }
  }
  assert.ok(seen>60,'the forks were read: '+seen);
});

test('no answer changes which navy a mission flies with',()=>{
  const sides={'side-elder':'narn','ch2-coming-of-shadows':'narn','ch2-twilight':'narn','side-body':'minbari','ch3-severed-dreams':'minbari','ch3-ship-of-tears':'narn',
    'ch3-shadow-dancing':'minbari','ranger-quiet-cargo':'minbari','ranger-long-watch':'minbari','ch4-apotheosis':'narn','ch4-long-night':'narn','ch4-into-the-fire':'minbari',
    'side-proxima':'earth','side-endgame':'minbari','ch4-darkness-light':'minbari','ch4-endgame':'earth','ch5-ragged-edge':'drazi','ch5-movements':'centauri','ch5-fall':'minbari','culture-house':'narn','side-tuesday':'narn','side-cradles':'centauri','side-quiet-road':'minbari'};
  for(const definition of missionDefinitions)assert.equal(missionSide(definition),sides[definition.id]??null,definition.id);
});

test('the worst answers in the whole story never make a faction suspicious; strikes still can',()=>{
  for(const faction of factions)for(const order of [missionDefinitions,[...missionDefinitions].reverse()]){
    const account={};
    for(const definition of order){
      const staged=Object.values(definition.nodes).flatMap(node=>node.choices?.length>1?
        reputations([...node.choices].sort((a,b)=>worst(a,faction)-worst(b,faction))[0].effects):[...reputations(node.enter),...reputations(node.choices?.[0]?.effects)]);
      settleStanding(account,{stage:'success',definitionSnapshot:definition},staged);
      for(const id of factions)assert.ok(standingOf(account,id)>=STORY_FLOOR,definition.id+' takes '+id+' to '+standingOf(account,id));
    }
  }
  assert.equal(STORY_FLOOR,thresholds.suspicious+1);
  const story={definitionSnapshot:{kind:'arc'}},after=(value,run,amount=-3)=>{const account={missionStanding:{narn:value}};settleStanding(account,run,[{faction:'narn',amount}]);return account.missionStanding.narn;};
  assert.equal(after(-12,story),-14);assert.equal(after(-14,story),-14);
  assert.equal(after(-40,story),-40,'no lower, and never raised');
  assert.equal(after(-40,story,8),-32,'a favour still repairs');
  assert.equal(after(-14,{definitionSnapshot:{kind:'contract',contract:{}}}),-17);
  assert.equal(after(-14,{}),-17,'a loss outside a mission');
});
const worst=(choice,faction)=>reputations(choice.effects).find(row=>row.faction===faction)?.amount??0;

test('two favours open something a neutral pilot cannot buy there, five open the next',()=>{
  assert.ok(2*favourSizes.favour>=thresholds.friendly&&favourSizes.favour<thresholds.friendly);
  assert.ok(5*favourSizes.favour>=thresholds.trusted&&4*favourSizes.favour<thresholds.trusted);
  assert.equal(FAVOUR_REACH,favourSizes.favour);
  for(const faction of factions){
    const rows=[...sponsoredStock,...reservedLines].filter(row=>row.faction===faction&&row.required===thresholds.friendly);
    assert.ok(rows.length>=2,faction+' has its own outfit or a Rare at +15');
    for(const row of rows){
      const port=portById.get(row.port),base=outfitStock.find(item=>item.id===row.item),pilot=points=>({docked:true,portId:row.port,account:{missionStanding:{[faction]:points}}});
      const can=points=>base?outfitAvailable(pilot(points),port.services.hangar,port.systemId,base,{}):
        dealerLots({systemId:port.systemId},port,pilot(points),86400000*5).some(lot=>lot.outfitId===row.item&&lot.faction===faction);
      const at=faction+' '+row.item+' at '+row.port;
      assert.equal(can(0),false,at+' is closed to a neutral pilot');
      assert.equal(can(thresholds.friendly-1),false,at);
      assert.equal(can(thresholds.friendly),true,at+' opens at +15');
      const preview=lockedOutfits(pilot(thresholds.friendly-1),port).find(lot=>lot.outfitId===row.item&&lot.faction===faction);
      assert.equal(preview?.required,thresholds.friendly,at+' is previewed with the right standing');
    }
    // Every dealer that opened something at +40 before still does.
    assert.ok(standingUnlock(faction,thresholds.friendly)&&standingUnlock(faction,thresholds.trusted),faction);
  }
});

test('+40 licenses a faction’s basic hull at its own yard and no more',()=>{
  for(const {id,vendor,level} of alienPackages){
    const sale=shipSales.find(row=>row.hullId===id),faction=vendorFaction[vendor],pilot=points=>({portId:vendor+'-port',account:{missionStanding:{[faction]:points}}});
    assert.equal(eligibleSale(pilot(39),sale),false,id);
    assert.equal(eligibleSale(pilot(40),sale),level===2,id);
    assert.ok(licenseLevel(pilot(100).account,vendor)<4,'the advanced licence is still earned');
    assert.equal(licenseLevel({missionLicenses:{[vendor]:4}},vendor),4,'a licence already held stays');
  }
  for(const sale of shipSales.filter(row=>row.naval))assert.equal(eligibleSale({portId:sale.ports?.[0]??sale.vendor+'-port',account:{missionStanding:{[sale.faction]:100}}},sale,undefined,2262),false,sale.name);
});

// ---------- what the pilot is told ----------
const issuer={name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'};
const rep=(faction,amount,why)=>({type:'reputation',faction,amount,...(why&&{why})});
function setup(definition,standings){
  const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const pilots=standings.map((standing,i)=>{addPilot(world,'p'+i,'Pilot '+i);const pilot=world.pilots.get('p'+i);pilot.legalId='seat-'+i;Object.assign(pilot,{docked:true,portId:'station'});
    pilot.account.missionStanding={...standing};region.missionOnline.add(pilot.legalId);return pilot;});
  const state=initializeMissionSystem(region,[definition]);
  assert.equal(missionOrder(region,pilots[0],{action:'accept',missionId:definition.id,offerRevision:state.worldRevision},[definition]),true,state.notice);
  const run=state.runs.at(-1);
  for(const pilot of pilots.slice(1))missionOrder(region,pilot,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},[definition]);
  const shown=(pilot,choiceId)=>missionSystemView(region,pilot,[definition],{run}).active.actions.find(action=>action.choiceId===choiceId);
  const choose=(pilot,choiceId)=>assert.equal(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},[definition]),true,state.notice);
  return {region,state,run,pilots,shown,choose,tick:()=>{for(let i=0;i<3;i++)advanceMissionSystem(region,1,[definition]);}};
}
const twoForks={id:'stakes',version:2,policyVersion:2,concurrencyKey:'stakes',resources:{reads:['site:epsilon:station'],writes:[]},brief:testBrief,kind:'arc',title:'Stakes',contact:issuer,premise:'Premise.',stakes:'Stakes.',requirements:{},start:'a',
  completion:{success:{b:{kind:'atCompletion'}},failure:{kind:'atCompletion'}},rewards:{credits:0,failureCredits:0},nodes:{
    a:{title:'First',text:'Choose.',objective:{type:'choice'},choices:[{id:'a1',label:'One',consequence:'One.',next:'b',effects:[rep('centauri',8),rep('narn',-3,'G’Kar heard.')]},{id:'a2',label:'Two',consequence:'Two.',next:'b'}]},
    b:{title:'Second',text:'Choose.',objective:{type:'choice'},choices:[{id:'b1',label:'Three',consequence:'Three.',next:'success',effects:[rep('centauri',12),rep('narn',-5,'The council knows.'),{type:'contact',contactId:'canon_londo',remember:'+'}]},
      {id:'b2',label:'Four',consequence:'Four.',next:'success',effects:[rep('narn',4),{type:'contact',contactId:'ha_rin',remember:'+'}]}]}}};

test('the numbers on the answers are the numbers applied, for each pilot aboard, at the floor and at the cap',()=>{
  validateMissionDefinitions([twoForks]);
  const starts=[{},{narn:-10,centauri:95},{narn:-40,centauri:100},{narn:-13}];
  const c=setup(twoForks,starts),totals=starts.map(()=>({}));
  for(const id of ['a1','b1']){
    c.pilots.forEach((pilot,i)=>{for(const row of c.shown(pilot,id).standing??[])totals[i][row.faction]=(totals[i][row.faction]??0)+row.amount;});
    c.choose(c.pilots[0],id);
  }
  c.tick();
  assert.equal(c.run.stage,'success');
  c.pilots.forEach((pilot,i)=>{
    const applied=Object.fromEntries(['centauri','narn'].map(faction=>[faction,standingOf(pilot.account,faction)-(starts[i][faction]??0)]).filter(([,amount])=>amount));
    assert.deepEqual(totals[i],applied,'pilot '+i);
    assert.deepEqual(Object.fromEntries(pilot.account.missionResult.reputation.map(row=>[row.faction,row.amount])),applied,'and on the result');
  });
  assert.deepEqual(totals,[{centauri:20,narn:-8},{centauri:5,narn:-4},{},{centauri:20,narn:-1}]);
  assert.ok(Number.isFinite(standingPreview({},twoForks,undefined,twoForks.nodes.a.choices[0].effects)[0].amount));
});

test('standing takes the remembered person’s place, unless a private track reads the mark or nothing moves',()=>{
  const c=setup(twoForks,[{}]);c.choose(c.pilots[0],'a2');
  assert.equal(c.shown(c.pilots[0],'b1').remembers,undefined);
  assert.equal(c.shown(c.pilots[0],'b2').remembers.contactId,'ha_rin');
  assert.deepEqual(c.shown(c.pilots[0],'b2').standing,[{faction:'narn',amount:4}]);
  c.pilots[0].account.missionStanding={centauri:100,narn:-14};
  assert.equal(c.shown(c.pilots[0],'b1').standing,undefined);
  assert.equal(c.shown(c.pilots[0],'b1').remembers.contactId,'canon_londo');
});

test('1.1: the weapons log shows, pays and reports both sides',()=>{
  const definition=missionDefinitions.find(row=>row.id==='ch1-firing-line');
  for(const [id,expected] of [['londo',[['centauri',8],['narn',-3]]],['garibaldi',[['earth',8],['centauri',-3]]]]){
    const c=setup(definition,[{centauri:8}]);c.run.node='log';c.run.history.push({node:'log'});
    assert.deepEqual(c.shown(c.pilots[0],id).standing.map(row=>[row.faction,row.amount]),expected);
    c.choose(c.pilots[0],id);c.tick();
    const {effects,reputation}=c.pilots[0].account.missionResult;
    assert.deepEqual(reputation.map(row=>[row.faction,row.amount]),expected);
    if(id==='londo')assert.deepEqual(effects.filter(line=>line.startsWith('Standing')),['Standing · Centauri Republic +8 (now 16). The House transit drive is on sale at Babylon 5.','Standing · Narn Regime −3 (now −3). G’Kar heard who sold it.']);
    else assert.match(effects.join('\n'),/Earth Alliance \+8 \(now 8\)\. One more favour opens the Rare Cordon .* at Sol\.\nStanding · Centauri Republic −3 \(now 5\)\. Ambassador Mollari watched/);
  }
});

test('a result line names the next unlock only within one favour, and warns when a rival navy turns',()=>{
  const line=(faction,before,after,extra)=>standingLines([{faction,before,after}],extra)[0];
  assert.doesNotMatch(line('centauri',-2,6),/favour|sale/,'nine points away');
  assert.match(line('centauri',-1,7),/One more favour opens the House transit drive at Babylon 5\.$/);
  assert.match(line('centauri',25,33),/One more favour opens the Sentri Courier at Centauri Prime\.$/);
  assert.match(line('narn',30,42,{graph:{year:2260,flags:{}}}),/^Standing · Narn Regime \+12 \(now 42\)\. The Frazi Siege is on sale at Narn\. While the war lasts, Centauri patrols will attack you as a Narn ally\.$/);
  assert.doesNotMatch(line('narn',30,42,{graph:{year:2262,flags:{}}}),/war/);
  assert.doesNotMatch(line('narn',42,50,{graph:{year:2260,flags:{}}}),/war/,'said once, when it is crossed');
  assert.match(line('centauri',16,13),/House transit drive at Babylon 5 needs \+15 again/);
  assert.match(line('narn',-14,-17),/Patrol scrutiny/);
  // Every promise is real shop data at a real place, in good grammar.
  for(const faction of factions)for(const step of [15,40,75,90,100]){
    const unlock=standingUnlock(faction,step,{});
    assert.ok(unlock?.name&&[homeDealer[faction],suppliers[faction].where].includes(unlock.where),faction+' '+step);
    assert.doesNotMatch(unlock.name+unlock.line,/undefined|_|null/);
  }
});
