// P5 chapter 2 and the compact scenes, through the real entry points and the real content (missionSystemView offers and leads,
// missionOrder, advanceMissionSystem, shared-reward settlement): Elric's gift (haven permit or a reactor outfit), the earned tug in 2.2,
// and the compact flow (broker gate by pull, one compact at a time, Not yet keeps the offer, sign, break once, co-op).
import stored from './fixtures/geometry-stored-definition.json' with {type:'json'};// 2.1 as runs begun before 2026-12-24 have it
import shadowsStored from './fixtures/coming-of-shadows-stored-definition.json' with {type:'json'};// 2.2 as runs begun before 2026-12-25 have it
import mageSave from './fixtures/saves/mages-old-mages-bait.json' with {type:'json'};// 2.1 in the middle of the bait of v25
import boxSave from './fixtures/saves/mages-old-mages-coat.json' with {type:'json'};// 2.1 of v25 at the ramp, where Londo and the box were one card
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {crippleShip} from './mission-cripple.mjs';
import {behindPoint} from '../../content/missions/geometry.mjs';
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
    if(run.definitionId==='ch2-geometry'&&['bait','sight'].includes(run.node))holdGeometry(c,pilot,run);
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
    assert.equal(/You helped me find my friend Sera/.test(voices(manifest)),hello);
    const next=story.lockHome.branches.find(b=>matches(b.when))?.next??story.lockHome.onSuccess;
    assert.equal(next,who);
    const scene=story[next].text+' '+voices(story[next]);
    if(greeting)assert.match(scene,greeting);
    else assert.doesNotMatch(scene,/Sera|got me out once|Hello, Captain/);
  }
  for(const outcome of ['rescued','scanned','lawful']){
    const c=world({resolved:chapterTwo}),p=c.pilots[0];
    move(c,p,'copper_exchange',{portId:'copper_exchange-port'});
    assert.ok(accept(c,p,'side-missing'),c.state.notice);
    const run=play(c,p,{missing:'fixer',sera:outcome==='lawful'?'lawful':'fled'},{stopAt:'ferry'});
    if(outcome==='lawful'){check(c.state,true,'cadet',/Hello, Captain/);continue;}
    assert.match(run.definitionSnapshot.nodes.ferry.alert,/scan/);
    move(c,p,'farpoint_relay',{position:[0,9000,0]});advanceMissionSystem(c.region,.25,missionDefinitions);// the step begins as the pilot flies into Procyon
    if(outcome==='scanned'){
      for(let t=0;t<60&&run.node==='ferry';t+=.25){
        const [cutter]=findMissionEntities(c.region,run,'corps-cutter');if(cutter)Object.assign(p,{x:cutter.x+150,y:cutter.y,z:cutter.z});
        advanceMissionSystem(c.region,.25,missionDefinitions);
      }
      assert.equal(run.node,'ferryLost');
    }
    play(c,p);
    if(outcome==='rescued')check(c.state,true,'runaway',/Behind her is Sera/);
    else{assert.equal(run.stage,'failure');check(c.state,false,'cadet');}
  }
  // Older definitions wrote fled at the fork, before the crossing could fail.
  check({resolved:['side-missing'],completed:[],flags:{'side.missing':'fixer','side.sera':'fled'}},false,'cadet');
});

test('A body is not a banner: the captain is warned not to fire on the warship, and firing on it loses the body',()=>{
  const c=world({resolved:chapterTwo}),p=c.pilots[0];
  assert.ok(accept(c,p,'side-body'),c.state.notice);
  const run=play(c,p,{custody:'rite'},{stopAt:'tender'});
  assert.match(run.definitionSnapshot.nodes.tender.alert,/Do not fire/);
  advanceMissionSystem(c.region,.05,missionDefinitions);
  findMissionEntities(c.region,run,'neroon')[0].shield-=50;
  advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(run.node,'tenderLost');
});

// The two timed steps of 2.1, on the mission clock and with the real gate movement but no shooting: the pilot stays in sight of the
// hunters until the count is done, and later watches the last ships go.
function holdGeometry(c,p,run){
  const node=run.node;
  for(let t=0;t<400&&run.node===node;t+=.25){
    const hunters=node==='bait'?findMissionEntities(c.region,run,'trackers').filter(ship=>!ship.destroyed&&ship.hull>0):[],[hunter]=hunters;
    for(const ship of hunters)[ship.x,ship.y,ship.z]=behindPoint;// led behind the planet
    if(hunter)Object.assign(p,{x:hunter.x+600,y:hunter.y,z:hunter.z,speed:200});
    advanceMissionSystem(c.region,.25,missionDefinitions);
  }
}

