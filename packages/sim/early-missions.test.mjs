// The steps of the early missions that ask something other than "guard this ship": a raider to chase or leave, a stranger who crosses the lane, a scan
// to slip past, two talks held under guns, and a deal that shows what it bought. Real definitions, real start effects, the real tick.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {chapterShips} from './mission-combat-flight.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {missionOrder,missionSystemView} from './mission-system.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {newRegion,order,place,prepare,landWard} from './mission-autoplay-support.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {accountConsequences} from './consequences.mjs';
import {createBot} from './combat-bot.mjs';
import {applyHit} from './combat-strike.mjs';
import {resolvePrizeDamage} from './boarding.mjs';
import {fleetWeapons} from './faction-fleet.mjs';

const away=[0,9000,0];
// The mission from `start`, with the pilot in `systemId`. `fly(seconds,at)` holds the pilot at a place (a point, or a function) and ticks.
function open(id,start,{flags={},systemId,at=away,seed=1,setup}={}){
  const real=missionDefinitions.find(def=>def.id===id),def={...structuredClone(real),requirements:{},start};delete def.policyVersion;
  const region=newRegion(),home=region.get(def.contact.systemId),run=()=>region.missionGraph.runs.at(-1);
  seedSimRandom(region,seed*7919+29);region.measureFocus=true;
  addFittedPilot(home,'ace','Ace',chapterShips[real.chapter??2][0]);const pilot=home.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1000;
  prepare(region,real,pilot);Object.assign(region.missionGraph.flags,flags);setup?.(region,pilot);
  place(region,pilot,def.contact.systemId,{portId:def.contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:region.missionGraph.worldRevision},[def]),region.missionGraph.notice);
  const driver=createFlightDriver(region,[def],[pilot]),heard=new Map();
  const listen=()=>{for(const hail of run().hailEvents??[])if(!heard.has(hail.id))heard.set(hail.id,{speaker:hail.speaker,text:hail.text,at:driver.seconds});};
  if(systemId)place(region,pilot,systemId,{position:at});
  const game={region,pilot,run,driver,def,heard,ships:group=>findMissionEntities(region,run(),group),
    fly(seconds,at,{until}={}){
      for(const end=driver.seconds+seconds;driver.seconds<end&&run().stage==='active'&&!until?.();){
        const point=typeof at==='function'?at():at;
        if(point)Object.assign(pilot,{docked:false,portId:null,x:point[0],y:point[1],z:point[2],vx:0,vy:0,vz:0,speed:0});
        driver.step([[pilot,{}]]);listen();
        if(pilot.hull<=0)Object.assign(pilot,{hull:pilot.maxHull,docked:false,portId:null});
      }
    },
    go(systemId,where){place(region,pilot,systemId,where);},
    choose(choiceId){assert.ok(order(region,pilot,{action:'choose',choiceId},run()),region.missionGraph.notice);listen();},
    said:part=>[...heard.values()].find(line=>line.text.includes(part)),
    voices:()=>JSON.stringify(missionSystemView(region,pilot,[def],{run:run(),raw:true}).active?.voices??[]),
    hit(group,damage=100000){for(const ship of game.ships(group))applyHit(ship,{...fleetWeapons.sharlinNeutron,damage},0,null,{world:region.get(run().groups[group].systemId),attackerId:pilot.id});},
    disable(group){for(const ship of game.ships(group)){const hull=ship.hull;game.hit(group);resolvePrizeDamage(region.get(run().groups[group].systemId),ship,hull);}}};
  return game;
}
const near=(ship,dx=300)=>[ship.x+dx,ship.y+40,ship.z];
const between=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('1.1: the second raider turns and runs, away from the freighter, and is gone if nobody follows',()=>{
  const game=open('ch1-firing-line','trader',{systemId:'epsilon'}),kettle=()=>game.ships('kettle')[0],runner=()=>game.ships('runner')[0];
  game.fly(6,()=>near(kettle()));
  assert.equal(game.ships('lane-jackals').length,1,'one raider stays on the freighter');
  game.fly(20,()=>near(kettle()),{until:()=>game.said('One of ’em’s running')});
  assert.ok(game.said('One of ’em’s running'),'Garibaldi calls it');
  const start=between(runner(),kettle());
  assert.ok(start>400,'they are not on top of each other when he turns: '+Math.round(start));
  const goal=()=>missionSystemView(game.region,game.pilot,[game.def],{run:game.run(),raw:true}).active.objectives.find(row=>row.id.includes(':optional:'));
  assert.equal(goal().text,'Optional: stop the second raider in one piece');assert.equal(goal().credits,game.def.rewards.bonuses[0].credits,'the card says what it pays');
  assert.equal(goal().targetId,runner().id);assert.equal(runner().missionAction,'Disable','his marker says what to do with him');
  game.fly(20,()=>near(kettle()));
  const apart=between(runner(),kettle());
  assert.ok(apart>2500,'following him means leaving her: '+Math.round(apart)+' m after 20 s');
  assert.ok(Math.hypot(runner().vx??0,runner().vy??0,runner().vz??0)<250,'slower than a starter ship');
  game.fly(60,()=>near(kettle()),{until:()=>game.said('He’s gone')});
  assert.ok(game.said('He’s gone. Forget him'));assert.equal(game.run().node,'trader','the escort goes on');
  assert.equal(game.run().optionalProgress.status,'failed');
});

