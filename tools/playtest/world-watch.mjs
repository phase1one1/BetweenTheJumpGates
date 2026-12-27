// What the world does around the pilot during a flight, for the rules of tools/review: who shoots and from where, which ships of a battle hang
// still, whether a detector ever notices anybody, and when the pilot had reached what a step is about. The player never sees any of it.
import {everyShip} from '../../packages/sim/flight-traffic.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {hullExtents} from '../../packages/sim/hit-volumes.mjs';
import {stationOfShooter} from '../../packages/sim/combat-strike.mjs';
import {standingDown} from '../../packages/sim/mission-stance.mjs';
import {fleetFits} from '../../packages/sim/fleet-roster.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {markRange} from './hands.mjs';
import {inTransit} from './screen.mjs';
import {leavesOf} from './mechanics.mjs';
import limits from '../review/limits.json' with {type:'json'};

const FOCAL=360/Math.tan(.88/2); // the flight camera (apps/client/scene.js) on a picture 720 pixels high
const NEAR=4000;                 // a shot this close to the pilot is one the pilot sees
const FORGET=20;                 // seconds: a shot outlives its shooter, and so does the memory of it
const MOST=40;
const radii=new Map();
export const radiusOf=ship=>{const key=ship.hullId??'';if(!radii.has(key)){let size=15;try{size=Math.max(...hullExtents(shipBoxes(ship)))||15;}catch{}radii.set(key,size);}return radii.get(key);};
const far=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
/** How many pixels wide something of this radius is at this distance. */
export const pixels=(radius,distance)=>2*radius*FOCAL/Math.max(1,distance);
const round=value=>Math.round(value*10)/10;
/** A ship that belongs in a fight: it has guns, its lights are on and it works. A wreck, a ship laid up or a freighter does not. */
export const fights=ship=>!!(ship.armed??fleetFits[ship.hullId]?.weapon)&&!ship.unlit&&!ship.disabled&&!ship.missionDerelict&&!ship.crippled&&!ship.destroyed&&!ship.missionDeparted&&ship.hull>0;

