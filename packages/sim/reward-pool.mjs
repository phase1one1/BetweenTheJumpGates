// rewards.pool: a mission's own short list of prizes, 1 to 6 rows of {outfit, grade, odds} or {hull, odds}, odds adding to 100. This module
// reads the list (checks it, builds a row's item, says what kind it is); reward-draw.mjs decides which row a pilot gets.
// The browser imports this file for the offer card and the Journal.
import {hardwareGrades,hardwareInstance} from './hardware-inventory.mjs';
import {auxiliaryInstance,gearTemplates} from './loot-items.mjs';
import {weapons} from './flight-content.mjs';
import {hullName,orderHullProblem,shipOrderItem} from './ship-orders.mjs';

export const POOL_ROWS=6;
export const poolGrades=Object.freeze(['Regular','Rare','Unique']);
const LUCKY=15;// rows at or under these odds are told as luck
const auxiliary=id=>gearTemplates.find(item=>item.template===id);
const gradesOf=(id,rarity)=>hardwareGrades().filter(grade=>(grade.baseOutfitId??grade.id)===id&&(grade.rarity??'Regular')===rarity&&!grade.permit);

/** What is wrong with a list, or ''. */
export function poolProblem(pool){
  if(!Array.isArray(pool)||!pool.length||pool.length>POOL_ROWS)return 'a reward pool needs 1 to '+POOL_ROWS+' rows';
  const seen=new Set();let total=0;
  for(const row of pool){
    if(!row||typeof row!=='object'||Array.isArray(row))return 'invalid reward pool row';
    const ship=row.hull!==undefined,allowed=ship?['hull','odds']:['outfit','grade','odds'];
    const extra=Object.keys(row).find(key=>!allowed.includes(key));
    if(extra)return 'unknown reward pool field '+extra;
    if(!Number.isInteger(row.odds)||row.odds<1||row.odds>100)return 'reward pool odds must be whole numbers from 1 to 100';
    total+=row.odds;
    if(ship){const problem=orderHullProblem(row.hull);if(problem)return 'reward pool: '+problem;}
    else{
      if(!poolGrades.includes(row.grade))return 'reward pool grade must be '+poolGrades.join(', ');
      if(!auxiliary(row.outfit)&&!gradesOf(row.outfit,row.grade).length)return 'reward pool names no public '+row.grade+' outfit '+row.outfit;
    }
    const key=ship?'hull:'+row.hull:row.outfit+':'+row.grade;
    if(seen.has(key))return 'reward pool lists '+key+' twice';
    seen.add(key);
  }
  return total===100?'':'reward pool odds add up to '+total+', not 100';
}
/** The item a row gives. `quality` (0 to 1) picks the step of a Rare. A ship arrives as an order. */
export function poolItem(row,{id,quality=0}){
  if(row.hull)return shipOrderItem(row.hull,id);
  const definition=auxiliary(row.outfit);
  if(definition)return auxiliaryInstance(definition,row.grade,id,quality);
  const grades=gradesOf(row.outfit,row.grade);
  return hardwareInstance(grades[Math.floor(quality*grades.length)],id);
}
const kinds={shield:'a shield',plating:'armor',drive:'a drive',reactor:'a reactor',thrusters:'thrusters',marines:'a boarding team',scanner:'a scanner'};
/** The kind of prize, for the offer card: never its name. */
export function poolKind(row){
  if(row.hull)return 'a ship';
  if(auxiliary(row.outfit))return 'an auxiliary component';
  const grade=gradesOf(row.outfit,row.grade)[0],weapon=weapons[grade?.weapon];
  if(weapon)return weapon.pointDefense?'point defense':grade.socket==='rack'?'a missile launcher':'a gun';
  return kinds[grade?.category]??'equipment';
}
/** A row's own name, for the Journal. */
export function poolName(row){
  if(row.hull)return hullName(row.hull);
  const definition=auxiliary(row.outfit);
  if(definition)return row.grade==='Unique'?definition.uniqueName:definition.baseName;
  const grade=gradesOf(row.outfit,row.grade)[0];
  return row.grade==='Unique'?grade.name:grade.baseName??grade.name;
}
/** "armor, a gun or, if you’re lucky, a ship": the kinds on a list, the long shots last. */
export function poolKindsText(pool){
  const sure=[...new Set(pool.filter(row=>row.odds>LUCKY).map(poolKind))];
  const lucky=[...new Set(pool.filter(row=>row.odds<=LUCKY).map(poolKind))].filter(kind=>!sure.includes(kind));
  const list=words=>words.length>1?words.slice(0,-1).join(', ')+' or '+words.at(-1):words[0];
  if(!sure.length)return list(lucky);
  return lucky.length?sure.join(', ')+' or, if you’re lucky, '+list(lucky):list(sure);
}
