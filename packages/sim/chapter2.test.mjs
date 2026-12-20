// P5 chapter 2 and the compact scenes, through the real entry points and the real content (missionSystemView offers and leads,
// missionOrder, advanceMissionSystem, shared-reward settlement): Elric's gift (haven permit or a reactor outfit), the earned tug in 2.2,
// and the compact flow (broker gate by pull, one compact at a time, Not yet keeps the offer, sign, break once, co-op).
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {landWard} from './mission-autoplay-support.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {applyAccessChanges} from './consequences.mjs';

const byId=id=>missionDefinitions.find(item=>item.id===id);
function world({year=2259,resolved=[],completed=[],flags={},pilots=1}={}){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const epsilon=region.get('epsilon'),list=[];
  for(let i=0;i<pilots;i++){addPilot(epsilon,'p'+i,'Pilot '+i);const p=epsilon.pilots.get('p'+i);p.legalId='seat-'+i;Object.assign(p,{docked:true,portId:'station',x:0,y:0,z:-110,speed:0});p.account.credits=1000;region.missionOnline.add(p.legalId);list.push(p);
    applyAccessChanges(p.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true}]);}
  const state=initializeMissionSystem(region,missionDefinitions);state.year=year;state.resolved=[...resolved];state.completed=[...completed];Object.assign(state.flags,flags);
  return {region,state,pilots:list};
}
const move=(c,pilot,systemId,{portId,position=[0,0,0]}={})=>{for(const w of c.region.values())w.pilots.delete(pilot.id);c.region.get(systemId).pilots.set(pilot.id,pilot);
  const site=portId&&c.region.get(systemId).sites.find(s=>s.id===portId);Object.assign(pilot,site?{docked:true,portId,x:site.x,y:site.y,z:site.z}:{docked:false,portId:null,x:position[0],y:position[1],z:position[2]},{speed:0});};
const offer=(c,pilot,id)=>missionSystemView(c.region,pilot,missionDefinitions).offers.find(row=>row.id===id);
const accept=(c,pilot,id)=>missionOrder(c.region,pilot,{action:'accept',missionId:id,offerRevision:c.state.worldRevision},missionDefinitions);
const choose=(c,pilot,choiceId)=>{const run=c.state.runs.at(-1);return missionOrder(c.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions);};
function achieve(c,pilot,run,objective){
  if(objective.type==='all'){for(const child of objective.objectives)achieve(c,pilot,run,child);return;}
  if(objective.type==='travel')move(c,pilot,objective.systemId,{position:objective.position});
  if(['dock','deliver','smuggle'].includes(objective.type))move(c,pilot,objective.systemId,{portId:objective.portId});
  if(objective.type==='escort'){
    if(run.groups[objective.group].config.route?.gateDeparture)return;// the gate run is flown below
    move(c,pilot,objective.systemId,{position:objective.destination});for(const ship of findMissionEntities(c.region,run,objective.group))landWard(ship,objective.destination);
  }
  if(objective.type==='disable')for(const ship of findMissionEntities(c.region,run,objective.group)){ship.disabled=true;ship.hull=Math.max(1,ship.maxHull*.08);ship.shield=0;}
  if(objective.type==='destroy'||objective.type==='down')for(const ship of findMissionEntities(c.region,run,objective.group)){ship.hull=0;ship.destroyed=true;}
  if(objective.type==='scan'){const ship=findMissionEntities(c.region,run,objective.group)[0];move(c,pilot,objective.systemId,{position:[ship.x,ship.y,ship.z]});missionOrder(c.region,pilot,{action:'interact',runId:run.id,runRevision:run.revision},missionDefinitions);run.scanElapsed=objective.duration;}
}
// Plays the accepted run to its end with the given picks (node -> choice id; otherwise the first enabled choice), then settles.
function play(c,pilot,picks={}, {collect=true,beforeChoice,stopAt}={}){
  const run=c.state.runs.at(-1);
  for(let i=0;i<200&&run.stage==='active';i++){
    if(run.node===stopAt)return run;
    const node=run.definitionSnapshot.nodes[run.node];
    if(node.objective.type==='choice'){
      beforeChoice?.(run.node);
      const options=missionSystemView(c.region,pilot,missionDefinitions).active.actions.filter(a=>a.action==='choose'&&a.enabled);
      const pick=picks[run.node]?options.find(a=>a.choiceId===picks[run.node]):options[0];assert.ok(pick,run.definitionId+'/'+run.node+' has '+picks[run.node]);
      assert.ok(choose(c,pilot,pick.choiceId),c.state.notice);continue;
    }
    if(run.definitionId==='ch2-geometry'&&run.node==='convoy')crossWithMages(c,pilot,run,true);
    else{achieve(c,pilot,run,node.objective);advanceMissionSystem(c.region,.05,missionDefinitions);}
  }
  assert.notEqual(run.stage,'active',run.definitionId+' stuck at '+run.node);
  if(collect)for(const p of c.pilots){const claim=run.rewardV2?.frozen?.claims?.[p.legalId];if(claim?.finish?.kind==='dock')move(c,p,claim.finish.systemId,{portId:claim.finish.portId});collectSharedRewards(c.region,run,p);}
  return run;
}
const chapterTwo=['ch1-firing-line','ch1-mind-war','ch1-chrysalis'];

