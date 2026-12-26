// Contracts terminal (mission design plan 4b), tested against real content: the real ports, issuers, war rows and mission system.
import {tradeOpen} from './campaign-era.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {missionOrder,missionSystemView,advanceMissionSystem,initializeMissionSystem} from './mission-system.mjs';
import {generateMissionContracts,contractPorts,contractIssuer,MAX_ACTIVE_CONTRACTS} from './mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {member,transferFleetWaves} from './faction-fleet.mjs';
import {securityOf,securityWeights,missionLocalEffect,localPriceMultiplier,recordIncidentEffect} from './local-effects.mjs';
import trafficRules from '../../content/systems/npc-traffic.json' with {type:'json'};
import {settleStanding,contractStandingNote} from './mission-standing-effects.mjs';
import {effectivePrices} from './war-economy.mjs';
import {findMissionEntities,missionPilotKey} from './mission-scenarios.mjs';
import {place,newRegion} from './mission-autoplay-support.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {planetBody} from './planet-flight.mjs';

const board=(year,epoch=0)=>generateMissionContracts('contracts-test',year,epoch,{flags:{}});
const portOf=id=>contractPorts.find(port=>port.id===id);

test('every port with a market posts 3-5 contracts and sometimes an operation, all from its own issuer, and every board validates',()=>{
  for(const year of [2258,2259,2260,2261,2262]){
    const all=board(year);
    validateMissionDefinitions([...missionDefinitions,...all]);
    for(const port of contractPorts.filter(port=>tradeOpen(port.systemId,year))){
      const mine=all.filter(def=>def.contact.portId===port.id&&!def.contract.favour);
      const plain=mine.filter(def=>def.contract.variant!=='operation');
      assert.ok(plain.length>=3&&plain.length<=5&&mine.length-plain.length<=1,port.id+' posts '+mine.length+' in '+year);
      const issuer=contractIssuer(port,{year});
      for(const def of mine){
        assert.equal(def.kind,'contract');
        assert.equal(def.contract.issuer.id,issuer.id,def.id+' is not from the port issuer');
        assert.equal(def.contact.name,issuer.name);
      }
    }
  }
});

test('a Narn port at war in 2259 posts war work against the Centauri, and pay rises with the war level',()=>{
  const war=board(2259).filter(def=>def.contact.portId==='narn-port'&&!def.contract.favour);
  const strike=war.find(def=>def.contract.variant==='strike');
  assert.ok(strike,'no strike on the issuer\'s enemy: '+war.map(def=>def.id).join());
  assert.equal(strike.contract.issuer.id,'narn');
  assert.equal(strike.contract.enemy,'centauri');
  assert.match(strike.brief.success,/Centauri picket/);
  assert.equal(Object.values(strike.nodes)[0].enter[0].ships[0].hullId,'sentri');
  assert.ok(strike.contract.war>=1);
  const quiet=board(2258).find(def=>def.contact.portId==='narn-port'&&def.contract.variant==='intercept');
  const calm=board(2258).filter(def=>def.contact.portId==='narn-port').every(def=>def.contract.variant!=='strike');
  assert.ok(calm,'no strike in 2258 (no war)');
  const wartime=war.find(def=>def.contract.variant==='intercept');
  if(quiet&&wartime)assert.ok(wartime.rewards.credits>quiet.rewards.credits,'war pay is not higher');
  // The Centauri side posts the mirror strike on the Narn.
  const mirror=board(2259).find(def=>def.contact.portId==='ragesh-port'&&def.contract.variant==='strike');
  assert.equal(mirror?.contract.enemy,'narn');
});

test('a security effect shifts the patrol and raider mix of a system',()=>{
  const region=newRegion(),graph=initializeMissionSystem(region,missionDefinitions);
  const origin=region.get('gorash'),destination=region.get('sigma_957');
  const lane=new Map([[destination.systemId,destination],[origin.systemId,origin]]);
  destination.traffic=[];destination.ambientTraffic=[];destination.raiders=[];
  const count=security=>{
    graph.localEffects=[];
    if(security)recordIncidentEffect(graph,destination.systemId,{id:'traffic-test'},{type:'security',level:security});
    const seen={patrol:0,piracy:0};
    for(let i=0;i<128;i++){
      const wave={id:'fleet-traffic-test-'+i,faction:'civilian',contractId:'supply',seconds:1000,lane:0,
        crossings:trafficRules.refreshAfterLegs-1,destinationSystemId:destination.systemId,
        members:[member('departing-'+i,'cargo','Supply shuttle')]};
      origin.fleetWaves=[wave];destination.fleetWaves=[];
      transferFleetWaves(lane);
      assert.equal(destination.fleetWaves[0],wave,'the charter changed at a real gate crossing');
      const {contractId}=wave;
      if(contractId in seen)seen[contractId]++;
    }
    return seen;
  };
  const [loss,ordinary,aid]=[-1,0,1].map(count);
  assert.ok(loss.patrol<ordinary.patrol&&ordinary.patrol<aid.patrol,JSON.stringify({loss,ordinary,aid}));
  assert.ok(loss.piracy>ordinary.piracy&&ordinary.piracy>aid.piracy,JSON.stringify({loss,ordinary,aid}));
  assert.deepEqual(securityWeights({patrol:10,piracy:9},0),{patrol:10,piracy:9});
});

