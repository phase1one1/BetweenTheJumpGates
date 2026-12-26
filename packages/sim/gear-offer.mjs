// What an offer may promise about its equipment. `rewards.gearWhen` gives the equipment for one way through a mission only, so the card says
// 'depends', without saying on what. A pilot who cannot reach that way at all (4.1's gift needs a compact) is promised none: 'never'.
// Read from the definition alone: no mission is named here.
import {testCompactPredicate} from './pull.mjs';

// true, false, or undefined when only the mission itself will tell. The compact is the one thing a pilot brings along and cannot earn on the way.
function verdict(test,personal){
  if(!test)return true;
  if(test.all||test.any){
    const rows=(test.all??test.any).map(child=>verdict(child,personal)),stop=!!test.any;
    return rows.includes(stop)?stop:rows.includes(undefined)?undefined:!stop;
  }
  if(test.not){const inner=verdict(test.not,personal);return inner===undefined?undefined:!inner;}
  return test.compact!==undefined?testCompactPredicate(test.compact,personal):undefined;
}
// Every effect of a mission, or only those this pilot can still reach.
function effectsOf(definition,personal){
  const nodes=definition.nodes,seen=new Set(),queue=personal?[definition.start]:Object.keys(nodes),found=[];
  const open=row=>!personal||verdict(row.when,personal)!==false;
  while(queue.length){
    const id=queue.pop(),node=nodes[id];
    if(!node||seen.has(id))continue;
    seen.add(id);
    found.push(...node.enter??[]);
    for(const event of node.events??[])if(open(event))found.push(...event.effects??[]);
    let settled=false;
    for(const branch of node.branches??[]){
      if(settled||!open(branch))continue;
      found.push(...branch.effects??[]);queue.push(branch.next);
      settled=!!personal&&verdict(branch.when,personal)===true;
    }
    for(const choice of node.choices??[])if(open(choice)){found.push(...choice.effects??[]);if(!settled)queue.push(choice.next);}
    for(const [key,value] of Object.entries(node)){
      if(key==='onSuccess'&&settled)continue;
      if(typeof value==='string'&&Object.hasOwn(nodes,value))queue.push(value);
      if(Array.isArray(value)&&!['branches','choices','events','enter'].includes(key))for(const row of value)if(row?.next){found.push(...row.effects??[]);queue.push(row.next);}
    }
  }
  return found;
}
/** 'depends', 'never', or undefined when the equipment is certain (or there is none). `personal` is personalWithPull(account). */
export function gearOffer(definition,personal){
  const {rewardFamily,pool,gearWhen}=definition?.rewards??{};
  if(!rewardFamily&&!pool||!gearWhen)return undefined;
  if(gearWhen.flag===undefined)return verdict(gearWhen,personal)===false?'never':'depends';
  const sets=effect=>effect.type==='flag'&&effect.key===gearWhen.flag&&effect.value===gearWhen.equals;
  if(!effectsOf(definition).some(sets))return 'depends';// set outside this mission, or by a kind of effect this doesn't read
  return effectsOf(definition,personal).some(sets)?'depends':'never';
}
/** The rewards as this pilot may be told them: the condition itself never reaches the client. */
export function toldRewards(definition,personal){
  const rewards=definition.rewards,gear=gearOffer(definition,personal);
  if(!gear)return rewards;
  const {gearWhen,namedGear,rewardFamily,odds,...rest}=rewards;
  // A list of its own (rewards.pool) beside the family is what every other way through gives, so it stays on the card.
  if(rewards.pool&&!rewardFamily){const {pool,poolFrom,...none}=rest;return gear==='never'?{...none,gear}:{...rest,gear};}
  if(gear==='never')return rewards.pool?rest:{...rest,gear};
  return {...rest,rewardFamily,...(odds&&{odds}),gear};
}
