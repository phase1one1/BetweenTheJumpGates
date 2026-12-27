import test from 'node:test';import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {applyCoopPolicy} from '../../content/missions/coop-policy.mjs';
import oldE03 from './fixtures/canon-e03-before.json' with {type:'json'};
import {generateMissionContracts} from './mission-contracts.mjs';
import {createRegion} from './regional.mjs';import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {landmarkPoint} from './mission-routes.mjs';
import {landWard} from './mission-autoplay-support.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';import {rangerQualified} from './white-star.mjs';
const catalog=missionDefinitions.filter(m=>m.kind==='campaign');
const def=id=>missionDefinitions.find(m=>m.id===id);
function fixture(id,year,flags={}){
 const region=createRegion(),contact=def(id).contact,world=region.get(contact.systemId);attachMissionRewardAdapter(region);region.missionOnline=new Set();const pilots=[];
 for(let i=0;i<2;i++){addPilot(world,'pilot-'+i,'Pilot '+i);const p=world.pilots.get('pilot-'+i);p.legalId='seat-'+i;Object.assign(p,{docked:true,portId:contact.portId});region.missionOnline.add(p.legalId);pilots.push(p);}
 const state=initializeMissionSystem(region,catalog);state.year=year;state.resolved=catalog.filter(m=>m.id!==id).map(m=>m.id);state.completed=state.resolved.slice();Object.assign(state.flags,flags);
 assert.ok(missionOrder(region,pilots[0],{action:'accept',missionId:id,offerRevision:state.worldRevision},catalog),state.notice);return {region,pilots,run:()=>region.missionGraph.runs.at(-1)};
}
function move(region,pilot,systemId,port){for(const world of region.values())world.pilots.delete(pilot.id);region.get(systemId).pilots.set(pilot.id,pilot);Object.assign(pilot,{docked:true,portId:port,x:0,y:0,z:0,speed:0});}
function step(c,commit){advanceMissionSystem(c.region,.1,catalog,commit);}
function order(c,pilot,action,choiceId){return missionOrder(c.region,pilot,{action,runId:c.run().id,runRevision:c.run().revision,...(choiceId&&{choiceId})},catalog);}

test('the current catalog reserves all year advancement to ordered campaign operations',()=>{
 const generated=[];for(let y=2258;y<=2262;y++)for(let epoch=0;epoch<12;epoch++)generated.push(...generateMissionContracts('year-invariant',y,epoch));
 const writers=[];for(const m of [...missionDefinitions,...generated]){const effects=Object.values(m.nodes).flatMap(n=>[...(n.enter??[]),...(n.choices??[]).flatMap(c=>c.effects??[]),...(n.branches??[]).flatMap(b=>b.effects??[])]);if(m.resolutionYear!==undefined||effects.some(e=>e.type==='year'))writers.push(m);}
 assert.deepEqual([...new Set(writers.map(m=>m.id))].sort(),['ch1-chrysalis','ch2-twilight','ch3-shadow-dancing','ch5-cheap-seats','ch5-tragedy'].sort());assert.ok(writers.every(m=>m.kind==='campaign'&&m.concurrencyKey==='campaign'));
 for(const id of ['ch1-firing-line','ch1-mind-war','ch1-chrysalis'])assert.equal(def(id).concurrencyKey,'campaign');
 assert.deepEqual(['ch1-firing-line','ch1-mind-war','ch1-chrysalis'].map(id=>def(id).requirements.maxYear),[2258,2258,2258]);assert.ok(def('ch1-mind-war').requirements.resolved.includes('ch1-firing-line'));assert.ok(def('ch1-chrysalis').requirements.resolved.includes('ch1-mind-war'));
 assert.ok(def('ch2-geometry').requirements.resolved.includes('ch1-chrysalis'),'chapter 2 follows Chrysalis');
 assert.deepEqual(['ch2-geometry','ch2-coming-of-shadows','ch2-twilight'].map(id=>def(id).requirements.maxYear),[2259,2259,2259]);
 assert.ok(def('ch2-coming-of-shadows').requirements.resolved.includes('ch2-geometry'));assert.ok(def('ch2-twilight').requirements.resolved.includes('ch2-coming-of-shadows'));
 assert.ok(def('ch3-severed-dreams').requirements.resolved.includes('ch2-twilight'),'chapter 3 follows 2.3');
 assert.ok(def('ch4-apotheosis').requirements.resolved.includes('ch3-shadow-dancing'),'chapter 4 follows 3.3');
});

