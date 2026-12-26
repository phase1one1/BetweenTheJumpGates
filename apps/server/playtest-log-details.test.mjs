// The seat, hands, hail-reaction and spared-ship details of the play log, on real regions with real contracts, flown through the real tick.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,truncateSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createPlaytestLog,playtestLogPath} from './playtest-log.mjs';
import {definitions} from '../../packages/sim/mission-autoplay-support.mjs';
import {acceptContract} from '../../packages/sim/contract-flight-support.mjs';
import {createFlightDriver} from '../../packages/sim/mission-flight-driver.mjs';
import {createBot} from '../../packages/sim/combat-bot.mjs';
import {announceMissionHail} from '../../packages/sim/mission-hail-post.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {removePilot} from '../../packages/sim/flight.mjs';
import {simNow} from '../../packages/sim/sim-random.mjs';
import {HANDS_COLUMNS,MAX_HANDS_ROWS,createSeatBook} from '../../packages/sim/playtest-signals.mjs';

const NAMES=['Quillfeather','Marrowgate'],ACCOUNTS=['acct7731secret','acct9902secret'];
const DT=1/30;

function scene(missionId,pilots=ACCOUNTS){
  const dir=mkdtempSync(join(tmpdir(),'b5-playlog-')),env={B5_PLAYTEST_DIR:dir};
  const definition=definitions.find(entry=>entry.id===missionId);
  const game=acceptContract(definition,{pilots,loadout:'frazi-retrofit'});
  game.crew.forEach((pilot,i)=>{pilot.name=NAMES[i];});
  for(const mate of game.crew.slice(1))assert.ok(game.order({action:'helpAndTrack'},mate),game.region.missionGraph.notice);
  const log=createPlaytestLog({env,definitions,warn:message=>assert.fail(message)});
  const driver=createFlightDriver(game.region,game.definitions,game.crew,{afterStep:()=>log.tick(game.region,DT)});
  const read=()=>existsSync(playtestLogPath(env))?readFileSync(playtestLogPath(env),'utf8').trim().split('\n').map(text=>JSON.parse(text)):[];
  return {...game,dir,env,log,driver,read,clean:()=>rmSync(dir,{recursive:true,force:true})};
}
const ship=(game,group,n=0)=>game.ships(group)[n];
function put(game,pilot,target,distance){
  const world=game.region.get(game.run().groups.haulers?.systemId??locate(game.region,pilot.id).systemId),from=locate(game.region,pilot.id);
  if(from!==world){from.pilots.delete(pilot.id);world.pilots.set(pilot.id,pilot);}
  Object.assign(pilot,{docked:false,jump:undefined,x:target.x,y:target.y,z:target.z-distance,yaw:0,pitch:0,roll:0,speed:0,vx:0,vy:0,vz:0});
}
const whole=pilot=>Object.assign(pilot,{hull:pilot.maxHull,armor:pilot.maxArmor,shield:pilot.maxShield});
const private_=lines=>{const text=JSON.stringify(lines);for(const word of [...NAMES,...ACCOUNTS,'seat:'])assert.ok(!text.includes(word),'no '+word+' in the log');};
const finiteDeep=value=>typeof value==='number'?Number.isFinite(value):value&&typeof value==='object'?Object.values(value).every(finiteDeep):true;

