// The fights people flew, from the owner's playtest log: which can be flown again, of what kind, and what is measured on both sides.
// The log is only read. split.mjs says which fit the pilot and which are held out; those are only looked at by parity.mjs --held.
import {existsSync,readFileSync} from 'node:fs';
import {missionDefinitions} from '../../../content/missions/index.mjs';
import {isCapitalHull} from '../../../packages/sim/capital-hulls.mjs';
import {fleetFits} from '../../../packages/sim/fleet-roster.mjs';
import {EACH,frozen,partOf,sessionsOf} from './split.mjs';
import {brokenOff} from './whole.mjs';

export const LEAST=8; // seconds: shorter fights are left out on both sides
export const COMPANY=180; // seconds
const from=paths=>paths.map(path=>new URL(path,import.meta.url)).find(url=>existsSync(url));
export const LOG=process.env.B5_PEOPLE_LOG?new URL('file://'+process.env.B5_PEOPLE_LOG):from(['../../../../../../logs/playtest/captain-v7.jsonl','../../../logs/playtest/captain-v7.jsonl']);
// The logs of other saves. The order stays and new ones go last: a fight is known by its place in its log. One that is not there is left out.
export const MORE=process.env.B5_MORE_LOGS!==undefined?process.env.B5_MORE_LOGS.split(':').filter(Boolean).map(path=>new URL('file://'+path)):[from(['../../../../fun-integration/logs/playtest/try-vision.jsonl','../../../../../../logs/playtest/try-vision.jsonl','../../../logs/playtest/try-vision.jsonl'])];
const definitions=new Map(missionDefinitions.map(row=>[row.id,row]));
const jobs=objective=>!objective?[]:objective.objectives?objective.objectives.flatMap(jobs):[objective.type];