test('1.1: a hard hit stops the runner without killing him, pays 80 cr at the end and changes what Garibaldi says',()=>{
  const game=open('ch1-firing-line','trader',{systemId:'epsilon'}),kettle=()=>game.ships('kettle')[0];
  assert.ok(!missionSystemView(game.region,game.pilot,[game.def],{run:game.run(),raw:true}).active.objectives.some(row=>row.text.startsWith('Optional')),'not shown before he comes');
  game.fly(25,()=>near(kettle()),{until:()=>game.said('One of ’em’s running')});
  game.disable('runner');game.hit('lane-jackals');game.fly(1,()=>near(kettle()));
  assert.ok(game.ships('runner')[0].disabled&&!game.ships('runner')[0].destroyed,'he is drifting, in one piece');
  assert.ok(game.said('He’s drifting?'));assert.ok(!game.said('He’s gone'));
  landWard(kettle(),game.def.nodes.trader.objective.destination);game.fly(3,()=>near(kettle()));
  assert.equal(game.run().node,'log');
  assert.match(game.voices(),/Narn guns, Narn mounts/);
  game.go('epsilon',{portId:'station'});game.choose('garibaldi');
  assert.deepEqual(game.run().bonuses.map(row=>row.text),['The raider that ran was stopped in one piece.']);
});

test('1.1: without the chase there is no bonus and no line about it',()=>{
  const game=open('ch1-firing-line','trader',{systemId:'epsilon'}),kettle=()=>game.ships('kettle')[0];
  game.fly(8,()=>near(kettle()));game.hit('lane-jackals');
  landWard(kettle(),game.def.nodes.trader.objective.destination);game.fly(3,()=>near(kettle()));
  assert.equal(game.run().node,'log');assert.doesNotMatch(game.voices(),/Narn mounts/);
  game.go('epsilon',{portId:'station'});game.choose('londo');
  assert.deepEqual(game.run().bonuses,[]);
});

for(const early of [false,true])test('1.2: a stranger crosses the lane and '+(early?'says goodbye when the second raider is already down':'the second raider goes dark'),()=>{
  const game=open('ch1-mind-war','depart',{systemId:'new_harbor'}),ferry=()=>game.ships('quiet-ash')[0];
  game.fly(30,()=>near(ferry()),{until:()=>game.ships('beacon-raider').length});
  assert.ok(game.ships('beacon-raider').length);
  if(early)game.hit('beacon-raider');
  game.fly(25,()=>near(ferry()),{until:()=>game.ships('stranger').length});
  const [stranger]=game.ships('stranger');assert.ok(stranger?.invulnerable&&!stranger.missionHostile);
  assert.ok(game.said('third ship out of Babylon 5'));
  game.fly(6,()=>near(ferry()));
  if(early){assert.ok(game.said('saying goodbye to someone'));assert.ok(!game.said('He wasn’t angry'));}
  else{assert.ok(game.said('He wasn’t angry'));assert.ok(!game.said('saying goodbye'));assert.ok(game.ships('beacon-raider')[0].crippled);}
  assert.equal(game.run().node,'depart');assert.ok(!ferry().disabled);
  assert.ok(!game.ships('lane-raiders')[0].crippled,'the first raider is still the pilot’s to stop');
  const closest={gap:Infinity};
  game.fly(35,()=>near(ferry()),{until:()=>{const ship=game.ships('stranger')[0];if(ship)closest.gap=Math.min(closest.gap,between(ship,ferry()));return !ship||ship.missionDeparted;}});
  assert.ok(!game.ships('stranger')[0]||game.ships('stranger')[0].missionDeparted,'and is gone');
});