test('2.1 five ships in all: three go during the bait, the last two one after the other, Elric’s last',()=>{
  const c=world({resolved:chapterTwo}),p=c.pilots[0];
  assert.ok(accept(c,p,'ch2-geometry'));
  const run=play(c,p,{},{stopAt:'sight'}),last=findMissionEntities(c.region,run,'last-mages');
  assert.deepEqual(last.map(ship=>ship.name),['Mage ship','Elric’s ship']);
  assert.equal(run.counters.mages.value,3);assert.ok(last.every(ship=>!ship.missionDeparted));
  const gone=new Map();let t=0;
  for(;t<200&&run.node==='sight';t+=.25){advanceMissionSystem(c.region,.25,missionDefinitions);for(const ship of last)if((ship.missionExit||ship.missionDeparted)&&!gone.has(ship.id))gone.set(ship.id,t);}
  assert.equal(run.node,'coat');assert.equal(run.counters.mages.value,5);
  assert.equal(gone.size,2);assert.ok(last.every(ship=>ship.missionExit?.kind==='gate'));
  assert.ok(gone.get(last[1].id)>=gone.get(last[0].id)+8,'one after the other, with Elric’s ship last');
  assert.ok(t>=20&&t<=40,'a quiet moment, not a wait: '+t+' s');
});

// The chase lost after a bait that worked: an ending of its own, half the fee, and a retry that starts with whole ships.
function burnTheLastTwo(c,run){
  for(const ship of findMissionEntities(c.region,run,'last-mages'))if(!ship.invulnerable)Object.assign(ship,{shield:0,armor:0,hull:ship.maxHull*.16});
  for(let t=0;t<2&&run.node==='chase';t+=.25)advanceMissionSystem(c.region,.25,missionDefinitions);
}
test('2.1 losing only the chase pays half and is not the failure of the bait',()=>{
  const c=world({resolved:chapterTwo}),p=c.pilots[0];
  assert.ok(accept(c,p,'ch2-geometry'));
  const run=play(c,p,{},{stopAt:'chase'});burnTheLastTwo(c,run);
  assert.equal(run.node,'late');
  assert.ok(choose(c,p,'answer'),c.state.notice);advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(run.stage,'failure');assert.equal(p.account.missionResult.credits,160);
  assert.ok(!p.account.patrons?.haven);
  // A failed bait pays nothing.
  const d=world({resolved:chapterTwo}),q=d.pilots[0];assert.ok(accept(d,q,'ch2-geometry'));
  const early=play(d,q,{},{stopAt:'bait'});
  for(const ship of findMissionEntities(d.region,early,'last-mages'))if(!ship.invulnerable)Object.assign(ship,{shield:0,armor:0,hull:ship.maxHull*.16});
  for(let t=0;t<2&&early.node==='bait';t+=.25)advanceMissionSystem(d.region,.25,missionDefinitions);
  assert.equal(early.node,'lost');assert.ok(choose(d,q,'pity'),d.state.notice);advanceMissionSystem(d.region,.05,missionDefinitions);
  assert.equal(early.stage,'failure');assert.equal(q.account.missionResult.credits,0);
});

test('2.1 the chase can be tried again: whole mage ships, the waiting pair back, the hunters sent at them once more',()=>{
  const c=world({resolved:chapterTwo}),p=c.pilots[0];
  assert.ok(accept(c,p,'ch2-geometry'));
  const run=play(c,p,{},{stopAt:'chase'});burnTheLastTwo(c,run);
  assert.equal(run.node,'late');assert.equal(c.state.flags['ch2.lastMages'],'hurt');
  assert.ok(missionOrder(c.region,p,{action:'retryStep',runId:run.id,runRevision:run.revision},missionDefinitions),c.state.notice);
  for(let t=0;t<3;t+=.25)advanceMissionSystem(c.region,.25,missionDefinitions);
  assert.equal(run.node,'chase','the step does not fail again at once');
  assert.ok(findMissionEntities(c.region,run,'last-mages').every(ship=>ship.hull===ship.maxHull));
  assert.equal(findMissionEntities(c.region,run,'late-trackers').filter(ship=>!ship.destroyed).length,2);
  assert.ok(findMissionEntities(c.region,run,'trackers').filter(ship=>!ship.destroyed).every(ship=>ship.missionAttackGroup==='last-mages'));
  assert.notEqual(c.state.flags['ch2.lastMages'],'hurt');
});

