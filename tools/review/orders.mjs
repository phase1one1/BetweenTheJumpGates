// The orders in which a player can take a chapter's missions, from their requirements, and which missions can stand next to each other in play.
import {chapterOf} from '../playtest/mission-start.mjs';

/** Is a mission open? `resolved` and `year` are known; everything else a test asks (a flag, an answered rumour, a rank) may be so: undefined. */
export function openTo(definition,{resolved,year,known}){
  const needs=definition.requirements??{};
  const of=test=>{
    if(test.all){const rows=test.all.map(of);return rows.includes(false)?false:rows.includes(undefined)?undefined:true;}
    if(test.any){const rows=test.any.map(of);return rows.includes(true)?true:rows.includes(undefined)?undefined:false;}
    if(test.not){const row=of(test.not);return row===undefined?undefined:!row;}
    // A mission of another chapter is known only where the caller says so; every main mission before this chapter has been played.
    if(test.resolved)return resolved.has(test.resolved)?true:known.has(test.resolved)?false:undefined;
    if(test.yearAtLeast)return year>=test.yearAtLeast?true:undefined; // the year can turn before the mission is taken
    return undefined;
  };
  const missing=(needs.resolved??[]).filter(id=>known.has(id)&&!resolved.has(id));
  return missing.length?false:needs.when?of(needs.when)!==false:true;
}
const isMain=row=>row.kind==='campaign';
/** Every order of a chapter's missions: [{main:[ids], sides:{sideId:[from,to]}}]. A main order may leave out a mission that a later one closes. */
export function ordersOf(chapter,definitions,{most=400}={}){
  const here=definitions.filter(row=>chapterOf(row)===chapter&&['campaign','arc'].includes(row.kind)&&!row.contract),main=here.filter(isMain),sides=here.filter(row=>!isMain(row));
  const known=new Set(here.map(row=>row.id)),orders=[];let cut=false;
  const walk=done=>{
    if(orders.length>=most){cut=true;return;}
    const open=main.filter(row=>!done.includes(row.id)&&openTo(row,{resolved:new Set(done),year:2257+chapter,known}));
    if(!open.length){orders.push(done);return;}
    for(const row of open)walk([...done,row.id]);
  };
  walk([]);
  const place=(order,side)=>{const spots=[];for(let at=0;at<=order.length;at++)if(openTo(side,{resolved:new Set(order.slice(0,at)),year:2257+chapter,known:new Set(main.map(row=>row.id))}))spots.push(at);return spots.length?[spots[0],spots.at(-1)]:null;};
  return {main:main.map(row=>row.id),sides:sides.map(row=>row.id),cut,orders:orders.map(order=>({order,left:main.map(row=>row.id).filter(id=>!order.includes(id)),
    sides:Object.fromEntries(sides.map(side=>[side.id,place(order,side)]).filter(([,spots])=>spots))}))};
}
/** Missions a player can fly right before this one: the main mission before it in some order, and the side missions that fit between. */
export function neighboursBefore(id,definitions){
  const definition=definitions.find(row=>row.id===id),before=new Set();if(!definition)return [];
  const chapter=chapterOf(definition),{orders}=ordersOf(chapter,definitions);
  const last=chapter>1?new Set(ordersOf(chapter-1,definitions).orders.map(row=>row.order.at(-1))):new Set();
  for(const {order,sides} of orders){
    const at=order.indexOf(id),spots=at>=0?[at,at]:sides[id];if(!spots)continue;
    for(let spot=spots[0];spot<=spots[1];spot++){
      if(spot>0)before.add(order[spot-1]);else for(const row of last)before.add(row);
      for(const [side,[from,to]] of Object.entries(sides))if(side!==id&&from<=spot&&spot<=to)before.add(side);
    }
  }
  before.delete(id);before.delete(undefined);
  return [...before];
}