test('Open Choice outcomes carry through Nella’s manifest message and the runaway at Babylon 5',()=>{
  const manifest=byId('ch3-ship-of-tears').nodes.manifest,story=byId('ch5-tragedy').nodes;
  function check(state,hello,who,greeting){
    const matches=when=>!when||testMissionPredicate(when,state,{});
    const voices=node=>node.voices.filter(v=>matches(v.when)).map(v=>v.text).join(' ');
    assert.equal(/Sera says hello/.test(voices(manifest)),hello);
    const next=story.bay.branches.find(b=>matches(b.when))?.next??story.bay.onSuccess;
    assert.equal(next,who);
    const scene=story[next].text+' '+voices(story[next]);
    if(greeting)assert.match(scene,greeting);
    else assert.doesNotMatch(scene,/Sera|got me out once|Hello, Captain/);
  }
  for(const outcome of ['rescued','disabled','late','lawful']){
    const c=world({resolved:chapterTwo}),p=c.pilots[0];
    move(c,p,'copper_exchange',{portId:'copper_exchange-port'});
    assert.ok(accept(c,p,'side-missing'),c.state.notice);
    const run=play(c,p,{missing:'fixer',sera:outcome==='lawful'?'lawful':'fled'},{stopAt:'ferry'});
    if(outcome==='lawful'){check(c.state,true,'cadet',/Hello, Captain/);continue;}
    const ferry=run.definitionSnapshot.nodes.ferry;
    assert.match(ferry.alert,/disabled/);
    if(outcome==='disabled')findMissionEntities(c.region,run,'open-choice')[0].disabled=true;
    if(outcome==='rescued'||outcome==='late'){
      achieve(c,p,run,ferry.objective.objectives.find(item=>item.type==='escort'));
      advanceMissionSystem(c.region,.05,missionDefinitions);
      assert.equal(run.node,'ferry','the ferry at the lane still needs the lead retriever stopped');
      if(outcome==='late')run.elapsed=ferry.timeout;
      else{
        const [lead]=findMissionEntities(c.region,run,'retriever-lead');
        lead.disabled=true;
        advanceMissionSystem(c.region,.05,missionDefinitions);
        assert.equal(run.node,'away','disabling the leader suffices without clearing the other retriever');
      }
    }
    if(outcome!=='rescued'){
      advanceMissionSystem(c.region,.05,missionDefinitions);
      assert.equal(run.node,'ferryLost');
      assert.doesNotMatch(run.definitionSnapshot.nodes.ferryLost.text,/broke up/);
    }
    play(c,p);
    if(outcome==='rescued')check(c.state,true,'runaway',/got me out once/);
    else{assert.equal(run.stage,'failure');check(c.state,false,'cadet');}
  }
  // Older definitions wrote fled at the fork, before the crossing could fail.
  check({resolved:['side-missing'],completed:[],flags:{'side.missing':'fixer','side.sera':'fled'}},false,'cadet');
});