test('2.2: Ves’Tara’s thanks and Ta’Ren’s request reach the screen in flight',()=>{
  const game=open('ch2-coming-of-shadows','escort',{systemId:'narn',flags:{'ch2.berths':'list'},setup:region=>region.missionGraph.completed.push('side-elder')}),ward=()=>game.ships('relief')[0];
  game.fly(14,()=>near(ward()));
  assert.ok(game.said('You helped my uncle')?.at>=11,'as a hail, after the boarding lines');
  const deserter=()=>game.ships('deserter')[0];game.fly(1,()=>near(deserter()));
  assert.ok(game.said('bring him down alive'));
});
for(const [end,part] of [['disabled','embrace him or strike him'],['destroyed','I would tell it again']])test('2.2: the deserter '+end+' is remembered on the dock',()=>{
  const game=open('ch2-coming-of-shadows','escort',{systemId:'narn',flags:{'ch2.berths':'list'}}),ward=()=>game.ships('relief')[0];
  game.fly(2,()=>near(ward()));
  const [deserter]=game.ships('deserter');deserter[end]=true;if(end==='destroyed')deserter.hull=0;
  game.fly(1,()=>near(ward()));
  assert.ok(game.said(end==='disabled'?'Our patrol will bring him in':'I will be the one to tell his mother'));
  landWard(ward(),game.def.nodes.escort.objective.destination);for(const group of ['raiders','lane-raiders','gap-raider'])for(const ship of game.ships(group))ship.disabled=true;
  game.fly(3,()=>near(ward()),{until:()=>game.run().node==='reception'});
  assert.equal(game.run().node,'reception');const before=game.run().sharedBonus??0;
  game.go('epsilon',{portId:'station'});game.fly(1);
  assert.equal(game.run().node,'thanks');assert.ok(game.voices().includes(part));assert.equal(game.run().sharedBonus??0,before);
});

test('2.2: from where Ka’Dar cleared the lane, a pilot at the controls scans the burned freighter within a minute and a half, scavengers and all',()=>{
  const game=open('ch2-coming-of-shadows','escort',{systemId:'narn',flags:{'ch2.berths':'list'}}),ward=()=>game.ships('relief')[0],{pilot}=game;
  game.fly(1,()=>near(ward()));landWard(ward(),game.def.nodes.escort.objective.destination);
  for(const group of ['raiders','deserter'])for(const ship of game.ships(group))ship.disabled=true;
  game.fly(3,()=>near(ward()),{until:()=>game.run().node==='reception'});assert.equal(game.run().node,'reception');
  for(const group of ['lane-raiders','gap-raider'])for(const ship of game.ships(group))ship.disabled=true;
  Object.assign(pilot,{hull:pilot.maxHull,shield:pilot.maxShield});
  const bot=createBot({tracking:false}),[wreck]=game.ships('wrecks'),start=game.driver.seconds;let least=pilot.hull;
  while(game.driver.seconds-start<90&&!game.run().optionalProgress?.status){
    const hostiles=game.ships('scavengers').filter(ship=>!ship.destroyed&&!ship.disabled);
    const {turn,look,thrust,brake,fire}=bot.step(pilot,{hostiles,goal:wreck,hold:220});game.driver.step([[pilot,{turn,look,thrust,brake,fire}]]);least=Math.min(least,pilot.hull);
  }
  const words=()=>(game.run().hailEvents??[]).map(row=>row.text).join(' ');
  assert.equal(game.run().optionalProgress?.status,'complete','scanned in '+Math.round(game.driver.seconds-start)+' s');assert.ok(least>0,'and lived');
  assert.equal(game.ships('scavengers').length,2);game.driver.step([[pilot,{brake:true}]]);assert.match(words(),/no gun that can do that/);
  if(process.env.SHOW_FLIGHT)console.log('scan flight',Math.round(game.driver.seconds-start),'s, least hull',Math.round(least),'of',pilot.maxHull);
});

