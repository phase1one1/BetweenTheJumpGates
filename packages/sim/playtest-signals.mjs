// Extra flight details for the local play log, so a test pilot can be compared with people: the seat number, the pilot's hands during a fight,
// the reaction to a mission hail and the shots fired at a ship wanted alive after it is disabled. A pure observer: it only reads worlds and
// runs, draws no random numbers, and its state lives only here. Keys that identify a pilot stay in memory and are never returned.
import {worldsOf} from './hyperspace.mjs';
import {simNow} from './sim-random.mjs';
import {missionRunHails} from './mission-hails.mjs';
import {missionPilotKey,findMissionEntities} from './mission-entities.mjs';
import {noseAngle} from './pilot-attention.mjs';

export const SEATS=4;
export const HANDS_STEP=.5,MAX_HANDS_ROWS=120;
export const HANDS_COLUMNS=['turn','look','thrust','strafe','lift','keys','range','off','frame','shield'];
export const TRIGGER_KEY=8,SECOND_TRIGGER_KEY=16;
export const MAX_SPARED=4,SPARED_SHOT_SECONDS=3,SPARED_LOST_SECONDS=10,SPARED_AIM_DEGREES=10,SPARED_AIM_RANGE=4000,BEAM_SHOT_SECONDS=.5;
export const COURSE_DEGREES=25,HAIL_REACTION_SECONDS=12,TRIGGER_HOLD_SECONDS=.5,MAX_PENDING_HAILS=4,MAX_SEEN_HAILS=2000;

const DEGREES=180/Math.PI;
const finite=value=>Number.isFinite(value)?value:0;
const tenth=value=>Math.round(finite(value)*10)/10;
const whole=value=>Number.isFinite(value)?Math.round(value):null;
const percent=(value,of=1)=>of>0&&Number.isFinite(value)?Math.round(100*value/of):null;
const gone=ship=>ship.destroyed||ship.hull<=0;
const nose=ship=>{const yaw=finite(ship.yaw),pitch=finite(ship.pitch);return [Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];};
const degreesBetween=(a,b)=>Math.acos(Math.max(-1,Math.min(1,a[0]*b[0]+a[1]*b[1]+a[2]*b[2])))*DEGREES;

// A pilot's seat: 1 to SEATS in order of first joining since the host started. A further pilot takes the number of the one unseen for longest.
export function createSeatBook(){
  const book=new Map();
  let turn=0;
  return {
    of(pilot){
      const key=missionPilotKey(pilot);
      let row=book.get(key);
      if(!row){
        let seat=null;
        for(let n=1;n<=SEATS&&seat===null;n++)if(![...book.values()].some(other=>other.seat===n))seat=n;
        if(seat===null){const [oldest,other]=[...book].sort((a,b)=>a[1].seen-b[1].seen)[0];book.delete(oldest);seat=other.seat;}
        book.set(key,row={seat,seen:0});
      }
      row.seen=++turn;
      return row.seat;
    },
    get:key=>book.get(key)?.seat??null,
    size:()=>book.size
  };
}

// ---- per fight: hands, and shots at a disabled ship wanted alive ----
export function createFightDetail(start){
  return {start,next:start,rows:[],cut:false,strafe:0,lift:0,namedAt:start,watched:new Map(),spared:new Map()};
}
const larger=(a,b)=>Math.abs(finite(b))>Math.abs(a)?finite(b):a;

// Called every tick. `target()` gives {ship,range} for the ship the movement block measures its range to; it is only asked when a row is due.
export function stepHands(detail,pilot,clock,target){
  const input=pilot.input??{};
  // A short sidestep must not fall between two rows: the largest since the last one.
  detail.strafe=larger(detail.strafe,input.strafe);detail.lift=larger(detail.lift,input.lift);
  if(clock<detail.next-1e-6)return;
  detail.next+=HANDS_STEP;
  const strafe=detail.strafe,lift=detail.lift;
  detail.strafe=detail.lift=0;
  if(detail.rows.length>=MAX_HANDS_ROWS){detail.cut=true;return;}
  const {ship,range}=target();
  detail.rows.push([percent(input.turn),percent(input.look),percent(input.thrust),percent(strafe),percent(lift),
    (input.fire===true?TRIGGER_KEY:0)+(input.kinetic===true?SECOND_TRIGGER_KEY:0),
    Number.isFinite(range)?Math.round(range/10)*10:null,ship?whole(noseAngle(pilot,ship)*DEGREES):null,
    percent((pilot.hull??0)+(pilot.armor??0),(pilot.maxHull??0)+(pilot.maxArmor??0)),percent(pilot.shield??0,pilot.maxShield??0)]);
}