test('Quiet Return warns about disablement and fails immediately when disabled',()=>{
  const c=world({resolved:chapterTwo}),p=c.pilots[0];
  assert.ok(accept(c,p,'side-body'),c.state.notice);
  const run=play(c,p,{custody:'rite'},{stopAt:'tender'});
  assert.match(run.definitionSnapshot.nodes.tender.alert,/disabled/);
  findMissionEntities(c.region,run,'quiet-return')[0].disabled=true;
  advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(run.node,'tenderLost');
});

// Mission clock and real gate movement, without simulating combat. A rendezvous
// starts the convoy. Neither the rendezvous nor reaching the gate counts as an exit.
function crossWithMages(c,p,run,scoutFirst){
  const node=run.definitionSnapshot.nodes.convoy,disable=node.objective.objectives.find(item=>item.type==='disable');
  const ship=group=>findMissionEntities(c.region,run,group)[0];
  const transport=ship('mages'),elric=ship('elric-ship');
  assert.ok(transport.missionHold&&elric.missionHold);
  move(c,p,'epsilon',{position:[transport.x,transport.y,transport.z]});
  if(scoutFirst)achieve(c,p,run,disable);
  advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(run.node,'convoy');
  assert.ok(!transport.missionHold&&!elric.missionHold);
  for(let t=0;t<node.timeout&&run.node==='convoy'&&!(transport.missionExit&&elric.missionExit);t+=.25)
    advanceMissionSystem(c.region,.25,missionDefinitions);
  assert.equal(transport.missionExit?.kind,'gate');
  assert.equal(elric.missionExit?.kind,'gate');
  if(!scoutFirst){
    assert.equal(run.node,'convoy','the scout still has to be disabled');
    achieve(c,p,run,disable);
    advanceMissionSystem(c.region,.05,missionDefinitions);
  }
  assert.equal(run.node,'navlog');
}

test('2.1 ambush waits for the rendezvous and the yielding scout must survive',()=>{
  const c=world({resolved:chapterTwo}),p=c.pilots[0];
  assert.ok(accept(c,p,'ch2-geometry'));
  const run=play(c,p,{},{stopAt:'convoy'});
  const get=group=>findMissionEntities(c.region,run,group)[0];
  const mage=get('mages'),scout=get('scout'),gun=get('broker-guns');
  const step=()=>advanceMissionSystem(c.region,.1,missionDefinitions);
  step();
  assert.ok([gun,scout].every(ship=>ship.missionHold&&!ship.missionHostile));
  move(c,p,'epsilon',{position:[mage.x,mage.y,mage.z]});
  step();
  assert.ok([gun,scout].every(ship=>!ship.missionHold&&ship.missionHostile));
  Object.assign(scout,{shield:0,armor:0,hull:Math.floor(scout.maxHull*.45)});
  step();
  assert.ok(scout.disabled&&scout.hull>0&&!scout.invulnerable);
  assert.equal(run.node,'convoy');
  Object.assign(scout,{hull:0,destroyed:true});
  step();
  assert.equal(run.node,'lost');
});

test('2.1 the scout can be disabled after both ships cross the gate',()=>{
  const c=world({resolved:chapterTwo}),p=c.pilots[0];
  assert.ok(accept(c,p,'ch2-geometry'));
  const run=c.state.runs.at(-1);
  assert.ok(choose(c,p,'accept'));
  achieve(c,p,run,run.definitionSnapshot.nodes.edda.objective);
  advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.ok(choose(c,p,'takeLetter'));
  crossWithMages(c,p,run,false);
});