test('two seats in one long fight, one leaving mid-fight: seats, hands, sizes and no names',{timeout:600000},()=>{
  const game=scene('contract-intercept-station-0');
  try{
    const [a,b]=game.crew;
    game.driver.step();
    const foe=ship(game,'toll-collectors');assert.ok(foe,'the raider spawned');
    put(game,a,foe,250);put(game,b,foe,350);
    const spot={x:foe.x,y:foe.y,z:foe.z};
    // Too much hull to die: the run stays open for as long as the fight is wanted.
    Object.assign(foe,{maxHull:1e6,hull:1e6});
    // Everyone is held on their marks and nobody dies, so the fight lasts exactly as long as the triggers are held.
    const fly=(seconds,crew)=>{for(let i=0;i<seconds*30;i++){
      crew.forEach(whole);Object.assign(foe,spot,{speed:0,vx:0,vy:0,vz:0});
      for(const pilot of crew){const first=pilot===a,side=first?8:-8,back=first?250:350;Object.assign(pilot,{x:spot.x+side,y:spot.y,z:spot.z-back,yaw:Math.atan2(-side,back),pitch:0,speed:0,vx:0,vy:0,vz:0});}
      // The stick is pushed for half a second in every three; the rest of the time the guns stay on.
      game.driver.step(crew.map(pilot=>[pilot,{fire:true,turn:i%90<15?.5:0,pdTarget:'traffic:'+foe.id}]));
    }};
    fly(20,[a,b]);
    removePilot(locate(game.region,b.id),b.id);
    fly(45,[a]);
    for(let i=0;i<330;i++){whole(a);foe.x=a.x+9e4;game.driver.step([[a,{}]]);}// out of reach and quiet: the fight closes
    const lines=game.read(),fights=lines.filter(line=>line.kind==='combat');
    private_(lines);assert.ok(lines.every(finiteDeep));
    assert.deepEqual([...new Set(fights.map(line=>line.seat))].sort(),[1,2]);
    for(const fight of fights){
      assert.equal(fight.seatBy,'session');assert.equal(fight.hands.every,.5);assert.deepEqual(fight.hands.columns,HANDS_COLUMNS);
      assert.ok(fight.hands.rows.length<=MAX_HANDS_ROWS&&fight.hands.rows.every(row=>row.length===HANDS_COLUMNS.length&&row.every(value=>value===null||Number.isInteger(value))));
    }
    const long=fights.filter(line=>line.seat===1).sort((x,y)=>y.seconds-x.seconds)[0],gone=fights.find(line=>line.seat===2);
    assert.ok(long.seconds>=60&&long.hands.rows.length===MAX_HANDS_ROWS&&long.hands.cut===true,'capped: '+JSON.stringify(fights.map(f=>[f.seat,f.seconds,f.hands.rows.length,f.died,f.cause])));
    assert.ok(gone.seconds<=21&&gone.hands.rows.length<=42&&!gone.hands.cut,'the leaver: '+gone.seconds);
    assert.equal(long.others.count,1,'the other pilot flew here too');assert.equal(gone.others.count,1);
    const column=name=>long.hands.rows.map(row=>row[HANDS_COLUMNS.indexOf(name)]);
    for(const [name,used] of [['keys',v=>v&8],['range',v=>v>0],['off',v=>v!==null],['turn',v=>v!==0]])assert.ok(column(name).some(used),name+' '+JSON.stringify({enemies:long.enemies,weapons:long.weapons,taken:long.taken,foe:[foe.hullId,foe.hull,foe.shield,foe.missionHostile,foe.destroyed],rows:long.hands.rows.slice(0,6)}));
    console.log('60 s fight line bytes',JSON.stringify(long).length,'hands bytes',JSON.stringify(long.hands).length);
    console.log('example',JSON.stringify({...long,hands:{...long.hands,rows:long.hands.rows.slice(0,3)}}));
    assert.ok(JSON.stringify(long.hands).length<6000);
    // The run ends: its line lists the seats that flew it.
    assert.ok(game.order({action:'abandon'},a),game.region.missionGraph.notice+' '+game.run().stage);
    for(let i=0;i<60;i++)game.driver.step();
    const mission=game.read().find(line=>!line.kind);
    assert.ok(mission,JSON.stringify([game.run().stage,game.read().map(line=>line.kind??line.outcome)]));
    assert.deepEqual(mission.seats,[1,2]);private_(game.read());
  }finally{game.clean();}
});