function start(year=2258){
  const region=newRegion(),world=region.get('epsilon');
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1000;
  const definitions=[...missionDefinitions,...board(year)];
  advanceMissionSystem(region,0,definitions);
  place(region,pilot,'epsilon',{portId:'station'});
  const graph=()=>region.missionGraph;
  return {region,pilot,definitions,graph,view:()=>missionSystemView(region,pilot,definitions)};
}
const accept=({region,pilot,definitions,graph},id)=>missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:graph().worldRevision},definitions);

test('the terminal lists only this port\'s contracts and never a story mission',()=>{
  const game=start();
  const rows=game.view().contracts;
  assert.ok(rows.length>=3);
  for(const row of rows){
    assert.ok(row.contract,'a non-contract row on the terminal: '+row.id);
    assert.equal(row.contact.portId,'station');
    assert.equal(row.kind,'contract');
  }
  assert.ok(!game.view().offers.some(row=>row.contract&&!row.contract.favour),'a generated contract is also offered in the venue');
});

test('every rotation at Babylon 5 has a local survey for a captain with no cargo space',()=>{
  for(const year of [2258,2259,2260,2261,2262])for(let epoch=0;epoch<4;epoch++){
    const local=board(year,epoch).find(d=>d.contact.portId==='station'&&d.contract.variant==='observation');
    assert.equal(local?.nodes.observe.objective.systemId,'epsilon');
    assert.equal(local.contract.jumps,0);
  }
});

test('a B5 survey previews and repairs only the lowest standing without clearing unrelated legal incidents',()=>{
  const game=start(),{region,pilot,definitions}=game;
  const account=pilot.account;
  account.missionStanding={narn:-35,centauri:-9};
  account.attackedFactions={narn:45};
  const offer=game.view().contracts.find(row=>row.id.startsWith('contract-observation-'));
  assert.match(offer.contract.standingNote,/Narn/);
  assert.ok(accept(game,offer.id));
  const run=game.graph().runs.at(-1),ship=region.get('epsilon').traffic.find(s=>s.id===run.groups['unfamiliar-contact'].ids[0]);
  place(region,pilot,'epsilon',{position:[ship.x+800,ship.y,ship.z]});
  assert.ok(missionOrder(region,pilot,{action:'interact',runId:run.id,runRevision:run.revision},definitions));
  advanceMissionSystem(region,5,definitions);
  assert.equal(run.stage,'success');
  assert.ok(account.missionStanding.narn>-30);
  assert.equal(account.missionStanding.centauri,-9);
  assert.equal(account.attackedFactions.narn,45);
  assert.ok(account.missionResult.effects.some(text=>text.includes('Narn Regime +10 (now −25)')&&text.includes('No longer hostile')),
    'the receipt explains the end of hostile standing even when legal incidents remain');
  const row=account.missionResult.reputation.find(row=>row.faction==='narn');
  assert.equal(row.amount,35+account.missionStanding.narn);
  advanceMissionSystem(region,1,definitions);
  assert.equal(account.missionStanding.narn,row.amount-35,'no second payout');
  assert.ok(!contractStandingNote(run.definitionSnapshot.contract,{missionStanding:{centauri:1}}));
  const other={missionStanding:{earth:-4}};
  assert.deepEqual(settleStanding(other,run,[{faction:'earth',amount:1}]),[{faction:'earth',before:-4,after:0,amount:4}]);
});