test('2.1 Elric’s gift: the answer grants the haven token and no outfit; the tool grants a reactor outfit and no token',()=>{
  const answer=world({resolved:chapterTwo});const a=answer.pilots[0];
  assert.ok(offer(answer,a,'ch2-geometry').eligible,'Elric offers 2.1 in 2259');
  assert.ok(accept(answer,a,'ch2-geometry'),answer.state.notice);
  const run=play(answer,a,{navlog:'burn',gift:'answer'});
  assert.equal(run.stage,'success');assert.equal(a.account.patrons?.haven,true);
  assert.deepEqual(a.account.missionResult.permits,['haven'],'the reward screen shows the haven permit');assert.deepEqual(a.account.missionResult.items,[]);
  const tool=world({resolved:chapterTwo});const t=tool.pilots[0];assert.ok(accept(tool,t,'ch2-geometry'));
  const second=play(tool,t,{navlog:'keep',gift:'tool'});
  assert.equal(second.stage,'success');assert.notEqual(t.account.patrons?.haven,true);
  assert.equal(t.account.missionResult.items.length,1,'one technomage outfit');
  assert.ok(t.account.items.some(item=>item.id===t.account.missionResult.items[0].id),'the outfit is in the pilot’s storage');
  assert.equal(tool.state.flags['ch2.elricGift'],'tool');assert.equal(tool.state.flags['ch2.navLog'],'kept');
});

test('2.2 earned support: Ves’Tara’s tug flies only for a pilot whose What an elder owes succeeded',()=>{
  for(const earned of [false,true]){
    const c=world({resolved:[...chapterTwo,'ch2-geometry','side-elder'],completed:earned?['side-elder']:[]});const p=c.pilots[0];
    assert.ok(accept(c,p,'ch2-coming-of-shadows'),c.state.notice);const run=c.state.runs.at(-1);
    for(let i=0;i<40&&run.node!=='escort';i++){const node=run.definitionSnapshot.nodes[run.node];if(node.objective.type==='choice')choose(c,p,node.choices[0].id);else{achieve(c,p,run,node.objective);advanceMissionSystem(c.region,.05,missionDefinitions);}}
    assert.equal(run.node,'escort');
    assert.equal(findMissionEntities(c.region,run,'tug').length,earned?1:0,earned?'the tug joins':'no tug without the side story');
    assert.equal(findMissionEntities(c.region,run,'raiders').length,2);
    assert.equal(findMissionEntities(c.region,run,'deserter').length,1,'the Narn deserter flies in his own group');
    if(earned){
      const group=name=>findMissionEntities(c.region,run,name);
      const [tug]=group('tug'),[relief]=group('relief');
      assert.equal(tug.missionDefendGroup,'relief');
      move(c,p,'narn',{position:[relief.x,relief.y,relief.z]});
      for(const foe of [...group('raiders'),...group('deserter')])foe.disabled=true;
      for(let tick=0;tick<40;tick++)advanceMissionSystem(c.region,.25,missionDefinitions);
      assert.equal(group('lane-raiders').length,0,'the ambush gives the pilot time to engage the first wing');
      // The second wave comes as Ka’Dar rounds the buoy, about 28 s in; the pilot keeps beside her.
      for(let tick=0;tick<240&&!group('lane-raiders').some(foe=>foe.id===tug.npcTarget);tick++){move(c,p,'narn',{position:[relief.x+300,relief.y,relief.z]});advanceMissionSystem(c.region,.25,missionDefinitions);}
      assert.ok(group('lane-raiders').some(foe=>foe.id===tug.npcTarget),'the tug also defends against the second wave');
    }
  }
});

