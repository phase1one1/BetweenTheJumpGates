// Flight styles and evasion (npc-maneuver.mjs), through the real mission spawn, the real mover and the real mission system.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {weapons} from './flight-content.mjs';
import {applyHit} from './combat-strike.mjs';
import {moveAlertTraffic} from './flight-traffic.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from './mission-scenarios.mjs';
import {advanceMissionSystem,missionOrder} from './mission-system.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {place,newRegion} from './mission-autoplay-support.mjs';
import {npcLimits} from './npc-performance.mjs';
import {launchRaider,advanceRaiders} from './raider-encounters.mjs';
import {BENCH_ORIGIN as O} from './aim-assist-eval.mjs';

const DT=1/30,gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const HULL={narn:'frazi',centauri:'sentri',minbari:'nial',earth:'starfury',outlaw:'starfury',shadow:'shadow-fighter'};

// Real spawns against one pilot in open space. The pilot flies wherever `fly` puts it.
function arena(faction,{tier='standard',count=1,range=1200,runId='m',flightStyle,hullId=HULL[faction]}={}){
  const region=createRegion(),world=region.get('epsilon');world.traffic=[];world.ambientTraffic=[];world.targets=[];
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:O.x,y:O.y,z:O.z,vx:0,vy:0,vz:0,yaw:Math.PI,pitch:0,docked:false,portId:null,legalId:'seat:p'});// nose away from the spawn
  const run={id:runId,stage:'active',title:'Styles',members:[{id:'seat:p'}],groups:{},receipts:[]};
  applyMissionEffect(region,{},run,{type:'spawn',group:'g',systemId:'epsilon',position:[O.x,O.y,O.z+range],hostile:true,
    ships:[{hullId,name:'Foe',count,faction,tier,...(flightStyle&&{flightStyle})}]},'g');
  const ships=findMissionEntities(region,run,'g');
  const step=fly=>{fly?.(pilot);moveMissionEntities(region,run,DT);world.tick++;};
  return {region,world,run,pilot,ships,step};
}
const wound=(a,ship,attackerId=a.pilot.id)=>applyHit(ship,{...weapons.pulse,damage:1},100,undefined,{world:a.world,attackerId});
const aimAt=(pilot,ship)=>{pilot.yaw=Math.atan2(ship.x-pilot.x,ship.z-pilot.z);pilot.pitch=Math.atan2(ship.y-pilot.y,Math.hypot(ship.x-pilot.x,ship.z-pilot.z));};
const slipping=ship=>ship.evade?.slip>0;
const closest=(faction,options)=>{
  const a=arena(faction,options),ship=a.ships[0];let near=Infinity;
  for(let i=0;i<30*50;i++){a.step(pilot=>{pilot.vz=100;pilot.z+=100*DT;});near=Math.min(near,gap(ship,a.pilot));}
  return near;
};

test('a hit makes a good crew slip aside within the hull limits; a green one rarely does',()=>{
  const reacted=tier=>{
    let count=0;
    for(let n=0;n<12;n++){
      const hit=arena('earth',{tier,runId:'s'+n}),calm=arena('earth',{tier,runId:'s'+n});
      for(let i=0;i<30;i++){hit.step();calm.step();}
      wound(hit,hit.ships[0]);
      let apart=0;
      for(let i=0;i<60;i++){
        const [ship]=hit.ships,{vx,vy,vz}=ship,limits=npcLimits(ship);
        hit.step();calm.step();
        assert.ok(Math.hypot(ship.vx-vx,ship.vy-vy,ship.vz-vz)<=limits.accel*DT+1e-6,'acceleration');
        assert.ok(ship.speed<=limits.speedLimit+1e-6,'speed');
        apart=Math.max(apart,gap(ship,calm.ships[0]));
      }
      if(apart>15)count++;
    }
    return count;
  };
  const green=reacted('green'),standard=reacted('standard'),elite=reacted('elite');
  assert.ok(green<=4,'green slipped '+green+' of 12');
  assert.ok(green<standard&&standard<elite,`green ${green}, standard ${standard}, elite ${elite}`);
  assert.ok(elite>=8,'elite slipped '+elite+' of 12');
});

