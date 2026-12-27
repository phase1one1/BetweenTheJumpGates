// How close a flight was, once a second, from the server's truth: {at, step, health, ward, of, holds, clock}. A measurement, never shown to the player.
//   health  the pilot's share of full shield, armour and hull together, the lowest of that second; 0 while he is being recovered
//   ward    the lowest share of health of whatever has to be kept alive, `of` what that is, or null when there is no such thing: the ships marked
//           “protect”, and what `holds` counts
//   holds   the same for that alone whose end loses this very step: an escort's convoy (the ship that decides it, when some may be lost), a ship
//           or a fleet named in `failWhen`, a hull that may only be strained so far, the grid of a station
//   clock   the share of the step's time limit that is left, only where there is a limit
import {locate} from '../../packages/sim/regional.mjs';
import {everyShip} from '../../packages/sim/flight-traffic.mjs';
import {wardFraction} from '../../packages/sim/mission-cripple.mjs';
import {battleFraction} from '../../packages/sim/fleet-battle.mjs';
import {clockElapsed} from '../../packages/sim/mission-objective-lines.mjs';
import {leavesOf} from './mechanics.mjs';

const MOST=7200; // seconds of flight that are kept
const round=value=>value===null?null:Math.round(value*1000)/1000,share=value=>Math.max(0,Math.min(1,value));
const sum=(ship,...keys)=>keys.reduce((n,key)=>n+(ship[key]??0),0);
/** The share of full health of a ship. Null when it has no health that can be lost. */
export function healthOf(ship){
  const full=sum(ship,'maxHull','maxArmor','maxShield');if(!(full>0))return null;
  return ship.destroyed||ship.hull<=0?0:share(sum(ship,'hull','armor','shield')/full);
}
// The conditions of which one alone loses the step.
const losing=test=>!test?[]:test.any?test.any.flatMap(losing):[test];

/** What has to be kept alive in this step: [{of, value, decides}]. `ships`: those in the pilot's system. `seen`: the ships marked “protect” so
 *  far in this step, id to {group, name}. `last`: the health each ship of a group was last seen with, by id. */
export function wardsOf({node,run,ships,seen=new Map(),last=new Map()}){
  const rows=[],byId=new Map(ships.map(ship=>[ship.id,ship])),own=group=>run.groups?.[group],decided=new Set();
  // `spare`: how many of the group may be lost. A ship that is gone and was not destroyed got away safely.
  const group=(name,spare,down)=>{
    if(decided.has(name))return;decided.add(name);const record=own(name);if(!record||record.config?.hostile)return;
    const each=(record.ids??[]).map(id=>{const ship=byId.get(id),end=record.outcomes?.[id];
      if(end?.destroyed||down&&(end?.disabled||ship?.disabled))return 0;
      const now=ship&&!ship.despawned?ship.invulnerable?1:healthOf(ship):null;if(now!==null)last.set(id,now);
      // A boat that has just left the lane is gone before the game has noted what became of it. Left out of the count, it would make a dead one the ship that decides.
      return now??(end?end.hull<=0?0:1:last.get(id)??null);}).filter(value=>value!==null).sort((a,b)=>a-b);
    if(each.length)rows.push({of:record.config?.ships?.[0]?.name??name,value:each[Math.min(each.length-1,Math.max(0,spare(each.length)))],decides:true});
  };
  for(const item of leavesOf(node.objective)){
    // The ship to be stopped alive is the pilot's target, not his charge.
    if(['disable','board','destroy','down'].includes(item.type))decided.add(item.group);
    if(item.grid){const state=run.defenseDamage?.[(item.groups??[item.group])[0]];rows.push({of:item.grid.label,value:share(1-(state?.gridLoss??0)/item.grid.capacity),decides:true});}
    if(item.type==='escort'&&item.group)group(item.group,count=>item.minSurvivors?count-item.minSurvivors:0);
  }
  for(const test of losing(node.failWhen)){
    const name=test.groupDestroyed??test.groupDown;if(name)group(name,count=>count-1,!!test.groupDown);
    if(test.wardStrained!==undefined&&node.ward){const strain=wardFraction(run);if(strain!==null)rows.push({of:node.ward.group+' (strain)',value:share(1-strain/(test.wardStrained.fraction??1)),decides:true});}
    // What is left above the share at which the battle is lost.
    if(test.battleBelow?.side==='allies'){const left=battleFraction(run,'allies'),least=test.battleBelow.fraction;if(left!==null)rows.push({of:'the allied fleet',value:share((left-least)/(1-least)),decides:true});}
  }
  for(const ship of ships)if(ship.missionRole==='protect'&&ship.missionRun===run.id&&!ship.invulnerable&&!decided.has(ship.missionGroup))seen.set(ship.id,{group:ship.missionGroup,name:ship.name});
  for(const [id,{group:from,name}] of seen){const ship=byId.get(id),end=own(from)?.outcomes?.[id],value=end?.destroyed?0:ship?healthOf(ship):null;if(value!==null)rows.push({of:name??from,value,decides:false});}
  return rows;
}

export function createVitals(definition){
  const rows=[],last=new Map();let step,seen=new Map(),due=0,low={};
  const nodeOf=(run,id)=>(run?.definitionSnapshot??definition).nodes[id];
  const take=(run,id,ships)=>{for(const row of wardsOf({node:nodeOf(run,id),run:{...run,node:id},ships,seen,last})){
    if(!(row.value>=low.ward))Object.assign(low,{ward:row.value,of:row.of});if(row.decides&&!(row.value>=low.holds))low.holds=row.value;}};
  const keep=time=>{if(rows.length<MOST)rows.push({at:round(time),...(step!==undefined&&{step}),health:round(low.health),ward:round(low.ward??null),...(low.of&&{of:low.of}),...(low.holds!==undefined&&{holds:round(low.holds)}),...(low.clock!==undefined&&{clock:round(low.clock)})});low={};};
  return {rows,look({time,truth}){
    const {region,pilotId}=truth,world=locate(region,pilotId),pilot=world?.pilots.get(pilotId);if(!pilot)return;
    const run=region.missionGraph?.runs.findLast(row=>row.definitionId===definition.id),ships=everyShip(world);
    const health=pilot.trainingRecoverySeconds>0?0:healthOf(pilot)??1,now=run?.stage==='active'&&nodeOf(run,run.node)?run.node:undefined;
    low.health=Math.min(low.health??1,health);
    if(now!==step){
      // The blow that ended the last step fell between two looks.
      if(step!==undefined&&run){take(run,step,ships);keep(time);}
      step=now;seen=new Map();low={health};due=time;
    }
    if(step!==undefined){take(run,step,ships);const node=nodeOf(run,step);if(node.timeout)low.clock=share(1-clockElapsed(node,run)/node.timeout);}
    if(time>=due){due=time+1;keep(time);}
  }};
}