test('2.3 after a rescue or loss both local wings recover at Babylon 5',()=>{
  for(const saved of [false,true,'expired']){
    const c=world({resolved:[...chapterTwo,'ch2-geometry','ch2-coming-of-shadows']}),p=c.pilots[0];
    assert.ok(accept(c,p,'ch2-twilight'));
    const run=play(c,p,{sanctuaryDock:'refuse'},{stopAt:'sanctuaryBattle'});
    const tick=()=>advanceMissionSystem(c.region,.1,missionDefinitions);
    const ships=group=>findMissionEntities(c.region,run,group);
    const [cruiser]=ships('narn-cruiser');
    move(c,p,'epsilon',{position:[cruiser.x,cruiser.y,cruiser.z]});
    tick();
    const wing=[...ships('alpha-wing'),...ships('alpha-lead')];
    assert.ok(ships('alpha-wing').length&&ships('alpha-lead').length);
    if(!saved)cruiser.destroyed=true;
    if(saved==='expired')run.elapsed=run.definitionSnapshot.nodes.sanctuaryBattle.timeout;
    for(let i=0;i<5000&&run.node==='sanctuaryBattle';i++){
      // The station kill is staged. The escort and return paths fly normally.
      for(const ship of ships('centauri-warship'))if(ship.missionHostile)ship.destroyed=true;
      tick();
    }
    assert.equal(run.node,saved==='expired'?'cruiserStranded':saved?'cruiserEscaped':'cruiserLost');
    if(saved===true)assert.equal(cruiser.missionExit?.kind,'gate');
    if(saved==='expired')assert.ok(!cruiser.destroyed&&cruiser.hull>0);
    for(let i=0;i<1800&&wing.some(ship=>!ship.missionExit);i++)tick();
    for(const ship of wing)assert.deepEqual(ship.missionExit,{kind:'dock',target:'station'});
  }
});

test('2.2 both homeward routes close at Wayfarer after Babylon 5 reception is reported',()=>{
  for(const lane of ['posted','warLane']){
    const c=world({resolved:[...chapterTwo,'ch2-geometry']});const p=c.pilots[0];
    assert.ok(accept(c,p,'ch2-coming-of-shadows'),c.state.notice);
    const run=play(c,p,{berths:'list',lane});
    assert.equal(run.stage,'success');assert.equal(c.state.flags['ch2.lane'],lane);
    assert.equal(run.definitionSnapshot.nodes.thanks.objective.systemId,'wayfarer','the result scene names its co-op result system');
    assert.match(run.definitionSnapshot.nodes.thanks.text,/reached Babylon 5/,'the home arrival remains confirmed in the scene');
    assert.deepEqual(run.rewardV2.frozen.claims[p.legalId].finish,{kind:'dock',systemId:'wayfarer',portId:'wayfarer-port',fallback:{systemId:'epsilon',portId:'station'}});
    assert.equal(p.docked,true);assert.equal(p.portId,'wayfarer-port');
  }
});