// Ships a `disable` or `board` objective of the run's node names: the ships wanted alive.
function namedShips(region,run){
  const groups=new Set();
  const walk=(item,depth)=>{
    if(!item||typeof item!=='object'||depth>6)return;
    if((item.type==='disable'||item.type==='board')&&item.group)groups.add(item.group);
    for(const value of Object.values(item))for(const child of Array.isArray(value)?value:[value])walk(child,depth+1);
  };
  walk(run?.definitionSnapshot?.nodes?.[run.node]?.objective,0);
  const ships=[];
  for(const group of groups){try{ships.push(...findMissionEntities(region,run,group));}catch{/* a missing system names no ship */}}
  return ships.slice(0,16);
}

// Called every tick of a fight. For each ship the step wants alive: the pilot's shots at it in the SPARED_SHOT_SECONDS after it is disabled, and
// whether it was destroyed afterwards. `mine` holds the pilot's own new shots, live beams and impacts.
export function stepSpared(detail,{region,pilot,run,mine,clock,dt}){
  const selected=String(pilot.input?.pdTarget??'');
  for(const row of detail.spared.values()){
    const since=clock-row.from;
    if(since<=SPARED_LOST_SECONDS+1e-6&&row.ship.destroyed)row.lost=true;
    if(since>SPARED_SHOT_SECONDS+1e-6||!mine.fired.length&&!mine.beams.length)continue;
    const atIt=mine.impacts.some(impact=>impact.targetId===row.ship.id)||selected.endsWith(':'+row.ship.id)||
      Math.hypot(row.ship.x-pilot.x,row.ship.y-pilot.y,(row.ship.z??0)-(pilot.z??0))<=SPARED_AIM_RANGE&&noseAngle(pilot,row.ship)*DEGREES<=SPARED_AIM_DEGREES;
    if(!atIt)continue;
    row.shots+=mine.fired.length;
    if(mine.beams.length){row.beam+=dt;while(row.beam>1e-6){row.shots++;row.beam-=BEAM_SHOT_SECONDS;}}
    row.after=since;
  }
  // The step's ships are looked up twice a second; one already disabled when first seen starts no row.
  if(clock>=detail.namedAt){
    detail.namedAt=clock+HANDS_STEP;
    for(const ship of run?namedShips(region,run):[])if(!detail.watched.has(ship.id)&&detail.watched.size<64)detail.watched.set(ship.id,{ship,disabled:ship.disabled===true});
  }
  for(const [id,was] of detail.watched){
    if(detail.spared.size>=MAX_SPARED)break;
    if(!was.disabled&&was.ship.disabled===true&&!detail.spared.has(id))detail.spared.set(id,{ship:was.ship,from:clock,after:0,shots:0,beam:0,lost:false});
  }
}

// The fields of a finished fight's line. `seconds` drops the rows of the quiet tail that closed the fight.
export function fightDetailLine(detail,seconds){
  return {hands:{every:HANDS_STEP,columns:HANDS_COLUMNS,rows:detail.rows.slice(0,Math.floor(seconds/HANDS_STEP+1e-6)+1),...(detail.cut&&{cut:true})},
    ...(detail.spared.size&&{spared:[...detail.spared.values()].map(row=>({after:tenth(row.after),shots:row.shots,lost:row.lost}))})};
}