test('a military strike costs enemy standing while ordinary contracts against raiders carry no rival cost',()=>{
  const game=start(2259),{region,pilot,definitions}=game;
  game.graph().year=2259;
  place(region,pilot,'narn',{portId:'narn-port'});
  const offer=game.view().contracts.find(row=>row.id.startsWith('contract-strike-'));
  assert.match(offer.contract.standingNote,/Centauri/);
  assert.ok(accept(game,offer.id),game.graph().notice);
  const run=game.graph().runs.at(-1),work=run.definitionSnapshot.contract.workSystemId;
  place(region,pilot,work,{position:[3000,0,0]});
  for(const ship of region.get(work).traffic)if(ship.missionRun===run.id){ship.destroyed=true;ship.hull=0;}
  advanceMissionSystem(region,1,definitions);
  assert.equal(run.stage,'success');
  assert.ok(pilot.account.missionStanding.centauri<0);
  assert.ok(pilot.account.missionStanding.narn>0);
  const civilian=definitions.find(d=>d.contract?.enemy==='centauri'&&d.contract.variant!=='strike');
  assert.ok(civilian);
  assert.equal(contractStandingNote(civilian.contract,pilot.account),undefined);
  assert.deepEqual(settleStanding(pilot.account,{stage:'success',definitionSnapshot:civilian}),[]);
});

test('an expired intercept weakens patrol coverage while abandoning at the board cannot change it',()=>{
  for(const abandon of [true,false]){
    const game=start(),{region,pilot,definitions}=game;
    const id=game.view().contracts.find(row=>row.id.startsWith('contract-intercept-')).id;
    assert.ok(accept(game,id));
    const run=game.graph().runs.at(-1),system=run.definitionSnapshot.contract.effect.systemId;
    if(abandon)missionOrder(region,pilot,{action:'abandon',runId:run.id,runRevision:run.revision},definitions);
    else{
      place(region,pilot,system,{position:[3000,0,0]});
      run.elapsed=run.definitionSnapshot.nodes.intercept.timeout;
      advanceMissionSystem(region,1,definitions);
    }
    assert.equal(run.stage,'failure');
    const level=securityOf(game.graph(),system);
    if(abandon)assert.equal(level,0);
    else{
      assert.ok(level<0);
      const base={patrol:12,piracy:7},risk=securityWeights(base,level);
      assert.ok(risk.patrol<base.patrol&&risk.piracy>base.piracy);
      game.graph().contractEpoch+=3;
      assert.equal(securityOf(game.graph(),system),0);
    }
  }
});

test('a missed shipment makes the requested goods dearer and the shortage lapses',()=>{
  const game=start(),{region,pilot,definitions}=game;
  const id=game.view().contracts.find(row=>row.id.startsWith('contract-supply-')).id;
  assert.ok(accept(game,id));
  const run=game.graph().runs.at(-1),effect=run.definitionSnapshot.contract.effect;
  place(region,pilot,'epsilon',{position:[3000,0,0]});
  run.elapsed=run.definitionSnapshot.nodes.supply.timeout;
  advanceMissionSystem(region,1,definitions);
  assert.equal(run.stage,'failure');
  const price=()=>localPriceMultiplier(game.graph(),effect.systemId,effect.commodityId);
  assert.ok(price()>1);
  game.graph().contractEpoch+=3;
  assert.equal(price(),1);
});

test('contested campaign escort and defence outcomes affect the actual system where the action happened',()=>{
  for(const [id,objective] of [['ch1-firing-line','escort'],['ch3-severed-dreams','defend']]){
    const definition=missionDefinitions.find(d=>d.id===id);
    const node=Object.keys(definition.nodes).find(key=>definition.nodes[key].objective.type===objective);
    for(const outcome of ['success','failure']){
      const run={history:[{node,completed:{outcome}},{node:'debrief'}]};
      const effect=missionLocalEffect(definition,run,outcome);
      assert.equal(effect?.systemId,'epsilon');
      assert.equal(Math.sign(effect.level),outcome==='success'?1:-1);
    }
    assert.equal(missionLocalEffect(definition,{history:[{node}]},'failure'),undefined);
    const source=definition.nodes[node];
    const optionalOnly={...source,optional:{objective:source.objective},objective:{type:'wait'}};
    const run={history:[{node,completed:{outcome:'success'},optional:{status:'failed'}}]};
    assert.equal(missionLocalEffect({...definition,nodes:{[node]:optionalOnly}},run,'success'),undefined);
    assert.equal(missionLocalEffect(definition,run,'failure'),undefined,'a later failure cannot reverse a successful defence');
  }
});