test('fire from another NPC never sets off a slip, so battles between ships keep their balance',()=>{
  const a=arena('minbari',{tier:'champion'}),[ship]=a.ships;
  for(let i=0;i<30*20;i++){
    Object.assign(ship,{shield:ship.maxShield,armor:ship.maxArmor,hull:ship.maxHull});
    wound(a,ship,'some-npc');a.step(pilot=>{pilot.yaw=Math.atan2(pilot.x-ship.x,pilot.z-ship.z);});
    assert.ok(!slipping(ship));
  }
});

test('a wingman clipped by the pilot flies on: only a ship fighting a pilot dodges',()=>{
  const a=arena('earth',{tier:'champion'}),[foe]=a.ships;
  applyMissionEffect(a.region,{},a.run,{type:'spawn',group:'wing',systemId:'epsilon',position:[O.x,O.y,O.z+2400],hostile:false,defendGroup:'g',ships:[{hullId:'starfury',name:'Wingman',role:'support',count:1,faction:'earth',tier:'champion'}]},'wing');
  const [mate]=findMissionEntities(a.region,a.run,'wing');let fought=0;
  for(let i=0;i<30*20;i++){
    for(const ship of [mate,foe])Object.assign(ship,{shield:ship.maxShield,armor:ship.maxArmor,hull:ship.maxHull});
    Object.assign(mate,{npcTarget:foe.id,alertSeconds:60});wound(a,mate);a.step();
    if(mate.strafe)fought++;assert.ok(!slipping(mate));
  }
  assert.ok(fought>0,'it was in the fight');
});

test('evasion is a short committed move with a rest after it, however long the fire lasts',()=>{
  const a=arena('minbari',{tier:'champion'}),[ship]=a.ships;
  let slips=0,ticks=0,was=false,lastEnd=null,rest=Infinity;
  for(let i=0;i<30*40;i++){
    Object.assign(ship,{shield:ship.maxShield,armor:ship.maxArmor,hull:ship.maxHull});
    wound(a,ship);a.step();
    const now=slipping(ship);
    if(now){ticks++;if(!was){slips++;if(lastEnd!==null)rest=Math.min(rest,(i-lastEnd)/30);}}else if(was)lastEnd=i;
    was=now;
  }
  assert.ok(slips>=3,'it keeps reacting: '+slips);
  assert.ok(rest>3,'at least three seconds between slips: '+rest);
  assert.ok(ticks/(30*40)<.25,'it flies straight most of the time');
});

test('a pilot who holds the nose on a good crew makes it slip; one who looks away does not, and a Shadow never flinches',()=>{
  const slips=(faction,aim)=>{const a=arena(faction,{tier:'champion'}),[ship]=a.ships;let any=false;
    for(let i=0;i<30*20;i++){a.step(pilot=>{if(aim)aimAt(pilot,ship);else pilot.yaw=Math.atan2(pilot.x-ship.x,pilot.z-ship.z);});any||=slipping(ship);}
    return any;};
  assert.equal(slips('earth',true),true);
  assert.equal(slips('earth',false),false);
  assert.equal(slips('shadow',true),false);
});

test('a Narn closes nearer than a Centauri, and a Centauri nearer than a Minbari; a named captain can fly another style',()=>{
  const narn=closest('narn'),centauri=closest('centauri'),minbari=closest('minbari');
  assert.ok(narn<centauri&&centauri<minbari,`narn ${narn.toFixed(0)}, centauri ${centauri.toFixed(0)}, minbari ${minbari.toFixed(0)}`);
  assert.ok(closest('narn',{flightStyle:'slip'})>narn+60,'a Narn captain given the Minbari style keeps his distance');
});

