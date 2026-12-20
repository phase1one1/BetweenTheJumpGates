import assert from 'node:assert/strict';
import test from 'node:test';
import {distressHail,distressHit,distressView,stepDistress} from './distress-rescue.mjs';
import {eligibleSeasonIncidents,seasonIncidents,seasonTheme} from './encounter-seasons.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {createWorld,addPilot} from './flight.mjs';
import {launchFrontierEncounter} from './frontier-encounters.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {encounterStories} from './encounter-stories.mjs';
import {createSeededRandom,seedSimRandom,simRandom} from './sim-random.mjs';
import {occupiedHold} from './cargo.mjs';

function launch(subject,repeat=0){
  const systemId=subject.systems[0];
  const world=createWorld(systemId);
  const flags=subject.requires?{[subject.requires]:true}:{};
  world.shadowWar=!!subject.shadow;
  stampWorldWar(world,subject.year,flags,world.shadowWar);
  const subjects=eligibleSeasonIncidents(world);
  world.frontierSequence=subjects.indexOf(subject)+repeat*subjects.length;
  const theme=seasonTheme(world);
  assert.equal(theme.id,subject.id);
  addPilot(world,'one','Pilot');
  const pilot=world.pilots.get('one'),port=world.sites.find(s=>s.kind==='port'),gate=world.gate;
  const random=createSeededRandom(25,systemId);
  let event;
  for(const fraction of [.5,.4,.6,.3,.7,.2,.8]){
    Object.assign(pilot,{x:port.x+(gate.x-port.x)*fraction,y:port.y+(gate.y-port.y)*fraction,z:port.z+(gate.z-port.z)*fraction,
      yaw:Math.atan2(gate.x-port.x,gate.z-port.z)});
    event=launchFrontierEncounter(world,pilot,'distress',random,false,theme);
    if(event)break;
  }
  assert.ok(event,subject.id);
  const freight=world.raiders.find(ship=>ship.id===event.freighterId);
  const hail=(action,member=pilot)=>distressHail(world,member,{kind:'traffic',id:freight.id,eventId:event.id,action});
  return {world,pilot,event,freight,hail};
}

function saveFreighter({world,pilot,event,freight,hail}){
  if(event.mode==='recovery'){
    Object.assign(pilot,{x:freight.x-200,y:freight.y,z:freight.z});
    assert.match(hail('rescue-accept').line,/Power link established/);
  }else{
    for(const ship of world.raiders.filter(ship=>event.attackerIds.includes(ship.id))){
      distressHit(world,pilot,ship);
      ship.hull=0;
    }
    if(event.mode==='breakout'){
      stepDistress(world,event,0);
      assert.match(distressView(world,pilot).line,/Pursuit clear.*rendezvous/);
      assert.equal(distressView(world,pilot).canClaim,false);
      event.extracted=true;
    }
  }
  stepDistress(world,event,0);
}

test('every seasonal incident has complete, explicitly classified copy and paired variants',()=>{
  assert.deepEqual(Object.keys(encounterStories).sort(),seasonIncidents.map(t=>t.id).sort());
  for(const theme of seasonIncidents){
    const story=encounterStories[theme.id];
    assert.equal(typeof story.confidential,'boolean',theme.id);
    assert.ok(story.callback.trim(),theme.id);
    assert.equal(!!story.delivery,!!theme.supply,theme.id);
    for(const pair of [story.safe,story.loss,...story.radio,...(theme.supply?[story.delivery]:[])]){
      assert.equal(pair.length,2);
      assert.ok(pair.every(line=>typeof line==='string'&&line.trim()),theme.id);
    }
  }
});

test('seasonal transmissions have stable openings and personal receipts',()=>{
  for(const subject of seasonIncidents){
    const receipts=new Set(),openings=new Set();
    for(let repeat=0;repeat<12 && openings.size<2;repeat++){
      const rescue=launch(subject,repeat),{world,pilot,hail}=rescue;
      const view=()=>distressView(world,pilot);
      seedSimRandom(world,238);
      const opening=view().line;
      assert.equal(hail().line,opening+' '+view().terms);
      const next=simRandom(world)();
      seedSimRandom(world,238);
      assert.equal(next,simRandom(world)(),'reading a hail consumes no simulation rolls');
      assert.ok(opening.includes(systemNames[world.systemId]),subject.id);
      assert.ok(!opening.includes(subject.brief),subject.id);
      if(subject.id==='shipping-attacks'){
        assert.match(opening,/attackers remain unidentified|Nobody saw who hit her/);
        assert.doesNotMatch(opening,/Centauri|raiders/i);
      }
      assert.equal(JSON.stringify(view()).includes('timing crystal'),false);
      assert.match(opening,subject.mode==='recovery'?/350 m/:subject.mode==='breakout'?/rendezvous/:/2 attackers/);
      const persisted=world.frontierEncounter;
      world.frontierEncounter=JSON.parse(JSON.stringify(persisted));
      assert.equal(view().line,opening);
      world.frontierEncounter=persisted;
      if(openings.has(opening))continue;
      openings.add(opening);
      saveFreighter(rescue);
      assert.equal(view().subject,subject.title);
      assert.equal(view().canClaim,false);
      assert.equal(view().claimTerms,undefined);
      assert.deepEqual(view().choices.map(choice=>choice.action),['rescue-faction','rescue-paid','rescue-transit']);
      const credits=pilot.account.credits,share=view().share;
      assert.match(hail('rescue-claim').line,/decide who takes/);
      assert.equal(pilot.account.credits,credits);
      const receipt=hail('rescue-faction').line;
      assert.match(receipt,/Sent \d+ cr/);
      assert.equal(pilot.account.credits,credits+share);
      assert.equal(pilot.account.rescueReport.line,receipt);
      assert.equal(view().paid,true);
      assert.ok(view().acknowledgement&&receipt.startsWith(view().acknowledgement));
      assert.doesNotMatch(view().acknowledgement,/\d+ cr|standing|Dock at/);
      assert.equal(view().canClaim,false);
      receipts.add(receipt);
    }
    assert.equal(openings.size,2,subject.id);
    assert.equal(receipts.size,2,subject.id);
  }
});