test('side-elder: traffic warns on arrival, Londo waits until the raider is down, and he is silent once he has left the station',()=>{
  const at=[2167,0,1500],begin=options=>{const game=open('side-elder','passage',options);game.choose('custom');game.go('epsilon',{position:at});return game;};
  const game=begin();game.fly(4,at);
  assert.ok(game.said('Unregistered ship loitering'));assert.ok(!game.said('brivari'),'no joke over gunfire');
  game.disable('opportunist');game.fly(1,at);assert.ok(game.said('half a bottle of brivari'));
  const late=begin({setup:region=>{region.missionGraph.year=2261;}});late.fly(2,at);late.disable('opportunist');late.fly(2,at);
  assert.ok(!late.said('brivari'));assert.ok(late.said('Unregistered ship loitering'));
});

const passengerGame=()=>{const game=open('side-missing','missing',{flags:{'ch1.ionaFate':'free'}});game.choose('fixer');
  game.go('epsilon',{portId:'station'});game.fly(.2);game.choose('toTau CetiB');game.go('wayfarer',{portId:'wayfarer-port'});game.fly(.2);game.choose('fled');return game;};
test('side-missing: Sera rides with the pilot; staying outside the rings gets her to Open Choice',()=>{
  const game=passengerGame();assert.equal(game.run().node,'ferry');
  game.go('wayfarer',{position:[600,0,900]});game.fly(1,[600,0,900]);assert.ok(game.said('I came this way last year'));
  const gate=[1918,0,2640];game.go('farpoint_relay',{position:gate});game.fly(1,[4500,0,4500]);
  assert.ok(game.said('Let’s keep them bored'));assert.ok(!game.said('gone back to being bored'));
  const [ship]=game.ships('open-choice');game.fly(1,near(ship));assert.ok(game.said('gone back to being bored'));
  game.go('farpoint_relay',{portId:'farpoint_relay-port'});game.fly(1);
  assert.equal(game.run().node,'away');game.choose('tellNella');assert.equal(game.run().stage,'success');
});
test('side-missing: a pilot who sits beside the cutter is scanned and loses her',()=>{
  const game=passengerGame();game.go('farpoint_relay',{position:[1918,0,2640]});
  game.fly(1,[4500,0,4500]);const [cutter]=game.ships('corps-cutter');
  game.fly(8,()=>near(cutter,150),{until:()=>game.run().node!=='ferry'});
  assert.ok(game.said('One of them just looked up'));assert.equal(game.run().node,'ferryLost');
  assert.equal(game.region.missionGraph.flags['side.sera'],'fled');
});