test('Kettle Lamp arrival and loss change Epsilon traffic only at settlement, even when the secret encounter is missed',()=>{
  for(const loss of [false,true]){
    const game=start(),{region,pilot,definitions}=game;
    assert.ok(accept(game,'ch1-firing-line'),game.graph().notice);
    const run=game.graph().runs.at(-1);
    const choose=choiceId=>assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},definitions),game.graph().notice);
    choose('carry');
    place(region,pilot,'new_harbor',{portId:'harbor'});
    advanceMissionSystem(region,1,definitions);
    choose('truth');
    const [ward]=findMissionEntities(region,run,'kettle');
    for(let i=0;i<420&&run.node==='trader';i++){
      place(region,pilot,'epsilon',{position:[ward.x,ward.y+150,ward.z]});
      if(loss&&i===8){ward.hull=0;ward.destroyed=true;}
      advanceMissionSystem(region,1,definitions);
    }
    assert.equal(run.node,loss?'traderLost':'log');
    assert.equal(region.get('epsilon').security,0);
    place(region,pilot,'epsilon',{portId:'station'});
    choose(loss?'reportLoss':'garibaldi');
    assert.equal(run.stage,loss?'failure':'success');
    assert.ok(!game.graph().flags['secret.ch1.lowEmber']);
    assert.equal(Math.sign(region.get('epsilon').security),loss?-1:1);
    assert.ok(pilot.account.missionResult.effects.some(line=>line.includes('Epsilon')));
    assert.equal(game.graph().localEffects.length,1);
  }
});

test('a generated survey can use the far side of a planet and tells the pilot how to approach',()=>{
  let survey,epoch=0;
  for(;epoch<12&&!survey;epoch++)survey=board(2258,epoch).find(def=>def.contract.variant==='observation'&&def.contract.site?.id==='planet-far-side');
  assert.ok(survey);
  assert.deepEqual(board(2258,epoch-1).find(def=>def.id===survey.id),survey);
  assert.ok(survey.brief.job.includes(survey.contract.site.name));
  assert.match(survey.brief.success,/closer visual pass is optional/i);
  assert.match(survey.nodes.observe.text,/Fly around the planet/);
  assert.match(survey.nodes.observe.text,/within 1 km at 100 m\/s or slower/);
  assert.match(survey.nodes.observe.text,/close pass at about 450 m.*open-space side/);
  const {systemId,position:[x,y,z]}=survey.nodes.observe.enter[0];
  assert.ok(encounterPositionClear(newRegion().get(systemId),{x,y,z},65));
  assert.equal(survey.version,15);
  assert.equal(survey.nodes.observe.objective.maxSpeed,100);
  assert.deepEqual(survey.nodes.observe.optional,{id:'close-pass',label:'Make a close visual pass (about 450 m)',objective:{type:'travel',systemId,position:[x,y,z],radius:450}});
  assert.deepEqual(survey.nodes.observe.events.map(({id,after,trigger,effects,hail})=>({id,after,trigger,effects,hail})),[
    {id:'close-pass',after:0,trigger:{kind:'proximity',group:'unfamiliar-contact',distance:1500},effects:[],hail:{speaker:'Survey desk',text:'Survey desk to pilot. We can use a scan from a kilometre out. If you’ve got a clear approach, come in to about 450 metres for a visual before you send it.',systemId}}
  ]);
  const ordinary=board(2258,epoch-1).find(def=>def.contract.variant==='observation'&&def.contract.site?.id!=='planet-far-side');
  assert.ok(ordinary,'same board should retain an ordinary observation');
  assert.equal(ordinary.version,14);
  assert.equal(ordinary.nodes.observe.optional,undefined);
  assert.equal(ordinary.nodes.observe.events,undefined);
});

