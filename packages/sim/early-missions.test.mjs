// The steps of the early missions that ask something other than "guard this ship": a raider to chase or leave, a stranger who crosses the lane, a scan
// to slip past, two talks held under guns, and a deal that shows what it bought. Real definitions, real start effects, the real tick.
import {mine,miningView} from './mining.mjs';
import {gateArrival} from './mission-routes.mjs';
import {arrivalPose} from './gate-run.mjs';
import {gateSlots,gateExitDistance} from './jump-timing.mjs';
import {interactionPoint,interactionRadius} from './site-range.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {chapterShips} from './mission-combat-flight.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {missionOrder,missionSystemView} from './mission-system.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {missionBeatsFor} from './mission-beats.mjs';
import {snapshot} from './flight.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {newRegion,order,place,prepare,landWard} from './mission-autoplay-support.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {accountConsequences} from './consequences.mjs';
import {createBot} from './combat-bot.mjs';
import {applyHit} from './combat-strike.mjs';
import {resolvePrizeDamage} from './boarding.mjs';
import {fleetWeapons} from './faction-fleet.mjs';
import {buildMissionSteps} from './mission-brief.mjs';
import {sceneOf} from './mission-offers.mjs';
import {testMissionPredicate} from './mission-graph.mjs';
import {commodityRows} from './market-quotes.mjs';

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
  // What is said in a story shot counts too.
  const listen=()=>{for(const line of [...run().hailEvents??[],...(run().beatEvents??[]).filter(beat=>beat.line).map(beat=>({id:beat.id,...beat.line}))])if(!heard.has(line.id))heard.set(line.id,{speaker:line.speaker,text:line.text,at:driver.seconds});};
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
  const second=game.driver.seconds;game.fly(40,()=>near(ferry()),{until:()=>game.ships('stranger').length});
  assert.ok(game.driver.seconds-second>25,'the pilot has had the second raider to himself first');
  const [stranger]=game.ships('stranger');assert.ok(stranger?.invulnerable&&!stranger.missionHostile);
  assert.ok(game.said('third ship out of Babylon 5'));
  game.fly(6,()=>near(ferry()));
  if(!early)assert.ok(game.ships('beacon-raider')[0].crippled);
  assert.equal(game.run().node,'depart');assert.ok(!ferry().disabled);
  assert.ok(!game.ships('lane-raiders')[0].crippled,'the first raider is still the pilot’s to stop');
  // He stops it, and Iona speaks when the shot of the dark raider is over.
  game.hit('lane-raiders');game.fly(3,()=>near(ferry()));
  if(early){assert.ok(game.said('saying goodbye to someone'));assert.ok(!game.said('He wasn’t angry'));}
  else{assert.ok(game.said('He wasn’t angry'));assert.ok(!game.said('saying goodbye'));}
  const closest={gap:Infinity};
  game.fly(35,()=>near(ferry()),{until:()=>{const ship=game.ships('stranger')[0];if(ship)closest.gap=Math.min(closest.gap,between(ship,ferry()));return !ship||ship.missionDeparted;}});
  assert.ok(!game.ships('stranger')[0]||game.ships('stranger')[0].missionDeparted,'and is gone');
});