test('side-body: the talk runs while the pilot holds the ring, stops outside it, and then Neroon lets them pass',()=>{
  const game=open('side-body','tender',{systemId:'epsilon',at:[0,2000,0],flags:{'side.body':'rite'}}),ring=game.def.nodes.tender.objective.position;
  game.fly(1,ring);assert.equal(game.run().node,'bow');assert.ok(game.said('You carry one of our dead'));
  game.fly(13,ring);assert.ok(game.said('He mended water pipes'));assert.ok(game.said('have need')||game.said('I need him there when they do'));assert.ok(!game.said('I ask only to take him home'));
  game.fly(20,[ring[0]+1500,ring[1],ring[2]]);assert.ok(!game.said('I ask only to take him home'),'nobody goes on talking to an empty ring');assert.equal(game.run().node,'bow');
  game.fly(20,ring);assert.ok(game.said('I ask only to take him home'));assert.ok(game.said('My gun ports are open'));
  game.fly(30,ring,{until:()=>game.run().node==='pass'});
  assert.equal(game.run().node,'pass');game.fly(1,ring);assert.ok(game.said('sister tells me that he was not one'));
  const [ship]=game.ships('neroon'),was={x:ship.x,y:ship.y,z:ship.z};game.fly(15,ring);
  assert.ok(between(ship,was)>200,'the warship turns aside');
  const [tender]=game.ships('quiet-return'),place=game.def.nodes.pass.objective.position;assert.ok(tender&&Math.hypot(tender.x-place[0],tender.y-place[1],tender.z-place[2])<400,'the funeral ship has waited');
  game.fly(1,game.def.nodes.pass.objective.position);assert.equal(game.run().node,'settle');
});
for(const node of ['tender','bow'])test('side-body: firing on Neroon in '+node+' loses the bier',()=>{
  const game=open('side-body','tender',{systemId:'epsilon',at:[0,2000,0],flags:{'side.body':'rite'}}),ring=game.def.nodes.tender.objective.position;
  game.fly(1,node==='bow'?ring:[ring[0]+900,ring[1],ring[2]]);assert.equal(game.run().node,node);
  game.hit('neroon',40);game.fly(1,ring);
  assert.equal(game.run().node,'tenderLost');assert.ok(game.said('You are not fit to carry him'));
  assert.ok(!game.ships('neroon').some(ship=>ship.destroyed||ship.disabled));
});
test('side-body: a pilot who does nothing waits, and nothing is lost',()=>{
  const game=open('side-body','tender',{systemId:'epsilon',at:[0,2000,0],flags:{'side.body':'rite'}});
  game.fly(90,[0,2000,0]);assert.equal(game.run().node,'tender');
});
test('side-body: Neroon thanks the pilot who brings the body to him',()=>{
  const game=open('side-body','warrior',{systemId:'epsilon',at:[0,4000,0],flags:{'side.body':'claim'}});
  game.fly(1,game.def.nodes.warrior.objective.position);
  assert.ok(game.said('You have sense, human'));assert.equal(game.run().node,'settle');
});
test('side-body: a pilot who leaves in the middle of the talk finds it where it was',()=>{
  const game=open('side-body','tender',{systemId:'epsilon',at:[0,2000,0],flags:{'side.body':'rite'}}),ring=game.def.nodes.tender.objective.position,world=game.region.get('epsilon');
  game.fly(15,ring);const held=game.run().holdSeconds;assert.ok(held>10);
  world.pilots.delete(game.pilot.id);for(let i=0;i<300;i++)game.driver.step();
  assert.equal(game.run().node,'bow');assert.equal(game.run().holdSeconds,held);
  world.pilots.set(game.pilot.id,game.pilot);game.fly(50,ring,{until:()=>game.run().node==='pass'});assert.equal(game.run().node,'pass');
});

const kindness=options=>{const game=open('side-kindness','letter',options);game.choose('carry');game.go('farpoint_relay',{position:[1918,3000,2640]});game.fly(1,[1918,3000,2640]);return game;};
test('side-kindness: staying close without firing brings Idris in',()=>{
  const game=kindness(),ring=game.def.nodes.dark.objective.position;assert.ok(game.said('no lights and no name'));
  game.fly(1,ring);assert.equal(game.run().node,'dark');
  game.fly(43,ring);for(const part of ['a great many weapons','I have one weapon','Men come here every day','You’re from Edda','I’m Idris'])assert.ok(game.said(part),part);
  game.fly(5,ring);assert.equal(game.run().node,'berth');
  const [ship]=game.ships('dark-ship'),was={x:ship.x,y:ship.y,z:ship.z};game.fly(8,ring);assert.ok(between(ship,was)>200,'right behind you');
  game.go('farpoint_relay',{portId:'farpoint_relay-port'});game.fly(1);
  assert.equal(game.run().node,'gift');assert.notEqual(game.region.missionGraph.flags['side.kindnessShot'],true);
  game.choose('family');assert.equal(game.run().stage,'success');
});
for(const node of ['farpoint','dark'])test('side-kindness: firing in '+node+' drives Idris off, and the job can still be done',()=>{
  const game=kindness(),ring=game.def.nodes.dark.objective.position;
  if(node==='dark')game.fly(6,ring);assert.equal(game.run().node,node);
  game.hit('dark-ship',40);game.fly(1,ring);
  assert.equal(game.run().node,'berthShot');assert.equal(game.region.missionGraph.flags['side.kindnessShot'],true);assert.ok(game.said('Please don’t. Please, I’ll go'));
  game.fly(8,ring);assert.ok(!game.ships('dark-ship').some(ship=>!ship.despawned&&!ship.missionDeparted&&!ship.destroyed),'it has jumped');
  assert.notEqual(game.run().history.find(row=>row.node===node).completed?.outcome,'failure','a turn of the story, not a failed step');
  game.go('farpoint_relay',{portId:'farpoint_relay-port'});game.fly(1);
  assert.equal(game.run().node,'giftShot');game.choose('kept');assert.equal(game.run().stage,'success');
});
test('side-kindness: a pilot with the haven permit is paid 200 cr instead',()=>{
  const pay=permit=>{const game=open('side-kindness','gift',{setup:(region,pilot)=>{if(permit)(pilot.account.patrons??={}).haven=true;}});
    game.go('farpoint_relay',{portId:'farpoint_relay-port'});const credits=game.pilot.account.credits;game.choose('family');return game.pilot.account.credits-credits;};
  assert.equal(pay(true)-pay(false),200);
});