// P5 chapter 1 (2026-11-27): 1.1, 1.2 and 1.3 replace campaign-berth, campaign-passenger and campaign-orders. Their old tests (the E03
// dated-news pickup and its pinned fixture) went with them; the same rules are covered by the chapter tests below and by the sweeps.
test('1.1 Midnight on the Firing Line: both report choices set the flag and lead to the trader; a lost governor still opens the Blue Sector',()=>{
 for(const [choice,value] of [['truth',true],['company','company']]){
  const c=fixture('ch1-firing-line',2258),p=c.pilots[0];assert.match(c.run().definitionSnapshot.nodes.charter.text,/Mara/);assert.ok(order(c,p,'choose','carry'));move(c.region,p,'new_harbor','harbor');step(c);assert.equal(c.run().node,'report');assert.ok(order(c,p,'choose',choice));assert.equal(c.run().node,'trader');assert.equal(c.region.missionGraph.flags['ch1.report'],value);
  assert.deepEqual(c.run().pullChoices.map(row=>row.side),[choice==='truth'?'order':'ambition']);
  const world=c.region.get('epsilon'),ward=world.traffic.find(s=>c.run().groups.kettle.ids.includes(s.id));
  const [bx,by,bz]=landmarkPoint('epsilon','station',{up:80,along:710});// where the trader's route ends: beside the station, whichever way the gate faces
  for(let i=0;i<50;i++)step(c);
  assert.equal(c.run().groups['lane-jackals'],undefined,'the raiders cannot fight Garibaldi before the escort arrives');
  move(c.region,p,'epsilon',null);Object.assign(p,{docked:false,x:ward.x,y:ward.y+50,z:ward.z});
  step(c);
  assert.equal(c.run().groups['lane-jackals'],undefined,'the pilot has time to form up');
  for(let i=0;i<45;i++)step(c);
  const enemies=world.traffic.filter(s=>[...c.run().groups['lane-jackals'].ids,...c.run().groups.runner.ids].includes(s.id));
  assert.equal(enemies.length,2);
  assert.ok(enemies.some(s=>s.npcTarget===ward.id),'one raider threatens the trader');
  // The raiders wait 4 km down her way. One hunts her; the other never does, and soon runs (early-missions.test.mjs).
  const raider=enemies.find(s=>s.npcTarget===ward.id);Object.assign(p,{x:raider.x+1500,y:raider.y,z:raider.z});Object.assign(ward,{x:p.x+300,y:p.y,z:p.z});
  for(let i=0;i<40;i++)step(c);
  assert.deepEqual(enemies.filter(s=>s.npcTarget===ward.id),[raider],'the other leaves the trader alone');
  Object.assign(p,{x:bx,y:by,z:bz});
  if(choice==='truth'){
   landWard(ward,[bx,by,bz]);step(c);assert.equal(c.run().node,'log','the recorder is available without a raider kill');
   assert.ok(enemies.every(ship=>ship.hull>0&&!ship.destroyed));
  }else{
   c.run().elapsed=c.run().clockStart+420;step(c);assert.equal(c.run().node,'traderLost','the escort can fail without the trader being destroyed');
   assert.ok(ward.hull>0&&!ward.destroyed);
  }
 }
 const lost=fixture('ch1-firing-line',2258),p=lost.pilots[0];assert.ok(order(lost,p,'choose','carry'));delete p.account.missionCargo;step(lost);assert.equal(lost.run().node,'lost');assert.ok(order(lost,p,'choose','tellMara'));assert.equal(lost.run().stage,'failure');
 assert.ok(p.account.consequences.access.epsilon.includes('blue'),'the story continues: Blue Sector access on failure too');
});

test('1.2 Mind War: registration intent, actual arrival, and ferry failure are tracked separately',()=>{
 for(const [choice,registered] of [['register',true],['unregistered',false]])for(const success of [true,false]){
  const c=fixture('ch1-mind-war',2258),p=c.pilots[0];assert.ok(order(c,p,'choose','fly'));assert.equal(c.run().node,'corps');assert.ok(order(c,p,'choose','later'));assert.equal(c.run().node,'depart');
  assert.equal(c.region.missionGraph.flags['ch1.ionaRegistered'],undefined,'nothing is decided before the crossing');assert.equal(c.region.missionGraph.flags['ch1.ionaFate'],undefined);
  const group=c.run().groups['quiet-ash'],ward=c.region.get(group.systemId).traffic.find(s=>group.ids.includes(s.id));
  if(success){
   Object.assign(p,{docked:false,x:ward.x,y:ward.y+50,z:ward.z});
   for(let i=0;i<90;i++)step(c);
   assert.ok(c.run().groups['lane-raiders']);
   assert.ok(!c.run().groups['beacon-raider'],'the first contact gets its own engagement window');
   for(let i=0;i<60;i++)step(c);
   assert.equal(c.run().groups['beacon-raider'].config.attackGroup,'quiet-ash');
   ward.missionGateDone=true;Object.assign(p,{docked:false,x:0,y:80,z:2700});step(c);assert.equal(c.run().node,'crossing');
   move(c.region,p,'wayfarer',null);{const [gx,gy,gz]=landmarkPoint('wayfarer','gate',{along:-1000});Object.assign(p,{docked:false,x:gx,y:gy,z:gz});}step(c);assert.equal(c.run().node,'arrive');
   move(c.region,p,'wayfarer','wayfarer-port');step(c);assert.equal(c.run().node,'ramp');
   assert.ok(order(c,p,'choose',choice));assert.equal(c.run().node,'ashore');
   assert.equal(c.region.missionGraph.flags['ch1.ionaRegistered'],registered);assert.equal(c.run().pullChoices[0].side,registered?'ambition':'order');
   assert.equal(c.region.missionGraph.flags['ch1.ionaFate'],registered?'registered':'free');
   assert.ok(order(c,p,'choose','homeward'));assert.equal(c.run().stage,'success');assert.equal(c.run().rewardCredits,220);
  }else{
   ward.hull=0;ward.destroyed=true;step(c);assert.equal(c.run().node,'ferryLost');
   assert.equal(c.region.missionGraph.flags['ch1.ionaFate'],'ferry-failed');
   assert.ok(order(c,p,'choose','homewardAlone'));assert.equal(c.run().stage,'failure');assert.equal(c.run().rewardCredits,0);
  }
  assert.equal(c.region.missionGraph.flags['ch1.mordenPending'],true);
 }
});