test('2.2: Ves’Tara promises her tug on the platform, and Ta’Ren’s request reaches the screen in flight',()=>{
  const earned=region=>region.missionGraph.completed.push('side-elder'),berths=open('ch2-coming-of-shadows','berths',{setup:earned});
  berths.go('narn',{portId:'narn-port'});berths.fly(.2);assert.ok(berths.voices().includes('My tug will fly with you'));
  const game=open('ch2-coming-of-shadows','escort',{systemId:'narn',flags:{'ch2.berths':'list'},setup:earned}),ward=()=>game.ships('relief')[0];
  game.fly(10,()=>near(ward()));
  // Ta’Ren asks on the way out, beside the ward: the pilot does not have to find the deserter first.
  assert.ok(game.said('bring him down alive')?.at>=7,'after the boarding line has had its turn');
  assert.ok(between(game.ships('deserter')[0],game.pilot)>2500,'and before he is anywhere near');
  assert.ok(game.ships('tug').length,'and her tug is there');
});
test('2.2: the last raider waits until Ka’Dar has passed the buoy, comes from ahead, and only the pilot can stop him',()=>{
  for(const [berths,group] of [['list','gap-raider'],['varo','ransom-raider']]){
    const game=open('ch2-coming-of-shadows','escort',{systemId:'narn',flags:{'ch2.berths':berths}}),ward=()=>game.ships('relief')[0];
    const gate=()=>game.region.get('narn').gate,down=()=>{for(const name of ['raiders','deserter','lane-raiders'])for(const ship of game.ships(name))ship.disabled=true;};
    let first=null;
    game.fly(80,()=>{down();return near(ward());},{until:()=>{const wing=game.ships('lane-raiders');if(wing.length)first??=Math.min(...wing.map(ship=>between(ship,ward())));return game.ships(group).length>0;}});
    assert.ok(first>4000,'the second wave starts far out: '+Math.round(first)+' m');
    assert.ok(ward().missionStop?.done,'she is past the buoy');const [last]=game.ships(group);
    assert.ok(between(last,ward())>3000&&between(last,gate())<between(ward(),gate()),'he is between her and the gate, and not on top of her');
    assert.equal(!!last.markGuard,berths==='list','Na’Reth does not take him from the pilot');
    game.fly(25,()=>near(ward()),{until:()=>!!game.said('They are shooting at us, Captain')});
    assert.ok(game.said('They are shooting at us, Captain'),'and she says so when she is hit');
  }
});
test('2.3: the cruiser’s crossing is framed from the moment she runs into the gate, with her captain’s words',()=>{
  const game=open('ch2-twilight','sanctuaryBattle',{systemId:'epsilon',flags:{'ch2.sanctuaryBounty':'refused'}}),cruiser=()=>game.ships('narn-cruiser')[0];
  let beat,gap=null;const at=()=>cruiser()?[cruiser().x+1500,cruiser().y+300,cruiser().z]:null;
  game.fly(400,()=>{for(const ship of ['centauri-scouts','centauri-warship','centauri-wave','centauri-wave-b'].flatMap(group=>game.ships(group)))ship.destroyed=true;return at();},
    {until:()=>{beat??=(game.run().beatEvents??[]).find(row=>row.id.endsWith(':jump-out'));if(beat&&gap===null)gap=!!cruiser()&&!cruiser().missionDeparted;return !!beat&&game.run().node!=='sanctuaryBattle';}});
  assert.ok(beat,'the shot is taken');assert.ok(gap,'and it begins while she is still there');
  assert.equal(beat.camera,'frame');assert.equal(beat.focus,'narn-cruiser');assert.match(beat.line.text,/Jumping now/);
  assert.equal(game.run().node,'cruiserEscaped');
});
test('2.2: the deserter holds his fire while the pilot decides, and shoots back at once if he is hit',()=>{
  const game=open('ch2-coming-of-shadows','escort',{systemId:'narn',flags:{'ch2.berths':'list'}}),ward=()=>game.ships('relief')[0],deserter=()=>game.ships('deserter')[0];
  // Nobody but the pilot can stop him, so his guns must not add to the fight at once.
  let fired=false;
  game.fly(35,()=>near(ward()),{until:()=>{if(deserter().aggressor||deserter().npcTarget&&!deserter().missionHoldFire)fired=true;return between(deserter(),ward())<1500;}});
  assert.ok(between(deserter(),ward())<1500,'he has come in with the others');assert.ok(!fired&&deserter().missionHoldFire);
  assert.ok(!game.region.get('narn').traffic.some(ship=>ship.npcTarget===deserter().id),'and no friend wastes a shot on a ship that only a pilot can hurt');
  const world=game.region.get('narn');world.impacts.push({tick:world.tick,expiresAt:world.tick+30,ownerId:game.pilot.id,targetId:deserter().id});game.fly(1,()=>near(deserter()));
  assert.ok(!deserter().missionHoldFire,'shot at, he shoots back');
});
test('2.2: only the pilot can bring the deserter down, and a hard hit leaves him alive',()=>{
  const game=open('ch2-coming-of-shadows','escort',{systemId:'narn',flags:{'ch2.berths':'list'}}),ward=()=>game.ships('relief')[0];
  game.fly(2,()=>near(ward()));
  const [deserter]=game.ships('deserter'),[friend]=game.ships('patrol-friend'),world=game.region.get('narn'),shot={...fleetWeapons.sharlinNeutron,damage:100000};
  applyHit(deserter,shot,0,null,{world,attackerId:friend.id});applyHit(deserter,shot,0,null,{world,attackerId:'traffic:patrol'});
  assert.ok(deserter.hull===deserter.maxHull&&!deserter.disabled,'friends and patrols can’t decide it');
  game.disable('deserter');game.fly(1,()=>near(ward()));
  assert.ok(game.ships('deserter')[0].disabled&&!game.ships('deserter')[0].destroyed);
  assert.ok(game.said('Our patrol will bring him in'));assert.equal(game.region.missionGraph.flags['secret.ch2.deserterSpared'],true);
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
  const game=begin(),far=[4500,0,4500];game.go('epsilon',{position:far});game.fly(4,far);
  assert.ok(game.said('Unregistered ship loitering'));assert.ok(!game.said('brivari'),'no joke over gunfire');
  assert.ok(!game.said('Drop it and fly on'),'he says what he wants when he closes in');
  game.fly(1,()=>near(game.ships('opportunist')[0],900));assert.equal(game.said('Drop it and fly on').speaker,'Opportunist');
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
  assert.ok(game.said('Let’s keep them bored'));assert.ok(!game.said('stopped scanning'));
  const [ship]=game.ships('open-choice');game.fly(1,near(ship,-300));assert.ok(game.said('stopped scanning'));
  game.go('farpoint_relay',{portId:'farpoint_relay-port'});game.fly(1);
  // Sera says goodbye at the berth beside the Open Choice, at Procyon, and is not on the radio once she has left.
  assert.equal(game.run().node,'away');assert.deepEqual(game.def.nodes.away.at,{systemId:'farpoint_relay',portId:'farpoint_relay-port'});
  assert.ok(game.run().hailEvents.filter(line=>line.speaker==='Sera, aboard').every(line=>!line.audience.length));
  // Nella answers by radio, at the same berth: nobody has to fly back to Mokafa.
  game.choose('tellNella');assert.equal(game.run().node,'answer');assert.deepEqual(game.def.nodes.answer.at,game.def.nodes.away.at);
  game.choose('signOff');assert.equal(game.run().stage,'success');
});
// The straight way from where a gate jump lets a ship out at Procyon to the dock marker, and a course that bends `side` metres off it
// (one way or the other: the cutter lies on the line) and is widest abreast of the cutter, flown at `speed` up to where docking opens.
function lastLeg(game,side,speed,until){
  const world=game.region.get('farpoint_relay'),port=world.sites.find(site=>site.id==='farpoint_relay-port'),dock=interactionPoint(port);
  const from=arrivalPose(world.gate,...gateSlots[0],1,gateExitDistance),long=Math.hypot(dock.x-from.x,dock.z-from.z),x=(dock.x-from.x)/long,z=(dock.z-from.z)/long,start=game.driver.seconds,end=long-interactionRadius(port);
  const [cutter]=game.ships('corps-cutter'),abeam=(cutter.x-from.x)*x+(cutter.z-from.z)*z;
  return game.fly(end/speed,()=>{
    const along=Math.min(end,(game.driver.seconds-start)*speed),out=side*(along<abeam?along/abeam:(long-along)/(long-abeam));
    return [from.x+x*along+z*out,from.y,from.z+z*along-x*out];
  },{until});
}
test('side-missing: Sera is relieved once they are past the cutter, and not while it is about to give chase',()=>{
  for(const [side,noticed] of [[-500,true],[1100,false]]){
    const game=passengerGame();game.go('farpoint_relay',{position:[0,9000,0]});game.fly(.1,[1656,0,2280]);
    let chased=false;
    lastLeg(game,side,200,()=>{chased||=!!game.ships('corps-cutter')[0]?.missionPursuit?.active;return false;});
    assert.equal(chased,noticed,side+' m aside');assert.equal(!!game.said('stopped scanning'),!noticed,side+' m aside');assert.equal(game.run().node,'ferry');
  }
});
test('side-missing: a pilot who sits beside the cutter is scanned and loses her',()=>{
  const game=passengerGame();game.go('farpoint_relay',{position:[1918,0,2640]});
  game.fly(1,[4500,0,4500]);const [cutter]=game.ships('corps-cutter');
  game.fly(8,()=>near(cutter,150),{until:()=>game.run().node!=='ferry'});
  assert.ok(game.said('They’re scanning us'));assert.equal(game.run().node,'ferryLost');
  assert.equal(game.region.missionGraph.flags['side.sera'],'fled');
});