test('Quiet Cargo: a pilot who takes the money watches the black ship read the transport',()=>{
  const game=open('ranger-quiet-cargo','outbound',{systemId:'luminous_reach'}),transport=()=>game.ships('quiet-transport')[0];
  game.fly(1,()=>near(transport()));landWard(transport(),game.def.nodes.outbound.objective.destination);game.fly(2,()=>near(transport()),{until:()=>game.run().node==='whisper'});
  game.choose('deal');const spot=game.def.nodes.drift.objective.position;
  game.fly(5,[spot[0]+700,spot[1],spot[2]]);assert.equal(game.run().node,'drift');
  const held=between(transport(),{x:spot[0],y:spot[1],z:spot[2]});assert.ok(held>1800&&held<3200,'she waits in plain view: '+Math.round(held)+' m');
  game.fly(1,spot);assert.equal(game.run().node,'hour');game.fly(5,spot);
  assert.ok(game.said('The gate has refused us'));assert.equal(game.ships('black-ship').length,0);
  game.fly(3,spot);assert.ok(between(game.ships('black-ship')[0],transport())<900,'beside her');
  game.fly(20,spot);assert.ok(game.said('The trainees have stopped talking'));assert.ok(game.said('only want to read the transport’s route'));assert.equal(transport().hull,transport().maxHull);
  game.fly(10,spot);assert.ok(game.said('Tirrhan Ve, continuing. Alone.'));
  const was={x:transport().x,y:transport().y,z:transport().z};game.fly(8,spot);
  assert.ok(!transport()||transport().missionDeparted||between(transport(),was)>150,'she goes on');
  assert.equal(game.run().node,'late');
});
test('The Long Watch: the black ship looks as the pilot passes, and only then',()=>{
  const game=open('ranger-long-watch','kell',{systemId:'teshar_gate'});game.choose('hold');
  const point=game.def.nodes.screen.objective.position,black=()=>game.ships('shadow-vessel')[0];
  game.fly(8,point);assert.ok(!game.said('It’s level with you'));
  game.fly(1,()=>near(black(),900));game.fly(6,point);assert.ok(!game.said('It’s level with you'));
  game.fly(3,point);assert.ok(game.said('It’s level with you'));
});

for(const start of ['deedsDefault','deedsWitness'])test('culture-house: '+start+' offers two answers of equal weight and neither costs anything up front',()=>{
  const real=missionDefinitions.find(def=>def.id==='culture-house');
  assert.deepEqual(real.nodes[start].choices.map(choice=>choice.id),['release','bounded']);
  for(const id of ['release','bounded']){
    const game=open('culture-house',start);const credits=game.pilot.account.credits;game.choose(id);
    assert.equal(game.pilot.account.credits,credits);assert.equal(game.run().node,'filing');
    assert.equal(game.region.missionGraph.flags['centauri-dependents'],id==='release'?'released':'bounded');
  }
});
for(const [choice,flag,cost] of [['audit','standDownAudit',150],['statement','standDownStatement',0]])test('corps-stand-down: the '+choice+' is on Roke’s own record',()=>{
  const game=open('corps-stand-down','terms'),before=game.pilot.account.credits;game.choose(choice);
  assert.equal(before-game.pilot.account.credits,cost);
  assert.equal(accountConsequences(game.pilot.account).contacts.psi_liaison_tamsin_roke.flags[flag],true);
});
test('convoy-valens-ledger: one button, and Vahl trusts the pilot more',()=>{
  const game=open('convoy-valens-ledger','office');assert.deepEqual(game.def.nodes.office.choices.map(choice=>choice.id),['leave']);
  game.choose('leave');assert.equal(game.run().stage,'success');assert.equal(accountConsequences(game.pilot.account).contacts.convoy_master.trust,2);
});