test('2.1 the pay says how the mages fared',()=>{
  const paid=hurt=>{const c=world({resolved:chapterTwo}),p=c.pilots[0];assert.ok(accept(c,p,'ch2-geometry'));
    play(c,p,{},{stopAt:'sight'});if(hurt)c.state.flags['ch2.lastMages']='hurt';
    const run=play(c,p,{navlog:'burn'});assert.equal(run.stage,'success');return p.account.missionResult.credits;};
  assert.ok(paid(false)>paid(true));
});

test('2.1 a run saved before the mages’ decoy finishes on its own definition',()=>{
  const c=world({resolved:chapterTwo}),p=c.pilots[0];
  assert.ok(accept(c,p,'ch2-geometry'));
  const run=c.state.runs.at(-1);
  // The save holds the old definition; the host now runs the new catalog.
  Object.assign(run,{definitionSnapshot:structuredClone(stored),definitionVersion:stored.version,node:'request'});
  assert.ok(choose(c,p,'accept'),c.state.notice);assert.equal(run.node,'edda');
  move(c,p,'new_harbor',{portId:'harbor'});advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.ok(choose(c,p,'takeLetter'),c.state.notice);assert.equal(run.node,'convoy');
  const ship=group=>findMissionEntities(c.region,run,group)[0],transport=ship('mages'),scout=ship('scout');
  move(c,p,'epsilon',{position:[transport.x,transport.y,transport.z]});advanceMissionSystem(c.region,.05,missionDefinitions);
  Object.assign(scout,{disabled:true,hull:Math.max(1,scout.maxHull*.1),shield:0});
  for(let t=0;t<420&&run.node==='convoy';t+=.25)advanceMissionSystem(c.region,.25,missionDefinitions);
  assert.equal(run.node,'navlog');
  move(c,p,'epsilon',{portId:'station'});assert.ok(choose(c,p,'keep'),c.state.notice);
  assert.equal(run.stage,'success');assert.equal(c.state.flags['ch2.navLog'],'kept');
});

test('2.1 a run saved in the middle of the hundred-mage bait finishes on its own count',()=>{
  const old=mageSave.missionGraph.runs.at(-1);
  assert.ok(old.definitionSnapshot.version<missionDefinitions.find(item=>item.id==='ch2-geometry').version);assert.equal(old.counters.mages.total,100);assert.equal(old.node,'bait');assert.ok(old.counters.mages.value>4&&old.counters.mages.value<84);
  const c=world({resolved:chapterTwo}),p=c.pilots[0];
  assert.ok(accept(c,p,'ch2-geometry'));
  // A fresh run of the old definition, set on to the count the save had reached.
  const run=c.state.runs.at(-1),traffic=c.region.get('epsilon').traffic;
  traffic.splice(0,traffic.length,...traffic.filter(ship=>!ship.missionRun));
  Object.assign(run,{definitionSnapshot:structuredClone(old.definitionSnapshot),definitionVersion:old.definitionVersion,groups:{},receipts:[],node:'request'});
  assert.ok(choose(c,p,'accept'),c.state.notice);
  play(c,p,{},{stopAt:'bait'});advanceMissionSystem(c.region,.05,missionDefinitions);
  Object.assign(run.counters.mages,{value:old.counters.mages.value});
  play(c,p,{},{stopAt:'chase'});assert.equal(run.node,'chase');assert.ok(run.counters.mages.value>=84);
  play(c,p,{},{stopAt:'sight'});play(c,p,{},{stopAt:'coat'});
  assert.equal(run.node,'coat');assert.equal(Math.round(run.counters.mages.value),100);
  play(c,p,{navlog:'burn'});assert.equal(run.stage,'success');
});