test('custody terms stay out of open calls while loading receipts distinguish delivery from pickup',()=>{
  const subject=seasonIncidents.find(row=>row.id==='sealed-research');
  const transfer=launch(subject);
  saveFreighter(transfer);
  const {world,pilot,event,hail}=transfer;
  const view=()=>distressView(world,pilot,{direct:true});
  assert.doesNotMatch(hail().line,/timing crystal|Earth lab/);
  const receipt=hail('rescue-transit').line;
  assert.match(receipt,/Sealed cargo aboard\. 1 hold unit reserved\. \d+ cr now.*Dock at/);
  assert.doesNotMatch(receipt,/arrived|delivered|timing crystal/i);
  assert.equal(pilot.account.encounterTransit.eventId,event.id);
  const pending=hail().line;
  assert.doesNotMatch(pending,/seal|Dock at|(?:New Harbor|Babylon 5)/);

  const referral=launch(subject);
  saveFreighter(referral);
  assert.match(referral.hail('rescue-faction').line,/timing crystal/);
  assert.doesNotMatch(referral.hail().line,/timing crystal/);
  assert.equal(view().canClaim,false);
});

test('displaced passengers have three different rewards and personal pickup requires 350 m',()=>{
  const subject=seasonIncidents.find(row=>row.id==='displaced-passengers');
  for(const action of ['rescue-faction','rescue-paid','rescue-transit']){
    const rescue=launch(subject);
    saveFreighter(rescue);
    const {world,pilot,freight,hail}=rescue;
    Object.assign(pilot,{x:freight.x-351,y:freight.y,z:freight.z});
    const view=distressView(world,pilot,{direct:true});
    assert.ok(view.distance>350);
    assert.equal(view.share,95);
    const quote=view.choices.find(choice=>choice.action===action);
    const {account}=pilot;
    const credits=account.credits,hold=occupiedHold(account);
    if(action==='rescue-transit'){
      assert.equal(view.distance,351);
      assert.match(quote.blocked,/within 350 m/);
      assert.equal(hail(action).line,quote.blocked);
      assert.equal(account.credits,credits);
      assert.equal(account.encounterTransit,undefined);
      assert.equal(rescue.event.rescue.resolution,undefined);
      pilot.x=freight.x-350;
      assert.equal(distressView(world,pilot,{direct:true}).choices.find(choice=>choice.action===action).blocked,undefined);
    }
    const {line}=hail(action);
    assert.equal(account.credits,credits+(action==='rescue-paid'?145:95));
    const [record]=account.encounterHistory;
    if(action==='rescue-faction'){
      assert.match(quote.terms,/Radio handoff.*95 cr.*Minbari \+1 standing/);
      assert.match(line,/Minbari \+1 standing.*No passengers taken aboard\. No further action\./);
      assert.match(record.text,/Radio handoff complete.*95 cr.*Minbari \+1 standing/);
      assert.equal(account.missionStanding.minbari,1);
      assert.equal(account.encounterTransit,undefined);
      assert.equal(occupiedHold(account),hold);
    }else if(action==='rescue-paid'){
      assert.match(quote.terms,/Radio handoff.*145 cr/);
      assert.doesNotMatch(line,/standing/i);
      assert.deepEqual(account.missionStanding??{},{});
      assert.equal(account.encounterTransit,undefined);
      assert.equal(occupiedHold(account),hold);
    }else{
      const {destination,alternate,quantity}=account.encounterTransit;
      assert.equal(quantity,1);
      assert.equal(occupiedHold(account),hold+quantity);
      assert.equal(account.missionStanding?.minbari??0,0);
      assert.deepEqual([destination.credits,destination.amount,alternate.credits,alternate.amount],[100,3,150,2]);
      for(const text of [quote.terms,line,record.text]){
        assert.ok(text.includes('Dock at '+destination.name));
        assert.ok(text.includes(alternate.name));
      }
      assert.match(line,/Passenger pod aboard\. 1 hold unit reserved\./);
    }
  }
});

test('loss closes the call in every mode without a personal completion receipt',()=>{
  for(const id of ['ragesh-seed','border-medical','sealed-research']){
    const rescue=launch(seasonIncidents.find(row=>row.id===id));
    const {world,pilot,event,freight,hail}=rescue;
    Object.assign(pilot,{x:freight.x-200,y:freight.y,z:freight.z});
    hail('rescue-accept');
    freight.hull=0;
    stepDistress(world,event,0);
    assert.match(hail('rescue-claim').line,/Signal lost/);
    assert.equal(pilot.account.encounterHistory,undefined);
  }
});