// A ship that has reached the post it was sent to and works there against the clock (a craft cutting through a hull) is busy, although it hangs still.
const atWork=(ship,node)=>!!ship.missionAnchored&&(node?.events??[]).some(event=>event.trigger?.kind==='posted'&&event.trigger.group===ship.missionGroup);
export function createWorldWatch(){
  const data={shots:[],still:[],bombed:{},detectors:{},reached:{}},known=new Map(),busy=new Set(),spans=new Map(),tally=new Map(),specks=new Map();
  let last=0,struck=0,battleAt=-99,second=-99,system='',fell='',fightFrom=null;
  const count=(kind,by,step,time,extra)=>{const key=[kind,by,step].join('|'),row=tally.get(key);
    if(row){row.shots++;row.until=round(time);if(extra.pixels!==undefined)row.pixels=Math.max(row.pixels??0,extra.pixels);return row;}
    if(tally.size>=MOST)return;const made={kind,by,step,at:round(time),until:round(time),shots:1,...extra};tally.set(key,made);data.shots.push(made);return made;};
  /** `step`: the id of the mission's step, `run`: the mission's run in the world, `node`: its definition. */
  function look({time,screen,truth,step,run,node}){
    const me=truth.state.pilots.find(row=>row.id===truth.pilotId),world=truth.region.get(truth.state.systemId);
    if(!world||!me)return;
    if(system!==truth.state.systemId){system=truth.state.systemId;last=Math.max(0,...(world.shots??[]).map(shot=>shot.id));known.clear();spans.clear();specks.clear();struck=Math.max(0,...(world.impacts??[]).map(hit=>hit.id));battleAt=-99;}
    const flying=screen.view==='flight'&&!inTransit(screen)&&!me.jump;
    const ships=everyShip(world),bodies=[...ships,...(world.targets??[]),...(world.pilots?.values?.()??[]),...(world.stations??[])];
    for(const ship of bodies)if(ship.id&&Number.isFinite(ship.x)&&!(ship.hull<=0))known.set(ship.id,{time,ship,fired:known.get(ship.id)?.fired});
    if(flying&&step){
      const row=truth.state.missionSystem?.active,detection=row?.detection;
      if(detection){const seen=data.detectors[step]??={name:detection.name,most:0,closest:Infinity,seconds:0};seen.most=Math.max(seen.most,detection.progress||0);seen.closest=Math.min(seen.closest,Math.round(detection.distance??Infinity));seen.seconds=round(seen.seconds+.2);if(detection.inside&&!detection.cover?.covered)seen.noticed=true;}
      if(data.reached[step]===undefined){
        const place=leavesOf(node?.objective).find(item=>item.position),mark=markRange(screen.marks.mission??screen.ships.find(ship=>/^Protect/.test(ship.label)));
        if(detection?.cover?detection.cover.covered:/Observing|recording|\bscanning\b/i.test(screen.line('flightObserve')+screen.line('missionChecklist'))||mark<=Math.max(150,Math.min(900,place?.radius??600)))data.reached[step]=round(time);
      }
    }
    // Shots. The first look at a new one tells who fired it.
    let newest=last;
    for(const shot of world.shots??[]){
      if(!(shot.id>last))continue;newest=Math.max(newest,shot.id);
      // The guns of a station fire under names of their own; the station is what the player sees shooting.
      const port=stationOfShooter(shot.ownerId),from=known.get(shot.ownerId)??(port&&world.sites?.some(site=>site.id===port)?{time,ship:null}:undefined);
      if(from&&!from.ship){battleAt=time;continue;}
      if(from){from.fired=time;if(shot.ownerId!==truth.pilotId&&(from.ship.missionRun===run?.id||far(shot,me)<=NEAR))battleAt=time;}
      if(!flying||!step||shot.ownerId===truth.pilotId||far(shot,me)>NEAR)continue;
      if(!from||time-from.time>FORGET)count('nobody',String(shot.ownerId??'nobody'),step,time,{weapon:shot.weaponId});
      else{const size=pixels(radiusOf(from.ship),far(from.ship,me));if(size<limits.seenPixels)specks.set(shot.ownerId,count('unseen',from.ship.name??shot.ownerId,step,time,{weapon:shot.weaponId,pixels:round(size),metres:Math.round(far(from.ship,me))}));}
    }
    last=newest;
    // What the fire of a shooter too small to see has hit: a fight between others far away is a backdrop, a hit on the player is not.
    for(const hit of world.impacts??[]){
      if(!(hit.id>struck))continue;struck=hit.id;const row=specks.get(hit.ownerId),by=known.get(hit.ownerId)?.ship;if(!row||row.hits||by&&pixels(radiusOf(by),far(by,me))>=limits.seenPixels)continue;
      const target=known.get(hit.targetId)?.ship;
      if(hit.targetId===truth.pilotId)row.hits='the player';else if(target?.missionWardState)row.hits='the '+(target.name??'ship')+' the player protects';else if(hit.layer==='structure'&&by?.missionHostile)row.hits='a station';
    }
    // Fire from above and strikes on a planet: the mission says who does it (`by`), or nobody does.
    const shooters=group=>group?findMissionEntities(truth.region,run,group).filter(ship=>!ship.destroyed&&ship.hull>0):[];
    const source=(kind,ships)=>{battleAt=time;if(!flying||!step)return;
      // Whoever does it, and whether he can be seen: something is being bombarded from here on.
      (data.bombed[step]??={at:round(time)}).until=round(time);
      if(!ships.length)return count(kind,'nobody',step,time,{});
      const best=Math.max(...ships.map(ship=>pixels(radiusOf(ship),far(ship,me))));for(const ship of ships){const row=known.get(ship.id);if(row)row.fired=time;}
      if(best<limits.seenPixels)count(kind,ships[0].name??'a ship too far away to see',step,time,{pixels:round(best),metres:Math.round(Math.min(...ships.map(ship=>far(ship,me))))});};
    const falling=run?.fallingFire?.shots?.at(-1);
    if(falling&&fell!==run.fallingFire.node+falling.id){fell=run.fallingFire.node+falling.id;source('falls from above',shooters(node?.fallingFire?.by));}
    if(time-second<1)return;
    const gone=time-second;second=time;
    for(const strike of truth.state.bodyStrikes??[]){const group=(run?.bodyStrikes??[]).find(row=>row.id===strike.id)?.by,ships=strike.froms?shooters(group):shooters(group).slice(0,1);source('strikes the planet',strike.from?ships:[]);}
    for(const [id,row] of known)if(time-row.time>FORGET*3)known.delete(id);
    // Ships of this mission, large enough in the view to see that they stand still (`stillPixels`; `seenPixels` is a speck), that neither move nor turn nor fire while there is a fight in view. How long a ship has hung there counts from before
    // the first shot: a fleet at rest that lets a battle begin around it is what a player sees as a painted backdrop.
    if(!flying||!step){spans.clear();return;}
    const on=time-battleAt<limits.battleQuietSeconds;if(!on)fightFrom=null;else fightFrom??=time;
    // In the picture, not behind the pilot or beside him.
    const pitch=me.pitch??0,yaw=me.yaw??0,nose=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],inView=ship=>((ship.x-me.x)*nose[0]+(ship.y-me.y)*nose[1]+(ship.z-me.z)*nose[2])/Math.max(1,far(ship,me))>.75;
    for(const ship of ships){
      if(!ship.missionEntity||run&&ship.missionRun!==run.id||!fights(ship))continue;
      // Still at it when the step is over: craft that hold on to a hull do not let go because the story moved on.
      if(atWork(ship,node))busy.add(ship.id);else if(!ship.missionAnchored)busy.delete(ship.id);
      if(busy.has(ship.id))continue;
      const size=pixels(radiusOf(ship),far(ship,me)),was=spans.get(ship.id),at={x:ship.x,y:ship.y,z:ship.z,yaw:ship.yaw??0};
      // Held back by the mission (a ceasefire, a standoff). The rule decides whether that is a reason.
      const held=standingDown(ship),moved=was&&gone<3&&(far(at,was)/gone>1||Math.abs(at.yaw-was.yaw)/gone>.01),fired=time-(known.get(ship.id)?.fired??-99)<5;
      if(!was||moved||fired||held!==was.held||size<limits.stillPixels){spans.set(ship.id,{...at,held,from:time,seen:0});continue;}
      Object.assign(was,at);if(inView(ship))was.seen+=gone;
      const seconds=round(time-was.from);if(!on||time-fightFrom<5||seconds<5)continue;
      const row=data.still.find(row=>row.id===ship.id&&row.step===step&&row.held===held);
      if(row){if(seconds>row.seconds){row.seconds=seconds;row.seen=round(was.seen);row.pixels=Math.round(size);}}
      else if(data.still.length<MOST)data.still.push({id:ship.id,name:ship.name,hull:ship.hullId,step,held,at:round(was.from),seconds,seen:round(was.seen),pixels:Math.round(size)});
    }
  }
  return {data,look};
}