test('2.1 a run saved on the old card with Londo and the box goes on to Morden and ends',()=>{
  const old=boxSave.missionGraph.runs.at(-1);
  assert.ok(old.definitionSnapshot.version<missionDefinitions.find(item=>item.id==='ch2-geometry').version);assert.equal(old.counters.mages.total,100);assert.equal(old.node,'coat');assert.equal(old.definitionSnapshot.nodes.box,undefined);
  const c=world({resolved:chapterTwo}),p=c.pilots[0];
  assert.ok(accept(c,p,'ch2-geometry'));
  const run=c.state.runs.at(-1);
  Object.assign(run,{definitionSnapshot:structuredClone(old.definitionSnapshot),definitionVersion:old.definitionVersion,node:'coat',nodesVisited:[...old.nodesVisited??[]]});
  assert.ok(choose(c,p,'listen'),c.state.notice);assert.equal(run.node,'navlog');
  assert.ok(choose(c,p,'burn'),c.state.notice);assert.equal(run.stage,'success');
});

test('2.1 Elric’s box: erasing the road grants the haven token and no outfit; keeping it grants a reactor outfit and no token',()=>{
  const answer=world({resolved:chapterTwo});const a=answer.pilots[0];
  assert.ok(offer(answer,a,'ch2-geometry').eligible,'Elric offers 2.1 in 2259');
  assert.ok(accept(answer,a,'ch2-geometry'),answer.state.notice);
  const run=play(answer,a,{navlog:'burn'});
  assert.equal(run.stage,'success');assert.equal(a.account.patrons?.haven,true);
  assert.deepEqual(a.account.missionResult.permits,['haven'],'the reward screen shows the haven permit');assert.deepEqual(a.account.missionResult.items,[]);
  const tool=world({resolved:chapterTwo});const t=tool.pilots[0];assert.ok(accept(tool,t,'ch2-geometry'));
  const second=play(tool,t,{navlog:'keep'});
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
      // The second wave comes from beyond the buoy, about 20 s in; the pilot keeps beside her.
      for(let tick=0;tick<240&&!group('lane-raiders').some(foe=>foe.id===tug.npcTarget);tick++){move(c,p,'narn',{position:[relief.x+300,relief.y,relief.z]});advanceMissionSystem(c.region,.25,missionDefinitions);}
      assert.ok(group('lane-raiders').some(foe=>foe.id===tug.npcTarget),'the tug also defends against the second wave');
    }
  }
});

test('2.2 who boarded decides the escort: the list brings a patrol pilot, Varo’s bond pays one pair of raiders to leave',()=>{
  for(const berths of ['list','varo']){
    const c=world({resolved:[...chapterTwo,'ch2-geometry']}),p=c.pilots[0];
    assert.ok(accept(c,p,'ch2-coming-of-shadows'),c.state.notice);const run=c.state.runs.at(-1);
    for(let i=0;i<40&&run.node!=='escort';i++){const node=run.definitionSnapshot.nodes[run.node];if(node.objective.type==='choice')choose(c,p,node.choices.find(row=>row.id===berths)?.id??node.choices[0].id);else{achieve(c,p,run,node.objective);advanceMissionSystem(c.region,.05,missionDefinitions);}}
    assert.equal(run.node,'escort');
    const group=name=>findMissionEntities(c.region,run,name),pair=group('raiders'),friend=group('patrol-friend');
    assert.equal(friend.length,berths==='list'?1:0,'the patrol pilot flies only with his sister aboard');
    if(friend.length)assert.equal(friend[0].missionDefendGroup,'relief');
    move(c,p,'narn',{position:[pair[0].x+1500,pair[0].y,pair[0].z]});
    for(let i=0;i<40;i++)advanceMissionSystem(c.region,.05,missionDefinitions);
    const said=(run.hailEvents??[]).map(row=>row.text).join('\n');
    if(berths==='varo'){
      assert.ok(pair.every(ship=>!ship.missionHostile),'the paid pair stops fighting');
      assert.match(said,/I have settled with two of those gentlemen/);assert.match(said,/He will not be flying with you, Captain/);assert.doesNotMatch(said,/One is coming for you/);
    }else{
      assert.ok(pair.every(ship=>ship.missionHostile),'nobody pays them on the list road');
      assert.match(said,/My sister was next on the list/);assert.match(said,/One is coming for you/);
    }
    assert.ok(group('deserter')[0].missionHostile,'the deserter is not for sale');
    // Each road pays for what it gained: one more raider at the gate, for its own reason.
    const [relief]=group('relief');
    for(let i=0;i<240&&!group('gap-raider').length&&!group('ransom-raider').length;i++){move(c,p,'narn',{position:[relief.x+300,relief.y,relief.z]});advanceMissionSystem(c.region,.25,missionDefinitions);}
    assert.deepEqual([group('gap-raider').length,group('ransom-raider').length],berths==='list'?[1,0]:[0,1]);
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
    // A lost fight cripples her at the hull floor; the series' ship always gets away.
    if(!saved)crippleShip(cruiser,cruiser.scriptedHullFloor);
    if(saved==='expired')run.elapsed=run.definitionSnapshot.nodes.sanctuaryBattle.timeout;
    for(let i=0;i<5000&&run.node==='sanctuaryBattle';i++){
      // The station kill is staged. The escort and return paths fly normally.
      for(const ship of ships('centauri-warship'))if(ship.missionHostile)ship.destroyed=true;
      tick();
    }
    assert.equal(run.node,saved==='expired'?'cruiserStranded':saved?'cruiserEscaped':'cruiserLost');
    if(saved===true)assert.equal(cruiser.missionExit?.kind,'gate');
    assert.ok(!cruiser.destroyed&&cruiser.hull>0||saved===true);
    assert.equal(!!cruiser.disabled,!saved);
    for(let i=0;i<1800&&wing.some(ship=>!ship.missionExit);i++)tick();
    for(const ship of wing)assert.deepEqual(ship.missionExit,{kind:'dock',target:'station'});
  }
});