export function kindOf(row){
  const types=jobs(definitions.get(row.mission?.id)?.nodes[row.mission?.node]?.objective);
  if(types.includes('smuggle'))return 'hiding';
  if(types.some(type=>type==='disable'||type==='board'))return 'disable';
  if(row.ward||types.includes('escort')||types.includes('defend'))return 'escort';
  return row.enemies.some(enemy=>isCapitalHull(enemy.hull))?'capital':'dogfight';
}
// A written mission, as it is today, that never brings in any of these ships.
function foreign(row){
  const nodes=definitions.get(row.mission?.id)?.nodes;if(!nodes)return false;
  const hulls=new Set(Object.values(nodes).flatMap(node=>[...(node.enter??[]),...(node.events??[]).flatMap(event=>event.effects??[])]).flatMap(effect=>effect.ships??[]).map(ship=>ship.hullId));
  return !row.enemies.some(enemy=>hulls.has(enemy.hull));
}
/** Every logged fight with known enemies, oldest first, with `kind`, `part` and whether the room can put it on again (`why` not). */
export function loggedFights(file,least=LEAST){
  return file?inLog(file,least,0):[LOG,...MORE].flatMap((log,n)=>log&&existsSync(log)?inLog(log,least,n*1e6):[]);
}
function inLog(file,least,first){
  const lines=readFileSync(file,'utf8').split('\n').flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}}),sessions=sessionsOf(lines.map(row=>row.time).filter(Boolean));
  const rows=lines.filter(row=>row.kind==='combat'&&row.enemies?.length&&row.seconds>=least);
  // Two people on one host write their own lines. One person cannot be in two fights at once, so any line that overlaps this one, however short
  // and in whatever ship, is somebody else's. A fight closes ten seconds after its last shot.
  const span=row=>[Date.parse(row.time)/1000-(row.seconds??0)-10,Date.parse(row.time)/1000-10],others=lines.filter(row=>row.kind==='combat'&&row.ship).map(line=>({line,ship:line.ship,span:span(line)}));
  const at=(row,room,test)=>{const [from,to]=span(row);return others.some(other=>other.line!==row&&other.span[0]<to+room&&other.span[1]>from-room&&test(other));};
  // Newer lines count the other pilots in flight themselves. A line without the count is unknown, not alone: there the times have to do.
  const counted=row=>Number.isFinite(row.others?.count);
  return rows.map((row,id)=>({...row,id:first+id,kind:kindOf(row),session:sessions.get(row.time),part:!frozen?null:row.time>frozen.last?(frozen.counted.includes(row.hull)?partOf(sessions.get(row.time),row.time,row.mission?.id):null):!frozen.held.includes(sessions.get(row.time))?'fit':frozen.counted.includes(row.hull)?'held':null,
    why:row.enemies.some(enemy=>!fleetFits[enemy.hull]||['cargo','grid-satellite','bulk-freighter'].includes(enemy.hull))?'an enemy that is unknown or no fighter':row.allies.count>3?'a battle: the ships on the pilot’s side are not logged':row.enemies.reduce((sum,enemy)=>sum+enemy.killed,0)>row.kills?'more ships went down than this person downed':counted(row)&&row.others.count>0?'another pilot was in flight':!counted(row)&&at(row,0,()=>true)?'somebody else fought at the same time':null,
    // Not proof, so not a reason: another ship fought shortly before or after (it may be a friend, or this person after a refit), or the mission
    // on record never brings in such a ship (another pilot's job, or raiders that attack anybody).
    doubt:!counted(row)&&at(row,COMPANY,other=>other.ship!==row.ship)?'another ship within three minutes':foreign(row)?'the job on record has no such enemy':null}));
}
/** Dogfights to fly again: at most `each` of the same ship against the same enemies in a session, so that one evening on one job does not decide. */
export function usable({each=EACH,kind='dogfight',file,strict=false}={}){
  const taken=new Map(),all=loggedFights(file,0);
  return loggedFights(file).filter(row=>row.kind===kind&&!row.why&&!(strict&&row.doubt)&&!brokenOff(row,all.filter(other=>other.time!==row.time||other.ship!==row.ship))).filter(row=>{
    const key=row.session+row.ship+JSON.stringify(row.enemies.map(({hull,tier,count})=>[hull,tier,count])),n=taken.get(key)??0;taken.set(key,n+1);return n<each;
  });
}
/** Ships lost, of the dogfights that count and those lost sooner. */
export function losses(part,file){
  const counted=sample(part,{file}),quick=loggedFights(file,0).filter(row=>row.part===part&&row.kind==='dogfight'&&!row.why&&row.seconds<LEAST&&row.died);
  return {fights:counted.length+quick.length,lost:counted.filter(row=>row.died).length+quick.length};
}
export const sample=(part,{most=Infinity,...options}={})=>usable(options).filter(row=>row.part===part).slice(0,most);
const share=(part,whole)=>whole>0?part/whole:null;
const rate=(row,id)=>{const gun=row.weapons[id];return gun?gun.fired/(gun.unit==='tick'?10:1):0;};
// A gun that is wound up and let go. Added before look 2, because look 1 could not see that the pilot hardly used it. Null for a ship without one.
const windingGun=row=>row.fit.secondary?.find(id=>/rail/i.test(id));
/** How somebody flies. One person's own doing, whoever else is about. Each takes a combat line, the people's or the pilot's: both come from
 *  packages/sim/combat-telemetry.mjs. A log line holds neither the turning nor the way flown, so how soon somebody turns back shows only in the ranges. */
export const FLYING={
  'hit share':row=>{const gun=row.weapons[row.fit.primary];return gun&&gun.fired>=(gun.unit==='tick'?30:4)?gun.hit/gun.fired:null;},
  'main gun a second':row=>row.fit.primary?share(rate(row,row.fit.primary),row.seconds):null,
  'second gun a minute':row=>windingGun(row)?share(60*(row.weapons[windingGun(row)]?.fired??0),row.seconds):null,
  'fired a missile':row=>+(row.missiles.fired>0),
  'sidestep share':row=>share(row.movement.strafeSeconds,row.seconds),
  'boost share':row=>share(row.movement.overdriveSeconds,row.seconds),
  'mean speed':row=>row.movement.meanSpeed,
  'mean range':row=>row.movement.meanRange,
  'nearest':row=>row.movement.minRange,
  'hit something':row=>+(row.taken.byWeapon.collision>0),
  'changed power':row=>+(row.movement.powerChanges>0),
};
/** How hard the fight was on somebody. A friend nearby changes all of these, so only fights surely flown alone may judge them. */
export const DIFFICULTY={
  seconds:row=>row.seconds,
  'health lost':row=>share(row.taken.total,row.healthStart),
  'enemies downed':row=>share(row.enemies.reduce((sum,enemy)=>sum+Math.min(enemy.killed,enemy.count),0),row.enemies.reduce((sum,enemy)=>sum+enemy.count,0)),
  died:row=>+row.died,
};