test('whom the enemies are after: the pilot they chase and the one they leave alone',{timeout:300000},()=>{
  const game=scene('contract-intercept-station-0');
  try{
    const [a,b]=game.crew;
    game.driver.step();
    const foe=ship(game,'toll-collectors');
    Object.assign(foe,{maxHull:1e6,hull:1e6});
    // Seat 1 fights alone for ten seconds, then seat 2 hits the same raider from far behind it. Who the raider is after is the raider's own choice.
    const after={[a.id]:0,[b.id]:0};
    const steps=(seconds,crew)=>{for(let i=0;i<seconds*30;i++){
      for(const pilot of game.crew)whole(pilot);
      Object.assign(a,{x:foe.x,y:foe.y,z:foe.z-400,yaw:0,pitch:0,speed:0,vx:0,vy:0,vz:0});Object.assign(b,{x:foe.x,y:foe.y,z:foe.z+(crew.includes(b)?400:30000),yaw:Math.PI,pitch:0,speed:0,vx:0,vy:0,vz:0});
      game.driver.step(crew.map(pilot=>[pilot,{fire:true,pdTarget:'traffic:'+foe.id}]));
      const chased=foe.npcTarget??foe.aggressor;if(chased in after)after[chased]++;
    }};
    put(game,a,foe,400);put(game,b,foe,30000);
    steps(10,[a]);
    assert.ok(after[a.id]>200&&after[b.id]===0,'the raider answers the one who shoots: '+JSON.stringify(Object.values(after)));
    steps(4,[a,b]);
    foe.x+=9e4;for(let i=0;i<330;i++){for(const pilot of game.crew)whole(pilot);game.driver.step([]);}
    const fights=game.read().filter(line=>line.kind==='combat'),[one,two]=[1,2].map(seat=>fights.find(line=>line.seat===seat)),row=fight=>fight.enemies.find(enemy=>enemy.hull===foe.hullId);
    console.log('on you',JSON.stringify(fights.map(line=>[line.seat,line.seconds,line.others,line.enemies])));
    const total=after[a.id]+after[b.id];
    assert.ok(Math.abs(row(one).onYou-100*after[a.id]/total)<=12,'seat 1: '+row(one).onYou+' of '+100*after[a.id]/total);
    assert.ok(after[b.id]>0&&row(two).onYou>=60,'the raider turned on seat 2: '+row(two).onYou);
    assert.ok(!('seen' in row(one)));private_(fights);
  }finally{game.clean();}
});

test('a mission hail: the first change of target, heading and trigger, per pilot, and a pilot who leaves',{timeout:300000},()=>{
  const game=scene('contract-intercept-station-0');
  try{
    const [a,b]=game.crew;
    game.driver.step();
    const hauler=ship(game,'haulers');
    put(game,a,hauler,5000);put(game,b,hauler,5200);
    const steps=(n,controls)=>{for(let i=0;i<n;i++)game.driver.step(game.crew.filter(p=>locate(game.region,p.id)).map(p=>[p,controls(p,i)]));};
    steps(30,()=>({}));
    const before=game.read().length,system=locate(game.region,a.id).systemId;
    announceMissionHail(game.run(),'order',NAMES[0],'Words that must not be logged',system,[a,b],simNow(game.region));
    steps(60,()=>({}));
    steps(30,p=>p===a?{pdTarget:'traffic:'+hauler.id,fire:true}:{});
    steps(60,p=>p===a?{pdTarget:'traffic:'+hauler.id,turn:1}:{});
    removePilot(locate(game.region,b.id),b.id);
    steps(600,()=>({}));
    const rows=game.read().slice(before).filter(line=>line.kind==='hail'&&line.hail==='order');
    assert.equal(rows.length,2,JSON.stringify(rows));
    const first=rows.find(row=>row.seat===1),second=rows.find(row=>row.seat===2);
    assert.equal(first.mission.id,'contract-intercept-station-0');assert.equal(first.mission.node,'intercept');
    assert.ok(first.target>=1.9&&first.target<=2.2,'target '+first.target);
    assert.ok(first.trigger>=1.9&&first.trigger<=2.2,'trigger '+first.trigger);
    assert.ok(first.course>2.9&&first.course<6,'course '+first.course);
    assert.equal(first.within,true);assert.equal(first.shown,20);assert.equal(first.state,0);
    assert.deepEqual([second.target,second.course,second.trigger,second.within],[null,null,null,false]);
    assert.ok(!JSON.stringify(rows).includes('Words'));private_(game.read());
  }finally{game.clean();}
});