test('1.3 opens with Morden on the next Babylon 5 visit after the ferry outcome',()=>{
 const c=fixture('ch1-chrysalis',2258,{'ch1.mordenPending':true}),p=c.pilots[0];
 step(c);assert.equal(c.run().node,'question');assert.ok(order(c,p,'choose','want'));assert.equal(c.run().node,'wish');
 assert.equal(c.region.missionGraph.flags['ch1.mordenAnswer'],'want');
 assert.ok(order(c,p,'choose','wantShip'));assert.equal(c.run().node,'jammed');assert.equal(c.region.missionGraph.flags['ch1.mordenWant'],'ship');
});

test('1.3 Chrysalis: the record is collected at Wayfarer once, checkpoint failure cannot duplicate it, and a seized record still turns the year',()=>{
 const c=fixture('ch1-chrysalis',2258),p=c.pilots[0];step(c);assert.equal(c.run().node,'jammed');assert.ok(order(c,p,'choose','go'));assert.equal(c.run().node,'fetch');
 for(const other of c.pilots.slice(1))move(c.region,other,'wayfarer','wayfarer-port');move(c.region,p,'wayfarer','wayfarer-port');
 step(c,()=>{throw Error('checkpoint failure');});assert.equal(c.run().node,'fetch');assert.ok(c.pilots.every(q=>q.account.missionCargo===undefined));
 step(c);assert.equal(c.run().node,'rusk');const carrier=c.pilots.find(q=>q.account.missionCargo?.id==='rusk-record');assert.ok(carrier,'everyone joined, so any docked member may take the record; exactly one does');assert.equal(c.pilots.filter(q=>q.account.missionCargo).length,1);assert.equal(Object.keys(c.run().cargo).length,1);step(c);assert.equal(Object.keys(c.run().cargo).length,1);
 assert.ok(order(c,p,'choose','hide'));assert.equal(c.run().node,'io');assert.equal(c.region.missionGraph.flags['ch1.ruskHidden'],true);
 const active=missionSystemView(c.region,p,catalog).active;
 assert.equal(active.music,'tension');assert.equal(active.systemId,'sol');
 const [x,y,z]=c.run().definitionSnapshot.nodes.io.objective.position;
 move(c.region,p,'sol');Object.assign(p,{docked:false,x,y,z});step(c);assert.equal(c.run().node,'crates');
 c.run().node='home';// the hour at Io is flown in chrysalis-finale.test.mjs
 move(c.region,p,'epsilon');
 delete carrier.account.missionCargo;step(c);assert.equal(c.run().node,'seized');assert.equal(c.region.missionGraph.year,2258);assert.ok(order(c,p,'choose','reportSeizure'));assert.equal(c.run().stage,'failure');assert.equal(c.region.missionGraph.year,2259);
});

// (E09, the remembered hearing context of campaign-witness, went with that mission: Rusk's testimony is now side-endgame, covered in chapter4.test.mjs.)
test('Delenn outcome grants qualification only to an ethical worker, never an audience-only recipient',()=>{
 // 5.6 The Fall of Centauri Prime now holds the Objects at Rest coda (that mission is retired): only taking Delenn's sealed commission qualifies.
 for(const [choice,eligible] of [['who',true],['want',false]]){
  const c=fixture('ch5-fall',2262),worker=c.pilots[0],audience=c.pilots[1],run=c.run();assert.ok(order({...c,run:()=>run},audience,'leave'));// everyone auto-joins now; the audience-only recipient steps out first
 run.node='forward';run.history.push({node:'forward',at:0});
  assert.match(run.definitionSnapshot.nodes.forward.text,/Minbari wax/);assert.ok(order(c,worker,'choose',choice));
  for(let i=0;i<12&&c.run().stage==='active';i++){const next=missionSystemView(c.region,worker,catalog).active.actions.find(a=>a.action==='choose'&&a.enabled);assert.ok(next,'a choice is open at '+c.run().node);assert.ok(order(c,worker,'choose',next.choiceId));}
  assert.equal(c.run().stage,'success');assert.equal(rangerQualified(worker.account),eligible);assert.equal(rangerQualified(audience.account),false);
  assert.ok(audience.account.sharedMissionReceipts?.some(r=>r.runId===run.id));assert.equal(audience.account.missionReceipts?.some(r=>r.runId===run.id)??false,false);
 }
});