// ---- reaction to a mission hail ----
// sample(region,dt) each tick; take() returns finished rows:
//   {seat,mission:{id,node,version},hail,target,course,trigger,shown,within,state}
// target, course and trigger are seconds to the first change (null: none in HAIL_REACTION_SECONDS); shown is how long the hail stays up and
// within whether any of the three happened inside that time. state is 1 when the pilot was in a fight as the hail came.
export function createHailWatch({seats,inFight=()=>false}){
  const seen=new Set(),pending=new Map(),done=[];// pending: pilot session id -> rows waiting for a reaction
  let clock=0;
  const trigger=pilot=>({fire:pilot.input?.fire===true,kinetic:pilot.input?.kinetic===true});
  function finish(row){
    const limit=value=>value===null||value>HAIL_REACTION_SECONDS+1e-6?null:tenth(value);
    done.push({seat:row.seat,mission:row.mission,hail:row.hail,target:limit(row.target),course:limit(row.course),trigger:limit(row.trigger),
      shown:tenth(row.shown),within:[row.target,row.course,row.trigger].some(value=>value!==null&&value<=row.shown),state:row.state});
  }
  function arrive(region,pilot,system,run,event){
    const shown=Math.min(120,(event.expiresAt-simNow(region))/1000);
    if(!(shown>0))return;
    const rest=String(event.id).slice(String(run.id).length+1),parts=rest.split(':');
    const stepped=parts.length>1&&!!run.definitionSnapshot?.nodes?.[parts[0]];
    const rows=pending.get(pilot.id)??[];pending.set(pilot.id,rows);
    if(rows.length>=MAX_PENDING_HAILS)finish(rows.shift());
    rows.push({seat:seats.of(pilot),mission:{id:String(run.definitionId??'').slice(0,96),node:String(stepped?parts[0]:run.node??'').slice(0,64),version:finite(run.definitionVersion??0)},
      hail:(stepped?parts.slice(1).join(':'):rest).slice(0,60),shown,from:clock,system,state:inFight(pilot.id)?1:0,
      selected:pilot.input?.pdTarget??'',nose:nose(pilot),held:trigger(pilot),changed:{},target:null,course:null,trigger:null});
  }
  // Updates one waiting row from the pilot's controls.
  function react(row,pilot){
    const since=clock-row.from,input=pilot.input??{};
    if(row.target===null&&(input.pdTarget??'')!==row.selected)row.target=since;
    // The gate and trade helms turn the ship themselves.
    if(row.course===null&&!pilot.gateHelm&&!pilot.tradeHelm&&degreesBetween(row.nose,nose(pilot))>COURSE_DEGREES)row.course=since;
    // A trigger pressed or let go, and left that way for TRIGGER_HOLD_SECONDS; the time is when it changed.
    const held=trigger(pilot);
    for(const key of ['fire','kinetic']){
      if(held[key]===row.held[key])delete row.changed[key];
      else{row.changed[key]??=since;if(row.trigger===null&&since-row.changed[key]>=TRIGGER_HOLD_SECONDS-1e-6)row.trigger=row.changed[key];}
    }
  }
  return {
    sample(region,dt){
      clock+=dt;
      const present=new Map();
      for(const world of worldsOf(region))for(const pilot of world.pilots?.values?.()??[]){
        if(!pilot.account||pilot.docked)continue;
        present.set(pilot.id,{pilot,system:world.systemId});
        for(const {run,event} of missionRunHails(region,pilot)){
          const key=event.id+'@'+event.expiresAt+'|'+pilot.id;
          if(event.logOnly||seen.has(key))continue;
          seen.add(key);
          if(seen.size>MAX_SEEN_HAILS)seen.delete(seen.values().next().value);
          arrive(region,pilot,world.systemId,run,event);
        }
      }
      for(const [id,rows] of pending){
        const here=present.get(id);
        const open=rows.filter(row=>{
          // Docking, leaving the system or leaving the game ends the watch with what has been seen.
          if(!here||here.system!==row.system||here.pilot.hull<=0){finish(row);return false;}
          if(clock>row.from)react(row,here.pilot);
          if(clock-row.from>=Math.max(HAIL_REACTION_SECONDS,row.shown)-1e-6){finish(row);return false;}
          return true;
        });
        if(open.length)pending.set(id,open);else pending.delete(id);
      }
    },
    take(){return done.splice(0);},
    _pending:pending,_seen:seen
  };
}