test('an Earth pilot drags a pursuer past a wingman',()=>{
  let drags=0,led=0;
  for(let n=0;n<8;n++){
    const a=arena('earth',{count:4,range:1500,runId:'d'+n});
    let near=Infinity,leader=null,start=0;const nearest=()=>Math.min(...a.ships.filter(ship=>ship!==leader).map(ship=>gap(a.pilot,ship)));
    for(let i=0;i<30*60;i++){
      // The pursuer stays on the tail of the ship that is running, at the pace of a real hull.
      a.step(pilot=>{
        if(!leader){pilot.vz=100;pilot.z+=100*DT;return;}
        const chase=leader,d=gap(pilot,chase),v=d>350?230:120;
        const h=[(chase.x-pilot.x)/d,(chase.y-pilot.y)/d,(chase.z-pilot.z)/d];
        Object.assign(pilot,{vx:h[0]*v,vy:h[1]*v,vz:h[2]*v});pilot.x+=pilot.vx*DT;pilot.y+=pilot.vy*DT;pilot.z+=pilot.vz*DT;
      });
      if(!leader){leader=a.ships.find(ship=>ship.strafe?.drag>0)??null;if(leader){drags++;start=nearest();}}
      else{near=Math.min(near,nearest());if(!leader.strafe.drag)break;}
    }
    if(near<600&&near<start)led++;
  }
  assert.ok(drags>=4,'dragged in '+drags+' of 8 fights');
  assert.ok(led>=drags*.7,'the pursuer came within 600 m of a wingman in '+led+' of '+drags);
});

test('a style shapes dogfights only: runs at a ward keep the common loop',()=>{
  const run=(faction,attackGroup)=>{
    const a=arena('narn'),ward={type:'spawn',group:'ward',systemId:'epsilon',position:[O.x+9000,O.y,O.z],ships:[{hullId:'cargo',name:'Ward',count:1}],hostile:false};
    applyMissionEffect(a.region,{},a.run,ward,'ward');
    applyMissionEffect(a.region,{},a.run,{type:'spawn',group:'w',systemId:'epsilon',position:[O.x+9000,O.y,O.z+1200],hostile:true,attackGroup,ships:[{hullId:'starfury',name:'Hunter',count:1,faction}]},'w');
    const [hunter]=findMissionEntities(a.region,a.run,'w'),path=[];
    for(let i=0;i<30*20;i++){a.step();path.push(hunter.x,hunter.y,hunter.z);}
    assert.equal(hunter.npcTarget,'m:ward:0');
    return path;
  };
  assert.deepEqual(run('narn','ward'),run('minbari','ward'));
});

test('a ship ordered at a ward keeps the common loop and never slips while a pilot draws it off, unless its order names a style',()=>{
  const run=(faction,spec={})=>{
    const a=arena('narn'),ward={type:'spawn',group:'ward',systemId:'epsilon',position:[O.x+2500,O.y,O.z+900],ships:[{hullId:'cargo',name:'Ward',count:1}],hostile:false};
    applyMissionEffect(a.region,{},a.run,ward,'ward');
    applyMissionEffect(a.region,{},a.run,{type:'spawn',group:'w',systemId:'epsilon',position:[O.x,O.y,O.z+900],hostile:true,attackGroup:'ward',ships:[{hullId:'starfury',name:'Hunter',count:1,faction,...spec}]},'w');
    const [hunter]=findMissionEntities(a.region,a.run,'w'),path=[],seen=[];let slips=0;
    // The pilot has its attention, as in an escort. With evasion cleared, only the style can change the path.
    for(let i=0;i<30*20;i++){hunter.missionProvoked={id:a.pilot.id,seconds:20};if(!spec.slips)delete hunter.evade;wound(a,hunter);a.step();slips+=slipping(hunter)?1:0;Object.assign(hunter,{shield:hunter.maxShield,armor:hunter.maxArmor,hull:hunter.maxHull});if(i===60)seen.push(hunter.npcTarget,hunter.aggressor);path.push(hunter.x,hunter.y,hunter.z);}
    assert.ok(seen.includes(a.pilot.id),'it fights the pilot, not '+seen);
    if(spec.slips)return slips;
    return path;
  };
  assert.deepEqual(run('narn'),run('centauri'));
  assert.notDeepEqual(run('narn'),run('narn',{flightStyle:'slash'}));
  assert.equal(run('minbari',{slips:true,tier:'champion'}),0);
  assert.ok(run('minbari',{slips:true,tier:'champion',flightStyle:'slip'})>0);
});