const wreckOf=(c,run)=>findMissionEntities(c.region,run,'wrecks')[0];
const wait=(c,seconds)=>{for(let t=0;t<seconds;t+=.25)advanceMissionSystem(c.region,.25,missionDefinitions);};
test('2.2 the way home is chosen by flying: scan the burned freighter or go past her, and both end at Babylon 5',()=>{
  for(const lane of ['posted','warLane']){
    const c=world({resolved:[...chapterTwo,'ch2-geometry']});const p=c.pilots[0];
    assert.ok(accept(c,p,'ch2-coming-of-shadows'),c.state.notice);
    const run=play(c,p,{berths:'list'},{stopAt:'reception'}),wreck=wreckOf(c,run),credits=p.account.credits,said=()=>(run.hailEvents??[]).map(row=>row.text).join('\n');
    move(c,p,'narn',{position:[wreck.x,wreck.y,wreck.z+1200]});wait(c,10);
    assert.match(said(),/Scan it and we pay 150 credits/,'a hail says why she is worth a look');
    const goal=()=>missionSystemView(c.region,p,missionDefinitions).active.objectives.find(row=>row.id.includes(':optional:'));
    assert.equal(goal().targetId,wreck.id,'she is marked');assert.equal(goal().status,'active');
    if(lane==='warLane'){
      move(c,p,'narn',{position:[wreck.x,wreck.y,wreck.z+150]});wait(c,10);
      assert.equal(run.optionalProgress.status,'complete');assert.match(said(),/The Centauri have no gun that can do that/,'the log is read out while the pilot is still there');
    }else assert.doesNotMatch(said(),/no gun/);
    play(c,p);
    assert.equal(run.stage,'success');assert.equal(c.state.flags['ch2.lane'],lane);assert.equal(c.state.flags['ch2.reliefSurvived'],true);
    assert.equal(p.account.credits-credits,lane==='warLane'?570:420);
    assert.equal(p.account.missionStanding.centauri??0,lane==='warLane'?-3:0);assert.equal((p.account.missionStanding.earth??0)>0,lane==='posted');
    assert.equal(run.definitionSnapshot.nodes.thanks.objective.systemId,'epsilon','the result scene names its co-op result system');
    assert.match(run.definitionSnapshot.nodes.thanks.text,/families|family/,'the scene shows the people who came');
    assert.deepEqual(run.rewardV2.frozen.claims[p.legalId].finish,{kind:'dock',systemId:'epsilon',portId:'station',fallback:{systemId:'epsilon',portId:'surface'}});
    assert.equal(p.docked,true);assert.equal(p.portId,'station');
  }
});