test('a generated far-side survey hails once, pays for standoff alone, and records a real close pass optionally',()=>{
 let survey,epoch=0;
 for(;epoch<12&&!survey;epoch++)survey=board(2258,epoch).find(def=>def.contract.variant==='observation'&&def.contract.site?.id==='planet-far-side');
 assert.ok(survey);
 for(const closePass of [false,true]){
  const region=newRegion(),world=region.get(survey.contact.systemId),id=closePass?'close-pilot':'standoff-pilot';
  addPilot(world,id,'Survey pilot');const pilot=world.pilots.get(id);pilot.legalId='seat:'+id;pilot.account.credits=0;
  place(region,pilot,survey.contact.systemId,{portId:survey.contact.portId});advanceMissionSystem(region,0,[survey]);
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:survey.id,offerRevision:region.missionGraph.worldRevision},[survey]),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1),contact=run.groups['unfamiliar-contact'],ship=region.get(contact.systemId).traffic.find(row=>row.id===contact.ids[0]);
  const anchor=survey.nodes.observe.enter[0].position;
  const anchorOffset=Math.hypot(ship.x-anchor[0],ship.y-anchor[1],ship.z-anchor[2]);
  assert.ok(anchorOffset<=100,'contact is '+anchorOffset.toFixed(1)+' m from its stated site anchor');
  const radial=[ship.x-planetBody.x,ship.y-planetBody.y,ship.z-planetBody.z],length=Math.hypot(...radial),outward=radial.map(value=>value/length);
  const atRange=range=>[ship.x+outward[0]*range,ship.y+outward[1]*range,ship.z+outward[2]*range];
  place(region,pilot,contact.systemId,{position:atRange(1490)});
  advanceMissionSystem(region,1,[survey]);
  assert.equal(run.hailEvents.length,1,'the survey desk sends its approach hail at 1.5 km');
  assert.equal(run.hailEvents[0].speaker,'Survey desk');
  assert.match(run.hailEvents[0].text,/about 450 metres/);
  advanceMissionSystem(region,1,[survey]);
  assert.equal(run.hailEvents.length,1,'the approach hail is one-shot');
  assert.equal(run.receipts.filter(receipt=>receipt.includes('event:close-pass')).length,1);
  if(closePass){
    const closePosition=atRange(400);
    assert.ok(encounterPositionClear(region.get(contact.systemId),closePosition,65),'outward pass clears the planet and local obstacles');
    assert.ok(Math.hypot(...closePosition.map((value,index)=>value-anchor[index]))<=450,'site marker and contact offset keep the optional radius truthful');
    place(region,pilot,contact.systemId,{position:closePosition});
    advanceMissionSystem(region,1,[survey]);
    assert.equal(run.optionalProgress.status,'complete');
  }
  place(region,pilot,contact.systemId,{position:[ship.x+900,ship.y,ship.z]});pilot.speed=80;
  assert.ok(missionOrder(region,pilot,{action:'interact',runId:run.id,runRevision:run.revision},[survey]),region.missionGraph.notice);
  advanceMissionSystem(region,5,[survey]);
  assert.equal(run.stage,'success');
  assert.ok(Math.hypot(ship.x-anchor[0],ship.y-anchor[1],ship.z-anchor[2])<=100,'survey contact remains beside the marked site');
  assert.equal(run.history[0].optional.status,closePass?'complete':'failed');
  assert.equal(pilot.account.missionResult.credits,survey.rewards.credits,'the optional pass does not change payout');
  assert.equal(pilot.account.credits,survey.rewards.credits);
 }
});

test('ordinary generated observation keeps its existing required scan and has no close-pass prompt',()=>{
 const survey=board(2258).find(def=>def.contract.variant==='observation'&&def.contract.site?.id!=='planet-far-side');assert.ok(survey);
 assert.equal(survey.version,14);
 assert.deepEqual(survey.nodes.observe.objective,{type:'scan',group:'unfamiliar-contact',systemId:survey.contract.workSystemId,radius:1000,duration:5,maxSpeed:100});
 assert.equal(survey.nodes.observe.events,undefined);
 assert.equal(survey.nodes.observe.optional,undefined);
});

test('success moves issuer standing +1 and leaves a local price effect; failure moves it -1',()=>{
  const game=start();
  const supply=game.view().contracts.find(row=>row.id.startsWith('contract-supply')&&game.definitions.find(def=>def.id===row.id).nodes.supply.objective.commodityId!=='ore');
  assert.ok(supply,'no non-ore supply order at Babylon 5');
  const definition=game.definitions.find(def=>def.id===supply.id),objective=definition.nodes.supply.objective;
  assert.ok(accept(game,supply.id),game.graph().notice);
  (game.pilot.account.commodityCargo??={})[objective.commodityId]=objective.quantity;
  const base=effectivePrices(game.region.get('epsilon'))[objective.commodityId]??1;
  advanceMissionSystem(game.region,1,game.definitions);
  const run=game.graph().runs.at(-1);
  assert.equal(run.stage,'success',game.graph().notice);
  assert.equal(game.pilot.account.missionStanding.earth,1);
  assert.equal(game.pilot.account.contractsDone['b5-security'],1);
  const result=game.pilot.account.missionResult;
  assert.deepEqual(result.reputation,[{faction:'earth',amount:1}]);
  assert.deepEqual(result.effects.filter(text=>text.startsWith('Standing')),['Standing · Earth Alliance +1 (now 1).']);
  assert.equal(result.effects.length,2);
  assert.ok(effectivePrices(game.region.get('epsilon'))[objective.commodityId]<base,'price did not ease');
  // The effect expires after a few contract cycles.
  game.graph().contractEpoch+=4;
  assert.equal(effectivePrices(game.region.get('epsilon'))[objective.commodityId]??1,base);
  // A failed contract costs standing.
  const next=game.view().contracts.find(row=>row.eligible);
  assert.ok(accept(game,next.id),game.graph().notice);
  const active=game.graph().runs.at(-1);
  missionOrder(game.region,game.pilot,{action:'abandon',runId:active.id,runRevision:active.revision},game.definitions);
  assert.equal(active.stage,'failure');
  assert.equal(game.pilot.account.missionStanding.earth,0);
});