test('2.2 war lane: closing on the derelict wrecks brings the scavengers (a spawned-disabled ship anchors a proximity trigger)',()=>{
  const c=world({resolved:[...chapterTwo,'ch2-geometry']});const p=c.pilots[0];
  assert.ok(accept(c,p,'ch2-coming-of-shadows'),c.state.notice);const run=c.state.runs.at(-1),picks={berths:'list',lane:'warLane'};
  for(let i=0;i<200&&run.stage==='active'&&run.node!=='wreck';i++){
    const node=run.definitionSnapshot.nodes[run.node];
    if(node.objective.type==='choice'){const options=missionSystemView(c.region,p,missionDefinitions).active.actions.filter(a=>a.action==='choose'&&a.enabled);assert.ok(choose(c,p,(options.find(a=>a.choiceId===picks[run.node])??options[0]).choiceId),c.state.notice);continue;}
    achieve(c,p,run,node.objective);advanceMissionSystem(c.region,.05,missionDefinitions);
  }
  assert.equal(run.node,'wreck');
  const wreck=findMissionEntities(c.region,run,'wrecks')[0];assert.ok(wreck?.disabled,'the wrecks spawn disabled');
  move(c,p,'gthar_approach',{position:[wreck.x,wreck.y,wreck.z+2000]});for(let i=0;i<10;i++)advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(findMissionEntities(c.region,run,'scavengers').length,0,'nothing comes while the pilot is 2 km out');
  move(c,p,'gthar_approach',{position:[wreck.x,wreck.y,wreck.z+600]});for(let i=0;i<10;i++)advanceMissionSystem(c.region,.05,missionDefinitions);
  const scavengers=findMissionEntities(c.region,run,'scavengers');
  assert.equal(scavengers.length,2,'the scavengers come once the pilot closes on the wrecks');assert.ok(scavengers.every(ship=>ship.missionHostile&&!ship.disabled));
});
test('2.2 co-op claim waits for the Wayfarer berth; an outside-system bystander gets no cash',()=>{
  const c=world({resolved:[...chapterTwo,'ch2-geometry'],pilots:3});const [pilot,wing,bystander]=c.pilots;
  assert.ok(accept(c,pilot,'ch2-coming-of-shadows'),c.state.notice);const run=c.state.runs.at(-1);
  assert.ok(missionOrder(c.region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions),c.state.notice);
  const settled=play(c,pilot,{berths:'list',lane:'posted'},{collect:false,beforeChoice:node=>{if(node==='thanks')move(c,wing,'wayfarer',{position:[0,0,0]});}});
  const wingClaim=settled.rewardV2.frozen.claims[wing.legalId],bystanderClaim=settled.rewardV2.frozen.claims[bystander.legalId];
  assert.notEqual(wingClaim.absent,true);assert.notEqual(wingClaim.cashPaid,true);const before=wing.account.credits;
  assert.equal(collectSharedRewards(c.region,settled,wing),false,'being in Wayfarer without docking does not pay early');assert.equal(wing.account.credits,before);
  const pending=missionSystemView(c.region,wing,missionDefinitions).active;
  assert.equal(pending.siteId,'wayfarer-port');assert.equal(pending.systemId,'wayfarer');
  assert.match(pending.next,/Land at Cutter Anchorage/);
  move(c,wing,'wayfarer',{portId:'wayfarer-port'});
  assert.equal(collectSharedRewards(c.region,settled,wing),true,'the berth collects the claim');
  assert.equal(wing.account.credits-before,420);
  assert.equal(collectSharedRewards(c.region,settled,wing),false,'a second collection attempt does not pay again');
  assert.equal(wing.account.credits-before,420);
  assert.equal(wing.account.sharedMissionReceipts.filter(entry=>entry.runId===settled.id).length,1);
  assert.match(bystanderClaim.absent,/^You weren't in Tau Ceti/);assert.equal(bystanderClaim.credits,0);assert.equal(bystanderClaim.cashPaid,true,'the outside-system bystander settles as absent');
  assert.match(bystander.account.missionResult.absent,/^You weren't in /);
});

test('compact gate: pull 12 brings a broker after 2.3; from 2260 the leading side’s broker comes, both on a tie; never before 2.3',()=>{
  const at=(pull,{year=2260,resolved=[...chapterTwo,'ch2-geometry','ch2-coming-of-shadows','ch2-twilight'],flags={'canon.vorlonsRevealed':true}}={})=>{
    const c=world({year,resolved,flags});const p=c.pilots[0];p.account.pull=pull;
    return {vorlon:offer(c,p,'compact-vorlon')?.eligible===true,shadow:offer(c,p,'compact-shadow')?.eligible===true};
  };
  assert.deepEqual(at({order:12,ambition:0},{year:2259}),{vorlon:true,shadow:false},'pull 12 in late 2259');
  assert.deepEqual(at({order:6,ambition:4},{year:2259}),{vorlon:false,shadow:false},'below 12 in 2259, no broker');
  assert.deepEqual(at({order:6,ambition:4}),{vorlon:true,shadow:false},'from 2260 the leader');
  assert.deepEqual(at({order:2,ambition:8}),{vorlon:false,shadow:true});
  assert.deepEqual(at({order:5,ambition:5}),{vorlon:true,shadow:true},'both on a tie');
  assert.deepEqual(at({order:14,ambition:14},{resolved:[...chapterTwo,'ch2-geometry'],year:2259}),{vorlon:false,shadow:false},'not before 2.3');
  // The broker is a resident who walks up, and the Journal names the place.
  const c=world({year:2260,resolved:[...chapterTwo,'ch2-geometry','ch2-coming-of-shadows','ch2-twilight'],flags:{'canon.vorlonsRevealed':true}});const p=c.pilots[0];p.account.pull={order:12,ambition:0};
  const row=offer(c,p,'compact-vorlon');assert.equal(row.approach,'broker');assert.equal(row.resident,'Kosh');
  assert.ok(missionSystemView(c.region,p,missionDefinitions).leads.some(lead=>lead.id==='compact-vorlon'&&/asking after you in the Blue Sector/.test(lead.text)));
});

test('compact flow: Not yet keeps the offer; signing grants the permit; one compact at a time; break once; the other side may then sign',()=>{
  const c=world({year:2260,resolved:[...chapterTwo,'ch2-geometry','ch2-coming-of-shadows','ch2-twilight'],flags:{'canon.vorlonsRevealed':true},pilots:2});
  const [p,wing]=c.pilots;p.account.pull={order:12,ambition:12};wing.account.pull={order:20,ambition:0};
  // Not yet: the run ends, nothing is granted and the broker still has the offer.
  assert.ok(accept(c,p,'compact-vorlon'),c.state.notice);play(c,p,{offer:'notYet'});
  assert.equal(p.account.patrons?.compact,undefined);assert.ok(offer(c,p,'compact-vorlon').eligible,'Not yet keeps the offer open');
  // Sign, with a wingmate along: only the pilot who signs holds the compact.
  assert.ok(accept(c,p,'compact-vorlon'),c.state.notice);const run=c.state.runs.at(-1);
  assert.ok(missionOrder(c.region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions),c.state.notice);
  play(c,p,{offer:'sign'});
  assert.equal(p.account.patrons.compact,'vorlon');assert.equal(wing.account.patrons?.compact,undefined,'nobody signs for a wingmate');
  assert.deepEqual(p.account.missionResult.permits,['vorlon'],'the reward screen shows the permit');
  // One compact at a time: neither sign scene is open to the holder; the break scene is, at the same broker.
  assert.equal(offer(c,p,'compact-vorlon').eligible,false);assert.equal(offer(c,p,'compact-shadow').eligible,false);
  const breakRow=offer(c,p,'compact-vorlon-break');assert.ok(breakRow.eligible);assert.equal(breakRow.resident,'Kosh');assert.equal(breakRow.approach,'person');
  assert.equal(offer(c,wing,'compact-vorlon-break').eligible,false);
  // Keep faith changes nothing; break removes the compact once.
  assert.ok(accept(c,p,'compact-vorlon-break'));play(c,p,{reckoning:'keepFaith'});assert.equal(p.account.patrons.compact,'vorlon');
  assert.ok(accept(c,p,'compact-vorlon-break'));play(c,p,{reckoning:'break'});
  assert.equal(p.account.patrons.compact,undefined);assert.equal(p.account.patrons.broken,true);assert.equal(p.account.patrons.brokenFrom,'vorlon');
  assert.equal(offer(c,p,'compact-vorlon-break').eligible,false,'a compact breaks once');
  assert.equal(offer(c,p,'compact-vorlon').eligible,false,'no going back to the broken side');
  assert.ok(offer(c,p,'compact-shadow').eligible,'the other side may sign if eligible');
  move(c,p,'epsilon',{portId:'station'});assert.ok(accept(c,p,'compact-shadow'),c.state.notice);play(c,p,{offer:'sign'});
  assert.equal(p.account.patrons.compact,'shadow');assert.equal(offer(c,p,'compact-shadow-break').eligible,false,'the one break is spent');
});

test('Kosh brokers the Vorlon compact until canon.koshDead; then Neris Quill at Valens Passage, where a Kosh-era holder can still break it',()=>{
  const c=world({year:2260,resolved:[...chapterTwo,'ch2-geometry','ch2-coming-of-shadows','ch2-twilight'],flags:{'canon.vorlonsRevealed':true},pilots:2});
  const [holder,late]=c.pilots;holder.account.pull={order:12,ambition:0};late.account.pull={order:12,ambition:0};
  const open=(p,id)=>offer(c,p,id)?.eligible===true;
  // Before his death: Kosh offers, Neris doesn't.
  assert.ok(open(late,'compact-vorlon'));assert.equal(open(late,'compact-vorlon-quill'),false,'no Neris while Kosh lives');
  assert.ok(accept(c,holder,'compact-vorlon'),c.state.notice);play(c,holder,{offer:'sign'});assert.equal(holder.account.patrons.compact,'vorlon');
  assert.ok(open(holder,'compact-vorlon-break'));assert.equal(open(holder,'compact-vorlon-quill-break'),false);
  // 3.3 opens and Kosh is dead (ch3-shadow-dancing/call sets the flag): the offers move to Neris Quill.
  c.state.flags['canon.koshDead']=true;
  assert.equal(open(late,'compact-vorlon'),false,'a dead Kosh offers nothing');assert.ok(open(late,'compact-vorlon-quill'));
  assert.equal(open(holder,'compact-vorlon-break'),false);assert.ok(open(holder,'compact-vorlon-quill-break'));
  move(c,late,'valens_passage',{portId:'valens_passage-port'});
  const row=offer(c,late,'compact-vorlon-quill');assert.equal(row.resident,'Neris Quill');assert.equal(row.approach,'broker');
  assert.ok(accept(c,late,'compact-vorlon-quill'),c.state.notice);play(c,late,{offer:'sign'});
  assert.equal(late.account.patrons.compact,'vorlon');assert.deepEqual(late.account.missionResult.permits,['vorlon']);
  // The pilot who signed with Kosh breaks it at Neris.
  move(c,holder,'valens_passage',{portId:'valens_passage-port'});assert.equal(offer(c,holder,'compact-vorlon-quill-break').resident,'Neris Quill');
  assert.ok(accept(c,holder,'compact-vorlon-quill-break'),c.state.notice);play(c,holder,{reckoning:'break'});
  assert.equal(holder.account.patrons.compact,undefined);assert.equal(holder.account.patrons.brokenFrom,'vorlon');
  assert.equal(open(holder,'compact-vorlon-quill-break'),false,'a compact breaks once');assert.equal(open(holder,'compact-vorlon-quill'),false,'no going back');
  // A world already in 2261 from before the flag existed counts as after his death.
  const old=world({year:2261,resolved:[...chapterTwo,'ch2-geometry','ch2-coming-of-shadows','ch2-twilight'],flags:{'canon.vorlonsRevealed':true}});const p=old.pilots[0];p.account.pull={order:12,ambition:0};
  assert.equal(offer(old,p,'compact-vorlon')?.eligible===true,false);assert.equal(offer(old,p,'compact-vorlon-quill')?.eligible,true);
});

// Owner 2026-12-05: 2.2 showed "Reward collected" while the star chart and the HUD still pointed at its reward berth.
test('2.2 finished and its reward collected: the tracked result gives no waypoint',async()=>{
  const {missionNavigationObjective}=await import('./mission-navigation.mjs');
  const c=world({resolved:[...chapterTwo,'ch2-geometry']});const p=c.pilots[0];
  assert.ok(accept(c,p,'ch2-coming-of-shadows'),c.state.notice);
  const run=play(c,p,{berths:'list',lane:'posted'});
  assert.equal(run.stage,'success');
  move(c,p,'epsilon',{portId:'station'});
  const done=missionSystemView(c.region,p,missionDefinitions).active;
  assert.equal(done?.objectiveType,'complete','the finished run is still the tracked one');
  assert.equal(done.next,'Reward collected');
  assert.equal(missionNavigationObjective(done),undefined,'a collected reward leaves nowhere to go');
  // While the credits still wait at the berth, it does lead there.
  const waiting={...done,claimSummary:{...done.claimSummary,credits:{...done.claimSummary.credits,paid:false}}};
  assert.equal(missionNavigationObjective(waiting)?.systemId,'wayfarer');
});