test('side-body: the talk runs while the pilot holds the ring, stops outside it, and then Neroon lets them pass',()=>{
  const game=open('side-body','tender',{systemId:'epsilon',at:[0,2000,0],flags:{'side.body':'rite'}}),ring=game.def.nodes.tender.objective.position;
  game.fly(1,ring);assert.equal(game.run().node,'bow');assert.ok(game.said('You carry one of our dead'));
  game.fly(13,ring);assert.ok(game.run().beatEvents.some(beat=>beat.camera==='frame'&&beat.focus==='neroon'&&beat.label));
  // His ship lies across the pilot's bow, near enough to fill the view, and clear of the ring.
  const [warship]=game.ships('neroon'),away=between(warship,{x:ring[0],y:ring[1],z:ring[2]});assert.ok(away>300&&away<600);
  const across=Math.sin(warship.yaw)*(ring[0]-warship.x)+Math.cos(warship.yaw)*(ring[2]-warship.z);assert.ok(Math.abs(across)<away*.3,'broadside on');
  assert.ok(game.said('He mended water pipes'));assert.ok(game.said('have need')||game.said('I need him there when they do'));assert.ok(!game.said('I ask only to take him home'));
  game.fly(20,[ring[0]+1500,ring[1],ring[2]]);assert.ok(!game.said('I ask only to take him home'),'nobody goes on talking to an empty ring');assert.equal(game.run().node,'bow');
  game.fly(20,ring);assert.ok(game.said('I ask only to take him home'));assert.ok(game.said('My gun ports are open'));
  game.fly(30,ring,{until:()=>game.run().node==='pass'});
  assert.equal(game.run().node,'pass');game.fly(1,ring);assert.ok(game.said('sister tells me that he was not one'));
  const [ship]=game.ships('neroon'),was={x:ship.x,y:ship.y,z:ship.z};game.fly(15,ring);
  assert.ok(between(ship,was)>200,'the warship turns aside');
  const [tender]=game.ships('quiet-return'),place=game.def.nodes.pass.objective.position;assert.ok(tender&&Math.hypot(tender.x-place[0],tender.y-place[1],tender.z-place[2])<400,'the funeral ship has waited');
  // He is handed over beside the ship, by a pilot who stops: flying past at speed does not count.
  game.fly(1,place);assert.equal(game.run().node,'handover');assert.ok(!game.said('We have him'));
  game.fly(4,place);assert.ok(!game.said('We have him'),'not before he can be aboard');game.fly(3.4,place);assert.match(game.said('We have him').speaker,/Quiet Return/);assert.equal(game.run().node,'handover');
  game.fly(8,place,{until:()=>game.run().node==='settle'});assert.equal(game.run().node,'settle');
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
  assert.ok(game.said('You have sense, human'));assert.ok(!game.said('Tonight'),'the reading is over when Shaal speaks of it, a minute later');
  // On this road she went with the bier and meets the pilot at the station; on the other she rides back aboard.
  assert.equal(game.run().node,'claimed');assert.match(game.voices(),/They are reading his name now/);assert.equal(game.def.nodes.claimed.speaker,undefined);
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
  // Dark and still, with his bow on the pilot wherever the pilot goes; his lights come on in the shot in which he gives his name.
  const boy=()=>game.ships('dark-ship')[0],aim=()=>{const angle=Math.atan2(game.pilot.x-boy().x,game.pilot.z-boy().z)-boy().yaw;return Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)));};
  const stood=[boy().x,boy().z];for(const side of [150,-150]){game.fly(6,[ring[0]+side,ring[1],ring[2]-side]);assert.ok(aim()<.1);assert.equal(boy().unlit,true);}assert.deepEqual([boy().x,boy().z],stood);
  game.fly(31,ring);for(const part of ['a great many weapons','I have one weapon','Men come here every day','You’re from Edda'])assert.ok(game.said(part),part);
  const shot=game.run().beatEvents.find(beat=>/^I’m Idris/.test(beat.line?.text));assert.equal(shot.camera,'frame');assert.equal(shot.focus,'dark-ship');assert.ok(!boy().unlit);
  game.fly(5,ring);assert.equal(game.run().node,'berth');
  const [ship]=game.ships('dark-ship'),was={x:ship.x,y:ship.y,z:ship.z};game.fly(8,ring);assert.ok(between(ship,was)>200,'right behind you');
  const dock=game.region.get('farpoint_relay').sites.find(site=>site.id==='farpoint_relay-port');game.fly(.5,[dock.x+800,dock.y+40,dock.z]);assert.ok(game.said('I’m right behind you, Captain'));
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
test('side-kindness: a bump is no shot, and a hit on the hull is',()=>{
  const game=kindness(),ring=game.def.nodes.dark.objective.position;game.fly(6,ring);const [ship]=game.ships('dark-ship');
  const {pilot}=game,full=ship.shield;Object.assign(pilot,{x:ship.x,y:ship.y,z:ship.z+90,vx:0,vy:0,vz:-110,speed:110});
  for(let i=0;i<90&&ship.shield===full;i++)game.driver.step([[pilot,{}]]);assert.ok(ship.shield<full,'they touched');
  game.fly(1,ring);assert.equal(game.run().node,'dark');game.hit('dark-ship',40);game.fly(1,ring);assert.equal(game.run().node,'berthShot');
});
test('side-kindness: giving the drive part away pays nobody, whether or not they know the haven',()=>{
  const pay=permit=>{const game=open('side-kindness','gift',{setup:(region,pilot)=>{if(permit)(pilot.account.patrons??={}).haven=true;}});
    game.go('farpoint_relay',{portId:'farpoint_relay-port'});const credits=game.pilot.account.credits;game.choose('family');return game.pilot.account.credits-credits;};
  assert.equal(pay(true),pay(false));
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
  const game=open('ranger-long-watch','opens',{systemId:'teshar_gate'}),point=game.def.nodes.screen.objective.position,black=()=>game.ships('shadow-vessel')[0];
  // She is looked at as she comes, with Tiriel's words on her; then Tiriel goes, and Kell calls last.
  game.fly(3,point);const look=missionBeatsFor(game.region,game.pilot)[0];
  assert.equal(look.camera,'frame');assert.deepEqual(look.focus.entityIds,[String(black().id)]);assert.equal(game.run().node,'opens');assert.match(look.line.text,/We cannot fight that/);assert.ok(!game.said('Arashan is going now'));
  game.fly(40,point,{until:()=>game.run().node==='kell'});assert.equal(game.run().node,'kell');assert.ok(game.said('Arashan is going now'));game.choose('hold');
  game.fly(8,point);assert.ok(!game.said('It’s level with you'));
  // The look comes some seconds after the pilot is close, so that the view does not leave the ship twice in a row.
  game.fly(16,()=>near(black(),900),{until:()=>game.said('It’s level with you')});assert.ok(game.said('It’s level with you'),'while the pilot stays beside it');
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
test('convoy-valens-ledger: Vahl’s question is answered at Mokafa, and only the true answer earns her trust',()=>{
  for(const [answer,trust] of [['name',2],['keep',0]]){
    const game=open('convoy-valens-ledger','office');game.choose('leave');assert.equal(game.run().node,'home');
    game.go('copper_exchange',{portId:'copper_exchange-port'});for(let i=0;i<30&&game.run().node==='home';i++)game.driver.step([[game.pilot,{}]]);
    assert.equal(game.run().node,'answer');game.choose(answer);assert.equal(game.run().stage,'success');
    assert.equal(accountConsequences(game.pilot.account).contacts.convoy_master?.trust??0,trust);
  }
});

test('1.1: a stopped ward is marked disabled, not sailing',()=>{
  const game=open('ch1-firing-line','trader',{systemId:'epsilon'}),kettle=()=>game.ships('kettle')[0];
  game.fly(8,()=>near(kettle()));const [ward]=game.ships('kettle'),state=()=>snapshot(game.region.get('epsilon'),game.pilot.id).traffic.find(row=>row.id===ward.id).wardState;
  assert.ok(state()&&state()!=='disabled');ward.disabled=true;assert.equal(state(),'disabled');
});
test('1.2: Iona’s call and the second raider wait until the pilot has left the berth',()=>{
  const game=open('ch1-mind-war','depart'),ferry=()=>game.ships('quiet-ash')[0];
  game.go('new_harbor',{portId:'harbor'});game.fly(20);
  assert.equal(game.ships('beacon-raider').length,0);assert.ok(!game.said('I could have read your mind'));
  game.go('new_harbor',{position:near(ferry())});const from=game.driver.seconds;game.fly(18,()=>near(ferry()));
  assert.ok(game.said('I could have read your mind').at-from>=5);
  assert.ok(game.said('second contact off the lane beacon').at-game.said('I could have read your mind').at>=7,'time to read the first');
});
test('1.3: Escort One’s order comes first at Io, and the news after it',()=>{
  const game=open('ch1-chrysalis','io',{systemId:'sol',flags:{'ch1.ruskHidden':true}}),escort=()=>game.ships('io-escort')[0];
  game.fly(4,()=>near(escort(),900));assert.ok(game.said('Come about'));assert.ok(!game.said('live from Io'));
  game.fly(6,()=>near(game.ships('io-crates-near')[0]));assert.equal(game.run().node,'crates');
  assert.ok(game.said('live from Io').at-game.said('Come about').at>=6);
  assert.ok(['near','far','out'].flatMap(pair=>game.ships('io-crates-'+pair)).every(ship=>ship.missionSilent||ship.silent),'a crate has nothing to say');
});
test('2.1: Ivanova speaks to a pilot who has just left, and warns of the last pair before Elric looks back',()=>{
  const game=open('ch2-geometry','launch',{systemId:'epsilon'});game.fly(4,away);
  assert.ok(game.said('a transport full of wizards'));
  assert.equal(game.run().hailEvents.find(line=>/Jeffrey Sinclair/.test(line.text)).logOnly,true,'the news is in the log and off the radio');
  const chase=game.def.nodes.chase.events;assert.ok(chase.find(row=>row.id==='two-more').after<chase.find(row=>row.id==='two-left').after-8);
});
test('2.2: the call about the burned freighter comes at once, and she has a marker',()=>{
  const game=open('ch2-coming-of-shadows','escort',{systemId:'narn',flags:{'ch2.berths':'list'}}),ward=()=>game.ships('relief')[0];
  game.fly(1,()=>near(ward()));
  assert.equal(game.ships('wrecks')[0]?.missionRole,undefined,'no marker while nothing can be done with her');
  landWard(ward(),game.def.nodes.escort.objective.destination);
  for(const group of ['raiders','deserter'])for(const ship of game.ships(group))ship.disabled=true;
  game.fly(3,()=>near(ward()),{until:()=>game.run().node==='reception'});const from=game.driver.seconds;
  game.fly(2,()=>near(game.ships('wrecks')[0],1500));
  assert.ok(game.said('Scan it and we pay').at-from<1.5);assert.ok(!game.said('Ka’Dar is safe, Captain'),'and Ves’Tara waits her turn');
  const [wreck]=game.ships('wrecks');assert.equal(wreck.missionRole,'target');assert.equal(wreck.missionAction,'Scan');
  game.fly(8,()=>near(game.ships('wrecks')[0],1500));assert.ok(game.said('Ka’Dar is safe, Captain'));
});

// ---------- what a side mission says and marks is what is there ----------
const view=game=>missionSystemView(game.region,game.pilot,[game.def],{run:game.run()}).active;
const off=(ship,point)=>Math.hypot(ship.x-point[0],ship.y-point[1],ship.z-point[2]);

test('side-foundry: the marker leads to a big rock that holds tungsten, and to Kilo once two units are aboard',()=>{
  const game=open('side-foundry','mine',{systemId:'epsilon',at:[0,3000,0]});game.fly(1,[0,3000,0]);
  const marker=view(game);assert.equal(marker.placeName,'Tungsten-bearing asteroid');assert.equal(marker.siteId,undefined);
  assert.ok(Math.hypot(...marker.position)>15500,'out where the big ones are');
  // A pilot who stops at the marker, or somewhat short of it, has the rock inside the cutter's reach and is not inside the rock.
  const world=game.region.get('epsilon'),out=Math.hypot(...marker.position);
  for(const short of [0,50]){
    game.fly(.1,marker.position.map(value=>value*(1-short/out)));Object.assign(game.pilot,{vx:0,vy:0,vz:0,miningReadyTick:0});
    const vein=miningView(world,game.pilot);assert.ok(vein.inRange&&vein.distance>0,'in reach '+short+' m short: '+vein.distance);
    assert.ok(mine(world,game.pilot.id),game.pilot.account.miningMessage);
  }
  game.fly(1,marker.position);assert.ok(off({x:view(game).position[0],y:view(game).position[1],z:view(game).position[2]},marker.position)<200,'it stays on the same rock');
  game.pilot.account.commodityCargo={'tungsten-concentrate':2};game.fly(1,marker.position);
  assert.equal(view(game).siteId,'surface');assert.notEqual(view(game).placeName,'Tungsten-bearing asteroid');
});
test('side-foundry: Kilo is sold out while the order is open, and only then; other markets still sell',()=>{
  const game=open('side-foundry','bin'),world=game.region.get('epsilon'),good='tungsten-concentrate',shelf=port=>commodityRows(port,world.marketStock?.[port]).find(row=>row.id===good).stock;
  game.fly(.2);assert.equal(shelf('surface'),0);assert.ok(shelf('station')>0);
  game.choose('fill');for(let i=0;i<30*90;i++)game.driver.step([[game.pilot,{}]]);assert.equal(shelf('surface'),0,'nothing comes in while Oren waits');
  assert.doesNotMatch(JSON.stringify(view(game)),/Nearest seller you know: Weather/i);
  // What a pilot sells there stays on the shelf: it is not swept away, so nobody can sell without end.
  world.marketStock.surface[good]=3;game.fly(5);assert.equal(shelf('surface'),3);
  game.run().stage='failure';for(let i=0;i<30*90;i++)game.driver.step([[game.pilot,{}]]);assert.ok(shelf('surface')>3,'and it fills again afterwards');
});
test('side-raider-yard: Kessa speaks of the boy when his boat was stopped, and not when it was destroyed',()=>{
  for(const alive of [true,false]){
    const game=open('side-raider-yard','quiet',{systemId:'coriana'});game.fly(2,[0,3000,0]);const [first,second]=game.ships('boats');assert.match(second.name,/second boat/);
    game.hit('boats',30);game.fly(1,near(first,4000));assert.equal(game.run().node,'yard');
    Object.assign(first,{hull:0,destroyed:true});Object.assign(second,alive?{shield:0,armor:0,disabled:true}:{hull:0,destroyed:true});
    game.fly(2,()=>near(game.ships('tamarind')[0],1500),{until:()=>game.run().node==='home'});assert.equal(game.run().node,'home');
    game.go('wayfarer',{position:away});game.fly(1);game.go('wayfarer',{portId:'wayfarer-port'});game.fly(.5);assert.equal(game.run().node,'chair');
    assert.equal(/The boy from the second boat is alive/.test(game.voices()),alive);
  }
});
test('side-raider-yard: shooting at the boats from far out begins the fight, and only the living give orders',()=>{
  const game=open('side-raider-yard','quiet',{systemId:'coriana'});game.fly(12,[0,3000,0]);assert.equal(game.run().node,'quiet');
  const boats=game.ships('boats'),names=boats.map(ship=>ship.name);assert.equal(new Set(names).size,2,'the two boats can be told apart');
  game.hit('boats',30);game.fly(1,near(boats[0],4000));assert.equal(game.run().node,'yard');
  // The first boat is gone before its man has said a word: the other one speaks for the raiders, under his own name.
  Object.assign(boats[0],{hull:0,destroyed:true});Object.assign(boats[1],{shield:0,armor:0,hull:boats[1].maxHull*.4});
  game.fly(9.5,near(boats[1],2500));assert.equal(game.said('We had a carrier').speaker,names[1]);
  Object.assign(boats[1],{hull:0,destroyed:true});const tamarind=()=>near(game.ships('tamarind')[0],1500);
  game.fly(2,tamarind,{until:()=>game.run().node==='home'});assert.equal(game.run().node,'home');const from=game.driver.seconds;
  // Tamarind waits for the cutter, which is beside her before anybody is counted.
  const [ship]=game.ships('tamarind'),was={x:ship.x,y:ship.y,z:ship.z},cutter=()=>game.ships('cutter')[0];assert.ok(between(cutter(),ship)>3000);
  game.fly(30,tamarind);assert.ok(between(cutter(),ship)<350);assert.ok(between(ship,was)<50);assert.ok(!game.said('Cutter to Tau Ceti'));
  game.fly(15,tamarind);assert.ok(game.said('Cutter to Tau Ceti').at-from>=30,'the cutter needs time to come from the gate');
  assert.ok(game.said('Five aboard. All walking.').at>game.said('Cutter to Tau Ceti').at);
});
test('side-raider-yard: a pilot who jumps before the cutter is there hears the count at Vega, once',()=>{
  const game=open('side-raider-yard','home',{systemId:'coriana'});game.fly(5);assert.ok(!game.said('Cutter to Tau Ceti'));
  game.go('meridian_spur',{position:away});game.fly(20);assert.ok(game.said('Cutter to Tau Ceti'));assert.ok(game.said('Five aboard. All walking.'));
  const late=open('side-raider-yard','home',{systemId:'coriana'});late.fly(45);late.go('meridian_spur',{position:away});late.fly(10);
  assert.equal([...late.heard.values()].filter(line=>/Cutter to Tau Ceti/.test(line.text)).length,1);
});
test('side-missing: Iona’s advice works: a course wide of the cutter gets Sera through, the straight line does not',()=>{
  const course=side=>{
    const game=passengerGame();game.go('farpoint_relay',{position:away});game.fly(.1);
    lastLeg(game,side,200,()=>game.run().node!=='ferry');
    return game;
  };
  const straight=course(0);assert.equal(straight.run().node,'ferryLost');
  // The cutter lies on the way: its call comes on arrival, and the scan is a warning before it is the end.
  assert.ok(straight.said('heave to'));const warned=straight.said('They’re scanning us').at;
  assert.ok(warned-straight.said('heave to').at>1.5);assert.ok(straight.driver.seconds-warned>2);
  const wide=course(1100);assert.equal(wide.run().node,'ferry');assert.ok(!wide.said('They’re scanning us'));assert.ok(wide.said('stopped scanning'));
});
test('side-missing: Sera says that they are bored again only when the cutter has given up the chase',()=>{
  const game=passengerGame();game.go('farpoint_relay',{position:away});game.fly(.1);
  const [cutter]=game.ships('corps-cutter'),port=game.region.get('farpoint_relay').sites.find(site=>site.id==='farpoint_relay-port');
  game.fly(3,()=>near(cutter,600),{until:()=>cutter.missionPursuit?.active});assert.ok(cutter.missionPursuit?.active);
  game.fly(.5,[port.x,port.y+900,port.z]);assert.ok(cutter.missionPursuit?.active);assert.ok(!game.said('stopped scanning'));
});
test('side-body: every marker carries the name of what is there, and the funeral ship keeps its place',()=>{
  const game=open('side-body','tender',{systemId:'epsilon',at:[0,2000,0],flags:{'side.body':'rite'}}),ring=game.def.nodes.tender.objective.position;
  assert.equal(view(game).placeName,'In front of Neroon’s warship');game.fly(1,ring);assert.equal(view(game).placeName,'In front of Neroon’s warship');
  game.fly(60,ring,{until:()=>game.run().node==='pass'});game.fly(1,ring);
  assert.equal(view(game).placeName,'Beside Quiet Return');const beside=off(game.ships('quiet-return')[0],game.def.nodes.pass.objective.position);assert.ok(beside>100&&beside<300,'beside her, not inside her');
  game.fly(1,view(game).position);assert.equal(game.run().node,'handover');assert.equal(view(game).placeName,'Beside Quiet Return');
  game.fly(12,view(game).position,{until:()=>game.run().node==='settle'});assert.equal(game.run().node,'settle');assert.equal(view(game).speaker.channel,'aboard');
  const claim=open('side-body','warrior',{systemId:'epsilon',at:[0,4000,0],flags:{'side.body':'claim'}});claim.fly(20,[0,4000,0]);
  assert.equal(view(claim).placeName,'Neroon’s warship');assert.ok(off(claim.ships('frigate')[0],view(claim).position)<1);
});
test('side-kindness: the marker stands in front of the dark ship, with room to stop, and both answers say who will remember',()=>{
  const game=open('side-kindness','farpoint',{systemId:'farpoint_relay'});game.fly(1);
  assert.equal(view(game).placeName,'In front of the dark ship');const away=off(game.ships('dark-ship')[0],view(game).position);assert.ok(away>150&&away<400);
  const gift=open('side-kindness','gift');gift.go('farpoint_relay',{portId:'farpoint_relay-port'});gift.fly(.1);
  const answers=missionSystemView(gift.region,gift.pilot,[gift.def],{run:gift.run()}).active.actions.filter(row=>row.action==='choose');
  assert.ok(answers.length>=2);assert.equal(new Set(answers.map(row=>row.remembers?.name)).size,1);assert.ok(answers[0].remembers);
});
test('side-pier: the dockers’ tugs lie across the pier mouth until the cutter leaves, and the vote is not given away',()=>{
  const game=open('side-pier','mouth',{systemId:'new_harbor'}),mouth=game.def.nodes.mouth.objective.position;game.fly(1);
  assert.equal(game.ships('pier-tugs').length,3);game.fly(1,mouth);assert.equal(game.run().node,'standoff');game.fly(50,mouth);
  const [cutter]=game.ships('plain-count');for(const tug of game.ships('pier-tugs')){assert.ok(off(tug,mouth)<500);assert.ok(off(tug,mouth)<off(cutter,mouth),tug.name+' is between them');}
  const {vote}=game.def.nodes;assert.doesNotMatch(vote.title+vote.text+vote.choices[0].consequence,/nobody voted|still the pier|keeps its leases/i);
  assert.match(vote.choices[0].epilogue,/Nobody voted to sign/);
});
test('side-pier: Harrow’s advice comes on arrival, and the cutter’s own words are not replaced by the stock call',()=>{
  const game=open('side-pier','annex');game.choose('petition');game.go('wayfarer',{position:away});game.fly(5);assert.ok(game.said('Go round them'));
  const [cutter]=game.ships('names-cutter');game.fly(6,()=>near(cutter,600),{until:()=>game.said('Reading your hold now')});game.fly(2,()=>near(cutter,600));
  assert.ok(game.said('Reading your hold now'));assert.ok(!game.said('Vessel on that heading'));
});
test('The Long Watch: Kell’s yacht runs for the outer marker, and a pilot who misses it is told so and can still reach the gate',()=>{
  const game=open('ranger-long-watch','kell',{systemId:'teshar_gate'}),point=game.def.nodes.screen.objective.position;game.choose('hunt');
  const yacht=()=>game.ships('kell-courtesy')[0],credits=game.pilot.account.credits;game.fly(1,point);const was=off(yacht(),point);game.fly(20,point);
  assert.ok(off(yacht(),point)>was+1200,'it runs');game.fly(180,point,{until:()=>game.run().node!=='hunt'});
  assert.equal(game.run().node,'gotAway');assert.equal(game.pilot.account.credits,credits,'no price for a man who got away');
  assert.match(view(game).text,/passed the outer marker/);
  game.go('luminous_reach',{position:game.def.nodes.gotAway.objective.position});game.fly(2);
  assert.equal(game.run().node,'jump');assert.ok(game.said('We have your copy'),'the delivery is told where it happens');assert.doesNotMatch(game.def.nodes.jump.title,/White Star/);
});
test('The Long Night: the Centauri transport waits at its marker, clear of the gate’s throat',()=>{
  const game=open('ch4-long-night','lineRun',{systemId:'narn'});game.fly(40);
  assert.equal(view(game).placeName,'Centauri transport');assert.ok(off(game.ships('line-transport')[0],game.def.nodes.lineRun.objective.position)<100);
});

test('Quiet Cargo: the clock waits for lift-off, the turning point is no arrival, and the second corsair waits for her at the next one',()=>{
  const docked=open('ranger-quiet-cargo','outbound');docked.go('luminous_reach',{portId:'luminous_reach-port'});docked.fly(300);
  assert.equal(docked.run().node,'outbound','nobody loses her on the dock');assert.equal(view(docked).timerHeld,true);assert.equal(view(docked).timerStarts,'flight');
  const game=open('ranger-quiet-cargo','outbound',{systemId:'luminous_reach'}),ward=()=>game.ships('quiet-transport')[0];
  game.fly(200,()=>near(ward()),{until:()=>game.run().node==='whisper'});game.fly(3,()=>near(ward()));
  assert.equal(ward().missionWardState,'stopped');game.choose('refuse');game.fly(14,()=>near(ward()));
  assert.ok(game.said('A ship on our flank'));assert.ok(!game.said('a second ship at this turning point'));assert.equal(game.ships('kell-second')[0].missionHostile,false);assert.ok(!game.said('We have arrived'));assert.notEqual(ward().missionWardState,'stopped','she flies on');
  const quick=open('ranger-quiet-cargo','outbound',{systemId:'luminous_reach'});quick.fly(200,()=>near(quick.ships('quiet-transport')[0]),{until:()=>quick.run().node==='whisper'});quick.choose('refuse');quick.fly(1);quick.ships('kell-raiders')[0].destroyed=true;quick.ships('kell-raiders')[0].hull=0;quick.fly(12);
  assert.ok(!quick.said('A ship on our flank'),'she calls no ship that is gone');
  quick.fly(120,()=>near(quick.ships('quiet-transport')[0]),{until:()=>quick.said('a second ship at this turning point')});
  assert.ok(quick.said('a second ship at this turning point'));assert.equal(quick.ships('kell-second')[0].missionHostile,true);assert.ok(between(quick.ships('kell-second')[0],quick.ships('quiet-transport')[0])<=2250);
});
test('a time limit on a flight that begins at a berth waits for lift-off',()=>{
  // Goods can be bought on the dock, and 2.3's battle rages whether or not the pilot is in it. The 5.1 and 5.3 runs are chases that have begun.
  const runs=new Set(['side-foundry/mine','ch2-twilight/sanctuaryBattle','ch5-tragedy/run','ch5-veil/beneath','ch5-veil/run']),open=[];
  for(const {id,nodes} of missionDefinitions)for(const [step,node] of Object.entries(nodes)){
    if(!node.timeout||node.objective.type==='choice'||node.enterOnArrival||node.clockFrom)continue;
    const leads=from=>[from.onSuccess,from.onFailure,...[from.choices,from.branches,from.failureBranches].flatMap(rows=>(rows??[]).map(row=>row.next))].includes(step);
    if(Object.values(nodes).some(from=>leads(from)&&(from.at&&from.objective.type==='choice'||['dock','deliver','smuggle','supply'].includes(from.objective.type))))open.push(id+'/'+step);
  }
  assert.deepEqual(open.filter(row=>!runs.has(row)),[]);
});
test('side-remembrance: the thief waits for lift-off, needs over a minute to the gate, and gives the case back when he is stopped',()=>{
  const chase=()=>{
    const game=open('side-remembrance','fetch');game.go('copper_exchange',{portId:'copper_exchange-port'});game.fly(60);
    assert.equal(game.run().node,'handover');game.choose('sign');game.fly(200);
    assert.equal(game.run().node,'thieves','time on the dock costs nothing');
    return game;
  };
  const idle=chase(),from=idle.driver.seconds;idle.fly(240,away,{until:()=>idle.run().node!=='thieves'});
  assert.equal(idle.run().node,'lost','a pilot who does nothing loses the case');assert.ok(idle.driver.seconds-from>60,'time to act: '+(idle.driver.seconds-from).toFixed(0)+' s');
  const quick=chase();quick.fly(20,away);const [runner]=quick.ships('runner');assert.ok(runner.speed>20,'he runs');
  runner.hull=runner.maxHull*.2;runner.disabled=true;quick.fly(1,away);
  assert.equal(quick.run().node,'return');assert.ok(quick.said('left catch is broken'));
  const names=flags=>{const s=open('side-remembrance','list',{flags});s.go('epsilon',{portId:'station'});s.fly(.1);return s.voices();};
  assert.match(names({'ch3.patronRoute':'rescue'}),/Veshal/);assert.doesNotMatch(names({'ch3.patronRoute':'salvage'}),/Veshal/);
  assert.match(names({'canon.karDeshDestroyed':true,'ch4.coopSurvivors':'half'}),/Ventari/);assert.doesNotMatch(names({'canon.karDeshDestroyed':true,'ch4.coopSurvivors':'full'}),/Ventari/);
});

test('convoy-zagros: the food flies on to the colony, not home through the gate, and the offer card asks for one hauler of the two',()=>{
  const game=open('convoy-zagros','launch',{systemId:'zagros'}),haulers=()=>game.ships('zagros-haulers');
  assert.match(JSON.stringify(buildMissionSteps(game.def)),/at least one of Convoy hauler Quiet Margin and Convoy hauler Late Tide/);
  const {name,position}=game.def.nodes[game.run().node].enter.concat(...Object.values(game.def.nodes).map(node=>node.enter??[])).find(item=>item.onward).onward;
  game.fly(320,()=>{const ship=haulers()[0];for(const foe of game.region.get('zagros').traffic)if(foe.missionHostile)foe.disabled=true;return ship?near(ship):null;},{until:()=>haulers().some(ship=>ship.missionRetiring)});
  const ship=haulers().find(row=>row.missionRetiring),gap=()=>Math.hypot(ship.x-position[0],ship.y-position[1],ship.z-position[2]),before=gap();
  assert.equal(ship.status,'Heading for '+name);game.fly(5,()=>near(ship));assert.ok(gap()<before-50,'closer to '+name+': '+Math.round(before)+' to '+Math.round(gap()));
});
test('convoy-zagros: no Centauri patrol after the blockade is lifted, and Ivanova’s recording only once she has said it',()=>{
  const {nodes}=missionDefinitions.find(def=>def.id==='convoy-zagros'),lines=(year,flags,resolved)=>[...nodes.reach.hails,...nodes.escort.hails].filter(hail=>!hail.when||testMissionPredicate(hail.when,{year,flags,resolved,completed:resolved},{history:[],groups:{}})).map(hail=>hail.text).join(' ');
  assert.match(lines(2260,{},[]),/call off the patrols/);
  const lifted=lines(2261,{'canon.zagrosBlockadeLifted':true},[]);assert.doesNotMatch(lifted,/patrols|Death Incarnate/);
  assert.match(lines(2261,{'canon.zagrosBlockadeLifted':true},['ch4-darkness-light']),/Death Incarnate/);
});
test('culture-house: both versions are a scene in Mokafa, and at Babylon 5 the clerk stamps the deeds with the cook’s boy there',()=>{
  const real=missionDefinitions.find(def=>def.id==='culture-house');
  for(const id of ['deedsDefault','deedsWitness'])assert.equal(sceneOf(real,id).kind,'landing');
  assert.doesNotMatch(real.nodes.deedsWitness.text,/details to Vir[^.]*:/,'no name tab made of a sentence');
  const game=open('culture-house','deedsDefault');game.choose('release');game.go('epsilon',{portId:'station'});
  for(let i=0;i<30&&game.run().node==='filing';i++)game.driver.step([[game.pilot,{}]]);
  assert.equal(game.run().node,'filed');game.choose('done');assert.equal(game.run().node,'acknowledge');
});
test('3.3: a ship that was protected and is crippled now asks for its cargo by the name of the button',()=>{
  const game=open('ch3-shadow-dancing','coverSorel',{systemId:'gorash'}),ship=()=>game.ships('sorel-courier')[0];
  game.fly(3,()=>near(ship()));assert.equal(ship().missionAction,undefined);
  game.disable('sorel-courier');game.fly(3,()=>near(ship()));assert.equal(game.run().node,'recoverSorelCase');
  assert.equal(ship().missionAction,'Recover');
  const {active}=missionSystemView(game.region,game.pilot,[game.def],{run:game.run(),raw:true});
  assert.match(active.instruction,/Recover shipment/);assert.match(active.objectives[0].line,/Recover shipment/);
});
// A pilot who flies straight to the marker and brakes sees the ship he is held by: ahead, a little above the nose, also when he stops 50 m too late.
test('side-body and side-kindness: a pilot who stops at the marker has the ship in front of him',()=>{
  const ahead=(from,mark,ship)=>{const way=mark.map((value,axis)=>value-from[axis]),long=Math.hypot(...way),nose=way.map(value=>value/long);
    for(const past of [-100,0,50]){const line=ship.map((value,axis)=>value-(mark[axis]+nose[axis]*past)),far=Math.hypot(...line),angle=Math.acos(line.reduce((sum,value,axis)=>sum+value*nose[axis],0)/far)*180/Math.PI;assert.ok(angle<15,past+' m past: '+angle+'°');assert.ok(far>180);}};
  const at=ship=>[ship.x,ship.y,ship.z];
  const body=open('side-body','tender',{systemId:'epsilon',at:[0,2000,0],flags:{'side.body':'rite'}});body.fly(30,[0,2000,0]);
  ahead([0,519,133],body.def.nodes.bow.objective.position,at(body.ships('neroon')[0]));
  const kind=open('side-kindness','farpoint',{systemId:'farpoint_relay'});kind.fly(1);
  ahead(gateArrival('farpoint_relay'),kind.def.nodes.dark.objective.position,at(kind.ships('dark-ship')[0]));
});