test('ambient raiders run at a hull share where a navy patrol still fights',()=>{
  const world=createWorld('new_harbor');addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');Object.assign(pilot,{x:18000,y:0,z:18000,docked:false});
  launchRaider(world,pilot);
  const [raider]=world.raiders;
  raider.hull=raider.maxHull*.33;
  advanceRaiders(world,DT,moveAlertTraffic,()=>1);
  assert.equal(raider.withdrawal,'approach');
  const patrol={id:'patrol',kind:'patrol',hullId:'starfury',faction:'earth',maxHull:100,hull:33,x:pilot.x+600,y:0,z:pilot.z,aggressor:'p',alertSeconds:15};
  world.ambientTraffic.push(patrol);
  assert.ok(moveAlertTraffic(world,patrol,DT));
  assert.equal(patrol.withdrawal,undefined);
});

test('a mission raider with fleeAt runs for the gate, and its escape settles the destroy objective',()=>{
  const region=newRegion(),world=region.get('epsilon');
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1000;
  const board=generateMissionContracts('contracts-test',2258,0,{flags:{}});
  const intercept=structuredClone(board.find(def=>def.contract.variant==='intercept'&&def.contact.portId==='station'));
  intercept.contract.rankScaled=false;// the contract's own rule fails it when its marks escape: this is the general option alone
  const spawns=Object.values(intercept.nodes).flatMap(node=>node.enter??[]).filter(effect=>effect.type==='spawn'&&effect.hostile);
  assert.ok(spawns.length>0);
  for(const spawn of spawns)for(const ship of spawn.ships)Object.assign(ship,{fleeAt:.5,flightStyle:'slip'});
  validateMissionDefinitions([intercept]);
  const definitions=[...missionDefinitions,intercept];
  advanceMissionSystem(region,0,definitions);
  place(region,pilot,'epsilon',{portId:'station'});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:intercept.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1),work=region.get(intercept.contract.workSystemId);
  advanceMissionSystem(region,1,definitions);
  const raiders=()=>work.traffic.filter(ship=>ship.missionRun===run.id&&ship.fleeAt);
  assert.ok(raiders().length>0&&raiders().every(ship=>ship.flightStyle==='slip'&&!ship.missionFlees));
  for(let i=0;i<900&&run.stage==='active';i++){
    for(const ship of raiders())if(!ship.missionFleeing)Object.assign(ship,{hull:ship.maxHull*.45,shield:0,armor:0});
    advanceMissionSystem(region,1,definitions);
  }
  assert.ok(run.escaped>0,'they got away');
  assert.equal(run.stage,'success','an escaped raider does not stall the objective');
});

test('the spawn options are checked',()=>{
  const source=missionDefinitions.find(def=>Object.values(def.nodes).some(node=>(node.enter??[]).some(effect=>effect.type==='spawn'&&effect.hostile&&!effect.anchored&&effect.ships.every(ship=>!ship.invulnerable&&!ship.disabled&&!ship.withdrawAt&&!ship.jumpOutAt&&!ship.killableBy&&!ship.scriptedHullFloor))));
  const edited=fields=>{const def=structuredClone(source);
    const spawn=Object.values(def.nodes).flatMap(node=>node.enter??[]).find(effect=>effect.type==='spawn'&&effect.hostile&&!effect.anchored&&effect.ships.every(ship=>!ship.invulnerable&&!ship.disabled&&!ship.withdrawAt&&!ship.jumpOutAt&&!ship.killableBy&&!ship.scriptedHullFloor));
    Object.assign(spawn.ships[0],fields);return ()=>validateMissionDefinitions(missionDefinitions.map(row=>row===source?def:row));};
  assert.doesNotThrow(edited({fleeAt:.3,flightStyle:'press'}));
  assert.throws(edited({flightStyle:'loop'}),/flightStyle/);
  assert.throws(edited({fleeAt:2}),/fleeAt/);
  assert.throws(edited({fleeAt:.3,jumpOutAt:.3}),/fleeAt/);
});