test('a combat contract raises security in its system; the effect lapses after the cycles',()=>{
  const game=start();
  const fight=game.view().contracts.find(row=>row.contract.effect&&/^contract-(intercept|convoy)/.test(row.id));
  assert.ok(fight,'no combat contract at Babylon 5');
  const definition=game.definitions.find(def=>def.id===fight.id);
  assert.ok(accept(game,fight.id),game.graph().notice);
  const run=game.graph().runs.at(-1);
  assert.equal(securityOf(game.graph(),definition.contract.effect.systemId),0);
  // Finish it the way the engine does for a won encounter: the run enters its success terminal.
  run.node=run.node;
  for(let i=0;i<30&&run.stage==='active';i++){
    for(const world of [game.region.get(definition.contract.workSystemId)])for(const ship of world.traffic??[])if(ship.missionRun===run.id)ship.destroyed=true,ship.hull=0;
    advanceMissionSystem(game.region,1,game.definitions);
    if(run.node==='warned')game.pilot.docked=true;// the flight is down: go home with the pay
  }
  assert.equal(run.stage,'success',run.node);
  assert.equal(securityOf(game.graph(),definition.contract.effect.systemId),1);
});

test('security is stored on the graph and read by the world; it lapses with the contract cycle',()=>{
  const game=start();
  game.graph().localEffects=[{type:'security',systemId:'epsilon',level:1,untilEpoch:3}];
  assert.equal(game.region.get('epsilon').security,1);
  game.graph().contractEpoch=3;
  assert.equal(game.region.get('epsilon').security,0);
});

test('at most two active contracts per pilot',()=>{
  const game=start();
  const rows=game.view().contracts.filter(row=>row.eligible);
  assert.ok(rows.length>=3);
  assert.ok(accept(game,rows[0].id),game.graph().notice);
  assert.ok(accept(game,rows[1].id),game.graph().notice);
  assert.equal(accept(game,rows[2].id),false);
  assert.match(game.graph().notice||'',/already have 2 active contracts|active/i);
  assert.equal(MAX_ACTIVE_CONTRACTS,2);
});

test('after three finished contracts the venue contact wants a word with a better contract and a rare item',()=>{
  const game=start();
  assert.ok(!game.view().offers.some(row=>row.contract?.favour&&row.eligible),'favour offered too early');
  game.pilot.account.contractsDone={'b5-security':3};
  const row=game.view().offers.find(entry=>entry.contract?.favour&&entry.eligible);
  assert.ok(row,'no favour after three contracts');
  assert.equal(row.here,true);
  assert.equal(row.approach,'person');
  assert.equal(row.resident,'Daro Sek');
  const definition=game.definitions.find(def=>def.id===row.id);
  assert.equal(definition.version,12);
  assert.equal(definition.rewards.rewardFamily,'mixed');
  assert.deepEqual(definition.rewards.odds,{Regular:55,Rare:40,Unique:5});
  assert.deepEqual(row.rewards.odds,definition.rewards.odds);
  // Supply pay mostly reimburses the goods (specialties cost 150+ cr a unit), so the favour is compared with work-for-hire contracts.
  const normal=game.view().contracts.filter(entry=>!/^contract-(supply|operation)/.test(entry.id)).map(entry=>entry.rewards.credits);
  assert.ok(definition.rewards.credits>Math.max(...normal));
  assert.ok(accept(game,row.id),game.graph().notice);
  assert.deepEqual(game.graph().runs.at(-1).definitionSnapshot.rewards.odds,definition.rewards.odds);
});
