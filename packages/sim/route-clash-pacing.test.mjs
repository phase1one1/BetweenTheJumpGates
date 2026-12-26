import test from 'node:test';
import assert from 'node:assert/strict';
import {AIMERS,createHumanPilot,rng} from './aim-assist-eval.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {resolvePilotLoadoutSafe} from './flight-content.mjs';
import {arrivalPose,runHeading} from './gate-run.mjs';
import {gateSlots} from './jump-timing.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {worldRegions} from './world-region.mjs';

const dt=1/30;
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const alive=ship=>!ship.destroyed&&!ship.disabled&&!ship.retreating&&!ship.withdrawal;

function convoyFlight(mode,{systemId='gthar_approach',year=2259,seed=7,delay=20,selectTarget=false}={}){
  const world=createWorld(systemId),region=new Map([[world.systemId,world]]);
  let elapsed=0;
  region.clock=world.clock=()=>elapsed*1000;
  region.missionGraph={year,flags:{},resolved:[]};
  worldRegions.set(world,region);
  seedSimRandom(world,seed);
  stampWorldWar(world,year,region.missionGraph.flags,false);
  addPilot(world,'w','Witness');
  const pilot=world.pilots.get('w'),port=world.sites.find(site=>site.kind==='port'&&!site.surface);
  const emergence=arrivalPose(world.gate,...gateSlots[0],1),heading=runHeading(emergence,port);
  const speed=75,flat=speed*Math.cos(heading.pitch);
  Object.assign(pilot,emergence,heading,{docked:false,portId:undefined,speed,
    vx:flat*Math.sin(heading.yaw),vy:speed*Math.sin(heading.pitch),vz:flat*Math.cos(heading.yaw)});
  const aimer=createHumanPilot({aimer:AIMERS.near,random:rng(seed),mount:resolvePilotLoadoutSafe(pilot).primary});
  let openAt,firstHit,firstReply,convoy,fired=false,viewTicks=0;
  for(let i=0;i<45/dt;i++){
    elapsed=i*dt;
    const clash=world.clash,live=clash?.phase==='live'&&clash.endedAt===null;
    const waves=live?clash.waveIds.map(id=>world.fleetWaves.find(wave=>wave.id===id)):[];
    const pursuer=waves[0]?.members.find(alive);
    const target=mode==='aid'&&elapsed-openAt>=delay?pursuer:null;
    const passing=mode==='pass';
    const aim=!passing&&openAt!==undefined?(pursuer??clash.center??port):port;
    const d=range(pilot,aim),heading=runHeading(pilot,aim),stop=passing?240:1150;
    const input=target?aimer.step(pilot,target,elapsed,dt):{
      turn:angle(heading.yaw-pilot.yaw)*5,look:(heading.pitch-pilot.pitch)*5,
      thrust:d>stop+150?.8:0,brake:d<stop+150,interact:passing&&d<350&&pilot.speed<45&&i%6===0,
    };
    if(target&&selectTarget)input.pdTarget='traffic:'+target.id;
    fired||=input.fire===true;
    setInput(world,pilot.id,{seq:i,...input});
    tick(world,dt);
    const hail=pilot.encounterHail;
    if(hail?.id.endsWith('-open'))openAt??=elapsed;
    if(hail?.id.endsWith('-help'))firstReply??={elapsed,text:hail.text};

    convoy??=waves[1]?.members.find(ship=>ship.kind==='freighter');
    const ids=new Set(waves.flatMap(wave=>wave.members.map(ship=>ship.id)));
    if(world.impacts.some(impact=>impact.tick===world.tick&&impact.ownerId===pilot.id&&ids.has(impact.targetId)))firstHit??=elapsed;
    const cosPitch=Math.cos(pilot.pitch),nose=[Math.sin(pilot.yaw)*cosPitch,Math.sin(pilot.pitch),Math.cos(pilot.yaw)*cosPitch];
    if(world.shots.some(shot=>{
      if(!ids.has(shot.ownerId)||!ids.has(shot.npcTrafficVictim??shot.victimId??shot.lockId))return false;
      const r=range(shot,pilot);
      const ahead=(shot.x-pilot.x)*nose[0]+(shot.y-pilot.y)*nose[1]+(shot.z-pilot.z)*nose[2];
      return r<=3000&&ahead>=r*Math.SQRT1_2;
    }))viewTicks++;
    if(pilot.docked||pilot.disabled||convoy?.disabled||convoy?.departed)break;
  }
  return {world,pilot,openAt,firstHit,firstReply,convoy,fired,viewSeconds:viewTicks*dt};
}

test('a starter pilot who takes twenty seconds to decide can still change the convoy outcome',()=>{
  const watched=convoyFlight('watch');
  const helped=convoyFlight('aid');
  assert.ok(watched.convoy.disabled&&!watched.convoy.departed,'the freighter goes down under the pursuer’s fire');
  assert.ok(watched.viewSeconds>=10,'following the battle gives the pilot time to see it');
  assert.ok(helped.firstHit>=helped.openAt+20&&helped.firstHit<helped.openAt+30);
  assert.equal(helped.convoy.departed,true,'support diverts the pursuer and the freighter reaches the gate');
  assert.equal(helped.pilot.hull,helped.pilot.maxHull);
  assert.equal(helped.pilot.account.localHeat?.[helped.world.systemId]??0,0);
});

test('a late Meridian hit at Proxima gets a personal response during the actual flight',t=>{
  const {world,openAt,firstHit,firstReply}=convoyFlight('aid',{systemId:'proxima',year:2258,seed:7,selectTarget:true});
  assert.equal(world.clash.row,'commerce-raid');
  t.diagnostic(JSON.stringify({openAt,firstHit,firstReply}));
  assert.ok(firstHit>=openAt+20);
  assert.ok(firstReply?.elapsed-firstHit<1.5);
  assert.doesNotMatch(firstReply.text,/standing|credit|victory|\+2/i);
});

test('the matched gate arrival can fly straight to port without joining the evacuation battle',()=>{
  const {world,pilot,openAt,fired}=convoyFlight('pass');
  assert.equal(world.clash.row,'evacuation-flight');
  assert.ok(Number.isFinite(openAt)&&pilot.docked);
  assert.equal(fired,false);
  assert.equal(pilot.hull,pilot.maxHull);
  assert.equal(pilot.account.encounterHistory,undefined);
  assert.ok(world.fleetWaves.filter(wave=>wave.clashId!==undefined)
    .every(wave=>wave.members.every(ship=>ship.aggressor!==pilot.id)));
});