test('the state is plain finite data: a ship saved in mid-slip flies on the same path, and one without the new fields still flies',()=>{
  const a=arena('minbari',{tier:'champion'}),b=arena('minbari',{tier:'champion'});
  for(let i=0;i<30;i++){a.step();b.step();}
  wound(a,a.ships[0]);wound(b,b.ships[0]);
  for(let i=0;i<12;i++){a.step();b.step();}
  const [ship]=b.ships;
  assert.ok(slipping(ship),'saved in mid-slip');
  for(const value of Object.values(ship.evade))assert.ok(Number.isFinite(value));
  for(const key of ['evade','strafe'])ship[key]=JSON.parse(JSON.stringify(ship[key]));
  for(let i=0;i<300;i++){a.step();b.step();}
  assert.deepEqual([ship.x,ship.y,ship.z],[a.ships[0].x,a.ships[0].y,a.ships[0].z]);
  const old=arena('narn'),[craft]=old.ships;
  craft.strafe={phase:'away',passes:1,side:1,standoff:1000,h:[0,0,1]};delete craft.evade;
  for(let i=0;i<300;i++)old.step();
  assert.ok(Number.isFinite(craft.x+craft.vx+craft.strafe.standoff));
});

test('a fighter tailed at its own speed keeps breaking instead of flying straight',()=>{
  for(const faction of ['earth','narn','centauri','minbari','outlaw','shadow']){
    const a=arena(faction),ship=a.ships[0];let breaks=0;
    for(let i=0;i<30*40;i++){
      a.step(pilot=>{// sits 150 m behind the ship, on its own course
        const v=Math.hypot(ship.vx,ship.vy,ship.vz)||1;
        Object.assign(pilot,{x:ship.x-ship.vx/v*150,y:ship.y-ship.vy/v*150,z:ship.z-ship.vz/v*150,vx:ship.vx,vy:ship.vy,vz:ship.vz});
      });
      breaks=ship.strafe?.passes??0;
    }
    assert.ok(breaks>=3,faction+' broke '+breaks+' times in 40 s');
  }
});

test('no fighter circles a pilot who sits still: every style keeps making passes',()=>{
  for(const flightStyle of ['steady','press','slash','slip','cover','pack','unflinching'])for(const hullId of ['salt-jackal','frazi','nial']){
    const a=arena('outlaw',{flightStyle,hullId,tier:'champion',range:900}),[ship]=a.ships;
    // On the circle it can neither tighten nor leave: speed over turn rate.
    const limits=npcLimits(ship),v=226;Object.assign(ship,{x:a.pilot.x+v/limits.yaw,z:a.pilot.z,vx:0,vy:0,vz:v,yaw:0});
    let last=0,longest=0,passes=0,nearest=Infinity;
    for(let i=0;i<30*60;i++){a.step();if(i>30*12)nearest=Math.min(nearest,gap(a.ships[0],a.pilot));const now=a.ships[0].strafe?.passes??0;if(now!==passes){passes=now;last=i;}longest=Math.max(longest,i-last);}
    assert.ok(longest<30*30,flightStyle+' '+hullId+' went '+(longest/30).toFixed(0)+' s without a pass');
    assert.ok(nearest<450,flightStyle+' '+hullId+' came no nearer than '+nearest.toFixed(0)+' m');
  }
});