test('shots after a ship wanted alive is disabled',{timeout:300000},()=>{
  const game=scene('contract-recovery-station-0-private',[ACCOUNTS[0]]);
  try{
    const [a]=game.crew;
    game.driver.step();
    const node=game.run().definitionSnapshot.nodes[game.run().node],prize=ship(game,node.objective.group);
    assert.equal(node.objective.type,'disable');
    const system=game.run().groups[node.objective.group].systemId,from=locate(game.region,a.id);
    if(from.systemId!==system){from.pilots.delete(a.id);game.region.get(system).pilots.set(a.id,a);}
    put(game,a,prize,500);
    Object.assign(prize,{shield:0,armor:0,hull:prize.maxHull*.22,maxShield:0});
    const shoot=target=>{whole(a);game.driver.step([[a,{fire:true,pdTarget:'traffic:'+target.id}]]);};
    const hold=target=>{Object.assign(a,{x:target.x,y:target.y,z:target.z-500,yaw:0,pitch:0,speed:0,vx:0,vy:0,vz:0});};
    for(let i=0;i<600&&!prize.disabled;i++){hold(prize);prize.shield=0;shoot(prize);}
    assert.equal(prize.disabled,true,'disabled by real fire');
    // The pilot keeps firing for a second and a half into a screen that holds, then lets it down and finishes the ship.
    Object.assign(prize,{maxShield:1e6,shield:1e6});
    for(let i=0;i<45;i++){hold(prize);shoot(prize);}
    Object.assign(prize,{maxShield:0,shield:0});
    for(let i=0;i<150&&!prize.destroyed;i++){hold(prize);prize.shield=0;shoot(prize);}
    assert.equal(prize.destroyed,true,'destroyed by real fire');
    for(let i=0;i<330;i++){whole(a);game.driver.step([[a,{}]]);}
    const fight=game.read().find(line=>line.kind==='combat');
    assert.ok(fight?.spared,JSON.stringify(game.read()));
    const [row]=fight.spared;
    assert.deepEqual(Object.keys(row),['after','shots','lost']);
    assert.ok(row.shots>0&&row.after>0&&row.after<=3,JSON.stringify(row));assert.equal(row.lost,true);
    private_(game.read());
  }finally{game.clean();}
});

test('a file over 60 MB keeps the fight but not its hands; old and new lines summarize together',{timeout:300000},()=>{
  const game=scene('contract-intercept-station-0',[ACCOUNTS[0]]);
  try{
    const [a]=game.crew,bot=createBot();
    game.driver.step();
    const foe=ship(game,'toll-collectors');put(game,a,foe,600);
    const file=playtestLogPath(game.env);
    writeFileSync(file,'');truncateSync(file,61*1024*1024);
    for(let i=0;i<150;i++){whole(a);game.driver.step([[a,bot.step(a,{hostiles:[foe],dt:DT})]]);}
    removePilot(locate(game.region,a.id),a.id);game.driver.step();
    const tail=readFileSync(file).subarray(61*1024*1024).toString().trim().split('\n').map(text=>JSON.parse(text));
    const fight=tail.find(line=>line.kind==='combat');
    assert.ok(fight&&fight.handsDropped===true&&!('hands' in fight)&&fight.seat===1);
    assert.equal(fight.others.count,0,'nobody else in the system');
    // Lines written before these details, beside new ones.
    const old={time:'2026-12-01T10:00:00Z',missionId:'demo',outcome:'success',nodes:[]},{seat,seatBy,handsDropped,...oldFight}=fight;
    const mixed=join(game.dir,'mixed.jsonl');
    writeFileSync(mixed,[old,oldFight,fight,{kind:'hail',seat:1,hail:'x'},{...old,seats:[1],seatBy:'session'}].map(line=>JSON.stringify(line)).join('\n'));
    const out=execFileSync(process.execPath,[fileURLToPath(new URL('../../tools/reports/playtest-summary.mjs',import.meta.url)),mixed]).toString();
    assert.match(out,/playtest log: 2 runs/);assert.match(out,/combat: 2 fights/);
  }finally{game.clean();}
});

test('a seat is kept through a rejoin and there are never more than four',()=>{
  const seats=createSeatBook(),pilot=id=>({id,legalId:'seat:'+id});
  assert.deepEqual(['a','b','a','c','d'].map(id=>seats.of(pilot(id))),[1,2,1,3,4]);
  assert.equal(seats.of(pilot('e')),2,'the one unseen longest gives up its number');
  assert.equal(seats.size(),4);
});