test('2.2 closing on the burned freighter brings the scavengers (a spawned-disabled ship anchors a proximity trigger)',()=>{
  const c=world({resolved:[...chapterTwo,'ch2-geometry']});const p=c.pilots[0];
  assert.ok(accept(c,p,'ch2-coming-of-shadows'),c.state.notice);
  const run=play(c,p,{berths:'list'},{stopAt:'reception'}),wreck=wreckOf(c,run);assert.ok(wreck?.disabled,'she spawns disabled');
  move(c,p,'narn',{position:[wreck.x,wreck.y,wreck.z+2000]});wait(c,1);
  assert.equal(findMissionEntities(c.region,run,'scavengers').length,0,'nothing comes while the pilot is 2 km out');
  move(c,p,'narn',{position:[wreck.x,wreck.y,wreck.z+600]});wait(c,1);
  const scavengers=findMissionEntities(c.region,run,'scavengers');
  assert.equal(scavengers.length,2,'they come once the pilot closes on her');assert.ok(scavengers.every(ship=>ship.missionHostile&&!ship.disabled));
});

test('2.2 a run saved at the old question about two roads home finishes on its own definition',()=>{
  for(const lane of ['posted','warLane']){
    const c=world({resolved:[...chapterTwo,'ch2-geometry']}),p=c.pilots[0];
    assert.ok(accept(c,p,'ch2-coming-of-shadows'),c.state.notice);const run=c.state.runs.at(-1);
    assert.ok(shadowsStored.version<run.definitionVersion);
    Object.assign(run,{definitionSnapshot:structuredClone(shadowsStored),definitionVersion:shadowsStored.version});
    play(c,p,{berths:'list',lane});
    assert.equal(run.stage,'success');assert.equal(c.state.flags['ch2.lane'],lane);assert.ok(run.history.some(row=>row.node==='lane'));
  }
});
test('2.2 co-op claim waits for the Babylon 5 berth; an outside-system bystander gets no cash',()=>{
  const c=world({resolved:[...chapterTwo,'ch2-geometry'],pilots:3});const [pilot,wing,bystander]=c.pilots;
  assert.ok(accept(c,pilot,'ch2-coming-of-shadows'),c.state.notice);const run=c.state.runs.at(-1);
  assert.ok(missionOrder(c.region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions),c.state.notice);
  move(c,bystander,'wayfarer',{position:[0,0,0]});
  const settled=play(c,pilot,{berths:'list'},{collect:false,beforeChoice:node=>{if(node==='thanks'){move(c,wing,'epsilon',{position:[0,0,0]});}}});
  const wingClaim=settled.rewardV2.frozen.claims[wing.legalId],bystanderClaim=settled.rewardV2.frozen.claims[bystander.legalId];
  assert.notEqual(wingClaim.absent,true);assert.notEqual(wingClaim.cashPaid,true);const before=wing.account.credits;
  assert.equal(collectSharedRewards(c.region,settled,wing),false,'being in Babylon 5 without docking does not pay early');assert.equal(wing.account.credits,before);
  const pending=missionSystemView(c.region,wing,missionDefinitions).active;
  assert.equal(pending.siteId,'station');assert.equal(pending.systemId,'epsilon');
  assert.match(pending.next,/Land at Babylon 5/);
  move(c,wing,'epsilon',{portId:'station'});
  assert.equal(collectSharedRewards(c.region,settled,wing),true,'the berth collects the claim');
  assert.equal(wing.account.credits-before,420);
  assert.equal(collectSharedRewards(c.region,settled,wing),false,'a second collection attempt does not pay again');
  assert.equal(wing.account.credits-before,420);
  assert.equal(wing.account.sharedMissionReceipts.filter(entry=>entry.runId===settled.id).length,1);
  assert.match(bystanderClaim.absent,/^You weren't in Epsilon/);assert.equal(bystanderClaim.credits,0);assert.equal(bystanderClaim.cashPaid,true,'the outside-system bystander settles as absent');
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
  const run=play(c,p,{berths:'list'});
  assert.equal(run.stage,'success');
  move(c,p,'epsilon',{portId:'station'});
  const done=missionSystemView(c.region,p,missionDefinitions).active;
  assert.equal(done?.objectiveType,'complete','the finished run is still the tracked one');
  assert.equal(done.next,'Reward collected');
  assert.equal(missionNavigationObjective(done),undefined,'a collected reward leaves nowhere to go');
  // While the credits still wait at the berth, it does lead there.
  const waiting={...done,claimSummary:{...done.claimSummary,credits:{...done.claimSummary.credits,paid:false}}};
  assert.equal(missionNavigationObjective(waiting)?.systemId,'epsilon');
});
